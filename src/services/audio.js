import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import Sound from 'react-native-sound';
import { obterConfigIA } from '../ai/aiClient';
import {
  HUMORES_TRILHA,
  normalizarHumorTrilha,
} from './trilhaAdaptativa';

/**
 * Trilha ambiente adaptativa.
 *
 * - Preferência liga/desliga em Ajustes > Trilha sonora.
 * - Só toca quando a História pede (`iniciarTrilha`) e para em `pararTrilha`
 *   (ao sair da tela, minimizar o app ou desligar a preferência).
 * - O loop local `trilha_ambiente.wav` começa na hora e fica de base: cobre o
 *   carregamento das faixas remotas e qualquer falha, então nunca há silêncio.
 * - Cada clima busca uma lista CC0/CC-BY no Worker (Openverse), com cache
 *   local de 24h; a próxima faixa é pré-carregada antes do fim e a escolha
 *   evita repetir as últimas tocadas no mesmo clima.
 * - Enquanto o narrador por voz fala, o volume cai para 8%.
 */

const CHAVE = '@anime-ia/audio';
const CHAVE_PLAYLISTS = '@anime-ia/musicas-playlists';
const CHAVE_CREDITOS = '@anime-ia/musicas-creditos';
const CHAVE_HISTORICO = '@anime-ia/musicas-historico';
const PADRAO = { trilha: true };
const VOLUME_TRILHA = 0.2;
const VOLUME_TRILHA_NARRACAO = 0.08;
const FAIXA_LOCAL = 'trilha_ambiente';
const CACHE_PLAYLIST_MS = 24 * 60 * 60 * 1000;
const LIMITE_CREDITOS = 30;
const TIMEOUT_BUSCA_MS = 8000;
const ANTECEDENCIA_PRELOAD_MS = 12000;
const TIMEOUT_PREPARO_MS = 25000;
const MAX_RECENTES = 6;

let preferencias = { ...PADRAO };
let duckingAtivo = false;
let categoriaConfigurada = false;
let iniciado = false;
let trilhaAtual = null;
let ultimaFaixaRemota = null;
let baseLocal = null;
let baseLocalTocando = false;
let humorAtual = 'leitura';
let geracao = 0;
let carregando = false;
let aguardandoProxima = false;
let proxima = null;
let timerPreload = null;
let preaquecendo = false;
let playlistsMemoria = null;
let historicoMemoria = null;

export function obterPreferenciasAudio() {
  return { ...preferencias };
}

export async function carregarPreferenciasAudio() {
  try {
    const salvo = await AsyncStorage.getItem(CHAVE);
    if (salvo) {
      const bruto = JSON.parse(salvo);
      preferencias = { trilha: bruto?.trilha !== false };
    } else {
      preferencias = { ...PADRAO };
    }
  } catch {
    preferencias = { ...PADRAO };
  }
  return { ...preferencias };
}

async function salvarPreferencias() {
  try {
    await AsyncStorage.setItem(CHAVE, JSON.stringify(preferencias));
  } catch {
    // Mantém a preferência apenas nesta sessão.
  }
}

export function obterHumorTrilha() {
  return humorAtual;
}

function volumeAtual() {
  return duckingAtivo ? VOLUME_TRILHA_NARRACAO : VOLUME_TRILHA;
}

function aplicarVolume() {
  const volume = volumeAtual();
  [trilhaAtual, baseLocal].forEach(som => {
    if (!som) {
      return;
    }
    try {
      som.setVolume(volume);
    } catch {
      // Ignora falha ao ajustar o volume.
    }
  });
}

/**
 * Abaixa a trilha enquanto o narrador por voz fala, para a leitura não
 * competir com a música. Volta ao volume normal quando a fala termina.
 */
export function definirDuckingTrilha(ativo) {
  duckingAtivo = Boolean(ativo);
  aplicarVolume();
}

export async function definirTrilhaAtiva(valor) {
  preferencias = { ...preferencias, trilha: Boolean(valor) };
  await salvarPreferencias();
  if (!preferencias.trilha) {
    pararTrilha();
  }
  return { ...preferencias };
}

function configurarCategoria() {
  if (categoriaConfigurada) {
    return;
  }
  categoriaConfigurada = true;
  try {
    if (typeof Sound.setCategory === 'function') {
      // No Android, 'Ambient' vira o stream de notificação (volume/DND);
      // 'Playback' usa o volume de mídia, como o jogador espera.
      Sound.setCategory(
        Platform.OS === 'android' ? 'Playback' : 'Ambient',
        true,
      );
    }
  } catch {
    // Sem módulo nativo: segue sem categoria.
  }
}

