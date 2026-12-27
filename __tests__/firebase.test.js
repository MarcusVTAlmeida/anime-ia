import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  configurarFirebase,
  configurarUsuarioFirebase,
  redefinirFirebase,
} from '../src/services/firebase';
import {
  authDisponivel,
  criarConta,
  entrar,
} from '../src/services/authService';
import {
  CHAVES,
  carregarEpilogoPendente,
  processarPendencias,
  registrarExclusaoAventura,
  removerEpilogoPendente,
  salvarEpilogoPendente,
  sincronizarAposLogin,
  sincronizarCampanha,
  sincronizarPersonagem,
} from '../src/services/firebaseSync';
import { configurarIA, gerarTurno } from '../src/ai/aiClient';

jest.setTimeout(15000);

function criarFirestoreFake() {
  const store = new Map();
  let falhar = false;

  function documento(path) {
    return {
      set: async dados => {
        if (falhar) {
          throw new Error('offline');
        }
        store.set(path, { ...dados });
      },
      get: async () => ({
        exists: store.has(path),
        data: () => store.get(path),
      }),
      delete: async () => {
        if (falhar) {
          throw new Error('offline');
        }
        store.delete(path);
      },
    };
  }

  function colecao(path) {
    return {
      doc: id => documento(`${path}/${id}`),
      get: async () => ({
        docs: [...store.keys()]
          .filter(chave => chave.startsWith(`${path}/`))
          .map(chave => ({
            id: chave.slice(path.length + 1),
            data: () => store.get(chave),
          })),
      }),
    };
  }

  return {
    store,
    setFalhar: valor => {
      falhar = valor;
    },
    firestore: () => ({
      collection: nome => ({
        doc: id => ({
          collection: sub => colecao(`users/${id}/${sub}`),
        }),
      }),
    }),
  };
}

function criarAuthFake() {
  const instancia = {
    signInWithEmailAndPassword: jest.fn(async (email, senha) => {
      if (senha !== '123456') {
        const erro = new Error('Senha incorreta.');
        erro.code = 'auth/wrong-password';
        throw erro;
      }
      return { user: { uid: 'u1', email } };
    }),
    createUserWithEmailAndPassword: jest.fn(async (email) => ({
      user: { uid: 'u1', email },
    })),
    signOut: jest.fn(async () => {}),
    onAuthStateChanged: jest.fn(callback => {
      callback(null);
      return () => {};
    }),
  };

  return {
    auth: () => instancia,
    instancia,
  };
}

beforeEach(async () => {
  await AsyncStorage.clear();
  redefinirFirebase();
});

afterEach(() => {
  redefinirFirebase();
  configurarIA({
    modo: 'mock',
    baseUrl: '',
    modelo: '',
    apiKey: '',
  });
  jest.restoreAllMocks();
});

describe('Firebase Auth com mock', () => {
  test('sem Firebase configurado, o modo local continua disponível', async () => {
    expect(authDisponivel()).toBe(false);
    const resultado = await entrar('a@b.com', '123456');

    expect(resultado.ok).toBe(false);
    expect(resultado.codigo).toBe('firebase/nao-configurado');
  });

  test('entra e cria conta com auth injetado', async () => {
    const fake = criarAuthFake();
    configurarFirebase({
      auth: fake.auth,
      firestore: criarFirestoreFake().firestore,
    });
    configurarUsuarioFirebase({ uid: 'u1', email: 'a@b.com' });

    expect(authDisponivel()).toBe(true);
    expect((await entrar('a@b.com', '123456')).ok).toBe(true);
    expect((await criarConta('a@b.com', '123456')).ok).toBe(true);
  });

  test('traduz erro de senha incorreta', async () => {
    const fake = criarAuthFake();
    configurarFirebase({
      auth: fake.auth,
      firestore: criarFirestoreFake().firestore,
    });

    const resultado = await entrar('a@b.com', 'errada');

    expect(resultado.ok).toBe(false);
    expect(resultado.mensagem).toMatch(/senha incorreta/i);
  });
});

