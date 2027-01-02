import {
  frutas as frutasBase,
  getFruta,
  getIsland,
  getNPC,
  ilhas as ilhasBase,
  personagens as personagensBase,
  versaoBase,
} from '../universes/onepiece/knowledge';
import { clonarMundo } from '../universes/onepiece/knowledge/worldState';
import { hashString, normalizarProcedural } from './procedural';
import {
  normalizarEventos,
  normalizarOrigemEvento,
  normalizarTipoEvento,
  temEventoEquivalente,
} from './eventLog';
import { iniciarCombate } from './combate';
import {
  avaliarProgressoObjetivo,
  normalizarEtapasObjetivo,
} from './objetivoCentral';
import { obterTermosUniverso } from '../universes/termos';

/**
 * Único ponto do app que altera o estado do mundo.
 *
 * A IA propõe "mundo" no JSON do turno; este validador aceita o que é
 * compatível com a base canônica e com o estado atual, descarta o resto e
 * registra o motivo. Violações graves (NPC/ilha/fruta inventados, fruta
 * indisponível, morte/ressurreição sem justificativa) são devolvidas em
 * "violacoesGraves" para o GameContext repetir a chamada uma vez.
 */

export const MAX_MEMORIAS_POR_NPC = 20;
export const MAX_CARACTERES_MEMORIA = 240;
export const MAX_CARACTERES_RESUMO = 600;
export const MAX_CARACTERES_EVENTO = 400;
export const MAX_CARACTERES_OBJETIVO = 300;
export const MAX_CARACTERES_PISTA = 240;
export const MAX_PISTAS_POR_TURNO = 3;
export const MAX_CARACTERES_NOME_PROCEDURAL = 80;
export const MAX_CARACTERES_PAPEL_PROCEDURAL = 80;
export const MAX_CARACTERES_ESSENCIA_PROCEDURAL = 300;
export const MAX_EVENTOS = 200;
export const MAX_NPC_POR_TURNO = 8;
export const LIMITE_RECOMPENSA_POR_TURNO = 30000000;
export const HAKI_MAXIMO = 5;

const CHAVES_HAKI = ['observacao', 'armamento', 'rei'];
const MAX_PERSONAGENS_EVENTO = 8;
const PALAVRAS_MORTE =
  /(mat(ou|a|ar|aram|ando)|morr(er|eu|e|am|endo)|morte|assassin|execut(ou|a|ar|ado)|ressuscit|revive|retorn(ou|a|ar) (dos mortos|à vida)|cur(ou|a|ar|ado|ando)|salv(ou|a|ar|ado|ando)|sobreviv)/i;

function texto(valor, maximo) {
  if (typeof valor !== 'string') {
    return '';
  }
  return valor.trim().replace(/\s+/g, ' ').slice(0, maximo);
}