function musicaRemotaDisponivel() {
  try {
    const config = obterConfigIA();
    const proxy = String(config?.proxyUrl || '').trim();
    return Boolean(
      config?.modo === 'remoto' &&
        proxy &&
        !/SEU-WORKER|SEU_DOMINIO|exemplo\.workers\.dev/i.test(proxy),
    );
  } catch {
    return false;
  }
}

function pararSom(som) {
  if (!som) {
    return;
  }
  try {
    som.stop(() => {
      try {
        som.release();
      } catch {
        // O som já foi liberado.
      }
    });
  } catch {
    try {
      som.release();
    } catch {
      // Ignora.
    }
  }
}

// ---------------------------------------------------------------------------
// Cache de playlists por clima.
// ---------------------------------------------------------------------------
export function limparCacheMusicas() {
  playlistsMemoria = null;
  historicoMemoria = null;
  ultimaFaixaRemota = null;
}

async function lerPlaylists() {
  if (playlistsMemoria) {
    return playlistsMemoria;
  }
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_PLAYLISTS);
    const dados = bruto ? JSON.parse(bruto) : {};
    playlistsMemoria =
      dados && typeof dados === 'object' && !Array.isArray(dados) ? dados : {};
  } catch {
    playlistsMemoria = {};
  }
  return playlistsMemoria;
}

async function salvarPlaylists(mapa) {
  playlistsMemoria = mapa;
  try {
    await AsyncStorage.setItem(CHAVE_PLAYLISTS, JSON.stringify(mapa));
  } catch {
    // Mantém o cache só em memória.
  }
}

async function buscarPlaylistHumor(humor) {
  const chave = normalizarHumorTrilha(humor);
  const mapa = await lerPlaylists();
  const atual = mapa[chave];
  const agora = Date.now();
  if (
    atual &&
    Array.isArray(atual.tracks) &&
    atual.tracks.length > 0 &&
    agora - Number(atual.atualizadoEm || 0) < CACHE_PLAYLIST_MS
  ) {
    return atual.tracks;
  }

  if (!musicaRemotaDisponivel()) {
    return [];
  }

  let controller = null;
  let timer = null;
  try {
    const config = obterConfigIA();
    const base = String(config?.proxyUrl || '').replace(/\/+$/, '');
    const endereco = `${base}/music?humor=${encodeURIComponent(chave)}`;
    if (typeof AbortController === 'function') {
      controller = new AbortController();
      timer = setTimeout(() => controller.abort(), TIMEOUT_BUSCA_MS);
    }
    const resposta = await fetch(endereco, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'anime-ia/1.0',
      },
      signal: controller ? controller.signal : undefined,
    });
    if (!resposta || !resposta.ok) {
      throw new Error('music http');
    }
    const corpo = await resposta.json();
    const tracks = Array.isArray(corpo?.tracks)
      ? corpo.tracks.filter(
          faixa =>
            faixa &&
            typeof faixa.url === 'string' &&
            /^https:\/\//i.test(faixa.url),
        )
      : [];
    if (tracks.length > 0) {
      mapa[chave] = { tracks, atualizadoEm: agora };
      await salvarPlaylists(mapa);
      return tracks;
    }
    return atual && Array.isArray(atual.tracks) ? atual.tracks : [];
  } catch {
    return atual && Array.isArray(atual.tracks) ? atual.tracks : [];
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

// ---------------------------------------------------------------------------
// Histórico por clima: evita repetir as últimas faixas tocadas.
// ---------------------------------------------------------------------------
async function lerHistorico() {
  if (historicoMemoria) {
    return historicoMemoria;
  }
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_HISTORICO);
    const dados = bruto ? JSON.parse(bruto) : {};
    historicoMemoria =
      dados && typeof dados === 'object' && !Array.isArray(dados) ? dados : {};
  } catch {
    historicoMemoria = {};
  }
  return historicoMemoria;
}

async function salvarHistorico(mapa) {
  historicoMemoria = mapa;
  try {
    await AsyncStorage.setItem(CHAVE_HISTORICO, JSON.stringify(mapa));
  } catch {
    // Mantém o histórico apenas em memória.
  }
}

