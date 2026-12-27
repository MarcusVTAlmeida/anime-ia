import AsyncStorage from '@react-native-async-storage/async-storage';
import { carregarAparencia, salvarAparencia } from '../src/services/aparencia';
import { classificarArma } from '../src/ui/poderes';
import { TEMA_BASE, obterTema, escalaFonteAtual } from '../src/ui/tema';

beforeEach(async () => {
  await AsyncStorage.clear();
  await salvarAparencia({ modo: 'claro', escalaFonte: 1 });
});

test('modo noturno e leitura mudam o tema e a escala de fonte persiste', async () => {
  expect(obterTema(null).fundo).toBe(TEMA_BASE.fundo);
  expect(escalaFonteAtual()).toBe(1);

  await salvarAparencia({ modo: 'escuro', escalaFonte: 1.3 });
  expect(obterTema(null).fundo).not.toBe(TEMA_BASE.fundo);
  expect(escalaFonteAtual()).toBe(1.3);

  const salvo = await carregarAparencia();
  expect(salvo).toEqual({ modo: 'escuro', escalaFonte: 1.3 });

  await salvarAparencia({ modo: 'leitura', escalaFonte: 1.15 });
  expect(obterTema(null).fundo).not.toBe(obterTema(null).superficie);
  expect(escalaFonteAtual()).toBe(1.15);
});

test('aparencia invalida cai no padrao claro', async () => {
  const salvo = await salvarAparencia({ modo: 'inexistente', escalaFonte: 7 });
  expect(salvo).toEqual({ modo: 'claro', escalaFonte: 1 });
  expect(obterTema(null).fundo).toBe(TEMA_BASE.fundo);
});

test('armas recebem classificacao estruturada', () => {
  expect(classificarArma('Sabre de treino')).toEqual({
    rotulo: 'Simples',
    nivel: 1,
  });
  expect(classificarArma('Sabre de aço do convés')).toEqual({
    rotulo: 'Reforçada',
    nivel: 2,
  });
  expect(classificarArma('Espada de nome')).toEqual({
    rotulo: 'Lendária',
    nivel: 3,
  });
});
