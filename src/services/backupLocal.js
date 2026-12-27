import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Exporta/importa os saves e preferências locais em JSON, sem incluir
 * credenciais internas do Firebase. Serve para backup manual de convidados
 * ou troca de aparelho.
 */

const PREFIXO = '@anime-ia/';
const BLOQUEAR = '/firebase/';

function chavePermitida(chave) {
  return (
    typeof chave === 'string' &&
    chave.startsWith(PREFIXO) &&
    !chave.includes(BLOQUEAR)
  );
}

export async function exportarBackupLocal() {
  const todas = await AsyncStorage.getAllKeys();
  const chaves = (Array.isArray(todas) ? todas : []).filter(chavePermitida);
  const dados = {};
  for (const chave of chaves) {
    const valor = await AsyncStorage.getItem(chave);
    if (typeof valor === 'string') {
      dados[chave] = valor;
    }
  }
  return JSON.stringify(
    {
      app: 'AnimeIA',
      versao: 1,
      exportadoEm: new Date().toISOString(),
      dados,
    },
    null,
    2,
  );
}

export async function importarBackupLocal(texto) {
  let pacote;
  try {
    pacote = JSON.parse(String(texto || ''));
  } catch {
    throw new Error('Backup inválido: não é um JSON.');
  }
  if (
    !pacote ||
    typeof pacote !== 'object' ||
    !pacote.dados ||
    typeof pacote.dados !== 'object' ||
    Array.isArray(pacote.dados)
  ) {
    throw new Error('Backup inválido: formato não reconhecido.');
  }
  const entradas = Object.entries(pacote.dados).filter(([chave, valor]) =>
    chavePermitida(chave) && typeof valor === 'string',
  );
  if (!entradas.length) {
    throw new Error('Backup vazio ou sem dados do AnimeIA.');
  }
  for (const [chave, valor] of entradas) {
    await AsyncStorage.setItem(chave, valor);
  }
  return entradas.length;
}
