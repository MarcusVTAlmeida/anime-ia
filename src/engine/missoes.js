import { concederRecompensa } from './estado';

/**
 * Conclui missões pendentes indicadas pelo turno (normalmente a IA sinaliza
 * `mundo.missoesConcluidas` com os ids exatos). Cada missão rende 25 XP mais
 * a moeda descrita no campo `recompensa`.
 */
export function concluirMissoes({
  campanha,
  personagem,
  ids = [],
  universo,
  agora = Date.now(),
} = {}) {
  const missoes = Array.isArray(campanha?.missoes) ? campanha.missoes : [];
  const pendentes = new Map(
    missoes
      .filter(item => item && item.status !== 'concluida')
      .map(item => [item.id, item]),
  );
  const pedidos = [...new Set(Array.isArray(ids) ? ids : [])]
    .map(id => String(id || '').trim())
    .filter(id => pendentes.has(id));

  if (!pedidos.length || !personagem) {
    return {
      alterado: false,
      campanha,
      personagem,
      concluidas: [],
      subiuNivel: false,
      recompensa: null,
    };
  }

  let atual = personagem;
  let subiuNivel = false;
  let totalXp = 0;
  let totalMoeda = 0;
  const concluidas = [];

  pedidos.forEach(id => {
    const missao = pendentes.get(id);
    const moeda = Number(String(missao.recompensa || '').replace(/[^\d]/g, ''));
    const progresso = concederRecompensa(
      atual,
      { xp: 25, moeda: Number.isFinite(moeda) ? moeda : 0 },
      universo,
      agora,
    );
    if (progresso.alterado) {
      atual = progresso.personagem;
      subiuNivel = subiuNivel || progresso.subiuNivel;
      totalXp += progresso.xpGanho;
      totalMoeda += progresso.moedaGanha;
    }
    concluidas.push({
      id: missao.id,
      titulo: missao.titulo,
      recompensa: missao.recompensa,
    });
  });

  return {
    alterado: true,
    campanha: {
      ...campanha,
      missoes: missoes.map(item =>
        pedidos.includes(item.id)
          ? { ...item, status: 'concluida' }
          : item,
      ),
    },
    personagem: atual,
    concluidas,
    subiuNivel,
    recompensa: { xp: totalXp, moeda: totalMoeda },
  };
}
