/* global Response */

/**
 * Proxy de IA para o AnimeIA.
 *
 * O app envia um POST autenticado com o ID token do Firebase. O Worker valida
 * esse token na API pública do Firebase e só então chama o provedor OpenCode Go.
 * A chave do provedor fica exclusivamente nos secrets do Worker.
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Expose-Headers': 'X-Anime-IA-Model, X-Anime-IA-Origem',
  'Access-Control-Max-Age': '86400',
};

const MAX_BODY_BYTES = 512 * 1024;

// Trílhas por clima via Openverse (conteúdo CC0/CC-BY). A chave da API é
// opcional: com OPENVERSE_API_KEY os limites são maiores; sem ela o Worker
// usa a cota anônima e o cache em KV evita buscas repetidas.
const MUSIC_OPENVERSE_URL = 'https://api.openverse.org/v1/audio/';
const MUSIC_CACHE_PREFIX = 'music:v2:';
// A lista fica no KV sem expirar. A Openverse só é consultada quando ela está
// ausente ou velha, e o resultado é mesclado ao que já existe para aumentar a
// variedade sem nunca encurtar as playlists.
const MUSIC_REFRESH_MS = 24 * 60 * 60 * 1000;
const MUSIC_RETRY_MS = 60 * 60 * 1000;
const MUSIC_MAX_TRACKS = 40;
export const MUSIC_HUMORES = {
  leitura: {
    consulta: 'calm ambient piano music',
    consultas: [
      'calm ambient piano music',
      'relaxing fantasy music',
      'peaceful orchestral ambient',
      'soft piano study music',
    ],
  },
  tensao: {
    consulta: 'suspense tension thriller loop',
    consultas: [
      'suspense tension thriller loop',
      'dark suspense music',
      'mystery tension ambient',
      'dramatic tension soundtrack',
    ],
  },
  terror: {
    consulta: 'horror dark ambient loop',
    consultas: [
      'horror dark ambient loop',
      'creepy horror music',
      'haunted ambient soundscape',
      'eerie atmosphere music',
    ],
  },
  combate: {
    consulta: 'action adventure battle loop',
    consultas: [
      'action adventure battle loop',
      'epic battle orchestral',
      'intense action percussion',
      'fight scene music',
    ],
  },
  vitoria: {
    consulta: 'victory fanfare heroic',
    consultas: [
      'victory fanfare heroic',
      'triumphant orchestral music',
      'heroic victory loop',
      'celebratory orchestral music',
    ],
  },
  epilogo: {
    consulta: 'emotional piano ambient',
    consultas: [
      'emotional piano ambient',
      'sad emotional soundtrack',
      'melancholic piano music',
      'reflective ambient music',
    ],
  },
};
const DEFAULT_MAX_PROMPT_CHARS = 32000;
// Desafio semanal: prompt maior para usar o máximo da base de conhecimento.
const MAX_PROMPT_CHARS_DESAFIO = 210000;
const MAX_MENSAGENS = 12;
// Normal/RPG: até ~1 minuto no total para tecer a história com qualidade.
// O primeiro modelo pode usar até 45s; o hedge gratuito entra aos 25s e só
// assume aos 45s se o pago ainda não tiver respondido. O desafio semanal ignora
// esses limites (perfil "desafio"): sem tempo máximo e sem hedge.
const TIMEOUT_POR_MODELO_MS = 45000;
const TEMPO_TOTAL_MODELOS_MS = 55000;
const DEFAULT_BASE_URL = 'https://opencode.ai/inference/go/openai/v1';

const GRACE_FREE_MS = 25000;
const GRACE_FREE_ABERTURA_MS = 25000;
const HEDGE_DECIDE_MS = 45000;

// Manutenção automática da fila global.
const LIMITE_FALHAS_CONSECUTIVAS = 2;
const LIMITE_LENTIDAO_CONSECUTIVAS = 3;
const CACHE_ESTADO_MODELOS_MS = 10000;
const CHAVE_ESTADO_MODELOS = 'modelos:v1';
// Catálogo de modelos do provedor (GET /models) cacheado por 10 minutos.
const CACHE_CATALOGO_MS = 10 * 60 * 1000;
const TIMEOUT_CATALOGO_MS = 2000;

// Ordem dos pagos: qualidade de narrativa primeiro, com fallback para modelos
// mais baratos e com maior franquia mensal no Go. Todos caem para o próximo
// da fila em caso de falha, lentidão ou limite.
export const MODELOS_PAGOS = [
  'claude-haiku-5-5',
  'gpt-6-luna',
  'deepseek-v4.1-flash',
  'mimo-v2.6-flash',
  'glm-5.3-flash',
  'qwen3.8-flash',
  'hy4-flash',
  'kimi-k3.2-flash',
  'minimax-m3.1-flash',
  'mimo-v2.6-pro',
  'deepseek-v4.1-flash-fast',
  'glm-5.4',
  'minimax-m4',
  'gpt-5.6-luna',
  'deepseek-v4-pro',
  'glm-5.3',
  'qwen3.7-plus',
  'qwen3.8-max',
  'gemini-4-argon',
  'grok-4.7',
  'kimi-k3.1-pro',
  'kimi-k3',
  'glm-5.3-fast',
  'kimi-k3.1-pro-fast',
  'muse-ember-1.1',
  'subq-savant-1.5',
  'subq-savant-1.4',
];

// Ordem dos gratuitos do melhor para o pior.
export const MODELOS_GRATUITOS = [
  'iceman-contributor-free',
  'beam-contributor',
];

const CATALOGO_PADRAO = { pagos: MODELOS_PAGOS, gratuitos: MODELOS_GRATUITOS };

function obterBaseUrl(env) {
  return String(env?.OPENCODE_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '');
}

function normalizarCatalogo(catalogo) {
  if (!catalogo || typeof catalogo !== 'object') {
    return CATALOGO_PADRAO;
  }

  const vistos = new Set();
  const limpar = lista =>
    (Array.isArray(lista) ? lista : [])
      .map(item => (typeof item === 'string' ? item.trim() : ''))
      .filter(id => {
        if (!id || vistos.has(id)) {
          return false;
        }
        vistos.add(id);
        return true;
      });

  const pagos = limpar(catalogo.pagos);
  const gratuitos = limpar(catalogo.gratuitos);

  if (!pagos.length && !gratuitos.length) {
    return CATALOGO_PADRAO;
  }

  return { pagos, gratuitos };
}

function idsDoCatalogo(catalogo) {
  return [...catalogo.pagos, ...catalogo.gratuitos];
}

function precoNumero(valor) {
  const numero = Number(valor);
  return Number.isFinite(numero) && numero >= 0 ? numero : null;
}

function custoDoModelo(item) {
  const custo = item?.cost?.text;
  const entradaBruta =
    custo?.input && typeof custo.input === 'object'
      ? custo.input.price
      : custo?.input;
  const saidaBruta =
    custo?.output && typeof custo.output === 'object'
      ? custo.output.price
      : custo?.output;
  const entrada = precoNumero(entradaBruta);
  const saida = precoNumero(saidaBruta);

  if (entrada === null && saida === null) {
    return null;
  }

  return { entrada: entrada ?? 0, saida: saida ?? 0 };
}

function custoEstimado(modelo) {
  if (!modelo?.custo) {
    return Number.POSITIVE_INFINITY;
  }
  // O prompt de história é bem maior que a resposta; entrada pesa mais.
  return modelo.custo.entrada * 6 + modelo.custo.saida;
}

/**
 * Lê a resposta de GET /models do provedor e devolve só modelos de chat com
 * saída em texto, já classificados em pagos e gratuitos (custo zero).
 */
