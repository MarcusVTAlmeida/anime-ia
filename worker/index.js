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
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
};

const MAX_BODY_BYTES = 128 * 1024;
const DEFAULT_MAX_PROMPT_CHARS = 32000;
const MAX_MENSAGENS = 12;
// O Worker inteiro precisa caber com folga no limite de ~30s da Cloudflare.
// Por isso o primeiro modelo pode receber até 24s, mas o total continua em 28s.
const TIMEOUT_POR_MODELO_MS = 24000;
const TEMPO_TOTAL_MODELOS_MS = 28000;
const TEMPO_RESERVADO_GRATUITOS_MS = 4000;
const DEFAULT_BASE_URL = 'https://opencode.ai/inference/go/openai/v1';

// Ordem dos pagos por custo-benefício para prompts longos e respostas curtas.
// Os modelos com restrição regional/treinamento ficam no fim da fila paga.
const MODELOS_PAGOS = [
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
const MODELOS_GRATUITOS = [
  'hungerg-free',
  'hy4-flash-free',
  'beam-free',
  'iceman-contributor-free',
];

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

async function chamarProvedor(
  mensagens,
  env,
  uid,
  modelo,
  timeoutMs = TIMEOUT_POR_MODELO_MS,
) {
  if (!env.OPENCODE_API_KEY) {
    throw new Error('OPENCODE_API_KEY ausente no Worker.');
  }

  const baseUrl = String(env.OPENCODE_BASE_URL || DEFAULT_BASE_URL).replace(
    /\/+$/,
    '',
  );
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(1000, timeoutMs));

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
      return {
        ok: false,
        status: resposta.status,
      };
    }

    return {
      ok: true,
      dados: await resposta.json(),
      modelo,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function chamarProvedorComFallback(mensagens, env, uid) {
  const falhas = [];
  const inicio = Date.now();
  const grupos = [
    { modelos: MODELOS_PAGOS, reserva: TEMPO_RESERVADO_GRATUITOS_MS },
    { modelos: MODELOS_GRATUITOS, reserva: 0 },
  ];

  for (const grupo of grupos) {
    for (const modelo of grupo.modelos) {
      const restante =
        TEMPO_TOTAL_MODELOS_MS - (Date.now() - inicio) - grupo.reserva;

      if (restante < 1000) {
        falhas.push({ modelo, status: 0, motivo: 'tempo total esgotado' });
        break;
      }

      const inicioModelo = Date.now();
      const timeoutModelo = Math.min(TIMEOUT_POR_MODELO_MS, restante);

      try {
        const resultado = await chamarProvedor(
          mensagens,
          env,
          uid,
          modelo,
          timeoutModelo,
        );

        if (resultado.ok) {
          return resultado;
        }

        const falha = {
          modelo,
          status: resultado.status || 0,
          motivo: 'resposta HTTP não OK',
          ms: Date.now() - inicioModelo,
          timeoutMs: timeoutModelo,
        };
        falhas.push(falha);
        console.warn('[worker/ia] modelo falhou', falha);
      } catch (falha) {
        const registro = {
          modelo,
          status: falha?.name === 'AbortError' ? 504 : 0,
          motivo:
            falha?.name === 'AbortError' ? 'timeout' : 'erro de rede',
          ms: Date.now() - inicioModelo,
          timeoutMs: timeoutModelo,
        };
        falhas.push(registro);
        console.warn('[worker/ia] modelo falhou', registro);
      }
    }
  }

  return { ok: false, falhas };
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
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
    } catch {
      return erro('Não foi possível validar a autenticação.', 502);
    }

    if (!uid) {
      return erro('Sessão inválida ou expirada.', 401);
    }

    let resultado;
    try {
      resultado = await chamarProvedorComFallback(mensagens, env, uid);
    } catch {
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

    return json(resultado.dados, 200);
  },
};
