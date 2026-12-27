import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  configurarUsuarioFirebase,
  firebaseConfigurado,
  obterAuth,
  obterFirestore,
  obterProvedorEmail,
  obterUsuarioFirebase,
} from './firebase';
import {
  processarPendencias,
  sincronizarAposLogin,
} from './firebaseSync';
import {
  carregarCampanha,
  listarPersonagens,
  salvarCampanha,
  salvarPersonagem,
} from './gameStorage';
import { carregarMundo, salvarMundo } from './worldStorage';
import { listarUniversos } from '../universes';
import { limparCachePerfil, obterPerfil } from './perfil';
import { desativarAcessoRapido } from './acessoRapido';
import { chaveDaSemana } from './desafioSemanal';

/**
 * Autenticação por e-mail/senha.
 *
 * O adaptador Firebase é injetado em src/services/firebase.js por um bootstrap
 * local. Sem Firebase configurado, a tela de login oferece o modo local.
 */

const MENSAGENS_ERRO = {
  'auth/invalid-email': 'E-mail inválido.',
  'auth/missing-email': 'Informe um e-mail.',
  'auth/missing-password': 'Informe uma senha.',
  'auth/user-not-found': 'Conta não encontrada para este e-mail.',
  'auth/wrong-password': 'Senha incorreta.',
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/email-already-in-use': 'Este e-mail já possui uma conta.',
  'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
  'auth/network-request-failed': 'Sem conexão. Verifique sua internet e tente novamente.',
  'auth/unavailable':
    'Serviço de autenticação indisponível. Verifique sua conexão e tente novamente.',
  'auth/timeout': 'A conexão demorou para responder. Tente novamente.',
  'auth/too-many-requests': 'Muitas tentativas. Aguarde um pouco e tente de novo.',
  'auth/operation-not-allowed':
    'O login por e-mail ainda não está disponível.',
  'auth/configuration-not-found':
    'A conta online ainda não está disponível neste aparelho.',
  'auth/requires-recent-login':
    'Por segurança, confirme sua senha atual para continuar.',
  'auth/invalid-password': 'Senha atual incorreta.',
  'auth/missing-current-password': 'Informe sua senha atual.',
};

const CHAVE_DONO_LOCAL = '@anime-ia/firebase/dono-local';

let unsubscribeAuth = null;
let appStateSubscription = null;
let sincronizando = false;

async function prepararCacheDoUsuario(uidUsuario) {
  if (!uidUsuario) {
    return false;
  }

  const dono = await AsyncStorage.getItem(CHAVE_DONO_LOCAL);

  if (dono && dono !== uidUsuario) {
    const chaves = await AsyncStorage.getAllKeys();
    const locais = chaves.filter(chave => chave.startsWith('@anime-ia/'));
    if (locais.length) {
      await AsyncStorage.multiRemove(locais);
    }
  }

  await AsyncStorage.setItem(CHAVE_DONO_LOCAL, uidUsuario);
  return true;
}

export function authDisponivel() {
  return firebaseConfigurado();
}

export function usuarioAtual() {
  return obterUsuarioFirebase();
}

export function mensagemErroAuth(erro) {
  const codigo = erro?.code || '';
  return (
    MENSAGENS_ERRO[codigo] ||
    erro?.message ||
    'Não foi possível concluir a autenticação.'
  );
}

function retornoErro(erro) {
  return {
    ok: false,
    codigo: erro?.code || 'auth/desconhecido',
    mensagem: mensagemErroAuth(erro),
  };
}

async function coletarDadosLocais() {
  const personagens = [];
  const campanhas = [];
  const mundos = [];

  for (const universo of listarUniversos()) {
    const lista = await listarPersonagens(universo.id);

    for (const personagem of lista) {
      personagens.push(personagem);
      const campanha = await carregarCampanha(personagem.id);
      if (campanha) {
        campanhas.push(campanha);
      }
      const mundo = await carregarMundo(universo.id, personagem.id);
      if (mundo) {
        mundos.push({
          ...mundo,
          universoId: universo.id,
          personagemId: personagem.id,
        });
      }
    }
  }

  return { personagens, campanhas, mundos };
}

async function sincronizarConta() {
  if (!authDisponivel() || !obterUsuarioFirebase() || sincronizando) {
    return;
  }

  sincronizando = true;

  try {
    const usuario = obterUsuarioFirebase();
    await prepararCacheDoUsuario(usuario?.uid);
    try {
      await obterPerfil({ atualizar: true });
    } catch {
      // Perfil online é opcional para o turno continuar.
    }
    await processarPendencias();
    const locais = await coletarDadosLocais();
    const remotos = await sincronizarAposLogin(locais);

    for (const personagem of remotos.personagens) {
      await salvarPersonagem(personagem);
    }
    for (const campanha of remotos.campanhas) {
      await salvarCampanha(campanha);
    }
    for (const mundo of remotos.mundos) {
      if (mundo.universoId && mundo.personagemId) {
        await salvarMundo(mundo.universoId, mundo.personagemId, mundo);
      }
    }
  } catch (erro) {
    console.warn('[Firebase] Sincronização adiada:', erro?.message || erro);
  } finally {
    sincronizando = false;
  }
}

