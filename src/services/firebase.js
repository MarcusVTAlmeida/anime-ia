/**
 * Adaptador opcional para Firebase.
 *
 * O app NÃO importa bibliotecas Firebase diretamente. Um arquivo de bootstrap
 * local (fora do Git) injeta auth/firestore/functions quando a configuração
 * nativa existir. Sem injeção, o app permanece em modo local/mock.
 */

const estado = {
  auth: null,
  firestore: null,
  functions: null,
  usuario: null,
};

export function configurarFirebase(modulos = {}) {
  if (Object.prototype.hasOwnProperty.call(modulos, 'auth')) {
    estado.auth = modulos.auth || null;
  }
  if (Object.prototype.hasOwnProperty.call(modulos, 'firestore')) {
    estado.firestore = modulos.firestore || null;
  }
  if (Object.prototype.hasOwnProperty.call(modulos, 'functions')) {
    estado.functions = modulos.functions || null;
  }
}

export function firebaseConfigurado() {
  return Boolean(estado.auth && estado.firestore);
}

export function funcoesDisponiveis() {
  return Boolean(estado.functions);
}

export function obterAuth() {
  return estado.auth;
}

export function obterFirestore() {
  return estado.firestore;
}

export function obterFunctions() {
  return estado.functions;
}

export function obterUsuarioFirebase() {
  return estado.usuario;
}

export function configurarUsuarioFirebase(usuario) {
  estado.usuario = usuario || null;
}

export function observarUsuarioFirebase(callback) {
  callback(estado.usuario);
  return () => {};
}

export function redefinirFirebase() {
  estado.auth = null;
  estado.firestore = null;
  estado.functions = null;
  estado.usuario = null;
}
