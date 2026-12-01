import {
  LIMITE_DECISOES_PROMPT,
  LIMITE_FATOS_PROMPT,
  obterContextoMemoria,
} from './memory';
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
const LIMITE_RELACOES_PROMPT = 12;
// Margem de segurança abaixo do limite padrão do Worker (32.000 caracteres).
const LIMITE_PROMPT_CHARS = 30000;
const LIMITE_NARRATIVA_TURNO_PROMPT = 1200;
const FORMATO_RESPOSTA_JSON =
  '{"narrativa": string, "escolhas": string[], "mudancas": {"vida": number, "itens": string[]}, "mundo": {"localAtual": string|null, "npcs": [{"id": string, "nome": string|null, "procedural": boolean|null, "papel": string|null, "essencia": string|null, "hostil": boolean, "hostilMotivo": string, "aliado": boolean, "vivo": boolean, "memoria": string}], "frutaComida": string|null, "haki": {"observacao": number|string, "armamento": number|string, "rei": number|string}, "recompensa": number|null, "objetivoAtual": string|null, "proximoPasso": string|null, "pistas": string[], "segredoRevelado": string|null, "objetivoConcluido": boolean, "evento": string|null, "eventoTipo": string|null, "eventoCausaId": string|null, "eventoOrigem": string|null, "eventoPersonagens": string[], "eventoId": string|null}}';

function selecionarComPrioridade(itens, limite, iniciais = 4) {
  const lista = Array.isArray(itens) ? itens : [];
  if (lista.length <= limite) {
    return lista;
  }

  const quantidadeInicial = Math.min(iniciais, Math.max(1, limite - 1));
  const espacoCauda = Math.max(0, limite - quantidadeInicial - 1);
  const cabeca = lista.slice(0, quantidadeInicial);
  const cauda = espacoCauda ? lista.slice(-espacoCauda) : [];
  const omitidos = lista.length - cabeca.length - cauda.length;

  return [
    ...cabeca,
    `[${omitidos} registro(s) intermediário(s) preservado(s) no histórico completo da campanha]`,
    ...cauda,
  ];
}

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

