import charactersData from './characters.json';
import fruitsData from './frutas.json';
import timelineData from './timeline.json';
import {
  criarProcedural,
  gerarSeed,
  hashString,
  normalizarProcedural,
} from '../../../engine/procedural';
import { normalizarEventos } from '../../../engine/eventLog';

/**
 * Estado inicial da campanha de Hunter x Hunter, derivado da timeline, dos
 * personagens e dos Hatsu. A campanha guarda "versaoBase" para não mudar
 * silenciosamente quando a base for atualizada. Só worldRules.validarMundo()
 * altera o estado.
 */

export const PONTO_PADRAO = 'inicio';

const personagens = Array.isArray(charactersData.personagens)
  ? charactersData.personagens
  : [];
const frutas = Array.isArray(fruitsData.frutas) ? fruitsData.frutas : [];
const pontosDaTimeline = Array.isArray(timelineData.pontos)
  ? timelineData.pontos
  : [];
const versaoBase = charactersData.versaoBase || '1.0.0';

function acharPonto(id) {
  return pontosDaTimeline.find(item => item.id === id) || null;
}

function agoraISO(agora) {
  try {
    return new Date(agora).toISOString();
  } catch {
    return new Date().toISOString();
  }
}

function normalizarNivelHaki(valor) {
  const nivel = Number(valor);
  return Number.isFinite(nivel)
    ? Math.min(5, Math.max(0, Math.round(nivel)))
    : 0;
}

function personagemNoPonto(personagem, ponto) {
  const definicao = ponto?.personagens?.[personagem.id];
  if (!definicao) {
    return {
      vivo: personagem.status !== 'morto',
      local: personagem.local || null,
    };
  }

  return {
    vivo:
      definicao.vivo === undefined
        ? personagem.status !== 'morto'
        : Boolean(definicao.vivo),
    local:
      definicao.local === undefined
        ? personagem.local || null
        : definicao.local,
  };
}

export function criarEstadoInicial(
  pontoDaTimeline = PONTO_PADRAO,
  agora = Date.now(),
  opcoes = {},
) {
  const ponto = acharPonto(pontoDaTimeline) || pontosDaTimeline[0] || null;

  if (!ponto) {
    throw new Error('A base de conhecimento não possui pontos de timeline.');
  }

  const estadoPersonagens = {};
  personagens.forEach(personagem => {
    const definicao = personagemNoPonto(personagem, ponto);
    estadoPersonagens[personagem.id] = {
      vivo: definicao.vivo,
      local: definicao.local,
      hostil: false,
      hostilMotivo: null,
      aliado: false,
      memorias: [],
    };
  });

  // Hatsu icônicos têm dono canônico apenas quando registrados na timeline.
  // As técnicas comuns ficam livres para serem aprendidas durante a campanha.
  const estadoFrutas = {};
  frutas.forEach(fruta => {
    const listadaNoPonto =
      ponto.frutas &&
      Object.prototype.hasOwnProperty.call(ponto.frutas, fruta.id);
    const dono = listadaNoPonto ? ponto.frutas[fruta.id] || null : null;

    estadoFrutas[fruta.id] = {
      disponivel: !dono,
      dono,
    };
  });

  const poderesIniciais =
    opcoes.poderesIniciais && typeof opcoes.poderesIniciais === 'object'
      ? opcoes.poderesIniciais
      : null;
  const frutaInicial =
    poderesIniciais &&
    typeof poderesIniciais.fruta === 'string' &&
    estadoFrutas[poderesIniciais.fruta]
      ? poderesIniciais.fruta
      : null;

  if (frutaInicial) {
    estadoFrutas[frutaInicial] = { disponivel: false, dono: 'jogador' };
  }

  const origemId =
    typeof poderesIniciais?.origemId === 'string' &&
    poderesIniciais.origemId.trim()
      ? poderesIniciais.origemId.trim().slice(0, 40)
      : null;
  const origemNome =
    origemId && typeof poderesIniciais?.origemNome === 'string'
      ? poderesIniciais.origemNome.trim().slice(0, 80) || origemId
      : origemId;
  const origemDescricao =
    origemId && typeof poderesIniciais?.origemDescricao === 'string'
      ? poderesIniciais.origemDescricao.trim().slice(0, 320)
      : '';
  const podeUsarEnergia = poderesIniciais?.podeUsarEnergia !== false;
  const tracos = Array.isArray(poderesIniciais?.tracos)
    ? poderesIniciais.tracos
        .map(traco => ({
          id: typeof traco?.id === 'string' ? traco.id.slice(0, 40) : '',
          nome:
            typeof traco?.nome === 'string'
              ? traco.nome.slice(0, 80)
              : '',
          descricao:
            typeof traco?.descricao === 'string'
              ? traco.descricao.slice(0, 240)
              : '',
        }))
        .filter(traco => traco.id && traco.nome)
        .slice(0, 3)
    : [];

  const localInicial =
    ponto.localInicial ||
    personagens.find(item => item.local)?.local ||
    null;

  const procedural = criarProcedural({
    seed: opcoes.seed || gerarSeed(agora),
    nivelDivergencia: opcoes.nivelDivergencia,
    contadorEventos: 0,
  });

  return {
    versaoBase,
    pontoDaTimeline: ponto.id,
    criadoEm: agoraISO(agora),
    atualizadoEm: agoraISO(agora),
    procedural,
    frutas: estadoFrutas,
    personagens: estadoPersonagens,
    jogador: {
      fruta: frutaInicial,
      haki: {
        observacao: podeUsarEnergia
          ? normalizarNivelHaki(poderesIniciais?.haki?.observacao)
          : 0,
        armamento: podeUsarEnergia
          ? normalizarNivelHaki(poderesIniciais?.haki?.armamento)
          : 0,
        rei: podeUsarEnergia
          ? normalizarNivelHaki(poderesIniciais?.haki?.rei)
          : 0,
      },
      recompensa: 0,
      tripulacao: [],
      aliados: [],
      inimigos: [],
      localAtual: localInicial,
      origemId,
      origemNome,
      origemDescricao,
      podeUsarEnergia,
      tracos,
    },
    eventos: [],
  };
}