async function escolherFaixa(humor, tracks, { evitarId = null } = {}) {
  const chave = normalizarHumorTrilha(humor);
  const validas = tracks.filter(faixa => faixa?.url);
  if (!validas.length) {
    return null;
  }
  const mapa = await lerHistorico();
  const anteriores = Array.isArray(mapa[chave]) ? mapa[chave] : [];
  const limite = Math.min(4, Math.max(0, validas.length - 1));
  const bloqueadas = new Set([
    ...(limite > 0 ? anteriores.slice(-limite) : []),
    ...(evitarId ? [evitarId] : []),
  ]);
  let candidatas = validas.filter(faixa => !bloqueadas.has(faixa.id));
  if (!candidatas.length && evitarId) {
    candidatas = validas.filter(faixa => faixa.id !== evitarId);
  }
  if (!candidatas.length) {
    candidatas = validas;
  }
  const escolhida = candidatas[Math.floor(Math.random() * candidatas.length)];
  mapa[chave] = [...anteriores, escolhida.id]
    .filter((id, indice, lista) => lista.lastIndexOf(id) === indice)
    .slice(-MAX_RECENTES);
  salvarHistorico(mapa).catch(() => {});
  return escolhida;
}

// ---------------------------------------------------------------------------
// Créditos das faixas CC-BY efetivamente tocadas.
// ---------------------------------------------------------------------------
async function registrarCredito(faixa) {
  if (!faixa?.id) {
    return;
  }
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_CREDITOS);
    const lista = bruto ? JSON.parse(bruto) : [];
    const atual = Array.isArray(lista) ? lista : [];
    if (atual.some(item => item.id === faixa.id)) {
      return;
    }
    const novo = [
      ...atual,
      {
        id: faixa.id,
        titulo: faixa.titulo || '',
        autor: faixa.autor || '',
        licenca: faixa.licenca || '',
        licencaUrl: faixa.licencaUrl || '',
        pagina: faixa.pagina || '',
        attribution: faixa.attribution || '',
      },
    ].slice(-LIMITE_CREDITOS);
    await AsyncStorage.setItem(CHAVE_CREDITOS, JSON.stringify(novo));
  } catch {
    // Sem armazenamento: crédito não fica salvo.
  }
}

export async function listarCreditosMusica() {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_CREDITOS);
    const lista = bruto ? JSON.parse(bruto) : [];
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Camada local (loop que garante música sem interrupção).
// ---------------------------------------------------------------------------
function garantirBaseLocal() {
  if (!iniciado || !preferencias.trilha) {
    return;
  }
  if (!baseLocal) {
    let som;
    try {
      configurarCategoria();
      som = new Sound(FAIXA_LOCAL, null, erro => {
        if (erro || !som) {
          if (som) {
            try {
              som.release();
            } catch {
              // Ignora.
            }
          }
          if (baseLocal === som) {
            baseLocal = null;
            baseLocalTocando = false;
          }
          return;
        }
        if (baseLocal !== som || !iniciado || !preferencias.trilha) {
          try {
            som.release();
          } catch {
            // Ignora.
          }
          if (baseLocal === som) {
            baseLocal = null;
          }
          return;
        }
        try {
          som.setNumberOfLoops(-1);
          som.setVolume(volumeAtual());
        } catch {
          // Ajustes opcionais.
        }
        if (!trilhaAtual && !baseLocalTocando) {
          try {
            som.play(() => {});
            baseLocalTocando = true;
          } catch {
            baseLocalTocando = false;
          }
        }
      });
      baseLocal = som;
      baseLocalTocando = false;
    } catch {
      baseLocal = null;
      baseLocalTocando = false;
    }
    return;
  }
  if (trilhaAtual || baseLocalTocando) {
    return;
  }
  try {
    baseLocal.setNumberOfLoops(-1);
    baseLocal.setVolume(volumeAtual());
    baseLocal.play(() => {});
    baseLocalTocando = true;
  } catch {
    baseLocalTocando = false;
  }
}

function pausarBaseLocal() {
  if (!baseLocal || !baseLocalTocando) {
    return;
  }
  try {
    baseLocal.pause();
  } catch {
    // Ignora.
  }
  baseLocalTocando = false;
}

function liberarBaseLocal() {
  const som = baseLocal;
  baseLocal = null;
  baseLocalTocando = false;
  if (som) {
    pararSom(som);
  }
}

// ---------------------------------------------------------------------------
// Reprodução remota com pré-carregamento da próxima faixa.
// ---------------------------------------------------------------------------
function limparTimerPreload() {
  if (timerPreload) {
    clearTimeout(timerPreload);
    timerPreload = null;
  }
}

