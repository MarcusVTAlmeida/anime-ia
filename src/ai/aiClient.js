import configuracaoPadrao from './config.json';
import { obterRespostaSimulada } from '../mocks';
import {
  funcoesDisponiveis,
  obterFunctions,
} from '../services/firebase';

/**
 * ÚNICO ponto de chamada de IA do app.
 *
 * - Em modo "mock" (padrão), retorna uma resposta simulada local.
 * - Em modo "funcao", chama a Cloud Function autenticada `gerarTurnoIA`.
 * - O modo "remoto" direto é legado/testes e só funciona com apiKey em
 *   configurarIA em tempo de execução; o app não embute chave.
 * - Independentemente da origem, a resposta passa por validarRespostaIA.
 */

const TIMEOUT_PADRAO_MS = 30000;
const TEMPERATURA_REMOTA = 0.7;
const MAX_TENTATIVAS_REMOTAS = 2;

let avisoFallbackEmitido = false;

function avisarFallbackRemoto(motivo) {
  if (avisoFallbackEmitido) {
    return;
  }
  avisoFallbackEmitido = true;
  // Nunca inclua chave, headers ou corpo da requisição neste aviso.
  console.warn(`[IA] ${motivo} Usando modo mock.`);
}

export class ErroIA extends Error {
  constructor(mensagem) {
    super(mensagem);
    this.name = 'ErroIA';
  }
}

const LIMITE_VIDA = 20;
const LIMITE_ITENS = 3;
const MAX_NARRATIVA = 2000;
const MAX_ESCOLHA = 160;
const MAX_ITEM = 48;
const MAX_MEMORIA_NPC = 240;
const MAX_EVENTO = 300;
const MAX_NPCS_RESPOSTA = 8;

let configuracaoRuntime = {};

export function configurarIA(parcial = {}) {
  configuracaoRuntime = { ...configuracaoRuntime, ...parcial };
}

export function obterConfigIA() {
  const runtime = { ...configuracaoPadrao, ...configuracaoRuntime };
  const chaveRuntime =
    typeof configuracaoRuntime.apiKey === 'string'
      ? configuracaoRuntime.apiKey.trim()
      : '';

  return {
    ...runtime,
    apiKey: chaveRuntime,
  };
}

function textoLimpo(valor, maximo) {
  return typeof valor === 'string' ? valor.trim().slice(0, maximo) : '';
}

export function extrairJSON(bruto) {
  if (bruto && typeof bruto === 'object' && !Array.isArray(bruto)) {
    return bruto;
  }

  if (typeof bruto !== 'string') {
    throw new ErroIA('A IA não retornou um objeto JSON.');
  }

  let texto = bruto.trim();
  const bloco = texto.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (bloco) {
    texto = bloco[1].trim();
  }

  const inicio = texto.indexOf('{');
  const fim = texto.lastIndexOf('}');

  if (inicio === -1 || fim === -1 || fim <= inicio) {
    throw new ErroIA('A resposta da IA não contém um objeto JSON.');
  }

  try {
    return JSON.parse(texto.slice(inicio, fim + 1));
  } catch (erro) {
    throw new ErroIA('A resposta da IA não é um JSON válido.');
  }
}

function numeroBooleano(valor) {
  return typeof valor === 'boolean' ? valor : undefined;
}

function listaDeIds(valor, maximo = 8) {
  if (!Array.isArray(valor)) {
    return [];
  }

  const vistos = new Set();
  return valor
    .map(item => textoLimpo(item, 80))
    .filter(item => {
      if (!item || vistos.has(item)) {
        return false;
      }
      vistos.add(item);
      return true;
    })
    .slice(0, maximo);
}

/**
 * Normaliza apenas o formato do campo "mundo" proposto pela IA.
 * A validação canônica (ids, frutas, mortos, memórias) é feita por
 * engine/worldRules.js; aqui não se decide nada, só se limpa o formato.
 */
