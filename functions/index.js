'use strict';

const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');

initializeApp();

const db = getFirestore();
const IA_API_KEY = defineSecret('IA_API_KEY');

const PROVEDOR_URL =
  process.env.IA_PROVEDOR_URL ||
  'https://opencode.ai/inference/go/openai/v1';
const PROVEDOR_MODELO = process.env.IA_PROVEDOR_MODELO || 'hy4-flash-free';
const MAX_PROMPT = 12000;
const JANELA_MS = 60000;
const MAX_CHAMADAS_JANELA = 10;
const TIMEOUT_MS = 45000;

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

function erroDoProvedor(status) {
  if (status === 401 || status === 402 || status === 403) {
    return new HttpsError(
      'failed-precondition',
      'O provedor de IA recusou a configuração do servidor.',
    );
  }
  if (status === 429) {
    return new HttpsError(
      'resource-exhausted',
      'O provedor de IA está limitando as chamadas.',
    );
  }
  return new HttpsError(
    'unavailable',
    'O provedor de IA está indisponível no momento.',
  );
}

exports.gerarTurnoIA = onCall(
  { secrets: [IA_API_KEY], timeoutSeconds: 60, memory: '512MiB' },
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

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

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
            'x-opencode-session': `ses_cloud_${request.auth.uid}`,
          },
          body: JSON.stringify({
            model: PROVEDOR_MODELO,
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
        throw erroDoProvedor(resposta.status);
      }

      const corpo = await resposta.json();
      const conteudo = corpo?.choices?.[0]?.message?.content;

      if (typeof conteudo !== 'string' || !conteudo.trim()) {
        throw new HttpsError(
          'internal',
          'O provedor de IA retornou uma resposta vazia ou inválida.',
        );
      }

      // A chave nunca é retornada, registrada ou incluída no payload.
      return { content: conteudo };
    } catch (erro) {
      if (erro instanceof HttpsError) {
        throw erro;
      }
      if (erro?.name === 'AbortError') {
        throw new HttpsError(
          'deadline-exceeded',
          'A IA demorou demais para responder.',
        );
      }
      throw new HttpsError(
        'internal',
        'Não foi possível concluir a chamada de IA.',
      );
    } finally {
      clearTimeout(timer);
    }
  },
);
