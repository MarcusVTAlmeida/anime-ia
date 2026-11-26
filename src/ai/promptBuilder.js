import { obterContextoMemoria } from './memory';
import { sugerirEventoProcedural } from '../engine/procedural';
import { normalizarEvento, normalizarEventos } from '../engine/eventLog';

/**
 * Monta o prompt enviado à IA. O construtor é genérico: todo o conteúdo
 * específico do anime vem de universo.config, universo.prompt e dos JSONs.
 *
 * Quando o mundo persistente está disponível (universo.knowledge + mundo),
 * entra apenas o recorte relevante ao turno: ilha atual, NPCs presentes,
 * memórias, poderes do jogador e regras de consistência.
 */

const LIMITE_NPCS_PROMPT = 8;
const LIMITE_MEMORIAS_PROMPT = 5;
const LIMITE_MORTOS_PROMPT = 12;
const LIMITE_DIARIO_PROMPT = 10;
const LIMITE_ACOES_PROMPT = 10;
const LIMITE_RELACOES_PROMPT = 8;

function formatarAtributos(personagem, universo) {
  const definicoes = universo?.config?.atributos || [];
  const atributos = personagem?.atributos || {};

  return definicoes
    .map(({ chave, nome }) => `${nome || chave}: ${atributos[chave] ?? '?'}`)
    .join(' | ');
}

function formatarEstilo(personagem, universo) {
  const estilos = universo?.config?.estilosDeLuta || [];
  const estilo = estilos.find(item => item.id === personagem?.estiloLutaId);
  if (!estilo) {
    return 'Estilo desconhecido';
  }
  return `${estilo.nome} (${estilo.descricao || 'sem descrição'})`;
}

function formatarTurnos(turnos) {
  if (!turnos.length) {
    return 'Nenhum turno anterior nesta campanha.';
  }

  return turnos
    .map(
      turno =>
        `Turno ${turno.numero}\nJogador: ${turno.acao}\nNarrador: ${turno.narrativa}`,
    )
    .join('\n\n');
}

