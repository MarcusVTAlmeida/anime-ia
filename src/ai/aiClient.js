import configuracaoPadrao from './config.json';
import { obterRespostaSimulada } from '../mocks';
import { obterAuth } from '../services/firebase';

/**
 * ÚNICO ponto de chamada de IA do app.
 *
 * - Em modo "mock", retorna uma resposta simulada local.
 * - Em modo "remoto", autentica no Firebase e chama o Worker proxy; o app
 *   nunca embute chave de provedor de IA.
 * - Se o proxy falhar, a resposta simulada mantém o jogo funcionando.
 * - Independentemente da origem, a resposta passa por validarRespostaIA.
 *
 * O projeto roda no plano Spark e não usa Cloud Functions.
 */

const TIMEOUT_PADRAO_MS = 30000;
const MAX_TENTATIVAS_REMOTAS = 2;
const AVISO_FALLBACK_IA =
  'IA real indisponível agora. A cena continuou em modo simulado.';
const AVISO_PROXY_AUSENTE =
  'IA real ainda não configurada. A cena continuou em modo simulado.';
const AVISO_AUTH_IA =
  'Entre na sua conta para usar a IA real. A cena continuou em modo simulado.';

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
const MAX_NOME_PROCEDURAL = 80;
const MAX_PAPEL_PROCEDURAL = 80;
const MAX_ESSENCIA_PROCEDURAL = 300;

let configuracaoRuntime = {};

export function configurarIA(parcial = {}) {
  configuracaoRuntime = { ...configuracaoRuntime, ...parcial };
}

