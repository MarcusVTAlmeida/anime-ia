/* eslint-env node */
/**
 * Atualiza as playlists de trilha do Worker a partir da Openverse.
 *
 * Uso local (fora do Cloudflare, que compartilha IP e costuma tomar 429):
 *   node scripts/atualizar-musicas.js            # só gera os JSONs locais
 *   node scripts/atualizar-musicas.js --publicar # gera e grava no KV do Worker
 *
 * Precisa de openverse.local.json (ignorado pelo Git) com client_id/client_secret.
 * As faixas novas são mescladas às já existentes: uma consulta que falhar
 * (ex.: cota anônima) nunca encolhe nem apaga a playlist atual.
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
const LIMITE_POR_HUMOR = 40;
const ESPERA_ENTRE_BUSCAS_MS = 300;

const HUMORES = {
  leitura: [
    'calm ambient piano music',
    'relaxing fantasy music',
    'peaceful orchestral ambient',
    'soft piano study music',
  ],
  tensao: [
    'suspense tension thriller loop',
    'dark suspense music',
    'mystery tension ambient',
    'dramatic tension soundtrack',
  ],
  terror: [
    'horror dark ambient loop',
    'creepy horror music',
    'haunted ambient soundscape',
    'eerie atmosphere music',
  ],
  combate: [
    'action adventure battle loop',
    'epic battle orchestral',
    'intense action percussion',
    'fight scene music',
  ],
  vitoria: [
    'victory fanfare heroic',
    'triumphant orchestral music',
    'heroic victory loop',
    'celebratory orchestral music',
  ],
  epilogo: [
    'emotional piano ambient',
    'sad emotional soundtrack',
    'melancholic piano music',
    'reflective ambient music',
  ],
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

function mesclarFaixas(existentes, novas) {
  const vistos = new Set();
  const lista = [];
  for (const faixa of [
    ...(Array.isArray(novas) ? novas : []),
    ...(Array.isArray(existentes) ? existentes : []),
  ]) {
    if (!faixa?.id || vistos.has(faixa.id)) continue;
    vistos.add(faixa.id);
    lista.push(faixa);
    if (lista.length >= LIMITE_POR_HUMOR) break;
  }
  return lista;
}

async function obterToken() {
  try {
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
      console.warn(`Token Openverse indisponível (HTTP ${resposta.status}); seguindo sem token.`);
      return '';
    }
    const dados = await resposta.json();
    return String(dados?.access_token || '');
  } catch (erro) {
    console.warn(`Sem token Openverse (${erro?.message || erro}); seguindo sem token.`);
    return '';
  }
}

function esperar(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function buscarHumor(humor, consultas, token) {
  const novas = [];
  const vistos = new Set();
  let ultimoErro = null;
  for (const consulta of consultas) {
    try {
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
        throw new Error(`Openverse HTTP ${resposta.status}`);
      }
      const corpo = await resposta.json();
      for (const faixa of extrairFaixas(corpo)) {
        if (!vistos.has(faixa.id)) {
          vistos.add(faixa.id);
          novas.push(faixa);
        }
      }
    } catch (erro) {
      ultimoErro = erro;
      console.warn(`${humor}: consulta falhou (${erro?.message || erro}).`);
      if (String(erro?.message || erro).includes('429')) {
        break;
      }
    }
    await esperar(ESPERA_ENTRE_BUSCAS_MS);
  }
  if (novas.length === 0 && ultimoErro) {
    throw ultimoErro;
  }
  return novas;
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
  for (const [humor, consultas] of Object.entries(HUMORES)) {
    const arquivo = path.join(cacheDir, `${humor}.json`);
    let existentes = [];
    try {
      const salvo = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
      existentes = Array.isArray(salvo?.tracks) ? salvo.tracks : [];
    } catch {
      // Sem cache local ainda.
    }
    let novas = [];
    try {
      novas = await buscarHumor(humor, consultas, token);
    } catch (erro) {
      console.warn(`${humor}: sem faixas novas (${erro?.message || erro}).`);
    }
    const tracks = mesclarFaixas(existentes, novas);
    if (tracks.length === 0) {
      falhas += 1;
      console.error(`${humor}: nenhuma faixa disponível.`);
      continue;
    }
    const dados = {
      ok: true,
      humor,
      tracks,
      atualizadoEm: new Date().toISOString(),
    };
    fs.writeFileSync(arquivo, JSON.stringify(dados));
    console.log(
      `${humor}: +${novas.length} novas, ${tracks.length} no total`,
    );
    if (publicar) {
      const ok = publicarNoKv(humor, arquivo);
      console.log(`  KV ${humor}: ${ok ? 'ok' : 'falhou'}`);
      if (!ok) falhas += 1;
    }
  }
  process.exit(falhas > 0 ? 1 : 0);
}

main().catch(erro => {
  console.error(erro?.message || erro);
  process.exit(1);
});