function descartarProxima() {
  aguardandoProxima = false;
  const item = proxima;
  proxima = null;
  if (item?.som) {
    pararSom(item.som);
  }
}

function prepararSomRemoto(faixa, aoPronta, aoFalhar) {
  let som;
  let encerrado = false;
  let timer = null;
  const falhar = erro => {
    if (encerrado) {
      return;
    }
    encerrado = true;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (som) {
      try {
        som.release();
      } catch {
        // Ignora.
      }
    }
    if (typeof aoFalhar === 'function') {
      aoFalhar(erro);
    }
  };
  try {
    configurarCategoria();
    som = new Sound(faixa.url, null, erro => {
      if (encerrado) {
        if (som) {
          try {
            som.release();
          } catch {
            // Ignora.
          }
        }
        return;
      }
      encerrado = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (erro || !som) {
        if (som) {
          try {
            som.release();
          } catch {
            // Ignora.
          }
        }
        if (typeof aoFalhar === 'function') {
          aoFalhar(erro);
        }
        return;
      }
      aoPronta(som);
    });
    timer = setTimeout(
      () => falhar(new Error('Tempo esgotado ao preparar a música.')),
      TIMEOUT_PREPARO_MS,
    );
  } catch (falha) {
    falhar(falha);
    return null;
  }
  return som;
}

function iniciarSomRemoto(som, faixa, minhaGeracao) {
  if (!iniciado || !preferencias.trilha || minhaGeracao !== geracao) {
    pararSom(som);
    return;
  }
  const antigo = trilhaAtual;
  trilhaAtual = som;
  ultimaFaixaRemota = faixa?.id || ultimaFaixaRemota;
  carregando = false;
  aguardandoProxima = false;
  pausarBaseLocal();
  try {
    som.setNumberOfLoops(0);
    som.setVolume(volumeAtual());
    som.play(() => aoTerminarFaixa(som, minhaGeracao));
  } catch {
    if (trilhaAtual === som) {
      trilhaAtual = null;
    }
    if (antigo && antigo !== som) {
      pararSom(antigo);
    }
    pararSom(som);
    garantirBaseLocal();
    return;
  }
  if (antigo && antigo !== som) {
    pararSom(antigo);
  }
  registrarCredito(faixa).catch(() => {});
  agendarPreload(minhaGeracao, faixa);
}

function agendarPreload(minhaGeracao, faixa) {
  limparTimerPreload();
  const duracao = Number(faixa?.duracaoMs) || 0;
  const atraso =
    duracao > 0 ? Math.max(1000, duracao - ANTECEDENCIA_PRELOAD_MS) : 15000;
  timerPreload = setTimeout(() => {
    timerPreload = null;
    if (minhaGeracao !== geracao || !iniciado || !preferencias.trilha) {
      return;
    }
    prepararProxima(minhaGeracao).catch(() => {});
  }, atraso);
}

async function prepararProxima(minhaGeracao) {
  if (minhaGeracao !== geracao || !iniciado || !preferencias.trilha) {
    return;
  }
  if (proxima?.geracao === minhaGeracao) {
    return;
  }
  let tracks;
  try {
    tracks = await buscarPlaylistHumor(humorAtual);
  } catch {
    return;
  }
  if (minhaGeracao !== geracao || !iniciado || !preferencias.trilha) {
    return;
  }
  if (proxima?.geracao === minhaGeracao || !tracks.length) {
    return;
  }
  const faixa = await escolherFaixa(humorAtual, tracks, {
    evitarId: ultimaFaixaRemota,
  });
  if (!faixa || minhaGeracao !== geracao || !iniciado || !preferencias.trilha) {
    return;
  }
  if (proxima?.geracao === minhaGeracao) {
    return;
  }
  const item = { som: null, faixa, pronto: false, geracao: minhaGeracao };
  proxima = item;
  const som = prepararSomRemoto(
    faixa,
    somPronto => {
      if (
        proxima !== item ||
        minhaGeracao !== geracao ||
        !iniciado ||
        !preferencias.trilha
      ) {
        pararSom(somPronto);
        if (proxima === item) {
          proxima = null;
        }
        return;
      }
      item.som = somPronto;
      item.pronto = true;
      if (aguardandoProxima && !trilhaAtual) {
        proxima = null;
        iniciarSomRemoto(somPronto, faixa, minhaGeracao);
      }
    },
    () => {
      if (proxima === item) {
        proxima = null;
      }
      if (aguardandoProxima && !trilhaAtual && minhaGeracao === geracao) {
        aguardandoProxima = false;
        garantirBaseLocal();
      }
    },
  );
  item.som = som;
}

