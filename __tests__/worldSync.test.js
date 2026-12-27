import AsyncStorage from '@react-native-async-storage/async-storage';
import { sincronizarMundo } from '../src/services/firebaseSync';
import {
  cancelarSincronizacoesPendentes,
  salvarMundo,
} from '../src/services/worldStorage';

jest.mock('../src/services/firebaseSync', () => ({
  sincronizarMundo: jest.fn(() => Promise.resolve(true)),
}));

beforeEach(async () => {
  await AsyncStorage.clear();
  sincronizarMundo.mockClear();
});

afterEach(() => {
  cancelarSincronizacoesPendentes();
  jest.useRealTimers();
});

describe('debounce de sincronização do mundo', () => {
  test('agrupa vários salvamentos em um único envio após o atraso', async () => {
    jest.useFakeTimers();

    await salvarMundo('onepiece', 'per-sync', { personagens: {}, v: 1 });
    await salvarMundo('onepiece', 'per-sync', { personagens: {}, v: 2 });
    await salvarMundo('onepiece', 'per-sync', { personagens: {}, v: 3 });

    expect(sincronizarMundo).not.toHaveBeenCalled();

    jest.advanceTimersByTime(2600);

    expect(sincronizarMundo).toHaveBeenCalledTimes(1);
    expect(sincronizarMundo.mock.calls[0][0]).toBe('onepiece');
    expect(sincronizarMundo.mock.calls[0][1]).toBe('per-sync');
    expect(sincronizarMundo.mock.calls[0][2]).toMatchObject({ v: 3 });
  });
});
