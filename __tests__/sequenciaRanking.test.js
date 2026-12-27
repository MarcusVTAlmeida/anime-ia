import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  configurarFirebase,
  configurarUsuarioFirebase,
  redefinirFirebase,
} from '../src/services/firebase';
import { chaveDaSemana } from '../src/services/desafioSemanal';
import {
  obterResumoSequencia,
  registrarDiaJogado,
  resumoSequencia,
} from '../src/services/sequencia';
import {
  enviarPontuacaoDesafio,
  listarRankingDesafio,
  obterMinhaPontuacao,
  obterMinhaPosicao,
  pontosDoDesafio,
  pontuacaoDoJogador,
  registrarTurnoDaSemana,
  obterTurnosDaSemana,
} from '../src/services/rankingDesafio';

function criarFirestoreRanking() {
  const docs = new Map();

  function colecaoJogadores(semana) {
    const filtros = [];
    const ordenacao = [];
    let limite = Infinity;

    function snapshot() {
      let itens = [...docs.entries()]
        .filter(([chave]) => chave.startsWith(`${semana}/`))
        .map(([chave, dados]) => ({
          id: chave.slice(semana.length + 1),
          data: () => ({ ...dados }),
        }));
      filtros.forEach(([campo, operador, valor]) => {
        itens = itens.filter(item =>
          operador === '>' ? item.data()[campo] > valor : true,
        );
      });
      ordenacao.forEach(([campo, direcao]) => {
        itens.sort((a, b) =>
          direcao === 'desc'
            ? b.data()[campo] - a.data()[campo]
            : a.data()[campo] - b.data()[campo],
        );
      });
      return itens.slice(0, limite);
    }

    const consulta = {
      orderBy(campo, direcao = 'asc') {
        ordenacao.push([campo, direcao]);
        return consulta;
      },
      limit(valor) {
        limite = valor;
        return consulta;
      },
      where(campo, operador, valor) {
        filtros.push([campo, operador, valor]);
        return consulta;
      },
      count() {
        return {
          get: async () => ({ data: () => ({ count: snapshot().length }) }),
        };
      },
      get: async () => ({ docs: snapshot() }),
      doc: id => ({
        set: async (dados, opcoes) => {
          const chave = `${semana}/${id}`;
          docs.set(
            chave,
            opcoes?.merge
              ? { ...(docs.get(chave) || {}), ...dados }
              : { ...dados },
          );
        },
        get: async () => {
          const chave = `${semana}/${id}`;
          if (!docs.has(chave)) {
            return { id, exists: false, data: () => undefined };
          }
          return { id, exists: true, data: () => ({ ...docs.get(chave) }) };
        },
      }),
    };
    return consulta;
  }

  return {
    docs,
    firestore: () => ({
      collection: () => ({
        doc: semana => ({
          collection: () => colecaoJogadores(semana),
        }),
      }),
    }),
  };
}

function jogadorFake(uid, pontos, extras = {}) {
  return {
    uid,
    nome: `Jogador ${uid}`,
    turnos: pontos,
    pontos,
    recompensa: 0,
    nivel: 1,
    vida: 10,
    diasAtivos: 0,
    ...extras,
  };
}

const AGORA = new Date(2026, 11, 27, 12, 0, 0); // domingo, 27/12/2026

beforeEach(async () => {
  await AsyncStorage.clear();
  redefinirFirebase();
});

afterEach(() => {
  redefinirFirebase();
});

