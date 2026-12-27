import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Acesso rápido: lembra que o jogador escolheu entrar sem passar pela tela de
 * login de novo. Não é uma conta: serve para abrir direto no universo e manter
 * o fluxo de quem joga só localmente.
 */

const CHAVE = '@anime-ia/acesso-rapido';

export async function ativarAcessoRapido() {
  try {
    await AsyncStorage.setItem(CHAVE, '1');
  } catch {
    // Se o armazenamento falhar, o app segue mostrando o login.
  }
}

export async function desativarAcessoRapido() {
  try {
    await AsyncStorage.removeItem(CHAVE);
  } catch {
    // Nada a fazer além de manter o login na próxima abertura.
  }
}

export async function acessoRapidoAtivo() {
  try {
    return (await AsyncStorage.getItem(CHAVE)) === '1';
  } catch {
    return false;
  }
}
