import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import Sound from 'react-native-sound';

/**
 * Trilha ambiente do app.
 *
 * O WAV fica em android/app/src/main/res/raw/trilha_ambiente.wav e é gerado
 * por scripts/gerar-audio.js. Qualquer falha do áudio é ignorada para nunca
 * atrapalhar a história.
 */

const CHAVE = '@anime-ia/audio';
const PADRAO = { trilha: true };
const VOLUME_TRILHA = 0.2;
const VOLUME_TRILHA_NARRACAO = 0.08;

let preferencias = { ...PADRAO };
let trilhaAtual = null;
let carregandoTrilha = false;
let categoriaConfigurada = false;
let duckingAtivo = false;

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

/**
 * Abaixa a trilha enquanto o narrador por voz fala, para a leitura não
 * competir com a música. Volta ao volume normal quando a fala termina.
 */
export function definirDuckingTrilha(ativo) {
  duckingAtivo = Boolean(ativo);
  if (!trilhaAtual) {
    return;
  }
  try {
    trilhaAtual.setVolume(
      duckingAtivo ? VOLUME_TRILHA_NARRACAO : VOLUME_TRILHA,
    );
  } catch {
    // Ignora falha ao ajustar o volume.
  }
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
        som.setVolume(
          duckingAtivo ? VOLUME_TRILHA_NARRACAO : VOLUME_TRILHA,
        );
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
