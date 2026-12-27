import AsyncStorage from '@react-native-async-storage/async-storage';
import { criarCampanha, criarPersonagem } from '../engine/estado';
import { obterIdiomaGlobal, traduzir } from '../i18n';
import {
  listarPersonagens,
  salvarCampanha,
  salvarPersonagem,
} from './gameStorage';

/**
 * Modos de jogo:
 * - simples (padrão): entra direto na história com um protagonista pronto;
 * - rpg: abre o fluxo completo de criação e personalização do personagem.
 */

export const MODO_SIMPLES = 'simples';
export const MODO_RPG = 'rpg';
export const MODO_PADRAO = MODO_SIMPLES;

const CHAVE = '@anime-ia/modo-jogo';

let modoLocal = MODO_PADRAO;

function normalizarModo(valor) {
  return valor === MODO_RPG ? MODO_RPG : MODO_SIMPLES;
}

export function obterModoJogoLocal() {
  return modoLocal;
}

export async function carregarModoJogo() {
  try {
    const salvo = await AsyncStorage.getItem(CHAVE);
    modoLocal = normalizarModo(salvo || MODO_PADRAO);
  } catch {
    modoLocal = MODO_PADRAO;
  }
  return modoLocal;
}

export async function definirModoJogo(valor) {
  modoLocal = normalizarModo(valor);
  try {
    await AsyncStorage.setItem(CHAVE, modoLocal);
  } catch {
    // Mantém o modo só nesta sessão se o armazenamento falhar.
  }
  return modoLocal;
}

export function atributosEquilibrados(config) {
  const definicoes = Array.isArray(config?.atributos) ? config.atributos : [];
  const minimo = Number(config?.criacao?.atributoMin ?? 1);
  const maximo = Number(config?.criacao?.atributoMax ?? minimo);
  const atributos = {};
  definicoes.forEach(item => {
    if (item?.chave) {
      atributos[item.chave] = minimo;
    }
  });

  let restantes = Math.max(0, Number(config?.criacao?.pontosAtributos) || 0);
  let indice = 0;
  let seguranca = 0;
  while (restantes > 0 && definicoes.length && seguranca < 1000) {
    const item = definicoes[indice % definicoes.length];
    if (item?.chave && atributos[item.chave] < maximo) {
      atributos[item.chave] += 1;
      restantes -= 1;
    }
    indice += 1;
    seguranca += 1;
  }
  return atributos;
}

/**
 * Cria e salva uma aventura de entrada rápida (Modo Simples).
 * Usa o primeiro estilo de luta do universo, atributos equilibrados e,
 * quando fornecido, o início compartilhado (ex.: desafio semanal).
 */
export async function criarAventuraSimples({
  universo,
  universoId,
  inicioCompartilhado = null,
  agora = Date.now(),
  nome: nomeInformadoBruto = '',
} = {}) {
  const config = universo?.config;
  const estilos = Array.isArray(config?.estilosDeLuta)
    ? config.estilosDeLuta
    : [];
  const estilo = estilos[0];

  if (!config || !estilo?.id) {
    throw new Error('Universo não está pronto para iniciar uma aventura.');
  }

  const idioma = obterIdiomaGlobal();
  const base = traduzir(idioma, 'modo.defaultName').slice(0, 30);
  let existentes = [];
  try {
    existentes = await listarPersonagens(universoId || config.id);
  } catch {
    existentes = [];
  }
  const nomesUsados = new Set(
    existentes.map(item => String(item?.nome || '').toLowerCase()),
  );
  const nomeInformado =
    typeof nomeInformadoBruto === 'string'
      ? nomeInformadoBruto.trim().replace(/\s+/g, ' ').slice(0, 30)
      : '';
  let nome = nomeInformado.length >= 2 ? nomeInformado : base;
  if (nomeInformado.length < 2 && nomesUsados.has(nome.toLowerCase())) {
    for (let numero = 2; numero <= 99; numero += 1) {
      const sufixo = ` ${numero}`;
      const candidato = `${base.slice(0, 30 - sufixo.length)}${sufixo}`;
      if (!nomesUsados.has(candidato.toLowerCase())) {
        nome = candidato;
        break;
      }
    }
  }
  const atributos = atributosEquilibrados(config);
  const personagem = criarPersonagem(
    {
      nome,
      estiloLutaId: estilo.id,
      atributos,
    },
    universo,
    agora,
  );
  const campanha = criarCampanha({
    universo,
    personagem,
    agora,
    inicio: inicioCompartilhado?.inicio || null,
    modoCriativo: false,
    objetivoCriativo: '',
  });

  await Promise.all([
    salvarPersonagem(personagem),
    salvarCampanha(campanha),
  ]);

  return {
    universoId: universoId || config.id,
    personagem,
    campanha,
  };
}
