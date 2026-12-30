import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import Sound from 'react-native-sound';

/**
 * Efeitos sonoros e trilha ambiente.
 *
 * Os arquivos WAV ficam em android/app/src/main/res/raw e são gerados por
 * scripts/gerar-audio.js. O áudio é opcional: qualquer falha do módulo nativo
 * é ignorada para nunca atrapalhar a história.
 */

const CHAVE = '@anime-ia/audio';
const PADRAO = { efeitos: true, trilha: true };
const VOLUME_TRILHA = 0.2;

let preferencias = { ...PADRAO };
let trilhaAtual = null;
let carregandoTrilha = false;
const ultimosEfeitos = new Map();
let categoriaConfigurada = false;

function configurarCategoria() {
  if (categoriaConfigurada) {
    return;
  }
  categoriaConfigurada = true;
  try {
    if (typeof Sound.setCategory === 'function') {
      // No Android, 'Ambient' vira o stream de notificacao (volume/DND);
      // 'Playback' usa o volume de midia, como o jogador espera.
      Sound.setCategory(Platform.OS === 'android' ? 'Playback' : 'Ambient', true);
    }
  } catch {
    // Sem modulo nativo: segue sem categoria.
  }
}

export function obterPreferenciasAudio() {
  return { ...preferencias };
}

export async function carregarPreferenciasAudio() {
  try {
    const salvo = await AsyncStorage.getItem(CHAVE);
    if (salvo) {
      const bruto = JSON.parse(salvo);
      preferencias = {
        efeitos: bruto?.efeitos !== false,
        trilha: bruto?.trilha !== false,
      };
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

export async function definirEfeitosAtivos(valor) {
  preferencias = { ...preferencias, efeitos: Boolean(valor) };
  await salvarPreferencias();
  if (preferencias.efeitos) {
    tocarEfeito('sfx_click');
  }
  return { ...preferencias };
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

export function tocarEfeito(nome) {
  if (!preferencias.efeitos || !nome) {
    return;
  }
  const agora = Date.now();
  if (agora - (ultimosEfeitos.get(nome) || 0) < 90) {
    return;
  }
  ultimosEfeitos.set(nome, agora);

  let som;
  try {
    configurarCategoria();
    som = new Sound(nome, null, error => {
      if (error || !som) {
        return;
      }
      try {
        som.setVolume(0.85);
        som.play(() => {
          try {
            som.release();
          } catch {
            // O som já foi liberado.
          }
        });
      } catch {
        // Falha ao tocar não interrompe a interface.
      }
    });
  } catch {
    // Módulo de áudio indisponível nesta build.
  }
}

export function iniciarTrilha() {
  if (!preferencias.trilha || trilhaAtual || carregandoTrilha) {
    return;
  }
  carregandoTrilha = true;
  let som;
  try {
    configurarCategoria();
    som = new Sound('trilha_ambiente', null, error => {
      carregandoTrilha = false;
      if (error || !som || !preferencias.trilha) {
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
        som.setVolume(VOLUME_TRILHA);
        som.play(() => {});
        trilhaAtual = som;
      } catch {
        try {
          som.release();
        } catch {
          // Ignora.
        }
      }
    });
  } catch {
    carregandoTrilha = false;
  }
}

export function pararTrilha() {
  if (!trilhaAtual) {
    return;
  }
  const som = trilhaAtual;
  trilhaAtual = null;
  try {
    som.stop(() => {
      try {
        som.release();
      } catch {
        // Ignora.
      }
    });
  } catch {
    // Ignora.
  }
}