function slug(valor) {
  return String(valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function numeroInteiro(valor, padrao = 0) {
  const numero = Number(valor);
  return Number.isFinite(numero) ? Math.round(numero) : padrao;
}

function limitar(valor, minimo, maximo) {
  return Math.min(maximo, Math.max(minimo, valor));
}

function conhecimentoDe(contexto = {}) {
  const k = contexto?.universo?.knowledge;
  const usar = (nome, padrao) =>
    typeof k?.[nome] === 'function' ? k[nome].bind(k) : padrao;

  return {
    getNPC: usar('getNPC', getNPC),
    getIsland: usar('getIsland', getIsland),
    getFruta: usar('getFruta', getFruta),
    getPersonagens: () =>
      (typeof k?.getPersonagens === 'function'
        ? k.getPersonagens()
        : personagensBase) || [],
    getIlhas: () =>
      (typeof k?.getIlhas === 'function' ? k.getIlhas() : ilhasBase) || [],
    getFrutas: () =>
      (typeof k?.getFrutas === 'function' ? k.getFrutas() : frutasBase) || [],
    clonarMundo: usar('clonarMundo', clonarMundo),
    versaoBase: k?.versaoBase || versaoBase,
  };
}

function resolverPersonagem(valor, contexto = {}) {
  if (typeof valor !== 'string' || !valor.trim()) {
    return null;
  }
  const knowledge = conhecimentoDe(contexto);
  const limpo = valor.trim();
  const direto = knowledge.getNPC(limpo);
  if (direto) {
    return direto;
  }
  const alvo = slug(limpo);
  const canonico = knowledge
    .getPersonagens()
    .find(item => item.id === alvo || slug(item.nome) === alvo);
  if (canonico) {
    return canonico;
  }

  // NPCs originais do universo continuam válidos para a campanha. Eles não
  // estão na enciclopédia canônica, mas já existem na base do próprio app.
  const extras = Array.isArray(contexto.npcs) ? contexto.npcs : [];
  const extra = extras.find(
    item => item && (item.id === limpo || item.id === alvo || slug(item.nome) === alvo),
  );

  if (!extra) {
    return null;
  }

  return {
    id: extra.id,
    nome: extra.nome || extra.id,
    status: extra.status || 'vivo',
    local: extra.local || extra.localId || null,
    original: true,
    procedural: extra.procedural === true || extra.origem === 'procedural',
    papel: extra.papel || null,
    essencia: extra.essencia || '',
  };
}

function resolverIlha(valor, contexto = {}) {
  if (typeof valor !== 'string' || !valor.trim()) {
    return null;
  }
  const knowledge = conhecimentoDe(contexto);
  const limpo = valor.trim();
  const direto = knowledge.getIsland(limpo);
  if (direto) {
    return direto;
  }
  const alvo = slug(limpo);
  const canonica = knowledge
    .getIlhas()
    .find(item => item.id === alvo || slug(item.nome) === alvo);
  if (canonica) {
    return canonica;
  }

  const locaisExtras = Array.isArray(contexto.locais) ? contexto.locais : [];
  const extra = locaisExtras.find(
    item => item && (item.id === limpo || item.id === alvo || slug(item.nome) === alvo),
  );
  if (extra) {
    return { ...extra };
  }

  const locaisValidos = Array.isArray(contexto.locaisValidos)
    ? contexto.locaisValidos
    : [];
  if (locaisValidos.includes(limpo) || locaisValidos.includes(alvo)) {
    return { id: limpo, nome: limpo };
  }

  return null;
}

function resolverFruta(valor, contexto = {}) {
  if (typeof valor !== 'string' || !valor.trim()) {
    return null;
  }
  const knowledge = conhecimentoDe(contexto);
  const limpo = valor.trim();
  const direto = knowledge.getFruta(limpo);
  if (direto) {
    return direto;
  }
  const alvo = slug(limpo);
  return (
    knowledge
      .getFrutas()
      .find(item => item.id === alvo || slug(item.nome) === alvo) || null
  );
}

function normalizarHaki(origem = {}) {
  return CHAVES_HAKI.reduce((saida, chave) => {
    saida[chave] = limitar(numeroInteiro(origem[chave]), 0, HAKI_MAXIMO);
    return saida;
  }, {});
}

function interpretarHaki(valor, atual) {
  if (valor === undefined || valor === null) {
    return { nivel: atual, tentou: false, limitado: false };
  }

  if (typeof valor === 'boolean') {
    return {
      nivel: valor ? limitar(atual + 1, 0, HAKI_MAXIMO) : atual,
      tentou: valor,
      limitado: false,
    };
  }

  let alvo = null;
  if (typeof valor === 'number' && Number.isFinite(valor)) {
    alvo = Math.round(valor);
  } else if (typeof valor === 'string') {
    const chave = slug(valor);
    const porNome = [
      'nenhum',
      'desperto',
      'iniciante',
      'intermediario',
      'avancado',
      'mestre',
    ];
    const indice = porNome.indexOf(chave);
    if (indice >= 0) {
      alvo = indice;
    } else if (/^\d+$/.test(chave)) {
      alvo = Number(chave);
    }
  } else if (valor && typeof valor === 'object') {
    alvo = interpretarHaki(valor.nivel ?? valor.level, atual).nivel;
  }

  if (alvo === null || !Number.isFinite(alvo)) {
    return { nivel: atual, tentou: true, limitado: true };
  }

  const seguro = limitar(Math.round(alvo), 0, HAKI_MAXIMO);
  if (seguro <= atual) {
    return { nivel: atual, tentou: true, limitado: seguro !== atual };
  }
  if (seguro > atual + 1) {
    return { nivel: atual + 1, tentou: true, limitado: true };
  }
  return { nivel: seguro, tentou: true, limitado: false };
}

function eventoJustifica(evento, personagem) {
  const linha = texto(evento, MAX_CARACTERES_EVENTO).toLowerCase();
  if (!linha || !PALAVRAS_MORTE.test(linha)) {
    return false;
  }

  const nome = String(personagem.nome || '').toLowerCase();
  const partesDoNome = nome
    .split(/\s+/)
    .map(parte => parte.replace(/[^a-z0-9]/g, ''))
    .filter(parte => parte.length >= 3);

  return (
    linha.includes(String(personagem.id).toLowerCase()) ||
    linha.includes(nome) ||
    partesDoNome.some(parte => linha.includes(parte))
  );
}

function adicionarMemoria(memorias, memoria) {
  const lista = Array.isArray(memorias)
    ? memorias
        .map(item => (typeof item === 'string' ? item : item?.texto))
        .filter(item => typeof item === 'string' && item.trim())
    : [];
  const limpa = texto(memoria, MAX_CARACTERES_MEMORIA);

  if (
    !limpa ||
    lista.some(item => item.toLowerCase() === limpa.toLowerCase())
  ) {
    return lista;
  }

  const comNova = [...lista, limpa];
  if (comNova.length <= MAX_MEMORIAS_POR_NPC) {
    return comNova;
  }

  const quantasAntigas = comNova.length - (MAX_MEMORIAS_POR_NPC - 1);
  const antigas = comNova.slice(0, quantasAntigas);
  const resumo = `Resumo de memórias antigas: ${antigas.join(' / ')}`.slice(
    0,
    MAX_CARACTERES_RESUMO,
  );

  return [resumo, ...comNova.slice(-(MAX_MEMORIAS_POR_NPC - 1))];
}

function resolverCausaEvento(valor, eventos, sugestaoProcedural) {
  const id = texto(valor, 80);
  if (!id) {
    return null;
  }
  if (sugestaoProcedural?.id === id) {
    return id;
  }
  return eventos.some(evento => evento.id === id) ? id : null;
}

function inferirTipoEvento({
  acaoAtaca,
  alteracoes,
  personagens,
  houveMudancaDeVida,
}) {
  if (houveMudancaDeVida) {
    return 'morte';
  }
  if (alteracoes.frutaComida) {
    return 'fruta';
  }
  if (alteracoes.localAtual) {
    return 'viagem';
  }
  if (acaoAtaca) {
    return 'combate';
  }
  if (personagens.size > 0) {
    return 'social';
  }
  return 'consequencia';
}

function idsDoEvento(ids, contexto, extras = []) {
  const vistos = new Set();

  [...(Array.isArray(ids) ? ids : []), ...extras].forEach(valor => {
    const personagem = resolverPersonagem(valor, contexto);
    if (personagem) {
      vistos.add(personagem.id);
    }
  });

  return [...vistos].slice(0, MAX_PERSONAGENS_EVENTO);
}

function garantirPersonagem(novo, personagem) {
  if (!novo.personagens[personagem.id]) {
    novo.personagens[personagem.id] = {
      vivo: personagem.status !== 'morto',
      local: personagem.local || null,
      hostil: false,
      hostilMotivo: null,
      aliado: false,
      memorias: [],
    };
  }
  return novo.personagens[personagem.id];
}

function garantirProcedural(novo, personagem, entrada = {}) {
  const id = personagem.id;
  const nome = texto(
    entrada.nome || personagem.nome || id,
    MAX_CARACTERES_NOME_PROCEDURAL,
  );
  const papel = texto(
    entrada.papel || personagem.papel,
    MAX_CARACTERES_PAPEL_PROCEDURAL,
  );
  const essencia = texto(
    entrada.essencia || personagem.essencia,
    MAX_CARACTERES_ESSENCIA_PROCEDURAL,
  );

  if (!novo.personagens[id]) {
    novo.personagens[id] = {
      vivo: true,
      local: novo.jogador.localAtual || null,
      hostil: false,
      hostilMotivo: null,
      aliado: false,
      memorias: [],
      procedural: true,
      origem: 'procedural',
      nome: nome || id,
      papel: papel || 'personagem procedural',
      essencia,
    };
  } else {
    const estado = novo.personagens[id];
    estado.procedural = true;
    estado.origem = 'procedural';
    if (nome) {
      estado.nome = nome;
    }
    if (papel) {
      estado.papel = papel;
    }
    if (essencia) {
      estado.essencia = essencia;
    }
    if (!estado.local) {
      estado.local = novo.jogador.localAtual || null;
    }
  }

  return novo.personagens[id];
}

export function validarMundo(mundoAtual, mudancasMundo = {}, contexto = {}) {
  const avisos = [];
  const violacoesGraves = [];
  const termosUniverso = obterTermosUniverso(contexto?.universo);
  const termoPoder = termosUniverso.fruta;
  const termoEnergia = termosUniverso.haki;
  const npcsAlterados = [];
  const hakiAlterado = {};
  const acaoAtaca = /(atacar|atacou|ataque|golpear|golpe|socar|soco|esfaquear|ferir|ameacar|provocar|enfrentar|bater|disparar)/i.test(
    String(contexto?.acao || ''),
  );
  const agora = contexto?.agora
    ? new Date(contexto.agora).toISOString()
    : new Date().toISOString();

  if (Array.isArray(contexto?.npcs)) {
    contexto = { ...contexto, npcs: [...contexto.npcs] };
  }

  const personagensDoEvento = new Set();
  let houveMudancaDeVida = false;
  const alteracoes = {
    localAtual: false,
    npcs: npcsAlterados,
    frutaComida: false,
    haki: hakiAlterado,
    recompensa: 0,
    objetivoAtual: null,
    proximoPasso: null,
    pistas: [],
    segredoRevelado: null,
    objetivoConcluido: false,
    progressoObjetivo: null,
    evento: null,
    combateIniciado: null,
  };

  const knowledge = conhecimentoDe(contexto);
  const novo = knowledge.clonarMundo(mundoAtual);

  if (!novo) {
    return {
      valido: false,
      mundo: mundoAtual,
      avisos: ['O estado do mundo atual é inválido.'],
      violacoesGraves: [],
      alteracoes,
    };
  }

  if (!novo.frutas || typeof novo.frutas !== 'object') {
    novo.frutas = {};
  }
  if (!novo.personagens || typeof novo.personagens !== 'object') {
    novo.personagens = {};
  }
  novo.jogador = novo.jogador && typeof novo.jogador === 'object' ? novo.jogador : {};
  novo.jogador.haki = normalizarHaki(novo.jogador.haki);
  novo.jogador.fruta =
    typeof novo.jogador.fruta === 'string' && novo.jogador.fruta.trim()
      ? novo.jogador.fruta.trim()
      : null;
  novo.jogador.recompensa = Math.max(
    0,
    numeroInteiro(novo.jogador.recompensa),
  );
  novo.jogador.localAtual =
    typeof novo.jogador.localAtual === 'string'
      ? novo.jogador.localAtual
      : null;
  novo.jogador.tripulacao = Array.isArray(novo.jogador.tripulacao)
    ? novo.jogador.tripulacao.filter(item => typeof item === 'string')
    : [];
  novo.jogador.aliados = Array.isArray(novo.jogador.aliados)
    ? novo.jogador.aliados.filter(item => typeof item === 'string')
    : [];
  novo.jogador.inimigos = Array.isArray(novo.jogador.inimigos)
    ? novo.jogador.inimigos.filter(item => typeof item === 'string')
    : [];
  novo.eventos = normalizarEventos(novo.eventos);
  const jogadorSemEnergia = novo.jogador.podeUsarEnergia === false;
  if (jogadorSemEnergia) {
    novo.jogador.fruta = null;
    novo.jogador.haki = { observacao: 0, armamento: 0, rei: 0 };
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
  novo.versaoBase = novo.versaoBase || knowledge.versaoBase;

  if (!mudancasMundo || typeof mudancasMundo !== 'object') {
    return {
      valido: true,
      mundo: novo,
      avisos: ['Nenhuma mudança de mundo foi proposta.'],
      violacoesGraves,
      alteracoes,
    };
  }

  const eventoBruto = mudancasMundo.evento;
  const eventoObjeto =
    eventoBruto && typeof eventoBruto === 'object' && !Array.isArray(eventoBruto)
      ? eventoBruto
      : {};
  const resumoEvento = texto(
    typeof eventoBruto === 'string' ? eventoBruto : eventoObjeto.resumo,
    MAX_CARACTERES_EVENTO,
  );
  const tipoEventoBruto =
    mudancasMundo.eventoTipo || eventoObjeto.tipo || null;
  const origemEventoBruto =
    mudancasMundo.eventoOrigem || eventoObjeto.origem || null;
  const causaEventoBruta =
    mudancasMundo.eventoCausaId || eventoObjeto.causaId || null;
  const idEventoBruto = mudancasMundo.eventoId || eventoObjeto.id || null;
  const personagensEventoBrutos =
    mudancasMundo.eventoPersonagens || eventoObjeto.personagens || [];

  const etapasObjetivo = normalizarEtapasObjetivo(contexto?.universo);
  const objetivoCriativoAtivo = Boolean(contexto?.objetivoCriativo);
  const localInicial =
    contexto?.localInicial || contexto?.inicio?.localId || null;
  const temPropostaLocal =
    mudancasMundo.localAtual !== null &&
    mudancasMundo.localAtual !== undefined &&
    Boolean(String(mudancasMundo.localAtual).trim());
  const localProposto = temPropostaLocal
    ? resolverIlha(mudancasMundo.localAtual, contexto)
    : null;
  const localAtualId = novo.jogador.localAtual || '';
  const localEfetivo =
    localProposto ||
    resolverIlha(localAtualId, contexto) || {
      id: localAtualId,
      nome: localAtualId,
    };
  const avaliacaoObjetivo = avaliarProgressoObjetivo({
    progressoAtual: contexto?.progressoObjetivo,
    etapas: etapasObjetivo,
    mudancasMundo,
    resumoEvento,
    objetivoCriativo: contexto?.objetivoCriativo || '',
    modoCriativo: objetivoCriativoAtivo,
    localAtual: localEfetivo,
    localInicial,
  });
  avisos.push(...avaliacaoObjetivo.avisos);
  if (avaliacaoObjetivo.concluiu) {
    alteracoes.objetivoConcluido = true;
  }
  if (avaliacaoObjetivo.bloqueioLocal) {
    alteracoes.objetivoBloqueioLocal = {
      ...avaliacaoObjetivo.bloqueioLocal,
      localId: localEfetivo.id || localAtualId,
    };
  }
  if (!objetivoCriativoAtivo && etapasObjetivo.length > 0) {
    alteracoes.progressoObjetivo = {
      etapa: avaliacaoObjetivo.progresso.etapa,
      turnosSemAvanco: avaliacaoObjetivo.progresso.turnosSemAvanco,
      ultimoMarco: avaliacaoObjetivo.progresso.ultimoMarco,
      avancou: avaliacaoObjetivo.avancou,
      retrocedeu: avaliacaoObjetivo.retrocedeu,
      marco: avaliacaoObjetivo.marco,
    };
  }

  if (
    eventoBruto !== undefined &&
    eventoBruto !== null &&
    typeof eventoBruto !== 'string' &&
    !(typeof eventoBruto === 'object' && !Array.isArray(eventoBruto))
  ) {
    avisos.push('O evento do turno era inválido e foi ignorado.');
  }

  if (temPropostaLocal) {
    const ilha = localProposto;
    if (ilha) {
      if (ilha.id !== novo.jogador.localAtual) {
        novo.jogador.localAtual = ilha.id;
        alteracoes.localAtual = true;
      }
    } else {
      const descricao =
        typeof mudancasMundo.localAtual === 'string'
          ? mudancasMundo.localAtual.slice(0, 80)
          : 'valor inválido';
      avisos.push(`Local desconhecido descartado: ${descricao}.`);
      violacoesGraves.push(
        `O narrador tentou mover o jogador para um local fora da base: ${descricao}.`,
      );
    }
  }

  const jogadorNaoTemFruta = !novo.jogador.fruta;

  if (
    Object.prototype.hasOwnProperty.call(mudancasMundo, 'frutaComida') &&
    mudancasMundo.frutaComida !== null &&
    mudancasMundo.frutaComida !== undefined &&
    String(mudancasMundo.frutaComida).trim()
  ) {
    if (jogadorSemEnergia) {
      avisos.push(
        `Este personagem não pode usar ${termoEnergia.toLowerCase()} nem ${termoPoder.toLowerCase()}s; a mudança foi ignorada.`,
      );
      violacoesGraves.push(
        `O narrador tentou conceder ${termoPoder.toLowerCase()} a um jogador sem ${termoEnergia.toLowerCase()}.`,
      );
    } else {
    const fruta = resolverFruta(mudancasMundo.frutaComida, contexto);
    if (!fruta) {
      avisos.push(`${termoPoder} desconhecida descartada.`);
      violacoesGraves.push(
        `O narrador tentou usar uma ${termoPoder.toLowerCase()} que não existe na base de conhecimento.`,
      );
    } else if (novo.jogador.fruta === fruta.id) {
      avisos.push(`O jogador já possui ${fruta.nome}; nada mudou.`);
    } else if (!jogadorNaoTemFruta) {
      avisos.push(
        `O jogador já possui uma ${termoPoder.toLowerCase()}; a nova foi ignorada.`,
      );
      violacoesGraves.push(
        `O jogador tentou obter uma segunda ${termoPoder.toLowerCase()} sem perder a primeira.`,
      );
    } else {
      const estadoFruta = novo.frutas[fruta.id] || {
        disponivel: true,
        dono: null,
      };
      if (!estadoFruta.disponivel) {
        avisos.push(
          `A ${termoPoder.toLowerCase()} ${fruta.nome} está indisponível (dono: ${
            estadoFruta.dono || 'desconhecido'
          }).`,
        );
        violacoesGraves.push(
          `O narrador ofereceu ${fruta.nome}, mas a ${termoPoder.toLowerCase()} já tem dono ou não está disponível.`,
        );
      } else {
        novo.jogador.fruta = fruta.id;
        novo.frutas[fruta.id] = {
          ...estadoFruta,
          disponivel: false,
          dono: 'jogador',
        };
        alteracoes.frutaComida = true;
      }
    }
    }
  }

  if (
    !jogadorSemEnergia &&
    mudancasMundo.haki &&
    typeof mudancasMundo.haki === 'object'
  ) {
    CHAVES_HAKI.forEach(chave => {
      const resultado = interpretarHaki(
        mudancasMundo.haki[chave],
        novo.jogador.haki[chave],
      );
      if (resultado.tentou && resultado.limitado) {
        avisos.push(
          `${termoEnergia} de ${chave} só evolui um passo por turno.`,
        );
      }
      if (resultado.nivel !== novo.jogador.haki[chave]) {
        novo.jogador.haki[chave] = resultado.nivel;
        hakiAlterado[chave] = resultado.nivel;
      }
    });
  } else if (
    jogadorSemEnergia &&
    mudancasMundo.haki &&
    typeof mudancasMundo.haki === 'object'
  ) {
    avisos.push(
      `O jogador não pode usar ${termoEnergia.toLowerCase()}; a mudança foi ignorada.`,
    );
  }

  if (
    Object.prototype.hasOwnProperty.call(mudancasMundo, 'recompensa') &&
    mudancasMundo.recompensa !== null &&
    mudancasMundo.recompensa !== undefined
  ) {
    const bruta = Number(mudancasMundo.recompensa);
    if (Number.isFinite(bruta)) {
      const alvo = Math.max(0, Math.round(bruta));
      const atual = novo.jogador.recompensa;
      const delta = limitar(
        alvo - atual,
        -LIMITE_RECOMPENSA_POR_TURNO,
        LIMITE_RECOMPENSA_POR_TURNO,
      );
      if (delta !== alvo - atual) {
        avisos.push(
          `A recompensa variou no máximo ${LIMITE_RECOMPENSA_POR_TURNO} por turno.`,
        );
      }
      novo.jogador.recompensa = Math.max(0, atual + delta);
      alteracoes.recompensa = novo.jogador.recompensa - atual;
    } else {
      avisos.push('A variação de recompensa era inválida e foi ignorada.');
    }
  }

  ['objetivoAtual', 'proximoPasso'].forEach(chave => {
    if (!Object.prototype.hasOwnProperty.call(mudancasMundo, chave)) {
      return;
    }

    const valor = mudancasMundo[chave];
    if (valor === null || valor === undefined) {
      return;
    }

    if (typeof valor !== 'string') {
      avisos.push(`O campo ${chave} recebido era inválido e foi ignorado.`);
      return;
    }

    const limpo = texto(valor, MAX_CARACTERES_OBJETIVO);
    if (limpo) {
      alteracoes[chave] = limpo;
    }
  });

  if (Object.prototype.hasOwnProperty.call(mudancasMundo, 'pistas')) {
    if (Array.isArray(mudancasMundo.pistas)) {
      const existentes = new Set(
        (Array.isArray(contexto?.pistas) ? contexto.pistas : [])
          .map(pista => texto(pista, MAX_CARACTERES_PISTA).toLowerCase())
          .filter(Boolean),
      );

      mudancasMundo.pistas
        .slice(0, MAX_PISTAS_POR_TURNO)
        .forEach(pista => {
          const limpa = texto(pista, MAX_CARACTERES_PISTA);
          const chave = limpa.toLowerCase();

          if (!limpa || existentes.has(chave)) {
            if (limpa) {
              avisos.push('Uma pista repetida foi ignorada.');
            }
            return;
          }

          existentes.add(chave);
          alteracoes.pistas.push(limpa);
        });
    } else {
      avisos.push('A lista de pistas recebida era inválida.');
    }
  }

  if (
    mudancasMundo.segredoRevelado !== undefined &&
    mudancasMundo.segredoRevelado !== null
  ) {
    const id = texto(mudancasMundo.segredoRevelado, 80);
    const segredo = (Array.isArray(contexto?.segredos)
      ? contexto.segredos
      : []
    ).find(item => item?.id === id);

    if (!segredo) {
      avisos.push('O segredo informado não existe nesta campanha.');
    } else if (segredo.revelado) {
      avisos.push('O segredo informado já foi revelado.');
    } else if (id) {
      alteracoes.segredoRevelado = id;
    }
  }

  if (Array.isArray(mudancasMundo.npcs)) {
    const processados = new Set();

    mudancasMundo.npcs.slice(0, MAX_NPC_POR_TURNO).forEach(entrada => {
      if (!entrada || typeof entrada !== 'object') {
        avisos.push('Uma entrada de NPC inválida foi ignorada.');
        return;
      }

      const querProcedural =
        entrada.procedural === true || entrada.origem === 'procedural';
      let personagem = resolverPersonagem(entrada.id, contexto);

      if (!personagem && entrada.nome) {
        personagem = resolverPersonagem(entrada.nome, contexto);
      }

      if (!personagem && querProcedural) {
        const nome = texto(
          entrada.nome || entrada.id,
          MAX_CARACTERES_NOME_PROCEDURAL,
        );
        const id = slug(entrada.id || nome);

        if (!id || !nome) {
          avisos.push('Um personagem procedural sem nome/id válido foi ignorado.');
          return;
        }

        personagem = {
          id,
          nome,
          status: 'vivo',
          local: novo.jogador.localAtual || null,
          original: true,
          procedural: true,
        };

        if (Array.isArray(contexto.npcs)) {
          contexto.npcs.push({
            id,
            nome,
            procedural: true,
            origem: 'procedural',
            local: novo.jogador.localAtual || null,
          });
        }
      }

      if (!personagem) {
        const id =
          typeof entrada.id === 'string' ? entrada.id.slice(0, 80) : '???';
        avisos.push(`NPC desconhecido descartado: ${id}.`);
        violacoesGraves.push(
          `O narrador tentou usar um NPC que não existe na base: ${id}.`,
        );
        return;
      }

      if (processados.has(personagem.id)) {
        avisos.push(`O NPC ${personagem.nome} apareceu duas vezes no turno.`);
        return;
      }
      processados.add(personagem.id);

      const estadoExistente = novo.personagens[personagem.id];
      const localDoNpc = estadoExistente
        ? estadoExistente.local
        : personagem.local;

      if (localDoNpc && localDoNpc !== novo.jogador.localAtual) {
        avisos.push(
          `O NPC ${personagem.nome} não está na cena atual e foi ignorado.`,
        );
        return;
      }

      const estado = personagem.procedural
        ? garantirProcedural(novo, personagem, entrada)
        : garantirPersonagem(novo, personagem);
      const alterou = { id: personagem.id };

      if (typeof entrada.vivo === 'boolean' && entrada.vivo !== estado.vivo) {
        if (!eventoJustifica(resumoEvento, personagem)) {
          avisos.push(
            `Morte/ressurreição de ${personagem.nome} sem justificativa no evento.`,
          );
          violacoesGraves.push(
            `O narrador mudou a vida de ${personagem.nome} sem justificar no evento.`,
          );
        } else {
          estado.vivo = entrada.vivo;
          alterou.vivo = entrada.vivo;
          personagensDoEvento.add(personagem.id);
          houveMudancaDeVida = true;
          if (!entrada.vivo) {
            estado.hostil = false;
          }
        }
      }

      if (typeof entrada.hostil === 'boolean') {
        const mudouHostil = entrada.hostil !== estado.hostil;
        estado.hostil = entrada.hostil;
        if (mudouHostil) {
          personagensDoEvento.add(personagem.id);
        }
        if (entrada.hostil) {
          const motivo =
            texto(
              entrada.hostilMotivo || entrada.memoria || resumoEvento,
              MAX_CARACTERES_MEMORIA,
            ) || 'Conflito recente com o jogador.';
          estado.hostilMotivo = motivo;
          alterou.hostil = true;
        } else {
          estado.hostilMotivo = null;
          alterou.hostil = false;
        }
      }

      if (typeof entrada.aliado === 'boolean') {
        const mudouAliado = entrada.aliado !== estado.aliado;
        estado.aliado = entrada.aliado;
        alterou.aliado = entrada.aliado;
        if (mudouAliado) {
          personagensDoEvento.add(personagem.id);
        }
      }

      const memoria = texto(entrada.memoria, MAX_CARACTERES_MEMORIA);
      if (memoria) {
        const localDaCena = novo.jogador.localAtual;
        const presente = estado.vivo && estado.local === localDaCena;
        if (!presente) {
          avisos.push(
            `Memória de ${personagem.nome} descartada: ele não está na cena.`,
          );
        } else {
          const antes = estado.memorias.length;
          estado.memorias = adicionarMemoria(estado.memorias, memoria);
          if (estado.memorias.length !== antes) {
            alterou.memoria = memoria;
            personagensDoEvento.add(personagem.id);
          }
        }
      }

      if (
        entrada.hostil === undefined &&
        acaoAtaca &&
        estado.vivo &&
        estado.local === novo.jogador.localAtual &&
        !estado.aliado
      ) {
        estado.hostil = true;
        estado.hostilMotivo =
          memoria ||
          resumoEvento ||
          `Ação do jogador: ${texto(contexto.acao, MAX_CARACTERES_MEMORIA)}`;
        alterou.hostil = true;
        personagensDoEvento.add(personagem.id);
      }

      if (Object.keys(alterou).length > 1) {
        npcsAlterados.push(alterou);
      }
    });
  } else if (mudancasMundo.npcs !== undefined) {
    avisos.push('A lista de NPCs era inválida e foi ignorada.');
  }

  const combateProposto =
    mudancasMundo.combate &&
    typeof mudancasMundo.combate === 'object' &&
    !Array.isArray(mudancasMundo.combate)
      ? mudancasMundo.combate
      : typeof mudancasMundo.combate === 'string' &&
          mudancasMundo.combate.trim()
        ? { iniciar: true, npcId: mudancasMundo.combate }
        : null;
  const querIniciarExplicito = combateProposto?.iniciar === true;
  const tipoEventoNormalizado = normalizarTipoEvento(tipoEventoBruto || '');

  const alvoDeCombateValido = idBruto => {
    const id = texto(idBruto, 80);
    if (!id) {
      return null;
    }
    const alvo = resolverPersonagem(id, contexto);
    if (!alvo) {
      return null;
    }
    const estado = novo.personagens[alvo.id];
    if (!estado || estado.vivo === false) {
      return null;
    }
    const localDoAlvo = estado.local || alvo.local || null;
    if (localDoAlvo && localDoAlvo !== novo.jogador.localAtual) {
      return null;
    }
    return {
      id: alvo.id,
      nome: estado.nome || alvo.nome || alvo.id,
    };
  };

  if (novo.combate?.ativo) {
    if (querIniciarExplicito) {
      avisos.push('Já existe um combate ativo; o novo confronto foi ignorado.');
    }
  } else if (contexto?.bloquearCombate !== true) {
    let alvoCombate = null;
    let tentativaExplicita = false;

    if (querIniciarExplicito) {
      tentativaExplicita = true;
      alvoCombate = alvoDeCombateValido(
        combateProposto.npcId || combateProposto.id,
      );
      if (!alvoCombate) {
        avisos.push(
          'Combate ignorado: o NPC proposto não está presente, está morto ou não existe.',
        );
      }
    }

    if (!alvoCombate && !tentativaExplicita) {
      const querCombate =
        tipoEventoNormalizado === 'combate' || acaoAtaca;
      if (querCombate) {
        const candidatos = [];
        const adicionarCandidato = id => {
          if (id && !candidatos.includes(id)) {
            candidatos.push(id);
          }
        };
        (Array.isArray(personagensEventoBrutos)
          ? personagensEventoBrutos
          : []
        ).forEach(adicionarCandidato);
        if (Array.isArray(mudancasMundo.npcs)) {
          mudancasMundo.npcs.forEach(entrada => {
            if (!entrada || typeof entrada !== 'object') {
              return;
            }
            adicionarCandidato(entrada.id);
            if (!entrada.id && entrada.nome) {
              adicionarCandidato(entrada.nome);
            }
          });
        }
        Object.entries(novo.personagens).forEach(([id, estado]) => {
          const presente =
            !estado?.local || estado.local === novo.jogador.localAtual;
          if (estado?.hostil && estado.vivo !== false && presente) {
            adicionarCandidato(id);
          }
        });
        for (const candidato of candidatos) {
          const valido = alvoDeCombateValido(candidato);
          if (valido) {
            alvoCombate = valido;
            break;
          }
        }
      }
    }

    if (alvoCombate) {
      const combate = iniciarCombate(
        {
          personagem: contexto?.personagem || {},
          inimigo: { id: alvoCombate.id, nome: alvoCombate.nome },
        },
        contexto?.universo || {},
      );
      combate.inimigo.id = alvoCombate.id;
      combate.inimigo.nome = alvoCombate.nome;
      novo.combate = combate;
      alteracoes.combateIniciado = {
        npcId: alvoCombate.id,
        nome: alvoCombate.nome,
      };
      personagensDoEvento.add(alvoCombate.id);
    }
  }

  const houveOutraMudanca =
    personagensDoEvento.size > 0 ||
    alteracoes.localAtual ||
    alteracoes.frutaComida ||
    alteracoes.recompensa !== 0 ||
    Object.keys(hakiAlterado).length > 0 ||
    Boolean(alteracoes.combateIniciado);

  const resumoFinal =
    resumoEvento ||
    (houveOutraMudanca
      ? texto(
          contexto.acao
            ? `Ação do jogador: ${contexto.acao}`
            : 'Uma consequência local foi registrada.',
          MAX_CARACTERES_EVENTO,
        )
      : '');

  if (resumoFinal) {
    const tipoFinal = normalizarTipoEvento(
      tipoEventoBruto ||
        inferirTipoEvento({
          acaoAtaca,
          alteracoes,
          personagens: personagensDoEvento,
          houveMudancaDeVida,
        }),
    );
    const causaId = resolverCausaEvento(
      causaEventoBruta,
      novo.eventos,
      contexto.sugestaoProcedural,
    );

    if (causaEventoBruta && !causaId) {
      avisos.push('A causa informada para o evento não existe e foi descartada.');
    }

    const origemPadrao =
      causaId && contexto.sugestaoProcedural?.id === causaId
        ? 'procedural'
        : causaId
          ? 'consequencia'
          : 'jogador';
    let origemFinal = normalizarOrigemEvento(
      origemEventoBruto,
      origemPadrao,
    );
    if (origemFinal === 'procedural' && !contexto.sugestaoProcedural) {
      origemFinal = 'jogador';
    }

    const personagensFinal = idsDoEvento(
      personagensEventoBrutos,
      contexto,
      [...personagensDoEvento],
    );
    const ordem = novo.procedural.contadorEventos + 1;
    const idSugerido = texto(idEventoBruto, 80);
    const idGerado = `evt-${ordem}-${hashString(
      `${resumoFinal}|${tipoFinal}|${novo.jogador.localAtual || ''}|${
        causaId || ''
      }`,
    ).toString(36)}`;
    let idFinal = idSugerido || idGerado;

    if (idSugerido && novo.eventos.some(evento => evento.id === idSugerido)) {
      avisos.push(`O evento ${idSugerido} já existe e não foi duplicado.`);
    } else {
      let sufixo = 2;
      while (novo.eventos.some(evento => evento.id === idFinal)) {
        idFinal = `${idSugerido || idGerado}-${sufixo}`;
        sufixo += 1;
      }

      const eventoFinal = {
        id: idFinal,
        ordem,
        tipo: tipoFinal,
        resumo: resumoFinal,
        personagens: personagensFinal,
        causaId,
        origem: origemFinal,
        local: novo.jogador.localAtual || null,
        em: agora,
      };

      if (temEventoEquivalente(novo.eventos, eventoFinal, 2)) {
        avisos.push('Um evento equivalente já estava registrado e foi ignorado.');
      } else {
        novo.eventos = [...novo.eventos, eventoFinal].slice(-MAX_EVENTOS);
        novo.procedural.contadorEventos = Math.max(
          novo.procedural.contadorEventos,
          ordem,
        );
        alteracoes.evento = resumoFinal;
        alteracoes.eventoDetalhado = eventoFinal;
      }
    }
  }

  novo.atualizadoEm = agora;

  return {
    valido: violacoesGraves.length === 0,
    mundo: novo,
    avisos,
    violacoesGraves,
    alteracoes,
  };
}

export default validarMundo;
