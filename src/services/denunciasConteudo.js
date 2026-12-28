import AsyncStorage from '@react-native-async-storage/async-storage';
import { obterFirestore, obterUsuarioFirebase } from './firebase';

/**
 * Denúncia de conteúdo gerado pelo narrador (política de conteúdo de IA do
 * Google Play). Sempre guarda uma cópia local; com conta conectada, envia
 * também para `denunciasConteudo`, revisada apenas no console do Firebase.
 */
const CHAVE = '@anime-ia/denuncias-conteudo';
const LIMITE_LOCAL = 20;
const LIMITE_TEXTO = 4000;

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

async function guardarLocal(registro) {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE);
    const lista = bruto ? JSON.parse(bruto) : [];
    const atual = Array.isArray(lista) ? lista : [];
    await AsyncStorage.setItem(
      CHAVE,
      JSON.stringify([...atual, registro].slice(-LIMITE_LOCAL)),
    );
  } catch {
    // Sem armazenamento local: a denúncia remota ainda pode ser enviada.
  }
}

export async function denunciarCenaConteudo({
  universoId = '',
  personagemId = '',
  narrativa = '',
  motivo = 'conteudo',
} = {}) {
  const registro = {
    universoId: String(universoId || '').slice(0, 40),
    personagemId: String(personagemId || '').slice(0, 80),
    motivo: String(motivo || 'conteudo').slice(0, 60),
    texto: String(narrativa || '').slice(0, LIMITE_TEXTO),
    criadoEm: new Date().toISOString(),
  };

  await guardarLocal(registro);

  const usuario = obterUsuarioFirebase();
  const db = banco();
  if (!db || !usuario?.uid) {
    return { ok: true, enviado: false };
  }

  try {
    const id = `${usuario.uid}_${Date.now()}`;
    await db
      .collection('denunciasConteudo')
      .doc(id)
      .set({
        id,
        reporterUid: usuario.uid,
        ...registro,
      });
    return { ok: true, enviado: true };
  } catch {
    return { ok: true, enviado: false };
  }
}

export async function listarDenunciasConteudoLocais() {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE);
    const lista = bruto ? JSON.parse(bruto) : [];
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}
