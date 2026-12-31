import worker, {
  MUSIC_HUMORES,
  extrairFaixasOpenverse,
  mesclarFaixasMusica,
  normalizarHumorMusica,
} from '../worker/index';

function criarKv() {
  const mapa = new Map();
  return {
    mapa,
    kv: {
      get: async chave => (mapa.has(chave) ? mapa.get(chave) : null),
      put: async (chave, valor) => {
        mapa.set(chave, valor);
      },
    },
  };
}

const fetchOriginal = global.fetch;

afterEach(() => {
  if (fetchOriginal) {
    global.fetch = fetchOriginal;
  } else {
    delete global.fetch;
  }
  jest.restoreAllMocks();
});

test('filtro da Openverse mantém só faixas CC0/CC-BY, https, música e tamanho útil', () => {
  const faixas = extrairFaixasOpenverse({
    results: [
      {
        id: 'ok',
        title: 'Horror Ambient Loop',
        creator: 'Autor',
        license: 'cc0',
        license_version: '1.0',
        url: 'https://cdn.exemplo/ok.mp3',
        duration: 60000,
        filetype: 'mp3',
        tags: [{ name: 'horror' }, { name: 'loop' }],
        attribution: 'ok credit',
      },
      {
        id: 'curta',
        title: 'Horror hit',
        license: 'cc0',
        url: 'https://cdn.exemplo/curta.mp3',
        duration: 4000,
        filetype: 'mp3',
        tags: [{ name: 'horror' }],
      },
      {
        id: 'nc',
        title: 'Horror NC',
        license: 'by-nc',
        url: 'https://cdn.exemplo/nc.mp3',
        duration: 60000,
        filetype: 'mp3',
        tags: [{ name: 'horror' }],
      },
      {
        id: 'adulta',
        title: 'Horror adulto',
        license: 'cc0',
        url: 'https://cdn.exemplo/adulta.mp3',
        duration: 60000,
        filetype: 'mp3',
        mature: true,
        tags: [{ name: 'horror' }],
      },
      {
        id: 'http',
        title: 'Horror loop',
        license: 'cc0',
        url: 'http://cdn.exemplo/http.mp3',
        duration: 60000,
        filetype: 'mp3',
        tags: [{ name: 'horror' }],
      },
    ],
  });

  expect(faixas.map(item => item.id)).toEqual(['ok']);
  expect(faixas[0]).toMatchObject({
    titulo: 'Horror Ambient Loop',
    licenca: 'CC0 1.0',
    attribution: 'ok credit',
  });
});

test('GET /music busca por clima, usa cache no KV e envia a chave quando existe', async () => {
  const { kv, mapa } = criarKv();
  const fetchMock = jest.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      results: [
        {
          id: 'ok1',
          title: 'Dark Horror Ambient Loop',
          creator: 'Autor A',
          license: 'cc0',
          license_version: '1.0',
          license_url: 'https://creativecommons.org/publicdomain/zero/1.0/',
          foreign_landing_url: 'https://freesound.org/s/1',
          provider: 'freesound',
          url: 'https://cdn.exemplo/ok1.mp3',
          duration: 60000,
          filetype: 'mp3',
          tags: [{ name: 'horror' }, { name: 'loop' }],
          attribution: 'ok1 credit',
        },
      ],
    }),
  }));
  global.fetch = fetchMock;
  const req = {
    method: 'GET',
    url: 'https://worker.local/music?humor=terror',
    headers: { get: () => null },
  };

  const r1 = await worker.fetch(req, { MODEL_HEALTH: kv }, {});
  expect(r1.status).toBe(200);
  const dados = await r1.json();
  expect(dados.humor).toBe('terror');
  expect(dados.tracks.map(item => item.id)).toEqual(['ok1']);

  const urls = fetchMock.mock.calls.map(([endereco]) => new URL(endereco));
  expect(urls[0].searchParams.get('q')).toBe(MUSIC_HUMORES.terror.consulta);
  expect(urls.every(url => url.searchParams.get('license') === 'cc0,by')).toBe(
    true,
  );
  expect(
    urls.some(url =>
      MUSIC_HUMORES.terror.consultas.includes(url.searchParams.get('q')),
    ),
  ).toBe(true);
  expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
  expect(mapa.has('music:v2:terror')).toBe(true);

  const chamadasAntesDoCache = fetchMock.mock.calls.length;
  const r2 = await worker.fetch(req, { MODEL_HEALTH: kv }, {});
  expect(r2.status).toBe(200);
  expect(fetchMock).toHaveBeenCalledTimes(chamadasAntesDoCache);

  await worker.fetch(
    {
      method: 'GET',
      url: 'https://worker.local/music?humor=leitura',
      headers: { get: () => null },
    },
    { MODEL_HEALTH: kv, OPENVERSE_API_KEY: 'chave-teste' },
    {},
  );
  const chamadaComChave = fetchMock.mock.calls[fetchMock.mock.calls.length - 1];
  expect(chamadaComChave[1].headers.Authorization).toBe('Bearer chave-teste');
});

test('humor inválido cai em leitura e falha da Openverse retorna 503', async () => {
  expect(normalizarHumorMusica('inexistente')).toBe('leitura');
  global.fetch = jest.fn(async () => ({ ok: false, status: 429 }));
  const resposta = await worker.fetch(
    {
      method: 'GET',
      url: 'https://worker.local/music?humor=terror',
      headers: { get: () => null },
    },
    {},
    {},
  );
  expect(resposta.status).toBe(503);
});