export function observarSessao(callback) {
  if (!authDisponivel()) {
    configurarUsuarioFirebase(null);
    callback?.(null);
    return () => {};
  }

  try {
    const auth = obterAuth();
    const instancia = auth();

    if (typeof instancia.onAuthStateChanged !== 'function') {
      callback?.(instancia.currentUser || null);
      return () => {};
    }

    return instancia.onAuthStateChanged(usuario => {
      configurarUsuarioFirebase(usuario);
      callback?.(usuario);
      if (usuario) {
        sincronizarConta();
      }
    });
  } catch (erro) {
    // Falha de Firebase/rede na abertura: mantém o modo local funcionando.
    console.warn(
      '[Firebase] Autenticação indisponível; seguindo em modo local.',
    );
    configurarUsuarioFirebase(null);
    callback?.(null);
    return () => {};
  }
}

export function inicializarAuth(callback) {
  if (unsubscribeAuth) {
    return () => {};
  }

  try {
    unsubscribeAuth = observarSessao(callback);

    if (authDisponivel() && AppState?.addEventListener) {
      appStateSubscription = AppState.addEventListener('change', estado => {
        if (estado === 'active') {
          sincronizarConta();
        }
      });
    }
  } catch (erro) {
    console.warn('[Firebase] Inicialização do login falhou; modo local ativo.');
    callback?.(null);
  }

  return () => {
    if (typeof unsubscribeAuth === 'function') {
      unsubscribeAuth();
    }
    unsubscribeAuth = null;
    if (appStateSubscription?.remove) {
      appStateSubscription.remove();
    }
    appStateSubscription = null;
  };
}

export async function entrar(email, senha) {
  if (!authDisponivel()) {
    return {
      ok: false,
      codigo: 'firebase/nao-configurado',
      mensagem:
        'A conta online ainda não está disponível aqui. Continue no modo local.',
    };
  }

  try {
    const auth = obterAuth();
    await auth().signInWithEmailAndPassword(
      String(email || '').trim(),
      String(senha || ''),
    );
    return { ok: true };
  } catch (erro) {
    return retornoErro(erro);
  }
}

export async function criarConta(email, senha) {
  if (!authDisponivel()) {
    return {
      ok: false,
      codigo: 'firebase/nao-configurado',
      mensagem:
        'A conta online ainda não está disponível aqui. Continue no modo local.',
    };
  }

  try {
    const auth = obterAuth();
    await auth().createUserWithEmailAndPassword(
      String(email || '').trim(),
      String(senha || ''),
    );
    return { ok: true };
  } catch (erro) {
    return retornoErro(erro);
  }
}

export async function sair() {
  if (!authDisponivel()) {
    return { ok: true, modoLocal: true };
  }

  try {
    await obterAuth()().signOut();
    configurarUsuarioFirebase(null);
    limparCachePerfil();
    return { ok: true };
  } catch (erro) {
    return retornoErro(erro);
  }
}

function instanciaAuth() {
  try {
    const auth = obterAuth();
    return typeof auth === 'function' ? auth() : auth;
  } catch {
    return null;
  }
}

function usuarioConectado() {
  return instanciaAuth()?.currentUser || obterUsuarioFirebase() || null;
}

async function reautenticarComSenha(usuario, senhaAtual) {
  if (!String(senhaAtual || '')) {
    const erro = new Error('Informe sua senha atual.');
    erro.code = 'auth/missing-current-password';
    throw erro;
  }
  const provedor = obterProvedorEmail();
  if (
    !provedor?.credential ||
    typeof usuario?.reauthenticateWithCredential !== 'function'
  ) {
    const erro = new Error('Reautenticação indisponível.');
    erro.code = 'auth/requires-recent-login';
    throw erro;
  }
  const credencial = provedor.credential(usuario.email, String(senhaAtual));
  await usuario.reauthenticateWithCredential(credencial);
}

function retornoRecente(erro) {
  if (
    String(erro?.code || '').includes('requires-recent-login') ||
    erro?.code === 'auth/requires-recent-login'
  ) {
    return {
      ok: false,
      requerLoginRecente: true,
      codigo: 'auth/requires-recent-login',
      mensagem: MENSAGENS_ERRO['auth/requires-recent-login'],
    };
  }
  return null;
}