describe('chama diária', () => {
  test('conta dias consecutivos, bônus da semana e recorde', () => {
    const resumo = resumoSequencia(
      { dias: ['2026-12-25', '2026-12-26', '2026-12-27'], melhor: 0 },
      AGORA,
    );
    expect(resumo).toMatchObject({
      jogouHoje: true,
      sequencia: 3,
      melhor: 3,
      diasNaSemana: 3,
      bonus: 30,
      semana: chaveDaSemana(AGORA),
    });
  });

  test('jogar ontem mantém a chama acesa como pendente de hoje', () => {
    const resumo = resumoSequencia(
      { dias: ['2026-12-25', '2026-12-26'], melhor: 5 },
      AGORA,
    );
    expect(resumo).toMatchObject({
      jogouHoje: false,
      sequencia: 2,
      melhor: 5,
      diasNaSemana: 2,
      bonus: 20,
    });
  });

  test('pular um dia inteiro zera a sequência mas preserva o recorde', () => {
    const resumo = resumoSequencia(
      { dias: ['2026-12-23', '2026-12-24'], melhor: 2 },
      AGORA,
    );
    expect(resumo.sequencia).toBe(0);
    expect(resumo.melhor).toBe(2);
    expect(resumo.diasNaSemana).toBe(2);
  });

  test('semana nova zera o bônus sem apagar a sequência', () => {
    const segunda = new Date(2026, 11, 28, 12, 0, 0);
    const resumo = resumoSequencia(
      { dias: ['2026-12-26', '2026-12-27'], melhor: 2 },
      segunda,
    );
    expect(resumo.sequencia).toBe(2);
    expect(resumo.diasNaSemana).toBe(0);
    expect(resumo.bonus).toBe(0);
    expect(resumo.semana).toBe(chaveDaSemana(segunda));
  });

  test('bônus para em +50% com cinco dias ativos', () => {
    const dias = [
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
    ];
    const resumo = resumoSequencia({ dias, melhor: 7 }, AGORA);
    expect(resumo.diasNaSemana).toBe(7);
    expect(resumo.bonus).toBe(50);
    expect(pontosDoDesafio({ turnos: 20, diasAtivos: 7 })).toBe(30);
    expect(pontosDoDesafio({ turnos: 20, diasAtivos: 5 })).toBe(30);
    expect(pontosDoDesafio({ turnos: 20, diasAtivos: 0 })).toBe(20);
    expect(pontosDoDesafio({ turnos: 0, diasAtivos: 5 })).toBe(0);
  });

  test('registrarDiaJogado persiste, deduplica o dia e atualiza o recorde', async () => {
    await registrarDiaJogado(new Date(2026, 11, 25, 20, 0, 0));
    await registrarDiaJogado(new Date(2026, 11, 26, 9, 0, 0));
    const terceiro = await registrarDiaJogado(new Date(2026, 11, 27, 10, 0, 0));
    expect(terceiro.sequencia).toBe(3);
    expect(terceiro.melhor).toBe(3);

    const repetido = await registrarDiaJogado(new Date(2026, 11, 27, 23, 0, 0));
    expect(repetido.sequencia).toBe(3);
    expect(repetido.diasNaSemana).toBe(3);

    const segunda = await registrarDiaJogado(new Date(2026, 11, 28, 8, 0, 0));
    expect(segunda.sequencia).toBe(4);
    expect(segunda.melhor).toBe(4);
    expect(segunda.diasNaSemana).toBe(1);

    const lido = await obterResumoSequencia(new Date(2026, 11, 28, 9, 0, 0));
    expect(lido.sequencia).toBe(4);
    expect(lido.melhor).toBe(4);
  });
});

