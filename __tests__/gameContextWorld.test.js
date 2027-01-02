import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { AppState } from 'react-native';
import notifee from '@notifee/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GameProvider, useGame } from '../src/navigation/GameContext';
import { criarCampanha, criarPersonagem } from '../src/engine/estado';
import { criarEstadoInicial } from '../src/universes/onepiece/knowledge';
import {
  carregarCampanha,
  carregarPersonagem,
  removerPersonagem,
  salvarCampanha,
  salvarPersonagem,
} from '../src/services/gameStorage';
import {
  carregarMundo,
  removerMundo,
  salvarMundo,
} from '../src/services/worldStorage';
import { sugerirEventoProcedural } from '../src/engine/procedural';
import { configurarIA } from '../src/ai/aiClient';
import {
  configurarFirebase,
  redefinirFirebase,
} from '../src/services/firebase';
import {
  carregarEpilogoPendente,
  removerEpilogoPendente,
  salvarEpilogoPendente,
} from '../src/services/firebaseSync';
import { getUniverso } from '../src/universes';

const universo = getUniverso('onepiece');
const AGORA = new Date(Date.UTC(2026, 10, 24, 12, 0, 0));
const fetchOriginal = global.fetch;

let ultimoContexto = null;

function Sonda() {
  ultimoContexto = useGame();
  return null;
}

async function renderizarSessao(personagemId) {
  await ReactTestRenderer.act(async () => {
    ReactTestRenderer.create(
      <GameProvider universoId="onepiece" personagemId={personagemId}>
        <Sonda />
      </GameProvider>,
    );
  });

  await ReactTestRenderer.act(async () => {
    await new Promise(resolve => setTimeout(resolve, 50));
  });
}

function criarSessaoBase() {
  const personagem = criarPersonagem(
    {
      nome: 'Rina Maré-Baixa',
      estiloLutaId: 'passo-da-nevoa',
      atributos: {
        forca: 4,
        agilidade: 6,
        resistencia: 4,
        percepcao: 6,
        carisma: 5,
      },
    },
    universo,
  );
  const campanha = criarCampanha({ universo, personagem });
  return { personagem, campanha };
}

beforeEach(async () => {
  ultimoContexto = null;
  await AsyncStorage.clear();
});

afterEach(() => {
  configurarIA({
    modo: 'mock',
    proxyUrl: '',
    timeoutMs: 30000,
  });
  redefinirFirebase();
  if (fetchOriginal) {
    global.fetch = fetchOriginal;
  } else {
    delete global.fetch;
  }
  jest.restoreAllMocks();
});

