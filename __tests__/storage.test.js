import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  carregarCampanha,
  carregarPersonagem,
  listarPersonagens,
  removerPersonagem,
  salvarCampanha,
  salvarPersonagem,
} from '../src/services/gameStorage';

function personagem(id) {
  return {
    id,
    universoId: 'onepiece',
    nome: `Personagem ${id}`,
    vida: 50,
    vidaMaxima: 50,
    atualizadoEm: '2026-01-01T00:00:00.000Z',
  };
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('gameStorage', () => {
  test('salva e carrega personagem', async () => {
    await salvarPersonagem(personagem('per-1'));

    const carregado = await carregarPersonagem('per-1');
    expect(carregado.nome).toBe('Personagem per-1');
  });

  test('lista personagens por universo', async () => {
    await salvarPersonagem(personagem('per-1'));
    await salvarPersonagem(personagem('per-2'));
    await salvarPersonagem({
      ...personagem('per-3'),
      universoId: 'outro',
    });

    const lista = await listarPersonagens('onepiece');
    expect(lista.map(item => item.id).sort()).toEqual(['per-1', 'per-2']);
  });

  test('salva e carrega campanha por personagem', async () => {
    await salvarCampanha({
      id: 'cam-1',
      universoId: 'onepiece',
      personagemId: 'per-1',
      narrativaAtual: 'Cena inicial.',
    });

    const campanha = await carregarCampanha('per-1');
    expect(campanha.narrativaAtual).toBe('Cena inicial.');
  });

  test('persiste diário, resumo, objetivo e histórico da campanha', async () => {
    await salvarCampanha({
      id: 'cam-2',
      universoId: 'onepiece',
      personagemId: 'per-1',
      diario: [
        {
          ordem: 1,
          tipo: 'viagem',
          resumo: 'O jogador partiu de Foosha.',
          local: 'foosha-village',
        },
      ],
      resumoDaHistoria: 'O jogador partiu de Foosha e seguiu para o mar.',
      objetivoAtual: 'Encontrar o próximo destino.',
      objetivoCentral: 'Descobrir a verdade do One Piece nesta campanha.',
      proximoPasso: 'Falar com a capitã.',
      pistas: ['Uma marca de sal no cais.'],
      segredos: [
        {
          id: 'one-piece-campanha',
          titulo: 'O arquivo vivo',
          conteudo: 'Uma interpretação original.',
          revelado: false,
          origem: 'campanha',
        },
      ],
      historicoAcoes: ['Partir de Foosha.', 'Conversar com a capitã.'],
    });

    const campanha = await carregarCampanha('per-1');

    expect(campanha.resumoDaHistoria).toContain('partiu de Foosha');
    expect(campanha.objetivoAtual).toBe('Encontrar o próximo destino.');
    expect(campanha.objetivoCentral).toBe(
      'Descobrir a verdade do One Piece nesta campanha.',
    );
    expect(campanha.proximoPasso).toBe('Falar com a capitã.');
    expect(campanha.historicoAcoes).toHaveLength(2);
    expect(campanha.pistas).toEqual(['Uma marca de sal no cais.']);
    expect(campanha.segredos[0]).toMatchObject({
      id: 'one-piece-campanha',
      revelado: false,
    });
    expect(campanha.diario[0]).toMatchObject({
      tipo: 'viagem',
      local: 'foosha-village',
    });
  });

  test('remove personagem, campanha e índice', async () => {
    await salvarPersonagem(personagem('per-1'));
    await salvarCampanha({
      id: 'cam-1',
      universoId: 'onepiece',
      personagemId: 'per-1',
    });

    const removido = await removerPersonagem('per-1');

    expect(removido).toBe(true);
    expect(await carregarPersonagem('per-1')).toBeNull();
    expect(await carregarCampanha('per-1')).toBeNull();
    expect(await listarPersonagens('onepiece')).toEqual([]);
  });
});
