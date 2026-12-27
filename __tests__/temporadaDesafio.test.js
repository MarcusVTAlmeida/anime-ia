import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../src/services/rankingDesafio', () => ({
  uidAtual: jest.fn(() => null),
  listarRankingDesafio: jest.fn(async () => []),
  obterMinhaPontuacao: jest.fn(async () => null),
}));

import {
  listarRankingDesafio,
  obterMinhaPontuacao,
  uidAtual,
} from '../src/services/rankingDesafio';
import { chaveDaSemana } from '../src/services/desafioSemanal';
import {
  calcularPremioTemporada,
  marcarPremioTemporadaRecebido,
  obterRegistroTemporada,
  registrarParticipacaoTemporada,
  semanaAnterior,
  verificarPremioTemporada,
} from '../src/services/temporadaDesafio';

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  uidAtual.mockReturnValue(null);
  listarRankingDesafio.mockResolvedValue([]);
  obterMinhaPontuacao.mockResolvedValue(null);
});

test('semanaAnterior aponta para a semana imediatamente anterior', () => {
  const quinta = new Date(2026, 11, 17, 12, 0, 0);
  const anterior = semanaAnterior(quinta);
  expect(anterior).toBe(chaveDaSemana(new Date(2026, 11, 10, 12, 0, 0)));
  expect(anterior).not.toBe(chaveDaSemana(quinta));
  expect(anterior).toMatch(/^\d{4}-W\d{2}$/);
});

test('registra participação mantendo o melhor resultado da semana', async () => {
  const base = {
    semana: '2026-W50',
    personagem: { nome: 'Rina', nivel: 2 },
    campanha: { memoria: { totalTurnos: 5 } },
    mundo: { jogador: { recompensa: 1000 } },
  };

  const primeiro = await registrarParticipacaoTemporada(base);
  expect(primeiro).toMatchObject({
    turnos: 5,
    recompensa: 1000,
    nivel: 2,
    nome: 'Rina',
  });

  await registrarParticipacaoTemporada({
    ...base,
    campanha: { memoria: { totalTurnos: 3 } },
    mundo: { jogador: { recompensa: 9000 } },
  });
  expect(await obterRegistroTemporada('2026-W50')).toMatchObject({
    turnos: 5,
    recompensa: 1000,
  });

  await registrarParticipacaoTemporada({
    ...base,
    personagem: { nome: 'Rina', nivel: 4 },
    campanha: { memoria: { totalTurnos: 8 } },
    mundo: { jogador: { recompensa: 2000 } },
  });
  expect(await obterRegistroTemporada('2026-W50')).toMatchObject({
    turnos: 8,
    recompensa: 2000,
    nivel: 4,
  });
});

test('calcula faixas e bônus do prêmio de temporada', () => {
  expect(calcularPremioTemporada({ participou: false })).toBeNull();

  const participante = calcularPremioTemporada({
    participou: true,
    pontuacao: { turnos: 10 },
    posicao: 25,
    totalParticipantes: 40,
    semana: '2026-W50',
  });
  expect(participante).toMatchObject({
    faixa: 'participante',
    tituloChave: 'temporada.tierParticipante',
    xp: 50,
    moeda: 2000,
    posicao: 25,
  });

  const top10 = calcularPremioTemporada({
    participou: true,
    pontuacao: { turnos: 3 },
    posicao: 8,
    semana: '2026-W50',
  });
  const podio = calcularPremioTemporada({
    participou: true,
    pontuacao: { turnos: 3 },
    posicao: 2,
    semana: '2026-W50',
  });
  const campeao = calcularPremioTemporada({
    participou: true,
    pontuacao: { turnos: 3 },
    posicao: 1,
    semana: '2026-W50',
  });

  expect(top10.faixa).toBe('top10');
  expect(top10.tituloChave).toBe('temporada.tierTop10');
  expect(podio.faixa).toBe('podio');
  expect(podio.tituloChave).toBe('temporada.tierPodio');
  expect(campeao.faixa).toBe('campeao');
  expect(campeao.tituloChave).toBe('temporada.tierCampeao');
  expect(top10.xp).toBeGreaterThan(participante.xp);
  expect(podio.xp).toBeGreaterThan(top10.xp);
  expect(campeao.xp).toBeGreaterThan(podio.xp);
  expect(campeao.moeda).toBeGreaterThan(podio.moeda);
});

test('convidado recebe prêmio de participação pelo registro local e resgate é único', async () => {
  const data = new Date(2026, 11, 17, 12, 0, 0);
  const semana = semanaAnterior(data);

  await registrarParticipacaoTemporada({
    semana,
    personagem: { nome: 'Rina', nivel: 1 },
    campanha: { memoria: { totalTurnos: 4 } },
    mundo: { jogador: { recompensa: 500 } },
  });

  const verificacao = await verificarPremioTemporada({ data });
  expect(verificacao).not.toBeNull();
  expect(verificacao.semana).toBe(semana);
  expect(verificacao.premio.faixa).toBe('participante');
  expect(verificacao.posicao).toBeNull();
  expect(verificacao.jaRecebido).toBe(false);

  await marcarPremioTemporadaRecebido(semana, verificacao.premio);
  const depois = await verificarPremioTemporada({ data });
  expect(depois.jaRecebido).toBe(true);
  expect(depois.recebidoEm).toBeTruthy();
});

test('conta conectada usa a posição do ranking anterior', async () => {
  uidAtual.mockReturnValue('uid-1');
  const data = new Date(2026, 11, 17, 12, 0, 0);
  const semana = semanaAnterior(data);
  listarRankingDesafio.mockResolvedValue([
    {
      uid: 'uid-1',
      nome: 'Rina',
      turnos: 20,
      recompensa: 5000,
      nivel: 3,
      vida: 10,
    },
    { uid: 'uid-2', nome: 'Outro', turnos: 10, recompensa: 100 },
  ]);

  const verificacao = await verificarPremioTemporada({ data });
  expect(verificacao.semana).toBe(semana);
  expect(verificacao.posicao).toBe(1);
  expect(verificacao.totalParticipantes).toBe(2);
  expect(verificacao.premio.faixa).toBe('campeao');
  expect(verificacao.premio.tituloChave).toBe('temporada.tierCampeao');
});

test('sem participação local nem no ranking não há prêmio', async () => {
  const data = new Date(2026, 11, 17, 12, 0, 0);
  expect(await verificarPremioTemporada({ data })).toBeNull();

  uidAtual.mockReturnValue('uid-sem-pontuacao');
  listarRankingDesafio.mockResolvedValue([]);
  obterMinhaPontuacao.mockResolvedValue(null);
  expect(await verificarPremioTemporada({ data })).toBeNull();
});
