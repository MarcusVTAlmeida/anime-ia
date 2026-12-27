/* eslint-env node */
/**
 * Compacta os mapas de personagens de uma timeline guardando só as diferenças
 * em relação ao estado base de cada personagem (vivo no local de origem).
 * O worldState de cada universo já completa o que falta com o estado base,
 * então o estado expandido nos pontos da timeline continua idêntico.
 */
function compactarTimeline(pontos, personagens) {
  const base = new Map(
    (Array.isArray(personagens) ? personagens : []).map(personagem => [
      personagem.id,
      {
        vivo: personagem.status !== 'morto',
        local: personagem.local || null,
      },
    ]),
  );

  return (Array.isArray(pontos) ? pontos : []).map(ponto => {
    const compactos = {};
    Object.entries(ponto?.personagens || {}).forEach(([id, valor]) => {
      const referencia = base.get(id);
      if (!referencia) {
        compactos[id] = valor;
        return;
      }
      const vivo =
        valor?.vivo === undefined ? referencia.vivo : Boolean(valor.vivo);
      const local =
        valor?.local === undefined
          ? vivo
            ? referencia.local
            : null
          : valor.local;
      if (vivo !== referencia.vivo) {
        compactos[id] = { vivo, local };
      } else if (local !== referencia.local) {
        compactos[id] = { local };
      }
    });
    return { ...ponto, personagens: compactos };
  });
}

module.exports = { compactarTimeline };
