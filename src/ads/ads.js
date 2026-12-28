import { useEffect, useState } from 'react';
import mobileAds, { AdsConsent } from 'react-native-google-mobile-ads';

/**
 * Estado global dos anúncios: consentimento (UMP) antes de inicializar o SDK.
 * Nenhum anúncio é pedido enquanto o consentimento obrigatório não permitir.
 */
let estadoAtual = 'ocioso';
let iniciado = null;
const ouvintes = new Set();

function definirEstado(novo) {
  estadoAtual = novo;
  ouvintes.forEach(ouvinte => {
    try {
      ouvinte(novo);
    } catch {
      // Um ouvinte inválido não bloqueia os anúncios.
    }
  });
}

export function estadoDosAnuncios() {
  return estadoAtual;
}

export async function iniciarAnuncios() {
  if (iniciado) {
    return iniciado;
  }
  if (estadoAtual === 'ocioso') {
    definirEstado('carregando');
  }

  iniciado = (async () => {
    try {
      let podePedir = true;
      try {
        if (typeof AdsConsent?.gatherConsent === 'function') {
          const info = await AdsConsent.gatherConsent();
          if (info && info.canRequestAds === false) {
            podePedir = false;
          }
        }
      } catch {
        try {
          const info = await AdsConsent?.getConsentInfo?.();
          if (info && info.canRequestAds === false) {
            podePedir = false;
          }
        } catch {
          // Sem UMP disponível: segue tentando inicializar.
        }
      }

      if (!podePedir) {
        definirEstado('indisponivel');
        return false;
      }

      await mobileAds().initialize();
      definirEstado('pronto');
      return true;
    } catch {
      definirEstado('indisponivel');
      return false;
    }
  })();

  return iniciado;
}

export function useEstadoAnuncios() {
  const [estado, setEstado] = useState(estadoAtual);

  useEffect(() => {
    const ouvinte = valor => setEstado(valor);
    ouvintes.add(ouvinte);
    setEstado(estadoAtual);
    iniciarAnuncios();
    return () => {
      ouvintes.delete(ouvinte);
    };
  }, []);

  return estado;
}

/**
 * Reabre o formulário de consentimento (UMP) para o jogador alterar a
 * privacidade dos anúncios depois da primeira escolha.
 */
export async function abrirOpcoesPrivacidadeAnuncios() {
  try {
    if (typeof AdsConsent?.showPrivacyOptionsForm !== 'function') {
      return false;
    }
    await AdsConsent.showPrivacyOptionsForm();
    return true;
  } catch {
    return false;
  }
}
