import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getUniverso } from '../src/universes';
import { criarCampanha, criarPersonagem } from '../src/engine/estado';
import { criarEstadoInicial } from '../src/universes/onepiece/knowledge';
import {
  montarPrompt,
  montarPromptAbertura,
  montarPromptEpilogo,
} from '../src/ai/promptBuilder';
import {
  configurarIA,
  gerarTurno,
  validarRespostaIA,
} from '../src/ai/aiClient';
import {
  configurarFirebase,
  redefinirFirebase,
} from '../src/services/firebase';
import { GameProvider, useGame } from '../src/navigation/GameContext';
import {
  salvarCampanha,
  salvarPersonagem,
} from '../src/services/gameStorage';
import { salvarMundo } from '../src/services/worldStorage';
import { removerEpilogoPendente } from '../src/services/firebaseSync';
import worker, {
  MODELOS_GRATUITOS,
  MODELOS_PAGOS,
  estadoPadraoModelos,
  executarModelos,
  limparCacheCatalogoModelos,
} from '../worker/index';

const IDS = ['onepiece', 'naruto', 'jujutsu', 'dragonball', 'hunterxhunter'];
const AGORA = Date.UTC(2026, 11, 27, 12, 0, 0);
const fetchOriginal = global.fetch;

function criarSessao(universo) {
  const personagem = criarPersonagem(
    {
      nome: 'Astra',
      estiloLutaId: universo.config.estilosDeLuta[0].id,
      atributos: {
        forca: 5,
        agilidade: 5,
        resistencia: 5,
        percepcao: 5,
        carisma: 5,
      },
    },
    universo,
  );
  const campanha = criarCampanha({ universo, personagem });
  const ponto =
    campanha.inicio?.pontoDaTimeline ||
    universo.knowledge.getTimeline()[0].id;
  const mundo = universo.knowledge.criarEstadoInicial(ponto, AGORA, {
    seed: campanha.seed,
    poderesIniciais: campanha.inicio?.poderesIniciais,
  });
  mundo.jogador.localAtual = campanha.localAtual;
  return { personagem, campanha, mundo };
}

function diarioLongo(local, quantidade) {
  return Array.from({ length: quantidade }, (_, indice) => ({
    ordem: indice + 1,
    tipo: indice % 2 === 0 ? 'investigacao' : 'social',
    resumo: `Acontecimento ${indice + 1} em ${local}.`,
    personagens: [],
    local,
    em: new Date(AGORA + indice * 60000).toISOString(),
  }));
}

