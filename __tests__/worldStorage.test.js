import AsyncStorage from '@react-native-async-storage/async-storage';
import { afterEach } from '@jest/globals';
import {
  CHAVES,
  cancelarSincronizacoesPendentes,
  carregarMundo,
  flushSincronizacoesPendentes,
  removerMundo,
  salvarMundo,
} from '../src/services/worldStorage';

beforeEach(async () => {
  await AsyncStorage.clear();
});

afterEach(() => {
  cancelarSincronizacoesPendentes();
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

  test('compacta personagens no armazenamento e restaura o estado completo', async () => {
    const mundo = {
      versaoBase: '1.0.0',
      jogador: { localAtual: 'foosha-village' },
      personagens: {
        luffy: {
          vivo: true,
          local: 'foosha-village',
          hostil: false,
          hostilMotivo: null,
          aliado: false,
          memorias: [],
        },
        zoro: {
          vivo: true,
          local: null,
          hostil: true,
          hostilMotivo: 'Duelo',
          aliado: false,
          memorias: ['prometeu revanche'],
        },
        nami: {
          vivo: false,
          local: null,
          hostil: false,
          hostilMotivo: null,
          aliado: false,
          memorias: [],
        },
        'npc-1': {
          vivo: true,
          local: 'foosha-village',
          hostil: false,
          hostilMotivo: null,
          aliado: true,
          memorias: [],
          procedural: true,
          origem: 'procedural',
          nome: 'Taverna',
          papel: 'dono',
          essencia: 'conhece todos os marinheiros',
        },
      },
      eventos: [],
    };
    const brutoOriginal = JSON.stringify(mundo);
    await salvarMundo('onepiece', 'per-compacto', mundo);

    const brutoSalvo = await AsyncStorage.getItem(
      CHAVES.mundo('onepiece', 'per-compacto'),
    );
    expect(brutoSalvo.length).toBeLessThan(brutoOriginal.length);
    expect(brutoSalvo).not.toContain('"hostil":false');
    expect(brutoSalvo).not.toContain('"memorias":[]');
    expect(brutoSalvo).not.toContain('"hostilMotivo":null');

    expect(await carregarMundo('onepiece', 'per-compacto')).toEqual(mundo);
    await expect(flushSincronizacoesPendentes()).resolves.toBeDefined();
  });
});
