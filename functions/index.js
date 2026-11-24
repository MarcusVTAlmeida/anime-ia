'use strict';

const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const {
  modelosDisponiveis,
  executarComFallback,
} = require('./modelos');

initializeApp();

const db = getFirestore();
const IA_API_KEY = defineSecret('IA_API_KEY');

const PROVEDOR_URL =
  process.env.IA_PROVEDOR_URL ||
  'https://opencode.ai/inference/go/openai/v1';
const MODELOS = modelosDisponiveis(process.env.IA_PROVEDOR_MODELO);
const MAX_PROMPT = 12000;
const JANELA_MS = 60000;
const MAX_CHAMADAS_JANELA = 10;
const TIMEOUT_POR_MODELO_MS = 15000;

console.log(`[IA] fallback gratuito: ${MODELOS.join(' -> ')}`);

async function consumirLimite(uid) {
  const referencia = db.doc(`users/${uid}/meta/iaRate`);

  await db.runTransaction(async transacao => {
    const snapshot = await transacao.get(referencia);
    const agora = Date.now();
    const dados = snapshot.exists ? snapshot.data() : {};
    const inicio = Number(dados.janela) || 0;
    const contador = Number(dados.contador) || 0;
    const dentroDaJanela = agora - inicio < JANELA_MS;

    if (dentroDaJanela && contador >= MAX_CHAMADAS_JANELA) {
      throw new HttpsError(
        'resource-exhausted',
        'Muitas chamadas à IA. Aguarde um instante.',
      );
    }

    transacao.set(
      referencia,
      dentroDaJanela
        ? { janela: inicio, contador: contador + 1 }
        : { janela: agora, contador: 1 },
      { merge: true },
    );
  });
}

function erroFinal(falhas) {
  const status = (Array.isArray(falhas) ? falhas : []).map(
    item => Number(item.status) || 0,
  );

  if (status.some(codigo => [401, 402, 403].includes(codigo))) {
    return new HttpsError(
      'failed-precondition',
      'O provedor de IA recusou a configuração do servidor.',
    );
  }

  if (status.length && status.every(codigo => codigo === 429)) {
    return new HttpsError(
      'resource-exhausted',
      'Todos os modelos gratuitos estão limitando as chamadas. Tente novamente em instantes.',
    );
  }

  if (status.some(codigo => codigo === 429)) {
    return new HttpsError(
      'resource-exhausted',
      'Os modelos gratuitos estão limitando as chamadas. Tente novamente em instantes.',
    );
  }

  if (status.some(codigo => codigo === 504)) {
    return new HttpsError(
      'deadline-exceeded',
      'A IA demorou demais para responder.',
    );
  }

  return new HttpsError(
    'unavailable',
    'Nenhum modelo gratuito conseguiu responder agora.',
  );
}

async function chamarModelo(modelo, prompt, uid) {
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    TIMEOUT_POR_MODELO_MS,
  );

  try {
    const resposta = await fetch(
      `${PROVEDOR_URL.replace(/\/+$/, '')}/chat/completions`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${IA_API_KEY.value()}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': 'anime-ia-cloud-function/1.0',
          'x-opencode-session': `ses_cloud_${uid}`,
        },
        body: JSON.stringify({
          model: modelo,
          temperature: 0.7,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content:
                'Responda somente com um objeto JSON válido, sem markdown e sem texto fora do JSON.',
            },
            {
              role: 'user',
              content: prompt,
            },
          ],
        }),
        signal: controller.signal,
      },
    );

    if (!resposta.ok) {
      const erro = new Error(`HTTP ${resposta.status}`);
      erro.status = resposta.status;
      throw erro;
    }

    const corpo = await resposta.json();
    const conteudo = corpo?.choices?.[0]?.message?.content;

    if (typeof conteudo !== 'string' || !conteudo.trim()) {
      const erro = new Error('Resposta vazia ou inválida.');
      erro.status = 502;
      throw erro;
    }

    // A chave nunca é retornada, registrada ou incluída no payload.
    return { content: conteudo, modelo };
  } catch (erro) {
    if (erro?.name === 'AbortError') {
      const timeout = new Error('Tempo esgotado.');
      timeout.status = 504;
      throw timeout;
    }
    throw erro;
  } finally {
    clearTimeout(timer);
  }
}

exports.gerarTurnoIA = onCall(
  { secrets: [IA_API_KEY], timeoutSeconds: 90, memory: '512MiB' },
  async request => {
    if (!request.auth || !request.auth.uid) {
      throw new HttpsError(
        'unauthenticated',
        'Entre na sua conta para usar a IA.',
      );
    }

    const promptBruto =
      typeof request.data?.prompt === 'string' ? request.data.prompt : '';
    const prompt = promptBruto.trim();

    if (prompt.length < 20 || prompt.length > MAX_PROMPT) {
      throw new HttpsError(
        'invalid-argument',
        'O prompt do turno é inválido ou excede o tamanho permitido.',
      );
    }

    await consumirLimite(request.auth.uid);

    try {
      const resultado = await executarComFallback(modelo =>
        chamarModelo(modelo, prompt, request.auth.uid),
      );

      return {
        content: resultado.content,
        modelo: resultado.modelo,
      };
    } catch (erro) {
      if (Array.isArray(erro?.falhas)) {
        throw erroFinal(erro.falhas);
      }
      throw new HttpsError(
        'internal',
        'Não foi possível concluir a chamada de IA.',
      );
    }
  },
);
