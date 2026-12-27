import AsyncStorage from '@react-native-async-storage/async-storage';
import { idiomaDoDispositivo, traduzir, traduzirLivre } from '../src/i18n';
import {
  configurarMotorNarrador,
  definirNarradorAtivo,
  definirVelocidadeNarracao,
  definirVozSelecionada,
  listarVozesDisponiveis,
  narradorAtivo,
  narrarTexto,
  obterVelocidadeNarracao,
  obterVozSelecionada,
  testarVoz,
} from '../src/services/narrador';

beforeEach(async () => {
  await AsyncStorage.clear();
  configurarMotorNarrador(null);
});

test('idioma padrão segue o aparelho e traduções funcionam', () => {
  expect(idiomaDoDispositivo()).toBe('pt');
  expect(traduzir('pt', 'home.title')).toBe(
    'Qual universo você vai explorar?',
  );
  expect(traduzir('en', 'home.title')).toBe(
    'Which universe will you explore?',
  );
  expect(traduzir('es', 'ranking.turns')).toBe('TURNOS');
  expect(traduzir('en', 'ranking.level', { nivel: 4 })).toBe('Level 4');
});

test('frases das telas internas e regras dinâmicas traduzem', () => {
  expect(traduzirLivre('pt', 'TURNO 7')).toBe('TURNO 7');
  expect(traduzirLivre('en', 'TURNO 7')).toBe('TURN 7');
  expect(traduzirLivre('en', 'CAPÍTULO 2')).toBe('CHAPTER 2');
  expect(traduzirLivre('en', 'TURNOS 1–30')).toBe('TURNS 1–30');
  expect(
    traduzirLivre('en', 'Nível 3 · faltam 40 XP para o próximo nível'),
  ).toBe('Level 3 · 40 XP to next level');
  expect(traduzirLivre('en', 'Mostrando 30 de 62 turnos')).toBe(
    'Showing 30 of 62 turns',
  );
  expect(traduzirLivre('en', 'Você recuperou 4 de vida.')).toBe(
    'You recovered 4 health.',
  );
  expect(traduzirLivre('en', 'Exclusiva de Rina.')).toBe('Exclusive to Rina.');
  expect(
    traduzirLivre(
      'en',
      'Recompensa: 100 XP e 80 Belly. Você subiu de nível!',
    ),
  ).toBe('Reward: 100 XP and 80 Belly. You leveled up!');
  expect(traduzirLivre('es', 'Você recuperou 4 de vida.')).toBe(
    'Recuperaste 4 de vida.',
  );
  expect(traduzirLivre('en', 'Mochila vazia. Toda aventura começa assim.')).toBe(
    'Empty backpack. Every adventure starts like this.',
  );
  expect(
    traduzirLivre(
      'en',
      'Último turno há 2 dias. Toque para continuar de onde parou. Enquanto você esteve fora: Cena',
    ),
  ).toBe(
    'Last turn 2 days ago. Tap to continue where you left off. While you were away: Cena',
  );
  expect(
    traduzirLivre('en', 'Luffy bloqueia o caminho. O combate começou.'),
  ).toBe('Luffy blocks the way. The fight begins.');
  expect(
    traduzirLivre(
      'en',
      'Seu ataque acerta (15 contra 10) e causa 8 de dano.',
    ),
  ).toBe('Your attack hits (15 vs 10) and deals 8 damage.');
  expect(
    traduzirLivre('es', 'Luffy cai. A vitória é sua.'),
  ).toBe('Luffy cae. La victoria es tuya.');
  expect(traduzirLivre('en', 'Texto desconhecido')).toBe('Texto desconhecido');
});

test('velocidade do narrador persiste e é aplicada ao motor', async () => {
  const taxas = [];
  configurarMotorNarrador({
    setDefaultLanguage: async () => {},
    setDefaultRate: async taxa => taxas.push(taxa),
    stop: async () => {},
    speak: async () => {},
  });

  expect(await obterVelocidadeNarracao()).toBe(0.5);
  expect(await definirVelocidadeNarracao(0.8)).toBe(0.8);
  expect(await obterVelocidadeNarracao()).toBe(0.8);
  expect(await narrarTexto('Cena rápida', 'pt')).toBe(true);
  expect(taxas).toContain(0.8);

  expect(await definirVelocidadeNarracao(9)).toBe(0.5);
});

test('preferência do narrador persiste e só fala com motor', async () => {
  expect(await narradorAtivo()).toBe(true);
  expect(await narrarTexto('Olá')).toBe(false);

  const falas = [];
  configurarMotorNarrador({
    setDefaultLanguage: jest.fn(),
    stop: jest.fn(),
    speak: jest.fn(texto => falas.push(texto)),
  });

  await definirNarradorAtivo(true);
  expect(await narradorAtivo()).toBe(true);
  expect(await narrarTexto('O mar chama.', 'pt')).toBe(true);
  expect(falas).toEqual(['O mar chama.']);

  await definirNarradorAtivo(false);
  expect(await narrarTexto('Não deve falar', 'pt')).toBe(false);
});

test('vozes por idioma são filtradas, salvas e aplicadas', async () => {
  const chamadas = { voz: [], fala: [], lang: [] };
  const vozes = [
    {
      id: 'pt-local',
      name: 'Portuguesa',
      language: 'pt_BR',
      networkConnectionRequired: false,
      quality: 400,
    },
    {
      id: 'pt-net',
      name: 'Portuguesa Rede',
      language: 'pt_BR',
      networkConnectionRequired: true,
      quality: 500,
    },
    {
      id: 'en-us',
      name: 'English',
      language: 'en_US',
      networkConnectionRequired: false,
      quality: 400,
    },
    {
      id: 'pt-pendente',
      name: 'Pendente',
      language: 'pt_BR',
      notInstalled: true,
    },
  ];
  configurarMotorNarrador({
    voices: async () => vozes,
    setDefaultLanguage: async lang => chamadas.lang.push(lang),
    setDefaultVoice: async voz => chamadas.voz.push(voz),
    stop: async () => {},
    speak: async texto => chamadas.fala.push(texto),
  });

  const pt = await listarVozesDisponiveis('pt');
  expect(pt.map(voz => voz.id)).toEqual(['pt-local', 'pt-net']);
  expect((await listarVozesDisponiveis('en')).map(voz => voz.id)).toEqual([
    'en-us',
  ]);

  expect(await obterVozSelecionada('pt')).toBeNull();
  await definirVozSelecionada('pt', 'pt-net');
  expect(await obterVozSelecionada('pt')).toBe('pt-net');
  expect(await obterVozSelecionada('en')).toBeNull();

  await definirNarradorAtivo(true);
  expect(await narrarTexto('Cena nova', 'pt')).toBe(true);
  expect(chamadas.voz).toContain('pt-net');
  expect(chamadas.lang).toContain('pt-BR');
  expect(chamadas.fala).toContain('Cena nova');

  await testarVoz('en');
  expect(chamadas.lang[chamadas.lang.length - 1]).toBe('en-US');
  expect(chamadas.fala[chamadas.fala.length - 1]).not.toBe('Cena nova');
});
