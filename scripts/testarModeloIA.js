#!/usr/bin/env node
'use strict';

/**
 * Teste direto de latência de um modelo do OpenCode Go.
 *
 * Uso:
 *   $env:OPENCODE_API_KEY="sua-chave"
 *   node scripts/testarModeloIA.js
 *   node scripts/testarModeloIA.js deepseek-v4.1-flash --chars=22000
 *   node scripts/testarModeloIA.js deepseek-v4.1-flash --arquivo=prompt.txt
 *
 * Esse script NÃO passa pelo Worker nem pela Cloudflare. Ele mede o tempo real
 * do provedor para responder. Não coloque a chave no repositório.
 */

const fs = require('fs');

const MODELO_PADRAO = 'deepseek-v4.1-flash';
const BASE_URL_PADRAO = 'https://opencode.ai/inference/go/openai/v1';
const TIMEOUT_PADRAO_MS = 180000;

function lerArgumentos() {
  const args = process.argv.slice(2);
  const modelo =
    args.find(arg => !arg.startsWith('--')) || MODELO_PADRAO;
  const chars =
    Number(
      (args.find(arg => arg.startsWith('--chars=')) || '').split('=')[1],
    ) || 20000;
  const timeout =
    Number(
      (args.find(arg => arg.startsWith('--timeout=')) || '').split('=')[1],
    ) || TIMEOUT_PADRAO_MS;
  const arquivo =
    (args.find(arg => arg.startsWith('--arquivo=')) || '').split('=')[1] ||
    null;

  return {
    modelo,
    chars: Math.max(2000, Math.min(80000, chars)),
    timeout: Math.max(5000, timeout),
    arquivo,
  };
}

function montarPrompt(tamanho) {
  const cabecalho = [
    'Você é o narrador de um RPG narrativo de One Piece.',
    'Responda APENAS um objeto JSON válido, sem markdown e sem texto fora do JSON.',
    'Formato: {"narrativa": "cena em 4 parágrafos, até 1200 caracteres", "escolhas": ["uma", "duas"], "mudancas": {"vida": 0, "itens": []}}',
    'Mantenha o ritmo, a coerência canônica e a continuidade da campanha.',
    '',
  ].join('\n');

  const unidade =
    'A tripulação avança pela ilha, enfrenta um obstáculo local, conversa com um NPC e descobre uma pista sobre o próximo destino. ';
  const preenchimento = unidade.repeat(
    Math.ceil(Math.max(0, tamanho - cabecalho.length) / unidade.length),
  );

  return `${cabecalho}${preenchimento.slice(0, Math.max(0, tamanho - cabecalho.length))}`;
}

async function main() {
  const { modelo, chars, timeout, arquivo } = lerArgumentos();
  const apiKey = process.env.OPENCODE_API_KEY;
  const baseUrl = (
    process.env.OPENCODE_BASE_URL || BASE_URL_PADRAO
  ).replace(/\/+$/, '');
  const prompt = arquivo
    ? fs.readFileSync(arquivo, 'utf8')
    : montarPrompt(chars);

  if (!apiKey) {
    console.error(
      'Defina OPENCODE_API_KEY no ambiente antes de rodar o teste.',
    );
    process.exitCode = 1;
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  const inicio = Date.now();

  try {
    const resposta = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'anime-ia-diagnostico/1.0',
        'x-opencode-session': 'ses_diagnostico_modelo',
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
          { role: 'user', content: prompt },
        ],
      }),
      signal: controller.signal,
    });

    const ms = Date.now() - inicio;
    let texto = '';
    try {
      texto = await resposta.text();
    } catch {
      texto = '';
    }

    console.log(
      JSON.stringify(
        {
          modelo,
          status: resposta.status,
          segundos: Number((ms / 1000).toFixed(2)),
          promptChars: prompt.length,
          respostaChars: texto.length,
        },
        null,
        2,
      ),
    );

    if (!resposta.ok) {
      console.log('Trecho do erro:', texto.slice(0, 500));
    }
  } catch (falha) {
    const ms = Date.now() - inicio;
    console.log(
      JSON.stringify(
        {
          modelo,
          status: 0,
          segundos: Number((ms / 1000).toFixed(2)),
          promptChars: prompt.length,
          erro:
            falha?.name === 'AbortError'
              ? `timeout após ${timeout}ms`
              : String(falha?.message || falha),
        },
        null,
        2,
      ),
    );
  } finally {
    clearTimeout(timer);
  }
}

main();
