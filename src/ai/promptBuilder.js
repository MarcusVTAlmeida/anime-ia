import { obterContextoMemoria } from './memory';

/**
 * Monta o prompt enviado à IA. O construtor é genérico: todo o conteúdo
 * específico do anime vem de universo.config, universo.prompt e dos JSONs.
 *
 * Quando o mundo persistente está disponível (universo.knowledge + mundo),
 * entra apenas o recorte relevante ao turno: ilha atual, NPCs presentes,
 * memórias, poderes do jogador e regras de consistência.
 */

const LIMITE_NPCS_PROMPT = 5;
const LIMITE_MEMORIAS_PROMPT = 5;
const LIMITE_MORTOS_PROMPT = 12;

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
    ? estado.memorias.slice(-LIMITE_MEMORIAS_PROMPT)
    : [];
  const alcunha = npc.epiteto || npc.apelido || null;

  const linhas = [
    `- ${npc.nome}${alcunha ? ` ("${alcunha}")` : ''} [id: ${npc.id}]`,
    `  Papel: ${npc.papel || 'não registrado'}${
      npc.descricao ? ` | Aparência/resumo: ${npc.descricao}` : ''
    }`,
    `  Tripulação: ${npc.tripulacao || 'desconhecida'} | Status: ${
      estado.vivo === false ? 'morto' : 'vivo'
    } | Atitude: ${formatarAtitude(estado)}`,
    `  Fruta: ${fruta || 'nenhuma registrada'} | Haki: ${haki}`,
    `  Personalidade: ${npc.personalidade || 'não registrada (não afirme em detalhes)'}`,
    `  Local: ${npc.local || 'desconhecido'}${
      npc.verificar
        ? ` | Dados incertos: ${(npc.camposVerificar || []).join(', ')}`
        : ''
    }`,
  ];

  if (memorias.length) {
    linhas.push(`  Memórias sobre o jogador: ${memorias.join(' / ')}`);
  }

  return linhas.join('\n');
}

function montarBlocoMundo({ universo, mundo }) {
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

  const linhas = [
    `ESTADO DO MUNDO (canônico, base ${mundo.versaoBase || knowledge.versaoBase || '?'}):`,
    ponto
      ? `Ponto da timeline: ${ponto.nome}${
          ponto.contexto ? ` — ${ponto.contexto}` : ''
        }`
      : 'Ponto da timeline não informado.',
    `Ilha atual: ${nomeDoLocal}${
      descricaoDoLocal ? ` — ${descricaoDoLocal}` : ''
    }${local?.mar ? ` (${local.mar})` : ''}`,
    `PODERES DO JOGADOR:
- Fruta: ${fruta?.nome || 'nenhuma'}${fruta?.poder ? ` (${fruta.poder})` : ''}
- Haki: ${formatarHaki(jogador.haki, knowledge)}
- Recompensa: ${formatarNumero(jogador.recompensa)} Berries
- Limites: uma única fruta; Haki sobe no máximo um nível por turno; recompensa varia no máximo 30.000.000 por turno.`,
    `NPCS PRESENTES NESTA ILHA:\n${
      npcs.length
        ? npcs.map(formatarNpc).join('\n')
        : 'Nenhum NPC canônico registrado neste local.'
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
  const blocoMundo = montarBlocoMundo({ universo, mundo });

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
                    }: ${npc.papel}. ${npc.descricao}`,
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
      contexto.resumo || 'A história está começando.'
    }`,
    `ÚLTIMOS TURNOS:\n${formatarTurnos(contexto.turnos)}`,
    `AÇÃO DO JOGADOR NESTE TURNO:\n${String(acao || '')
      .trim()
      .slice(0, 300)}`,
    `REGRAS DE RESPOSTA:
- Responda APENAS um objeto JSON válido, sem markdown e sem texto fora do JSON.
- Formato exato: {"narrativa": string, "escolhas": string[], "mudancas": {"vida": number, "itens": string[]}, "mundo": {"localAtual": string|null, "npcs": [{"id": string, "hostil": boolean, "hostilMotivo": string, "aliado": boolean, "vivo": boolean, "memoria": string}], "frutaComida": string|null, "haki": {"observacao": number|string, "armamento": number|string, "rei": number|string}, "recompensa": number|null, "evento": string|null}}
- "narrativa": no máximo 1200 caracteres, em segunda pessoa.
- "escolhas": de 1 a 4 opções curtas e distintas para o próximo passo.
- "mudancas.vida": inteiro entre -${limiteVida} e ${limiteVida}. Use 0 quando não houver dano ou cura real.
- "mudancas.itens": liste apenas itens realmente obtidos, no máximo ${limiteItens}, ou [].
- Nunca altere atributos, inventário máximo ou vida máxima.
- "mundo.localAtual": use apenas um id de ilha existente no contexto; null se não houve viagem.
- "mundo.npcs": inclua apenas NPCs presentes na cena e use o "id" exato do contexto. "memoria" resume em uma linha o que o NPC viu/fará; só é aceita se ele estiver presente.
- "mundo.frutaComida": apenas se o jogador realmente comeu uma fruta disponível e ainda não tinha fruta; caso contrário null.
- "mundo.haki": no máximo um passo de evolução por tipo neste turno; use null/omita os tipos sem mudança.
- "mundo.recompensa": valor absoluto novo, variando no máximo 30.000.000; null se não mudou.
- "mundo.evento": uma linha curta com o fato relevante do turno (ataque, ajuda, traição, recrutamento, morte, viagem). Obrigatório quando mudar hostil/aliado/vivo.`,
  ];

  return linhas.filter(Boolean).join('\n\n');
}
