/* eslint-env node */
/**
 * Remove campos vazios/nulos dos personagens gerados (arrays vazios, strings
 * vazias, null/undefined). O jogo já trata campos ausentes como padrão, então
 * isso reduz o bundle sem mudar o comportamento.
 */
function limparPersonagem(personagem) {
  if (!personagem || typeof personagem !== 'object') {
    return personagem;
  }
  const saida = {};
  Object.entries(personagem).forEach(([chave, valor]) => {
    if (valor === null || valor === undefined) {
      return;
    }
    if (typeof valor === 'string' && valor.trim() === '') {
      return;
    }
    if (Array.isArray(valor) && valor.length === 0) {
      return;
    }
    saida[chave] = valor;
  });
  return saida;
}

function limparPersonagens(lista) {
  return (Array.isArray(lista) ? lista : []).map(limparPersonagem);
}

module.exports = { limparPersonagem, limparPersonagens };