export function extrairModelosCatalogo(corpo) {
  const lista = Array.isArray(corpo?.data)
    ? corpo.data
    : Array.isArray(corpo?.models)
      ? corpo.models
      : Array.isArray(corpo)
        ? corpo
        : [];
  const vistos = new Set();
  const modelos = [];

  lista.forEach(item => {
    const id =
      typeof item === 'string'
        ? item.trim()
        : typeof item?.id === 'string'
          ? item.id.trim()
          : '';

    if (!id || vistos.has(id)) {
      return;
    }

    const tipo = typeof item?.type === 'string' ? item.type.trim() : '';
    if (tipo && tipo !== 'chat' && tipo !== 'model') {
      return;
    }

    const saida = item?.modalities?.output;
    if (Array.isArray(saida) && saida.length && !saida.includes('text')) {
      return;
    }

    const custo = custoDoModelo(item);
    const gratuito = custo
      ? custo.entrada === 0 && custo.saida === 0
      : MODELOS_GRATUITOS.includes(id) || /-free$/i.test(id);

    vistos.add(id);
    modelos.push({ id, gratuito, custo });
  });

  return modelos;
}

/**
 * Monta a fila a partir dos modelos que o provedor realmente oferece hoje:
 * primeiro os preferidos conhecidos (na ordem de qualidade), depois os
 * modelos novos pagos do mais barato para o mais caro e, por fim, os
 * gratuitos. Assim, se um modelo fixo sumir, a fila se ajusta sozinha.
 */
export function montarCatalogoDinamico(descobertos) {
  const porId = new Map();

  (Array.isArray(descobertos) ? descobertos : []).forEach(item => {
    const id = typeof item?.id === 'string' ? item.id.trim() : '';
    if (!id || porId.has(id)) {
      return;
    }
    porId.set(id, {
      id,
      gratuito: Boolean(item.gratuito),
      custo: item.custo || null,
    });
  });

  const pagos = [];
  const gratuitos = [];
  const adicionados = new Set();

  const adicionar = id => {
    const modelo = porId.get(id);
    if (!modelo || adicionados.has(id)) {
      return;
    }
    adicionados.add(id);
    if (modelo.gratuito) {
      gratuitos.push(id);
    } else {
      pagos.push(id);
    }
  };

  MODELOS_PAGOS.forEach(adicionar);
  MODELOS_GRATUITOS.forEach(adicionar);

  const restantes = [...porId.values()].filter(
    modelo => !adicionados.has(modelo.id),
  );
  const outrosPagos = restantes
    .filter(modelo => !modelo.gratuito)
    .sort((a, b) => {
      const diferenca = custoEstimado(a) - custoEstimado(b);
      return diferenca !== 0 ? diferenca : a.id.localeCompare(b.id);
    });
  const outrosGratuitos = restantes
    .filter(modelo => modelo.gratuito)
    .sort((a, b) => a.id.localeCompare(b.id));

  outrosPagos.forEach(modelo => {
    adicionados.add(modelo.id);
    pagos.push(modelo.id);
  });
  outrosGratuitos.forEach(modelo => {
    adicionados.add(modelo.id);
    gratuitos.push(modelo.id);
  });

  return { pagos, gratuitos };
}

/** @type {{ chave: string|null, valor: {pagos: string[], gratuitos: string[]}|null, expiraEm: number }} */
let cacheCatalogoModelos = {
  chave: null,
  valor: null,
  expiraEm: 0,
};

export function limparCacheCatalogoModelos() {
  cacheCatalogoModelos = { chave: null, valor: null, expiraEm: 0 };
}

/**
 * Busca os modelos disponíveis no provedor (GET /models), com cache em
 * memória. Se a consulta falhar, usa o último catálogo descoberto ou a lista
 * fixa de emergência — o Worker nunca fica sem modelos por causa disso.
 */
