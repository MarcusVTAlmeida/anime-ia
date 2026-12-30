import AsyncStorage from '@react-native-async-storage/async-storage';
import Sound from 'react-native-sound';
import {
  carregarPreferenciasAudio,
  definirDuckingTrilha,
  definirTrilhaAtiva,
  iniciarTrilha,
  pararTrilha,
} from '../src/services/audio';

beforeEach(async () => {
  await AsyncStorage.clear();
  Sound.instancias.length = 0;
  await carregarPreferenciasAudio();
});

afterEach(() => {
  definirDuckingTrilha(false);
  pararTrilha();
  Sound.instancias.length = 0;
});

test('a trilha usa o callback como onError e realmente toca', async () => {
  iniciarTrilha();
  await new Promise(resolve => setTimeout(resolve, 10));

  const trilha = Sound.instancias.find(
    item => item.nome === 'trilha_ambiente',
  );
  expect(trilha).toBeTruthy();
  expect(trilha.basePath).toBeNull();
  expect(trilha.loops).toBe(-1);
  expect(trilha.volume).toBe(0.2);
  expect(trilha.played).toBe(true);
});

test('trilha desligada nas preferências não cria som', async () => {
  await definirTrilhaAtiva(false);
  iniciarTrilha();
  await new Promise(resolve => setTimeout(resolve, 10));
  expect(
    Sound.instancias.some(item => item.nome === 'trilha_ambiente'),
  ).toBe(false);
});

test('a trilha abaixa quando o narrador fala e volta ao volume normal depois', async () => {
  iniciarTrilha();
  await new Promise(resolve => setTimeout(resolve, 10));
  const trilha = Sound.instancias.find(
    item => item.nome === 'trilha_ambiente',
  );
  expect(trilha.volume).toBe(0.2);

  definirDuckingTrilha(true);
  expect(trilha.volume).toBe(0.08);
  definirDuckingTrilha(false);
  expect(trilha.volume).toBe(0.2);
});
