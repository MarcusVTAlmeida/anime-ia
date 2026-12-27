import AsyncStorage from '@react-native-async-storage/async-storage';
import { sincronizarMundo } from './firebaseSync';

/**
 * Persistência do estado do mundo (campanha canônica).
 *
 * Separado de gameStorage porque o mundo pertence a um par
 * (universo, personagem): cada personagem tem sua própria linha do tempo.
 */

const PREFIXO = '@anime-ia';
const ATRASO_SYNC_MS = 2500;
const PENDENTES = new Map();

const CHAVES = {
  mundo: (universoId, personagemId) =>
    `${PREFIXO}/mundos/${universoId}/${personagemId}`,
};

/**
 * A sincronização com o Firestore é agrupada por personagem: vários
 * salvamentos seguidos (ex.: abertura + missões + turno) geram um único
 * envio com o estado mais recente. Ao sair do app, o App.js chama
 * flushSincronizacoesPendentes() para não perder o último envio.
 */
function agendarSincronizacao(universoId, personagemId, mundo) {
  const chave = `${universoId}|${personagemId}`;
  const anterior = PENDENTES.get(chave);
  if (anterior?.timer) {
    clearTimeout(anterior.timer);
  }
  const timer = setTimeout(() => {
    PENDENTES.delete(chave);
    sincronizarMundo(universoId, personagemId, mundo).catch(() => {});
  }, ATRASO_SYNC_MS);
  if (timer && typeof timer.unref === 'function') {
    timer.unref();
  }
  PENDENTES.set(chave, { timer, universoId, personagemId, mundo });
}

export function flushSincronizacoesPendentes() {
  const envios = [];
  for (const [chave, pendente] of [...PENDENTES.entries()]) {
    clearTimeout(pendente.timer);
    PENDENTES.delete(chave);
    envios.push(
      Promise.resolve(
        sincronizarMundo(
          pendente.universoId,
          pendente.personagemId,
          pendente.mundo,
        ),
      ).catch(() => {}),
    );
  }
  return Promise.all(envios);
}

export function cancelarSincronizacoesPendentes() {
  for (const pendente of PENDENTES.values()) {
    clearTimeout(pendente.timer);
  }
  PENDENTES.clear();
}

function validarChaves(universoId, personagemId) {
  if (!universoId || typeof universoId !== 'string') {
    throw new Error('Universo inválido para salvar o mundo.');
  }
  if (!personagemId || typeof personagemId !== 'string') {
    throw new Error('Personagem inválido para salvar o mundo.');
  }
}

const CAMPOS_PADRAO_PERSONAGEM = [
  'vivo',
  'local',
  'hostil',
  'hostilMotivo',
  'aliado',
  'memorias',
];

/**
 * Compacta o estado dos personagens antes de persistir: remove os campos que
 * estão no valor padrão (vivo, não hostil, sem memórias etc.). Isso reduz
 * bastante o JSON salvo no AsyncStorage e enviado ao Firestore, já que cada
 * mundo guarda todos os personagens do universo. A expansão em
 * `descompactarMundo` restaura exatamente o formato usado pelo jogo.
 */
export function compactarEstadoPersonagem(estado) {
  if (!estado || typeof estado !== 'object' || Array.isArray(estado)) {
    return estado;
  }
  const compacto = { ...estado };
  if (compacto.vivo !== false) {
    delete compacto.vivo;
  }
  if (compacto.hostil !== true) {
    delete compacto.hostil;
  }
  if (!compacto.hostilMotivo) {
    delete compacto.hostilMotivo;
  }
  if (compacto.aliado !== true) {
    delete compacto.aliado;
  }
  if (Array.isArray(compacto.memorias) && compacto.memorias.length === 0) {
    delete compacto.memorias;
  }
  return compacto;
}

export function descompactarEstadoPersonagem(estado) {
  if (!estado || typeof estado !== 'object' || Array.isArray(estado)) {
    return estado;
  }
  const extras = {};
  Object.keys(estado).forEach(chave => {
    if (!CAMPOS_PADRAO_PERSONAGEM.includes(chave)) {
      extras[chave] = estado[chave];
    }
  });
  return {
    vivo: estado.vivo !== false,
    local: typeof estado.local === 'string' ? estado.local : null,
    hostil: Boolean(estado.hostil),
    hostilMotivo:
      typeof estado.hostilMotivo === 'string' ? estado.hostilMotivo : null,
    aliado: Boolean(estado.aliado),
    memorias: Array.isArray(estado.memorias) ? estado.memorias : [],
    ...extras,
  };
}

export function compactarMundo(mundo) {
  if (
    !mundo ||
    typeof mundo !== 'object' ||
    Array.isArray(mundo) ||
    !mundo.personagens ||
    typeof mundo.personagens !== 'object' ||
    Array.isArray(mundo.personagens)
  ) {
    return mundo;
  }
  return {
    ...mundo,
    personagens: Object.fromEntries(
      Object.entries(mundo.personagens).map(([id, estado]) => [
        id,
        compactarEstadoPersonagem(estado),
      ]),
    ),
  };
}

export function descompactarMundo(mundo) {
  if (
    !mundo ||
    typeof mundo !== 'object' ||
    Array.isArray(mundo) ||
    !mundo.personagens ||
    typeof mundo.personagens !== 'object' ||
    Array.isArray(mundo.personagens)
  ) {
    return mundo;
  }
  return {
    ...mundo,
    personagens: Object.fromEntries(
      Object.entries(mundo.personagens).map(([id, estado]) => [
        id,
        descompactarEstadoPersonagem(estado),
      ]),
    ),
  };
}

export async function salvarMundo(universoId, personagemId, mundo) {
  validarChaves(universoId, personagemId);

  if (!mundo || typeof mundo !== 'object' || Array.isArray(mundo)) {
    throw new Error('Estado do mundo inválido para salvar.');
  }

  const compacto = compactarMundo(mundo);

  await AsyncStorage.setItem(
    CHAVES.mundo(universoId, personagemId),
    JSON.stringify(compacto),
  );

  agendarSincronizacao(universoId, personagemId, compacto);
  return mundo;
}

export async function carregarMundo(universoId, personagemId) {
  if (!universoId || !personagemId) {
    return null;
  }

  try {
    const bruto = await AsyncStorage.getItem(
      CHAVES.mundo(universoId, personagemId),
    );
    if (!bruto) {
      return null;
    }
    const mundo = descompactarMundo(JSON.parse(bruto));
    return mundo && typeof mundo === 'object' && !Array.isArray(mundo)
      ? mundo
      : null;
  } catch (erro) {
    return null;
  }
}

export async function removerMundo(universoId, personagemId) {
  if (!universoId || !personagemId) {
    return false;
  }

  await AsyncStorage.removeItem(CHAVES.mundo(universoId, personagemId));
  return true;
}

export const worldStorage = {
  salvarMundo,
  carregarMundo,
  removerMundo,
  flushSincronizacoesPendentes,
  cancelarSincronizacoesPendentes,
};

export { CHAVES };
