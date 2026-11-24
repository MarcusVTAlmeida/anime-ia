/* eslint-disable no-bitwise */
import { normalizarEventos } from './eventLog';

/**
 * Aleatoriedade procedural controlada por seed.
 *
 * Este módulo NÃO altera o mundo. Ele apenas sugere uma situação local
 * coerente com os dados existentes; a IA pode usá-la na narrativa e o
 * worldRules decide se algo entra no estado persistente.
 */

export const NIVEIS_DIVERGENCIA = ['baixo', 'medio', 'alto'];

const PERFIS = {
  baixo: {
    chance: 0.15,
    tipos: ['ambiente', 'oportunidade'],
    maxPersonagens: 1,
  },
  medio: {
    chance: 0.32,
    tipos: ['ambiente', 'oportunidade', 'encontro', 'conflito'],
    maxPersonagens: 1,
  },
  alto: {
    chance: 0.5,
    tipos: ['ambiente', 'oportunidade', 'encontro', 'conflito'],
    maxPersonagens: 2,
  },
};

const CLIMAS = [
  'Uma névoa densa',
  'Uma chuva forte',
  'Uma rajada seca',
  'Uma maré agitada',
];

export function hashString(texto) {
  let hash = 2166136261;
  const valor = String(texto || '');

  for (let indice = 0; indice < valor.length; indice += 1) {
    hash ^= valor.charCodeAt(indice);
    hash = Math.imul(hash, 16777619);
  }

  return hash >>> 0;
}

export function criarRng(seed) {
  let estado =
    typeof seed === 'number' && Number.isFinite(seed)
      ? seed >>> 0
      : hashString(seed);

  return function rng() {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let valor = estado;
    valor = Math.imul(valor ^ (valor >>> 15), valor | 1);
    valor ^= valor + Math.imul(valor ^ (valor >>> 7), valor | 61);
    return ((valor ^ (valor >>> 14)) >>> 0) / 4294967296;
  };
}

function numeroInteiro(valor, padrao = 0) {
  const numero = Number(valor);
  return Number.isFinite(numero) ? Math.round(numero) : padrao;
}

export function normalizarNivelDivergencia(nivel) {
  return NIVEIS_DIVERGENCIA.includes(nivel) ? nivel : 'medio';
}

export function gerarSeed(agora = Date.now()) {
  const tempo = numeroInteiro(agora, Date.now()).toString(36);
  const aleatorio = Math.floor(Math.random() * 0xffffffff).toString(36);
  return `seed-${tempo}-${aleatorio}`;
}

export function criarProcedural({
  seed,
  nivelDivergencia = 'medio',
  contadorEventos = 0,
} = {}) {
  const seedNormalizada =
    typeof seed === 'string' && seed.trim()
      ? seed.trim()
      : typeof seed === 'number' && Number.isFinite(seed)
        ? String(seed)
        : gerarSeed();

  return {
    seed: seedNormalizada,
    nivelDivergencia: normalizarNivelDivergencia(nivelDivergencia),
    contadorEventos: Math.max(0, numeroInteiro(contadorEventos)),
  };
}

export function normalizarProcedural(valor, fallbackSeed, eventos = []) {
  const bruto = valor && typeof valor === 'object' ? valor : {};
  const eventosNormalizados = normalizarEventos(eventos);
  const ultimoEvento = eventosNormalizados.reduce(
    (maior, evento) => Math.max(maior, numeroInteiro(evento.ordem)),
    0,
  );
  const seedBruta =
    typeof bruto.seed === 'string' && bruto.seed.trim()
      ? bruto.seed.trim()
      : typeof bruto.seed === 'number' && Number.isFinite(bruto.seed)
        ? String(bruto.seed)
        : null;

  return {
    seed: seedBruta || String(fallbackSeed || 'seed-compatibilidade'),
    nivelDivergencia: normalizarNivelDivergencia(bruto.nivelDivergencia),
    contadorEventos: Math.max(
      0,
      numeroInteiro(bruto.contadorEventos),
      ultimoEvento,
    ),
  };
}

function localDaCampanha(universo, mundo) {
  const localId = mundo?.jogador?.localAtual;
  if (!localId) {
    return null;
  }

  const knowledge = universo?.knowledge;
  const canonico =
    knowledge?.getIsland && typeof knowledge.getIsland === 'function'
      ? knowledge.getIsland(localId)
      : null;
  const original = (universo?.locais || []).find(
    local => local?.id === localId,
  );
  const local = canonico || original;

  if (!local) {
    return null;
  }

  return {
    id: localId,
    nome: local.nome || localId,
    descricao: local.descricao || '',
    perigo: local.perigo || local.perigoAmbiental || 'Baixo',
    verificar: local.verificar === true,
  };
}

function npcsDaCena(universo, mundo, localId) {
  const knowledge = universo?.knowledge;
  const canonicos =
    knowledge?.getNPCsNoLocal && typeof knowledge.getNPCsNoLocal === 'function'
      ? knowledge.getNPCsNoLocal(localId, mundo)
      : [];

  const originais = (universo?.npcs || [])
    .filter(npc => npc?.localId === localId)
    .map(npc => ({
      ...npc,
      estado: mundo?.personagens?.[npc.id] || null,
    }));

  const vistos = new Set();

  return [...canonicos, ...originais]
    .filter(npc => {
      if (!npc?.id || vistos.has(npc.id)) {
        return false;
      }
      vistos.add(npc.id);
      if (npc.estado?.vivo === false) {
        return false;
      }
      return npc.verificar !== true;
    })
    .slice(0, 8);
}

