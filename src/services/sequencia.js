import AsyncStorage from '@react-native-async-storage/async-storage';
import { chaveDaSemana } from './desafioSemanal';

/**
 * Chama diária: cada dia com pelo menos um turno concluído conta como ativo.
 * A sequência é a contagem de dias consecutivos; o bônus do ranking usa os
 * dias ativos dentro da semana do desafio.
 */

const CHAVE = '@anime-ia/sequencia-diaria';
const DIAS_GUARDADOS = 14;
export const DIAS_DE_BONUS = 5;
export const BONUS_POR_DIA = 0.1;

function numero(valor) {
  const n = Number(valor);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

function doisDigitos(valor) {
  return String(valor).padStart(2, '0');
}

export function diaLocal(data = new Date()) {
  const d = data instanceof Date ? data : new Date(data);
  return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;
}

function dataDoDia(dia) {
  const [ano, mes, diaDoMes] = String(dia).split('-').map(Number);
  return new Date(ano, mes - 1, diaDoMes, 12);
}

function diaAnterior(dia) {
  const d = dataDoDia(dia);
  d.setDate(d.getDate() - 1);
  return diaLocal(d);
}

export function resumoSequencia(dados = {}, agora = new Date()) {
  const hoje = diaLocal(agora);
  const ativos = new Set(
    (Array.isArray(dados?.dias) ? dados.dias : []).filter(
      dia => typeof dia === 'string',
    ),
  );
  const jogouHoje = ativos.has(hoje);
  const mantemChama = jogouHoje || ativos.has(diaAnterior(hoje));

  let sequencia = 0;
  if (mantemChama) {
    let cursor = jogouHoje ? hoje : diaAnterior(hoje);
    while (ativos.has(cursor)) {
      sequencia += 1;
      cursor = diaAnterior(cursor);
    }
  }

  const semana = chaveDaSemana(agora);
  let diasNaSemana = 0;
  ativos.forEach(dia => {
    if (chaveDaSemana(dataDoDia(dia)) === semana) {
      diasNaSemana += 1;
    }
  });

  return {
    hoje,
    jogouHoje,
    sequencia,
    melhor: Math.max(numero(dados?.melhor), sequencia),
    diasNaSemana,
    semana,
    bonus: Math.round(Math.min(DIAS_DE_BONUS, diasNaSemana) * BONUS_POR_DIA * 100),
  };
}

async function ler() {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE);
    const dados = bruto ? JSON.parse(bruto) : null;
    return dados && typeof dados === 'object' ? dados : {};
  } catch {
    return {};
  }
}

export async function obterResumoSequencia(agora = new Date()) {
  return resumoSequencia(await ler(), agora);
}

async function registrar(agora) {
  const dados = await ler();
  const base = resumoSequencia(dados, agora);
  const dias = Array.from(
    new Set([
      ...(Array.isArray(dados.dias) ? dados.dias : []).filter(
        dia => typeof dia === 'string' && dia <= base.hoje,
      ),
      base.hoje,
    ]),
  )
    .sort()
    .slice(-DIAS_GUARDADOS);
  const atualizado = { dias, melhor: base.melhor };
  try {
    await AsyncStorage.setItem(CHAVE, JSON.stringify(atualizado));
  } catch {
    // Sem armazenamento a chama vale só para este turno.
  }
  return resumoSequencia(atualizado, agora);
}

let fila = Promise.resolve();

export function registrarDiaJogado(agora = new Date()) {
  const tarefa = fila.then(() => registrar(agora));
  fila = tarefa.catch(() => {});
  return tarefa;
}