afterEach(() => {
  configurarIA({
    modo: 'mock',
    proxyUrl: '',
    modelo: '',
    apiKey: '',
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

describe('desafio semanal: tempo livre e conhecimento máximo', () => {
  test('abertura, turno e epílogo usam a base completa dentro do limite maior', () => {
    for (const id of IDS) {
      const universo = getUniverso(id);
      const { personagem, campanha, mundo } = criarSessao(universo);

      const abertura = montarPromptAbertura({
        universo,
        personagem,
        campanha,
        mundo,
        maximoConhecimento: true,
      });
      expect(`${id}:${abertura.length > 0}`).toBe(`${id}:true`);
      expect(abertura.length).toBeLessThanOrEqual(200000);
      expect(abertura).toContain('PERSONAGENS CANÔNICOS');
      expect(abertura).not.toContain('ÍNDICE DA BASE');

      const campanhaLonga = {
        ...campanha,
        diario: diarioLongo(campanha.localAtual, 40),
        historicoNarrativo: [
          {
            numero: 1,
            acao: 'Examinar o cais.',
            escolhas: [
              'Negociar com o marinheiro',
              'Investigar o fio de energia',
            ],
          },
        ],
        memoria: {
          ...campanha.memoria,
          totalTurnos: 40,
          fatos: Array.from({ length: 60 }, (_, i) => `Fato permanente ${i + 1}.`),
          decisoes: Array.from(
            { length: 30 },
            (_, i) => `Decisão importante ${i + 1}.`,
          ),
        },
      };
      const turno = montarPrompt({
        universo,
        personagem,
        memoria: campanhaLonga.memoria,
        acao: 'Seguir viagem.',
        localAtual: mundo.jogador.localAtual,
        missoes: campanha.missoes,
        mundo,
        campanha: campanhaLonga,
        maximoConhecimento: true,
      });
      expect(turno.length).toBeLessThanOrEqual(200000);
      expect(turno).toContain('PERSONAGENS CANÔNICOS');
      expect(turno).toContain('ROTAÇÃO DE CENAS');
      expect(turno).toContain('ÚLTIMAS ESCOLHAS OFERECIDAS');
      expect(turno).toContain('Negociar com o marinheiro');
      expect(turno).toContain('Acontecimento 1 em');
      expect(turno).toContain('Fato permanente 60.');
      expect(turno).toContain('Decisão importante 30.');

      const epilogo = montarPromptEpilogo({
        universo,
        personagem,
        campanha: campanhaLonga,
        mundo,
        causa: 'Objetivo concluído.',
        maximoConhecimento: true,
      });
      expect(epilogo.length).toBeLessThanOrEqual(210000);
      expect(epilogo).toContain('BASE DE CONHECIMENTO DA CAMPANHA');
    }
  });

  test('prompt gigante do desafio volta ao modo compacto para respeitar o limite', () => {
    const universo = getUniverso('onepiece');
    const { personagem, campanha, mundo } = criarSessao(universo);
    const campanhaGigante = {
      ...campanha,
      diario: diarioLongo(campanha.localAtual, 300).map((evento, i) => ({
        ...evento,
        resumo: `Evento ${i + 1} ${'detalhe '.repeat(15)}`,
      })),
      memoria: {
        ...campanha.memoria,
        fatos: Array.from({ length: 120 }, (_, i) =>
          `Fato ${i + 1} ${'contexto '.repeat(12)}`,
        ),
        decisoes: Array.from({ length: 80 }, (_, i) =>
          `Decisão ${i + 1} ${'consequência '.repeat(10)}`,
        ),
      },
    };
    const turno = montarPrompt({
      universo,
      personagem,
      memoria: campanhaGigante.memoria,
      acao: 'Seguir viagem.',
      localAtual: mundo.jogador.localAtual,
      missoes: campanha.missoes,
      mundo,
      campanha: campanhaGigante,
      maximoConhecimento: true,
    });
    expect(turno.length).toBeLessThanOrEqual(200000);
  });

  test('perfil desafio viaja no corpo da requisição e o normal também', async () => {
    configurarFirebase({
      auth: () => ({
        currentUser: { getIdToken: jest.fn(async () => 'token-teste') },
      }),
      firestore: null,
    });
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                narrativa: 'Cena de teste.',
                escolhas: ['Seguir'],
                mudancas: { vida: 0, itens: [] },
              }),
            },
          },
        ],
      }),
    });
    global.fetch = fetchMock;
    configurarIA({
      modo: 'remoto',
      proxyUrl: 'https://proxy.exemplo/v1',
      timeoutMs: 60000,
    });

    await gerarTurno({
      prompt: 'Prompt do desafio.',
      universoId: 'onepiece',
      perfil: 'desafio',
    });
    await gerarTurno({
      prompt: 'Prompt normal.',
      universoId: 'onepiece',
    });

    const posts = fetchMock.mock.calls.filter(
      ([, opcoes]) => opcoes?.method === 'POST',
    );
    expect(JSON.parse(posts[0][1].body).perfil).toBe('desafio');
    expect(JSON.parse(posts[1][1].body).perfil).toBe('normal');
  });
});

describe('variedade de escolhas e ritmo', () => {
  test('descarta escolhas quase repetidas e mantém as diferentes', () => {
    const resposta = validarRespostaIA({
      narrativa: 'A cena segue.',
      escolhas: [
        'Negociar com o inimigo pela caixa',
        'Negociar com o inimigo',
        'Atacar de frente',
        'Atacar de frente correndo',
      ],
      mudancas: { vida: 0, itens: [] },
    });
    expect(resposta.escolhas).toEqual([
      'Negociar com o inimigo pela caixa',
      'Atacar de frente',
    ]);
  });
});

