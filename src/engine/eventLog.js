/**
 * Formato e utilitários do histórico de eventos da campanha.
 *
 * Saves antigos guardavam apenas strings. Aqui os dois formatos são aceitos e
 * convertidos para o mesmo objeto, sem apagar o conteúdo anterior.
 */

export const MAX_CARACTERES_EVENTO = 400;
export const MAX_PERSONAGENS_EVENTO = 8;
export const TIPOS_EVENTO = [
  'inicial',
  'jogador',
  'combate',
  'social',
  'investigacao',
  'viagem',
  'fruta',
  'poder',
  'morte',
  'procedural',
  'ambiente',
  'oportunidade',
  'encontro',
  'conflito',
  'consequencia',
  'legado',
  'outro',
];
export const ORIGENS_EVENTO = [
  'inicial',
  'jogador',
  'procedural',
  'consequencia',
  'legado',
];

function texto(valor, maximo) {
  if (typeof valor !== 'string') {
    return '';
  }
  return valor.trim().replace(/\s+/g, ' ').slice(0, maximo);
}

function numeroInteiro(valor, padrao = 0) {
  const numero = Number(valor);
  return Number.isFinite(numero) ? Math.round(numero) : padrao;
}

export function normalizarTipoEvento(valor) {
  const tipo = texto(valor, 40).toLowerCase();
  return TIPOS_EVENTO.includes(tipo) ? tipo : 'outro';
}

export function normalizarOrigemEvento(valor, padrao = 'jogador') {
  const origem = texto(valor, 20).toLowerCase();
  return ORIGENS_EVENTO.includes(origem) ? origem : padrao;
}

export function normalizarEvento(evento, indice = 0) {
  if (typeof evento === 'string') {
    const resumo = texto(evento, MAX_CARACTERES_EVENTO);
    if (!resumo) {
      return null;
    }
    return {
      id: `legado-${indice + 1}`,
      ordem: indice + 1,
      tipo: 'legado',
      resumo,
      personagens: [],
      causaId: null,
      origem: 'legado',
      local: null,
      em: null,
    };
  }

  if (!evento || typeof evento !== 'object' || Array.isArray(evento)) {
    return null;
  }

  const resumo = texto(evento.resumo ?? evento.texto, MAX_CARACTERES_EVENTO);
  if (!resumo) {
    return null;
  }

  const personagens = Array.isArray(evento.personagens)
    ? Array.from(
        new Set(
          evento.personagens
            .map(id => texto(id, 80))
            .filter(Boolean)
            .slice(0, MAX_PERSONAGENS_EVENTO),
        ),
      )
    : [];

  const ordem = Math.max(1, numeroInteiro(evento.ordem, indice + 1));

  return {
    id: texto(evento.id, 80) || `evt-${ordem}`,
    ordem,
    tipo: normalizarTipoEvento(evento.tipo),
    resumo,
    personagens,
    causaId: texto(evento.causaId, 80) || null,
    origem: normalizarOrigemEvento(evento.origem, 'legado'),
    local: texto(evento.local, 80) || null,
    em: texto(evento.em, 40) || null,
  };
}

export function normalizarEventos(eventos) {
  if (!Array.isArray(eventos)) {
    return [];
  }

  const vistos = new Set();

  return eventos
    .slice(-200)
    .map((evento, indice) => normalizarEvento(evento, indice))
    .filter(Boolean)
    .map((evento, indice) => {
      let id = evento.id;
      let sufixo = 2;
      while (vistos.has(id)) {
        id = `${evento.id}-${sufixo}`;
        sufixo += 1;
      }
      vistos.add(id);
      return {
        ...evento,
        id,
        ordem: evento.ordem || indice + 1,
      };
    });
}

export function resumoDoEvento(evento) {
  const normalizado = normalizarEvento(evento);
  return normalizado ? normalizado.resumo : '';
}

export function eventoEquivalente(a, b) {
  const primeiro = normalizarEvento(a);
  const segundo = normalizarEvento(b);

  if (!primeiro || !segundo) {
    return false;
  }

  return (
    primeiro.resumo.toLowerCase() === segundo.resumo.toLowerCase() &&
    primeiro.tipo === segundo.tipo
  );
}

export function eventoRepetido(anterior, novo) {
  const primeiro = normalizarEvento(anterior);
  const segundo = normalizarEvento(novo);

  if (!primeiro || !segundo) {
    return false;
  }

  return (
    primeiro.resumo.toLowerCase() === segundo.resumo.toLowerCase() &&
    primeiro.tipo === segundo.tipo &&
    (primeiro.local || null) === (segundo.local || null)
  );
}

export function temEventoEquivalente(eventos, novoEvento, janela = 5) {
  if (!Array.isArray(eventos) || eventos.length === 0) {
    return false;
  }

  return eventos
    .slice(-Math.max(1, janela))
    .some(evento => eventoEquivalente(evento, novoEvento));
}
