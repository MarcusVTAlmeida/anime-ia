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

const MAX_BODY_BYTES = 128 * 1024;
const DEFAULT_MAX_PROMPT_CHARS = 32000;
const MAX_MENSAGENS = 12;
// O Worker inteiro precisa caber com folga no limite de ~30s da Cloudflare.
// Por isso o primeiro modelo pode receber até 24s, mas o total continua em 28s.
const TIMEOUT_POR_MODELO_MS = 24000;
const TEMPO_TOTAL_MODELOS_MS = 28000;
const DEFAULT_BASE_URL = 'https://opencode.ai/inference/go/openai/v1';

// Hedge: o free começa a trabalhar após 15s do início do pago, mas só
// assume a resposta aos 20s se o pago ainda não tiver vencido.
const GRACE_FREE_MS = 15000;
const GRACE_FREE_ABERTURA_MS = 15000;
const HEDGE_DECIDE_MS = 20000;

// Manutenção automática da fila global.
const LIMITE_FALHAS_CONSECUTIVAS = 2;
const LIMITE_LENTIDAO_CONSECUTIVAS = 3;
const CACHE_ESTADO_MODELOS_MS = 10000;
const CHAVE_ESTADO_MODELOS = 'modelos:v1';

// Ordem dos pagos por custo-benefício para prompts longos e respostas curtas.
// Os modelos com restrição regional/treinamento ficam no fim da fila paga.
export const MODELOS_PAGOS = [
  'deepseek-v4.1-flash',
  'mimo-v2.6-flash',
  'glm-5.3-flash',
  'qwen3.8-flash',
  'gpt-6-luna',
  'claude-haiku-5-5',
  'minimax-m3.1-flash',
  'hy3',
  'minimax-m3',
  'glm-5.3',
  'qwen3.7-plus',
  'hy4',
  'gpt-5.6-luna',
  'mimo-v2.6-pro',
  'deepseek-v4-pro',
  'kimi-k2.7-code',
  'hy4-preview',
  'qwen3.8-max',
  'gemini-4-argon',
  'qwen4-max',
  'grok-4.7',
  'step-5-preview',
  'kimi-k3.1-pro',
  'kimi-k3',
  'longcat-2.5',
  'muse-spark-1.3-contributor',
  'muse-spark-1.2-contributor',
];

// Ordem dos gratuitos do melhor para o pior.
export const MODELOS_GRATUITOS = [
  'hungerg-free',
  'hy4-flash-free',
  'beam-free',
  'iceman-contributor-free',
];

const TODOS_MODELOS = [...MODELOS_PAGOS, ...MODELOS_GRATUITOS];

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

export function ehGratuito(modelo) {
  return MODELOS_GRATUITOS.includes(modelo);
}

/**
 * @returns {EstadoModelos}
 */
