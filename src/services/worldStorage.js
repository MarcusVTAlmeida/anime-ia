import AsyncStorage from '@react-native-async-storage/async-storage';
import { sincronizarMundo } from './firebaseSync';

/**
 * Persistência do estado do mundo (campanha canônica).
 *
 * Separado de gameStorage porque o mundo pertence a um par
 * (universo, personagem): cada personagem tem sua própria linha do tempo.
 */

const PREFIXO = '@anime-ia';

const CHAVES = {
  mundo: (universoId, personagemId) =>
    `${PREFIXO}/mundos/${universoId}/${personagemId}`,
};

function validarChaves(universoId, personagemId) {
  if (!universoId || typeof universoId !== 'string') {
    throw new Error('Universo inválido para salvar o mundo.');
  }
  if (!personagemId || typeof personagemId !== 'string') {
    throw new Error('Personagem inválido para salvar o mundo.');
  }
}

export async function salvarMundo(universoId, personagemId, mundo) {
  validarChaves(universoId, personagemId);

  if (!mundo || typeof mundo !== 'object' || Array.isArray(mundo)) {
    throw new Error('Estado do mundo inválido para salvar.');
  }

  await AsyncStorage.setItem(
    CHAVES.mundo(universoId, personagemId),
    JSON.stringify(mundo),
  );

  sincronizarMundo(universoId, personagemId, mundo).catch(() => {});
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
    const mundo = JSON.parse(bruto);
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
};

export { CHAVES };