export function normalizarMundoResposta(bruto) {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) {
    return null;
  }

  const mundo = {};

  if (Object.prototype.hasOwnProperty.call(bruto, 'localAtual')) {
    if (typeof bruto.localAtual === 'string') {
      const local = textoLimpo(bruto.localAtual, 80);
      mundo.localAtual = local || null;
    } else if (bruto.localAtual === null) {
      mundo.localAtual = null;
    }
  }

  if (Array.isArray(bruto.npcs)) {
    const vistos = new Set();
    mundo.npcs = bruto.npcs
      .slice(0, MAX_NPCS_RESPOSTA)
      .map(item => {
        if (!item || typeof item !== 'object') {
          return null;
        }
        const id = textoLimpo(item.id, 80);
        if (!id || vistos.has(id)) {
          return null;
        }
        vistos.add(id);

        const npc = { id };
        ['hostil', 'aliado', 'vivo'].forEach(chave => {
          const valor = numeroBooleano(item[chave]);
          if (valor !== undefined) {
            npc[chave] = valor;
          }
        });
        if (typeof item.memoria === 'string') {
          const memoria = textoLimpo(item.memoria, MAX_MEMORIA_NPC);
          if (memoria) {
            npc.memoria = memoria;
          }
        }
        if (typeof item.hostilMotivo === 'string') {
          const motivo = textoLimpo(item.hostilMotivo, MAX_MEMORIA_NPC);
          if (motivo) {
            npc.hostilMotivo = motivo;
          }
        }
        return npc;
      })
      .filter(Boolean);
  }

  if (Object.prototype.hasOwnProperty.call(bruto, 'frutaComida')) {
    mundo.frutaComida =
      typeof bruto.frutaComida === 'string'
        ? textoLimpo(bruto.frutaComida, 80) || null
        : null;
  }

  if (bruto.haki && typeof bruto.haki === 'object' && !Array.isArray(bruto.haki)) {
    const haki = {};
    ['observacao', 'armamento', 'rei'].forEach(chave => {
      const valor = bruto.haki[chave];
      if (typeof valor === 'boolean') {
        haki[chave] = valor;
      } else if (typeof valor === 'number' && Number.isFinite(valor)) {
        haki[chave] = Math.max(0, Math.min(5, Math.round(valor)));
      } else if (typeof valor === 'string' && valor.trim()) {
        haki[chave] = textoLimpo(valor, 24);
      }
    });
    mundo.haki = haki;
  }

  if (
    Object.prototype.hasOwnProperty.call(bruto, 'recompensa') &&
    bruto.recompensa !== null &&
    bruto.recompensa !== undefined
  ) {
    const recompensa = Number(bruto.recompensa);
    if (Number.isFinite(recompensa)) {
      mundo.recompensa = Math.round(recompensa);
    }
  }

  if (Object.prototype.hasOwnProperty.call(bruto, 'evento')) {
    const eventoBruto = bruto.evento;
    const eventoObjeto =
      eventoBruto && typeof eventoBruto === 'object' && !Array.isArray(eventoBruto)
        ? eventoBruto
        : {};
    mundo.evento = textoLimpo(
      typeof eventoBruto === 'string' ? eventoBruto : eventoObjeto.resumo,
      MAX_EVENTO,
    );
  }

  const eventoTipo = bruto.eventoTipo ?? bruto.evento?.tipo;
  if (typeof eventoTipo === 'string') {
    mundo.eventoTipo = textoLimpo(eventoTipo, 40);
  }

  const eventoCausaId =
    bruto.eventoCausaId ?? bruto.evento?.causaId ?? null;
  if (eventoCausaId === null) {
    mundo.eventoCausaId = null;
  } else if (typeof eventoCausaId === 'string') {
    mundo.eventoCausaId = textoLimpo(eventoCausaId, 80) || null;
  }

  const eventoOrigem = bruto.eventoOrigem ?? bruto.evento?.origem;
  if (typeof eventoOrigem === 'string') {
    mundo.eventoOrigem = textoLimpo(eventoOrigem, 20);
  }

  const eventoPersonagens =
    bruto.eventoPersonagens ?? bruto.evento?.personagens;
  if (Array.isArray(eventoPersonagens)) {
    mundo.eventoPersonagens = listaDeIds(eventoPersonagens);
  }

  const eventoId = bruto.eventoId ?? bruto.evento?.id;
  if (typeof eventoId === 'string') {
    mundo.eventoId = textoLimpo(eventoId, 80);
  }

  return Object.keys(mundo).length ? mundo : null;
}