describe('Worker: perfil desafio sem limite de tempo', () => {
  beforeEach(() => {
    limparCacheCatalogoModelos();
  });

  test('depois de uma falha rápida segue para o próximo pago, não para o gratuito', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ choices: [] }),
      });
    global.fetch = fetchMock;
    const resultado = await executarModelos({
      mensagens: [{ role: 'user', content: 'teste' }],
      env: {
        OPENCODE_API_KEY: 'chave-teste',
        OPENCODE_BASE_URL: 'https://provedor.exemplo/v1',
      },
      ctx: null,
      uid: 'uid-teste',
      tarefa: 'turno',
      estado: estadoPadraoModelos(),
      perfil: 'desafio',
    });
    expect(resultado.ok).toBe(true);
    expect(resultado.modelo).toBe(MODELOS_PAGOS[1]);
    expect(resultado.modelo).not.toBe(MODELOS_GRATUITOS[0]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test('handler aceita prompt grande no desafio e mantém o limite normal', async () => {
    const grande = 'x'.repeat(60000);
    const fetchMock = jest.fn(async endereco => {
      const url = String(endereco);
      if (url.endsWith('/models')) {
        return {
          ok: true,
          json: async () => ({
            data: [
              {
                id: MODELOS_PAGOS[0],
                type: 'chat',
                cost: { text: { input: { price: 0.1 }, output: { price: 0.5 } } },
              },
              {
                id: MODELOS_GRATUITOS[0],
                type: 'chat',
                cost: { text: { input: { price: 0 }, output: { price: 0 } } },
              },
            ],
          }),
        };
      }
      if (url.includes('accounts:lookup')) {
        return {
          ok: true,
          json: async () => ({ users: [{ localId: 'uid-teste' }] }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          choices: [{ message: { content: '{"narrativa":"ok"}' } }],
        }),
      };
    });
    global.fetch = fetchMock;
    const env = {
      FIREBASE_API_KEY: 'firebase-teste',
      OPENCODE_API_KEY: 'opencode-teste',
      OPENCODE_BASE_URL: 'https://provedor.exemplo/v1',
    };
    const ctx = { waitUntil: promessa => promessa };
    function requisicao(perfil) {
      const corpo = {
        messages: [{ role: 'user', content: grande }],
        tarefa: 'turno',
        perfil,
      };
      const texto = JSON.stringify(corpo);
      return {
        method: 'POST',
        headers: {
          get: nome => {
            const chave = String(nome).toLowerCase();
            if (chave === 'authorization') return 'Bearer token-teste';
            if (chave === 'content-length') return String(texto.length);
            return null;
          },
        },
        text: async () => texto,
      };
    }

    const respostaDesafio = await worker.fetch(requisicao('desafio'), env, ctx);
    expect(respostaDesafio.status).toBe(200);
    const chamadasDesafio = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes('/chat/completions'),
    );
    const corpoDesafio = JSON.parse(chamadasDesafio[0][1].body);
    expect(
      corpoDesafio.messages.some(mensagem => mensagem.content.length === 60000),
    ).toBe(true);

    fetchMock.mockClear();
    const respostaNormal = await worker.fetch(requisicao('normal'), env, ctx);
    expect(respostaNormal.status).toBe(200);
    const chamadasNormal = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes('/chat/completions'),
    );
    const corpoNormal = JSON.parse(chamadasNormal[0][1].body);
    expect(
      corpoNormal.messages.every(mensagem => mensagem.content.length <= 32000),
    ).toBe(true);
  });
});

describe('combate e ritmo no fluxo real', () => {
  test('respiro: primeiro golpe letal deixa 1 de vida; o segundo derrota', () => {
    const universo = getUniverso('onepiece');
    const { personagem } = criarSessao(universo);
    personagem.vida = 2;
    // Import dinâmico evita acoplar o harness de UI ao motor puro.
    const { iniciarCombate, resolverTurnoCombate } = require('../src/engine/combate');
    const combate = iniciarCombate(
      {
        personagem,
        inimigo: {
          nome: 'Brutamontes',
          id: 'brutamontes',
          vida: 80,
          defesa: 25,
          ataque: 10,
          dano: 6,
        },
      },
      universo,
    );
    const primeiro = resolverTurnoCombate({
      combate,
      personagem,
      acao: 'atacar',
      universo,
      rng: () => 0.99,
    });
    expect(primeiro.resultado).toBeNull();
    expect(primeiro.personagem.vida).toBe(1);
    expect(primeiro.combate.ativo).toBe(true);
    expect(primeiro.combate.respiroUsado).toBe(true);
    expect(primeiro.eventos.join(' ')).toMatch(/resiste por um fio/i);

    const segundo = resolverTurnoCombate({
      combate: primeiro.combate,
      personagem: primeiro.personagem,
      acao: 'atacar',
      universo,
      rng: () => 0.99,
    });
    expect(segundo.resultado).toBe('derrota');
    expect(segundo.personagem.vida).toBe(0);
  });

  test('defender e ver o inimigo errar recupera 1 de vida', () => {
    const universo = getUniverso('onepiece');
    const { personagem } = criarSessao(universo);
    personagem.vida = 5;
    const { iniciarCombate, resolverTurnoCombate } = require('../src/engine/combate');
    const combate = iniciarCombate(
      {
        personagem,
        inimigo: {
          nome: 'Capanga',
          id: 'capanga',
          vida: 40,
          defesa: 30,
          ataque: 1,
          dano: 1,
        },
      },
      universo,
    );
    const turno = resolverTurnoCombate({
      combate,
      personagem,
      acao: 'defender',
      universo,
      rng: () => 0,
    });
    expect(turno.personagem.vida).toBe(6);
    expect(turno.eventos.join(' ')).toMatch(/recuperar o fôlego/i);
  });
});

