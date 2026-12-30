import AsyncStorage from '@react-native-async-storage/async-storage';
import Sound from 'react-native-sound';
import {
  carregarPreferenciasAudio,
  definirTrilhaAtiva,
  iniciarTrilha,
  pararTrilha,
  tocarEfeito,
} from '../src/services/audio';

beforeEach(async () => {
  await AsyncStorage.clear();
  Sound.instancias.length = 0;
  await carregarPreferenciasAudio();
});

afterEach(() => {
  pararTrilha();
  Sound.instancias.length = 0;
});

test('trilha e efeitos usam o callback como onError e realmente tocam', async () => {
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

  tocarEfeito('sfx_click');
  await new Promise(resolve => setTimeout(resolve, 10));

  const efeito = Sound.instancias.find(item => item.nome === 'sfx_click');
  expect(efeito).toBeTruthy();
  expect(efeito.basePath).toBeNull();
  expect(efeito.volume).toBe(0.85);
  expect(efeito.played).toBe(true);
});

test('trilha desligada nas preferências não cria som', async () => {
  await definirTrilhaAtiva(false);
  iniciarTrilha();
  await new Promise(resolve => setTimeout(resolve, 10));
  expect(
    Sound.instancias.some(item => item.nome === 'trilha_ambiente'),
  ).toBe(false);
  await definirTrilhaAtiva(true);
});