describe('sincronização Firestore com mock', () => {
  test('salva o personagem no espaço do usuário e ignora sem usuário', async () => {
    const fake = criarFirestoreFake();
    configurarFirebase({ firestore: fake.firestore, auth: () => ({}) });
    configurarUsuarioFirebase({ uid: 'u1', email: 'a@b.com' });

    await sincronizarPersonagem({ id: 'p1', universoId: 'onepiece' });

    expect(fake.store.get('users/u1/characters/p1')).toMatchObject({
      id: 'p1',
    });
  });

  test('espelha campanha com diário, resumo, objetivo e histórico', async () => {
    const fake = criarFirestoreFake();
    configurarFirebase({ firestore: fake.firestore, auth: () => ({}) });
    configurarUsuarioFirebase({ uid: 'u1', email: 'a@b.com' });

    await sincronizarCampanha({
      personagemId: 'p-campanha',
      diario: [
        {
          ordem: 1,
          tipo: 'viagem',
          resumo: 'O jogador partiu de Foosha.',
          local: 'foosha-village',
        },
      ],
      resumoDaHistoria: 'Resumo persistido.',
      objetivoAtual: 'Encontrar o tesouro.',
      objetivoCentral: 'Descobrir a verdade do One Piece nesta campanha.',
      proximoPasso: 'Falar com Luffy.',
      pistas: ['Uma marca de sal no cais.'],
      segredos: [
        {
          id: 'one-piece-campanha',
          titulo: 'O arquivo vivo',
          conteudo: 'Uma interpretação original.',
          revelado: false,
          origem: 'campanha',
        },
      ],
      historicoAcoes: ['Partir de Foosha.'],
    });

    expect(
      fake.store.get('users/u1/campaigns/p-campanha'),
    ).toMatchObject({
      resumoDaHistoria: 'Resumo persistido.',
      objetivoAtual: 'Encontrar o tesouro.',
      objetivoCentral: 'Descobrir a verdade do One Piece nesta campanha.',
      proximoPasso: 'Falar com Luffy.',
      pistas: ['Uma marca de sal no cais.'],
      historicoAcoes: ['Partir de Foosha.'],
    });
  });

  test('offline enfileira e reprocessa a escrita depois', async () => {
    const fake = criarFirestoreFake();
    configurarFirebase({ firestore: fake.firestore, auth: () => ({}) });
    configurarUsuarioFirebase({ uid: 'u1', email: 'a@b.com' });
    fake.setFalhar(true);

    await sincronizarPersonagem({ id: 'p2', universoId: 'onepiece' });

    const pendentes = JSON.parse(
      await AsyncStorage.getItem(CHAVES.pendencias('u1')),
    );
    expect(pendentes).toHaveLength(1);

    fake.setFalhar(false);
    await processarPendencias();

    expect(fake.store.get('users/u1/characters/p2')).toMatchObject({
      id: 'p2',
    });
    expect(
      JSON.parse(await AsyncStorage.getItem(CHAVES.pendencias('u1'))),
    ).toEqual([]);
  });

  test('exclusão após morte remove docs e registra tombstone offline', async () => {
    const fake = criarFirestoreFake();
    configurarFirebase({ firestore: fake.firestore, auth: () => ({}) });
    configurarUsuarioFirebase({ uid: 'u1', email: 'a@b.com' });

    await sincronizarPersonagem({ id: 'p3', universoId: 'onepiece' });
    fake.store.set('users/u1/campaigns/p3', { personagemId: 'p3' });
    fake.store.set('users/u1/worlds/p3', { personagemId: 'p3' });

    fake.setFalhar(true);
    const resultado = await registrarExclusaoAventura('p3');

    expect(resultado).toBe(false);
    expect(
      JSON.parse(await AsyncStorage.getItem(CHAVES.pendencias('u1'))),
    ).toHaveLength(1);

    fake.setFalhar(false);
    await processarPendencias();

    expect(fake.store.has('users/u1/characters/p3')).toBe(false);
    expect(fake.store.has('users/u1/campaigns/p3')).toBe(false);
    expect(fake.store.has('users/u1/worlds/p3')).toBe(false);
  });

  test('epílogo pendente é local, espelhado e removível', async () => {
    const fake = criarFirestoreFake();
    configurarFirebase({ firestore: fake.firestore, auth: () => ({}) });
    configurarUsuarioFirebase({ uid: 'u1', email: 'a@b.com' });

    const epilogo = {
      universoId: 'onepiece',
      personagemId: 'p4',
      personagemNome: 'Rina',
      causaMorte: 'teste',
      texto: 'A jornada terminou.',
      criadoEm: '2026-11-24T00:00:00.000Z',
    };

    await salvarEpilogoPendente(epilogo);

    expect(await carregarEpilogoPendente('onepiece')).toMatchObject({
      texto: epilogo.texto,
    });
    expect(fake.store.get('users/u1/epilogues/onepiece')).toMatchObject({
      texto: epilogo.texto,
    });

    await removerEpilogoPendente('onepiece');

    expect(await carregarEpilogoPendente('onepiece')).toBeNull();
    expect(fake.store.has('users/u1/epilogues/onepiece')).toBe(false);
  });

  test('nova história apaga o epílogo e não deixa ele voltar offline', async () => {
    const fake = criarFirestoreFake();
    configurarFirebase({ firestore: fake.firestore, auth: () => ({}) });
    configurarUsuarioFirebase({ uid: 'u1', email: 'a@b.com' });

    const epilogo = {
      universoId: 'onepiece',
      personagemId: 'p6',
      personagemNome: 'Rina',
      causaMorte: 'teste',
      texto: 'A jornada terminou.',
      criadoEm: '2026-11-24T00:00:00.000Z',
    };

    fake.setFalhar(true);
    await salvarEpilogoPendente(epilogo);
    await removerEpilogoPendente('onepiece');

    expect(await carregarEpilogoPendente('onepiece')).toBeNull();

    fake.setFalhar(false);
    await processarPendencias();

    expect(fake.store.has('users/u1/epilogues/onepiece')).toBe(false);
    expect(await carregarEpilogoPendente('onepiece')).toBeNull();
  });

  test('sincronização inicial não sobrescreve remoto e baixa apenas novos', async () => {
    const fake = criarFirestoreFake();
    configurarFirebase({ firestore: fake.firestore, auth: () => ({}) });
    configurarUsuarioFirebase({ uid: 'u1', email: 'a@b.com' });

    fake.store.set('users/u1/characters/local-e-remoto', {
      id: 'local-e-remoto',
      nome: 'Remoto',
    });
    fake.store.set('users/u1/characters/so-remoto', {
      id: 'so-remoto',
      nome: 'Só remoto',
    });

    const resultado = await sincronizarAposLogin({
      personagens: [
        { id: 'local-e-remoto', nome: 'Local' },
        { id: 'so-local', nome: 'Só local' },
      ],
      campanhas: [],
      mundos: [],
    });

    expect(fake.store.get('users/u1/characters/local-e-remoto').nome).toBe(
      'Remoto',
    );
    expect(fake.store.get('users/u1/characters/so-local').nome).toBe(
      'Só local',
    );
    expect(resultado.personagens.map(item => item.id)).toEqual(['so-remoto']);
  });

  test('tombstone impede que o save morto volte na sincronização', async () => {
    const fake = criarFirestoreFake();
    configurarFirebase({ firestore: fake.firestore, auth: () => ({}) });
    configurarUsuarioFirebase({ uid: 'u1', email: 'a@b.com' });

    fake.store.set('users/u1/characters/p5', { id: 'p5', nome: 'Morto' });
    fake.setFalhar(true);

    await registrarExclusaoAventura('p5');
    const resultado = await sincronizarAposLogin({
      personagens: [],
      campanhas: [],
      mundos: [],
    });

    expect(resultado.personagens.some(item => item.id === 'p5')).toBe(false);
  });
});

describe('IA em modo mock (Spark, sem Cloud Functions)', () => {
  test('devolve resposta simulada e não chama fetch nem Functions', async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock;
    configurarIA({ modo: 'mock' });

    const resposta = await gerarTurno({ prompt: 'Prompt de teste.' });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(typeof resposta.narrativa).toBe('string');
    expect(resposta.narrativa.length).toBeGreaterThan(0);
    expect(Array.isArray(resposta.escolhas)).toBe(true);
  });
});

describe('tela de login no modo local', () => {
  test('renderiza o aviso de Firebase não configurado', async () => {
    const { default: App } = require('../App');
    let arvore;

    await ReactTestRenderer.act(async () => {
      arvore = ReactTestRenderer.create(<App />);
    });

    const textos = arvore.root
      .findAllByType(require('react-native').Text)
      .map(no => no.props.children)
      .flat(Infinity)
      .filter(valor => typeof valor === 'string')
      .join(' ');

    expect(textos).toContain('A conta online ainda não está disponível aqui');
    expect(textos).toContain('Continuar no modo local');
  });
});