export async function alterarEmail(novoEmail, senhaAtual) {
  if (!authDisponivel()) {
    return {
      ok: false,
      codigo: 'firebase/nao-configurado',
      mensagem:
        'A conta online ainda não está disponível aqui. Continue no modo local.',
    };
  }
  const email = String(novoEmail || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      ok: false,
      codigo: 'auth/invalid-email',
      mensagem: MENSAGENS_ERRO['auth/invalid-email'],
    };
  }
  try {
    const usuario = usuarioConectado();
    if (!usuario?.uid) {
      return { ok: false, mensagem: 'Nenhuma conta conectada.' };
    }
    await reautenticarComSenha(usuario, senhaAtual);
    if (typeof usuario.updateEmail !== 'function') {
      const erro = new Error('Atualização de e-mail indisponível.');
      erro.code = 'auth/unavailable';
      throw erro;
    }
    await usuario.updateEmail(email);
    return { ok: true, email };
  } catch (erro) {
    return retornoRecente(erro) || retornoErro(erro);
  }
}

export async function alterarSenha(senhaAtual, novaSenha) {
  if (!authDisponivel()) {
    return {
      ok: false,
      codigo: 'firebase/nao-configurado',
      mensagem:
        'A conta online ainda não está disponível aqui. Continue no modo local.',
    };
  }
  const nova = String(novaSenha || '');
  if (nova.length < 6) {
    return {
      ok: false,
      codigo: 'auth/weak-password',
      mensagem: MENSAGENS_ERRO['auth/weak-password'],
    };
  }
  try {
    const usuario = usuarioConectado();
    if (!usuario?.uid) {
      return { ok: false, mensagem: 'Nenhuma conta conectada.' };
    }
    await reautenticarComSenha(usuario, senhaAtual);
    if (typeof usuario.updatePassword !== 'function') {
      const erro = new Error('Atualização de senha indisponível.');
      erro.code = 'auth/unavailable';
      throw erro;
    }
    await usuario.updatePassword(nova);
    return { ok: true };
  } catch (erro) {
    return retornoRecente(erro) || retornoErro(erro);
  }
}

export async function excluirConta(senhaAtual) {
  if (!authDisponivel()) {
    return {
      ok: false,
      mensagem:
        'Exclusão de conta disponível apenas com uma conta conectada.',
    };
  }

  const usuario = usuarioConectado();
  if (!usuario?.uid) {
    return { ok: false, mensagem: 'Nenhuma conta conectada.' };
  }

  try {
    // Reautentica antes de apagar qualquer dado: sem isso o Firestore poderia
    // ser limpo e a conta continuar existindo.
    await reautenticarComSenha(usuario, senhaAtual);

    const db = obterFirestore()?.();
    if (db) {
      for (const colecao of ['characters', 'campaigns', 'worlds']) {
        try {
          const snap = await db
            .collection('users')
            .doc(usuario.uid)
            .collection(colecao)
            .get();
          const docs = Array.isArray(snap?.docs) ? snap.docs : [];
          await Promise.all(
            docs.map(doc =>
              db
                .collection('users')
                .doc(usuario.uid)
                .collection(colecao)
                .doc(doc.id)
                .delete(),
            ),
          );
        } catch {
          // Segue com a exclusão do restante.
        }
      }
      try {
        await db.collection('users').doc(usuario.uid).delete();
      } catch {
        // Documento raiz pode não existir.
      }
      try {
        const snap = await db
          .collection('sharedStarts')
          .where('ownerId', '==', usuario.uid)
          .get();
        const docs = Array.isArray(snap?.docs) ? snap.docs : [];
        await Promise.all(
          docs.map(doc =>
            db.collection('sharedStarts').doc(doc.id).delete(),
          ),
        );
      } catch {
        // Inícios sem índice/regra ficam para remoção manual.
      }
      // Remove a pontuação pública das últimas semanas (temporadas guardadas).
      const semanas = new Set();
      const agora = new Date();
      for (let i = 0; i <= 8; i += 1) {
        semanas.add(
          chaveDaSemana(
            new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - i * 7, 12),
          ),
        );
      }
      for (const semana of semanas) {
        try {
          await db
            .collection('rankingDesafios')
            .doc(semana)
            .collection('jogadores')
            .doc(usuario.uid)
            .delete();
        } catch {
          // Ranking de outra semana pode não existir.
        }
      }
    }

    if (typeof usuario.delete === 'function') {
      await usuario.delete();
    }
    configurarUsuarioFirebase(null);
    limparCachePerfil();
    await desativarAcessoRapido();
    try {
      const chaves = await AsyncStorage.getAllKeys();
      const locais = (Array.isArray(chaves) ? chaves : []).filter(chave =>
        String(chave).startsWith('@anime-ia/'),
      );
      if (locais.length) {
        await Promise.all(locais.map(chave => AsyncStorage.removeItem(chave)));
      }
    } catch {
      // Sem armazenamento local para limpar.
    }
    return { ok: true };
  } catch (erro) {
    return (
      retornoRecente(erro) ||
      retornoErro(erro)
    );
  }
}

export { sincronizarConta };
