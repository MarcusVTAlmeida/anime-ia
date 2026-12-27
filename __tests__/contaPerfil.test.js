import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  configurarFirebase,
  configurarUsuarioFirebase,
  redefinirFirebase,
} from '../src/services/firebase';
import {
  atualizarPerfil,
  escolherFotoDoPerfil,
  limparCachePerfil,
  obterPerfil,
} from '../src/services/perfil';
import {
  alterarEmail,
  alterarSenha,
  excluirConta,
} from '../src/services/authService';
import { chaveDaSemana } from '../src/services/desafioSemanal';

function criarFirestoreFake() {
  const store = new Map();
  const filtros = new Map();

  function documento(caminho) {
    return {
      get: async () => ({
        id: caminho.split('/').pop(),
        exists: store.has(caminho),
        data: () => store.get(caminho),
      }),
      set: async (dados, opcoes) => {
        store.set(
          caminho,
          opcoes?.merge
            ? { ...(store.get(caminho) || {}), ...dados }
            : { ...dados },
        );
      },
      delete: async () => {
        store.delete(caminho);
      },
      collection: sub => colecao(`${caminho}/${sub}`),
    };
  }

  function colecao(caminho) {
    const consulta = {
      orderBy: () => consulta,
      limit: () => consulta,
      where: (campo, _operador, valor) => {
        filtros.set(caminho, [campo, valor]);
        return consulta;
      },
      get: async () => {
        const filtro = filtros.get(caminho);
        return {
          docs: [...store.keys()]
            .filter(chave => {
              if (!chave.startsWith(`${caminho}/`)) {
                return false;
              }
              const resto = chave.slice(caminho.length + 1);
              if (resto.includes('/')) {
                return false;
              }
              if (!filtro) {
                return true;
              }
              return store.get(chave)?.[filtro[0]] === filtro[1];
            })
            .map(chave => ({
              id: chave.slice(caminho.length + 1),
              exists: true,
              data: () => store.get(chave),
            })),
        };
      },
    };
    return {
      ...consulta,
      doc: id => documento(`${caminho}/${id}`),
    };
  }

  return {
    store,
    firestore: () => ({
      collection: nome => colecao(nome),
    }),
  };
}

function criarAuthFake() {
  const usuario = {
    uid: 'u1',
    email: 'marcus@exemplo.com',
    displayName: '',
    updateProfile: jest.fn(async perfil => {
      usuario.displayName = perfil.displayName;
    }),
    updateEmail: jest.fn(async email => {
      usuario.email = email;
    }),
    updatePassword: jest.fn(async () => {}),
    reauthenticateWithCredential: jest.fn(async credencial => {
      if (credencial.senha !== '123456') {
        const erro = new Error('Senha incorreta.');
        erro.code = 'auth/wrong-password';
        throw erro;
      }
    }),
    delete: jest.fn(async () => {}),
  };
  const instancia = {
    currentUser: usuario,
    signOut: jest.fn(async () => {}),
  };
  return { usuario, instancia };
}

function conectar(fake, auth) {
  configurarFirebase({
    auth: () => auth.instancia,
    firestore: fake.firestore,
    provedorEmail: {
      credential: (email, senha) => ({ providerId: 'password', email, senha }),
    },
  });
  configurarUsuarioFirebase(auth.usuario);
}

async function preparar() {
  const fake = criarFirestoreFake();
  const auth = criarAuthFake();
  await AsyncStorage.clear();
  limparCachePerfil();
  redefinirFirebase();
  conectar(fake, auth);
  return { fake, auth };
}

afterEach(() => {
  limparCachePerfil();
  redefinirFirebase();
  jest.clearAllMocks();
});

