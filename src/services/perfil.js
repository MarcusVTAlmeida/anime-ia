import AsyncStorage from '@react-native-async-storage/async-storage';
import { launchImageLibrary } from 'react-native-image-picker';
import { obterFirestore, obterUsuarioFirebase } from './firebase';
import { chaveDaSemana } from './desafioSemanal';

/**
 * Perfil público da conta (nome e foto) guardado em users/{uid}.
 * A foto é uma miniatura em data URI (base64) para caber no Firestore no
 * plano Spark, sem Cloud Storage. O mesmo nome/foto é espelhado no documento
 * público do ranking da semana.
 */
const COLECAO = 'users';
const CHAVE_CACHE = '@anime-ia/perfil';
export const LIMITE_FOTO = 100000;
export const LIMITE_NOME = 30;

let cache = null;

function banco() {
  try {
    const firestore = obterFirestore();
    return typeof firestore === 'function'
      ? firestore() || null
      : firestore || null;
  } catch {
    return null;
  }
}

function dadosDoDoc(doc) {
  if (!doc) {
    return {};
  }
  if (typeof doc.data === 'function') {
    return doc.data() || {};
  }
  return doc.data || {};
}

function existe(doc) {
  if (!doc) {
    return false;
  }
  const valor = doc.exists;
  return typeof valor === 'function' ? Boolean(valor.call(doc)) : Boolean(valor);
}

export function limparNome(valor) {
  return String(valor || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, LIMITE_NOME);
}

export function nomePadraoDoUsuario(usuario) {
  const display = limparNome(usuario?.displayName);
  if (display.length >= 2) {
    return display;
  }
  const email = String(usuario?.email || '');
  const prefixo = limparNome(email.split('@')[0].replace(/[._-]+/g, ' '));
  return prefixo.length >= 2 ? prefixo : 'Navegante';
}

export function fotoValida(foto) {
  return (
    typeof foto === 'string' &&
    (foto === '' ||
      (foto.startsWith('data:image/') && foto.length <= LIMITE_FOTO))
  );
}

async function lerCache(uid) {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_CACHE);
    const dados = bruto ? JSON.parse(bruto) : null;
    if (dados && typeof dados === 'object' && dados.uid === uid) {
      return dados;
    }
  } catch {
    // Cache inválido é ignorado.
  }
  return null;
}

async function gravarCache(perfil) {
  try {
    await AsyncStorage.setItem(CHAVE_CACHE, JSON.stringify(perfil));
  } catch {
    // Sem cache local: o perfil continua em memória.
  }
}

export function limparCachePerfil() {
  cache = null;
}

function perfilDoDoc(uid, dados, usuario) {
  const base = {
    uid,
    nome: nomePadraoDoUsuario(usuario),
    foto: '',
    email: String(usuario?.email || ''),
  };
  return {
    ...base,
    nome: limparNome(dados?.nome) || base.nome,
    foto: fotoValida(dados?.foto) ? dados.foto : '',
    email: String(usuario?.email || dados?.email || ''),
  };
}

/**
 * Lê o perfil da conta. Usa cache em memória/AsyncStorage; com `atualizar`,
 * busca no Firestore e cria o documento padrão se ainda não existir.
 */
export async function obterPerfil({ atualizar = false } = {}) {
  const usuario = obterUsuarioFirebase();
  const uid = usuario?.uid;
  if (!uid) {
    return null;
  }

  if (!atualizar) {
    if (cache?.uid === uid) {
      return cache;
    }
    const local = await lerCache(uid);
    if (local) {
      cache = local;
      return local;
    }
  }

  const base = perfilDoDoc(uid, null, usuario);
  const db = banco();
  if (!db) {
    cache = base;
    await gravarCache(base);
    return base;
  }

  try {
    const doc = await db.collection(COLECAO).doc(uid).get();
    if (existe(doc)) {
      const perfil = perfilDoDoc(uid, dadosDoDoc(doc), usuario);
      cache = perfil;
      await gravarCache(perfil);
      return perfil;
    }
    await db
      .collection(COLECAO)
      .doc(uid)
      .set(
        {
          nome: base.nome,
          foto: base.foto,
          email: base.email,
          atualizadoEm: new Date().toISOString(),
        },
        { merge: true },
      );
  } catch {
    // Offline: mantém o perfil padrão local.
  }

  cache = base;
  await gravarCache(base);
  return base;
}

export async function atualizarPerfilNoRankingAtual({ uid, nome, foto }) {
  const db = banco();
  if (!db || !uid) {
    return;
  }
  try {
    const ref = db
      .collection('rankingDesafios')
      .doc(chaveDaSemana())
      .collection('jogadores')
      .doc(uid);
    const doc = await ref.get();
    if (!existe(doc)) {
      return;
    }
    await ref.set(
      { nome, foto, atualizadoEm: new Date().toISOString() },
      { merge: true },
    );
  } catch {
    // O ranking será atualizado no próximo turno enviado.
  }
}

/**
 * Salva nome e/ou foto do perfil. Retorna { ok, perfil } ou { ok: false, motivo }.
 */
export async function atualizarPerfil({ nome, foto } = {}) {
  const usuario = obterUsuarioFirebase();
  const uid = usuario?.uid;
  if (!uid) {
    return { ok: false, motivo: 'sem-conta' };
  }

  const atual = (await obterPerfil()) || perfilDoDoc(uid, null, usuario);
  const novoNome = nome !== undefined ? limparNome(nome) : atual.nome;
  const novaFoto =
    foto !== undefined ? (foto === '' ? '' : String(foto)) : atual.foto;

  if (novoNome.length < 2) {
    return { ok: false, motivo: 'nome' };
  }
  if (!fotoValida(novaFoto)) {
    return { ok: false, motivo: 'foto' };
  }

  const db = banco();
  if (!db) {
    return { ok: false, motivo: 'sem-conta' };
  }

  const perfil = {
    uid,
    nome: novoNome,
    foto: novaFoto,
    email: String(usuario?.email || atual.email || ''),
  };

  try {
    await db
      .collection(COLECAO)
      .doc(uid)
      .set(
        {
          nome: perfil.nome,
          foto: perfil.foto,
          email: perfil.email,
          atualizadoEm: new Date().toISOString(),
        },
        { merge: true },
      );
  } catch {
    return { ok: false, motivo: 'rede' };
  }

  if (nome !== undefined && typeof usuario?.updateProfile === 'function') {
    try {
      await usuario.updateProfile({ displayName: perfil.nome });
    } catch {
      // O nome no Firestore já foi salvo; o Auth sincroniza depois.
    }
  }

  cache = perfil;
  await gravarCache(perfil);
  await atualizarPerfilNoRankingAtual(perfil);
  return { ok: true, perfil };
}

export async function escolherFotoDoPerfil() {
  try {
    const resultado = await launchImageLibrary({
      mediaType: 'photo',
      selectionLimit: 1,
      maxWidth: 192,
      maxHeight: 192,
      quality: 0.5,
      includeBase64: true,
    });
    if (!resultado || resultado.didCancel) {
      return { ok: false, cancelado: true };
    }
    const asset = resultado.assets?.[0];
    if (resultado.errorCode || !asset?.base64) {
      return { ok: false, motivo: 'foto' };
    }
    const tipo = asset.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const dataUri = `data:${tipo};base64,${asset.base64}`;
    if (dataUri.length > LIMITE_FOTO) {
      return { ok: false, motivo: 'fotoGrande' };
    }
    return { ok: true, foto: dataUri };
  } catch {
    return { ok: false, motivo: 'foto' };
  }
}
