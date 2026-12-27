import {
  criarMemoria,
  normalizarMemoria,
  MAX_RESUMO_HISTORIA,
  MAX_RESUMO_MEMORIA,
  MAX_FATOS_MEMORIA,
  MAX_DECISOES_MEMORIA,
  MAX_CARACTERES_FATO,
  MAX_CARACTERES_DECISAO,
} from '../engine/estado';

/**
 * Memória narrativa da campanha.
 * - mantém os últimos turnos no estado serializável (interações recentes);
 * - preserva fatos permanentes e decisões importantes em listas próprias,
 *   sem reescrever o diário nem o histórico de ações;
 * - a cada 10 turnos gera um resumo acumulado;
 * - mantém também um resumo curto da aventura para evitar histórias circulares.
 */

export const TURNOS_NO_CONTEXTO = 4;
export const TURNOS_POR_RESUMO = 10;
export const TURNOS_ARMAZENADOS = 10;
export const TURNOS_POR_RESUMO_HISTORIA = 4;
export const EVENTOS_NO_RESUMO_HISTORIA = 6;
export const ACOES_NO_RESUMO_HISTORIA = 6;

// Recorte da memória persistente enviado ao prompt. Valores altos o bastante
// para manter o começo e as consequências recentes da campanha.
export const LIMITE_FATOS_PROMPT = 24;
export const LIMITE_DECISOES_PROMPT = 12;

export { criarMemoria };

function limpar(valor, maximo) {
  return typeof valor === 'string' ? valor.trim().slice(0, maximo) : '';
}

function limparRegistro(valor, maximo) {
  return typeof valor === 'string'
    ? valor.trim().replace(/\s+/g, ' ').slice(0, maximo)
    : '';
}

function compactarResumo(resumo, limite) {
  if (resumo.length <= limite) {
    return resumo;
  }

  // Preserva o começo (origem da história) e o fim (situação atual).
  const inicio = resumo.slice(0, 600);
  const fim = resumo.slice(-(limite - inicio.length - 5));
  return `${inicio} [...] ${fim}`.slice(0, limite);
}