describe('perfil do usuário no Firebase', () => {
  test('cria o perfil padrão com o prefixo do e-mail e salva nome e foto', async () => {
    const { fake, auth } = await preparar();
    const semana = chaveDaSemana();
    fake.store.set(`rankingDesafios/${semana}/jogadores/u1`, {
      uid: 'u1',
      nome: 'Personagem Antigo',
      turnos: 3,
      pontos: 3,
    });

    const inicial = await obterPerfil({ atualizar: true });
    expect(inicial).toMatchObject({
      uid: 'u1',
      nome: 'marcus',
      foto: '',
    });
    expect(fake.store.get('users/u1')).toMatchObject({ nome: 'marcus' });

    const resultado = await atualizarPerfil({
      nome: 'Marcus V',
      foto: 'data:image/jpeg;base64,AAAA',
    });
    expect(resultado.ok).toBe(true);
    expect(auth.usuario.updateProfile).toHaveBeenCalledWith({
      displayName: 'Marcus V',
    });
    expect(fake.store.get('users/u1')).toMatchObject({
      nome: 'Marcus V',
      foto: 'data:image/jpeg;base64,AAAA',
    });
    expect(
      fake.store.get(`rankingDesafios/${semana}/jogadores/u1`),
    ).toMatchObject({
      nome: 'Marcus V',
      foto: 'data:image/jpeg;base64,AAAA',
    });
  });

  test('recusa nome curto e foto fora do formato ou grande demais', async () => {
    await preparar();
    expect((await atualizarPerfil({ nome: 'A' })).motivo).toBe('nome');
    expect((await atualizarPerfil({ foto: 'http://exemplo/x.png' })).motivo).toBe(
      'foto',
    );
    const gigante = `data:image/jpeg;base64,${'a'.repeat(100001)}`;
    expect((await atualizarPerfil({ foto: gigante })).motivo).toBe('foto');
  });

  test('escolher foto converte a imagem para data URI e recusa imagem grande', async () => {
    const picker = require('react-native-image-picker');
    picker.launchImageLibrary.mockResolvedValueOnce({ didCancel: true });
    expect(await escolherFotoDoPerfil()).toEqual({
      ok: false,
      cancelado: true,
    });

    picker.launchImageLibrary.mockResolvedValueOnce({
      assets: [{ base64: 'AAAA', type: 'image/png' }],
    });
    expect(await escolherFotoDoPerfil()).toEqual({
      ok: true,
      foto: 'data:image/png;base64,AAAA',
    });

    picker.launchImageLibrary.mockResolvedValueOnce({
      assets: [{ base64: 'a'.repeat(100001), type: 'image/jpeg' }],
    });
    expect((await escolherFotoDoPerfil()).motivo).toBe('fotoGrande');
  });
});

describe('gerenciamento de conta (e-mail, senha e exclusão)', () => {
  test('alterar e-mail e senha exige a senha atual correta', async () => {
    const { auth } = await preparar();

    const errada = await alterarEmail('novo@exemplo.com', 'errada');
    expect(errada.ok).toBe(false);
    expect(errada.mensagem).toMatch(/senha incorreta/i);
    expect(auth.usuario.updateEmail).not.toHaveBeenCalled();

    const email = await alterarEmail('novo@exemplo.com', '123456');
    expect(email.ok).toBe(true);
    expect(auth.usuario.updateEmail).toHaveBeenCalledWith('novo@exemplo.com');

    const fraca = await alterarSenha('123456', '123');
    expect(fraca.codigo).toBe('auth/weak-password');
    expect(auth.usuario.updatePassword).not.toHaveBeenCalled();

    const senha = await alterarSenha('123456', 'novasenha');
    expect(senha.ok).toBe(true);
    expect(auth.usuario.updatePassword).toHaveBeenCalledWith('novasenha');
  });

  test('excluir conta reautentica antes de apagar tudo, inclusive ranking e dados locais', async () => {
    const { fake, auth } = await preparar();
    const semana = chaveDaSemana();
    fake.store.set('users/u1', { nome: 'Marcus', foto: '' });
    fake.store.set('users/u1/characters/p1', { id: 'p1' });
    fake.store.set(`rankingDesafios/${semana}/jogadores/u1`, {
      uid: 'u1',
      pontos: 10,
    });
    fake.store.set('sharedStarts/s1', { ownerId: 'u1', titulo: 'Início' });
    fake.store.set('sharedStarts/s2', { ownerId: 'outro', titulo: 'Outro' });
    await AsyncStorage.setItem('@anime-ia/save-teste', '1');
    await AsyncStorage.setItem('@outra-coisa', 'fica');

    const semSenha = await excluirConta();
    expect(semSenha.ok).toBe(false);
    expect(semSenha.codigo).toBe('auth/missing-current-password');
    expect(fake.store.has('users/u1')).toBe(true);
    expect(auth.usuario.delete).not.toHaveBeenCalled();

    const errada = await excluirConta('errada');
    expect(errada.ok).toBe(false);
    expect(fake.store.has('users/u1')).toBe(true);
    expect(auth.usuario.delete).not.toHaveBeenCalled();

    const resultado = await excluirConta('123456');
    expect(resultado.ok).toBe(true);
    expect(fake.store.has('users/u1')).toBe(false);
    expect(fake.store.has('users/u1/characters/p1')).toBe(false);
    expect(
      fake.store.has(`rankingDesafios/${semana}/jogadores/u1`),
    ).toBe(false);
    expect(fake.store.has('sharedStarts/s1')).toBe(false);
    expect(fake.store.has('sharedStarts/s2')).toBe(true);
    expect(auth.usuario.delete).toHaveBeenCalled();
    expect(await AsyncStorage.getItem('@anime-ia/save-teste')).toBeNull();
    expect(await AsyncStorage.getItem('@outra-coisa')).toBe('fica');
  });
});