export async function descobrirCatalogoModelos(env, opcoes = {}) {
  const agora = Number.isFinite(opcoes.agora) ? opcoes.agora : Date.now();
  const baseUrl = obterBaseUrl(env);

  if (
    !opcoes.forcar &&
    cacheCatalogoModelos.valor &&
    cacheCatalogoModelos.chave === baseUrl &&
    cacheCatalogoModelos.expiraEm > agora
  ) {
    return cacheCatalogoModelos.valor;
  }

  if (!env?.OPENCODE_API_KEY) {
    return CATALOGO_PADRAO;
  }

  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    Math.max(500, Number(opcoes.timeoutMs) || TIMEOUT_CATALOGO_MS),
  );

  try {
    const resposta = await fetch(`${baseUrl}/models`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${env.OPENCODE_API_KEY}`,
        Accept: 'application/json',
        'User-Agent': 'anime-ia-worker/1.0',
      },
      signal: controller.signal,
    });

    if (!resposta.ok) {
      throw new Error(`HTTP ${resposta.status}`);
    }

    const corpo = await resposta.json();
    const catalogo = montarCatalogoDinamico(extrairModelosCatalogo(corpo));

    if (!catalogo.pagos.length && !catalogo.gratuitos.length) {
      throw new Error('catálogo vazio');
    }

    cacheCatalogoModelos = {
      chave: baseUrl,
      valor: catalogo,
      expiraEm: agora + CACHE_CATALOGO_MS,
    };

    return catalogo;
  } catch (falha) {
    if (cacheCatalogoModelos.valor && cacheCatalogoModelos.chave === baseUrl) {
      return cacheCatalogoModelos.valor;
    }

    console.warn(
      '[worker/ia] não foi possível listar os modelos do provedor; usando a lista fixa',
      falha?.message || falha,
    );
    return CATALOGO_PADRAO;
  } finally {
    clearTimeout(timer);
  }
}

export function ehGratuito(modelo, gratuitos = MODELOS_GRATUITOS) {
  return Array.isArray(gratuitos)
    ? gratuitos.includes(modelo)
    : MODELOS_GRATUITOS.includes(modelo);
}

/**
 * @typedef {Object} EstatisticaModelo
 * @property {number} falhas
 * @property {number} lentidoes
 * @property {boolean} rebaixado
 * @property {string|null} ultimaFalha
 * @property {string|null} ultimoSucesso
 * @property {string|null} ultimoErro
 */

/**
 * @typedef {Object} EstadoModelos
 * @property {number} versao
 * @property {string[]} ordem
 * @property {Record<string, EstatisticaModelo>} estatisticas
 * @property {string} atualizadoEm
 */

/**
 * @returns {EstadoModelos}
 */
export function estadoPadraoModelos(catalogo = CATALOGO_PADRAO) {
  const atual = normalizarCatalogo(catalogo);
  const ordem = idsDoCatalogo(atual);

  return {
    versao: 1,
    ordem,
    estatisticas: Object.fromEntries(
      ordem.map(modelo => [
        modelo,
        {
          falhas: 0,
          lentidoes: 0,
          rebaixado: false,
          ultimaFalha: null,
          ultimoSucesso: null,
          ultimoErro: null,
        },
      ]),
    ),
    atualizadoEm: new Date(0).toISOString(),
  };
}

/**
 * @param {any} bruto
 * @param {{pagos?: string[], gratuitos?: string[]}} [catalogo]
 * @returns {EstadoModelos}
 */
export function normalizarEstadoModelos(
  bruto,
  catalogo = CATALOGO_PADRAO,
) {
  const atual = normalizarCatalogo(catalogo);
  const base = estadoPadraoModelos(atual);

  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) {
    return base;
  }

  const ordemCatalogo = idsDoCatalogo(atual);
  const indiceCatalogo = new Map(
    ordemCatalogo.map((modelo, indice) => [modelo, indice]),
  );
  const vistos = new Set();
  const ordem = [];
  const ordemBruta = Array.isArray(bruto.ordem) ? bruto.ordem : [];

  ordemBruta.forEach(valor => {
    const modelo = typeof valor === 'string' ? valor.trim() : '';
    if (indiceCatalogo.has(modelo) && !vistos.has(modelo)) {
      vistos.add(modelo);
      ordem.push(modelo);
    }
  });

  // Modelos que passaram a existir no provedor entram na posição relativa
  // do catálogo, sem bagunçar a ordem adaptativa dos que já estavam na fila.
  ordemCatalogo.forEach(modelo => {
    if (vistos.has(modelo)) {
      return;
    }

    const indice = indiceCatalogo.get(modelo);
    let posicao = 0;
    ordem.forEach(existente => {
      if (indiceCatalogo.get(existente) < indice) {
        posicao += 1;
      }
    });
    ordem.splice(posicao, 0, modelo);
    vistos.add(modelo);
  });

  /** @type {Record<string, EstatisticaModelo>} */
  const estatisticas = {};
  ordem.forEach(modelo => {
    const brutoStats =
      bruto.estatisticas && typeof bruto.estatisticas === 'object'
        ? bruto.estatisticas[modelo] || {}
        : {};

    estatisticas[modelo] = {
      falhas: Math.max(0, Number(brutoStats.falhas) || 0),
      lentidoes: Math.max(0, Number(brutoStats.lentidoes) || 0),
      rebaixado: Boolean(brutoStats.rebaixado),
      ultimaFalha:
        typeof brutoStats.ultimaFalha === 'string'
          ? brutoStats.ultimaFalha
          : null,
      ultimoSucesso:
        typeof brutoStats.ultimoSucesso === 'string'
          ? brutoStats.ultimoSucesso
          : null,
      ultimoErro:
        typeof brutoStats.ultimoErro === 'string'
          ? brutoStats.ultimoErro.slice(0, 120)
          : null,
    };
  });

  return {
    versao: 1,
    ordem,
    estatisticas,
    atualizadoEm:
      typeof bruto.atualizadoEm === 'string'
        ? bruto.atualizadoEm
        : base.atualizadoEm,
  };
}

export function ordemDisponivelModelos(
  estado,
  catalogo = CATALOGO_PADRAO,
) {
  return normalizarEstadoModelos(estado, catalogo).ordem;
}

function moverModeloParaFim(estado, modelo) {
  estado.ordem = estado.ordem.filter(item => item !== modelo);
  estado.ordem.push(modelo);
}

export function registrarFalhaModelo(
  estado,
  modelo,
  motivo = 'falha',
  agora = Date.now(),
  catalogo = CATALOGO_PADRAO,
) {
  const normalizado = normalizarEstadoModelos(estado, catalogo);
  const stats = normalizado.estatisticas[modelo];
  if (!stats) {
    return normalizado;
  }

  stats.falhas += 1;
  stats.ultimaFalha = new Date(agora).toISOString();
  stats.ultimoErro = String(motivo || 'falha').slice(0, 120);

  if (stats.falhas >= LIMITE_FALHAS_CONSECUTIVAS) {
    stats.falhas = 0;
    stats.lentidoes = 0;
    stats.rebaixado = true;
    moverModeloParaFim(normalizado, modelo);
  }

  normalizado.atualizadoEm = new Date(agora).toISOString();
  return normalizado;
}

export function registrarLentidaoModelo(
  estado,
  modelo,
  agora = Date.now(),
  catalogo = CATALOGO_PADRAO,
) {
  const normalizado = normalizarEstadoModelos(estado, catalogo);
  const stats = normalizado.estatisticas[modelo];
  if (!stats) {
    return normalizado;
  }

  stats.lentidoes += 1;

  if (stats.lentidoes >= LIMITE_LENTIDAO_CONSECUTIVAS) {
    stats.falhas = 0;
    stats.lentidoes = 0;
    stats.rebaixado = true;
    moverModeloParaFim(normalizado, modelo);
  }

  normalizado.atualizadoEm = new Date(agora).toISOString();
  return normalizado;
}

export function registrarSucessoModelo(
  estado,
  modelo,
  agora = Date.now(),
  { promover = true, catalogo = CATALOGO_PADRAO } = {},
) {
  const atual = normalizarCatalogo(catalogo);
  const normalizado = normalizarEstadoModelos(estado, atual);
  const stats = normalizado.estatisticas[modelo];
  if (!stats) {
    return normalizado;
  }

  const estavaRebaixado =
    stats.rebaixado || stats.falhas > 0 || stats.lentidoes > 0;

  stats.falhas = 0;
  stats.lentidoes = 0;
  stats.rebaixado = false;
  stats.ultimoSucesso = new Date(agora).toISOString();
  stats.ultimoErro = null;

  if (
    promover &&
    !ehGratuito(modelo, atual.gratuitos) &&
    estavaRebaixado
  ) {
    const indice = normalizado.ordem.indexOf(modelo);
    if (indice > 0) {
      const anterior = normalizado.ordem[indice - 1];
      normalizado.ordem[indice - 1] = modelo;
      normalizado.ordem[indice] = anterior;
    }
  }

  normalizado.atualizadoEm = new Date(agora).toISOString();
  return normalizado;
}

/** @type {EstadoModelos} */
let estadoMemoriaModelos = estadoPadraoModelos();
/** @type {{ valor: EstadoModelos|null, expiraEm: number }} */
let cacheEstadoModelos = {
  valor: null,
  expiraEm: 0,
};
let avisoKvEmitido = false;

async function lerEstadoModelos(env, catalogo = CATALOGO_PADRAO) {
  const atual = normalizarCatalogo(catalogo);
  const agora = Date.now();
  const temKvGet = typeof env?.MODEL_HEALTH?.get === 'function';

  if (!temKvGet && !avisoKvEmitido) {
    avisoKvEmitido = true;
    console.warn(
      '[worker/ia] MODEL_HEALTH KV ausente; a fila adaptativa fica apenas neste isolate. Adicione o binding para compartilhar entre usuários.',
    );
  }

  if (
    cacheEstadoModelos?.valor &&
    cacheEstadoModelos.expiraEm > agora
  ) {
    return normalizarEstadoModelos(cacheEstadoModelos.valor, atual);
  }

  let bruto = null;

  if (temKvGet) {
    try {
      bruto = await env.MODEL_HEALTH.get(CHAVE_ESTADO_MODELOS, 'json');
    } catch {
      bruto = null;
    }
  }

  const estado = normalizarEstadoModelos(
    bruto || estadoMemoriaModelos || estadoPadraoModelos(atual),
    atual,
  );
  estadoMemoriaModelos = estado;
  cacheEstadoModelos = {
    valor: estado,
    expiraEm: agora + CACHE_ESTADO_MODELOS_MS,
  };

  return normalizarEstadoModelos(estado, atual);
}

async function gravarEstadoModelos(
  env,
  estado,
  ctx,
  catalogo = CATALOGO_PADRAO,
) {
  const normalizado = normalizarEstadoModelos(estado, catalogo);
  estadoMemoriaModelos = normalizado;
  cacheEstadoModelos = {
    valor: normalizado,
    expiraEm: Date.now() + CACHE_ESTADO_MODELOS_MS,
  };

  if (typeof env?.MODEL_HEALTH?.put !== 'function') {
    return;
  }

  let promessa;

  try {
    promessa = Promise.resolve(
      env.MODEL_HEALTH.put(
        CHAVE_ESTADO_MODELOS,
        JSON.stringify(normalizado),
      ),
    ).catch(() => {});
  } catch {
    return;
  }

  if (typeof ctx?.waitUntil === 'function') {
    ctx.waitUntil(promessa);
    return;
  }

  await promessa;
}

function json(dados, status = 200) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

function erro(mensagem, status = 400) {
  return json({ error: mensagem }, status);
}

function normalizarMensagens(dados, maxPromptChars) {
  const mensagensBrutas = Array.isArray(dados?.messages)
    ? dados.messages
    : Array.isArray(dados?.mensagens)
      ? dados.mensagens
      : null;

  if (mensagensBrutas) {
    const mensagens = mensagensBrutas
      .slice(0, MAX_MENSAGENS)
      .map(item => {
        const role = ['system', 'user', 'assistant'].includes(item?.role)
          ? item.role
          : 'user';
        const content =
          typeof item?.content === 'string' ? item.content.trim() : '';
        return content
          ? { role, content: content.slice(0, maxPromptChars) }
          : null;
      })
      .filter(Boolean);

    const total = mensagens.reduce(
      (soma, item) => soma + item.content.length,
      0,
    );
    return mensagens.length && total <= maxPromptChars ? mensagens : null;
  }

  if (typeof dados?.prompt === 'string' && dados.prompt.trim()) {
    const prompt = dados.prompt
      .trim()
      .slice(0, Math.max(1000, maxPromptChars - 200));
    return [
      {
        role: 'system',
        content:
          'Responda somente com um objeto JSON válido, sem markdown e sem texto fora do JSON.',
      },
      { role: 'user', content: prompt },
    ];
  }

  return null;
}

async function validarIdToken(idToken, env) {
  if (!env.FIREBASE_API_KEY) {
    throw new Error('FIREBASE_API_KEY ausente no Worker.');
  }

  const resposta = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
      env.FIREBASE_API_KEY,
    )}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    },
  );

  if (!resposta.ok) {
    return null;
  }

  let corpo;
  try {
    corpo = await resposta.json();
  } catch {
    return null;
  }

  const usuario = Array.isArray(corpo?.users) ? corpo.users[0] : null;
  if (!usuario?.localId || usuario.disabled) {
    return null;
  }

  return String(usuario.localId);
}

/**
 * @param {any[]} mensagens
 * @param {any} env
 * @param {any} uid
 * @param {string} modelo
 * @param {number} [timeoutMs]
 * @param {AbortController|null} [controllerExterno]
 */
async function chamarProvedor(
  mensagens,
  env,
  uid,
  modelo,
  timeoutMs = TIMEOUT_POR_MODELO_MS,
  controllerExterno = null,
) {
  if (!env.OPENCODE_API_KEY) {
    return {
      ok: false,
      status: 0,
      motivo: 'OPENCODE_API_KEY ausente',
      modelo,
    };
  }

  const baseUrl = obterBaseUrl(env);
  const controller = controllerExterno || new AbortController();
  const inicio = Date.now();
  let motivoAbort = null;
  // timeoutMs <= 0 significa sem limite de tempo (perfil desafio).
  const timer =
    Number(timeoutMs) > 0
      ? setTimeout(() => {
          motivoAbort = 'timeout';
          controller.abort();
        }, Math.max(1000, timeoutMs))
      : null;

  try {
    const resposta = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.OPENCODE_API_KEY}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'anime-ia-worker/1.0',
        'x-opencode-session': `ses_worker_${String(uid).replace(
          /[^a-zA-Z0-9_-]/g,
          '',
        )}`,
      },
      body: JSON.stringify({
        model: modelo,
        temperature: 0.7,
        response_format: { type: 'json_object' },
        messages: mensagens,
      }),
      signal: controller.signal,
    });

    if (!resposta.ok) {
      let detalhe = '';
      try {
        const corpoErro = await resposta.json();
        detalhe = String(
          corpoErro?.error?.message ||
            corpoErro?.message ||
            corpoErro?.error ||
            '',
        ).slice(0, 200);
      } catch {
        detalhe = '';
      }

      return {
        ok: false,
        status: resposta.status,
        motivo: `HTTP ${resposta.status}${detalhe ? `: ${detalhe}` : ''}`,
        modelo,
        ms: Date.now() - inicio,
      };
    }

    return {
      ok: true,
      dados: await resposta.json(),
      modelo,
      ms: Date.now() - inicio,
    };
  } catch (falha) {
    const erroCapturado = /** @type {any} */ (falha);
    return {
      ok: false,
      status: erroCapturado?.name === 'AbortError' ? 504 : 0,
      motivo:
        motivoAbort ||
        (erroCapturado?.name === 'AbortError'
          ? 'abortado'
          : 'erro de rede'),
      abortado: Boolean(
        erroCapturado?.name === 'AbortError' && !motivoAbort,
      ),
      modelo,
      ms: Date.now() - inicio,
    };
  } finally {
    clearTimeout(timer);
  }
}

function iniciarTentativa({
  mensagens,
  env,
  uid,
  modelo,
  timeoutMs,
}) {
  const controller = new AbortController();
  const promessa = chamarProvedor(
    mensagens,
    env,
    uid,
    modelo,
    timeoutMs,
    controller,
  ).then(resultado => ({ ...resultado, modelo }));

  return {
    modelo,
    promessa,
    abortar: () => controller.abort(),
  };
}

function primeiroSucesso(promessas) {
  return new Promise((resolve, reject) => {
    let pendentes = promessas.length;
    const falhas = new Array(promessas.length);

    promessas.forEach((promessa, indice) => {
      promessa
        .then(resultado => {
          if (resultado.ok) {
            resolve({ indice, resultado });
            return;
          }

          falhas[indice] = resultado;
          pendentes -= 1;
          if (pendentes === 0) {
            reject(falhas);
          }
        })
        .catch(falhaCapturada => {
          falhas[indice] = {
            ok: false,
            status: 0,
            motivo: 'erro no modelo',
            modelo: 'desconhecido',
            erro: falhaCapturada,
          };
          pendentes -= 1;
          if (pendentes === 0) {
            reject(falhas);
          }
        });
    });
  });
}

export async function corridaComHedge({
  principal,
  principalId,
  iniciarFallback,
  graceMs,
  decideMs = graceMs,
}) {
  const inicioHedge = Date.now();
  /** @type {any} */
  let principalResultado = null;
  const principalPromise = principal.promessa.then(resultado => {
    principalResultado = resultado;
    return resultado;
  });

  /** @type {ReturnType<typeof setTimeout>|null} */
  let timerId = null;
  const timerPromise = new Promise(resolve => {
    timerId = setTimeout(
      () => resolve({ tipo: 'timer' }),
      Math.max(0, graceMs),
    );
  });

  const primeiro = await Promise.race([
    principalPromise.then(resultado => ({ tipo: 'principal', resultado })),
    timerPromise,
  ]);
  if (timerId) {
    clearTimeout(timerId);
  }

  if (primeiro.tipo === 'principal') {
    return {
      ...primeiro.resultado,
      origem: 'principal',
      fallbackIniciado: false,
    };
  }

  const fallback = iniciarFallback();
  if (!fallback) {
    const resultado = await principalPromise;
    return {
      ...resultado,
      origem: 'principal',
      fallbackIniciado: false,
    };
  }

  // O free pode terminar antes dos 20s, mas só assume a resposta nesse
  // momento se o pago ainda não tiver vencido.
  /** @type {ReturnType<typeof setTimeout>|null} */
  let fallbackDelayId = null;
  const fallbackPromise = fallback.promessa.then(resultado => {
    if (!resultado.ok) {
      return resultado;
    }

    const espera = Math.max(0, decideMs - (Date.now() - inicioHedge));
    if (espera === 0) {
      return resultado;
    }

    return new Promise(resolve => {
      fallbackDelayId = setTimeout(() => resolve(resultado), espera);
    });
  });

  try {
    const vencedor = await primeiroSucesso([
      principalPromise,
      fallbackPromise,
    ]);

    if (vencedor.indice === 0) {
      fallback.abortar();
      if (fallbackDelayId) {
        clearTimeout(fallbackDelayId);
      }
      return {
        ...vencedor.resultado,
        origem: 'principal',
        fallbackIniciado: true,
      };
    }

    principal.abortar();
    const principalFalhou = Boolean(
      principalResultado && principalResultado.ok === false,
    );

    return {
      ...vencedor.resultado,
      origem: 'fallback',
      fallbackIniciado: true,
      principalFalhou,
      principalLento: !principalFalhou,
    };
  } catch (falhas) {
    const listaFalhas = /** @type {any[]} */ (falhas);
    return {
      ok: false,
      origem: 'ambos',
      fallbackIniciado: true,
      falhas: listaFalhas.filter(Boolean),
    };
  }
}

export async function executarModelos({
  mensagens,
  env,
  ctx,
  uid,
  tarefa,
  estado: estadoInicial,
  catalogo = CATALOGO_PADRAO,
  tempoTotalMs = TEMPO_TOTAL_MODELOS_MS,
  perfil = 'normal',
}) {
  const catalogoAtual = normalizarCatalogo(catalogo);
  let estado = normalizarEstadoModelos(estadoInicial, catalogoAtual);
  const inicio = Date.now();
  const ilimitado = perfil === 'desafio';
  const limiteMs = ilimitado
    ? Number.POSITIVE_INFINITY
    : Math.max(
        1000,
        Number(tempoTotalMs) || TEMPO_TOTAL_MODELOS_MS,
      );
  const graceMs =
    tarefa === 'abertura' ? GRACE_FREE_ABERTURA_MS : GRACE_FREE_MS;
  const tentados = new Set();
  const falhasGerais = [];
  const ehGratuitoAtual = modelo =>
    ehGratuito(modelo, catalogoAtual.gratuitos);
  let priorizarGratuito = false;

  while (ilimitado || Date.now() - inicio < limiteMs) {
    const ordem = ordemDisponivelModelos(estado, catalogoAtual);
    const pendentes = ordem.filter(modelo => !tentados.has(modelo));
    const principalId = priorizarGratuito
      ? pendentes.find(ehGratuitoAtual) || pendentes[0]
      : pendentes[0];

    if (!principalId) {
      break;
    }

    tentados.add(principalId);
    const restante = ilimitado
      ? Number.POSITIVE_INFINITY
      : limiteMs - (Date.now() - inicio);

    if (!ilimitado && restante < 1000) {
      break;
    }

    const principal = iniciarTentativa({
      mensagens,
      env,
      uid,
      modelo: principalId,
      timeoutMs: ilimitado ? 0 : Math.min(TIMEOUT_POR_MODELO_MS, restante),
    });

    // Desafio semanal: sem hedge e sem tempo máximo; espera o modelo de maior
    // qualidade terminar e só cai para o próximo da fila se ele falhar.
    const fallbackId =
      ilimitado || ehGratuitoAtual(principalId)
        ? null
        : ordem.find(
            modelo => !tentados.has(modelo) && ehGratuitoAtual(modelo),
          );

    const iniciarFallback = () => {
      if (!fallbackId || tentados.has(fallbackId)) {
        return null;
      }

      tentados.add(fallbackId);
      const restanteFallback = limiteMs - (Date.now() - inicio);

      if (restanteFallback < 1000) {
        return null;
      }

      return iniciarTentativa({
        mensagens,
        env,
        uid,
        modelo: fallbackId,
        timeoutMs: Math.min(TIMEOUT_POR_MODELO_MS, restanteFallback),
      });
    };

    const resultado = await corridaComHedge({
      principal,
      principalId,
      iniciarFallback,
      graceMs: ilimitado ? 0 : Math.min(graceMs, restante),
      decideMs: ilimitado ? 0 : Math.min(HEDGE_DECIDE_MS, restante),
    });

    if (resultado.ok) {
      if (resultado.origem === 'fallback') {
        if (resultado.principalFalhou) {
          estado = registrarFalhaModelo(
            estado,
            principalId,
            'falha antes do fallback',
            Date.now(),
            catalogoAtual,
          );
        } else {
          estado = registrarLentidaoModelo(
            estado,
            principalId,
            Date.now(),
            catalogoAtual,
          );
        }

        estado = registrarSucessoModelo(
          estado,
          resultado.modelo,
          Date.now(),
          { promover: false, catalogo: catalogoAtual },
        );
      } else {
        estado = registrarSucessoModelo(
          estado,
          resultado.modelo,
          Date.now(),
          { catalogo: catalogoAtual },
        );
      }

      await gravarEstadoModelos(env, estado, ctx, catalogoAtual);
      console.log('[worker/ia] resposta', {
        modelo: resultado.modelo,
        origem: resultado.origem,
        tarefa,
        perfil,
        ms: Date.now() - inicio,
        modeloMs: resultado.ms || null,
      });
      return {
        ok: true,
        dados: resultado.dados,
        modelo: resultado.modelo,
        origem: resultado.origem,
        estado,
      };
    }

    const falhasDoTurno =
      resultado.origem === 'ambos'
        ? resultado.falhas
        : [
            {
              modelo: principalId,
              status: resultado.status || 0,
              motivo: resultado.motivo || 'falha',
              ms: resultado.ms || null,
            },
          ];

    falhasDoTurno.forEach(falha => {
      falhasGerais.push(falha);
      estado = registrarFalhaModelo(
        estado,
        falha.modelo,
        falha.motivo || 'falha',
        Date.now(),
        catalogoAtual,
      );
      console.warn('[worker/ia] modelo falhou', {
        ...falha,
        tarefa,
      });
    });

    // Depois de qualquer falha, os frees cobrem a resposta atual. Se todos
    // falharem, o próximo pago da fila é tentado. O segundo pago vira
    // principal nas próximas requisições se o primeiro for rebaixado.
    priorizarGratuito = !ilimitado;

    await gravarEstadoModelos(env, estado, ctx, catalogoAtual);
  }

  return { ok: false, falhas: falhasGerais, estado };
}

export function normalizarHumorMusica(valor) {
  const chave = String(valor || '')
    .trim()
    .toLowerCase();
  return MUSIC_HUMORES[chave] ? chave : 'leitura';
}

const MUSICA_BLOQUEADA =
  /\b(suicid\w*|self[- ]?harm|overdose|porn\w*|sex\w*|nude|naked|rape|drug\w*|cocaine|heroin|fuck\w*|bitch|kill\w*|murder\w*|gunshot|shotgun|rifle)\b/;

function textoMusica(valor, limite) {
  return String(valor || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limite);
}

/**
 * Filtra e normaliza os resultados da Openverse: só https, CC0/CC-BY, sem
 * conteúdo adulto, duração de loop/faixa e indício de música/ambiente.
 */
export function extrairFaixasOpenverse(corpo) {
  const lista = Array.isArray(corpo?.results) ? corpo.results : [];
  const faixas = [];
  const vistos = new Set();
  for (const item of lista) {
    if (!item || !item.id || !item.url || vistos.has(item.id)) {
      continue;
    }
    const url = String(item.url);
    if (!/^https:\/\//i.test(url)) {
      continue;
    }
    if (item.mature === true) {
      continue;
    }
    if (
      Array.isArray(item.unstable__sensitivity) &&
      item.unstable__sensitivity.length > 0
    ) {
      continue;
    }
    const licenca = String(item.license || '').toLowerCase();
    if (licenca !== 'cc0' && licenca !== 'by') {
      continue;
    }
    const duracao = Number(item.duration) || 0;
    if (duracao < 25000 || duracao > 8 * 60 * 1000) {
      continue;
    }
    const tipo = String(item.filetype || '').toLowerCase();
    if (tipo && !['mp3', 'ogg', 'wav'].includes(tipo)) {
      continue;
    }
    const tags = (Array.isArray(item.tags) ? item.tags : [])
      .map(tag => tag?.name || '')
      .join(' ');
    const texto = `${item.title || ''} ${tags}`.toLowerCase();
    if (
      !/(music|musica|loop|ambient|atmos|soundtrack|theme|piano|orchestr|melod|song|pad|drone|cinematic|horror|suspense|tension|battle|action|victory|epic|fantasy|calm|dark)/.test(
        texto,
      )
    ) {
      continue;
    }
    if (MUSICA_BLOQUEADA.test(texto)) {
      continue;
    }
    vistos.add(item.id);
    faixas.push({
      id: String(item.id),
      titulo: textoMusica(item.title, 120) || 'Trilha',
      autor: textoMusica(item.creator, 80) || 'Desconhecido',
      licenca:
        licenca === 'cc0'
          ? 'CC0 1.0'
          : `CC BY ${textoMusica(item.license_version, 10)}`.trim(),
      licencaUrl: textoMusica(item.license_url, 200),
      pagina: textoMusica(item.foreign_landing_url, 300),
      provider: textoMusica(item.provider || item.source, 40),
      url,
      duracaoMs: duracao,
      attribution:
        textoMusica(item.attribution, 400) ||
        `${textoMusica(item.title, 120)} \u2014 ${textoMusica(item.creator, 80)}`,
    });
  }
  return faixas;
}

const OPENVERSE_TOKEN_URL = 'https://api.openverse.org/v1/auth_tokens/token/';
const OPENVERSE_TOKEN_KV = 'music:token:v1';

async function obterTokenOpenverse(env, { forcar = false } = {}) {
  const clientId = String(env?.OPENVERSE_CLIENT_ID || '').trim();
  const clientSecret = String(env?.OPENVERSE_CLIENT_SECRET || '').trim();
  if (!clientId || !clientSecret) {
    return '';
  }
  const kv = env?.MODEL_HEALTH;
  if (!forcar && kv && typeof kv.get === 'function') {
    try {
      const salvo = await kv.get(OPENVERSE_TOKEN_KV);
      if (salvo) {
        const token = JSON.parse(salvo);
        if (
          token?.access_token &&
          Number(token.expiraEm) > Date.now() + 60000
        ) {
          return String(token.access_token);
        }
      }
    } catch {
      // Sem cache de token: pede um novo.
    }
  }

  const corpo = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: 'client_credentials',
  });
  const resposta = await fetch(OPENVERSE_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
      'User-Agent': 'anime-ia-worker/1.0',
    },
    body: corpo.toString(),
  });
  if (!resposta || !resposta.ok) {
    throw new Error(`Openverse auth respondeu ${resposta?.status || 0}.`);
  }
  const dados = await resposta.json();
  const token = String(dados?.access_token || '').trim();
  if (!token) {
    return '';
  }
  const expiresIn = Math.max(120, Number(dados?.expires_in) || 3600);
  if (kv && typeof kv.put === 'function') {
    try {
      await kv.put(
        OPENVERSE_TOKEN_KV,
        JSON.stringify({
          access_token: token,
          expiraEm: Date.now() + expiresIn * 1000,
        }),
        { expirationTtl: Math.max(60, expiresIn - 60) },
      );
    } catch {
      // Sem cache: o próximo pedido renova o token.
    }
  }
  return token;
}

async function consultarOpenverse(env, params) {
  const headers = {
    Accept: 'application/json',
    'User-Agent': 'anime-ia-worker/1.0',
  };
  let token = String(env?.OPENVERSE_API_KEY || '').trim();
  const usaCredenciais = !token;
  if (!token) {
    try {
      token = await obterTokenOpenverse(env);
    } catch (falha) {
      console.error(
        '[worker/musica] falha ao autenticar Openverse',
        falha?.message || falha,
      );
    }
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const url = `${MUSIC_OPENVERSE_URL}?${params.toString()}`;
  let resposta = await fetch(url, { headers });
  if (resposta?.status === 401 && token && usaCredenciais) {
    try {
      const novoToken = await obterTokenOpenverse(env, { forcar: true });
      if (novoToken) {
        headers.Authorization = `Bearer ${novoToken}`;
        resposta = await fetch(url, { headers });
      }
    } catch {
      // Mantém a resposta 401 original.
    }
  }
  return resposta;
}

export function mesclarFaixasMusica(existentes, novas) {
  const vistos = new Set();
  const lista = [];
  for (const faixa of [
    ...(Array.isArray(novas) ? novas : []),
    ...(Array.isArray(existentes) ? existentes : []),
  ]) {
    if (!faixa?.id || vistos.has(faixa.id)) {
      continue;
    }
    vistos.add(faixa.id);
    lista.push(faixa);
    if (lista.length >= MUSIC_MAX_TRACKS) {
      break;
    }
  }
  return lista;
}

async function consultarOpenversePorHumor(env, chave) {
  const humor = MUSIC_HUMORES[chave];
  const consultas = Array.isArray(humor?.consultas)
    ? humor.consultas
    : [humor?.consulta];
  const faixas = [];
  const vistos = new Set();
  let ultimoErro = null;
  for (const consulta of consultas) {
    if (!consulta) {
      continue;
    }
    try {
      const params = new URLSearchParams({
        q: consulta,
        license: 'cc0,by',
        duration: 'min:25000',
        page_size: '20',
      });
      const resposta = await consultarOpenverse(env, params);
      if (!resposta || !resposta.ok) {
        throw new Error(`Openverse respondeu ${resposta?.status || 0}.`);
      }
      const corpo = await resposta.json();
      for (const faixa of extrairFaixasOpenverse(corpo)) {
        if (!vistos.has(faixa.id)) {
          vistos.add(faixa.id);
          faixas.push(faixa);
        }
      }
    } catch (falha) {
      ultimoErro = falha;
      // Sem cota na primeira consulta, as próximas também vão falhar.
      if (String(falha?.message || falha).includes('429')) {
        break;
      }
    }
  }
  if (faixas.length === 0 && ultimoErro) {
    throw ultimoErro;
  }
  return faixas;
}

export async function obterMusicasHumor(env, humor) {
  const chave = normalizarHumorMusica(humor);
  const kv = env?.MODEL_HEALTH;
  const chaveKv = `${MUSIC_CACHE_PREFIX}${chave}`;
  let cache = null;
  if (kv && typeof kv.get === 'function') {
    try {
      const bruto = await kv.get(chaveKv);
      if (bruto) {
        const salvo = JSON.parse(bruto);
        if (salvo && Array.isArray(salvo.tracks) && salvo.tracks.length > 0) {
          cache = salvo;
          const idade = Date.now() - Date.parse(salvo.atualizadoEm || '');
          const tentativa =
            Date.now() - Date.parse(salvo.ultimaTentativaEm || '');
          const tentouRecentemente =
            Number.isFinite(tentativa) &&
            tentativa >= 0 &&
            tentativa < MUSIC_RETRY_MS;
          if (
            Number.isFinite(idade) &&
            idade >= 0 &&
            idade < MUSIC_REFRESH_MS
          ) {
            return { ...salvo, humor: chave, cache: 'kv' };
          }
          if (tentouRecentemente) {
            return { ...salvo, humor: chave, cache: 'kv-stale' };
          }
        }
      }
    } catch {
      // Cache indisponível: consulta a Openverse.
    }
  }

  try {
    const novas = await consultarOpenversePorHumor(env, chave);
    const tracks = mesclarFaixasMusica(cache?.tracks || [], novas);
    if (tracks.length === 0) {
      throw new Error('Openverse não retornou faixas.');
    }
    const dados = {
      ok: true,
      humor: chave,
      tracks,
      atualizadoEm: new Date().toISOString(),
    };
    if (kv && typeof kv.put === 'function') {
      try {
        // Sem expirationTtl: a playlist não desaparece do KV.
        await kv.put(chaveKv, JSON.stringify(dados));
      } catch {
        // Sem cache: a próxima requisição consulta de novo.
      }
    }
    return dados;
  } catch (falha) {
    if (cache) {
      const salvo = {
        ...cache,
        ultimaTentativaEm: new Date().toISOString(),
      };
      if (kv && typeof kv.put === 'function') {
        try {
          await kv.put(chaveKv, JSON.stringify(salvo));
        } catch {
          // Mantém apenas a resposta em memória.
        }
      }
      return { ...cache, humor: chave, cache: 'kv-stale' };
    }
    throw falha;
  }
}

async function responderMusica(request, env) {
  const endereco =
    typeof request?.url === 'string'
      ? request.url
      : 'https://worker.local/music';
  const url = new URL(endereco);
  const humor = normalizarHumorMusica(url.searchParams.get('humor'));
  try {
    const dados = await obterMusicasHumor(env, humor);
    return json(dados);
  } catch (falha) {
    console.error(
      '[worker/musica] falha ao consultar Openverse',
      falha?.message || falha,
    );
    return erro('Trilha indispon\u00edvel agora.', 503);
  }
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (request.method === 'GET') {
      const endereco =
        typeof request?.url === 'string'
          ? request.url
          : 'https://worker.local/';
      const url = new URL(endereco);
      if (url.pathname === '/music') {
        return responderMusica(request, env);
      }

      const catalogo = await descobrirCatalogoModelos(env);
      const estado = await lerEstadoModelos(env, catalogo);
      const ordem = ordemDisponivelModelos(estado, catalogo);

      return json({
        ok: true,
        principal: ordem[0] || null,
        ordem,
        atualizadoEm: estado.atualizadoEm,
        estatisticas: estado.estatisticas,
      });
    }

    if (request.method !== 'POST') {
      return erro('Método não permitido.', 405);
    }

    const inicioRequisicao = Date.now();
    const contentLength = Number(request.headers.get('content-length') || 0);
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
      return erro('Corpo da requisição muito grande.', 413);
    }

    let texto;
    try {
      texto = await request.text();
    } catch {
      return erro('Não foi possível ler a requisição.', 400);
    }

    if (texto.length > MAX_BODY_BYTES) {
      return erro('Corpo da requisição muito grande.', 413);
    }

    const autorizacao = request.headers.get('authorization') || '';
    const token = autorizacao.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
    if (!token) {
      return erro('Token de autenticação ausente.', 401);
    }

    let dados;
    try {
      dados = JSON.parse(texto);
    } catch {
      return erro('JSON inválido.', 400);
    }

    const perfil = dados?.perfil === 'desafio' ? 'desafio' : 'normal';
    const maxPromptChars =
      perfil === 'desafio'
        ? Math.max(
            4000,
            Number(env.MAX_PROMPT_CHARS_DESAFIO) ||
              MAX_PROMPT_CHARS_DESAFIO,
          )
        : Math.max(
            4000,
            Number(env.MAX_PROMPT_CHARS) || DEFAULT_MAX_PROMPT_CHARS,
          );
    const mensagens = normalizarMensagens(dados, maxPromptChars);
    if (!mensagens) {
      return erro('Envie mensagens ou prompt válidos.', 400);
    }

    let uid;
    let catalogo = CATALOGO_PADRAO;
    try {
      const [uidValidado, catalogoDescoberto] = await Promise.all([
        validarIdToken(token, env),
        descobrirCatalogoModelos(env),
      ]);
      uid = uidValidado;
      catalogo = catalogoDescoberto || CATALOGO_PADRAO;
    } catch (falha) {
      const erroCapturado = /** @type {any} */ (falha);
      console.error(
        '[worker/ia] erro ao validar token',
        erroCapturado?.message || erroCapturado,
      );
      return erro('Não foi possível validar a autenticação.', 502);
    }

    if (!uid) {
      return erro('Sessão inválida ou expirada.', 401);
    }

    const tarefa = dados?.tarefa === 'abertura' ? 'abertura' : 'turno';
    let resultado;
    try {
      const estado = await lerEstadoModelos(env, catalogo);
      const tempoRestante =
        perfil === 'desafio'
          ? 0
          : Math.max(
              3000,
              TEMPO_TOTAL_MODELOS_MS - (Date.now() - inicioRequisicao),
            );
      resultado = await executarModelos({
        mensagens,
        env,
        ctx,
        uid,
        tarefa,
        perfil,
        estado,
        catalogo,
        tempoTotalMs: tempoRestante,
      });
    } catch (falha) {
      const erroCapturado = /** @type {any} */ (falha);
      console.error(
        '[worker/ia] erro ao executar modelos',
        erroCapturado?.stack ||
          erroCapturado?.message ||
          erroCapturado,
      );
      return erro('Não foi possível falar com o provedor de IA.', 502);
    }

    if (!resultado.ok) {
      console.error('[worker/ia] todos os modelos falharam', resultado.falhas);

      if (
        Array.isArray(resultado.falhas) &&
        resultado.falhas.every(falha => falha.status === 504)
      ) {
        return erro('A IA demorou demais para responder.', 504);
      }
      return erro('O provedor de IA recusou a chamada.', 502);
    }

    const respostaHttp = json(resultado.dados, 200);
    respostaHttp.headers.set(
      'X-Anime-IA-Model',
      String(resultado.modelo || ''),
    );
    respostaHttp.headers.set(
      'X-Anime-IA-Origem',
      String(resultado.origem || ''),
    );

    return respostaHttp;
  },
};