export function validarRespostaIA(bruto, opcoes = {}) {
  const objeto = extrairJSON(bruto);
  const limiteVida = Math.max(0, Number(opcoes.limiteVida ?? LIMITE_VIDA));
  const limiteItens = Math.max(0, Number(opcoes.limiteItens ?? LIMITE_ITENS));

  if (!objeto || typeof objeto !== 'object' || Array.isArray(objeto)) {
    throw new ErroIA('A resposta da IA não é um objeto.');
  }

  const narrativa = textoLimpo(objeto.narrativa, MAX_NARRATIVA);
  if (narrativa.length < 1) {
    throw new ErroIA('A resposta da IA não contém narrativa.');
  }

  const vistos = new Set();
  const escolhas = Array.isArray(objeto.escolhas)
    ? objeto.escolhas
        .slice(0, 3)
        .map(escolha => textoLimpo(escolha, MAX_ESCOLHA))
        .filter(escolha => {
          const chave = escolha.toLowerCase();
          if (!escolha || vistos.has(chave)) {
            return false;
          }
          vistos.add(chave);
          return true;
        })
    : [];

  if (escolhas.length === 0) {
    escolhas.push('Observar ao redor com atenção.', 'Seguir em frente.');
  }

  const mudancasBrutas =
    objeto.mudancas && typeof objeto.mudancas === 'object'
      ? objeto.mudancas
      : {};

  let vida = 0;
  if (
    typeof mudancasBrutas.vida === 'number' &&
    Number.isFinite(mudancasBrutas.vida)
  ) {
    vida = Math.max(
      -limiteVida,
      Math.min(limiteVida, Math.round(mudancasBrutas.vida)),
    );
  }

  const itensVistos = new Set();
  const itens = Array.isArray(mudancasBrutas.itens)
    ? mudancasBrutas.itens
        .slice(0, limiteItens)
        .map(item => textoLimpo(item, MAX_ITEM))
        .filter(item => {
          const chave = item.toLowerCase();
          if (!item || itensVistos.has(chave)) {
            return false;
          }
          itensVistos.add(chave);
          return true;
        })
    : [];

  return {
    narrativa,
    escolhas,
    mudancas: {
      vida,
      itens,
    },
    mundo: normalizarMundoResposta(objeto.mundo),
  };
}

function respostaSimulada(payload) {
  const contexto = payload.contexto || {};

  const resposta = obterRespostaSimulada({
    universo: contexto.universo,
    universoId: payload.universoId || contexto.universo?.config?.id,
    personagem: contexto.personagem,
    memoria: contexto.memoria,
    acao: contexto.acao || payload.acao,
    localAtual: contexto.localAtual,
    mundo: contexto.mundo,
    sugestaoProcedural: contexto.sugestaoProcedural,
  });

  return {
    ...resposta,
    mundo: normalizarMundoResposta(resposta.mundo),
  };
}

function montarUrlChatCompletions(baseUrl) {
  const base = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!base) {
    return '';
  }
  return /\/chat\/completions$/i.test(base)
    ? base
    : `${base}/chat/completions`;
}

function criarErroRemoto(codigo, mensagem, extras = {}) {
  const erro = new ErroIA(mensagem);
  erro.remoto = true;
  erro.recuperavel = true;
  erro.codigo = codigo;

  if (extras.status) {
    erro.status = extras.status;
  }
  if (extras.causa) {
    erro.causa = extras.causa;
  }

  return erro;
}

