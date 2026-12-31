import {
  humorDaCena,
  normalizarHumorTrilha,
} from '../src/services/trilhaAdaptativa';

test('normaliza climas desconhecidos para leitura', () => {
  expect(normalizarHumorTrilha('terror')).toBe('terror');
  expect(normalizarHumorTrilha('qualquer')).toBe('leitura');
  expect(normalizarHumorTrilha(null)).toBe('leitura');
});

test('combate ativo e epílogo têm prioridade', () => {
  expect(
    humorDaCena({ mundo: { combate: { ativo: true } } }),
  ).toBe('combate');
  expect(
    humorDaCena({
      campanha: { epilogo: 'Fim.' },
      mundo: { combate: { ativo: true } },
    }),
  ).toBe('epilogo');
  expect(humorDaCena({ mortePendente: true })).toBe('epilogo');
});

test('terror, tensão e leitura seguem a narrativa e a vida', () => {
  expect(
    humorDaCena({
      campanha: { narrativaAtual: 'Uma maldição antiga desperta no corredor.' },
      mundo: {},
    }),
  ).toBe('terror');

  expect(
    humorDaCena({
      campanha: { narrativaAtual: 'O inimigo prepara uma emboscada.' },
      mundo: {},
    }),
  ).toBe('tensao');

  expect(
    humorDaCena({
      campanha: { narrativaAtual: 'O porto amanhece calmo.' },
      mundo: {},
      personagem: { vida: 2, vidaMaxima: 10 },
    }),
  ).toBe('tensao');

  expect(
    humorDaCena({
      campanha: { narrativaAtual: 'O porto amanhece calmo.' },
      mundo: {},
      personagem: { vida: 10, vidaMaxima: 10 },
    }),
  ).toBe('leitura');
});
