import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  LIMITE_DENUNCIAS_EXCLUSAO,
  listarIniciosCompartilhados,
} from '../src/services/sharedStarts';
import { pontuacaoDoJogador } from '../src/services/rankingDesafio';
import {
  adicionarNotificacao,
  listarNotificacoes,
  marcarNotificacoesLidas,
  verificarNovoDesafio,
} from '../src/services/notificacoes';

beforeEach(async () => {
  await AsyncStorage.clear();
});

test('inícios com 5 denúncias somem da lista pública', async () => {
  expect(LIMITE_DENUNCIAS_EXCLUSAO).toBe(5);

  await AsyncStorage.setItem(
    '@anime-ia/inicios-compartilhados',
    JSON.stringify([
      { id: 'a', universoId: 'onepiece', denuncias: 4, inicio: { seed: 'a' } },
      { id: 'b', universoId: 'onepiece', denuncias: 5, inicio: { seed: 'b' } },
      { id: 'c', universoId: 'onepiece', denuncias: 0, inicio: { seed: 'c' } },
    ]),
  );

  const lista = await listarIniciosCompartilhados('onepiece');
  expect(lista.map(item => item.id)).toEqual(['a', 'c']);
});

test('pontuação do desafio usa turnos, recompensa e nível', () => {
  const pontos = pontuacaoDoJogador({
    personagem: { nome: 'Rina', nivel: 3, vida: 7 },
    campanha: { memoria: { totalTurnos: 12 } },
    mundo: { jogador: { recompensa: 250000 } },
    diasAtivos: 2,
  });

  expect(pontos).toEqual({
    nome: 'Rina',
    turnos: 12,
    recompensa: 250000,
    nivel: 3,
    vida: 7,
    diasAtivos: 2,
    pontos: 14,
  });
});

test('notificações guardam, deduplicam e marcam como lidas', async () => {
  await adicionarNotificacao({
    id: 'desafio-2026-W51',
    titulo: 'Novo desafio',
    texto: 'Semana nova',
    tipo: 'desafio',
  });
  await adicionarNotificacao({
    id: 'desafio-2026-W51',
    titulo: 'Novo desafio',
    texto: 'Semana nova',
    tipo: 'desafio',
  });

  const lista = await listarNotificacoes();
  expect(lista).toHaveLength(1);
  expect(lista[0].lida).toBe(false);

  await marcarNotificacoesLidas();
  expect((await listarNotificacoes())[0].lida).toBe(true);
});

test('novo desafio notifica uma vez por semana', async () => {
  expect(await verificarNovoDesafio('2026-W51')).toBe(true);
  expect(await verificarNovoDesafio('2026-W51')).toBe(false);
  expect(await verificarNovoDesafio('2026-W52')).toBe(true);

  const lista = await listarNotificacoes();
  expect(lista.map(item => item.id)).toEqual(
    expect.arrayContaining(['desafio-2026-W51', 'desafio-2026-W52']),
  );
});
