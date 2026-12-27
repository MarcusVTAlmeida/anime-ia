/**
 * Regras básicas compartilhadas pelo motor: d20, modificadores, vida e testes.
 * Tudo recebe a configuração do universo; nada aqui conhece um anime específico.
 */

export function limitar(valor, minimo, maximo) {
  return Math.min(maximo, Math.max(minimo, valor));
}

export function rolarDado(lados, rng = Math.random) {
  const ladosSeguros = Math.max(2, Math.floor(Number(lados) || 20));
  const amostra = limitar(Number(rng()), 0, 0.999999);
  return Math.floor(amostra * ladosSeguros) + 1;
}

export function rolarD20(rng = Math.random) {
  return rolarDado(20, rng);
}

export function calcularModificador(valor) {
  const numero = Number(valor) || 0;
  return Math.floor((numero - 5) / 2);
}

export function calcularVidaMaxima(atributos = {}, universo = {}) {
  const config = universo.config || {};
  const criacao = config.criacao || {};
  const limites = config.limites || {};
  const vidaBase = Number(criacao.vidaBase ?? 30);
  const porResistencia = Number(criacao.vidaPorResistencia ?? 5);
  const resistencia = Number(atributos.resistencia ?? criacao.atributoMin ?? 3);
  const calculada = vidaBase + resistencia * porResistencia;
  const teto = Number(limites.vidaMaxima ?? 200);
  return Math.max(1, Math.round(Math.min(calculada, teto)));
}

export function calcularDefesa(personagem, universo = {}) {
  const config = universo.config || {};
  const base = Number(config.combate?.defesaBase ?? 10);
  const modificador = calcularModificador(personagem?.atributos?.agilidade);
  return base + modificador;
}

export function calcularPontosDisponiveis(atributos = {}, universo = {}) {
  const config = universo.config || {};
  const criacao = config.criacao || {};
  const atributoMin = Number(criacao.atributoMin ?? 3);
  const pontos = Number(criacao.pontosAtributos ?? 10);
  const gastos = Object.values(atributos).reduce(
    (total, valor) => total + (Number(valor) || 0),
    0,
  );
  const baseTotal = Object.keys(atributos).length * atributoMin;
  return pontos - (gastos - baseTotal);
}

export function rolarTeste({
  valorAtributo,
  dificuldade = 10,
  rng = Math.random,
} = {}) {
  const rolagem = rolarD20(rng);
  const modificador = calcularModificador(valorAtributo);
  const total = rolagem + modificador;
  return {
    rolagem,
    modificador,
    total,
    dificuldade,
    sucesso: total >= dificuldade,
  };
}

export function gerarId(prefixo = 'id') {
  const tempo = Date.now().toString(36);
  const aleatorio = Math.random().toString(36).slice(2, 8);
  return `${prefixo}-${tempo}-${aleatorio}`;
}