export function clonarMundo(mundo) {
  if (!mundo || typeof mundo !== 'object') {
    return null;
  }

  return {
    ...mundo,
    ...(mundo.combate && typeof mundo.combate === 'object'
      ? {
          combate: {
            ...mundo.combate,
            inimigo:
              mundo.combate.inimigo && typeof mundo.combate.inimigo === 'object'
                ? { ...mundo.combate.inimigo }
                : null,
            log: Array.isArray(mundo.combate.log)
              ? [...mundo.combate.log]
              : [],
          },
        }
      : {}),
    frutas: Object.fromEntries(
      Object.entries(mundo.frutas || {}).map(([id, fruta]) => [
        id,
        { ...(fruta || {}) },
      ]),
    ),
    personagens: Object.fromEntries(
      Object.entries(mundo.personagens || {}).map(([id, personagem]) => [
        id,
        {
          ...(personagem || {}),
          memorias: Array.isArray(personagem?.memorias)
            ? [...personagem.memorias]
            : [],
        },
      ]),
    ),
    jogador: {
      ...(mundo.jogador || {}),
      haki: { ...(mundo.jogador?.haki || {}) },
      tripulacao: Array.isArray(mundo.jogador?.tripulacao)
        ? [...mundo.jogador.tripulacao]
        : [],
      aliados: Array.isArray(mundo.jogador?.aliados)
        ? [...mundo.jogador.aliados]
        : [],
      inimigos: Array.isArray(mundo.jogador?.inimigos)
        ? [...mundo.jogador.inimigos]
        : [],
      tracos: Array.isArray(mundo.jogador?.tracos)
        ? mundo.jogador.tracos.map(traco => ({ ...(traco || {}) }))
        : [],
    },
    eventos: Array.isArray(mundo.eventos)
      ? mundo.eventos.map(evento =>
          evento && typeof evento === 'object'
            ? {
                ...evento,
                personagens: Array.isArray(evento.personagens)
                  ? [...evento.personagens]
                  : [],
              }
            : evento,
        )
      : [],
  };
}

