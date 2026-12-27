import { resolverTurnoCombate } from './combate';
import { normalizarEventos } from './eventLog';
import { hashString } from './procedural';

/**
 * Integra o motor de combate ao estado persistente do mundo.
 *
 * Cada ação do jogador (atacar, defender ou fugir) resolve um turno do
 * combate por turnos. Ao terminar, o resultado vira um evento do mundo e o
 * NPC derrotado deixa de ser hostil. A narrativa e a memória da campanha são
 * atualizadas pelo GameContext, que também persiste tudo.
 */

function clonarParaCombate(mundo) {
  return {
    ...mundo,
    jogador: { ...(mundo?.jogador || {}) },
    personagens: Object.fromEntries(
      Object.entries(mundo?.personagens || {}).map(([id, estado]) => [
        id,
        {
          ...(estado || {}),
          memorias: Array.isArray(estado?.memorias)
            ? [...estado.memorias]
            : [],
        },
      ]),
    ),
    eventos: Array.isArray(mundo?.eventos) ? [...mundo.eventos] : [],
    procedural: { ...(mundo?.procedural || {}) },
  };
}

export function resolverAcaoCombateNoMundo({
  mundo,
  personagem,
  acao = 'atacar',
  universo,
  rng = Math.random,
  agora = Date.now(),
  resumos = {},
  memoriaDerrotado = '',
} = {}) {
  if (!mundo?.combate?.ativo) {
    return {
      mundo,
      personagem,
      combate: mundo?.combate || null,
      eventos: [],
      resultado: mundo?.combate?.resultado || null,
      eventoFinal: null,
    };
  }

  const resolucao = resolverTurnoCombate({
    combate: mundo.combate,
    personagem,
    acao,
    universo,
    rng,
  });
  const novo = clonarParaCombate(mundo);
  novo.combate = {
    ...resolucao.combate,
    inimigo: { ...(resolucao.combate?.inimigo || {}) },
    log: Array.isArray(resolucao.combate?.log)
      ? resolucao.combate.log.slice(-30)
      : [],
    atualizadoEm: new Date(agora).toISOString(),
  };

  const resultado = resolucao.resultado || null;
  let eventoFinal = null;
  const agoraIso = new Date(agora).toISOString();

  if (resultado) {
    const nome = novo.combate.inimigo?.nome || 'Inimigo';
    const idNpc = novo.combate.inimigo?.id || '';
    const estadoNpc = idNpc ? novo.personagens[idNpc] : null;

    if (estadoNpc && resultado === 'vitoria') {
      estadoNpc.hostil = false;
      estadoNpc.hostilMotivo = null;
      const memoria = String(
        memoriaDerrotado || 'Foi derrotado pelo jogador em combate.',
      )
        .trim()
        .slice(0, 240);
      const memorias = Array.isArray(estadoNpc.memorias)
        ? estadoNpc.memorias
        : [];
      const jaExiste = memoria
        ? memorias.some(
            item => String(item).toLowerCase() === memoria.toLowerCase(),
          )
        : true;
      estadoNpc.memorias = (jaExiste ? memorias : [...memorias, memoria]).slice(
        -20,
      );
    }

    const resumoBase =
      resultado === 'vitoria'
        ? `O jogador venceu ${nome} em combate.`
        : resultado === 'fuga'
          ? `O jogador fugiu do combate contra ${nome}.`
          : `O jogador foi derrotado por ${nome} em combate.`;
    const resumo =
      typeof resumos?.[resultado] === 'string' && resumos[resultado].trim()
        ? resumos[resultado].trim().slice(0, 400)
        : resumoBase;
    const ordem = (Number(novo.procedural?.contadorEventos) || 0) + 1;
    const evento = {
      id: `evt-${ordem}-${hashString(
        `${resumo}|combate|${idNpc}|${agoraIso}`,
      ).toString(36)}`,
      ordem,
      tipo: 'combate',
      resumo,
      personagens: idNpc ? [idNpc] : [],
      causaId: null,
      origem: 'jogador',
      local: novo.jogador?.localAtual || null,
      em: agoraIso,
    };
    const eventos = normalizarEventos([...(novo.eventos || []), evento]);
    novo.eventos = eventos.slice(-200);
    const ultimo = eventos[eventos.length - 1] || null;
    eventoFinal = ultimo && ultimo.resumo === resumo ? ultimo : null;
    if (novo.procedural) {
      novo.procedural.contadorEventos = Math.max(
        Number(novo.procedural.contadorEventos) || 0,
        Number(ultimo?.ordem) || ordem,
      );
    }
  }

  novo.atualizadoEm = agoraIso;

  return {
    mundo: novo,
    personagem: resolucao.personagem,
    combate: novo.combate,
    eventos: resolucao.eventos || [],
    resultado,
    eventoFinal,
  };
}
