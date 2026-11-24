import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  carregarMundo,
  removerMundo,
  salvarMundo,
} from '../src/services/worldStorage';

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('worldStorage', () => {
  test('salva e carrega o mundo por universo e personagem', async () => {
    const mundo = {
      versaoBase: '1.0.0',
      jogador: { localAtual: 'foosha-village' },
      eventos: [],
    };

    await salvarMundo('onepiece', 'per-1', mundo);

    expect(await carregarMundo('onepiece', 'per-1')).toEqual(mundo);
    expect(await carregarMundo('onepiece', 'per-2')).toBeNull();
  });

  test('remove o mundo sem afetar outro personagem', async () => {
    await salvarMundo('onepiece', 'per-1', { id: 'mundo-1' });
    await salvarMundo('onepiece', 'per-2', { id: 'mundo-2' });

    await removerMundo('onepiece', 'per-1');

    expect(await carregarMundo('onepiece', 'per-1')).toBeNull();
    expect(await carregarMundo('onepiece', 'per-2')).toEqual({ id: 'mundo-2' });
  });
});