describe('GameContext — seed e compatibilidade do mundo', () => {
  test('campanha sem mundo ganha seed nova e a persiste', async () => {
    const { personagem, campanha } = criarSessaoBase();
    await salvarPersonagem(personagem);
    await salvarCampanha(campanha);

    await renderizarSessao(personagem.id);

    expect(ultimoContexto).toBeTruthy();
    expect(ultimoContexto.mundo.procedural.seed).toBeTruthy();
    expect(ultimoContexto.mundo.procedural.nivelDivergencia).toBe('medio');

    const salvo = await carregarMundo('onepiece', personagem.id);
    expect(salvo.procedural.seed).toBe(
      ultimoContexto.mundo.procedural.seed,
    );
  });

  test('campanha carregada mantém a seed já salva', async () => {
    const { personagem, campanha } = criarSessaoBase();
    const mundo = criarEstadoInicial('romance-dawn', AGORA, {
      seed: 'seed-persistida',
      nivelDivergencia: 'alto',
    });

    await salvarPersonagem(personagem);
    await salvarCampanha(campanha);
    await salvarMundo('onepiece', personagem.id, mundo);

    await renderizarSessao(personagem.id);

    expect(ultimoContexto.mundo.procedural.seed).toBe('seed-persistida');
    expect(ultimoContexto.mundo.procedural.nivelDivergencia).toBe('alto');
  });

  test('save antigo sem procedural é migrado sem perder dados', async () => {    const { personagem, campanha } = criarSessaoBase();
    campanha.narrativaAtual = 'Cena antiga que deve ser preservada.';

    const mundoAntigo = criarEstadoInicial('romance-dawn', AGORA);
    delete mundoAntigo.procedural;
    mundoAntigo.jogador.localAtual = campanha.localAtual;
    mundoAntigo.jogador.recompensa = 12345;
    mundoAntigo.eventos = ['O jogador ajudou no cais antigo.'];
    mundoAntigo.personagens['capita-mara'] = {
      vivo: true,
      local: campanha.localAtual,
      hostil: false,
      hostilMotivo: null,
      aliado: true,
      memorias: ['O jogador ajudou no cais antigo.'],
    };

    await salvarPersonagem(personagem);
    await salvarCampanha(campanha);
    await salvarMundo('onepiece', personagem.id, mundoAntigo);

    await renderizarSessao(personagem.id);

    expect(ultimoContexto.campanha.narrativaAtual).toBe(
      'Cena antiga que deve ser preservada.',
    );
    expect(ultimoContexto.mundo.jogador.recompensa).toBe(12345);
    expect(ultimoContexto.mundo.eventos[0]).toMatchObject({
      resumo: 'O jogador ajudou no cais antigo.',
      tipo: 'legado',
    });
    expect(
      ultimoContexto.mundo.personagens['capita-mara'].memorias,
    ).toContain('O jogador ajudou no cais antigo.');
    expect(ultimoContexto.mundo.procedural.seed).toMatch(/^compat-/);

    const salvo = await carregarMundo('onepiece', personagem.id);
    expect(salvo.procedural.seed).toBe(
      ultimoContexto.mundo.procedural.seed,
    );
    expect(salvo.jogador.recompensa).toBe(12345);
  });

  test('executa turno simulado e persiste evento procedural', async () => {
    const { personagem, campanha } = criarSessaoBase();
    const mundo = criarEstadoInicial('romance-dawn', AGORA);

    let sugestao = null;
    for (let indice = 0; indice < 50 && !sugestao; indice += 1) {
      mundo.procedural.seed = `seed-fluxo-${indice}`;
      sugestao = sugerirEventoProcedural({
        universo,
        mundo,
        acao: 'Observar o porto.',
        turno: 1,
      });
    }

    expect(sugestao).not.toBeNull();

    await salvarPersonagem(personagem);
    await salvarCampanha(campanha);
    await salvarMundo('onepiece', personagem.id, mundo);

    await renderizarSessao(personagem.id);

    let resultado;
    await ReactTestRenderer.act(async () => {
      resultado = await ultimoContexto.executarTurno('Observar o porto.');
    });

    expect(resultado.ok).toBe(true);
    expect(ultimoContexto.mundo.procedural.contadorEventos).toBeGreaterThan(0);

    const eventos = ultimoContexto.mundo.eventos;
    const evento = eventos[eventos.length - 1];
    expect(evento.origem).toBe('procedural');
    expect(evento.causaId).toBe(sugestao.id);

    const salvo = await carregarMundo('onepiece', personagem.id);
    expect(salvo.procedural.contadorEventos).toBe(
      ultimoContexto.mundo.procedural.contadorEventos,
    );
    expect(salvo.eventos[salvo.eventos.length - 1].causaId).toBe(
      sugestao.id,
    );

    const campanhaSalva = await carregarCampanha(personagem.id);
    expect(campanhaSalva.historicoAcoes).toContain('Observar o porto.');
    expect(campanhaSalva.diario.length).toBeGreaterThan(0);
    expect(campanhaSalva.resumoDaHistoria.length).toBeGreaterThan(0);
    expect(campanhaSalva.resumoDaHistoria.length).toBeLessThanOrEqual(800);
    expect(campanhaSalva.objetivoAtual).toBeTruthy();
    expect(campanhaSalva.objetivoCentral).toBeTruthy();
    expect(campanhaSalva.segredos).toHaveLength(1);
    expect(campanhaSalva.segredos[0]).toMatchObject({
      id: 'one-piece-campanha',
      revelado: false,
    });
    expect(Array.isArray(campanhaSalva.pistas)).toBe(true);
  });

  test('avisa no sistema quando um turno termina com o app minimizado', async () => {
    const { personagem, campanha } = criarSessaoBase();
    await salvarPersonagem(personagem);
    await salvarCampanha(campanha);
    await renderizarSessao(personagem.id);

    const estadoOriginal = AppState.currentState;
    notifee.displayNotification.mockClear();
    try {
      AppState.currentState = 'background';
      let resultado;
      await ReactTestRenderer.act(async () => {
        resultado = await ultimoContexto.executarTurno('Observar o porto.');
        await new Promise(resolve => setTimeout(resolve, 30));
      });
      expect(resultado.ok).toBe(true);
      expect(notifee.displayNotification).toHaveBeenCalled();
      const aviso =
        notifee.displayNotification.mock.calls[
          notifee.displayNotification.mock.calls.length - 1
        ][0];
      expect(aviso.id).toBe('historia-pronta');
      expect(aviso.body).toContain(personagem.nome);

      notifee.displayNotification.mockClear();
      AppState.currentState = 'active';
      await ReactTestRenderer.act(async () => {
        await ultimoContexto.executarTurno('Observar o porto de novo.');
        await new Promise(resolve => setTimeout(resolve, 30));
      });
      expect(notifee.displayNotification).not.toHaveBeenCalled();
    } finally {
      AppState.currentState = estadoOriginal;
    }
  });

  test('reabrir a campanha mantém o início salvo sem resortear', async () => {
    const { personagem, campanha } = criarSessaoBase();

    await salvarPersonagem(personagem);
    await salvarCampanha(campanha);

    await renderizarSessao(personagem.id);

    expect(ultimoContexto.campanha.inicio).toEqual(campanha.inicio);
    expect(ultimoContexto.campanha.seed).toBe(campanha.seed);
    expect(ultimoContexto.campanha.narrativaAtual).toBe(
      campanha.narrativaAtual,
    );
  });

  test('save antigo recebe objetivo central e segredo persistente ao reabrir', async () => {
    const { personagem, campanha } = criarSessaoBase();
    delete campanha.objetivoCentral;
    delete campanha.segredos;
    delete campanha.pistas;

    await salvarPersonagem(personagem);
    await salvarCampanha(campanha);

    await renderizarSessao(personagem.id);

    expect(ultimoContexto.campanha.objetivoCentral).toBeTruthy();
    expect(ultimoContexto.campanha.segredos[0]).toMatchObject({
      id: 'one-piece-campanha',
      revelado: false,
    });
    expect(ultimoContexto.campanha.pistas).toEqual([]);

    const salva = await carregarCampanha(personagem.id);
    expect(salva.segredos[0].id).toBe('one-piece-campanha');
    expect(salva.objetivoCentral).toBeTruthy();
  });

  test('falha remota após retry não avança a história e preserva o mundo', async () => {
    const { personagem, campanha } = criarSessaoBase();
    const mundo = criarEstadoInicial('romance-dawn', AGORA, {
      seed: 'seed-falha-remota',
    });

    await salvarPersonagem(personagem);
    await salvarCampanha(campanha);
    await salvarMundo('onepiece', personagem.id, mundo);

    await renderizarSessao(personagem.id);

    const mundoAntes = JSON.parse(JSON.stringify(ultimoContexto.mundo));
    const fetchMock = jest.fn().mockImplementation((url, opcoes = {}) => {
      if (opcoes.method !== 'POST') {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            principal: 'modelo-status',
            ordem: ['modelo-status'],
          }),
        });
      }

      return Promise.resolve({
        ok: false,
        status: 503,
      });
    });
    global.fetch = fetchMock;
    configurarFirebase({
      auth: () => ({
        currentUser: {
          getIdToken: jest.fn(async () => 'token-expirado'),
        },
      }),
    });
    configurarIA({
      modo: 'remoto',
      proxyUrl: 'https://proxy.exemplo/v1',
      timeoutMs: 30000,
    });

    let resultado;
    await ReactTestRenderer.act(async () => {
      resultado = await ultimoContexto.executarTurno('Observar o mar.');
    });

    const chamadasIA = fetchMock.mock.calls.filter(
      ([, opcoes]) => opcoes?.method === 'POST',
    );
    expect(chamadasIA).toHaveLength(2);
    expect(resultado.ok).toBe(false);
    expect(resultado.aviso).toMatch(/indisponível/i);
    expect(ultimoContexto.erroTurno).toMatch(/indisponível/i);
    expect(ultimoContexto.mundo.jogador.localAtual).toBe(
      mundoAntes.jogador.localAtual,
    );
    expect(ultimoContexto.mundo.eventos).toEqual(mundoAntes.eventos);
    expect(ultimoContexto.campanha.memoria.totalTurnos).toBe(0);
    expect(ultimoContexto.campanha.narrativaAtual).toBe(
      campanha.narrativaAtual,
    );
    expect(ultimoContexto.campanha.historicoAcoes).toEqual(
      campanha.historicoAcoes,
    );

    const salvo = await carregarMundo('onepiece', personagem.id);
    expect(salvo.jogador.localAtual).toBe(mundoAntes.jogador.localAtual);
    expect(salvo.eventos).toEqual(mundoAntes.eventos);

    const campanhaSalva = await carregarCampanha(personagem.id);
    expect(campanhaSalva.memoria.totalTurnos).toBe(0);
    expect(campanhaSalva.narrativaAtual).toBe(campanha.narrativaAtual);
  });

  test('objetivo criativo concluído encerra a história sem apagar o save', async () => {
    const { personagem, campanha } = criarSessaoBase();
    campanha.modoCriativo = true;
    campanha.objetivoCriativo = 'Conhecer Monkey D. Luffy';
    campanha.objetivoCentral = 'Conhecer Monkey D. Luffy';
    campanha.aberturaIA = {
      status: 'local',
      origem: 'local',
      geradaEm: null,
      narrativa: campanha.inicio.abertura,
      escolhas: campanha.inicio.escolhas,
      aviso: null,
    };
    const mundo = criarEstadoInicial('romance-dawn', AGORA, {
      seed: 'seed-objetivo-criativo',
    });
    mundo.jogador.localAtual = campanha.localAtual;

    await salvarPersonagem(personagem);
    await salvarCampanha(campanha);
    await salvarMundo('onepiece', personagem.id, mundo);
    await renderizarSessao(personagem.id);

    const respostaObjetivo = {
      narrativa:
        'Luffy estende a mão e sorri. O objetivo que você tinha para esta história finalmente se cumpre.',
      escolhas: ['Seguir com ele.'],
      mudancas: { vida: 0, itens: [] },
      mundo: {
        localAtual: null,
        npcs: [],
        frutaComida: null,
        haki: {},
        recompensa: null,
        objetivoAtual: null,
        proximoPasso: null,
        pistas: [],
        segredoRevelado: null,
        objetivoConcluido: true,
        evento: 'O jogador conheceu Monkey D. Luffy no cais.',
        eventoTipo: 'encontro',
        eventoCausaId: null,
        eventoOrigem: 'jogador',
        eventoPersonagens: [],
        eventoId: null,
      },
    };

    global.fetch = jest.fn().mockImplementation((url, opcoes = {}) => {
      if (opcoes.method !== 'POST') {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            principal: 'modelo-status',
            ordem: ['modelo-status'],
          }),
        });
      }

      return Promise.resolve({
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: async () => ({
          choices: [
            { message: { content: JSON.stringify(respostaObjetivo) } },
          ],
        }),
      });
    });
    configurarFirebase({
      auth: () => ({
        currentUser: {
          getIdToken: jest.fn(async () => 'token-objetivo'),
        },
      }),
    });
    configurarIA({
      modo: 'remoto',
      proxyUrl: 'https://proxy.exemplo/v1',
      timeoutMs: 30000,
    });

    let resultado;
    await ReactTestRenderer.act(async () => {
      resultado = await ultimoContexto.executarTurno('Conversar com Luffy.');
    });

    expect(resultado.ok).toBe(true);
    expect(ultimoContexto.campanha.epilogo).toBeTruthy();
    expect(ultimoContexto.campanha.objetivoConcluido).toBe(true);
    expect(ultimoContexto.campanha.escolhasAtuais).toEqual([]);
    expect(ultimoContexto.campanha.historicoNarrativo).toHaveLength(1);
    expect(ultimoContexto.personagem).toBeTruthy();

    expect(await carregarPersonagem(personagem.id)).toBeTruthy();
    const campanhaSalva = await carregarCampanha(personagem.id);
    expect(campanhaSalva.epilogo).toBeTruthy();
    expect(campanhaSalva.objetivoConcluido).toBe(true);
  });

  test('objetivo central concluído no modo normal encerra a história com vitória', async () => {
    const { personagem, campanha } = criarSessaoBase();
    campanha.objetivoEtapa = 3;
    campanha.objetivoTurnosSemAvanco = 11;
    campanha.objetivoUltimoMarco = 'Coordenadas de Laugh Tale decifradas.';
    campanha.aberturaIA = {
      status: 'local',
      origem: 'local',
      geradaEm: null,
      narrativa: campanha.inicio.abertura,
      escolhas: campanha.inicio.escolhas,
      aviso: null,
    };
    const mundo = criarEstadoInicial('romance-dawn', AGORA, {
      seed: 'seed-objetivo-normal',
    });
    mundo.jogador.localAtual = 'laugh-tale';

    await salvarPersonagem(personagem);
    await salvarCampanha(campanha);
    await salvarMundo('onepiece', personagem.id, mundo);
    await renderizarSessao(personagem.id);

    const respostaObjetivo = {
      narrativa:
        'A névoa se abre e Laugh Tale surge diante do seu navio. Você encontrou o One Piece.',
      escolhas: ['Olhar o horizonte.'],
      mudancas: { vida: 0, itens: [] },
      mundo: {
        localAtual: null,
        npcs: [],
        frutaComida: null,
        haki: {},
        recompensa: null,
        objetivoAtual: null,
        proximoPasso: null,
        pistas: [],
        segredoRevelado: null,
        objetivoMarco: 'Chegou a Laugh Tale e encontrou o One Piece.',
        objetivoRetrocesso: false,
        objetivoConcluido: true,
        evento: 'O jogador chegou a Laugh Tale e encontrou o One Piece.',
        eventoTipo: 'encontro',
        eventoCausaId: null,
        eventoOrigem: 'jogador',
        eventoPersonagens: [],
        eventoId: null,
      },
    };
    const respostaSemAvanco = {
      narrativa:
        'Você continua investigando o cais e reunindo pistas sobre o One Piece, sem chegar a Laugh Tale ainda.',
      escolhas: ['Seguir investigando.', 'Voltar ao navio.'],
      mudancas: { vida: 0, itens: [] },
      mundo: {
        localAtual: null,
        npcs: [],
        frutaComida: null,
        haki: {},
        recompensa: null,
        objetivoAtual: 'Continuar investigando.',
        proximoPasso: 'Seguir uma pista.',
        pistas: ['Uma pista comum.'],
        segredoRevelado: null,
        objetivoMarco: null,
        objetivoRetrocesso: false,
        objetivoConcluido: false,
        evento: 'O jogador continuou investigando o cais.',
        eventoTipo: 'investigacao',
        eventoCausaId: null,
        eventoOrigem: 'jogador',
        eventoPersonagens: [],
        eventoId: null,
      },
    };

    let postClimax = 0;
    global.fetch = jest.fn().mockImplementation((url, opcoes = {}) => {
      if (opcoes.method !== 'POST') {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            principal: 'modelo-status',
            ordem: ['modelo-status'],
          }),
        });
      }
      postClimax += 1;
      const corpoResposta =
        postClimax === 1 ? respostaSemAvanco : respostaObjetivo;
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: async () => ({
          choices: [
            { message: { content: JSON.stringify(corpoResposta) } },
          ],
        }),
      });
    });
    configurarFirebase({
      auth: () => ({
        currentUser: {
          getIdToken: jest.fn(async () => 'token-objetivo-normal'),
        },
      }),
    });
    configurarIA({
      modo: 'remoto',
      proxyUrl: 'https://proxy.exemplo/v1',
      timeoutMs: 30000,
    });

    let resultado;
    await ReactTestRenderer.act(async () => {
      resultado = await ultimoContexto.executarTurno('Entrar em Laugh Tale.');
    });

    expect(resultado.ok).toBe(true);
    expect(postClimax).toBeGreaterThanOrEqual(3);
    expect(ultimoContexto.campanha.epilogo).toBeTruthy();
    expect(ultimoContexto.campanha.objetivoConcluido).toBe(true);
    expect(ultimoContexto.campanha.causaMorte).toMatch(
      /^Objetivo concluído:/,
    );
    expect(ultimoContexto.campanha.objetivoEtapa).toBe(4);
    expect(ultimoContexto.campanha.objetivoUltimoMarco).toContain(
      'Laugh Tale',
    );
    expect(ultimoContexto.campanha.escolhasAtuais).toEqual([]);
    expect(ultimoContexto.personagem).toBeTruthy();

    expect(await carregarPersonagem(personagem.id)).toBeTruthy();
    const campanhaSalva = await carregarCampanha(personagem.id);
    expect(campanhaSalva.epilogo).toBeTruthy();
    expect(campanhaSalva.objetivoConcluido).toBe(true);
    expect(campanhaSalva.objetivoEtapa).toBe(4);
  });

  test('objetivo bloqueado por local e reescrito uma vez e avanca ao viajar', async () => {
    const { personagem, campanha } = criarSessaoBase();
    campanha.inicio.localId = 'foosha-village';
    campanha.localAtual = 'foosha-village';
    campanha.objetivoEtapa = 1;
    campanha.objetivoTurnosSemAvanco = 2;
    campanha.objetivoUltimoMarco = 'Preparo concluido.';
    campanha.aberturaIA = {
      status: 'local',
      origem: 'local',
      geradaEm: null,
      narrativa: campanha.inicio.abertura,
      escolhas: campanha.inicio.escolhas,
      aviso: null,
    };
    const mundo = criarEstadoInicial('romance-dawn', AGORA, {
      seed: 'seed-objetivo-local',
    });
    mundo.jogador.localAtual = 'foosha-village';

    await salvarPersonagem(personagem);
    await salvarCampanha(campanha);
    await salvarMundo('onepiece', personagem.id, mundo);
    await renderizarSessao(personagem.id);

    const respostaBase = {
      narrativa: 'A aventura continua.',
      escolhas: ['Seguir.'],
      mudancas: { vida: 0, itens: [] },
      mundo: {
        localAtual: null,
        npcs: [],
        frutaComida: null,
        haki: {},
        recompensa: null,
        objetivoAtual: null,
        proximoPasso: null,
        pistas: [],
        segredoRevelado: null,
        objetivoMarco: 'Encontrou o primeiro Poneglyph.',
        objetivoRetrocesso: false,
        objetivoConcluido: false,
        evento: 'O jogador encontrou o primeiro Poneglyph.',
        eventoTipo: 'investigacao',
        eventoCausaId: null,
        eventoOrigem: 'jogador',
        eventoPersonagens: [],
        eventoId: null,
      },
    };
    const respostaNoLugarErrado = {
      ...respostaBase,
      narrativa: 'No porto de Foosha, voce encontra um Poneglyph escondido.',
    };
    const respostaViajando = {
      ...respostaBase,
      narrativa:
        'Voce atravessa o mar ate Arabasta e encontra o primeiro Poneglyph.',
      mundo: { ...respostaBase.mundo, localAtual: 'arabasta' },
    };

    const promptsEnviados = [];
    let postCount = 0;
    global.fetch = jest.fn().mockImplementation((url, opcoes = {}) => {
      if (opcoes.method !== 'POST') {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            principal: 'modelo-status',
            ordem: ['modelo-status'],
          }),
        });
      }
      postCount += 1;
      promptsEnviados.push(String(opcoes.body || ''));
      const corpoResposta =
        postCount === 1 ? respostaNoLugarErrado : respostaViajando;
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: async () => ({
          choices: [{ message: { content: JSON.stringify(corpoResposta) } }],
        }),
      });
    });
    configurarFirebase({
      auth: () => ({
        currentUser: { getIdToken: jest.fn(async () => 'token-local') },
      }),
    });
    configurarIA({
      modo: 'remoto',
      proxyUrl: 'https://proxy.exemplo/v1',
      timeoutMs: 30000,
    });

    let resultado;
    await ReactTestRenderer.act(async () => {
      resultado = await ultimoContexto.executarTurno('Seguir uma pista.');
    });

    expect(resultado.ok).toBe(true);
    expect(postCount).toBe(2);
    expect(promptsEnviados[1]).toContain(
      'CORREÇÃO OBRIGATÓRIA DO OBJETIVO (local)',
    );
    expect(ultimoContexto.campanha.objetivoEtapa).toBe(2);
    expect(ultimoContexto.mundo.jogador.localAtual).toBe('arabasta');
    expect(await carregarMundo('onepiece', personagem.id)).toBeTruthy();
  });

  test('campanha nova recebe a abertura da IA com a base completa e mantém o turno zero', async () => {
    const { personagem, campanha } = criarSessaoBase();
    const mundo = criarEstadoInicial('romance-dawn', AGORA, {
      seed: 'seed-abertura-ia',
    });
    mundo.jogador.localAtual = campanha.localAtual;

    await salvarPersonagem(personagem);
    await salvarCampanha(campanha);
    await salvarMundo('onepiece', personagem.id, mundo);

    const respostaAbertura = {
      narrativa:
        'O cais range sob seus pés. Uma figura conhecida observa de longe, e o problema da ilha já começa a se mexer.',
      escolhas: ['Ir até o cais.', 'Observar antes de agir.'],
      mudancas: { vida: 0, itens: [] },
      mundo: {
        localAtual: null,
        npcs: [],
        frutaComida: null,
        haki: {},
        recompensa: null,
        objetivoAtual: 'Descobrir o que está acontecendo no cais.',
        proximoPasso: 'Falar com quem observa a cena.',
        pistas: ['Uma marca recente no cais.'],
        segredoRevelado: null,
        evento: 'O jogador chegou ao cais e percebeu que estava sendo observado.',
        eventoTipo: 'inicial',
        eventoCausaId: null,
        eventoOrigem: 'inicial',
        eventoPersonagens: [],
        eventoId: null,
      },
    };

    const fetchMock = jest.fn().mockImplementation((url, opcoes = {}) => {
      if (opcoes.method !== 'POST') {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            principal: 'modelo-status',
            ordem: ['modelo-status'],
          }),
        });
      }

      return Promise.resolve({
        ok: true,
        status: 200,
        headers: {
          get: chave =>
            chave === 'x-anime-ia-model'
              ? 'modelo-abertura'
              : chave === 'x-anime-ia-origem'
                ? 'principal'
                : null,
        },
        json: async () => ({
          choices: [
            { message: { content: JSON.stringify(respostaAbertura) } },
          ],
        }),
      });
    });
    global.fetch = fetchMock;
    configurarFirebase({
      auth: () => ({
        currentUser: {
          getIdToken: jest.fn(async () => 'token-abertura'),
        },
      }),
    });
    configurarIA({
      modo: 'remoto',
      proxyUrl: 'https://proxy.exemplo/v1',
      timeoutMs: 30000,
    });

    await renderizarSessao(personagem.id);

    const chamadaIA = fetchMock.mock.calls.find(
      ([, opcoes]) => opcoes?.method === 'POST',
    );
    expect(chamadaIA).toBeTruthy();
    const corpo = JSON.parse(chamadaIA[1].body);
    expect(corpo.tarefa).toBe('abertura');
    expect(corpo.messages[1].content).toContain(
      'BASE DE CONHECIMENTO COMPLETA',
    );

    expect(ultimoContexto.campanha.narrativaAtual).toBe(
      respostaAbertura.narrativa,
    );
    expect(ultimoContexto.campanha.aberturaIA).toMatchObject({
      status: 'gerada',
      origem: 'ia',
    });
    expect(ultimoContexto.campanha.memoria.totalTurnos).toBe(0);
    expect(ultimoContexto.modeloResposta).toBe('modelo-abertura');
    expect(ultimoContexto.campanha.proximoPasso).toBe(
      respostaAbertura.mundo.proximoPasso,
    );
    expect(ultimoContexto.campanha.diario[0].resumo).toBe(
      respostaAbertura.mundo.evento,
    );

    const salva = await carregarCampanha(personagem.id);
    expect(salva.narrativaAtual).toBe(respostaAbertura.narrativa);
    expect(salva.aberturaIA.status).toBe('gerada');
    expect(salva.memoria.totalTurnos).toBe(0);
  });

  test('falha na abertura da IA mantém a abertura local sem gastar turno', async () => {
    const { personagem, campanha } = criarSessaoBase();
    const mundo = criarEstadoInicial('romance-dawn', AGORA, {
      seed: 'seed-abertura-local',
    });
    mundo.jogador.localAtual = campanha.localAtual;

    await salvarPersonagem(personagem);
    await salvarCampanha(campanha);
    await salvarMundo('onepiece', personagem.id, mundo);

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
    });
    configurarFirebase({
      auth: () => ({
        currentUser: {
          getIdToken: jest.fn(async () => 'token-expirado'),
        },
      }),
    });
    configurarIA({
      modo: 'remoto',
      proxyUrl: 'https://proxy.exemplo/v1',
      timeoutMs: 30000,
    });

    await renderizarSessao(personagem.id);
    await ReactTestRenderer.act(async () => {
      await new Promise(resolve => setTimeout(resolve, 500));
    });

    expect(ultimoContexto.campanha.aberturaIA).toMatchObject({
      status: 'local',
      origem: 'local',
    });
    expect(ultimoContexto.campanha.narrativaAtual).toBe(
      campanha.inicio.abertura,
    );
    expect(ultimoContexto.campanha.memoria.totalTurnos).toBe(0);

    const salva = await carregarCampanha(personagem.id);
    expect(salva.aberturaIA.status).toBe('local');
    expect(salva.memoria.totalTurnos).toBe(0);
  });

  test('vida zero encerra a aventura, salva epílogo pendente e apaga o save ativo', async () => {
    const { personagem, campanha } = criarSessaoBase();
    personagem.vida = 1;
    const mundo = criarEstadoInicial('romance-dawn', AGORA, {
      seed: 'seed-morte',
    });

    await salvarPersonagem(personagem);
    await salvarCampanha(campanha);
    await salvarMundo('onepiece', personagem.id, mundo);

    await renderizarSessao(personagem.id);

    let resultado;
    await ReactTestRenderer.act(async () => {
      resultado = await ultimoContexto.executarTurno('Atacar o cais.');
    });

    expect(resultado.ok).toBe(true);
    expect(ultimoContexto.personagem.vida).toBe(0);
    expect(ultimoContexto.mortePendente).toBe(true);
    expect(ultimoContexto.campanha.epilogo).toBeFalsy();
    expect(await carregarPersonagem(personagem.id)).not.toBeNull();

    await ReactTestRenderer.act(async () => {
      await ultimoContexto.aceitarFim();
    });

    expect(ultimoContexto.mortePendente).toBe(false);
    expect(ultimoContexto.campanha.epilogo).toBeTruthy();
    expect(ultimoContexto.campanha.epilogo).toMatch(/jornada.*terminou/i);
    expect(ultimoContexto.campanha.epilogo).toMatch(/história continua/i);
    expect(ultimoContexto.campanha.epilogo.split('\n\n').length).toBeGreaterThanOrEqual(3);
    expect(ultimoContexto.campanha.escolhasAtuais).toEqual([]);

    const epilogo = await carregarEpilogoPendente('onepiece');
    expect(epilogo.texto).toBe(ultimoContexto.campanha.epilogo);
    expect(await carregarPersonagem(personagem.id)).toBeNull();
    expect(await carregarCampanha(personagem.id)).toBeNull();
    expect(await carregarMundo('onepiece', personagem.id)).toBeNull();

    let bloqueado;
    await ReactTestRenderer.act(async () => {
      bloqueado = await ultimoContexto.executarTurno('Continuar.');
    });

    expect(bloqueado.ok).toBe(false);
    expect(ultimoContexto.erroTurno).toMatch(/jornada deste personagem terminou/i);
  });

  test('epílogo pendente é gerado ao reabrir e o save ativo é apagado', async () => {
    const { personagem, campanha } = criarSessaoBase();
    personagem.vida = 0;
    const mundo = criarEstadoInicial('romance-dawn', AGORA, {
      seed: 'seed-epilogo-pendente',
    });

    await salvarPersonagem(personagem);
    await salvarCampanha(campanha);
    await salvarMundo('onepiece', personagem.id, mundo);

    await renderizarSessao(personagem.id);

    expect(ultimoContexto.erroCarga).toBeNull();
    expect(ultimoContexto.mortePendente).toBe(true);
    expect(ultimoContexto.campanha.epilogo).toBeFalsy();
    expect(await carregarPersonagem(personagem.id)).not.toBeNull();

    await ReactTestRenderer.act(async () => {
      await ultimoContexto.aceitarFim();
    });

    expect(ultimoContexto.campanha.epilogo).toBeTruthy();
    expect(ultimoContexto.campanha.escolhasAtuais).toEqual([]);

    const epilogo = await carregarEpilogoPendente('onepiece');
    expect(epilogo.texto).toBe(ultimoContexto.campanha.epilogo);
    expect(await carregarPersonagem(personagem.id)).toBeNull();
    expect(await carregarCampanha(personagem.id)).toBeNull();
    expect(await carregarMundo('onepiece', personagem.id)).toBeNull();
  });

  test('reset completo remove personagem, campanha e mundo', async () => {
    const { personagem, campanha } = criarSessaoBase();
    const mundo = criarEstadoInicial('romance-dawn', AGORA, {
      seed: 'seed-reset',
    });

    await salvarPersonagem(personagem);
    await salvarCampanha(campanha);
    await salvarMundo('onepiece', personagem.id, mundo);
    await salvarEpilogoPendente({
      universoId: 'onepiece',
      personagemId: personagem.id,
      personagemNome: personagem.nome,
      causaMorte: 'teste',
      texto: 'Epílogo de teste.',
      criadoEm: AGORA.toISOString(),
    });

    await removerPersonagem(personagem.id);
    await removerMundo('onepiece', personagem.id);
    await removerEpilogoPendente('onepiece');

    expect(await carregarPersonagem(personagem.id)).toBeNull();
    expect(await carregarCampanha(personagem.id)).toBeNull();
    expect(await carregarMundo('onepiece', personagem.id)).toBeNull();
    expect(await carregarEpilogoPendente('onepiece')).toBeNull();
  });
});