function formatarTurnos(turnos, maxNarrativa = LIMITE_NARRATIVA_TURNO_PROMPT) {
  if (!turnos.length) {
    return 'Nenhum turno anterior nesta campanha.';
  }

  return turnos
    .map(turno => {
      const narrativa = String(turno.narrativa || '').slice(0, maxNarrativa);
      return `Turno ${turno.numero}\nJogador: ${turno.acao}\nNarrador: ${narrativa}`;
    })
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

function nomeDoPersonagem(universo, id) {
  if (!id) {
    return '';
  }

  const canonico = universo?.knowledge?.getNPC?.(id);
  const original = (universo?.npcs || []).find(npc => npc.id === id);
  return canonico?.nome || original?.nome || id;
}

function formatarRelacoes(universo, ids) {
  return [...new Set(Array.isArray(ids) ? ids : [])]
    .map(id => nomeDoPersonagem(universo, id))
    .filter(Boolean)
    .slice(0, 6)
    .join(', ');
}

function formatarNpc(npc, universo, { compacto = false } = {}) {
  const estado = npc.estado || {};
  const knowledge = universo?.knowledge;
  const fruta =
    (npc.frutaId && knowledge?.getFruta
      ? knowledge.getFruta(npc.frutaId)
      : null) ||
    npc.fruta ||
    null;
  const frutaNome = typeof fruta === 'string' ? fruta : fruta?.nome || null;
  const haki = Array.isArray(npc.haki) && npc.haki.length
    ? npc.haki.join(', ')
    : 'nenhum registrado';
  const memorias = Array.isArray(estado.memorias)
    ? estado.memorias
        .map(memoria =>
          typeof memoria === 'string' ? memoria : memoria?.texto || '',
        )
        .filter(Boolean)
        .slice(-(compacto ? 2 : LIMITE_MEMORIAS_PROMPT))
    : [];
  const alcunha = npc.epiteto || npc.apelido || null;
  const camposIncerto = new Set(
    Array.isArray(npc.camposVerificar) ? npc.camposVerificar : [],
  );
  const marcaIncerto = chave => (camposIncerto.has(chave) ? ' (INCERTO)' : '');
  const aliados = formatarRelacoes(universo, npc.aliados);
  const inimigos = formatarRelacoes(universo, npc.inimigos);
  const origem = npc.procedural
    ? 'PROCEDURAL DA CAMPANHA'
    : npc.original
      ? 'ORIGINAL DA CAMPANHA'
      : 'CÂNONE';
  const confiabilidade = npc.procedural
    ? 'personagem procedural; não é cânone'
    : npc.original
      ? 'conteúdo original; não é cânone'
      : npc.verificar
        ? `INCERTO — não trate como fato confirmado${
            camposIncerto.size
              ? ` (campos: ${[...camposIncerto].join(', ')})`
              : ''
          }`
        : 'verificado';
  const fonte = npc.procedural
    ? 'criação procedural desta campanha'
    : npc.original
      ? 'criação desta campanha'
      : `base local importada da wiki${
          npc.revisaoWiki ? `, revisão ${npc.revisaoWiki}` : ''
        }${npc.verificadoEm ? `, verificado em ${npc.verificadoEm}` : ''}`;
  const objetivos =
    npc.objetivos ||
    npc.objetivo ||
    'não registrados na base; não afirme um objetivo canônico específico';
  const limitacoes =
    npc.limitacoes ||
    'não detalhadas na base; não invente limitações canônicas';
  const localDoNpc = estado.local ?? npc.local;
  const habilidades = [
    frutaNome
      ? `Fruta: ${frutaNome}${
          fruta?.tipo && !fruta?.verificar ? ` (${fruta.tipo})` : ''
        }${
          fruta?.verificar
            ? ' (registro incerto; não revele detalhes posteriores à timeline)'
            : ''
        }${fruta?.poder ? ` — ${fruta.poder}` : ''}`
      : 'Fruta: nenhuma registrada',
    `Haki (referência da base): ${haki}${marcaIncerto('haki')}`,
  ].join(' | ');

  const linhas = [
    `- ${npc.nome}${alcunha ? ` ("${alcunha}")` : ''} [id: ${
      npc.id
    }] | Origem: ${origem}`,
    `  Papel: ${npc.papel || 'não registrado'}${
      npc.descricao ? ` | Aparência/resumo: ${npc.descricao}` : ''
    }`,
    `  Tripulação: ${npc.tripulacao || 'desconhecida'} | Status: ${
      estado.vivo === false ? 'morto' : 'vivo'
    } | Atitude: ${formatarAtitude(estado)}`,
    `  Confiabilidade: ${confiabilidade} | Fonte: ${fonte}`,
    `  Personalidade: ${
      npc.personalidade || 'não registrada (não afirme em detalhes)'
    }${marcaIncerto('personalidade')}`,
    `  Essência: ${
      npc.essencia || 'não registrada (siga apenas a personalidade acima)'
    }${marcaIncerto('essencia')}`,
    `  Objetivos: ${objetivos}`,
    `  Relações: Aliados: ${
      aliados || 'nenhum registrado'
    } | Inimigos: ${inimigos || 'nenhum registrado'}`,
    `  Habilidades: ${habilidades}`,
    `  Limitações: ${limitacoes}`,
    `  Local: ${localDoNpc || 'desconhecido'}${marcaIncerto('local')}`,
  ];

  if (
    !compacto &&
    !npc.procedural &&
    !npc.original &&
    npc.historia?.biografia
  ) {
    linhas.push(
      `  História canônica (trecho da base; pode conter informação posterior ao ponto atual): ${npc.historia.biografia}`,
    );
  }

  if (npc.procedural) {
    linhas.push(
      compacto
        ? '  Origem narrativa: procedural desta campanha; não é cânone.'
        : '  Origem narrativa: personagem procedural desta campanha; não apresente como fato do cânone.',
    );
  } else if (npc.original) {
    linhas.push(
      compacto
        ? '  Origem narrativa: original desta campanha; não é cânone.'
        : '  Origem narrativa: conteúdo original desta campanha; não apresente como fato do cânone.',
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

function formatarBlocoProcedural(
  mundo,
  sugestaoProcedural,
  { compacto = false, essencial = false } = {},
) {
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
  const eventos = eventosNormalizados
    .slice(-(essencial ? 1 : compacto ? 2 : 5))
    .map(evento => formatarEvento(evento, causas));

  linhas.push(
    `EVENTOS RECENTES E CAUSAS:\n${
      eventos.length
        ? eventos.join('\n')
        : 'Nenhum evento relevante registrado ainda.'
    }`,
  );

  return linhas.join('\n');
}

function formatarDiario(diario, limite = LIMITE_DIARIO_PROMPT) {
  const eventos = normalizarEventos(
    Array.isArray(diario) ? diario : [],
  ).slice(-limite);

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

function formatarHistoricoAcoes(historico, limite = LIMITE_ACOES_PROMPT) {
  const acoes = (Array.isArray(historico) ? historico : [])
    .map(acao => (typeof acao === 'string' ? acao.trim() : ''))
    .filter(Boolean)
    .slice(-limite);

  return acoes.length
    ? acoes.map((acao, indice) => `- ${indice + 1}. ${acao}`).join('\n')
    : 'Nenhuma ação anterior registrada.';
}

function formatarPistas(pistas, limite = 15) {
  const lista = (Array.isArray(pistas) ? pistas : [])
    .map(pista => (typeof pista === 'string' ? pista.trim() : ''))
    .filter(Boolean)
    .slice(-limite);

  return lista.length
    ? lista.map((pista, indice) => `- ${indice + 1}. ${pista}`).join('\n')
    : 'Nenhuma pista descoberta ainda.';
}

function formatarSegredos(segredos, limite = 6) {
  const lista = (Array.isArray(segredos) ? segredos : [])
    .filter(segredo => segredo && segredo.id && segredo.conteudo)
    .slice(0, limite);

  if (!lista.length) {
    return 'Nenhum segredo interno registrado nesta campanha.';
  }

  return lista
    .map(
      segredo =>
        `- [${segredo.id}] ${segredo.revelado ? 'REVELADO' : 'NÃO REVELADO'} — ${
          segredo.titulo
        }: ${segredo.conteudo}`,
    )
    .join('\n');
}

function formatarInicio(inicio, aberturaEmJogo = '') {
  if (!inicio || typeof inicio !== 'object') {
    return '';
  }

  const npcs = (Array.isArray(inicio.npcs) ? inicio.npcs : [])
    .map(npc =>
      `${npc.nome}${npc.relacao ? ` — ${npc.relacao}` : ''}`,
    )
    .filter(Boolean)
    .join('; ') || 'nenhum NPC importante definido';
  const relacoes = (Array.isArray(inicio.relacoes) ? inicio.relacoes : [])
    .map(relacao => `${relacao.nome}: ${relacao.relacao}`)
    .filter(Boolean)
    .join(' | ');
  const divergencias = (Array.isArray(inicio.divergencias)
    ? inicio.divergencias
    : []
  )
    .slice(0, 6)
    .map(divergencia => `- ${divergencia}`)
    .join('\n');
  const abertura = String(aberturaEmJogo || inicio.abertura || '')
    .trim()
    .slice(0, 1800);

  return `INÍCIO OBRIGATÓRIO DESTA CAMPANHA (não substitua, não reinicie, não mude local/vínculo/época sem causa):
- Situação: ${inicio.situacaoTitulo || inicio.situacao || 'não definida'}
- Contexto temporal: ${inicio.contexto || 'não definido'}
- Local: ${inicio.localNome || inicio.localId || 'não definido'}
- Vínculo do protagonista: ${inicio.vinculoTitulo || inicio.vinculo || 'não definido'}
- Motivo do vínculo: ${inicio.motivoVinculo || 'não detalhado'}
- Tripulação: ${inicio.tripulacao || 'nenhuma tripulação definida'}
- NPCs confirmados: ${npcs}
- Relações prévias: ${relacoes || 'nenhuma relação detalhada'}
- Objetivo imediato: ${inicio.objetivoImediato || 'não definido'}
- Problema inicial: ${inicio.problemaInicial || 'não definido'}
- Primeiro passo: ${inicio.primeiroPasso || 'não definido'}
- Divergências registradas:
${divergencias || '- nenhuma divergência adicional'}
- Abertura já registrada: ${abertura || 'não registrada'}`;
}

function formatarRelacoesConhecidas({
  universo,
  mundo,
  compacto = false,
  essencial = false,
}) {
  const knowledge = universo?.knowledge;
  if (!knowledge || !mundo) {
    return '';
  }

  const registros = [];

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
          .slice(-(essencial ? 1 : compacto ? 2 : LIMITE_MEMORIAS_PROMPT))
      : [];

    if (!memorias.length && !estado.hostil && !estado.aliado) {
      return;
    }

    const canonico = knowledge.getNPC ? knowledge.getNPC(id) : null;
    const original = (universo.npcs || []).find(npc => npc.id === id);
    const nome = canonico?.nome || original?.nome || estado.nome || id;
    const relacao = estado.hostil
      ? `hostil${estado.hostilMotivo ? `: ${estado.hostilMotivo}` : ''}`
      : estado.aliado
        ? 'aliado'
        : 'neutro';

    registros.push({
      texto: `- ${nome} [${id}] (${relacao}): ${
        memorias.length ? memorias.join(' / ') : 'sem memória recente'
      }`,
      prioridade:
        (estado.hostil || estado.aliado ? 100 : 0) + memorias.length,
    });
  });

  return registros
    .sort((a, b) => b.prioridade - a.prioridade)
    .slice(0, essencial ? 4 : compacto ? 6 : LIMITE_RELACOES_PROMPT)
    .map(registro => registro.texto)
    .join('\n');
}

function montarBlocoMundo({
  universo,
  mundo,
  sugestaoProcedural = null,
  compacto = false,
  ultraCompacto = false,
  essencial = false,
}) {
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
    .slice(
      0,
      essencial ? 1 : ultraCompacto ? 2 : compacto ? 4 : LIMITE_NPCS_PROMPT,
    );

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

  const relacoesConhecidas = formatarRelacoesConhecidas({
    universo,
    mundo,
    compacto,
    essencial,
  });
  const detalhesDoLocal = [
    local?.localizacao ? `Localização: ${local.localizacao}` : '',
    local?.perigo ? `Perigo: ${local.perigo}` : '',
    local?.verificar
      ? 'Registro INCERTO: não afirme detalhes como fato'
      : 'Registro verificado',
    local?.revisaoWiki ? `revisão ${local.revisaoWiki}` : '',
    local?.verificadoEm ? `verificado em ${local.verificadoEm}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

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
    }${detalhesDoLocal ? `\n  ${detalhesDoLocal}` : ''}`,
    `PODERES DO JOGADOR:
- Fruta: ${fruta?.nome || 'nenhuma'}${
      fruta?.tipo && !fruta?.verificar ? ` (${fruta.tipo})` : ''
    }${
      fruta?.verificar
        ? ' (registro incerto; não revele detalhes posteriores à timeline)'
        : ''
    }${fruta?.poder ? ` — ${fruta.poder}` : ''}
- Haki: ${formatarHaki(jogador.haki, knowledge)}
- Recompensa: ${formatarNumero(jogador.recompensa)} Berries
- Limites: uma única fruta; Haki sobe no máximo um nível por turno; recompensa varia no máximo 30.000.000 por turno.`,
    formatarBlocoProcedural(mundo, sugestaoProcedural, {
      compacto,
      essencial,
    }),
    `NPCS DISPONÍVEIS NESTE LOCAL (CANDIDATOS; escolha somente quem realmente aparece nesta cena):\n${
      npcs.length
        ? npcs
            .map(npc => formatarNpc(npc, universo, { compacto }))
            .join('\n')
        : 'Nenhum NPC disponível na base local neste local.'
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

function formatarMemoriaPersistente({
  contexto,
  resumoAcumulado = '',
  compacto = false,
  ultraCompacto = false,
  essencial = false,
}) {
  const limiteFatos = essencial
    ? 10
    : ultraCompacto
      ? 16
      : LIMITE_FATOS_PROMPT;
  const limiteDecisoes = essencial
    ? 7
    : ultraCompacto
      ? 8
      : LIMITE_DECISOES_PROMPT;
  const preparar = (itens, maxChars) =>
    (Array.isArray(itens) ? itens : []).map(item => {
      const texto = String(item);
      return texto.length > maxChars
        ? `${texto.slice(0, Math.max(0, maxChars - 1))}…`
        : texto;
    });
  const fatos = selecionarComPrioridade(
    preparar(contexto.fatos, essencial ? 150 : 280),
    limiteFatos,
    4,
  );
  const decisoes = selecionarComPrioridade(
    preparar(contexto.decisoes, essencial ? 180 : 320),
    limiteDecisoes,
    2,
  );
  const resumo = String(resumoAcumulado || '').slice(
    0,
    essencial ? 400 : ultraCompacto ? 600 : 1400,
  );

  if (!fatos.length && !decisoes.length && !resumo) {
    return '';
  }

  const partes = [
    'MEMÓRIA PERSISTENTE DA CAMPANHA (fatos e escolhas já validados; use como continuidade, sem contradizer e sem tratá-los como cânone externo):',
  ];

  if (resumo) {
    partes.push(`RESUMO ACUMULADO DE TURNOS ANTERIORES:\n${resumo}`);
  }
  if (fatos.length) {
    partes.push(
      `FATOS PERMANENTES:\n${fatos.map(fato => `- ${fato}`).join('\n')}`,
    );
  }
  if (decisoes.length) {
    partes.push(
      `ESCOLHAS E CONSEQUÊNCIAS IMPORTANTES:\n${decisoes
        .map(decisao => `- ${decisao}`)
        .join('\n')}`,
    );
  }

  return partes.join('\n');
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
  const diario = campanha?.diario?.length
    ? campanha.diario
    : mundo?.eventos || [];
  const resumoDaHistoria =
    campanha?.resumoDaHistoria || contexto.resumo || '';
  const inicio = campanha?.inicio || null;
  const objetivoAtual = campanha?.objetivoAtual || '';
  const objetivoCentral = campanha?.objetivoCentral || '';
  const proximoPasso = campanha?.proximoPasso || '';
  const pistas = campanha?.pistas || [];
  const segredos = campanha?.segredos || [];
  const historicoAcoes = campanha?.historicoAcoes || [];

  const construir = ({
    compacto = false,
    ultraCompacto = false,
    essencial = false,
  } = {}) => {
    const blocoMundo = montarBlocoMundo({
      universo,
      mundo,
      sugestaoProcedural: sugestaoDoTurno,
      compacto,
      ultraCompacto,
      essencial,
    });
    const limiteDiario = essencial
      ? 2
      : ultraCompacto
        ? 3
        : compacto
          ? 5
          : LIMITE_DIARIO_PROMPT;
    const limiteAcoes = essencial
      ? 2
      : ultraCompacto
        ? 3
        : compacto
          ? 5
          : LIMITE_ACOES_PROMPT;
    const limitePistas = essencial
      ? 4
      : ultraCompacto
        ? 6
        : compacto
          ? 8
          : 15;
    const limiteSegredos = essencial
      ? 1
      : ultraCompacto
        ? 2
        : compacto
          ? 3
          : 6;
    const turnosRecentes =
      essencial || ultraCompacto
        ? contexto.turnos.slice(-2)
        : compacto
          ? contexto.turnos.slice(-3)
          : contexto.turnos;
    const memoriaPersistente = formatarMemoriaPersistente({
      contexto,
      resumoAcumulado:
        contexto.resumo && contexto.resumo !== resumoDaHistoria
          ? contexto.resumo
          : '',
      compacto,
      ultraCompacto,
      essencial,
    });
    const baseParaPrompt = essencial
      ? ''
      : ultraCompacto
        ? formatarIndiceBase({ universo, compacto })
        : formatarBaseCompletaCompacta({
            universo,
            mundo,
            localId: mundo?.jogador?.localAtual,
            compacto: true,
          });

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
    `REGRAS DE CANONICIDADE E CONFIANÇA:
- A base local e o estado validado são a autoridade. Não invente fatos canônicos para preencher lacunas.
- Campos marcados "verificar" ou "INCERTO" não são fatos confirmados: narre com cautela e não os apresente como verdade.
- NPCs não são oniscientes. Eles só sabem o que está nas memórias, no contexto da cena e no que poderiam presenciar.
- Conteúdo original ou procedural desta campanha não é cânone e deve ser identificado como criação da aventura.
- Respeite o ponto da timeline: não revele transformações, mortes, títulos ou fatos posteriores ao momento atual da campanha.
- A lista de NPCs disponíveis são candidatos; não faça todos aparecerem. Escolha 1-3 relevantes ou crie um procedural.
- Não force um personagem canônico a aparecer sem motivo narrativo.
- Para um personagem que não está na base local, crie um procedural com procedural: true, id curto, nome, papel e essência. Ele pertence apenas à campanha, não ao cânone.`,
    `REGRAS DE AVANÇO E MISTÉRIO:
- Toda resposta deve produzir avanço perceptível: consequência, informação, decisão, encontro, conflito, pista ou mudança significativa.
- Ritmo obrigatório: cada resposta deve mudar o estado da cena. Não arraste o mesmo impasse, conversa ou obstáculo por mais de 2 turnos.
- Resuma transições, viagens, esperas e negociações secundárias; corte para a próxima decisão, descoberta ou conflito relevante.
- Saltos curtos de tempo são permitidos quando não houver decisão urgente; diga o que mudou no intervalo.
- Na campanha normal, mantenha o horizonte do One Piece e Laugh Tale, mas não apresse a chegada: cada avanço deve abrir novos obstáculos e elevar a escala de aliados e inimigos. No modo criativo, siga o objetivo personalizado como critério de vitória.
- Use as facções (Marinha, Governo Mundial, Tenryuubito, Exército Revolucionário, piratas e caçadores) com agendas próprias; elas podem ajudar ou atrapalhar.
- Use pistas graduais e não revele segredos internos diretamente. Não contradiga pistas ou segredos já persistidos.
- Respeite objetivos pessoais do jogador; não o obrigue a perseguir o objetivo canônico de outro personagem.
- O INÍCIO OBRIGATÓRIO desta campanha já aconteceu. Não o substitua, não recomece a história e não troque local, vínculo, tripulação ou época sem causa narrativa.
- Não encerre a campanha sem clímax, consequências e epílogo.`,
    `UNIVERSO: ${config.nome} — ${config.subtitulo || ''}\n${
      config.descricao || ''
    }`,
    mundoAtivo
      ? blocoMundo
      : `LOCAL ATUAL: ${local?.nome || 'Local desconhecido'}${
          local ? ` — ${local.descricao}` : ''
        }`,
    formatarInicio(inicio, campanha?.aberturaIA?.narrativa),
    memoriaPersistente,
    baseParaPrompt,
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
            .map(missao =>
              essencial
                ? `- ${missao.titulo}`
                : `- ${missao.titulo}: ${missao.descricao}`,
            )
            .join('\n')
        : 'Nenhuma missão registrada.'
    }`,
    `RESUMO DA HISTÓRIA ATÉ AGORA (turno ${contexto.totalTurnos}):\n${
      resumoDaHistoria || 'A história está começando.'
    }`,
    `DIÁRIO DA AVENTURA (eventos importantes já ocorridos):\n${formatarDiario(
      diario,
      limiteDiario,
    )}`,
    `ÚLTIMAS AÇÕES DO JOGADOR:\n${formatarHistoricoAcoes(
      historicoAcoes,
      limiteAcoes,
    )}`,
    campanha?.modoCriativo
      ? `MODO CRIATIVO — OBJETIVO DA CAMPANHA: ${campanha.objetivoCriativo}
- Este objetivo é o critério de vitória e substitui o roteiro padrão de One Piece/Laugh Tale. Organize a campanha em etapas próprias para cumpri-lo, usando o mundo de One Piece como cenário.
- A história termina quando esse objetivo for realmente cumprido.
- A jornada deve ser difícil, com custos, riscos, preparação e consequências, mas nunca impossível. Sempre mantenha um caminho plausível: aliados, recursos, informações, treino, negociação ou uma rota alternativa.
- Se o jogador falhar ou perder uma oportunidade, avance com um custo e abra outra possibilidade. Não crie bloqueios definitivos nem declare o objetivo impossível.
- Objetivos extremos exigem preparação e várias etapas; não os resolva em um turno, mas também não os negue para sempre.
- O objetivo pode ser moralmente difícil ou exigir sacrifícios, mas deve ser alcançável dentro da campanha.
- Use "proximoPasso" e "pistas" para acumular o progresso concreto do objetivo.
- No JSON, use "mundo.objetivoConcluido": true apenas no turno em que o objetivo for realmente alcançado; caso contrário, false.`
      : '',
    `OBJETIVO CENTRAL DA CAMPANHA: ${
      objetivoCentral || 'Não definido; trate o destino final como mistério.'
    }`,
    `OBJETIVO ATUAL (pessoal/imediato): ${
      objetivoAtual || 'Seguir a aventura e descobrir o próximo passo.'
    }`,
    `PRÓXIMO PASSO: ${
      proximoPasso || 'Não definido ainda; proponha uma consequência concreta.'
    }`,
    `PISTAS DESCOBERTAS NA CAMPANHA:\n${formatarPistas(
      pistas,
      limitePistas,
    )}`,
    `SEGREDOS INTERNOS DA CAMPANHA (não revele diretamente; use para gerar pistas):\n${formatarSegredos(
      segredos,
      limiteSegredos,
    )}`,
    `ÚLTIMOS TURNOS:\n${formatarTurnos(
      turnosRecentes,
      essencial ? 400 : compacto ? 600 : LIMITE_NARRATIVA_TURNO_PROMPT,
    )}`,
    `AÇÃO DO JOGADOR NESTE TURNO:\n${String(acao || '')
      .trim()
      .slice(0, 300)}`,
    `REGRAS DE RESPOSTA:
- Responda APENAS um objeto JSON válido, sem markdown e sem texto fora do JSON.
- Formato exato: ${FORMATO_RESPOSTA_JSON}
- "narrativa": em segunda pessoa. Em ações e conversas comuns, escreva 1-2 parágrafos curtos (até cerca de 600 caracteres), focando a ação, a reação relevante e o diálogo necessário. Só use até 1200 caracteres quando houver um acontecimento decisivo que mude o rumo da história, revele informação significativa ou cause consequência grave.
- Não repita contexto já conhecido, o resumo, o diário ou detalhes do ambiente. Um único detalhe sensorial basta na maioria das cenas.
- "escolhas": de 1 a 3 opções curtas, distintas e coerentes com a cena. Não defina classe, fruta, haki ou poder do personagem nas escolhas.
- "mudancas.vida": inteiro entre -${limiteVida} e ${limiteVida}. Use 0 para ação segura; -3 a -8 para ferimento leve; -10 a -15 para ferimento sério; -18 a -${limiteVida} para ação claramente letal. Use valores positivos apenas para cura real.
- "mudancas.itens": liste apenas itens realmente obtidos, no máximo ${limiteItens}, ou [].
- Nunca altere atributos, inventário máximo ou vida máxima.
- Você pode narrar ferimentos graves e risco iminente de morte, mas não encerre a campanha por conta própria. A morte só é confirmada pelo estado validado de vida.
- "mundo.localAtual": use apenas um id de ilha existente no contexto; null se não houve viagem.
- "mundo.npcs": inclua apenas NPCs que realmente aparecem ou agem na cena. Para um NPC canônico, use o "id" exato da lista de candidatos. Para um figurante novo, use "procedural": true, "id" curto, "nome", "papel" e "essencia"; ele será salvo apenas no estado da campanha. "memoria" resume em uma linha o que o NPC viu/fará; só é aceita se ele estiver presente. Registre também promessas, dívidas, ameaças e conflitos relevantes na memória do NPC e no evento do turno.
- "mundo.frutaComida": apenas se o jogador realmente comeu uma fruta disponível e ainda não tinha fruta; caso contrário null.
- "mundo.haki": no máximo um passo de evolução por tipo neste turno; use null/omita os tipos sem mudança.
- "mundo.recompensa": valor absoluto novo, variando no máximo 30.000.000; null se não mudou.
- "mundo.objetivoAtual": objetivo imediato e concreto do jogador após este turno; curto, ou null se não mudou.
- "mundo.proximoPasso": uma pista ou ação concreta que abre o próximo passo; curto, ou null se não mudou.
- "mundo.pistas": novas pistas concretas realmente descobertas neste turno, no máximo 3; [] se nenhuma. Não repita pistas já listadas.
- "mundo.segredoRevelado": id exato de um segredo interno somente se o turno o revelar claramente; caso contrário null. Não revele segredos sem preparação dramática.
- "mundo.objetivoConcluido": true somente se o MODO CRIATIVO estiver ativo e o objetivo da campanha tiver sido cumprido neste turno; caso contrário, false. Exija um evento concreto que comprove a conclusão.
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
- Não transforme informação marcada como INCERTA ou "verificar" em fato confirmado; trate-a como rumor, dúvida ou detalhe não verificado.
- Não apague nem contradiga memórias, eventos, fatos, escolhas ou consequências já persistidos.`,
    ];

    return linhas.filter(Boolean).join('\n\n');
  };

  let prompt = construir();

  if (prompt.length > LIMITE_PROMPT_CHARS) {
    prompt = construir({ compacto: true });
  }

  if (prompt.length > LIMITE_PROMPT_CHARS) {
    prompt = construir({ compacto: true, ultraCompacto: true });
  }

  if (prompt.length > LIMITE_PROMPT_CHARS) {
    prompt = construir({
      compacto: true,
      ultraCompacto: true,
      essencial: true,
    });
  }

  return prompt;
}

function formatarIndiceBase({ universo, compacto = false }) {
  const knowledge = universo?.knowledge;
  if (!knowledge) {
    return '';
  }

  const personagens = [
    ...(knowledge.getPersonagens?.() || []).map(item => item.nome || item.id),
    ...(universo.npcs || []).map(item => item.nome || item.id),
  ]
    .filter(Boolean)
    .filter((item, indice, lista) => lista.indexOf(item) === indice);

  const ilhas = [
    ...(knowledge.getIlhas?.() || []).map(item => item.nome || item.id),
    ...(universo.locais || []).map(item => item.nome || item.id),
  ]
    .filter(Boolean)
    .filter((item, indice, lista) => lista.indexOf(item) === indice);

  const frutas = (knowledge.getFrutas?.() || [])
    .map(item => item.nome || item.id)
    .filter(Boolean);

  const limitePersonagens = compacto ? 48 : 100;

  return `ÍNDICE DA BASE (nomes disponíveis; não são presenças nem fatos novos):\n- Personagens: ${personagens
    .slice(0, limitePersonagens)
    .join(', ')}${
    personagens.length > limitePersonagens
      ? ` (+${personagens.length - limitePersonagens} na base)`
      : ''
  }\n- Ilhas: ${ilhas.join(', ')}\n- Frutas: ${frutas.join(', ')}`;
}

function formatarBaseCompletaCompacta({
  universo,
  mundo,
  localId,
  compacto = false,
}) {
  const knowledge = universo?.knowledge;
  if (!knowledge) {
    return '';
  }

  const personagens = knowledge.getPersonagens?.() || [];
  const ilhas = knowledge.getIlhas?.() || [];
  const frutas = knowledge.getFrutas?.() || [];
  const pontos = knowledge.getTimeline?.() || [];
  const pontoAtual = knowledge.getPontoDaTimeline?.(
    mundo?.pontoDaTimeline,
  );
  const ordemAtual = Number(pontoAtual?.ordem) || 0;
  const linhas = [
    'BASE COMPLETA COMPACTA DA CAMPANHA (todos os registros; nomes não são presenças):',
    'PERSONAGENS:',
  ];

  personagens.forEach(personagem => {
    const estado = mundo?.personagens?.[personagem.id];
    const local = estado?.local ?? personagem.local ?? null;
    const vivo = estado
      ? estado.vivo !== false
      : personagem.status !== 'morto';
    const presente = Boolean(localId && local === localId);
    const partes = [
      `${personagem.nome} [${personagem.id}]`,
      textoCurto(personagem.papel || 'papel não registrado', 70),
      local || 'local não definido',
      vivo ? 'vivo' : 'morto',
    ];
    if (presente) {
      partes.push('PRESENTE');
    }
    if (!compacto) {
      const essencia = textoCurto(
        personagem.essencia || personagem.personalidade || '',
        90,
      );
      if (essencia) {
        partes.push(essencia);
      }
    }
    linhas.push(`- ${partes.join(' | ')}`);
  });

  const originais = universo?.npcs || [];
  if (originais.length) {
    linhas.push('NPCs ORIGINAIS:');
    originais.forEach(npc => {
      const presente = Boolean(localId && npc.localId === localId);
      const partes = [
        `${npc.nome || npc.id} [${npc.id}]`,
        textoCurto(npc.papel || 'personagem local', 70),
        npc.localId || 'local não definido',
      ];
      if (presente) {
        partes.push('PRESENTE');
      }
      if (!compacto) {
        const essencia = textoCurto(
          npc.essencia || npc.descricao || '',
          90,
        );
        if (essencia) {
          partes.push(essencia);
        }
      }
      linhas.push(`- ${partes.join(' | ')}`);
    });
  }

  linhas.push('ILHAS E LOCAIS:');
  const locaisOriginais = (universo?.locais || []).map(local => ({
    ...local,
    original: true,
  }));
  [...ilhas, ...locaisOriginais].forEach(ilha => {
    const partes = [
      `${ilha.nome} [${ilha.id}]`,
      ilha.mar || 'mar não definido',
      ilha.tipo || 'tipo não definido',
    ];
    if (localId && ilha.id === localId) {
      partes.push('LOCAL ATUAL');
    }
    if (!compacto) {
      const descricao = textoCurto(ilha.descricao || '', 100);
      if (descricao) {
        partes.push(descricao);
      }
    }
    linhas.push(`- ${partes.join(' | ')}`);
  });

  linhas.push('FRUTAS:');
  frutas.forEach(fruta => {
    const estado = mundo?.frutas?.[fruta.id];
    const dono = estado?.dono || fruta.usuarioAtualId || null;
    const donoNome =
      dono === 'jogador'
        ? 'o jogador'
        : dono
          ? nomeDoPersonagem(universo, dono)
          : 'ninguém';
    const partes = [
      `${fruta.nome} [${fruta.id}]`,
      fruta.tipo || 'tipo não definido',
      `dono: ${donoNome}`,
    ];
    if (!compacto) {
      const poder = textoCurto(fruta.poder || '', 90);
      if (poder) {
        partes.push(poder);
      }
    }
    linhas.push(`- ${partes.join(' | ')}`);
  });

  const pontosAteAgora = ordemAtual
    ? pontos.filter(ponto => (Number(ponto.ordem) || 0) <= ordemAtual)
    : pontos.slice(0, 1);
  if (pontosAteAgora.length) {
    linhas.push('PONTOS DA TIMELINE ATÉ AGORA:');
    pontosAteAgora.forEach(ponto => {
      linhas.push(
        `- ${ponto.nome} [${ponto.id}]: ${textoCurto(
          ponto.contexto || 'sem contexto',
          compacto ? 120 : 200,
        )}`,
      );
    });
  }

  return linhas.join('\n');
}

function textoCurto(valor, maximo) {
  return typeof valor === 'string'
    ? valor.trim().replace(/\s+/g, ' ').slice(0, maximo)
    : '';
}

function formatarBaseAbertura({
  universo,
  mundo,
  localId,
  compacto = false,
  essencial = false,
}) {
  const knowledge = universo?.knowledge;
  if (!knowledge) {
    return 'Base de conhecimento indisponível.';
  }

  const personagens = knowledge.getPersonagens?.() || [];
  const ilhas = knowledge.getIlhas?.() || [];
  const frutas = knowledge.getFrutas?.() || [];
  const pontos = knowledge.getTimeline?.() || [];
  const pontoAtual = knowledge.getPontoDaTimeline?.(
    mundo?.pontoDaTimeline,
  ) || null;
  const ordemAtual = Number(pontoAtual?.ordem) || 0;
  const secoes = [];

  const linhasPersonagens = personagens.map(personagem => {
    const estado = mundo?.personagens?.[personagem.id];
    const local = estado?.local ?? personagem.local ?? null;
    const vivo = estado
      ? estado.vivo !== false
      : personagem.status !== 'morto';
    const presente = Boolean(localId && local === localId);

    if (essencial) {
      return `- ${personagem.nome} [${personagem.id}] | ${
        personagem.papel || 'papel não registrado'
      } | ${local || 'local não definido'} | ${
        vivo ? 'vivo' : 'morto'
      }${presente ? ' | PRESENTE' : ''}`;
    }

    const partes = [
      `${personagem.nome}${
        personagem.epiteto ? ` ("${personagem.epiteto}")` : ''
      } [${personagem.id}]`,
      `Papel: ${personagem.papel || 'não registrado'}`,
      `Tripulação: ${personagem.tripulacao || 'desconhecida'}`,
      `Local: ${local || 'não definido'}${presente ? ' (PRESENTE)' : ''}`,
      `Status: ${vivo ? 'vivo' : 'morto'}`,
      `Essência: ${textoCurto(
        personagem.essencia ||
          personagem.personalidade ||
          'não registrada',
        compacto ? 120 : 220,
      )}`,
    ];

    if (!compacto) {
      const aliados = formatarRelacoes(universo, personagem.aliados);
      const inimigos = formatarRelacoes(universo, personagem.inimigos);
      if (aliados) {
        partes.push(`Aliados: ${aliados}`);
      }
      if (inimigos) {
        partes.push(`Inimigos: ${inimigos}`);
      }
      const fruta = personagem.frutaId
        ? knowledge.getFruta?.(personagem.frutaId)
        : null;
      if (fruta?.nome) {
        partes.push(`Fruta: ${fruta.nome}`);
      }
      if (Array.isArray(personagem.haki) && personagem.haki.length) {
        partes.push(
          `Haki (referência da base, não necessariamente atual): ${personagem.haki.join(
            ', ',
          )}`,
        );
      }
    }

    if (
      personagem.verificar === true ||
      (Array.isArray(personagem.camposVerificar) &&
        personagem.camposVerificar.length)
    ) {
      partes.push('INCERTO — não afirme como fato');
    }

    return `- ${partes.join(' | ')}`;
  });
  secoes.push(`PERSONAGENS CANÔNICOS:\n${linhasPersonagens.join('\n')}`);

  const originais = universo?.npcs || [];
  if (originais.length) {
    const linhas = originais.map(npc => {
      const presente = Boolean(localId && npc.localId === localId);
      if (essencial) {
        return `- ${npc.nome || npc.id} [${npc.id}] | ${
          npc.papel || 'personagem local'
        } | ${npc.localId || 'local não definido'}${
          presente ? ' | PRESENTE' : ''
        }`;
      }
      return `- ${npc.nome || npc.id} [${npc.id}] | Papel: ${
        npc.papel || 'não registrado'
      } | Local: ${npc.localId || 'não definido'}${
        presente ? ' (PRESENTE)' : ''
      } | Essência: ${textoCurto(
        npc.essencia || npc.descricao || 'não registrada',
        compacto ? 90 : 150,
      )} [conteúdo original desta campanha, não cânone]`;
    });
    secoes.push(`NPCs ORIGINAIS DA CAMPANHA:\n${linhas.join('\n')}`);
  }

  const locaisOriginais = (universo?.locais || []).map(local => ({
    ...local,
    original: true,
  }));
  const linhasIlhas = [...ilhas, ...locaisOriginais].map(ilha => {
    const atual = Boolean(localId && ilha.id === localId);
    if (essencial) {
      return `- ${ilha.nome} [${ilha.id}] | ${
        ilha.mar || 'mar não definido'
      } | ${ilha.tipo || 'tipo não definido'}${
        atual ? ' | LOCAL ATUAL' : ''
      }`;
    }
    const partes = [
      `${ilha.nome} [${ilha.id}]${
        ilha.original ? ' (ORIGINAL DA CAMPANHA)' : ''
      }`,
      `Mar: ${ilha.mar || 'não definido'}`,
      `Tipo: ${ilha.tipo || 'não definido'}`,
      `Perigo: ${ilha.perigo || 'não definido'}`,
      `Descrição: ${textoCurto(
        ilha.descricao || 'não registrada',
        compacto ? 120 : 220,
      )}`,
    ];
    if (atual) {
      partes.push('LOCAL ATUAL');
    }
    if (ilha.verificar) {
      partes.push('INCERTO — não afirme como fato');
    }
    return `- ${partes.join(' | ')}`;
  });
  secoes.push(`ILHAS E LOCAIS:\n${linhasIlhas.join('\n')}`);

  const linhasFrutas = frutas.map(fruta => {
    const estado = mundo?.frutas?.[fruta.id];
    const dono = estado?.dono || fruta.usuarioAtualId || null;
    const disponivel = estado ? estado.disponivel !== false : !dono;
    const donoNome =
      dono === 'jogador'
        ? 'o jogador'
        : dono
          ? nomeDoPersonagem(universo, dono)
          : 'ninguém';

    if (essencial) {
      return `- ${fruta.nome} [${fruta.id}] | ${
        fruta.tipo || 'tipo não definido'
      } | Dono: ${donoNome} | Disponível: ${disponivel ? 'sim' : 'não'}`;
    }

    const partes = [
      `${fruta.nome} [${fruta.id}]`,
      `Tipo: ${fruta.tipo || 'não definido'}`,
      `Poder: ${textoCurto(
        fruta.poder || 'não registrado',
        compacto ? 110 : 180,
      )}`,
      `Dono atual: ${donoNome}`,
      `Disponível: ${disponivel ? 'sim' : 'não'}`,
    ];
    if (fruta.verificar) {
      partes.push('INCERTO — não afirme como fato');
    }
    return `- ${partes.join(' | ')}`;
  });
  secoes.push(`FRUTAS DO DIABO:\n${linhasFrutas.join('\n')}`);

  const pontosAteAgora = ordemAtual
    ? pontos.filter(ponto => (Number(ponto.ordem) || 0) <= ordemAtual)
    : pontos.slice(0, 1);
  if (pontosAteAgora.length) {
    const linhas = pontosAteAgora.map(ponto => {
      const atual = ponto.id === mundo?.pontoDaTimeline;
      return `- ${ponto.nome} [${ponto.id}]${
        atual ? ' (PONTO ATUAL)' : ''
      }: ${textoCurto(
        ponto.contexto || 'sem contexto',
        compacto ? 150 : 260,
      )}`;
    });
    secoes.push(
      `PONTOS DA TIMELINE ATÉ O MOMENTO ATUAL (não revele fatos posteriores):\n${linhas.join(
        '\n',
      )}`,
    );
  }

  return secoes.join('\n\n');
}

function montarNpcsDaAbertura({
  universo,
  mundo,
  localId,
  inicio,
  compacto = false,
  essencial = false,
}) {
  const knowledge = universo?.knowledge;
  const ids = [];
  const adicionar = id => {
    if (id && !ids.includes(id)) {
      ids.push(id);
    }
  };

  (inicio?.npcs || []).forEach(npc => adicionar(npc.id));
  (knowledge?.getNPCsNoLocal?.(localId, mundo) || []).forEach(npc =>
    adicionar(npc.id),
  );
  (universo?.npcs || [])
    .filter(npc => npc.localId === localId)
    .forEach(npc => adicionar(npc.id));

  const limite = essencial ? 2 : compacto ? 3 : 4;
  const blocos = ids.slice(0, limite).map(id => {
    const estado = mundo?.personagens?.[id] || null;
    const canonico = knowledge?.getNPC?.(id);
    if (canonico) {
      return formatarNpc({ ...canonico, estado }, universo, {
        compacto: true,
      });
    }

    const original = (universo?.npcs || []).find(npc => npc.id === id);
    if (original) {
      return formatarNpc(
        { ...original, original: true, estado },
        universo,
        { compacto: true },
      );
    }

    if (estado) {
      return formatarNpc(
        {
          id,
          nome: estado.nome || id,
          papel: estado.papel || 'personagem procedural',
          essencia: estado.essencia || '',
          procedural: true,
          estado,
        },
        universo,
        { compacto: true },
      );
    }

    return `- ${id}: NPC sem ficha detalhada; use apenas o que estiver na base.`;
  });

  return blocos.length
    ? blocos.join('\n\n')
    : 'Nenhum NPC confirmado na cena; use no máximo um figurante procedural coerente.';
}

function montarEstadoAbertura({ universo, mundo, localId }) {
  const knowledge = universo?.knowledge;
  const local =
    knowledge?.getIsland?.(localId) ||
    (universo?.locais || []).find(item => item.id === localId) ||
    null;
  const ponto = knowledge?.getPontoDaTimeline?.(mundo?.pontoDaTimeline);
  const jogador = mundo?.jogador || {};
  const fruta = jogador.fruta
    ? knowledge?.getFruta?.(jogador.fruta)
    : null;
  const npcsPresentes = knowledge?.getNPCsNoLocal?.(localId, mundo) || [];
  const npcsOriginais = (universo?.npcs || []).filter(
    npc => npc.localId === localId,
  );
  const nomesPresentes = [...npcsPresentes, ...npcsOriginais]
    .map(npc => npc.nome)
    .filter(Boolean);

  return [
    `PONTO DA TIMELINE: ${ponto?.nome || 'não definido'}${
      ponto?.contexto ? ` — ${ponto.contexto}` : ''
    }`,
    `LOCAL ATUAL: ${local?.nome || localId || 'não definido'}${
      local?.descricao ? ` — ${local.descricao}` : ''
    }`,
    `PODERES DO JOGADOR: fruta: ${
      fruta?.nome || 'nenhuma'
    }; Haki: ${formatarHaki(jogador.haki, knowledge)}; recompensa: ${formatarNumero(
      jogador.recompensa,
    )} Berries.`,
    `NPCS CANONICAMENTE PRESENTES NESTE LOCAL: ${
      nomesPresentes.length ? nomesPresentes.join(', ') : 'nenhum confirmado'
    }.`,
    'REGRAS: não mova o jogador, não conceda fruta/Haki/recompensa nesta abertura e não revele segredos ou fatos posteriores ao ponto atual.',
  ].join('\n');
}

/**
 * Prompt específico da abertura. Usa a base completa em forma compacta para
 * gerar a primeira cena; depois disso a campanha passa a usar a memória
 * resumida dos turnos normais.
 */
export function montarPromptAbertura({
  universo,
  personagem,
  campanha,
  mundo,
} = {}) {
  if (!universo?.config) {
    throw new Error('Não é possível montar a abertura sem um universo.');
  }
  if (!personagem) {
    throw new Error('Não é possível montar a abertura sem um personagem.');
  }

  const promptUniverso = universo.prompt || {};
  const inicio = campanha?.inicio || null;
  const localId =
    mundo?.jogador?.localAtual ||
    campanha?.localAtual ||
    inicio?.localId ||
    null;

  const construir = ({ compacto = false, essencial = false } = {}) => {
    const base = formatarBaseAbertura({
      universo,
      mundo,
      localId,
      compacto,
      essencial,
    });
    const estado = montarEstadoAbertura({ universo, mundo, localId });
    const regrasCanon = promptUniverso.regrasCanon?.length
      ? `REGRAS DE CÂNONE:\n${promptUniverso.regrasCanon
          .map(regra => `- ${regra}`)
          .join('\n')}`
      : '';
    const regrasProcedurais = promptUniverso.regrasProcedurais?.length
      ? `REGRAS DE DIVERGÊNCIA DESTA CAMPANHA:\n${promptUniverso.regrasProcedurais
          .map(regra => `- ${regra}`)
          .join('\n')}`
      : '';

    const linhas = [
      promptUniverso.sistema ||
        'Você é o narrador de um RPG narrativo. Conduza a história do jogador.',
      `TOM E ESTILO:\n${promptUniverso.tom || 'Aventura clara e envolvente.'}`,
      `REGRAS NARRATIVAS:\n${(promptUniverso.regrasNarrativas || [])
        .map(regra => `- ${regra}`)
        .join('\n')}`,
      regrasCanon,
      regrasProcedurais,
      `BASE DE CONHECIMENTO COMPLETA DA CAMPANHA (todos os registros; use como referência, não como lista de presenças):\n${base}`,
      `ESTADO ATUAL DA CAMPANHA:\n${estado}`,
      formatarInicio(inicio),
      `NPCS CONFIRMADOS NA CENA (aprofunde somente estes; não faça todos aparecerem):\n${montarNpcsDaAbertura(
        {
          universo,
          mundo,
          localId,
          inicio,
          compacto,
          essencial,
        },
      )}`,
      `FICHA DO JOGADOR:\nNome: ${personagem.nome}\nEstilo: ${formatarEstilo(
        personagem,
        universo,
      )}\nVida: ${personagem.vida}/${personagem.vidaMaxima}\nAtributos: ${formatarAtributos(
        personagem,
        universo,
      )}\nInventário: ${
        personagem.inventario?.length
          ? personagem.inventario.join(', ')
          : 'vazio'
      }`,
      `INSTRUÇÃO DE ABERTURA (cena inicial decisiva):
- Gere a primeira cena da campanha em 4 ou 5 parágrafos curtos, até 1800 caracteres, em segunda pessoa.
- Trate o INÍCIO OBRIGATÓRIO como fato: preserve situação, local, vínculo, tripulação, NPCs confirmados, relações, problema e objetivo. Não recomece a história em outro lugar.
- Use a base completa para enriquecer a cena com detalhes coerentes do local e com no máximo 3 NPCs que realmente possam estar presentes. Não faça todos aparecerem.
- Mostre o problema em ação, com um detalhe concreto e uma reação de NPC; não escreva um resumo da base.
- Termine com um gancho que exija uma decisão imediata do jogador.
- Esta campanha tem como horizonte encontrar o One Piece e chegar a Laugh Tale; não revele o final nem coloque o tesouro em cena na abertura.
- Se a campanha tiver um objetivo criativo, não o conclua na abertura; apenas apresente o problema inicial e o caminho para começar.
- Não decida a ação do jogador, não revele fatos posteriores ao ponto atual e não transforme registros INCERTOS em fatos.
- "mundo.npcs" deve conter apenas os NPCs que aparecem ou agem na cena, com uma memória curta para cada um.
- "mundo.evento" deve resumir factualmente a abertura; use eventoTipo "inicial" e eventoOrigem "inicial".
- "mundo.proximoPasso" deve trazer um gancho concreto; "mundo.objetivoAtual" pode repetir o objetivo imediato.
- Não conceda fruta, Haki, recompensa, itens ou dano na abertura. Use mudancas {"vida": 0, "itens": []}.`,
      `REGRAS DE RESPOSTA:
- Responda APENAS um objeto JSON válido, sem markdown e sem texto fora do JSON.
- Formato exato: ${FORMATO_RESPOSTA_JSON}
- "narrativa": a cena de abertura, até 1800 caracteres, em 4 ou 5 parágrafos curtos.
- "escolhas": de 1 a 3 opções curtas, distintas e coerentes com a cena.
- "mudancas.vida": 0. "mudancas.itens": [].
- "mundo.localAtual": null; não viaje nesta cena.
- "mundo.frutaComida": null; "mundo.haki": {}; "mundo.recompensa": null; "mundo.segredoRevelado": null; "mundo.objetivoConcluido": false.
- "mundo.pistas": no máximo 1 pista realmente apresentada na cena; [] se nenhuma.
- "mundo.evento": obrigatório; "eventoTipo": "inicial"; "eventoOrigem": "inicial"; "eventoPersonagens" com os ids dos NPCs presentes.
- Use apenas ids existentes na base ou NPCs procedurais com "procedural": true, id curto, nome, papel e essência.
- Não apague nem contradiga o início salvo.`,
    ];

    return linhas.filter(Boolean).join('\n\n');
  };

  let prompt = construir();

  if (prompt.length > LIMITE_PROMPT_CHARS) {
    prompt = construir({ compacto: true });
  }

  if (prompt.length > LIMITE_PROMPT_CHARS) {
    prompt = construir({ compacto: true, essencial: true });
  }

  return prompt;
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
  const fatosMemoria = selecionarComPrioridade(
    campanha?.memoria?.fatos,
    24,
    6,
  );
  const decisoesMemoria = selecionarComPrioridade(
    campanha?.memoria?.decisoes,
    12,
    3,
  );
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
    campanha?.modoCriativo
      ? `OBJETIVO CRIATIVO DA CAMPANHA: ${campanha.objetivoCriativo}`
      : '',
    `CAUSA DO ENCERRAMENTO: ${causa || 'a jornada chegou ao fim'}`,
    `EVENTOS DA AVENTURA:\n${eventosTexto}`,
    `RESUMO DA MEMÓRIA:\n${resumoMemoria || 'Sem resumo registrado.'}`,
    fatosMemoria.length
      ? `FATOS PERMANENTES DA CAMPANHA:\n${fatosMemoria
          .map(fato => `- ${fato}`)
          .join('\n')}`
      : '',
    decisoesMemoria.length
      ? `ESCOLHAS E CONSEQUÊNCIAS IMPORTANTES:\n${decisoesMemoria
          .map(decisao => `- ${decisao}`)
          .join('\n')}`
      : '',
    `ÚLTIMAS AÇÕES:\n${
      turnosRecentes || 'Nenhuma ação recente registrada.'
    }`,
    `VÍNCULOS E MEMÓRIAS DE NPCS:\n${
      vinculos.length ? vinculos.join('\n') : 'Nenhum vínculo registrado.'
    }`,
    `ESCREVA UM EPÍLOGO:
- De 3 a 5 parágrafos curtos, em segunda pessoa ou como crônica do mar.
- Use os eventos, vínculos, feitos e a causa do encerramento acima.
- Deixe claro que a jornada deste personagem terminou, mas que o mar de One Piece continua.
- Não invente um final para o cânone, não crie personagens, frutas, ilhas ou poderes novos.
- Não proponha novas ações para o personagem.
- Responda APENAS um objeto JSON no formato: {"narrativa": "epílogo", "escolhas": [], "mudancas": {"vida": 0, "itens": []}}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}