function formatarNumero(valor) {
  const numero = Number(valor);
  if (!Number.isFinite(numero)) {
    return '?';
  }
  return String(Math.round(numero)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function formatarHaki(haki, knowledge) {
  const definicoes = knowledge?.niveisDeHaki || [];
  const rotulos = { observacao: 'Observação', armamento: 'Armamento', rei: 'Rei' };
  return ['observacao', 'armamento', 'rei']
    .map(chave => {
      const nivel = Math.max(0, Number(haki?.[chave]) || 0);
      const definicao = definicoes.find(item => item.nivel === nivel);
      return `${rotulos[chave]}: ${definicao?.nome || nivel}`;
    })
    .join(' | ');
}

function formatarAtitude(estado) {
  if (!estado) {
    return 'neutro';
  }
  if (estado.hostil) {
    return `hostil${estado.hostilMotivo ? ` (${estado.hostilMotivo})` : ''}`;
  }
  if (estado.aliado) {
    return 'aliado';
  }
  return 'neutro';
}

function formatarNpc(npc) {
  const estado = npc.estado || {};
  const fruta = npc.fruta?.nome || npc.fruta || null;
  const haki = Array.isArray(npc.haki) && npc.haki.length
    ? npc.haki.join(', ')
    : 'nenhum registrado';
  const memorias = Array.isArray(estado.memorias)
    ? estado.memorias
        .map(memoria =>
          typeof memoria === 'string' ? memoria : memoria?.texto || '',
        )
        .filter(Boolean)
        .slice(-LIMITE_MEMORIAS_PROMPT)
    : [];
  const alcunha = npc.epiteto || npc.apelido || null;
  const camposIncerto = new Set(
    Array.isArray(npc.camposVerificar) ? npc.camposVerificar : [],
  );
  const marcaIncerto = chave => (camposIncerto.has(chave) ? ' (INCERTO)' : '');

  const linhas = [
    `- ${npc.nome}${alcunha ? ` ("${alcunha}")` : ''} [id: ${npc.id}]`,
    `  Papel: ${npc.papel || 'não registrado'}${
      npc.descricao ? ` | Aparência/resumo: ${npc.descricao}` : ''
    }`,
    `  Tripulação: ${npc.tripulacao || 'desconhecida'} | Status: ${
      estado.vivo === false ? 'morto' : 'vivo'
    } | Atitude: ${formatarAtitude(estado)}`,
    `  Fruta: ${fruta || 'nenhuma registrada'}${marcaIncerto(
      'fruta',
    )} | Haki: ${haki}${marcaIncerto('haki')}`,
    `  Personalidade: ${npc.personalidade || 'não registrada (não afirme em detalhes)'}${marcaIncerto(
      'personalidade',
    )}`,
    `  Essência: ${
      npc.essencia || 'não registrada (siga apenas a personalidade acima)'
    }${npc.verificar ? ' (VERIFICAR)' : ''}`,
    `  Local: ${npc.local || 'desconhecido'}${marcaIncerto('local')}${
      npc.verificar
        ? ` | Dados incertos: ${(npc.camposVerificar || []).join(', ')}`
        : ''
    }`,
  ];

  if (npc.original) {
    linhas.push(
      '  Origem: conteúdo original desta campanha; não apresente como fato do cânone.',
    );
  }

  if (memorias.length) {
    linhas.push(`  Memórias sobre o jogador: ${memorias.join(' / ')}`);
  }

  return linhas.join('\n');
}

function formatarEvento(evento, causas = null) {
  const normalizado = normalizarEvento(evento);
  if (!normalizado) {
    return '';
  }

  const personagens = normalizado.personagens.length
    ? ` | personagens: ${normalizado.personagens.join(', ')}`
    : '';
  const causaResumo = normalizado.causaId
    ? causas?.get(normalizado.causaId)
    : null;
  const causa = normalizado.causaId
    ? ` | causa: ${normalizado.causaId}${
        causaResumo ? ` (${causaResumo})` : ''
      }`
    : '';
  const local = normalizado.local ? ` | local: ${normalizado.local}` : '';

  return `- #${normalizado.ordem} [${normalizado.tipo}/${normalizado.origem}] ${
    normalizado.resumo
  }${personagens}${causa}${local}`;
}

function formatarBlocoProcedural(mundo, sugestaoProcedural) {
  const procedural = mundo?.procedural || {};
  const linhas = [
    'PROCEDIMENTO DA CAMPANHA:',
    `- Semente persistente: ${procedural.seed || 'não registrada'}`,
    `- Nível de divergência: ${procedural.nivelDivergencia || 'medio'}`,
    `- Eventos registrados: ${Number(procedural.contadorEventos) || 0}`,
  ];

  const nivel = procedural.nivelDivergencia || 'medio';
  if (nivel === 'baixo') {
    linhas.push(
      '- Diretriz: prefira referências canônicas ainda compatíveis com as escolhas; divergências devem ser pequenas e raras.',
    );
  } else if (nivel === 'alto') {
    linhas.push(
      '- Diretriz: aceite ramificações maiores, mas sempre causais, coerentes com o histórico e limitadas pela base.',
    );
  } else {
    linhas.push(
      '- Diretriz: equilibre referências canônicas e consequências próprias da campanha.',
    );
  }

  linhas.push(
    '- A divergência procedural muda apenas clima, oportunidades, encontros e conflitos. Ela nunca altera personalidade, sonhos, valores ou memória dos personagens.',
  );

  if (sugestaoProcedural) {
    linhas.push(
      `SUGESTÃO PROCEDURAL DESTE TURNO (opcional): [${sugestaoProcedural.id}] ${sugestaoProcedural.tipo} — ${sugestaoProcedural.resumo}`,
    );
    if (sugestaoProcedural.personagens?.length) {
      linhas.push(
        `- Personagens já existentes na sugestão: ${sugestaoProcedural.personagens.join(
          ', ',
        )}`,
      );
    }
    linhas.push(
      '- Use a sugestão apenas se ela fizer sentido para a ação do jogador. Se usar, registre eventoOrigem "procedural" e eventoCausaId com o id acima.',
    );
  } else {
    linhas.push(
      '- Nenhuma sugestão procedural confiável neste turno. Siga a ação do jogador e os eventos recentes.',
    );
  }

  const eventosNormalizados = Array.isArray(mundo?.eventos)
    ? mundo.eventos.map(normalizarEvento).filter(Boolean)
    : [];
  const causas = new Map(
    eventosNormalizados.map(evento => [evento.id, evento.resumo]),
  );
  const eventos = eventosNormalizados.slice(-5).map(evento =>
    formatarEvento(evento, causas),
  );

  linhas.push(
    `EVENTOS RECENTES E CAUSAS:\n${
      eventos.length
        ? eventos.join('\n')
        : 'Nenhum evento relevante registrado ainda.'
    }`,
  );

  return linhas.join('\n');
}

function formatarDiario(diario) {
  const eventos = normalizarEventos(
    Array.isArray(diario) ? diario : [],
  ).slice(-LIMITE_DIARIO_PROMPT);

  if (!eventos.length) {
    return 'Nenhum evento importante registrado ainda.';
  }

  return eventos
    .map(
      evento =>
        `- #${evento.ordem} [${evento.tipo}] ${evento.resumo}${
          evento.local ? ` (${evento.local})` : ''
        }`,
    )
    .join('\n');
}

function formatarHistoricoAcoes(historico) {
  const acoes = (Array.isArray(historico) ? historico : [])
    .map(acao => (typeof acao === 'string' ? acao.trim() : ''))
    .filter(Boolean)
    .slice(-LIMITE_ACOES_PROMPT);

  return acoes.length
    ? acoes.map((acao, indice) => `- ${indice + 1}. ${acao}`).join('\n')
    : 'Nenhuma ação anterior registrada.';
}

function formatarRelacoesConhecidas({ universo, mundo }) {
  const knowledge = universo?.knowledge;
  if (!knowledge || !mundo) {
    return '';
  }

  const linhas = [];

  Object.entries(mundo.personagens || {}).forEach(([id, estado]) => {
    if (!estado || estado.vivo === false) {
      return;
    }

    const memorias = Array.isArray(estado.memorias)
      ? estado.memorias
          .map(memoria =>
            typeof memoria === 'string' ? memoria : memoria?.texto || '',
          )
          .filter(Boolean)
          .slice(-2)
      : [];

    if (!memorias.length && !estado.hostil && !estado.aliado) {
      return;
    }

    const canonico = knowledge.getNPC ? knowledge.getNPC(id) : null;
    const original = (universo.npcs || []).find(npc => npc.id === id);
    const nome = canonico?.nome || original?.nome || id;
    const relacao = estado.hostil
      ? `hostil${estado.hostilMotivo ? `: ${estado.hostilMotivo}` : ''}`
      : estado.aliado
        ? 'aliado'
        : 'neutro';

    linhas.push(
      `- ${nome} [${id}] (${relacao}): ${
        memorias.length ? memorias.join(' / ') : 'sem memória recente'
      }`,
    );
  });

  return linhas.slice(-LIMITE_RELACOES_PROMPT).join('\n');
}

function montarBlocoMundo({ universo, mundo, sugestaoProcedural = null }) {
  const knowledge = universo?.knowledge;
  if (!knowledge || !mundo) {
    return '';
  }

  const jogador = mundo.jogador || {};
  const local = knowledge.getIsland
    ? knowledge.getIsland(jogador.localAtual)
    : null;
  const localUniverso = (universo.locais || []).find(
    item => item.id === jogador.localAtual,
  );
  const ponto = knowledge.getPontoDaTimeline
    ? knowledge.getPontoDaTimeline(mundo.pontoDaTimeline)
    : null;
  const fruta = jogador.fruta && knowledge.getFruta
    ? knowledge.getFruta(jogador.fruta)
    : null;
  const npcsCanonicos = knowledge.getNPCsNoLocal
    ? knowledge.getNPCsNoLocal(jogador.localAtual, mundo)
    : [];

  // Quando a campanha está em um local original do universo (fora da base
  // canônica), os NPCs originais continuam válidos para a cena.
  const npcsOriginais = local
    ? []
    : (universo.npcs || [])
        .filter(npc => npc.localId === jogador.localAtual)
        .map(npc => ({
          ...npc,
          original: true,
          local: jogador.localAtual,
          estado: mundo.personagens?.[npc.id] || null,
        }));

  const idsPresentes = new Set();
  const npcs = [...npcsCanonicos, ...npcsOriginais]
    .filter(npc => {
      if (!npc || !npc.id || idsPresentes.has(npc.id)) {
        return false;
      }
      idsPresentes.add(npc.id);
      return true;
    })
    .slice(0, LIMITE_NPCS_PROMPT);

  const nomeDoLocal =
    local?.nome || localUniverso?.nome || jogador.localAtual || 'desconhecida';
  const descricaoDoLocal = local?.descricao || localUniverso?.descricao || '';

  const frutasIndisponiveis = Object.entries(mundo.frutas || {})
    .filter(([, estado]) => estado && estado.disponivel === false)
    .slice(0, 12)
    .map(([id, estado]) => {
      const ficha = knowledge.getFruta ? knowledge.getFruta(id) : null;
      const dono = estado.dono || 'desconhecido';
      return `${ficha?.nome || id} (dono: ${dono})`;
    });

  const mortos = Object.entries(mundo.personagens || {})
    .filter(([, estado]) => estado && estado.vivo === false)
    .slice(0, LIMITE_MORTOS_PROMPT)
    .map(([id]) => {
      const ficha = knowledge.getNPC ? knowledge.getNPC(id) : null;
      return ficha?.nome || id;
    });

  const relacoesConhecidas = formatarRelacoesConhecidas({ universo, mundo });

  const linhas = [
    `ESTADO DO MUNDO (canônico, base ${mundo.versaoBase || knowledge.versaoBase || '?'}):`,
    ponto
      ? `Ponto da timeline: ${ponto.nome}${
          ponto.contexto ? ` — ${ponto.contexto}` : ''
        }`
      : 'Ponto da timeline não informado.',
    `Ilha atual: ${nomeDoLocal}${
      descricaoDoLocal ? ` — ${descricaoDoLocal}` : ''
    }${local?.mar ? ` (${local.mar})` : ''}${
      !local && localUniverso
        ? ' [local original da campanha, não cânone]'
        : ''
    }${local?.verificar ? ' — registro INCERTO: não afirme detalhes como fato' : ''}`,
    `PODERES DO JOGADOR:
- Fruta: ${fruta?.nome || 'nenhuma'}${
      fruta?.verificar ? ' (registro incerto, evite detalhes)' : ''
    }${fruta?.poder ? ` — ${fruta.poder}` : ''}
- Haki: ${formatarHaki(jogador.haki, knowledge)}
- Recompensa: ${formatarNumero(jogador.recompensa)} Berries
- Limites: uma única fruta; Haki sobe no máximo um nível por turno; recompensa varia no máximo 30.000.000 por turno.`,
    formatarBlocoProcedural(mundo, sugestaoProcedural),
    `NPCS PRESENTES NESTA ILHA:\n${
      npcs.length
        ? npcs.map(formatarNpc).join('\n')
        : 'Nenhum NPC canônico registrado neste local.'
    }`,
    `NPCS CONHECIDOS E RELAÇÕES:\n${
      relacoesConhecidas || 'Nenhuma relação ou memória registrada ainda.'
    }`,
    `REGRAS DE CONSISTÊNCIA DERIVADAS DO ESTADO:
- Mortos (não aparecem vivos): ${mortos.length ? mortos.join(', ') : 'nenhum'}.
- Frutas indisponíveis (não podem ser comidas): ${
      frutasIndisponiveis.length ? frutasIndisponiveis.join('; ') : 'nenhuma'
    }.
- O jogador ${jogador.fruta ? `já comeu ${fruta?.nome || jogador.fruta} e não pode comer outra` : 'ainda não comeu nenhuma fruta'}.
- NPCs hostis mantêm o motivo registrado e agem de acordo, mesmo que o jogador tente conversar.
- Só registre memória em NPC que esteja presente nesta ilha.
- Não mate nem ressuscite ninguém sem explicar o fato em mundo.evento citando o NPC.`,
  ];

  return linhas.join('\n');
}

export function montarPrompt({
  universo,
  personagem,
  memoria,
  acao,
  localAtual,
  missoes = [],
  mundo = null,
  campanha = null,
  sugestaoProcedural = null,
} = {}) {
  if (!universo || !universo.config) {
    throw new Error('Não é possível montar o prompt sem um universo.');
  }
  if (!personagem) {
    throw new Error('Não é possível montar o prompt sem um personagem.');
  }

  const config = universo.config;
  const promptUniverso = universo.prompt || {};
  const contexto = obterContextoMemoria(memoria);
  const knowledge = universo.knowledge || null;
  const mundoAtivo = Boolean(knowledge && mundo);
  const local = mundoAtivo
    ? knowledge.getIsland(mundo.jogador?.localAtual)
    : (universo.locais || []).find(item => item.id === localAtual);
  const npcsRelevantes = (universo.npcs || [])
    .filter(npc => !localAtual || npc.localId === localAtual)
    .slice(0, 4);
  const locaisConhecidos = (universo.locais || []).slice(0, 5);
  const limiteVida = Number(config.limites?.variacaoVidaPorTurno ?? 20);
  const limiteItens = Number(config.limites?.itensPorTurno ?? 3);
  const missoesPendentes = (missoes || [])
    .filter(missao => missao.status !== 'concluida')
    .slice(0, 4);
  const sugestaoDoTurno =
    sugestaoProcedural ||
    (mundoAtivo
      ? sugerirEventoProcedural({
          universo,
          mundo,
          acao,
          turno: contexto.totalTurnos + 1,
        })
      : null);
  const blocoMundo = montarBlocoMundo({
    universo,
    mundo,
    sugestaoProcedural: sugestaoDoTurno,
  });
  const diario = campanha?.diario?.length
    ? campanha.diario
    : mundo?.eventos || [];
  const resumoDaHistoria =
    campanha?.resumoDaHistoria || contexto.resumo || '';
  const objetivoAtual = campanha?.objetivoAtual || '';
  const proximoPasso = campanha?.proximoPasso || '';
  const historicoAcoes = campanha?.historicoAcoes || [];

  const linhas = [
    promptUniverso.sistema ||
      'Você é o narrador de um RPG narrativo. Conduza a história do jogador.',
    `TOM E ESTILO:\n${promptUniverso.tom || 'Aventura clara e envolvente.'}`,
    `REGRAS NARRATIVAS:\n${(promptUniverso.regrasNarrativas || [])
      .map(regra => `- ${regra}`)
      .join('\n')}`,
    promptUniverso.regrasCanon?.length
      ? `REGRAS DE CÂNONE:\n${promptUniverso.regrasCanon
          .map(regra => `- ${regra}`)
          .join('\n')}`
      : '',
    promptUniverso.regrasProcedurais?.length
      ? `REGRAS DE DIVERGÊNCIA DESTA CAMPANHA:\n${promptUniverso.regrasProcedurais
          .map(regra => `- ${regra}`)
          .join('\n')}`
      : '',
    'REGRA DE ESSÊNCIA: A divergência procedural muda os EVENTOS, nunca a personalidade, os sonhos e os valores dos personagens. Eles reagem de acordo com sua essência.',
    `UNIVERSO: ${config.nome} — ${config.subtitulo || ''}\n${
      config.descricao || ''
    }`,
    mundoAtivo
      ? blocoMundo
      : `LOCAL ATUAL: ${local?.nome || 'Local desconhecido'}${
          local ? ` — ${local.descricao}` : ''
        }`,
    `FICHA DO JOGADOR:\nNome: ${personagem.nome}\nEstilo: ${formatarEstilo(
      personagem,
      universo,
    )}\nVida: ${personagem.vida}/${
      personagem.vidaMaxima
    }\nAtributos: ${formatarAtributos(personagem, universo)}\nInventário: ${
      personagem.inventario?.length ? personagem.inventario.join(', ') : 'vazio'
    }`,
    mundoAtivo
      ? ''
      : `PERSONAGENS PRÓXIMOS:\n${
          npcsRelevantes.length
            ? npcsRelevantes
                .map(
                  npc =>
                    `- ${npc.nome}${
                      npc.apelido ? ` ("${npc.apelido}")` : ''
                    }: ${npc.papel}. ${npc.descricao} [conteúdo original da campanha, não cânone]`,
                )
                .join('\n')
            : 'Ninguém em destaque neste local.'
        }\nLOCAIS CONHECIDOS:\n${locaisConhecidos
          .map(item => `- ${item.nome} (${item.tipo})`)
          .join('\n')}`,
    `MISSÕES EM ABERTO:\n${
      missoesPendentes.length
        ? missoesPendentes
            .map(missao => `- ${missao.titulo}: ${missao.descricao}`)
            .join('\n')
        : 'Nenhuma missão registrada.'
    }`,
    `RESUMO DA HISTÓRIA ATÉ AGORA (turno ${contexto.totalTurnos}):\n${
      resumoDaHistoria || 'A história está começando.'
    }`,
    `DIÁRIO DA AVENTURA (eventos importantes já ocorridos):\n${formatarDiario(
      diario,
    )}`,
    `ÚLTIMAS AÇÕES DO JOGADOR:\n${formatarHistoricoAcoes(historicoAcoes)}`,
    `OBJETIVO ATUAL: ${
      objetivoAtual || 'Seguir a aventura e descobrir o próximo passo.'
    }`,
    `PRÓXIMO PASSO: ${
      proximoPasso || 'Não definido ainda; proponha uma consequência concreta.'
    }`,
    `ÚLTIMOS TURNOS:\n${formatarTurnos(contexto.turnos)}`,
    `AÇÃO DO JOGADOR NESTE TURNO:\n${String(acao || '')
      .trim()
      .slice(0, 300)}`,
    `REGRAS DE RESPOSTA:
- Responda APENAS um objeto JSON válido, sem markdown e sem texto fora do JSON.
- Formato exato: {"narrativa": string, "escolhas": string[], "mudancas": {"vida": number, "itens": string[]}, "mundo": {"localAtual": string|null, "npcs": [{"id": string, "hostil": boolean, "hostilMotivo": string, "aliado": boolean, "vivo": boolean, "memoria": string}], "frutaComida": string|null, "haki": {"observacao": number|string, "armamento": number|string, "rei": number|string}, "recompensa": number|null, "objetivoAtual": string|null, "proximoPasso": string|null, "evento": string|null, "eventoTipo": string|null, "eventoCausaId": string|null, "eventoOrigem": string|null, "eventoPersonagens": string[], "eventoId": string|null}}
- "narrativa": no máximo 1200 caracteres, em segunda pessoa.
- "escolhas": de 1 a 3 opções curtas, distintas e coerentes com a cena. Não defina classe, fruta, haki ou poder do personagem nas escolhas.
- "mudancas.vida": inteiro entre -${limiteVida} e ${limiteVida}. Use 0 quando não houver dano ou cura real.
- "mudancas.itens": liste apenas itens realmente obtidos, no máximo ${limiteItens}, ou [].
- Nunca altere atributos, inventário máximo ou vida máxima.
- Não declare a morte do jogador na narrativa. Derrotas comuns devem gerar ferimento, captura, fuga ou perda; a morte só é confirmada pelo estado validado de vida.
- "mundo.localAtual": use apenas um id de ilha existente no contexto; null se não houve viagem.
- "mundo.npcs": inclua apenas NPCs presentes na cena e use o "id" exato do contexto. "memoria" resume em uma linha o que o NPC viu/fará; só é aceita se ele estiver presente.
- "mundo.frutaComida": apenas se o jogador realmente comeu uma fruta disponível e ainda não tinha fruta; caso contrário null.
- "mundo.haki": no máximo um passo de evolução por tipo neste turno; use null/omita os tipos sem mudança.
- "mundo.recompensa": valor absoluto novo, variando no máximo 30.000.000; null se não mudou.
- "mundo.objetivoAtual": objetivo imediato e concreto do jogador após este turno; curto, ou null se não mudou.
- "mundo.proximoPasso": uma pista ou ação concreta que abre o próximo passo; curto, ou null se não mudou.
- "mundo.evento": uma linha curta e factual com o fato relevante do turno. Obrigatório quando mudar hostil/aliado/vivo ou quando uma consequência importante ocorrer.
- "mundo.eventoTipo": combate, social, investigacao, viagem, fruta, morte, ambiente, oportunidade, encontro, conflito, consequencia ou outro.
- "mundo.eventoCausaId": id de um evento anterior ou da sugestão procedural usada; null quando a causa é a própria ação do jogador.
- "mundo.eventoOrigem": jogador, procedural ou consequencia. Use procedural apenas se a sugestão deste turno foi realmente aproveitada.
- "mundo.eventoPersonagens": ids dos NPCs presentes envolvidos no evento.
- "mundo.eventoId": opcional; o código gera um id estável se você omitir.
- O cânone é ponto de partida, não roteiro obrigatório. Divergências devem nascer das escolhas do jogador, de eventos já registrados ou da sugestão procedural aceita.
- Proponha consequências locais e graduais. Mortes importantes, posse de fruta, mudanças de facção e eventos globais exigem causa explícita e serão validados com rigor.
- Nunca repita cenas, locais ou eventos já ocorridos no diário. Cada resposta deve avançar a trama (nova informação, consequência, mudança de local, novo encontro ou conflito). Não reinicie a história nem retorne ao ponto de partida. As escolhas devem ser coerentes com o que o jogador já fez.
- Não invente personagens, ilhas, frutas, poderes ou fatos canônicos para preencher lacunas.
- Não apague nem contradiga memórias, eventos ou fatos já persistidos.`,
  ];

  return linhas.filter(Boolean).join('\n\n');
}

/**
 * Prompt específico para o epílogo de morte do jogador.
 * Reutiliza o mesmo ponto remoto de gerarTurno: a resposta segue em JSON,
 * mas apenas "narrativa" é usada.
 */
export function montarPromptEpilogo({
  universo,
  personagem,
  campanha,
  mundo,
  causa,
} = {}) {
  const config = universo?.config || {};
  const promptUniverso = universo?.prompt || {};
  const eventos = normalizarEventos(
    campanha?.diario?.length ? campanha.diario : mundo?.eventos || [],
  ).slice(-10);
  const resumoMemoria =
    campanha?.resumoDaHistoria || campanha?.memoria?.resumo || '';
  const turnosRecentes = (campanha?.memoria?.turnos || [])
    .slice(-5)
    .map(turno => `- ${turno.acao}`)
    .join('\n');

  const vinculos = [];
  Object.entries(mundo?.personagens || {}).forEach(([id, estado]) => {
    const memorias = Array.isArray(estado?.memorias)
      ? estado.memorias.filter(Boolean).slice(-3)
      : [];
    if (!memorias.length && !estado?.hostil && !estado?.aliado) {
      return;
    }
    const canonico = universo?.knowledge?.getNPC?.(id);
    const original = (universo?.npcs || []).find(npc => npc.id === id);
    const nome = canonico?.nome || original?.nome || id;
    const relacao = estado?.hostil
      ? 'hostil'
      : estado?.aliado
        ? 'aliado'
        : 'neutro';
    vinculos.push(
      `- ${nome} (${relacao}): ${
        memorias.length ? memorias.join(' / ') : 'sem memória registrada'
      }`,
    );
  });

  const eventosTexto = eventos.length
    ? eventos
        .map(
          evento =>
            `- #${evento.ordem} [${evento.tipo}] ${evento.resumo}${
              evento.local ? ` (${evento.local})` : ''
            }`,
        )
        .join('\n')
    : 'Nenhum evento de mundo registrado.';

  return [
    promptUniverso.sistema ||
      'Você é o narrador de um RPG narrativo ambientado em One Piece.',
    promptUniverso.regrasCanon?.length
      ? `REGRAS DE CÂNONE:\n${promptUniverso.regrasCanon
          .map(regra => `- ${regra}`)
          .join('\n')}`
      : '',
    `UNIVERSO: ${config.nome || 'One Piece'}`,
    `PERSONAGEM: ${personagem?.nome || 'o navegante'}`,
    `CAUSA DA MORTE: ${causa || 'a jornada chegou ao fim'}`,
    `EVENTOS DA AVENTURA:\n${eventosTexto}`,
    `RESUMO DA MEMÓRIA:\n${resumoMemoria || 'Sem resumo registrado.'}`,
    `ÚLTIMAS AÇÕES:\n${
      turnosRecentes || 'Nenhuma ação recente registrada.'
    }`,
    `VÍNCULOS E MEMÓRIAS DE NPCS:\n${
      vinculos.length ? vinculos.join('\n') : 'Nenhum vínculo registrado.'
    }`,
    `ESCREVA UM EPÍLOGO:
- De 3 a 5 parágrafos curtos, em segunda pessoa ou como crônica do mar.
- Use os eventos, vínculos, feitos e a causa da morte acima.
- Deixe claro que a jornada deste personagem terminou, mas que o mar de One Piece continua.
- Não invente um final para o cânone, não crie personagens, frutas, ilhas ou poderes novos.
- Não proponha novas ações para o personagem morto.
- Responda APENAS um objeto JSON no formato: {"narrativa": "epílogo", "escolhas": [], "mudancas": {"vida": 0, "itens": []}}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}
