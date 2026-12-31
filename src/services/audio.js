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
 * - Cada clima (leitura, tensão, terror, combate, vitória, epílogo) busca uma
 *   lista de faixas CC0/CC-BY no Worker (Openverse), com cache local de 24h.
 * - A escolha é aleatória e evita repetir a faixa anterior do mesmo clima.
 * - Sem internet, sem chave ou sem faixa adequada, cai na trilha local
 *   `trilha_ambiente.wav` em loop (offline).
 * - Enquanto o narrador por voz fala, o volume cai para 8%.
 */

const CHAVE = '@anime-ia/audio';
const CHAVE_PLAYLISTS = '@anime-ia/musicas-playlists';
const CHAVE_CREDITOS = '@anime-ia/musicas-creditos';
const PADRAO = { trilha: true };
const VOLUME_TRILHA = 0.2;
const VOLUME_TRILHA_NARRACAO = 0.08;
const FAIXA_LOCAL = 'trilha_ambiente';
const CACHE_PLAYLIST_MS = 24 * 60 * 60 * 1000;
const LIMITE_CREDITOS = 30;
const TIMEOUT_BUSCA_MS = 8000;

let preferencias = { ...PADRAO };
let duckingAtivo = false;
let categoriaConfigurada = false;
let iniciado = false;
let trilhaAtual = null;
let humorAtual = 'leitura';
let geracao = 0;
let carregando = false;
let preaquecendo = false;
let playlistsMemoria = null;
const ultimaFaixaPorHumor = {};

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

function aplicarVolume(som = trilhaAtual) {
  if (!som) {
    return;
  }
  try {
    som.setVolume(volumeAtual());
  } catch {
    // Ignora falha ao ajustar o volume.
  }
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
  if (preferencias.trilha) {
    iniciarTrilha();
  } else {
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
    return [];
  } catch {
    return atual && Array.isArray(atual.tracks) ? atual.tracks : [];
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

function escolherFaixa(humor, tracks) {
  const chave = normalizarHumorTrilha(humor);
  const ultima = ultimaFaixaPorHumor[chave];
  const validas = tracks.filter(faixa => faixa?.url);
  const diferentes = validas.filter(faixa => faixa.id !== ultima);
  const lista = diferentes.length ? diferentes : validas;
  if (!lista.length) {
    return null;
  }
  const escolhida = lista[Math.floor(Math.random() * lista.length)];
  ultimaFaixaPorHumor[chave] = escolhida.id;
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
// Reprodução.
// ---------------------------------------------------------------------------
function trocarSom(novoSom, faixa) {
  const antigo = trilhaAtual;
  trilhaAtual = novoSom;
  carregando = false;
  if (faixa) {
    registrarCredito(faixa).catch(() => {});
  }
  if (antigo && antigo !== novoSom) {
    pararSom(antigo);
  }
}

function tocarLocal(minhaGeracao) {
  let som;
  try {
    configurarCategoria();
    som = new Sound(FAIXA_LOCAL, null, error => {
      if (minhaGeracao !== geracao) {
        if (som) {
          try {
            som.release();
          } catch {
            // Ignora.
          }
        }
        return;
      }
      if (error || !som || !preferencias.trilha) {
        if (minhaGeracao === geracao) {
          carregando = false;
        }
        if (som) {
          try {
            som.release();
          } catch {
            // Ignora.
          }
        }
        return;
      }
      try {
        som.setNumberOfLoops(-1);
        som.setVolume(volumeAtual());
        som.play(() => {});
        trocarSom(som, null);
      } catch {
        carregando = false;
        try {
          som.release();
        } catch {
          // Ignora.
        }
      }
    });
  } catch {
    carregando = false;
  }
}

function tocarRemota(faixa, minhaGeracao) {
  let som;
  try {
    configurarCategoria();
    som = new Sound(faixa.url, null, error => {
      if (minhaGeracao !== geracao) {
        if (som) {
          try {
            som.release();
          } catch {
            // Ignora.
          }
        }
        return;
      }
      if (!preferencias.trilha) {
        carregando = false;
        if (som) {
          try {
            som.release();
          } catch {
            // Ignora.
          }
        }
        return;
      }
      if (error || !som) {
        if (som) {
          try {
            som.release();
          } catch {
            // Ignora.
          }
        }
        tocarLocal(minhaGeracao);
        return;
      }
      try {
        som.setNumberOfLoops(0);
        som.setVolume(volumeAtual());
        som.play(() => {
          if (minhaGeracao !== geracao || trilhaAtual !== som) {
            return;
          }
          trilhaAtual = null;
          try {
            som.release();
          } catch {
            // Ignora.
          }
          if (preferencias.trilha) {
            iniciarHumor(humorAtual);
          }
        });
        trocarSom(som, faixa);
      } catch {
        try {
          som.release();
        } catch {
          // Ignora.
        }
        tocarLocal(minhaGeracao);
      }
    });
  } catch {
    tocarLocal(minhaGeracao);
  }
}

function iniciarHumor(humor) {
  humorAtual = normalizarHumorTrilha(humor);
  const minhaGeracao = ++geracao;
  carregando = true;
  if (!preferencias.trilha) {
    carregando = false;
    return;
  }
  buscarPlaylistHumor(humorAtual)
    .then(tracks => {
      if (minhaGeracao !== geracao || !preferencias.trilha) {
        return;
      }
      const faixa = tracks.length ? escolherFaixa(humorAtual, tracks) : null;
      if (faixa) {
        tocarRemota(faixa, minhaGeracao);
      } else {
        tocarLocal(minhaGeracao);
      }
    })
    .catch(() => {
      if (minhaGeracao === geracao && preferencias.trilha) {
        tocarLocal(minhaGeracao);
      }
    });
}

/** Pré-carrega as listas dos climas em segundo plano (não baixa o áudio). */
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

export function iniciarTrilha() {
  iniciado = true;
  if (!preferencias.trilha || trilhaAtual || carregando) {
    return;
  }
  iniciarHumor(humorAtual || 'leitura');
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
  const som = trilhaAtual;
  trilhaAtual = null;
  if (som) {
    pararSom(som);
  }
}
