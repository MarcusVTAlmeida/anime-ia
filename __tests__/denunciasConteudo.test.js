import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  configurarFirebase,
  configurarUsuarioFirebase,
  redefinirFirebase,
} from '../src/services/firebase';
import {
  denunciarCenaConteudo,
  listarDenunciasConteudoLocais,
} from '../src/services/denunciasConteudo';

function criarFirestoreFake() {
  const docs = new Map();
  return {
    docs,
    firestore: () => ({
      collection: nome => ({
        doc: id => ({
          set: async dados => {
            docs.set(`${nome}/${id}`, { ...dados });
          },
        }),
      }),
    }),
  };
}

beforeEach(async () => {
  await AsyncStorage.clear();
  redefinirFirebase();
});

afterEach(() => {
  redefinirFirebase();
});

test('convidado registra a denúncia da cena localmente', async () => {
  const resultado = await denunciarCenaConteudo({
    universoId: 'onepiece',
    personagemId: 'p1',
    narrativa: 'Uma cena ofensiva de teste.',
    motivo: 'ofensivo',
  });

  expect(resultado).toEqual({ ok: true, enviado: false });
  const locais = await listarDenunciasConteudoLocais();
  expect(locais).toHaveLength(1);
  expect(locais[0]).toMatchObject({
    universoId: 'onepiece',
    personagemId: 'p1',
    motivo: 'ofensivo',
    texto: 'Uma cena ofensiva de teste.',
  });
});

test('com conta conectada também envia a denúncia para revisão no Firestore', async () => {
  const fake = criarFirestoreFake();
  configurarFirebase({ auth: () => ({}), firestore: fake.firestore });
  configurarUsuarioFirebase({ uid: 'u1', email: 'a@b.com' });

  const resultado = await denunciarCenaConteudo({
    universoId: 'naruto',
    personagemId: 'p2',
    narrativa: 'Texto impróprio.',
    motivo: 'improprio',
  });

  expect(resultado).toEqual({ ok: true, enviado: true });
  expect(fake.docs.size).toBe(1);
  const [chave, doc] = [...fake.docs.entries()][0];
  expect(chave).toMatch(/^denunciasConteudo\/u1_/);
  expect(doc).toMatchObject({
    reporterUid: 'u1',
    universoId: 'naruto',
    motivo: 'improprio',
    texto: 'Texto impróprio.',
  });
  expect(doc.criadoEm).toBeTruthy();
});