function gerarResumoAcumulado(memoria, ultimoNumero) {
  const trechos = memoria.turnos
    .slice(-TURNOS_POR_RESUMO)
    .map(turno => `T${turno.numero}: ${turno.acao} -> ${turno.narrativa}`)
    .join(' | ');

  const inicio = Math.max(1, ultimoNumero - memoria.turnos.length + 1);
  const anterior = memoria.resumo ? `${memoria.resumo} ` : '';
  const resumo = `${anterior}Turnos ${inicio}-${ultimoNumero}: ${trechos}`
    .replace(/\s+/g, ' ')
    .trim();

  return compactarResumo(resumo, MAX_RESUMO_MEMORIA);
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

function adicionarUnico(lista, valor, maximo, maxChars) {
  const base = Array.isArray(lista) ? lista : [];
  const limpo = limparRegistro(valor, maxChars);

  if (!limpo) {
    return { lista: base, adicionado: false };
  }

  const chave = limpo.toLowerCase();
  const jaExiste = base.some(
    item => limparRegistro(item, maxChars).toLowerCase() === chave,
  );

  if (jaExiste) {
    return { lista: base, adicionado: false };
  }

  const proxima = [...base, limpo];

  if (proxima.length <= maximo) {
    return { lista: proxima, adicionado: true };
  }

  const excedente = proxima.slice(0, proxima.length - (maximo - 1));
  const compactado = limparRegistro(
    `Resumo de registros antigos: ${excedente.join(' / ')}`,
    Math.max(maxChars * 2, 600),
  );

  return {
    lista: [compactado, ...proxima.slice(-(maximo - 1))],
    adicionado: true,
  };
}

const TIPOS_QUE_NAO_VIRAM_DECISAO = new Set(['ambiente', 'legado']);

const ROTULOS_HAKI = {
  observacao: 'Observação',
  armamento: 'Armamento',
  rei: 'Rei',
};

/**
 * Registra na memória persistente apenas acontecimentos validados pelo motor.
 * O texto original do diário/histórico não é alterado: aqui só se acrescentam
 * fatos permanentes e decisões com consequência.
 */
export function registrarAcontecimentos(
  memoria,
  {
    acao = '',
    evento = null,
    alteracoes = null,
    personagens = {},
    nomesPersonagens = {},
    nomeLocal = '',
    frutaNome = '',
    segredoTitulo = '',
    termos = null,
  } = {},
) {
  const base = normalizarMemoria(memoria);
  let fatos = base.fatos;
  let decisoes = base.decisoes;

  const nomeDe = id => nomesPersonagens[id] || personagens?.[id]?.nome || id;

  const adicionarFato = texto => {
    const resultado = adicionarUnico(
      fatos,
      texto,
      MAX_FATOS_MEMORIA,
      MAX_CARACTERES_FATO,
    );
    fatos = resultado.lista;
  };

  const npcsAlterados = Array.isArray(alteracoes?.npcs)
    ? alteracoes.npcs
    : [];

  npcsAlterados.forEach(npc => {
    if (!npc?.id) {
      return;
    }

    const nome = nomeDe(npc.id);
    const estado = personagens?.[npc.id] || {};
    const motivo = limparRegistro(estado.hostilMotivo, MAX_CARACTERES_FATO);

    if (npc.vivo === false) {
      adicionarFato(`${nome} morreu nesta campanha.`);
    } else if (npc.vivo === true) {
      adicionarFato(`${nome} voltou a estar vivo nesta campanha.`);
    }

    if (npc.hostil === true) {
      adicionarFato(
        `${nome} tornou-se hostil ao jogador${motivo ? `: ${motivo}` : '.'}`,
      );
    } else if (npc.hostil === false) {
      adicionarFato(`${nome} deixou de ser hostil ao jogador.`);
    }

    if (npc.aliado === true) {
      adicionarFato(`${nome} tornou-se aliado do jogador.`);
    } else if (npc.aliado === false) {
      adicionarFato(`${nome} deixou de ser aliado do jogador.`);
    }
  });

  if (alteracoes?.localAtual && nomeLocal) {
    adicionarFato(`O jogador chegou a ${nomeLocal}.`);
  }

  if (alteracoes?.frutaComida && frutaNome) {
    const termoPoder = termos?.fruta || 'Fruta';
    adicionarFato(
      `O jogador obteve ${frutaNome} (${termoPoder.toLowerCase()}) e não pode acumular outra.`,
    );
  }

  if (alteracoes?.segredoRevelado && segredoTitulo) {
    adicionarFato(`Segredo revelado nesta campanha: ${segredoTitulo}.`);
  }

  const rotulosEnergia = {
    ...ROTULOS_HAKI,
    ...((termos && termos.hakiTipos) || {}),
  };
  const termoEnergia = termos?.haki || 'Haki';
  Object.entries(alteracoes?.haki || {}).forEach(([chave, nivel]) => {
    if (Number.isFinite(Number(nivel))) {
      adicionarFato(
        `O jogador evoluiu ${termoEnergia} — ${
          rotulosEnergia[chave] || chave
        } para o nível ${nivel}.`,
      );
    }
  });

  // Eventos comuns ficam no diário e nas decisões; a memória permanente só
  // recebe fatos de estado verificáveis, sem transformar a narrativa em fato.
  const acaoLimpa = limparRegistro(acao, MAX_CARACTERES_DECISAO);
  const consequencia = limparRegistro(
    evento?.resumo,
    MAX_CARACTERES_DECISAO,
  );

  if (
    acaoLimpa &&
    consequencia &&
    !TIPOS_QUE_NAO_VIRAM_DECISAO.has(evento?.tipo) &&
    base.totalTurnos > 0
  ) {
    const resultado = adicionarUnico(
      decisoes,
      `T${base.totalTurnos}: ${acaoLimpa} → ${consequencia}`,
      MAX_DECISOES_MEMORIA,
      MAX_CARACTERES_DECISAO,
    );
    decisoes = resultado.lista;
  }

  return {
    ...base,
    fatos,
    decisoes,
  };
}

export function obterContextoMemoria(memoria) {
  const normalizada = normalizarMemoria(memoria);

  return {
    totalTurnos: normalizada.totalTurnos,
    resumo: normalizada.resumo,
    fatos: normalizada.fatos,
    decisoes: normalizada.decisoes,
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
