import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  obterFirestore,
  obterUsuarioFirebase,
} from './firebase';

/**
 * Inícios compartilhados.
 *
 * O registro guarda apenas o começo da campanha: situação, local, vínculo,
 * NPCs, problema, objetivo, abertura e escolhas iniciais. As escolhas feitas
 * depois pelo jogador NÃO entram aqui.
 *
 * O AsyncStorage funciona como cache/fallback offline. Quando o Firestore
 * está disponível, os inícios também são publicados na coleção sharedStarts.
 */

const CHAVE_LOCAL = '@anime-ia/inicios-compartilhados';
const LIMITE_LOCAL = 50;
const LIMITE_REMOTO = 50;

function bancoPublico() {
  try {
    const firestore = obterFirestore();
    return firestore ? firestore() : null;
  } catch {
    return null;
  }
}

async function lerLocal() {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_LOCAL);
    const lista = bruto ? JSON.parse(bruto) : [];
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

async function gravarLocal(lista) {
  await AsyncStorage.setItem(
    CHAVE_LOCAL,
    JSON.stringify(lista.slice(0, LIMITE_LOCAL)),
  );
}

function texto(valor, maximo) {
  return typeof valor === 'string'
    ? valor.trim().replace(/\s+/g, ' ').slice(0, maximo)
    : '';
}

export function tituloDoInicio(inicio = {}) {
  const partes = [
    texto(inicio.situacaoTitulo, 80),
    texto(inicio.localNome, 80),
    texto(inicio.vinculoTitulo, 80),
  ].filter(Boolean);

  return partes.join(' — ') || 'Um início de aventura';
}

export function criarRegistroInicio({ universo, personagem, campanha }) {
  if (!universo?.config || !campanha?.inicio) {
    return null;
  }

  const inicio = campanha.inicio;
  const abertura =
    campanha.aberturaIA?.narrativa ||
    inicio.abertura ||
    campanha.narrativaAtual ||
    '';
  const escolhas =
    campanha.aberturaIA?.escolhas?.length
      ? campanha.aberturaIA.escolhas
      : campanha.escolhasAtuais?.length
        ? campanha.escolhasAtuais
        : inicio.escolhas || [];

  return {
    id: `ini-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 8)}`,
    universoId: universo.config.id,
    titulo: tituloDoInicio(inicio),
    contexto: texto(
      inicio.contexto || inicio.problemaInicial || '',
      500,
    ),
    autorNome: texto(personagem?.nome, 60) || 'Navegante',
    criadoEm: new Date().toISOString(),
    modoCriativo: Boolean(campanha.modoCriativo),
    objetivoCriativo: texto(campanha.objetivoCriativo, 300),
    inicio: {
      ...inicio,
      abertura: texto(abertura, 4000),
      escolhas: Array.isArray(escolhas) ? escolhas.slice(0, 4) : [],
    },
  };
}

export async function publicarInicioCompartilhado(registro) {
  if (!registro?.id) {
    return { ok: false, remoto: false };
  }

  const atuais = await lerLocal();
  const semDuplicado = atuais.filter(item => item.id !== registro.id);
  await gravarLocal([registro, ...semDuplicado]);

  const db = bancoPublico();
  const usuario = obterUsuarioFirebase();
  let remoto = false;

  if (db && usuario?.uid) {
    try {
      await db
        .collection('sharedStarts')
        .doc(registro.id)
        .set({
          ...registro,
          ownerId: usuario.uid,
        });
      remoto = true;
    } catch {
      remoto = false;
    }
  }

  return { ok: true, remoto };
}

export async function listarIniciosCompartilhados(universoId) {
  const local = await lerLocal();
  let remotos = [];
  const db = bancoPublico();

  if (db) {
    try {
      const snapshot = await db
        .collection('sharedStarts')
        .orderBy('criadoEm', 'desc')
        .limit(LIMITE_REMOTO)
        .get();
      const documentos = snapshot.docs || [];
      remotos = documentos
        .map(documento => ({
          id: documento.id,
          ...(typeof documento.data === 'function'
            ? documento.data()
            : documento.data),
        }))
        .filter(item => item?.id && item?.inicio);
    } catch {
      remotos = [];
    }
  }

  const mapa = new Map();
  [...local, ...remotos].forEach(item => {
    if (!item?.id || !item?.inicio) {
      return;
    }
    if (universoId && item.universoId !== universoId) {
      return;
    }
    mapa.set(item.id, {
      ...mapa.get(item.id),
      ...item,
    });
  });

  return [...mapa.values()]
    .sort((a, b) =>
      String(b.criadoEm || '').localeCompare(String(a.criadoEm || '')),
    )
    .slice(0, LIMITE_LOCAL);
}

export async function removerInicioCompartilhado(id) {
  if (!id) {
    return false;
  }

  const atuais = await lerLocal();
  await gravarLocal(atuais.filter(item => item.id !== id));

  const db = bancoPublico();
  const usuario = obterUsuarioFirebase();
  if (db && usuario?.uid) {
    try {
      await db.collection('sharedStarts').doc(id).delete();
    } catch {
      // O cache local já foi removido.
    }
  }

  return true;
}
