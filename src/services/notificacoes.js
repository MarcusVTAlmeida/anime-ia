import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Central de notificações dentro do app (sino na Home).
 * Tudo fica no aparelho; notificações do sistema (fora do app) dependem de
 * módulo nativo e rebuild.
 */

const CHAVE = '@anime-ia/notificacoes';
const CHAVE_DESAFIO_VISTO = '@anime-ia/desafio-visto';
const MAX_ITENS = 30;

async function ler() {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE);
    const lista = bruto ? JSON.parse(bruto) : [];
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

async function gravar(lista) {
  try {
    await AsyncStorage.setItem(
      CHAVE,
      JSON.stringify((Array.isArray(lista) ? lista : []).slice(0, MAX_ITENS)),
    );
  } catch {
    // Sino é opcional; não bloqueia o jogo.
  }
}

export async function listarNotificacoes() {
  return ler();
}

export async function adicionarNotificacao({
  id,
  titulo,
  texto,
  tipo = 'info',
} = {}) {
  const chave = String(id || `${Date.now()}`).slice(0, 80);
  const atuais = await ler();
  if (atuais.some(item => item?.id === chave)) {
    return atuais;
  }

  const item = {
    id: chave,
    titulo: String(titulo || 'Aviso').slice(0, 80),
    texto: String(texto || '').slice(0, 240),
    tipo,
    lida: false,
    criadoEm: new Date().toISOString(),
  };
  const proxima = [item, ...atuais];
  await gravar(proxima);
  return proxima;
}

export async function marcarNotificacoesLidas() {
  const atuais = await ler();
  const proxima = atuais.map(item => ({ ...item, lida: true }));
  await gravar(proxima);
  return proxima;
}

export async function contarNotificacoesNaoLidas() {
  const atuais = await ler();
  return atuais.filter(item => !item?.lida).length;
}

/**
 * Ao abrir o app numa semana nova, cria uma notificação de "novo desafio".
 * Só dispara uma vez por semana.
 */
export async function verificarNovoDesafio(semana, texto) {
  if (!semana) {
    return false;
  }
  try {
    const visto = await AsyncStorage.getItem(CHAVE_DESAFIO_VISTO);
    if (visto === semana) {
      return false;
    }
    await AsyncStorage.setItem(CHAVE_DESAFIO_VISTO, semana);
  } catch {
    return false;
  }

  await adicionarNotificacao({
    id: `desafio-${semana}`,
    titulo: 'Novo desafio da semana',
    texto: texto || `A semana ${semana} começou. Um novo início está disponível.`,
    tipo: 'desafio',
  });
  return true;
}
