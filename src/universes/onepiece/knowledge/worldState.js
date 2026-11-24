import charactersData from './characters.json';
import fruitsData from './fruits.json';
import timelineData from './timeline.json';
import {
  criarProcedural,
  gerarSeed,
  hashString,
  normalizarProcedural,
} from '../../../engine/procedural';
import { normalizarEventos } from '../../../engine/eventLog';

/**
 * Estado inicial da campanha, derivado da timeline e das frutas.
 *
 * A campanha guarda "versaoBase" para não mudar silenciosamente quando a
 * enciclopédia for atualizada. Daqui em diante, só worldRules.validarMundo()
 * pode alterar este objeto.
 */

export const PONTO_PADRAO = 'romance-dawn';

const personagens = Array.isArray(charactersData.personagens)
  ? charactersData.personagens
  : [];
const frutas = Array.isArray(fruitsData.frutas) ? fruitsData.frutas : [];
const pontosDaTimeline = Array.isArray(timelineData.pontos)
  ? timelineData.pontos
  : [];
const versaoBase = charactersData.versaoBase || '1.0.0';

function acharPonto(id) {
  return pontosDaTimeline.find(item => item.id === id) || null;
}

function agoraISO(agora) {
  try {
    return new Date(agora).toISOString();
  } catch (erro) {
    return new Date().toISOString();
  }
}

function personagemNoPonto(personagem, ponto) {
  const definicao = ponto?.personagens?.[personagem.id];
  if (!definicao) {
    return {
      vivo: personagem.status !== 'morto',
      local: personagem.local || null,
    };
  }

  return {
    vivo:
      definicao.vivo === undefined
        ? personagem.status !== 'morto'
        : Boolean(definicao.vivo),
    local:
      definicao.local === undefined ? personagem.local || null : definicao.local,
  };
}

export function criarEstadoInicial(
  pontoDaTimeline = PONTO_PADRAO,
  agora = Date.now(),
  opcoes = {},
) {
  const ponto = acharPonto(pontoDaTimeline) || pontosDaTimeline[0] || null;

  if (!ponto) {
    throw new Error('A base de conhecimento não possui pontos de timeline.');
  }

  const estadoPersonagens = {};
  personagens.forEach(personagem => {
    const definicao = personagemNoPonto(personagem, ponto);
    estadoPersonagens[personagem.id] = {
      vivo: definicao.vivo,
      local: definicao.local,
      hostil: false,
      hostilMotivo: null,
      aliado: false,
      memorias: [],
    };
  });

  const estadoFrutas = {};
  frutas.forEach(fruta => {
    const listadaNoPonto =
      ponto.frutas &&
      Object.prototype.hasOwnProperty.call(ponto.frutas, fruta.id);

    let dono = null;
    if (listadaNoPonto) {
      dono = ponto.frutas[fruta.id] || null;
    } else if (
      fruta.usuarioAtualId &&
      estadoPersonagens[fruta.usuarioAtualId]?.vivo
    ) {
      dono = fruta.usuarioAtualId;
    }

    estadoFrutas[fruta.id] = {
      disponivel: !dono,
      dono: dono || null,
    };
  });

  const localInicial =
    ponto.localInicial ||
    personagens.find(item => item.local)?.local ||
    null;

  const procedural = criarProcedural({
    seed: opcoes.seed || gerarSeed(agora),
    nivelDivergencia: opcoes.nivelDivergencia,
    contadorEventos: 0,
  });

  return {
    versaoBase,
    pontoDaTimeline: ponto.id,
    criadoEm: agoraISO(agora),
    atualizadoEm: agoraISO(agora),
    procedural,
    frutas: estadoFrutas,
    personagens: estadoPersonagens,
    jogador: {
      fruta: null,
      haki: {
        observacao: 0,
        armamento: 0,
        rei: 0,
      },
      recompensa: 0,
      tripulacao: [],
      aliados: [],
      inimigos: [],
      localAtual: localInicial,
    },
    eventos: [],
  };
}

