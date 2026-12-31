import React, { useEffect, useState } from 'react';
import { AppState, StatusBar, StyleSheet, View } from 'react-native';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import RootNavigator from './src/navigation/RootNavigator';
import { IdiomaProvider } from './src/i18n';
import { carregarAparencia } from './src/services/aparencia';
import { configurarMotorNarrador } from './src/services/narrador';
import {
  carregarPreferenciasAudio,
  definirDuckingTrilha,
} from './src/services/audio';
import { cancelarNotificacaoHistoria } from './src/services/notificacoesHistoria';
import { registrarEvento } from './src/services/telemetria';
import { flushSincronizacoesPendentes } from './src/services/worldStorage';
import { iniciarAnuncios } from './src/ads/ads';
import {
  assinarAparencia,
  obterAparenciaAtual,
  obterTema,
} from './src/ui/tema';

// Motor de voz nativo (react-native-tts). Se o módulo não estiver no APK,
// o app segue sem narração e a preferência fica salva.
try {
  const Tts = require('react-native-tts').default;
  if (Tts) {
    if (typeof Tts.addEventListener === 'function') {
      try {
        Tts.addEventListener('tts-start', () => definirDuckingTrilha(true));
        Tts.addEventListener('tts-finish', () => definirDuckingTrilha(false));
        Tts.addEventListener('tts-cancel', () => definirDuckingTrilha(false));
      } catch {
        // Eventos de voz indisponíveis: segue sem abaixar a trilha.
      }
    }
    let pronto = null;
    const garantirPronto = async () => {
      if (!pronto) {
        pronto = Tts.getInitStatus().catch(() => null);
      }
      return pronto;
    };
    configurarMotorNarrador({
      setDefaultLanguage: async locale => {
        try {
          await Tts.setDefaultLanguage(locale);
        } catch {
          // Idioma sem voz instalada: segue com a voz padrão do aparelho.
        }
      },
      setDefaultVoice: vozId => Tts.setDefaultVoice(vozId),
      setDefaultRate: rate => Tts.setDefaultRate(rate),
      voices: async () => {
        await garantirPronto();
        return Tts.voices();
      },
      stop: () => Tts.stop(),
      speak: async texto => {
        await garantirPronto();
        return Tts.speak(texto);
      },
    });
  }
} catch {
  // Sem módulo nativo: narração por voz indisponível nesta build.
}

export default function App() {
  const [aparenciaPronta, setAparenciaPronta] = useState(false);
  const [versaoAparencia, setVersaoAparencia] = useState(0);

  useEffect(() => {
    registrarEvento('app_open');
    iniciarAnuncios();
    let ativo = true;
    carregarPreferenciasAudio().catch(() => {});
    carregarAparencia().then(() => {
      if (ativo) {
        setAparenciaPronta(true);
      }
    });
    const cancelar = assinarAparencia(() => {
      setVersaoAparencia(versao => versao + 1);
    });
    return () => {
      ativo = false;
      cancelar();
    };
  }, []);

  useEffect(() => {
    const assinatura = AppState.addEventListener('change', estado => {
      if (estado !== 'active') {
        flushSincronizacoesPendentes();
      } else {
        cancelarNotificacaoHistoria();
      }
    });
    return () => {
      if (assinatura && typeof assinatura.remove === 'function') {
        assinatura.remove();
      }
    };
  }, []);

  if (!aparenciaPronta) {
    return (
      <SafeAreaProvider>
        <View
          style={[
            estilosApp.carregando,
            { backgroundColor: obterTema(null).fundo },
          ]}
        />
      </SafeAreaProvider>
    );
  }

  const tema = obterTema(null);
  const escuro = obterAparenciaAtual().modo === 'escuro';
  const temaNavegacao = {
    ...DefaultTheme,
    dark: escuro,
    colors: {
      ...DefaultTheme.colors,
      primary: tema.primaria,
      background: tema.fundo,
      card: tema.superficie,
      text: tema.texto,
      border: tema.borda,
      notification: tema.destaque,
    },
  };

  return (
    <SafeAreaProvider>
      <IdiomaProvider>
        <StatusBar
          barStyle={escuro ? 'light-content' : 'dark-content'}
          backgroundColor={tema.fundo}
        />
        <NavigationContainer key={`app-${versaoAparencia}`} theme={temaNavegacao}>
          <RootNavigator />
        </NavigationContainer>
      </IdiomaProvider>
    </SafeAreaProvider>
  );
}

const estilosApp = StyleSheet.create({
  carregando: {
    flex: 1,
  },
});