const INTERPRETACOES_DA_AMEACA = [
  {
    titulo: 'O mapa do Continente Escuro',
    conteudo:
      'Nesta campanha, existe um mapa incompleto do Continente Escuro que aponta para uma relíquia capaz de mudar o equilíbrio entre as grandes potências. Você pode entregá-lo à Associação Hunter, vendê-lo, destruí-lo ou segui-lo por conta própria. Interpretação original desta campanha.',
  },
  {
    titulo: 'O tesouro da Trupe Fantasma',
    conteudo:
      'Nesta campanha, a Trupe Fantasma busca um tesouro ligado ao clã Kurta que nunca foi encontrado. Recuperá-lo pode financiar uma guerra, curar uma traição antiga ou dar ao protagonista poder suficiente para desafiar a Trupe. Interpretação original desta campanha.',
  },
  {
    titulo: 'O sucessor do Rei das Formigas',
    conteudo:
      'Nesta campanha, um fragmento do poder das Formigas Quimera sobreviveu escondido no continente. Encontrá-lo, destruí-lo ou usá-lo para evoluir é uma escolha aberta — e atrai caçadores, criminosos e a Associação Hunter. Interpretação original desta campanha.',
  },
  {
    titulo: 'A rota proibida para o Continente Escuro',
    conteudo:
      'Nesta campanha, uma rota clandestina permite atravessar a fronteira do Continente Escuro sem a autorização do V6. Quem controla essa rota decide quem entra, quem sai e o que é trazido de volta. Interpretação original desta campanha.',
  },
];

export function criarSegredosIniciais({ personagemId = '', seed = '' } = {}) {
  const chave = `${seed}|${personagemId}|hunterxhunter`;
  const indice = hashString(chave) % INTERPRETACOES_DA_AMEACA.length;
  const escolhido = INTERPRETACOES_DA_AMEACA[indice];

  return [
    {
      id: 'ameaca-hunterxhunter-campanha',
      titulo: escolhido.titulo,
      conteudo: escolhido.conteudo,
      revelado: false,
      origem: 'campanha',
    },
  ];
}

