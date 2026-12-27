import AsyncStorage from '@react-native-async-storage/async-storage';
import { chaveDaSemana } from './desafioSemanal';
import {
  listarRankingDesafio,
  obterMinhaPontuacao,
  uidAtual,
} from './rankingDesafio';

/**
 * Temporada do desafio semanal.
 *
 * Cada semana é uma temporada. Quando a semana vira, quem participou da
 * anterior recebe um prêmio único (XP, moedas e um título de temporada). A
 * posição no ranking é lida do Firestore quando há conta; sem conta, ou
 * offline, vale o melhor resultado local registrado.
 */

const CHAVE_REGISTROS = '@anime-ia/desafio-temporada-registros';
const CHAVE_PREMIOS = '@anime-ia/desafio-temporada-premios';
const MAX_TEMPORADAS = 8;

const CHAVE_FAIXA = {
  campeao: 'temporada.tierCampeao',
  podio: 'temporada.tierPodio',
  top10: 'temporada.tierTop10',
  participante: 'temporada.tierParticipante',
};

function numero(valor) {
  const n = Number(valor);
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
}

async function lerMapa(chave) {
  try {
    const bruto = await AsyncStorage.getItem(chave);
    const dados = bruto ? JSON.parse(bruto) : {};
    return dados && typeof dados === 'object' && !Array.isArray(dados)
      ? dados
      : {};
  } catch {
    return {};
  }
}

async function salvarMapa(chave, mapa) {
  try {
    await AsyncStorage.setItem(chave, JSON.stringify(mapa));
  } catch {
    // Mantém só em memória se o armazenamento falhar.
  }
  return mapa;
}

export function semanaAnterior(data = new Date()) {
  const base = data instanceof Date ? data : new Date(data);
  const referencia = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() - 7,
    12,
    0,
    0,
    0,
  );
  return chaveDaSemana(referencia);
}

/**
 * Guarda o melhor resultado local do jogador na temporada (semana).
 * Chamado ao concluir turnos do desafio, inclusive para convidados/offline.
 */
export async function registrarParticipacaoTemporada({
  semana,
  personagem,
  campanha,
  mundo,
  agora = new Date(),
} = {}) {
  if (!semana) {
    return null;
  }

  const registro = {
    semana: String(semana),
    turnos: numero(campanha?.memoria?.totalTurnos),
    recompensa: numero(mundo?.jogador?.recompensa),
    nivel: Math.max(1, numero(personagem?.nivel) || 1),
    nome: String(personagem?.nome || 'Navegante').slice(0, 30),
    atualizadoEm: new Date(agora).toISOString(),
  };

  const mapa = await lerMapa(CHAVE_REGISTROS);
  const anterior = mapa[semana];
  let melhor = registro;

  if (anterior && typeof anterior === 'object') {
    const turnosAntigos = numero(anterior.turnos);
    const recompensaAntiga = numero(anterior.recompensa);
    const anteriorMelhor =
      turnosAntigos > registro.turnos ||
      (turnosAntigos === registro.turnos &&
        recompensaAntiga > registro.recompensa);
    if (anteriorMelhor) {
      melhor = {
        ...registro,
        turnos: turnosAntigos,
        recompensa: recompensaAntiga,
        nivel: Math.max(
          registro.nivel,
          Math.max(1, numero(anterior.nivel) || 1),
        ),
        nome: String(anterior.nome || registro.nome).slice(0, 30),
      };
    }
  }

  mapa[semana] = melhor;
  const reduzido = {};
  Object.keys(mapa)
    .sort()
    .slice(-MAX_TEMPORADAS)
    .forEach(chave => {
      reduzido[chave] = mapa[chave];
    });
  await salvarMapa(CHAVE_REGISTROS, reduzido);
  return melhor;
}

export async function obterRegistroTemporada(semana) {
  if (!semana) {
    return null;
  }
  const mapa = await lerMapa(CHAVE_REGISTROS);
  return mapa[semana] || null;
}

export function calcularPremioTemporada({
  participou = false,
  posicao = null,
  totalParticipantes = 0,
  pontuacao = null,
  semana = '',
} = {}) {
  if (!participou) {
    return null;
  }

  const turnos = numero(pontuacao?.turnos);
  let posicaoFinal = posicao === null || posicao === undefined ? null : numero(posicao);
  if (posicaoFinal !== null && posicaoFinal < 1) {
    posicaoFinal = null;
  }

  let faixa = 'participante';
  let xp = 40 + Math.min(60, turnos);
  let moeda = 1000 + Math.min(4000, turnos * 100);

  if (posicaoFinal === 1) {
    faixa = 'campeao';
    xp += 200;
    moeda += 15000;
  } else if (posicaoFinal !== null && posicaoFinal <= 3) {
    faixa = 'podio';
    xp += 120;
    moeda += 8000;
  } else if (posicaoFinal !== null && posicaoFinal <= 10) {
    faixa = 'top10';
    xp += 60;
    moeda += 3000;
  }

  return {
    semana: String(semana || ''),
    faixa,
    tituloChave: CHAVE_FAIXA[faixa],
    posicao: posicaoFinal,
    totalParticipantes: numero(totalParticipantes),
    xp,
    moeda,
    turnos,
  };
}

/**
 * Verifica se a temporada anterior terminou e qual prêmio o jogador tem
 * para resgatar (ou já resgatou). Retorna null se não participou.
 */
export async function verificarPremioTemporada({ data = new Date() } = {}) {
  const referencia = data instanceof Date ? data : new Date(data);
  const semana = semanaAnterior(referencia);
  const registroLocal = await obterRegistroTemporada(semana);
  const uid = uidAtual();

  let pontuacao = null;
  let posicao = null;
  let totalParticipantes = 0;

  if (uid) {
    const ranking = await listarRankingDesafio(semana, 50);
    const lista = Array.isArray(ranking) ? ranking : [];
    totalParticipantes = lista.length;
    const indice = lista.findIndex(item => item && item.uid === uid);
    if (indice >= 0) {
      posicao = indice + 1;
      pontuacao = lista[indice];
    }
    if (!pontuacao) {
      const minha = await obterMinhaPontuacao(semana);
      if (minha) {
        pontuacao = minha;
      }
    }
  }

  if (!pontuacao && registroLocal) {
    pontuacao = registroLocal;
  }
  if (!pontuacao) {
    return null;
  }

  const premio = calcularPremioTemporada({
    participou: true,
    posicao,
    totalParticipantes,
    pontuacao,
    semana,
  });
  const premios = await lerMapa(CHAVE_PREMIOS);
  const recebido = premios[semana] || null;

  return {
    semana,
    premio,
    posicao,
    totalParticipantes,
    pontuacao,
    jaRecebido: Boolean(recebido),
    recebidoEm: recebido?.recebidoEm || null,
  };
}

export async function marcarPremioTemporadaRecebido(
  semana,
  detalhes = {},
) {
  if (!semana) {
    return null;
  }
  const premios = await lerMapa(CHAVE_PREMIOS);
  const registro = {
    recebidoEm: new Date().toISOString(),
    xp: numero(detalhes.xp),
    moeda: numero(detalhes.moeda),
    faixa: detalhes.faixa || null,
    posicao:
      detalhes.posicao === null || detalhes.posicao === undefined
        ? null
        : numero(detalhes.posicao),
  };
  premios[semana] = registro;
  await salvarMapa(CHAVE_PREMIOS, premios);
  return registro;
}