describe('GameContext: virada de cena quando o ritmo para', () => {
  let ultimoContexto = null;

  function Sonda() {
    ultimoContexto = useGame();
    return null;
  }

  beforeEach(async () => {
    ultimoContexto = null;
    await AsyncStorage.clear();
    configurarIA({ modo: 'mock', proxyUrl: '', timeoutMs: 30000 });
  });

  afterEach(async () => {
    await removerEpilogoPendente('onepiece');
  });

  test('pede uma nova cena ao narrador quando o jogador fica parado no mesmo local', async () => {
    const universo = getUniverso('onepiece');
    const personagem = criarPersonagem(
      {
        nome: 'Astra',
        estiloLutaId: universo.config.estilosDeLuta[0].id,
        atributos: {
          forca: 5,
          agilidade: 5,
          resistencia: 5,
          percepcao: 5,
          carisma: 5,
        },
      },
      universo,
    );
    const campanha = criarCampanha({ universo, personagem });
    const localAtual = 'foosha-village';
    campanha.localAtual = localAtual;
    campanha.diario = diarioLongo(localAtual, 3).map(evento => ({
      ...evento,
      tipo: 'investigacao',
    }));
    const mundo = criarEstadoInicial('romance-dawn', AGORA, {
      seed: 'seed-ritmo',
    });
    mundo.jogador.localAtual = localAtual;
    const destino = universo.knowledge
      .getIlhas()
      .find(ilha => ilha.id !== localAtual).id;

    await salvarPersonagem(personagem);
    await salvarCampanha(campanha);
    await salvarMundo('onepiece', personagem.id, mundo);

    await ReactTestRenderer.act(async () => {
      ReactTestRenderer.create(
        <GameProvider universoId="onepiece" personagemId={personagem.id}>
          <Sonda />
        </GameProvider>,
      );
    });
    await ReactTestRenderer.act(async () => {
      await new Promise(resolve => setTimeout(resolve, 50));
    });

    const base = {
      narrativa: 'Você continua no mesmo cais, examinando as marcas no chão.',
      escolhas: ['Investigar o fio de energia', 'Negociar com o marinheiro'],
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
        objetivoMarco: null,
        objetivoRetrocesso: false,
        objetivoConcluido: false,
        evento: 'O jogador examinou o cais mais uma vez.',
        eventoTipo: 'investigacao',
        eventoCausaId: null,
        eventoOrigem: 'jogador',
        eventoPersonagens: [],
        eventoId: null,
      },
    };
    const viagem = {
      ...base,
      narrativa: 'Você deixa o cais para trás e segue para um novo destino.',
      escolhas: ['Entrar na cidade', 'Procurar um aliado'],
      mundo: {
        ...base.mundo,
        localAtual: destino,
        evento: `O jogador viajou para ${destino}.`,
        eventoTipo: 'viagem',
      },
    };

    let posts = 0;
    global.fetch = jest.fn((url, opcoes = {}) => {
      if (opcoes.method !== 'POST') {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ principal: 'modelo-teste', ordem: ['modelo-teste'] }),
        });
      }
      posts += 1;
      const corpo = posts === 1 ? base : viagem;
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: async () => ({
          choices: [{ message: { content: JSON.stringify(corpo) } }],
        }),
      });
    });
    configurarFirebase({
      auth: () => ({
        currentUser: { getIdToken: jest.fn(async () => 'token-ritmo') },
      }),
      firestore: null,
    });
    configurarIA({
      modo: 'remoto',
      proxyUrl: 'https://proxy.exemplo/v1',
      timeoutMs: 30000,
    });

    let resultado;
    await ReactTestRenderer.act(async () => {
      resultado = await ultimoContexto.executarTurno('Examinar o cais.');
    });

    expect(resultado.ok).toBe(true);
    expect(posts).toBe(2);
    expect(ultimoContexto.mundo.jogador.localAtual).toBe(destino);
    expect(resultado.avisos.join(' ')).toMatch(/ritmo estava parado/i);
  });
});
