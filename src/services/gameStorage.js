import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  registrarExclusaoAventura,
  sincronizarCampanha,
  sincronizarPersonagem,
} from './firebaseSync';

/**
 * Camada de persistência local.
 *
 * Esta é a única parte do app que conhece AsyncStorage. Para migrar para
 * Firestore, basta reimplementar as mesmas funções assíncronas mantendo as
 * assinaturas e o formato dos objetos (personagem/campanha).
 */

const PREFIXO = '@anime-ia';

const CHAVES = {
  personagem: personagemId => `${PREFIXO}/personagens/${personagemId}`,
  indicePersonagens: universoId =>
    `${PREFIXO}/universos/${universoId}/personagens`,
  campanha: personagemId => `${PREFIXO}/campanhas/${personagemId}`,
};

async function lerJSON(chave, padrao = null) {
  const bruto = await AsyncStorage.getItem(chave);
  if (!bruto) {
    return padrao;
  }

  try {
    return JSON.parse(bruto);
  } catch (erro) {
    return padrao;
  }
}

async function gravarJSON(chave, valor) {
  await AsyncStorage.setItem(chave, JSON.stringify(valor));
}

function validarPersonagem(personagem) {
  if (!personagem || typeof personagem.id !== 'string' || !personagem.id) {
    throw new Error('Personagem inválido para salvar.');
  }
  if (!personagem.universoId) {
    throw new Error('Personagem sem universoId.');
  }
}

export async function salvarPersonagem(personagem) {
  validarPersonagem(personagem);

  await gravarJSON(CHAVES.personagem(personagem.id), personagem);

  const chaveIndice = CHAVES.indicePersonagens(personagem.universoId);
  const indice = await lerJSON(chaveIndice, []);
  const ids = Array.isArray(indice) ? indice : [];

  if (!ids.includes(personagem.id)) {
    ids.push(personagem.id);
    await gravarJSON(chaveIndice, ids);
  }

  sincronizarPersonagem(personagem).catch(() => {});
  return personagem;
}

export async function carregarPersonagem(personagemId) {
  if (!personagemId) {
    return null;
  }
  return lerJSON(CHAVES.personagem(personagemId), null);
}

export async function listarPersonagens(universoId) {
  if (!universoId) {
    return [];
  }

  const indice = await lerJSON(CHAVES.indicePersonagens(universoId), []);
  if (!Array.isArray(indice) || indice.length === 0) {
    return [];
  }

  const personagens = await Promise.all(
    indice.map(personagemId => carregarPersonagem(personagemId)),
  );

  return personagens
    .filter(Boolean)
    .sort((a, b) =>
      String(b.atualizadoEm).localeCompare(String(a.atualizadoEm)),
    );
}

export async function removerPersonagem(personagemId) {
  if (!personagemId) {
    return false;
  }

  const personagem = await carregarPersonagem(personagemId);
  if (!personagem) {
    registrarExclusaoAventura(personagemId).catch(() => {});
    return false;
  }

  await AsyncStorage.removeItem(CHAVES.personagem(personagemId));
  await AsyncStorage.removeItem(CHAVES.campanha(personagemId));

  const chaveIndice = CHAVES.indicePersonagens(personagem.universoId);
  const indice = await lerJSON(chaveIndice, []);
  const restantes = (Array.isArray(indice) ? indice : []).filter(
    id => id !== personagemId,
  );
  await gravarJSON(chaveIndice, restantes);

  registrarExclusaoAventura(personagemId).catch(() => {});
  return true;
}

export async function salvarCampanha(campanha) {
  if (!campanha || !campanha.personagemId) {
    throw new Error('Campanha inválida para salvar.');
  }

  await gravarJSON(CHAVES.campanha(campanha.personagemId), campanha);
  sincronizarCampanha(campanha).catch(() => {});
  return campanha;
}

export async function carregarCampanha(personagemId) {
  if (!personagemId) {
    return null;
  }
  return lerJSON(CHAVES.campanha(personagemId), null);
}

/**
 * Fachada única, útil para injetar um repositório diferente no futuro.
 */
export const gameStorage = {
  salvarPersonagem,
  carregarPersonagem,
  listarPersonagens,
  removerPersonagem,
  salvarCampanha,
  carregarCampanha,
};

export { CHAVES };