function chaveDoEvento(evento) {
  return [
    evento?.tipo || '',
    evento?.local || '',
    Array.isArray(evento?.personagens)
      ? evento.personagens.slice().sort().join(',')
      : '',
  ].join('|');
}

function repertorioRecente(mundo) {
  return normalizarEventos(mundo?.eventos).slice(-8);
}

function conflitaComRecente(candidato, recentes) {
  const chave = chaveDoEvento(candidato);
  const resumo = String(candidato.resumo || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  return recentes.some((evento, indice) => {
    const resumoEvento = String(evento.resumo || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

    if (resumo && resumo === resumoEvento) {
      return true;
    }

    return indice >= recentes.length - 4 && chaveDoEvento(evento) === chave;
  });
}

function montarCandidatos({ local, npcs, perfil, rng }) {
  const candidatos = [];
  const tipos = new Set(perfil.tipos);

  if (tipos.has('ambiente') && !local.verificar) {
    const clima = CLIMAS[Math.floor(rng() * CLIMAS.length)] || CLIMAS[0];
    candidatos.push({
      tipo: 'ambiente',
      resumo: `${clima} muda o ritmo de ${local.nome}. A situação pede uma reação sua.`,
      personagens: [],
      local: local.id,
    });
  }

  if (!npcs.length) {
    return candidatos;
  }

  const indice = Math.floor(rng() * npcs.length);
  const npc = npcs[indice];
  const grupo = npc.tripulacao ? ` (${npc.tripulacao})` : '';
  const parceiro =
    perfil.maxPersonagens > 1 && npcs.length > 1
      ? npcs[(indice + 1) % npcs.length]
      : null;
  const perigoLocal =
    local.perigo && !/baixo/i.test(String(local.perigo))
      ? ` O perigo local (${local.perigo}) aumenta a tensão.`
      : '';

  if (tipos.has('oportunidade')) {
    candidatos.push({
      tipo: 'oportunidade',
      resumo: `${npc.nome}${grupo} procura uma mão para resolver um problema pequeno em ${local.nome}.`,
      personagens: [npc.id],
      local: local.id,
    });
  }

  if (tipos.has('encontro')) {
    candidatos.push({
      tipo: 'encontro',
      resumo: `${npc.nome}${grupo} cruza seu caminho em ${local.nome} e observa você antes de falar.`,
      personagens: [npc.id],
      local: local.id,
    });
  }

  if (tipos.has('conflito')) {
    const personagens = parceiro ? [npc.id, parceiro.id] : [npc.id];
    candidatos.push({
      tipo: 'conflito',
      resumo: parceiro
        ? `${npc.nome} e ${parceiro.nome} discutem em ${local.nome}; a tensão pode escalar.${perigoLocal}`
        : `Um atrito local começa perto de ${npc.nome}, em ${local.nome}.${perigoLocal}`,
      personagens,
      local: local.id,
    });
  }

  return candidatos;
}

/**
 * Retorna uma sugestão procedural ou null. A decisão depende apenas da seed,
 * do turno, do estado atual e da ação — portanto é determinística.
 */
export function sugerirEventoProcedural({
  universo,
  mundo,
  acao,
  turno,
} = {}) {
  if (!mundo || !mundo.jogador) {
    return null;
  }

  const procedural = normalizarProcedural(
    mundo.procedural,
    `compat-${hashString(
      `${mundo.criadoEm || ''}|${mundo.pontoDaTimeline || ''}|${
        mundo.jogador.localAtual || ''
      }`,
    ).toString(36)}`,
    mundo.eventos,
  );
  const perfil = PERFIS[procedural.nivelDivergencia] || PERFIS.medio;
  const local = localDaCampanha(universo, mundo);

  if (!local || local.verificar) {
    return null;
  }

  const npcs = npcsDaCena(universo, mundo, local.id);
  const numeroTurno = Math.max(1, numeroInteiro(turno, 1));
  const rng = criarRng(
    `${procedural.seed}|${numeroTurno}|${local.id}|${String(acao || '')}|${
      procedural.nivelDivergencia
    }`,
  );

  if (rng() >= perfil.chance) {
    return null;
  }

  const recentes = repertorioRecente(mundo);
  const candidatos = montarCandidatos({
    local,
    npcs,
    perfil,
    rng,
  }).filter(candidato => !conflitaComRecente(candidato, recentes));

  if (!candidatos.length) {
    return null;
  }

  const escolhido = candidatos[Math.floor(rng() * candidatos.length)];
  const id = `proc-${numeroTurno}-${hashString(
    `${procedural.seed}|${escolhido.tipo}|${escolhido.resumo}`,
  ).toString(36)}`;

  return {
    id,
    tipo: escolhido.tipo,
    resumo: escolhido.resumo,
    personagens: escolhido.personagens.slice(0, perfil.maxPersonagens),
    local: escolhido.local,
    origem: 'procedural',
    nivelDivergencia: procedural.nivelDivergencia,
    seed: procedural.seed,
  };
}
