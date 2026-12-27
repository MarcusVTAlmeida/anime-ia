/**
 * Agrupa o histórico narrativo em capítulos de tamanho fixo.
 * O diário continua completo; os capítulos são só o índice da jornada.
 */

export const TAMANHO_CAPITULO = 5;

export function montarCapitulos(historico, tamanho = TAMANHO_CAPITULO) {
  const turnos = Array.isArray(historico) ? historico : [];
  const passo = Math.max(1, Number(tamanho) || TAMANHO_CAPITULO);
  const capitulos = [];

  for (let indice = 0; indice < turnos.length; indice += passo) {
    const bloco = turnos.slice(indice, indice + passo);
    if (!bloco.length) {
      continue;
    }

    const acoes = bloco
      .map(turno => String(turno?.acao || '').replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    const primeiro = bloco[0];
    const ultimo = bloco[bloco.length - 1];

    capitulos.push({
      numero: capitulos.length + 1,
      inicio: Number(primeiro?.numero) || indice + 1,
      fim: Number(ultimo?.numero) || indice + bloco.length,
      titulo: (acoes[0] || 'O mar continua').slice(0, 80),
      resumo: acoes.slice(0, 4).join(' · ').slice(0, 320),
    });
  }

  return capitulos;
}