export function normalizarMundo(mundo) {
  const novo = clonarMundo(mundo);
  if (!novo) {
    return null;
  }

  novo.versaoBase = novo.versaoBase || versaoBase;
  novo.pontoDaTimeline = novo.pontoDaTimeline || PONTO_PADRAO;
  novo.frutas =
    novo.frutas && typeof novo.frutas === 'object' ? novo.frutas : {};
  novo.personagens =
    novo.personagens && typeof novo.personagens === 'object'
      ? novo.personagens
      : {};
  novo.jogador =
    novo.jogador && typeof novo.jogador === 'object' ? novo.jogador : {};

  Object.entries(novo.personagens).forEach(([id, estado]) => {
    const normalizado = {
      vivo: estado?.vivo !== false,
      local: typeof estado?.local === 'string' ? estado.local : null,
      hostil: Boolean(estado?.hostil),
      hostilMotivo:
        typeof estado?.hostilMotivo === 'string'
          ? estado.hostilMotivo
          : null,
      aliado: Boolean(estado?.aliado),
      memorias: Array.isArray(estado?.memorias)
        ? estado.memorias
            .map(memoria =>
              typeof memoria === 'string' ? memoria : memoria?.texto,
            )
            .filter(memoria => typeof memoria === 'string' && memoria.trim())
            .slice(-20)
        : [],
    };

    if (estado?.procedural === true || estado?.origem === 'procedural') {
      normalizado.procedural = true;
      normalizado.origem = 'procedural';
      normalizado.nome =
        typeof estado.nome === 'string' && estado.nome.trim()
          ? estado.nome.trim().slice(0, 80)
          : id;
      normalizado.papel =
        typeof estado.papel === 'string' && estado.papel.trim()
          ? estado.papel.trim().slice(0, 80)
          : 'personagem procedural';
      normalizado.essencia =
        typeof estado.essencia === 'string'
          ? estado.essencia.trim().slice(0, 300)
          : '';
    }

    novo.personagens[id] = normalizado;
  });

  novo.jogador.fruta =
    typeof novo.jogador.fruta === 'string' && novo.jogador.fruta
      ? novo.jogador.fruta
      : null;
  novo.jogador.localAtual =
    typeof novo.jogador.localAtual === 'string'
      ? novo.jogador.localAtual
      : null;
  novo.jogador.recompensa = Math.max(
    0,
    Number.isFinite(Number(novo.jogador.recompensa))
      ? Math.round(Number(novo.jogador.recompensa))
      : 0,
  );
  novo.jogador.haki = ['observacao', 'armamento', 'rei'].reduce(
    (saida, chave) => {
      const nivel = Number(novo.jogador.haki?.[chave]);
      saida[chave] = Number.isFinite(nivel)
        ? Math.min(5, Math.max(0, Math.round(nivel)))
        : 0;
      return saida;
    },
    {},
  );
  novo.jogador.origemId =
    typeof novo.jogador.origemId === 'string' && novo.jogador.origemId.trim()
      ? novo.jogador.origemId.trim().slice(0, 40)
      : null;
  novo.jogador.origemNome =
    typeof novo.jogador.origemNome === 'string'
      ? novo.jogador.origemNome.trim().slice(0, 80)
      : null;
  novo.jogador.origemDescricao =
    typeof novo.jogador.origemDescricao === 'string'
      ? novo.jogador.origemDescricao.trim().slice(0, 320)
      : '';
  novo.jogador.podeUsarEnergia = novo.jogador.podeUsarEnergia !== false;
  novo.jogador.tracos = Array.isArray(novo.jogador.tracos)
    ? novo.jogador.tracos
        .map(traco => ({
          id:
            typeof traco?.id === 'string'
              ? traco.id.trim().slice(0, 40)
              : '',
          nome:
            typeof traco?.nome === 'string'
              ? traco.nome.trim().slice(0, 80)
              : '',
          descricao:
            typeof traco?.descricao === 'string'
              ? traco.descricao.trim().slice(0, 240)
              : '',
        }))
        .filter(traco => traco.id && traco.nome)
        .slice(0, 3)
    : [];
  if (novo.jogador.podeUsarEnergia === false) {
    novo.jogador.haki = { observacao: 0, armamento: 0, rei: 0 };
    novo.jogador.fruta = null;
  }

  Object.entries(novo.frutas).forEach(([id, fruta]) => {
    novo.frutas[id] = {
      disponivel: fruta?.disponivel !== false,
      dono: typeof fruta?.dono === 'string' ? fruta.dono : null,
    };
  });

  novo.eventos = normalizarEventos(novo.eventos);

  if (novo.combate && typeof novo.combate === 'object') {
    const bruto = novo.combate;
    const inimigo = bruto.inimigo;
    if (inimigo && typeof inimigo === 'object') {
      const vidaMaxima = Math.max(
        1,
        Math.round(Number(inimigo.vidaMaxima ?? inimigo.vida) || 1),
      );
      novo.combate = {
        ativo: bruto.ativo !== false && !bruto.resultado,
        turno: Math.max(1, Math.round(Number(bruto.turno) || 1)),
        inimigo: {
          id: typeof inimigo.id === 'string' ? inimigo.id.slice(0, 80) : '',
          nome:
            typeof inimigo.nome === 'string' && inimigo.nome.trim()
              ? inimigo.nome.trim().slice(0, 60)
              : 'Inimigo',
          vida: Math.min(
            vidaMaxima,
            Math.max(0, Math.round(Number(inimigo.vida) || 0)),
          ),
          vidaMaxima,
          defesa: Math.max(1, Math.round(Number(inimigo.defesa) || 10)),
          ataque: Math.round(Number(inimigo.ataque) || 0),
          dano: Math.max(1, Math.round(Number(inimigo.dano) || 1)),
          descricao:
            typeof inimigo.descricao === 'string'
              ? inimigo.descricao.slice(0, 200)
              : '',
        },
        defesaJogador: Math.round(Number(bruto.defesaJogador) || 10),
        respiroUsado: bruto.respiroUsado === true,
        resultado:
          typeof bruto.resultado === 'string' ? bruto.resultado : null,
        log: Array.isArray(bruto.log)
          ? bruto.log
              .filter(item => typeof item === 'string')
              .slice(-30)
          : [],
        atualizadoEm:
          typeof bruto.atualizadoEm === 'string' ? bruto.atualizadoEm : null,
      };
    } else {
      delete novo.combate;
    }
  } else if (novo.combate !== undefined && novo.combate !== null) {
    delete novo.combate;
  }

  const seedCompatibilidade = `compat-${hashString(
    `${novo.criadoEm || ''}|${novo.pontoDaTimeline || ''}|${
      novo.jogador.localAtual || ''
    }`,
  ).toString(36)}`;

  novo.procedural = normalizarProcedural(
    novo.procedural,
    seedCompatibilidade,
    novo.eventos,
  );

  return novo;
}
