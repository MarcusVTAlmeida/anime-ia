/**
 * Objetivo central das campanhas no modo normal.
 *
 * O jogador nunca vê a lista de etapas: ela é um roteiro interno para a IA
 * dosar o avanço do objetivo sem transformar as escolhas em um teste óbvio.
 * O motor garante que o caminho nunca fique impossível:
 * - o avanço é limitado a uma etapa por turno e exige um evento concreto;
 * - há um intervalo mínimo de preparação entre etapas (não é fácil);
 * - um erro pode gerar retrocesso de no máximo uma etapa, nunca abaixo do início;
 * - quando o caminho fica parado, o prompt cobra uma oportunidade concreta.
 */

export const OBJETIVO_MIN_TURNOS_POR_ETAPA = 3;
export const OBJETIVO_TURNOS_ATE_OPORTUNIDADE = 6;
export const OBJETIVO_TURNOS_CRITICOS = 12;
export const MAX_CARACTERES_MARCO_OBJETIVO = 240;
export const MAX_ETAPAS_OBJETIVO = 8;

function texto(valor, max) {
  return String(valor ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function normalizarParaBusca(valor) {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizarRequisitoConclusao(bruto) {
  const grupos = Array.isArray(bruto?.grupos)
    ? bruto.grupos
        .map(grupo =>
          (Array.isArray(grupo) ? grupo : [grupo])
            .map(termo => texto(termo, 80))
            .filter(Boolean),
        )
        .filter(grupo => grupo.length > 0)
    : [];
  if (!grupos.length) {
    return null;
  }
  return {
    descricao: texto(bruto?.descricao, 300),
    grupos,
  };
}

/**
 * Confere se o texto (marco + evento) mostra em cena todos os elementos do
 * requisito de conclusão. Cada grupo exige pelo menos um dos seus termos,
 * ignorando maiúsculas e acentos.
 */
export function requisitoConclusaoAtendido(requisito, ...textos) {
  const grupos = Array.isArray(requisito?.grupos) ? requisito.grupos : [];
  if (!grupos.length) {
    return true;
  }
  const alvo = normalizarParaBusca(
    textos.filter(Boolean).join(' '),
  );
  return grupos.every(grupo =>
    grupo.some(termo => {
      const procurado = normalizarParaBusca(termo);
      return procurado.length > 0 && alvo.includes(procurado);
    }),
  );
}

export function normalizarEtapasObjetivo(universo) {
  const bruto = universo?.config?.objetivoEtapas;
  if (!Array.isArray(bruto)) {
    return [];
  }

  return bruto
    .slice(0, MAX_ETAPAS_OBJETIVO)
    .map((etapa, indice) => ({
      id: texto(etapa?.id, 48) || `etapa-${indice + 1}`,
      titulo: texto(etapa?.titulo, 120),
      descricao: texto(etapa?.descricao, 400),
      requisitoConclusao: normalizarRequisitoConclusao(
        etapa?.requisitoConclusao,
      ),
    }))
    .filter(etapa => etapa.titulo || etapa.descricao);
}

export function normalizarProgressoObjetivo(progresso, totalEtapas = 0) {
  const total = Math.max(0, Math.floor(Number(totalEtapas) || 0));
  const etapaBruta = Math.round(Number(progresso?.etapa) || 0);
  const turnosBrutos = Math.round(Number(progresso?.turnosSemAvanco) || 0);

  return {
    etapa: Math.max(0, Math.min(total, etapaBruta)),
    turnosSemAvanco: Math.max(0, Math.min(9999, turnosBrutos)),
    ultimoMarco: texto(
      progresso?.ultimoMarco,
      MAX_CARACTERES_MARCO_OBJETIVO,
    ),
  };
}

export function avaliarProgressoObjetivo({
  progressoAtual,
  etapas = [],
  mudancasMundo = {},
  resumoEvento = '',
  objetivoCriativo = '',
  modoCriativo = false,
} = {}) {
  const lista = Array.isArray(etapas) ? etapas : [];
  const total = lista.length;
  const base = normalizarProgressoObjetivo(progressoAtual, total);
  const avisos = [];
  const mudancas =
    mudancasMundo && typeof mudancasMundo === 'object' ? mudancasMundo : {};
  const evento = texto(resumoEvento || mudancas.evento, 400);

  // Modo criativo: mantém o comportamento original (a IA decide a conclusão).
  if (modoCriativo && texto(objetivoCriativo, 300)) {
    if (mudancas.objetivoConcluido === true) {
      if (!evento) {
        avisos.push(
          'Conclusão de objetivo ignorada: nenhum evento foi descrito.',
        );
        return {
          progresso: base,
          avancou: false,
          retrocedeu: false,
          concluiu: false,
          marco: base.ultimoMarco,
          avisos,
        };
      }
      return {
        progresso: { ...base, turnosSemAvanco: 0 },
        avancou: false,
        retrocedeu: false,
        concluiu: true,
        marco: base.ultimoMarco,
        avisos,
      };
    }
    return {
      progresso: base,
      avancou: false,
      retrocedeu: false,
      concluiu: false,
      marco: base.ultimoMarco,
      avisos,
    };
  }

  if (total === 0) {
    if (mudancas.objetivoConcluido === true) {
      avisos.push(
        'Conclusão de objetivo ignorada: a campanha não tem objetivo criativo.',
      );
    }
    return {
      progresso: base,
      avancou: false,
      retrocedeu: false,
      concluiu: false,
      marco: base.ultimoMarco,
      avisos,
    };
  }

  const marco = texto(mudancas.objetivoMarco, MAX_CARACTERES_MARCO_OBJETIVO);
  const querConcluir = mudancas.objetivoConcluido === true;
  const querRetroceder = mudancas.objetivoRetrocesso === true;

  if (base.etapa >= total) {
    return {
      progresso: base,
      avancou: false,
      retrocedeu: false,
      concluiu: false,
      marco: base.ultimoMarco,
      avisos,
    };
  }

  const turnoAtual = base.turnosSemAvanco + 1;
  let etapa = base.etapa;
  let turnosSemAvanco = turnoAtual;
  let ultimoMarco = base.ultimoMarco;
  let avancou = false;
  let retrocedeu = false;
  let concluiu = false;

  if (marco) {
    if (!evento) {
      avisos.push(
        'Avanço do objetivo ignorado: nenhum evento concreto foi descrito.',
      );
    } else if (turnoAtual < OBJETIVO_MIN_TURNOS_POR_ETAPA) {
      avisos.push(
        `Avanço do objetivo adiado: o caminho ainda precisa de preparação (mínimo de ${OBJETIVO_MIN_TURNOS_POR_ETAPA} turnos entre etapas).`,
      );
    } else {
      const ehUltima = etapa === total - 1;
      const requisito = ehUltima ? lista[total - 1]?.requisitoConclusao : null;
      if (ehUltima && !querConcluir) {
        avisos.push(
          'Conclusão do objetivo ignorada: no último estágio, marque "objetivoConcluido": true junto com o marco e o evento concreto.',
        );
      } else if (
        requisito &&
        !requisitoConclusaoAtendido(requisito, marco, evento)
      ) {
        avisos.push(
          `Conclusão do objetivo ignorada: o clímax final ainda não mostrou em cena ${requisito.descricao}.`,
        );
      } else {
        avancou = true;
        etapa += 1;
        turnosSemAvanco = 0;
        ultimoMarco = marco;
        if (etapa >= total) {
          etapa = total;
          concluiu = true;
        } else if (querConcluir) {
          avisos.push(
            'A conclusão foi registrada como um avanço de etapa: o objetivo ainda não chegou ao estágio final.',
          );
        }
      }
    }
  } else if (querConcluir) {
    avisos.push(
      'Conclusão do objetivo ignorada: descreva o marco concreto em "objetivoMarco" e o evento do turno.',
    );
  }

  if (!avancou && querRetroceder) {
    if (!evento) {
      avisos.push(
        'Retrocesso do objetivo ignorado: nenhum evento concreto foi descrito.',
      );
    } else if (etapa > 0) {
      retrocedeu = true;
      etapa -= 1;
      turnosSemAvanco = 0;
    }
  }

  return {
    progresso: { etapa, turnosSemAvanco, ultimoMarco },
    avancou,
    retrocedeu,
    concluiu,
    marco: avancou ? marco : base.ultimoMarco,
    avisos,
  };
}