test('usa client_id/client_secret para obter e cachear o token OAuth da Openverse', async () => {
  const { kv, mapa } = criarKv();
  const fetchMock = jest.fn(async (url, opcoes) => {
    if (String(url).includes('/auth_tokens/token/')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          access_token: 'token-oauth-123',
          expires_in: 3600,
          token_type: 'Bearer',
        }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        results: [
          {
            id: 'combate-1',
            title: 'Battle Action Loop',
            creator: 'Autor C',
            license: 'cc0',
            url: 'https://cdn.exemplo/combate.mp3',
            duration: 60000,
            filetype: 'mp3',
            tags: [{ name: 'battle' }, { name: 'loop' }],
            attribution: 'combate credit',
          },
        ],
      }),
    };
  });
  global.fetch = fetchMock;
  const env = {
    MODEL_HEALTH: kv,
    OPENVERSE_CLIENT_ID: 'cid-teste',
    OPENVERSE_CLIENT_SECRET: 'segredo-teste',
  };
  const req = {
    method: 'GET',
    url: 'https://worker.local/music?humor=combate',
    headers: { get: () => null },
  };

  const r1 = await worker.fetch(req, env, {});
  expect(r1.status).toBe(200);
  const dados = await r1.json();
  expect(dados.tracks.map(item => item.id)).toEqual(['combate-1']);

  const chamadaToken = fetchMock.mock.calls.find(([url]) =>
    String(url).includes('/auth_tokens/token/'),
  );
  expect(chamadaToken).toBeTruthy();
  const corpoToken = new URLSearchParams(chamadaToken[1].body);
  expect(corpoToken.get('client_id')).toBe('cid-teste');
  expect(corpoToken.get('client_secret')).toBe('segredo-teste');
  expect(corpoToken.get('grant_type')).toBe('client_credentials');
  expect(mapa.has('music:token:v1')).toBe(true);

  const chamadaMusica = fetchMock.mock.calls.find(([url]) =>
    String(url).includes('api.openverse.org/v1/audio/'),
  );
  expect(chamadaMusica[1].headers.Authorization).toBe(
    'Bearer token-oauth-123',
  );

  const chamadasDepoisDoPrimeiro = fetchMock.mock.calls.length;
  expect(chamadasDepoisDoPrimeiro).toBe(
    1 + MUSIC_HUMORES.combate.consultas.length,
  );
  await worker.fetch(req, env, {});
  expect(fetchMock).toHaveBeenCalledTimes(chamadasDepoisDoPrimeiro);
});

test('cache do KV sem expirar é servido quando a Openverse falha e mescla faixas novas', async () => {
  const antigas = [
    {
      id: 'antiga-1',
      titulo: 'Antiga 1',
      url: 'https://cdn.exemplo/antiga-1.mp3',
    },
  ];
  const agora = new Date();
  const velho = new Date(agora.getTime() - 10 * 24 * 60 * 60 * 1000);
  const { kv, mapa } = criarKv();
  mapa.set(
    'music:v2:terror',
    JSON.stringify({
      ok: true,
      humor: 'terror',
      tracks: antigas,
      atualizadoEm: velho.toISOString(),
    }),
  );
  const req = {
    method: 'GET',
    url: 'https://worker.local/music?humor=terror',
    headers: { get: () => null },
  };

  global.fetch = jest.fn(async () => ({ ok: false, status: 429 }));
  const falha = await worker.fetch(req, { MODEL_HEALTH: kv }, {});
  expect(falha.status).toBe(200);
  const dadosFalha = await falha.json();
  expect(dadosFalha.tracks.map(item => item.id)).toEqual(['antiga-1']);
  expect(dadosFalha.cache).toBe('kv-stale');

  // A falha recente evita consultar a Openverse a cada requisição.
  const antes = global.fetch.mock.calls.length;
  await worker.fetch(req, { MODEL_HEALTH: kv }, {});
  expect(global.fetch.mock.calls.length).toBe(antes);

  // Depois do intervalo de nova tentativa, faixas novas são somadas às antigas.
  const salvo = JSON.parse(mapa.get('music:v2:terror'));
  salvo.ultimaTentativaEm = velho.toISOString();
  mapa.set('music:v2:terror', JSON.stringify(salvo));
  global.fetch = jest.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      results: [
        {
          id: 'nova-1',
          title: 'Dark Horror Ambient Loop',
          license: 'cc0',
          url: 'https://cdn.exemplo/nova-1.mp3',
          duration: 60000,
          filetype: 'mp3',
          tags: [{ name: 'horror' }],
          attribution: 'nova',
        },
      ],
    }),
  }));
  const resposta = await worker.fetch(req, { MODEL_HEALTH: kv }, {});
  expect(resposta.status).toBe(200);
  const dados = await resposta.json();
  expect(dados.tracks.map(item => item.id)).toEqual([
    'nova-1',
    'antiga-1',
  ]);
  expect(dados.tracks).toHaveLength(2);

  const mescladas = mesclarFaixasMusica(
    Array.from({ length: 40 }, (_, i) => ({ id: `velha-${i}` })),
    [
      { id: 'nova-a' },
      { id: 'nova-a' },
      { id: 'nova-b' },
    ],
  );
  expect(mescladas).toHaveLength(40);
  expect(mescladas.slice(0, 2).map(item => item.id)).toEqual([
    'nova-a',
    'nova-b',
  ]);
  expect(mescladas.some(item => item.id === 'velha-39')).toBe(false);
});
