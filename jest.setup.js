/* eslint-env jest */

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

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
