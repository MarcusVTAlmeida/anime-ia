import configuracaoPadrao from './config.json';
import { obterRespostaSimulada } from '../mocks';

/**
 * ÚNICO ponto de chamada de IA do app.
 *
 * - Em modo "mock" (padrão), retorna uma resposta simulada local.
 * - Em modo "remoto", lê url/chave/modelo de ./config.json (ou de
 *   configurarIA em tempo de execução). Nenhuma URL ou chave fica no código.
 * - Independentemente da origem, a resposta passa por validarRespostaIA.
 * - As mudanças só são aplicadas pelo validador do engine (estado.js).
 */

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
  return { ...configuracaoPadrao, ...configuracaoRuntime };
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
    mundo.evento =
      typeof bruto.evento === 'string'
        ? textoLimpo(bruto.evento, MAX_EVENTO)
        : '';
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
        .slice(0, 4)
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
  });

  return {
    ...resposta,
    mundo: normalizarMundoResposta(resposta.mundo),
  };
}

function montarCorpoRemoto(payload, config) {
  return {
    model: config.modelo || undefined,
    temperature: 0.8,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'user',
        content: payload.prompt,
      },
    ],
  };
}

async function chamarRemoto(payload, config) {
  if (typeof fetch !== 'function') {
    throw new ErroIA('fetch não está disponível neste ambiente.');
  }

  const controller =
    typeof AbortController === 'function' ? new AbortController() : null;
  const timeoutMs = Math.max(1000, Number(config.timeoutMs) || 20000);
  const timer = controller
    ? setTimeout(() => controller.abort(), timeoutMs)
    : null;

  try {
    const cabecalhos = {
      'Content-Type': 'application/json',
    };

    if (config.chave) {
      cabecalhos.Authorization = `Bearer ${config.chave}`;
    }

    const resposta = await fetch(config.url, {
      method: 'POST',
      headers: cabecalhos,
      body: JSON.stringify(montarCorpoRemoto(payload, config)),
      signal: controller ? controller.signal : undefined,
    });

    if (!resposta.ok) {
      throw new ErroIA(`Falha na chamada de IA (HTTP ${resposta.status}).`);
    }

    const corpo = await resposta.json();
    const conteudo =
      corpo?.choices?.[0]?.message?.content ??
      corpo?.resposta ??
      corpo?.narrativa ??
      corpo;

    return validarRespostaIA(conteudo, {
      limiteVida: payload.limites?.variacaoVidaPorTurno,
      limiteItens: payload.limites?.itensPorTurno,
    });
  } catch (erro) {
    if (erro instanceof ErroIA) {
      throw erro;
    }
    if (erro?.name === 'AbortError') {
      throw new ErroIA('A IA demorou demais para responder.');
    }
    throw new ErroIA('Não foi possível falar com a IA.');
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

export async function gerarTurno(payload = {}) {
  const config = obterConfigIA();
  const podeUsarRemoto =
    config.modo === 'remoto' &&
    typeof config.url === 'string' &&
    config.url.trim().length > 0;

  if (!podeUsarRemoto) {
    return validarRespostaIA(respostaSimulada(payload), {
      limiteVida: payload.limites?.variacaoVidaPorTurno,
      limiteItens: payload.limites?.itensPorTurno,
    });
  }

  if (!payload.prompt) {
    throw new ErroIA('O prompt do turno está vazio.');
  }

  return chamarRemoto(payload, config);
}
