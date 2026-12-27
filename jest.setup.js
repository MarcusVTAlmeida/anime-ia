/* eslint-env jest */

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

jest.mock('react-native-sound', () => {
  class MockSound {
    constructor(nome, basePath, onError) {
      this.nome = nome;
      const retorno =
        typeof basePath === 'function' ? basePath : onError;
      if (typeof retorno === 'function') {
        setTimeout(() => retorno(null, { duration: 1, numberOfChannels: 1 }), 0);
      }
    }
    play(cb) {
      if (cb) {
        cb(true);
      }
      return this;
    }
    stop(cb) {
      if (cb) {
        cb();
      }
      return this;
    }
    release() {}
    setVolume() {
      return this;
    }
    setNumberOfLoops() {
      return this;
    }
  }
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
