/* eslint-env jest */

jest.mock('react-native-google-mobile-ads', () => {
  const TestIds = {
    ADAPTIVE_BANNER: 'ca-app-pub-3940256099942544/9214589741',
    REWARDED_INTERSTITIAL: 'ca-app-pub-3940256099942544/5354046379',
  };
  return {
    __esModule: true,
    default: () => ({ initialize: jest.fn(async () => []) }),
    AdsConsent: {
      gatherConsent: jest.fn(async () => ({ canRequestAds: true })),
      getConsentInfo: jest.fn(async () => ({ canRequestAds: true })),
      showPrivacyOptionsForm: jest.fn(async () => {}),
    },
    BannerAd: () => null,
    BannerAdSize: {
      BANNER: 'banner',
      LARGE_ANCHORED_ADAPTIVE_BANNER: 'large-anchored',
    },
    TestIds,
    useRewardedInterstitialAd: jest.fn(() => ({
      status: 'loaded',
      error: null,
      earnedReward: false,
      show: jest.fn(),
      load: jest.fn(),
      retry: jest.fn(),
      destroy: jest.fn(),
    })),
  };
});

jest.mock('react-native-image-picker', () => ({
  launchImageLibrary: jest.fn(async () => ({ didCancel: true })),
}));

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

jest.mock('react-native-view-shot', () => ({
  __esModule: true,
  captureRef: jest.fn(async () => 'file:///tmp/animeia-momento.png'),
  releaseCapture: jest.fn(),
  default: () => null,
}));

jest.mock('react-native-share', () => ({
  __esModule: true,
  default: { open: jest.fn(async () => ({ success: true })) },
}));

jest.mock('@notifee/react-native', () => {
  const notifee = {
    requestPermission: jest.fn(async () => ({ authorizationStatus: 1 })),
    getNotificationSettings: jest.fn(async () => ({ authorizationStatus: 1 })),
    createChannel: jest.fn(async () => 'canal'),
    displayNotification: jest.fn(async () => {}),
    cancelNotification: jest.fn(async () => {}),
    createTriggerNotification: jest.fn(async () => {}),
  };
  return {
    __esModule: true,
    default: notifee,
    AndroidImportance: { DEFAULT: 3, HIGH: 4 },
    TriggerType: { TIMESTAMP: 0 },
  };
});

jest.mock('react-native-sound', () => {
  class MockSound {
    constructor(nome, basePath, onError) {
      this.nome = nome;
      this.basePath = basePath;
      this.played = false;
      this.released = false;
      MockSound.instancias.push(this);
      const retorno =
        typeof basePath === 'function' ? basePath : onError;
      if (typeof retorno === 'function') {
        const falhar = MockSound.falhar;
        const erro =
          typeof falhar === 'function'
            ? falhar(this.nome)
            : falhar && falhar.test
              ? falhar.test(this.nome)
              : false;
        setTimeout(
          () =>
            erro
              ? retorno(new Error('falha simulada'), null)
              : retorno(null, { duration: 1, numberOfChannels: 1 }),
          0,
        );
      }
    }
    play(cb) {
      this.played = true;
      this.paused = false;
      this.onEnd = typeof cb === 'function' ? cb : null;
      return this;
    }
    pause(cb) {
      this.paused = true;
      if (typeof cb === 'function') {
        cb();
      }
      return this;
    }
    finish() {
      if (typeof this.onEnd === 'function') {
        this.onEnd(true);
      }
    }
    stop(cb) {
      this.stopped = true;
      if (cb) {
        cb();
      }
      return this;
    }
    release() {
      this.released = true;
    }
    setVolume(valor) {
      this.volume = valor;
      return this;
    }
    setNumberOfLoops(valor) {
      this.loops = valor;
      return this;
    }
  }
  MockSound.instancias = [];
  MockSound.falhar = null;
  MockSound.MAIN_BUNDLE = '';
  MockSound.setCategory = jest.fn();
  return { __esModule: true, default: MockSound };
});

jest.mock('@react-native-async-storage/async-storage', () => {
  const armazenamento = new Map();

  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async chave =>
        armazenamento.has(chave) ? armazenamento.get(chave) : null,
      ),
      setItem: jest.fn(async (chave, valor) => {
        armazenamento.set(chave, String(valor));
      }),
      removeItem: jest.fn(async chave => {
        armazenamento.delete(chave);
      }),
      clear: jest.fn(async () => {
        armazenamento.clear();
      }),
      getAllKeys: jest.fn(async () => Array.from(armazenamento.keys())),
    },
  };
});

// Os testes nunca devem chamar a IA real. O modo remoto é exercitado
// apenas com fetch simulado nos testes específicos de aiClient.
const { configurarIA } = require('./src/ai/aiClient');
configurarIA({
  modo: 'mock',
  baseUrl: '',
  modelo: '',
  apiKey: '',
  timeoutMs: 30000,
});
