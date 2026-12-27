import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  MODO_RPG,
  MODO_SIMPLES,
  atributosEquilibrados,
  carregarModoJogo,
  criarAventuraSimples,
  definirModoJogo,
  obterModoJogoLocal,
} from '../src/services/modoJogo';
import { carregarCampanha, carregarPersonagem } from '../src/services/gameStorage';
import { criarDesafioSemanal } from '../src/services/desafioSemanal';
import { getUniverso } from '../src/universes';

const universo = getUniverso('onepiece');

beforeEach(async () => {
  await AsyncStorage.clear();
  await carregarModoJogo();
});

test('modo Simples é o padrão e a escolha persiste', async () => {
  expect(obterModoJogoLocal()).toBe(MODO_SIMPLES);
  expect(await carregarModoJogo()).toBe(MODO_SIMPLES);

  expect(await definirModoJogo(MODO_RPG)).toBe(MODO_RPG);
  expect(obterModoJogoLocal()).toBe(MODO_RPG);
  expect(await carregarModoJogo()).toBe(MODO_RPG);

  await definirModoJogo(MODO_SIMPLES);
  expect(await carregarModoJogo()).toBe(MODO_SIMPLES);
});

test('atributosEquilibrados distribui os pontos respeitando os limites', () => {
  expect(atributosEquilibrados(universo.config)).toEqual({
    forca: 5,
    agilidade: 5,
    resistencia: 5,
    percepcao: 5,
    carisma: 5,
  });

  expect(
    atributosEquilibrados({
      atributos: [{ chave: 'a' }, { chave: 'b' }],
      criacao: { atributoMin: 2, atributoMax: 3, pontosAtributos: 5 },
    }),
  ).toEqual({ a: 3, b: 3 });
});

test('Modo Simples cria personagem padrão, campanha e salva tudo', async () => {
  const resultado = await criarAventuraSimples({
    universo,
    universoId: 'onepiece',
    agora: new Date('2026-12-18T12:00:00Z').getTime(),
  });

  expect(resultado.personagem).toMatchObject({
    nome: 'Protagonista',
    estiloLutaId: 'lamina-de-mare',
    universoId: 'onepiece',
    nivel: 1,
    xp: 0,
  });
  expect(resultado.personagem.atributos).toEqual({
    forca: 5,
    agilidade: 5,
    resistencia: 5,
    percepcao: 5,
    carisma: 5,
  });
  expect(resultado.campanha.inicio.situacao).toBeTruthy();

  expect(await carregarPersonagem(resultado.personagem.id)).toMatchObject({
    nome: 'Protagonista',
    estiloLutaId: 'lamina-de-mare',
  });
  const campanhaSalva = await carregarCampanha(resultado.personagem.id);
  expect(campanhaSalva.id).toBe(resultado.campanha.id);
});

test('Modo Simples respeita início compartilhado do desafio semanal', async () => {
  const desafio = criarDesafioSemanal(universo, '2026-W51');
  expect(desafio).toBeTruthy();

  const resultado = await criarAventuraSimples({
    universo,
    universoId: 'onepiece',
    inicioCompartilhado: desafio,
  });

  expect(resultado.campanha.inicio.desafio).toBe(true);
  expect(resultado.campanha.inicio.semana).toBe('2026-W51');
  expect(resultado.campanha.inicio.seed).toBe(desafio.inicio.seed);
  expect(resultado.campanha.inicio.localId).toBe(desafio.inicio.localId);
});