function mensagemHttp(status) {
  if (status === 401) {
    return 'A chave do provedor no servidor foi recusada. Verifique o secret da Cloud Function.';
  }
  if (status === 402) {
    return 'A conta da IA está sem créditos. Verifique seu plano ou faturamento.';
  }
  if (status === 429) {
    return 'Muitas requisições à IA. Aguarde alguns instantes e tente novamente.';
  }
  if (status >= 500) {
    return 'O serviço de IA está indisponível no momento. Tente novamente mais tarde.';
  }
  return `Não foi possível falar com a IA (HTTP ${status}).`;
}

function mensagemFuncao(erro) {
  const codigo = String(erro?.code || '');

  if (codigo.includes('unauthenticated')) {
    return 'Entre na sua conta para usar a IA.';
  }
  if (codigo.includes('resource-exhausted')) {
    return 'Muitas chamadas à IA. Aguarde alguns instantes e tente novamente.';
  }
  if (codigo.includes('failed-precondition')) {
    return 'A IA ainda não está configurada no servidor.';
  }
  if (codigo.includes('invalid-argument')) {
    return 'O pedido enviado para a IA é inválido.';
  }
  if (codigo.includes('unavailable')) {
    return 'O serviço de IA está indisponível no momento.';
  }
  return 'Não foi possível falar com a IA. Tente novamente.';
}

async function chamarFuncaoUmaVez(payload, config) {
  if (!funcoesDisponiveis()) {
    throw criarErroRemoto(
      'funcao',
      'Firebase Functions ainda não está configurado.',
    );
  }

  try {
    const functions = obterFunctions();
    const callable = functions().httpsCallable(
      config.funcaoNome || 'gerarTurnoIA',
    );
    const resposta = await callable({ prompt: payload.prompt });
    const conteudo =
      resposta?.data?.content ??
      resposta?.data?.conteudo ??
      resposta?.data?.resposta ??
      resposta?.data;

    return validarRespostaIA(conteudo, {
      limiteVida: payload.limites?.variacaoVidaPorTurno,
      limiteItens: payload.limites?.itensPorTurno,
    });
  } catch (erro) {
    if (erro?.remoto) {
      throw erro;
    }
    throw criarErroRemoto('funcao', mensagemFuncao(erro), {
      causa: erro,
    });
  }
}

async function chamarFuncao(payload, config) {
  let ultimoErro = null;

  for (
    let tentativa = 1;
    tentativa <= MAX_TENTATIVAS_REMOTAS;
    tentativa += 1
  ) {
    try {
      return await chamarFuncaoUmaVez(payload, config);
    } catch (erro) {
      ultimoErro = erro;
      if (tentativa < MAX_TENTATIVAS_REMOTAS) {
        await esperar(300);
      }
    }
  }

  throw criarErroRemoto(
    'funcao',
    ultimoErro?.message || 'Não foi possível falar com a IA.',
    { causa: ultimoErro },
  );
}

function montarCorpoRemoto(payload, config) {
  return {
    model: config.modelo,
    temperature: TEMPERATURA_REMOTA,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content:
          'Responda somente com um objeto JSON válido, sem markdown e sem texto fora do JSON.',
      },
      {
        role: 'user',
        content: payload.prompt,
      },
    ],
  };
}

