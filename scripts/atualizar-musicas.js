/* eslint-env node */
/**
 * Atualiza as playlists de trilha do Worker a partir da Openverse.
 *
 * Uso local (fora do Cloudflare, que compartilha IP e costuma tomar 429):
 *   node scripts/atualizar-musicas.js            # só gera os JSONs locais
 *   node scripts/atualizar-musicas.js --publicar # gera e grava no KV do Worker
 *
 * Precisa de openverse.local.json (ignorado pelo Git) com client_id/client_secret.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const raiz = path.resolve(__dirname, '..');
const credenciaisPath = path.join(raiz, 'openverse.local.json');
const cacheDir = path.join(__dirname, '.musicas-cache');
const PREFIXO = 'music:v2:';
const OPENVERSE_URL = 'https://api.openverse.org/v1/audio/';
const TOKEN_URL = 'https://api.openverse.org/v1/auth_tokens/token/';

const HUMORES = {
  leitura: 'calm ambient piano music',
  tensao: 'suspense tension thriller loop',
  terror: 'horror dark ambient loop',
  combate: 'action adventure battle loop',
  vitoria: 'victory fanfare heroic',
  epilogo: 'emotional piano ambient',
};

const MUSICA_BLOQUEADA =
  /\b(suicid\w*|self[- ]?harm|overdose|porn\w*|sex\w*|nude|naked|rape|drug\w*|cocaine|heroin|fuck\w*|bitch|kill\w*|murder\w*|gunshot|shotgun|rifle)\b/;

function textoMusica(valor, limite) {
  return String(valor || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limite);
}

function extrairFaixas(corpo) {
  const lista = Array.isArray(corpo?.results) ? corpo.results : [];
  const faixas = [];
  const vistos = new Set();
  for (const item of lista) {
    if (!item || !item.id || !item.url || vistos.has(item.id)) continue;
    const url = String(item.url);
    if (!/^https:\/\//i.test(url)) continue;
    if (item.mature === true) continue;
    if (
      Array.isArray(item.unstable__sensitivity) &&
      item.unstable__sensitivity.length > 0
    ) {
      continue;
    }
    const licenca = String(item.license || '').toLowerCase();
    if (licenca !== 'cc0' && licenca !== 'by') continue;
    const duracao = Number(item.duration) || 0;
    if (duracao < 25000 || duracao > 8 * 60 * 1000) continue;
    const tipo = String(item.filetype || '').toLowerCase();
    if (tipo && !['mp3', 'ogg', 'wav'].includes(tipo)) continue;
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
    if (MUSICA_BLOQUEADA.test(texto)) continue;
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

async function obterToken() {
  const credenciais = JSON.parse(fs.readFileSync(credenciaisPath, 'utf8'));
  const corpo = new URLSearchParams({
    client_id: credenciais.client_id,
    client_secret: credenciais.client_secret,
    grant_type: 'client_credentials',
  });
  const resposta = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
      'User-Agent': 'anime-ia-worker/1.0',
    },
    body: corpo.toString(),
  });
  if (!resposta.ok) {
    throw new Error(`Openverse auth HTTP ${resposta.status}`);
  }
  const dados = await resposta.json();
  return dados.access_token;
}

async function buscarHumor(humor, consulta, token) {
  const params = new URLSearchParams({
    q: consulta,
    license: 'cc0,by',
    duration: 'min:25000',
    page_size: '20',
  });
  const headers = {
    Accept: 'application/json',
    'User-Agent': 'anime-ia-worker/1.0',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const resposta = await fetch(`${OPENVERSE_URL}?${params.toString()}`, {
    headers,
  });
  if (!resposta.ok) {
    throw new Error(`Openverse HTTP ${resposta.status} (${humor})`);
  }
  const corpo = await resposta.json();
  return extrairFaixas(corpo).slice(0, 12);
}

function publicarNoKv(humor, arquivo) {
  const wrangler = JSON.parse(
    fs.readFileSync(path.join(raiz, 'wrangler.jsonc'), 'utf8'),
  );
  const kv = (wrangler.kv_namespaces || [])[0];
  if (!kv?.id) {
    throw new Error('ID do KV n\u00e3o encontrado em wrangler.jsonc.');
  }
  const argumentos = [
    '--yes',
    'wrangler@latest',
    'kv',
    'key',
    'put',
    '--namespace-id',
    kv.id,
    `${PREFIXO}${humor}`,
    '--path',
    arquivo,
  ];
  const resultado = spawnSync(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    argumentos,
    {
      cwd: raiz,
      stdio: 'inherit',
      shell: process.platform === 'win32',
      env: {
        ...process.env,
        CI: 'true',
        WRANGLER_HIDE_BANNER: 'true',
      },
    },
  );
  return resultado.status === 0;
}

async function main() {
  const publicar = process.argv.includes('--publicar');
  fs.mkdirSync(cacheDir, { recursive: true });
  const token = await obterToken();
  let falhas = 0;
  for (const [humor, consulta] of Object.entries(HUMORES)) {
    try {
      const tracks = await buscarHumor(humor, consulta, token);
      const dados = {
        ok: true,
        humor,
        tracks,
        atualizadoEm: new Date().toISOString(),
      };
      const arquivo = path.join(cacheDir, `${humor}.json`);
      fs.writeFileSync(arquivo, JSON.stringify(dados));
      console.log(`${humor}: ${tracks.length} faixas`);
      if (publicar && tracks.length > 0) {
        const ok = publicarNoKv(humor, arquivo);
        console.log(`  KV ${humor}: ${ok ? 'ok' : 'falhou'}`);
        if (!ok) falhas += 1;
      }
    } catch (erro) {
      falhas += 1;
      console.error(`${humor}: ${erro?.message || erro}`);
    }
  }
  process.exit(falhas > 0 ? 1 : 0);
}

main().catch(erro => {
  console.error(erro?.message || erro);
  process.exit(1);
});