describe('ranking por conta (usuário)', () => {
  const SEMANA = '2026-W52';
  const PERFIL = {
    uid: 'u1',
    nome: 'Marcus',
    foto: 'data:image/jpeg;base64,AAA',
  };

  test('envia a pontuação com nome e foto do usuário, somando os turnos da semana', async () => {
    const fake = criarFirestoreRanking();
    configurarFirebase({ auth: () => ({}), firestore: fake.firestore });
    configurarUsuarioFirebase({ uid: 'u1', email: 'a@b.com' });

    await registrarTurnoDaSemana(SEMANA);
    await registrarTurnoDaSemana(SEMANA);
    const resultado = await enviarPontuacaoDesafio({
      semana: SEMANA,
      diasAtivos: 3,
      perfil: PERFIL,
    });

    expect(resultado.ok).toBe(true);
    expect(fake.docs.get(`${SEMANA}/u1`)).toMatchObject({
      uid: 'u1',
      nome: 'Marcus',
      foto: PERFIL.foto,
      turnos: 2,
      diasAtivos: 3,
      pontos: 3,
    });
  });

  test('turnos acumulam por conta e recomeçam na semana seguinte', async () => {
    await registrarTurnoDaSemana(SEMANA);
    await registrarTurnoDaSemana(SEMANA);
    expect(await obterTurnosDaSemana(SEMANA)).toBe(2);

    await registrarTurnoDaSemana('2026-W53');
    expect(await obterTurnosDaSemana('2026-W53')).toBe(1);
    expect(await obterTurnosDaSemana(SEMANA)).toBe(0);
  });

  test('foto inválida ou grande demais não vai para o ranking', () => {
    expect(
      pontuacaoDoJogador({
        turnos: 1,
        diasAtivos: 0,
        perfil: { nome: 'A', foto: 'foto-invalida' },
      }).foto,
    ).toBe('');
    const gigante = `data:image/jpeg;base64,${'a'.repeat(100001)}`;
    expect(
      pontuacaoDoJogador({
        turnos: 1,
        diasAtivos: 0,
        perfil: { nome: 'A', foto: gigante },
      }).foto,
    ).toBe('');
  });

  test('sem turnos ou sem conta conectada não tenta gravar', async () => {
    const fake = criarFirestoreRanking();
    configurarFirebase({ auth: () => ({}), firestore: fake.firestore });

    configurarUsuarioFirebase({ uid: 'u1' });
    const semTurnos = await enviarPontuacaoDesafio({
      semana: SEMANA,
      diasAtivos: 2,
      perfil: PERFIL,
    });
    expect(semTurnos).toEqual({ ok: false, motivo: 'sem-turnos' });

    configurarUsuarioFirebase(null);
    const semConta = await enviarPontuacaoDesafio({
      semana: SEMANA,
      turnos: 5,
      diasAtivos: 2,
      perfil: PERFIL,
    });
    expect(semConta).toEqual({ ok: false, motivo: 'sem-conta' });
    expect(fake.docs.size).toBe(0);
  });

  test('lista o top 20 ordenado por pontos mesmo com mais de 50 jogadores', async () => {
    const fake = criarFirestoreRanking();
    configurarFirebase({ auth: () => ({}), firestore: fake.firestore });
    configurarUsuarioFirebase({ uid: 'u1' });

    for (let i = 1; i <= 60; i += 1) {
      fake.docs.set(`${SEMANA}/u${i}`, jogadorFake(`u${i}`, i));
    }

    const lista = await listarRankingDesafio(SEMANA, 20);
    expect(lista).toHaveLength(20);
    expect(lista[0]).toMatchObject({ uid: 'u60', pontos: 60 });
    expect(lista[1].pontos).toBe(59);
    expect(lista[19].pontos).toBe(41);
  });

  test('lê a própria pontuação e a posição mesmo fora do top 20', async () => {
    const fake = criarFirestoreRanking();
    configurarFirebase({ auth: () => ({}), firestore: fake.firestore });
    configurarUsuarioFirebase({ uid: 'u1' });

    for (let i = 2; i <= 31; i += 1) {
      fake.docs.set(`${SEMANA}/u${i}`, jogadorFake(`u${i}`, 100 + i));
    }
    fake.docs.set(
      `${SEMANA}/u1`,
      jogadorFake('u1', 30, {
        nome: 'Marcus',
        foto: PERFIL.foto,
        diasAtivos: 4,
      }),
    );

    const minha = await obterMinhaPontuacao(SEMANA);
    expect(minha).toMatchObject({
      uid: 'u1',
      nome: 'Marcus',
      foto: PERFIL.foto,
      pontos: 30,
    });
    expect(minha.diasAtivos).toBe(4);

    const posicao = await obterMinhaPosicao(SEMANA, minha.pontos);
    expect(posicao).toBe(31);

    const lider = await obterMinhaPosicao(SEMANA, 200);
    expect(lider).toBe(1);
  });

  test('documento antigo sem pontos usa os turnos como pontuação', async () => {
    const fake = criarFirestoreRanking();
    configurarFirebase({ auth: () => ({}), firestore: fake.firestore });
    configurarUsuarioFirebase({ uid: 'u1' });
    fake.docs.set(`${SEMANA}/u1`, {
      uid: 'u1',
      nome: 'Antigo',
      turnos: 9,
      recompensa: 10,
      nivel: 1,
      vida: 0,
    });

    const minha = await obterMinhaPontuacao(SEMANA);
    expect(minha.pontos).toBe(9);
    expect(minha.diasAtivos).toBe(0);
    expect(minha.foto).toBe('');
  });

  test('pontuação pura usa perfil e dias ativos', () => {
    const pontos = pontuacaoDoJogador({
      turnos: 10,
      diasAtivos: 2,
      perfil: { nome: 'Marcus', foto: '' },
    });
    expect(pontos).toMatchObject({
      nome: 'Marcus',
      foto: '',
      turnos: 10,
      diasAtivos: 2,
      pontos: 12,
    });
  });
});