function esperar(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function chamarRemotoUmaVez(payload, config) {
  if (typeof fetch !== 'function') {
    throw criarErroRemoto(
      'rede',
      'Não foi possível falar com a IA. Verifique sua conexão.',
    );
  }

  const controller =
    typeof AbortController === 'function' ? new AbortController() : null;
  const timeoutMs = Math.max(
    1000,
    Number(config.timeoutMs) || TIMEOUT_PADRAO_MS,
  );
  const timer = controller
    ? setTimeout(() => controller.abort(), timeoutMs)
    : null;

  try {
    const identificadorSessao = String(
      payload.contexto?.personagem?.id || 'anime_ia',
    )
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 80);

    const cabecalhos = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
      'User-Agent': 'anime-ia/0.0.1',
      'x-opencode-session': `ses_${identificadorSessao || 'anime_ia'}`,
    };

    const resposta = await fetch(montarUrlChatCompletions(config.baseUrl), {
      method: 'POST',
      headers: cabecalhos,
      body: JSON.stringify(montarCorpoRemoto(payload, config)),
      signal: controller ? controller.signal : undefined,
    });

    if (!resposta.ok) {
      throw criarErroRemoto('http', mensagemHttp(resposta.status), {
        status: resposta.status,
      });
    }

    let corpo;
    try {
      corpo = await resposta.json();
    } catch (erro) {
      throw criarErroRemoto(
        'formato',
        'A IA respondeu em um formato inválido. Tente novamente.',
      );
    }

    const conteudo =
      corpo?.choices?.[0]?.message?.content ??
      corpo?.resposta ??
      corpo?.narrativa ??
      corpo;

    try {
      return validarRespostaIA(conteudo, {
        limiteVida: payload.limites?.variacaoVidaPorTurno,
        limiteItens: payload.limites?.itensPorTurno,
      });
    } catch (erro) {
      throw criarErroRemoto(
        'formato',
        'A IA respondeu em um formato inválido. Tente novamente.',
        { causa: erro },
      );
    }
  } catch (erro) {
    if (erro?.remoto) {
      throw erro;
    }
    if (erro?.name === 'AbortError') {
      throw criarErroRemoto(
        'timeout',
        'A IA demorou demais para responder. Tente novamente.',
      );
    }
    throw criarErroRemoto(
      'rede',
      'Não foi possível falar com a IA. Verifique sua conexão.',
      { causa: erro },
    );
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

async function chamarRemoto(payload, config) {
  let ultimoErro = null;

  for (
    let tentativa = 1;
    tentativa <= MAX_TENTATIVAS_REMOTAS;
    tentativa += 1
  ) {
    try {
      return await chamarRemotoUmaVez(payload, config);
    } catch (erro) {
      ultimoErro = erro;
      if (tentativa < MAX_TENTATIVAS_REMOTAS) {
        await esperar(300);
      }
    }
  }

  throw criarErroRemoto(
    ultimoErro?.codigo || 'rede',
    ultimoErro?.message ||
      'Não foi possível falar com a IA. Verifique sua conexão.',
    { status: ultimoErro?.status, causa: ultimoErro },
  );
}

export async function gerarTurno(payload = {}) {
  const config = obterConfigIA();

  if (config.modo === 'funcao') {
    if (!funcoesDisponiveis()) {
      avisarFallbackRemoto('Cloud Function de IA não configurada.');
      return validarRespostaIA(respostaSimulada(payload), {
        limiteVida: payload.limites?.variacaoVidaPorTurno,
        limiteItens: payload.limites?.itensPorTurno,
      });
    }

    if (!payload.prompt) {
      throw new ErroIA('O prompt do turno está vazio.');
    }

    return chamarFuncao(payload, config);
  }

  const remotoSolicitado = config.modo === 'remoto';
  const baseUrl = String(config.baseUrl || config.url || '').trim();
  const modelo = String(config.modelo || '').trim();
  const apiKey = String(config.apiKey || '').trim();
  const podeUsarRemoto =
    remotoSolicitado && Boolean(baseUrl) && Boolean(modelo) && Boolean(apiKey);

  if (remotoSolicitado && !podeUsarRemoto) {
    if (!apiKey) {
      avisarFallbackRemoto(
        'Chave de API ausente; o app não embute chave de provedor.',
      );
    } else {
      avisarFallbackRemoto(
        'baseUrl ou modelo ausente em src/ai/config.json.',
      );
    }
  }

  if (!podeUsarRemoto) {
    return validarRespostaIA(respostaSimulada(payload), {
      limiteVida: payload.limites?.variacaoVidaPorTurno,
      limiteItens: payload.limites?.itensPorTurno,
    });
  }

  if (!payload.prompt) {
    throw new ErroIA('O prompt do turno está vazio.');
  }

  return chamarRemoto(payload, {
    ...config,
    baseUrl,
    modelo,
    apiKey,
  });
}