export function estadoPadraoModelos() {
  return {
    versao: 1,
    ordem: [...TODOS_MODELOS],
    estatisticas: Object.fromEntries(
      TODOS_MODELOS.map(modelo => [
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
 * @returns {EstadoModelos}
 */
export function normalizarEstadoModelos(bruto) {
  const base = estadoPadraoModelos();

  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) {
    return base;
  }

  const vistos = new Set();
  const ordem = [];
  const ordemBruta = Array.isArray(bruto.ordem) ? bruto.ordem : [];

  ordemBruta.forEach(valor => {
    const modelo = typeof valor === 'string' ? valor.trim() : '';
    if (TODOS_MODELOS.includes(modelo) && !vistos.has(modelo)) {
      vistos.add(modelo);
      ordem.push(modelo);
    }
  });

  TODOS_MODELOS.forEach(modelo => {
    if (!vistos.has(modelo)) {
      vistos.add(modelo);
      ordem.push(modelo);
    }
  });

  /** @type {Record<string, EstatisticaModelo>} */
  const estatisticas = {};
  TODOS_MODELOS.forEach(modelo => {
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

export function ordemDisponivelModelos(estado) {
  return normalizarEstadoModelos(estado).ordem;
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
) {
  const normalizado = normalizarEstadoModelos(estado);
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
) {
  const normalizado = normalizarEstadoModelos(estado);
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
  { promover = true } = {},
) {
  const normalizado = normalizarEstadoModelos(estado);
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

  if (promover && !ehGratuito(modelo) && estavaRebaixado) {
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

async function lerEstadoModelos(env) {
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
    return normalizarEstadoModelos(cacheEstadoModelos.valor);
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
    bruto || estadoMemoriaModelos || estadoPadraoModelos(),
  );
  estadoMemoriaModelos = estado;
  cacheEstadoModelos = {
    valor: estado,
    expiraEm: agora + CACHE_ESTADO_MODELOS_MS,
  };

  return normalizarEstadoModelos(estado);
}

async function gravarEstadoModelos(env, estado, ctx) {
  const normalizado = normalizarEstadoModelos(estado);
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

  const baseUrl = String(env.OPENCODE_BASE_URL || DEFAULT_BASE_URL).replace(
    /\/+$/,
    '',
  );
  const controller = controllerExterno || new AbortController();
  const inicio = Date.now();
  let motivoAbort = null;
  const timer = setTimeout(() => {
    motivoAbort = 'timeout';
    controller.abort();
  }, Math.max(1000, timeoutMs));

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
  estado,
}) {
  const inicio = Date.now();
  const graceMs =
    tarefa === 'abertura' ? GRACE_FREE_ABERTURA_MS : GRACE_FREE_MS;
  const tentados = new Set();
  const falhasGerais = [];
  let priorizarGratuito = false;

  while (Date.now() - inicio < TEMPO_TOTAL_MODELOS_MS) {
    const ordem = ordemDisponivelModelos(estado);
    const pendentes = ordem.filter(modelo => !tentados.has(modelo));
    const principalId = priorizarGratuito
      ? pendentes.find(ehGratuito) || pendentes[0]
      : pendentes[0];

    if (!principalId) {
      break;
    }

    tentados.add(principalId);
    const restante = TEMPO_TOTAL_MODELOS_MS - (Date.now() - inicio);

    if (restante < 1000) {
      break;
    }

    const principal = iniciarTentativa({
      mensagens,
      env,
      uid,
      modelo: principalId,
      timeoutMs: Math.min(TIMEOUT_POR_MODELO_MS, restante),
    });

    const fallbackId = ehGratuito(principalId)
      ? null
      : ordem.find(
          modelo => !tentados.has(modelo) && ehGratuito(modelo),
        );

    const iniciarFallback = () => {
      if (!fallbackId || tentados.has(fallbackId)) {
        return null;
      }

      tentados.add(fallbackId);
      const restanteFallback =
        TEMPO_TOTAL_MODELOS_MS - (Date.now() - inicio);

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
      graceMs: Math.min(graceMs, restante),
      decideMs: Math.min(HEDGE_DECIDE_MS, restante),
    });

    if (resultado.ok) {
      if (resultado.origem === 'fallback') {
        if (resultado.principalFalhou) {
          estado = registrarFalhaModelo(
            estado,
            principalId,
            'falha antes do fallback',
            Date.now(),
          );
        } else {
          estado = registrarLentidaoModelo(
            estado,
            principalId,
            Date.now(),
          );
        }

        estado = registrarSucessoModelo(
          estado,
          resultado.modelo,
          Date.now(),
          { promover: false },
        );
      } else {
        estado = registrarSucessoModelo(
          estado,
          resultado.modelo,
          Date.now(),
        );
      }

      await gravarEstadoModelos(env, estado, ctx);
      console.log('[worker/ia] resposta', {
        modelo: resultado.modelo,
        origem: resultado.origem,
        tarefa,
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
      );
      console.warn('[worker/ia] modelo falhou', {
        ...falha,
        tarefa,
      });
    });

    // Depois de qualquer falha, os frees cobrem a resposta atual. Se todos
    // falharem, o próximo pago da fila é tentado. O segundo pago vira
    // principal nas próximas requisições se o primeiro for rebaixado.
    priorizarGratuito = true;

    await gravarEstadoModelos(env, estado, ctx);
  }

  return { ok: false, falhas: falhasGerais, estado };
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (request.method === 'GET') {
      const estado = await lerEstadoModelos(env);
      const ordem = ordemDisponivelModelos(estado);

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

    const maxPromptChars = Math.max(
      4000,
      Number(env.MAX_PROMPT_CHARS) || DEFAULT_MAX_PROMPT_CHARS,
    );
    const mensagens = normalizarMensagens(dados, maxPromptChars);
    if (!mensagens) {
      return erro('Envie mensagens ou prompt válidos.', 400);
    }

    let uid;
    try {
      uid = await validarIdToken(token, env);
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
      const estado = await lerEstadoModelos(env);
      resultado = await executarModelos({
        mensagens,
        env,
        ctx,
        uid,
        tarefa,
        estado,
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
