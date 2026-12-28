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
const CHAVE_DENUNCIAS = '@anime-ia/denuncias-inicios';
const CHAVE_BLOQUEADOS = '@anime-ia/autores-bloqueados';
const CHAVE_TERMOS_UGC = '@anime-ia/termos-ugc-aceitos';
const LIMITE_LOCAL = 50;
const LIMITE_REMOTO = 50;
const LIMITE_DENUNCIAS = 100;

// Com esta quantidade de denúncias o início é atualizado para o contador e
// removido automaticamente do Firestore (regra em firestore.rules).
export const LIMITE_DENUNCIAS_EXCLUSAO = 5;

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
  const bloqueados = await listarAutoresBloqueados();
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
        .filter(
          item =>
            item?.id &&
            item?.inicio &&
            Number(item?.denuncias) < LIMITE_DENUNCIAS_EXCLUSAO,
        );
    } catch {
      remotos = [];
    }
  }

  const mapa = new Map();
  [...local, ...remotos].forEach(item => {
    if (
      !item?.id ||
      !item?.inicio ||
      Number(item?.denuncias) >= LIMITE_DENUNCIAS_EXCLUSAO
    ) {
      return;
    }
    if (universoId && item.universoId !== universoId) {
      return;
    }
    if (item.ownerId && bloqueados.has(item.ownerId)) {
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

export async function listarAutoresBloqueados() {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_BLOQUEADOS);
    const lista = bruto ? JSON.parse(bruto) : [];
    return new Set(
      (Array.isArray(lista) ? lista : []).filter(
        id => typeof id === 'string' && id.trim(),
      ),
    );
  } catch {
    return new Set();
  }
}

/**
 * Bloqueia localmente todos os inícios de um autor (UGC). O conteúdo some
 * deste dispositivo; o autor não é notificado.
 */
export async function bloquearAutor(ownerId) {
  const id = texto(ownerId, 120);
  if (!id) {
    return false;
  }
  const atuais = await listarAutoresBloqueados();
  atuais.add(id);
  try {
    await AsyncStorage.setItem(
      CHAVE_BLOQUEADOS,
      JSON.stringify([...atuais].slice(-200)),
    );
  } catch {
    // Sem armazenamento local: o bloqueio vale só para esta chamada.
  }
  return true;
}

export async function termosUgcAceitos() {
  try {
    return (await AsyncStorage.getItem(CHAVE_TERMOS_UGC)) === '1';
  } catch {
    return false;
  }
}

export async function aceitarTermosUgc() {
  try {
    await AsyncStorage.setItem(CHAVE_TERMOS_UGC, '1');
  } catch {
    // Sem armazenamento: o termo será pedido de novo na próxima publicação.
  }
  return true;
}

async function lerDenunciasLocais() {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_DENUNCIAS);
    const lista = bruto ? JSON.parse(bruto) : [];
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

async function gravarDenunciasLocais(lista) {
  await AsyncStorage.setItem(
    CHAVE_DENUNCIAS,
    JSON.stringify(
      (Array.isArray(lista) ? lista : []).slice(0, LIMITE_DENUNCIAS),
    ),
  );
}

/**
 * IDs de inícios que este dispositivo denunciou. Eles continuam existindo no
 * servidor, mas ficam ocultos para quem denunciou e são registrados para
 * revisão.
 */
export async function idsDenunciados() {
  const lista = await lerDenunciasLocais();
  return new Set(
    lista.map(item => item?.inicioId).filter(id => typeof id === 'string'),
  );
}

/**
 * Registra uma denúncia de início compartilhado (UGC).
 * - local: oculta o início para este dispositivo e guarda o histórico;
 * - remoto: se houver conta, grava em `denunciasInicios` para revisão.
 */
export async function denunciarInicio({ registro, motivo, detalhe = '' } = {}) {
  if (!registro?.id) {
    return { ok: false, remoto: false };
  }

  const denuncia = {
    id: `den-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 8)}`,
    inicioId: registro.id,
    motivo: texto(motivo, 80) || 'outro',
    detalhe: texto(detalhe, 300),
    universoId: texto(registro.universoId, 60),
    autorInicio: texto(registro.autorNome, 60),
    criadoEm: new Date().toISOString(),
  };

  const atuais = await lerDenunciasLocais();
  await gravarDenunciasLocais([
    denuncia,
    ...atuais.filter(item => item?.inicioId !== denuncia.inicioId),
  ]);

  let remoto = false;
  let excluido = false;
  let jaDenunciado = false;
  const db = bancoPublico();
  const usuario = obterUsuarioFirebase();

  if (db && usuario?.uid) {
    try {
      const refInicio = db.collection('sharedStarts').doc(registro.id);
      const idRemoto = `${registro.id}_${usuario.uid}`.slice(0, 120);
      const refDenuncia = db
        .collection('denunciasInicios')
        .doc(idRemoto);

      const resultado = await db.runTransaction(async transacao => {
        const atual = await transacao.get(refInicio);
        if (!atual?.exists) {
          return { existe: false, excluir: false, repetida: false };
        }

        const existente = await transacao.get(refDenuncia);
        if (existente?.exists) {
          return { existe: true, excluir: false, repetida: true };
        }

        const contador = Number(atual.data()?.denuncias) || 0;
        const proximo = contador + 1;

        transacao.set(refDenuncia, {
          ...denuncia,
          id: idRemoto,
          reporterUid: usuario.uid,
        });
        transacao.update(refInicio, { denuncias: proximo });

        return {
          existe: true,
          excluir: proximo >= LIMITE_DENUNCIAS_EXCLUSAO,
          repetida: false,
        };
      });

      remoto = true;
      jaDenunciado = Boolean(resultado.repetida);

      if (resultado.excluir) {
        try {
          await refInicio.delete();
          excluido = true;
          const locais = await lerLocal();
          await gravarLocal(
            locais.filter(item => item?.id !== registro.id),
          );
        } catch {
          // A regra ainda permite a remoção (denuncias >= 5); a lista já
          // filtra o documento e ele some da próxima consulta.
        }
      }
    } catch {
      remoto = false;
    }
  }

  return { ok: true, remoto, excluido, jaDenunciado };
}
