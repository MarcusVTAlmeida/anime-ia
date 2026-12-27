/**
 * Ganchos de abertura em formato de arco de anime.
 *
 * Cada universo define em `config.arcoInicial.ganchos` cenas de incidente
 * incitante ligadas ao objetivo central (viagem, tripulação/aliados e um
 * antagonista ou força ativa). O gerador procedural usa esses ganchos antes
 * dos templates genéricos; os templates antigos ficam apenas como fallback
 * para universos sem `arcoInicial`.
 */

function texto(valor, max = 4000) {
  return typeof valor === 'string'
    ? valor.trim().replace(/\s+/g, ' ').slice(0, max)
    : '';
}

function listaTextos(valor, max = 500) {
  if (!Array.isArray(valor)) {
    return [];
  }
  return valor.map(item => texto(item, max)).filter(Boolean);
}

function listaIds(valor) {
  if (!Array.isArray(valor)) {
    return [];
  }
  return valor
    .map(item => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);
}

/**
 * Devolve os ganchos de arco válidos do universo, no formato aceito pelo
 * gerador de início (o mesmo de uma "situação" procedural).
 */
export function obterGanchosArco(universo) {
  const bruto = universo?.config?.arcoInicial?.ganchos;
  if (!Array.isArray(bruto)) {
    return [];
  }

  return bruto
    .map((item, indice) => {
      const id = texto(item?.id, 48) || `arco-${indice + 1}`;
      const titulo = texto(item?.titulo, 120);
      const aberturas = listaTextos(item?.aberturas, 900);
      const problemas = listaTextos(item?.problemas, 400);
      const objetivos = listaTextos(item?.objetivos, 400);
      const escolhas = listaTextos(item?.escolhas, 240);
      const vinculos = listaIds(item?.vinculos);

      if (
        !titulo ||
        !aberturas.length ||
        !problemas.length ||
        !objetivos.length ||
        escolhas.length < 2
      ) {
        return null;
      }

      return {
        id,
        titulo,
        aberturas,
        problemas,
        objetivos,
        escolhas,
        vinculos,
        arco: true,
      };
    })
    .filter(Boolean);
}

export function normalizarArcoInicial(universo) {
  const bruto = universo?.config?.arcoInicial;
  return {
    antagonista: texto(bruto?.antagonista, 300),
    ganchos: obterGanchosArco(universo),
  };
}
