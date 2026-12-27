import AsyncStorage from '@react-native-async-storage/async-storage';
import { obterFirestore, obterUsuarioFirebase } from './firebase';
import { BONUS_POR_DIA, DIAS_DE_BONUS } from './sequencia';
import { chaveDaSemana } from './desafioSemanal';
import { obterPerfil, LIMITE_FOTO } from './perfil';

const COLECAO = 'rankingDesafios';
const LIMITE_CONSULTA = 50;
const CHAVE_PROGRESSO = '@anime-ia/ranking-progresso-semana';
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
    return typeof firestore === 'function'
      ? firestore() || null
      : firestore || null;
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

function fotoSegura(foto) {
  return typeof foto === 'string' &&
    foto.startsWith('data:image/') &&
    foto.length <= LIMITE_FOTO
    ? foto
    : '';
}

/**
 * Pontuação semanal da conta (não do personagem): nome e foto vêm do perfil
 * do usuário; os turnos são o total acumulado da conta no Desafio semanal.
 */
export function pontuacaoDoJogador({ turnos, diasAtivos = 0, perfil } = {}) {
  const totalTurnos = numero(turnos);
  const dias = Math.min(7, numero(diasAtivos));
  return {
    nome: String(perfil?.nome || 'Navegante').slice(0, 30),
    foto: fotoSegura(perfil?.foto),
    turnos: totalTurnos,
    diasAtivos: dias,
    pontos: pontosDoDesafio({ turnos: totalTurnos, diasAtivos: dias }),
  };
}

// ---------------------------------------------------------------------------
// Progresso semanal local por conta: cada turno concluído no Desafio semanal
// soma 1, independente de qual personagem/história está em jogo.
// shortcut: contador local por aparelho; em dois aparelhos o último a jogar
// pode sobrescrever o total. Migrar para incremento atômico se necessário.
// ---------------------------------------------------------------------------
async function lerProgresso() {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_PROGRESSO);
    const dados = bruto ? JSON.parse(bruto) : null;
    return dados && typeof dados === 'object' ? dados : {};
  } catch {
    return {};
  }
}

export async function obterTurnosDaSemana(semana = chaveDaSemana()) {
  const dados = await lerProgresso();
  return dados.semana === semana ? numero(dados.turnos) : 0;
}

async function registrarTurnoLocal(semana) {
  const dados = await lerProgresso();
  const total = dados.semana === semana ? numero(dados.turnos) + 1 : 1;
  try {
    await AsyncStorage.setItem(
      CHAVE_PROGRESSO,
      JSON.stringify({ semana, turnos: total }),
    );
  } catch {
    // Sem armazenamento, o turno não entra no ranking.
  }
  return total;
}

let filaProgresso = Promise.resolve();

export function registrarTurnoDaSemana(semana = chaveDaSemana()) {
  const tarefa = filaProgresso.then(() => registrarTurnoLocal(semana));
  filaProgresso = tarefa.catch(() => {});
  return tarefa;
}

/**
 * Envia (ou atualiza) a pontuação da conta no desafio da semana.
 * Requer conta: convidados continuam jogando, mas não entram no ranking.
 */
export async function enviarPontuacaoDesafio({
  semana,
  diasAtivos = 0,
  perfil = null,
  turnos = null,
} = {}) {
  const db = banco();
  const usuario = obterUsuarioFirebase();

  if (!db || !usuario?.uid || !semana) {
    return { ok: false, motivo: 'sem-conta' };
  }

  const perfilUsuario =
    perfil && perfil.uid === usuario.uid ? perfil : await obterPerfil();
  const totalTurnos =
    turnos !== null && turnos !== undefined
      ? numero(turnos)
      : await obterTurnosDaSemana(semana);
  if (totalTurnos <= 0) {
    return { ok: false, motivo: 'sem-turnos' };
  }

  const pontos = pontuacaoDoJogador({
    turnos: totalTurnos,
    diasAtivos,
    perfil: perfilUsuario,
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
    return { ok: true, pontos };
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
  return typeof valor === 'function'
    ? Boolean(valor.call(doc))
    : Boolean(valor);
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
    foto: fotoSegura(data.foto),
    turnos,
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
          b.pontos - a.pontos || a.nome.localeCompare(b.nome),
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
      foto: jogador.foto,
      turnos: jogador.turnos,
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