function aoTerminarFaixa(som, minhaGeracao) {
  if (trilhaAtual !== som) {
    return;
  }
  trilhaAtual = null;
  try {
    som.release();
  } catch {
    // Ignora.
  }
  if (!iniciado || !preferencias.trilha) {
    return;
  }
  if (minhaGeracao !== geracao) {
    // O clima já mudou e a próxima faixa está sendo preparada.
    garantirBaseLocal();
    return;
  }
  if (proxima?.geracao === minhaGeracao) {
    if (proxima.pronto && proxima.som) {
      const item = proxima;
      proxima = null;
      iniciarSomRemoto(item.som, item.faixa, minhaGeracao);
      return;
    }
    aguardandoProxima = true;
    garantirBaseLocal();
    return;
  }
  // Sem próxima pronta: o loop local cobre enquanto ela é preparada.
  garantirBaseLocal();
  aguardandoProxima = true;
  prepararProxima(minhaGeracao).catch(() => {});
}

function iniciarHumor(humor) {
  humorAtual = normalizarHumorTrilha(humor);
  const minhaGeracao = ++geracao;
  limparTimerPreload();
  descartarProxima();
  carregando = true;
  if (!iniciado || !preferencias.trilha) {
    carregando = false;
    return;
  }
  if (!trilhaAtual) {
    garantirBaseLocal();
  }
  buscarPlaylistHumor(humorAtual)
    .then(async tracks => {
      if (minhaGeracao !== geracao || !iniciado || !preferencias.trilha) {
        return;
      }
      if (!tracks.length) {
        carregando = false;
        garantirBaseLocal();
        return;
      }
      const faixa = await escolherFaixa(humorAtual, tracks, {
        evitarId: ultimaFaixaRemota,
      });
      if (!faixa) {
        carregando = false;
        garantirBaseLocal();
        return;
      }
      if (minhaGeracao !== geracao || !iniciado || !preferencias.trilha) {
        return;
      }
      prepararSomRemoto(
        faixa,
        som => {
          if (minhaGeracao !== geracao || !iniciado || !preferencias.trilha) {
            pararSom(som);
            return;
          }
          iniciarSomRemoto(som, faixa, minhaGeracao);
        },
        () => {
          if (minhaGeracao !== geracao) {
            return;
          }
          carregando = false;
          garantirBaseLocal();
        },
      );
    })
    .catch(() => {
      if (minhaGeracao === geracao) {
        carregando = false;
        garantirBaseLocal();
      }
    });
}

/**
 * Pré-carrega as listas dos climas em segundo plano (não baixa o áudio).
 */
export function preaquecerPlaylistsMusica() {
  if (preaquecendo || !musicaRemotaDisponivel()) {
    return;
  }
  preaquecendo = true;
  Promise.all(
    HUMORES_TRILHA.filter(humor => humor !== humorAtual).map(humor =>
      buscarPlaylistHumor(humor).catch(() => []),
    ),
  ).finally(() => {
    preaquecendo = false;
  });
}

/**
 * Liga a trilha no clima pedido (ou mantém o atual). Idempotente: chamadas
 * repetidas com o mesmo clima não reiniciam a faixa.
 */
export function iniciarTrilha(humor) {
  iniciado = true;
  if (!preferencias.trilha) {
    return;
  }
  const chave = humor ? normalizarHumorTrilha(humor) : humorAtual;
  if (chave === humorAtual && (trilhaAtual || carregando)) {
    preaquecerPlaylistsMusica();
    return;
  }
  iniciarHumor(chave);
  preaquecerPlaylistsMusica();
}

export function definirHumorTrilha(humor) {
  const chave = normalizarHumorTrilha(humor);
  const anterior = humorAtual;
  humorAtual = chave;
  if (!iniciado || !preferencias.trilha) {
    return;
  }
  if (chave === anterior && (trilhaAtual || carregando)) {
    return;
  }
  iniciarHumor(chave);
}

export function pararTrilha() {
  iniciado = false;
  geracao += 1;
  carregando = false;
  limparTimerPreload();
  descartarProxima();
  const remota = trilhaAtual;
  trilhaAtual = null;
  if (remota) {
    pararSom(remota);
  }
  liberarBaseLocal();
}
