import { obterFirestore, obterUsuarioFirebase } from './firebase';
import { BONUS_POR_DIA, DIAS_DE_BONUS } from './sequencia';

const COLECAO = 'rankingDesafios';
const LIMITE_CONSULTA = 50;
export const LIMITE_RANKING = 20;

function numero(valor) {
  const n = Number(valor);
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
}

// O bootstrap injeta um resolvedor (() => getFirestore()), mas testes e
// chamadas antigas podem passar a instância direto.
function banco() {
  try {
    const firestore = obterFirestore();
    return typeof firestore === 'function' ? firestore() || null : firestore || null;
  } catch {
    return null;
  }
}

/**
 * Turnos valem mais quando o jogador aparece em vários dias da semana:
 * +10% por dia ativo, até +50%.
 */
export function pontosDoDesafio({ turnos, diasAtivos } = {}) {
  const base = numero(turnos);
  const dias = Math.min(DIAS_DE_BONUS, numero(diasAtivos));
  return Math.round(base * (1 + BONUS_POR_DIA * dias));
}

export function pontuacaoDoJogador({
  personagem,
  campanha,
  mundo,
  registro,
  diasAtivos = 0,
} = {}) {
  const dias = Math.min(7, numero(diasAtivos));
  const turnos = numero(registro ? registro.turnos : campanha?.memoria?.totalTurnos);
  const recompensa = numero(
    registro ? registro.recompensa : mundo?.jogador?.recompensa,
  );
  const nivel = Math.max(
    1,
    numero(registro ? registro.nivel : personagem?.nivel) || 1,
  );
  const nome = String(
    (registro ? registro.nome : personagem?.nome) || 'Navegante',
  ).slice(0, 30);

  return {
    nome,
    turnos,
    recompensa,
    nivel,
    vida: numero(personagem?.vida),
    diasAtivos: dias,
    pontos: pontosDoDesafio({ turnos, diasAtivos: dias }),
  };
}

/**
 * Envia (ou atualiza) a pontuação do jogador no desafio da semana.
 * Requer conta: convidados continuam jogando, mas não entram no ranking.
 */
export async function enviarPontuacaoDesafio({
  semana,
  personagem,
  campanha,
  mundo,
  registro,
  diasAtivos = 0,
} = {}) {
  const db = banco();
  const usuario = obterUsuarioFirebase();

  if (!db || !usuario?.uid || !semana) {
    return { ok: false, motivo: 'sem-conta' };
  }

  const pontos = pontuacaoDoJogador({
    personagem,
    campanha,
    mundo,
    registro,
    diasAtivos,
  });

  try {
    await db
      .collection(COLECAO)
      .doc(semana)
      .collection('jogadores')
      .doc(usuario.uid)
      .set(
        {
          ...pontos,
          uid: usuario.uid,
          atualizadoEm: new Date().toISOString(),
        },
        { merge: true },
      );
    return { ok: true };
  } catch {
    return { ok: false, motivo: 'rede' };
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

function jogadorDoDoc(doc, uidReserva = '') {
  const data = dadosDoDoc(doc);
  const turnos = numero(data.turnos);
  const diasAtivos = Math.min(7, numero(data.diasAtivos));
  const temPontos = data.pontos !== null && data.pontos !== undefined;
  return {
    id: doc?.id || uidReserva,
    uid: data.uid || doc?.id || uidReserva,
    nome: String(data.nome || 'Navegante').slice(0, 30),
    turnos,
    recompensa: numero(data.recompensa),
    nivel: Math.max(1, numero(data.nivel) || 1),
    vida: numero(data.vida),
    diasAtivos,
    pontos: temPontos
      ? numero(data.pontos)
      : pontosDoDesafio({ turnos, diasAtivos }),
  };
}

export async function listarRankingDesafio(
  semana,
  limite = LIMITE_RANKING,
) {
  const db = banco();
  if (!db || !semana) {
    return [];
  }

  try {
    const snap = await db
      .collection(COLECAO)
      .doc(semana)
      .collection('jogadores')
      .orderBy('pontos', 'desc')
      .limit(LIMITE_CONSULTA)
      .get();

    const docs = Array.isArray(snap?.docs) ? snap.docs : [];

    return docs
      .map(doc => jogadorDoDoc(doc))
      .sort(
        (a, b) =>
          b.pontos - a.pontos ||
          b.recompensa - a.recompensa ||
          a.nome.localeCompare(b.nome),
      )
      .slice(0, limite);
  } catch {
    return [];
  }
}

export function uidAtual() {
  return obterUsuarioFirebase()?.uid || null;
}

export async function obterMinhaPontuacao(semana) {
  const db = banco();
  const usuario = obterUsuarioFirebase();
  if (!db || !usuario?.uid || !semana) {
    return null;
  }
  try {
    const doc = await db
      .collection(COLECAO)
      .doc(semana)
      .collection('jogadores')
      .doc(usuario.uid)
      .get();
    if (!existe(doc)) {
      return null;
    }
    const jogador = jogadorDoDoc(doc, usuario.uid);
    return {
      uid: usuario.uid,
      nome: jogador.nome,
      turnos: jogador.turnos,
      recompensa: jogador.recompensa,
      nivel: jogador.nivel,
      vida: jogador.vida,
      diasAtivos: jogador.diasAtivos,
      pontos: jogador.pontos,
    };
  } catch {
    return null;
  }
}

/**
 * Posição do jogador contando quantos têm mais pontos, mesmo fora do top 20.
 * Empates dividem a mesma posição.
 */
export async function obterMinhaPosicao(semana, pontos) {
  const db = banco();
  if (!db || !semana) {
    return null;
  }

  try {
    const consulta = db
      .collection(COLECAO)
      .doc(semana)
      .collection('jogadores')
      .where('pontos', '>', numero(pontos));

    if (typeof consulta.count === 'function') {
      const total = await consulta.count().get();
      const dados =
        typeof total?.data === 'function' ? total.data() : total?.data;
      const quantidade = Number(dados?.count);
      if (Number.isFinite(quantidade)) {
        return quantidade + 1;
      }
    }

    // shortcut: sem agregação, conta no máximo 50 acima; suficiente no uso atual.
    const snap = await consulta.limit(LIMITE_CONSULTA).get();
    const docs = Array.isArray(snap?.docs) ? snap.docs : [];
    return docs.length + 1;
  } catch {
    return null;
  }
}
