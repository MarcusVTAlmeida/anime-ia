import {
  criarMemoria,
  normalizarMemoria,
  MAX_RESUMO_HISTORIA,
} from '../engine/estado';

/**
 * Memória narrativa da campanha.
 * - mantém os últimos turnos no estado serializável;
 * - fornece um recorte curto para o prompt;
 * - a cada 10 turnos gera um resumo acumulado;
 * - mantém também um resumo curto da aventura para evitar histórias circulares.
 */

export const TURNOS_NO_CONTEXTO = 6;
export const TURNOS_POR_RESUMO = 10;
export const TURNOS_ARMAZENADOS = 10;
export const TURNOS_POR_RESUMO_HISTORIA = 4;
export const EVENTOS_NO_RESUMO_HISTORIA = 6;
export const ACOES_NO_RESUMO_HISTORIA = 6;

export { criarMemoria };

function limpar(valor, maximo) {
  return typeof valor === 'string' ? valor.trim().slice(0, maximo) : '';
}

function gerarResumoAcumulado(memoria, ultimoNumero) {
  const trechos = memoria.turnos
    .slice(-TURNOS_POR_RESUMO)
    .map(turno => `T${turno.numero}: ${turno.acao} -> ${turno.narrativa}`)
    .join(' | ');

  const inicio = Math.max(1, ultimoNumero - memoria.turnos.length + 1);
  const anterior = memoria.resumo ? `${memoria.resumo} ` : '';
  const resumo = `${anterior}Turnos ${inicio}-${ultimoNumero}: ${trechos}`;

  return resumo.trim().slice(-1000);
}

export function deveGerarResumo(totalTurnos) {
  return totalTurnos > 0 && totalTurnos % TURNOS_POR_RESUMO === 0;
}

export function registrarTurno(
  memoria,
  { acao, narrativa } = {},
  agora = Date.now(),
) {
  const base = normalizarMemoria(memoria);
  const numero = base.totalTurnos + 1;

  const turno = {
    numero,
    acao: limpar(acao, 300),
    narrativa: limpar(narrativa, 1200),
    em: new Date(agora).toISOString(),
  };

  const turnos = [...base.turnos, turno].slice(-TURNOS_ARMAZENADOS);
  const parcial = {
    ...base,
    turnos,
    totalTurnos: numero,
  };

  return {
    ...parcial,
    resumo: deveGerarResumo(numero)
      ? gerarResumoAcumulado(parcial, numero)
      : base.resumo,
  };
}

export function obterContextoMemoria(memoria) {
  const normalizada = normalizarMemoria(memoria);

  return {
    totalTurnos: normalizada.totalTurnos,
    resumo: normalizada.resumo,
    turnos: normalizada.turnos.slice(-TURNOS_NO_CONTEXTO),
  };
}

function textoDoEvento(evento) {
  if (!evento || typeof evento !== 'object') {
    return '';
  }
  const resumo = limpar(evento.resumo, 400);
  const local = limpar(evento.local, 80);
  return resumo ? `${resumo}${local ? ` (${local})` : ''}` : '';
}

/**
 * Atualiza o resumo curto da aventura a cada N turnos ou quando ele fica
 * grande demais. O resumo é sempre limitado a MAX_RESUMO_HISTORIA caracteres.
 */
export function atualizarResumoDaHistoria({
  resumoAtual = '',
  diario = [],
  historicoAcoes = [],
  totalTurnos = 0,
} = {}) {
  const bruto = typeof resumoAtual === 'string' ? resumoAtual.trim() : '';
  const atual = limpar(bruto, MAX_RESUMO_HISTORIA);
  const deveAtualizar =
    !atual ||
    Number(totalTurnos) % TURNOS_POR_RESUMO_HISTORIA === 0 ||
    bruto.length > MAX_RESUMO_HISTORIA;

  if (!deveAtualizar) {
    return atual;
  }

  const acoes = (Array.isArray(historicoAcoes) ? historicoAcoes : [])
    .map(acao => limpar(acao, 300))
    .filter(Boolean)
    .slice(-ACOES_NO_RESUMO_HISTORIA)
    .filter(acao => !atual.includes(acao));

  const eventos = (Array.isArray(diario) ? diario : [])
    .map(textoDoEvento)
    .filter(Boolean)
    .slice(-EVENTOS_NO_RESUMO_HISTORIA)
    .filter(evento => !atual.includes(evento));

  const partes = [];
  if (atual) {
    partes.push(atual);
  }
  if (acoes.length) {
    partes.push(`Ações recentes: ${acoes.join('; ')}.`);
  }
  if (eventos.length) {
    partes.push(`Eventos recentes: ${eventos.join('; ')}.`);
  }

  const resumo = partes.join(' ').replace(/\s+/g, ' ').trim();

  if (resumo.length <= MAX_RESUMO_HISTORIA) {
    return resumo;
  }

  const inicio = resumo.slice(0, 160);
  const fim = resumo.slice(-(MAX_RESUMO_HISTORIA - inicio.length - 3));
  return `${inicio}...${fim}`.slice(0, MAX_RESUMO_HISTORIA);
}

export function memoriaVazia() {
  return criarMemoria();
}
