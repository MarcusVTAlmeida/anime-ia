import { criarMemoria, normalizarMemoria } from '../engine/estado';

/**
 * Memória narrativa da campanha.
 * - mantém os últimos turnos no estado serializável;
 * - fornece um recorte curto para o prompt;
 * - a cada 10 turnos gera um resumo acumulado.
 */

export const TURNOS_NO_CONTEXTO = 6;
export const TURNOS_POR_RESUMO = 10;
export const TURNOS_ARMAZENADOS = 10;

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

export function memoriaVazia() {
  return criarMemoria();
}
