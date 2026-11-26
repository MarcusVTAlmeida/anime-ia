'use strict';

/**
 * Modelos gratuitos do OpenCode Go usados pela Cloud Function.
 *
 * A ordem é a ordem de fallback. Se um modelo falhar (limite, timeout,
 * resposta vazia ou erro do provedor), o próximo é tentado.
 *
 * O `opencode/big-pickle` também é gratuito, mas pertence a outro provedor
 * (opencode, não opencode-go) e por isso não entra nesta lista.
 */
const MODELOS_GRATUITOS = Object.freeze([
  { id: 'hungerg-free', nome: 'HungerG Free' },
  { id: 'hy4-flash-free', nome: 'Hy4 Flash Free' },
  { id: 'beam-free', nome: 'Beam Free' },
  { id: 'iceman-contributor-free', nome: 'Iceman Contributor Free' },
]);

function idsGratuitos() {
  return MODELOS_GRATUITOS.map(modelo => modelo.id);
}

/**
 * Devolve a lista de fallback. Um modelo preferido só entra na frente se
 * também for gratuito; modelos pagos são ignorados de propósito.
 */
function modelosDisponiveis(preferido) {
  const escolhido = String(preferido || '').trim();
  const ids = idsGratuitos();

  if (!ids.includes(escolhido)) {
    return ids;
  }

  return [escolhido, ...ids.filter(id => id !== escolhido)];
}

/**
 * Executa uma função para cada modelo até uma funcionar.
 * `executar` recebe o id do modelo e deve devolver o resultado.
 */
async function executarComFallback(
  executar,
  modelos = idsGratuitos(),
) {
  const falhas = [];

  for (const modelo of modelos) {
    try {
      return await executar(modelo);
    } catch (erroModelo) {
      falhas.push({
        modelo,
        status: Number(erroModelo?.status) || 0,
      });
    }
  }

  const falhaFinal = new Error(
    'Nenhum modelo gratuito conseguiu responder.',
  );
  falhaFinal.falhas = falhas;
  throw falhaFinal;
}

module.exports = {
  MODELOS_GRATUITOS,
  idsGratuitos,
  modelosDisponiveis,
  executarComFallback,
};
