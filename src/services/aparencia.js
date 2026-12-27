import AsyncStorage from '@react-native-async-storage/async-storage';
import { definirAparenciaLocal } from '../ui/tema';

const CHAVE = '@anime-ia/aparencia';
const MODOS = ['claro', 'escuro', 'leitura'];
const ESCALAS = [0.9, 1, 1.15, 1.3];
const PADRAO = { modo: 'claro', escalaFonte: 1 };

function normalizar(prefs = {}) {
  const modo = MODOS.includes(prefs.modo) ? prefs.modo : PADRAO.modo;
  const escala = Number(prefs.escalaFonte);
  return {
    modo,
    escalaFonte: ESCALAS.includes(escala) ? escala : PADRAO.escalaFonte,
  };
}

export async function carregarAparencia() {
  let prefs = PADRAO;
  try {
    const bruto = await AsyncStorage.getItem(CHAVE);
    const dados = bruto ? JSON.parse(bruto) : {};
    prefs = normalizar(dados);
  } catch {
    prefs = PADRAO;
  }
  definirAparenciaLocal(prefs);
  return prefs;
}

export async function salvarAparencia(preferencias = {}) {
  const prefs = normalizar({ ...PADRAO, ...preferencias });
  definirAparenciaLocal(prefs);
  try {
    await AsyncStorage.setItem(CHAVE, JSON.stringify(prefs));
  } catch {
    // Mantém a aparência só nesta sessão.
  }
  return prefs;
}

export const ESCALAS_FONTE = ESCALAS;
export const MODOS_APARENCIA = MODOS;