export function obterConfigIA() {
  const runtime = { ...configuracaoPadrao, ...configuracaoRuntime };
  delete runtime.apiKey;
  return runtime;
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

        const procedurais =
          item.procedural === true || item.origem === 'procedural';
        const nome = textoLimpo(item.nome, MAX_NOME_PROCEDURAL);
        const id =
          textoLimpo(item.id, 80) || (procedurais ? nome : '');
        const chave = id.toLowerCase();

        if (!id || vistos.has(chave)) {
          return null;
        }
        vistos.add(chave);

        const npc = { id };
        ['hostil', 'aliado', 'vivo'].forEach(chaveNpc => {
          const valor = numeroBooleano(item[chaveNpc]);
          if (valor !== undefined) {
            npc[chaveNpc] = valor;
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
        if (procedurais) {
          npc.procedural = true;
          npc.origem = 'procedural';
          if (nome) {
            npc.nome = nome;
          }
          const papel = textoLimpo(item.papel, MAX_PAPEL_PROCEDURAL);
          if (papel) {
            npc.papel = papel;
          }
          const essencia = textoLimpo(
            item.essencia,
            MAX_ESSENCIA_PROCEDURAL,
          );
          if (essencia) {
            npc.essencia = essencia;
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

  ['objetivoAtual', 'proximoPasso'].forEach(chave => {
    if (Object.prototype.hasOwnProperty.call(bruto, chave)) {
      mundo[chave] =
        typeof bruto[chave] === 'string'
          ? textoLimpo(bruto[chave], 300) || null
          : null;
    }
  });

  if (Array.isArray(bruto.pistas)) {
    const vistos = new Set();
    mundo.pistas = bruto.pistas
      .map(pista => textoLimpo(pista, 240))
      .filter(pista => {
        const chave = pista.toLowerCase();
        if (!pista || vistos.has(chave)) {
          return false;
        }
        vistos.add(chave);
        return true;
      })
      .slice(0, 3);
  }

  if (Object.prototype.hasOwnProperty.call(bruto, 'segredoRevelado')) {
    mundo.segredoRevelado =
      typeof bruto.segredoRevelado === 'string'
        ? textoLimpo(bruto.segredoRevelado, 80) || null
        : null;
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
    inicio: contexto.inicio,
    sugestaoProcedural: contexto.sugestaoProcedural,
  });

  return {
    ...resposta,
    mundo: normalizarMundoResposta(resposta.mundo),
  };
}

function obterProxyUrl(config) {
  const url = String(config?.proxyUrl || '').trim();
  if (!url) {
    return '';
  }
  if (/SEU-WORKER|SEU_DOMINIO|exemplo\.workers\.dev/i.test(url)) {
    return '';
  }
  return url;
}

export async function obterStatusModelos() {
  const config = obterConfigIA();
  const proxyUrl = obterProxyUrl(config);

  if (
    config.modo !== 'remoto' ||
    !proxyUrl ||
    typeof fetch !== 'function'
  ) {
    return null;
  }

  try {
    const resposta = await fetch(
      `${String(proxyUrl).replace(/\/+$/, '')}/status`,
      { headers: { Accept: 'application/json' } },
    );

    if (!resposta.ok) {
      return null;
    }

    const dados = await resposta.json();
    return {
      principal:
        typeof dados?.principal === 'string' ? dados.principal : null,
      ordem: Array.isArray(dados?.ordem)
        ? dados.ordem.filter(item => typeof item === 'string')
        : [],
      atualizadoEm:
        typeof dados?.atualizadoEm === 'string'
          ? dados.atualizadoEm
          : null,
    };
  } catch {
    return null;
  }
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
    return 'Sua sessão expirou. Entre novamente para usar a IA real.';
  }
  if (status === 402) {
    return 'A conta da IA está sem créditos. Verifique seu plano ou faturamento.';
  }
  if (status === 413) {
    return 'O pedido para a IA ficou grande demais. Tente uma ação mais curta.';
  }
  if (status === 429) {
    return 'Muitas requisições à IA. Aguarde alguns instantes e tente novamente.';
  }
  if (status >= 500) {
    return 'O serviço de IA está indisponível no momento. Tente novamente mais tarde.';
  }
  return `Não foi possível falar com a IA (HTTP ${status}).`;
}

function montarMensagensRemotas(payload) {
  return [
    {
      role: 'system',
      content:
        'Responda somente com um objeto JSON válido, sem markdown e sem texto fora do JSON.',
    },
    {
      role: 'user',
      content: payload.prompt,
    },
  ];
}

async function obterIdTokenProxy() {
  try {
    const auth = obterAuth();
    const instancia = auth ? auth() : null;
    const usuario = instancia?.currentUser;

    if (!usuario || typeof usuario.getIdToken !== 'function') {
      throw criarErroRemoto(
        'auth',
        'Entre na sua conta para usar a IA real.',
      );
    }

    const token = await usuario.getIdToken();
    if (typeof token !== 'string' || !token.trim()) {
      throw criarErroRemoto(
        'auth',
        'Sua sessão expirou. Entre novamente para usar a IA real.',
      );
    }

    return token.trim();
  } catch (erro) {
    if (erro?.remoto) {
      throw erro;
    }
    throw criarErroRemoto(
      'auth',
      'Entre na sua conta para usar a IA real.',
      { causa: erro },
    );
  }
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
    const idToken = await obterIdTokenProxy();

    const resposta = await fetch(config.proxyUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${idToken}`,
        'User-Agent': 'anime-ia/0.0.1',
      },
      body: JSON.stringify({
        messages: montarMensagensRemotas(payload),
        tarefa: payload.tarefa || 'turno',
      }),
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

    const modelo =
      resposta.headers?.get?.('x-anime-ia-model') || null;
    const origem =
      resposta.headers?.get?.('x-anime-ia-origem') || null;
    const conteudo =
      corpo?.choices?.[0]?.message?.content ??
      corpo?.content ??
      corpo?.resposta ??
      corpo?.narrativa ??
      corpo;

    try {
      const validada = validarRespostaIA(conteudo, {
        limiteVida: payload.limites?.variacaoVidaPorTurno,
        limiteItens: payload.limites?.itensPorTurno,
      });

      return {
        ...validada,
        modelo,
        origem,
      };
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

function deveRepetirChamadaRemota(erro) {
  if (!erro?.remoto) {
    return false;
  }

  // O Worker já tenta vários modelos. Repetir um 502/504 inteiro só faria o
  // jogador esperar de novo sem aumentar as chances de sucesso.
  if (erro.codigo === 'rede') {
    return true;
  }
  if (erro.codigo === 'http') {
    return erro.status === 429 || erro.status === 503;
  }

  return false;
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

      if (
        tentativa < MAX_TENTATIVAS_REMOTAS &&
        deveRepetirChamadaRemota(erro)
      ) {
        await esperar(300);
        continue;
      }

      break;
    }
  }

  throw criarErroRemoto(
    ultimoErro?.codigo || 'rede',
    ultimoErro?.message ||
      'Não foi possível falar com a IA. Verifique sua conexão.',
    { status: ultimoErro?.status, causa: ultimoErro },
  );
}

function respostaMock(payload, aviso = null) {
  const resposta = validarRespostaIA(respostaSimulada(payload), {
    limiteVida: payload.limites?.variacaoVidaPorTurno,
    limiteItens: payload.limites?.itensPorTurno,
  });

  return aviso ? { ...resposta, aviso } : resposta;
}

/**
 * Fallback seguro quando o proxy falha: mantém a narrativa/escolhas do mock,
 * mas não aplica dano, item ou mudança de mundo causados por uma chamada que
 * não chegou à IA real.
 */
function respostaFallbackMock(payload, aviso) {
  const resposta = respostaMock(payload);

  return {
    ...resposta,
    mudancas: { vida: 0, itens: [] },
    mundo: {},
    aviso,
  };
}

export async function gerarTurno(payload = {}) {
  const config = obterConfigIA();
  const proxyUrl = obterProxyUrl(config);
  const remotoSolicitado = config.modo === 'remoto';

  if (!remotoSolicitado) {
    return respostaMock(payload);
  }

  if (!proxyUrl) {
    avisarFallbackRemoto('proxyUrl ausente em src/ai/config.json.');
    return respostaFallbackMock(payload, AVISO_PROXY_AUSENTE);
  }

  if (!payload.prompt) {
    throw new ErroIA('O prompt do turno está vazio.');
  }

  try {
    return await chamarRemoto(payload, { ...config, proxyUrl });
  } catch (erro) {
    avisarFallbackRemoto(
      erro?.message || 'Não foi possível concluir a chamada de IA real.',
    );
    return respostaFallbackMock(
      payload,
      erro?.codigo === 'auth' ? AVISO_AUTH_IA : AVISO_FALLBACK_IA,
    );
  }
}