export function clonarMundo(mundo) {
  if (!mundo || typeof mundo !== 'object') {
    return null;
  }

  return {
    ...mundo,
    frutas: Object.fromEntries(
      Object.entries(mundo.frutas || {}).map(([id, fruta]) => [
        id,
        { ...(fruta || {}) },
      ]),
    ),
    personagens: Object.fromEntries(
      Object.entries(mundo.personagens || {}).map(([id, personagem]) => [
        id,
        {
          ...(personagem || {}),
          memorias: Array.isArray(personagem?.memorias)
            ? [...personagem.memorias]
            : [],
        },
      ]),
    ),
    jogador: {
      ...(mundo.jogador || {}),
      haki: { ...(mundo.jogador?.haki || {}) },
      tripulacao: Array.isArray(mundo.jogador?.tripulacao)
        ? [...mundo.jogador.tripulacao]
        : [],
      aliados: Array.isArray(mundo.jogador?.aliados)
        ? [...mundo.jogador.aliados]
        : [],
      inimigos: Array.isArray(mundo.jogador?.inimigos)
        ? [...mundo.jogador.inimigos]
        : [],
    },
    eventos: Array.isArray(mundo.eventos)
      ? mundo.eventos.map(evento =>
          evento && typeof evento === 'object'
            ? {
                ...evento,
                personagens: Array.isArray(evento.personagens)
                  ? [...evento.personagens]
                  : [],
              }
            : evento,
        )
      : [],
  };
}

export function normalizarMundo(mundo) {
  const novo = clonarMundo(mundo);
  if (!novo) {
    return null;
  }

  novo.versaoBase = novo.versaoBase || versaoBase;
  novo.pontoDaTimeline = novo.pontoDaTimeline || PONTO_PADRAO;

  Object.entries(novo.personagens).forEach(([id, estado]) => {
    novo.personagens[id] = {
      vivo: estado.vivo !== false,
      local: typeof estado.local === 'string' ? estado.local : null,
      hostil: Boolean(estado.hostil),
      hostilMotivo:
        typeof estado.hostilMotivo === 'string' ? estado.hostilMotivo : null,
      aliado: Boolean(estado.aliado),
      memorias: Array.isArray(estado.memorias)
        ? estado.memorias
            .map(memoria =>
              typeof memoria === 'string' ? memoria : memoria?.texto,
            )
            .filter(memoria => typeof memoria === 'string' && memoria.trim())
            .slice(-20)
        : [],
    };
  });

  novo.jogador.fruta =
    typeof novo.jogador.fruta === 'string' && novo.jogador.fruta
      ? novo.jogador.fruta
      : null;
  novo.jogador.localAtual =
    typeof novo.jogador.localAtual === 'string'
      ? novo.jogador.localAtual
      : null;
  novo.jogador.recompensa = Math.max(
    0,
    Number.isFinite(Number(novo.jogador.recompensa))
      ? Math.round(Number(novo.jogador.recompensa))
      : 0,
  );
  novo.jogador.haki = ['observacao', 'armamento', 'rei'].reduce(
    (saida, chave) => {
      const nivel = Number(novo.jogador.haki?.[chave]);
      saida[chave] = Number.isFinite(nivel)
        ? Math.min(5, Math.max(0, Math.round(nivel)))
        : 0;
      return saida;
    },
    {},
  );

  Object.entries(novo.frutas).forEach(([id, fruta]) => {
    novo.frutas[id] = {
      disponivel: fruta?.disponivel !== false,
      dono: typeof fruta?.dono === 'string' ? fruta.dono : null,
    };
  });

  novo.eventos = normalizarEventos(novo.eventos);

  const seedCompatibilidade = `compat-${hashString(
    `${novo.criadoEm || ''}|${novo.pontoDaTimeline || ''}|${
      novo.jogador.localAtual || ''
    }`,
  ).toString(36)}`;

  novo.procedural = normalizarProcedural(
    novo.procedural,
    seedCompatibilidade,
    novo.eventos,
  );

  return novo;
}
