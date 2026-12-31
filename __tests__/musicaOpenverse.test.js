import worker, {
  MUSIC_HUMORES,
  extrairFaixasOpenverse,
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

  const url = new URL(fetchMock.mock.calls[0][0]);
  expect(url.searchParams.get('q')).toBe(MUSIC_HUMORES.terror.consulta);
  expect(url.searchParams.get('license')).toBe('cc0,by');
  expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
  expect(mapa.has('music:v2:terror')).toBe(true);

  const r2 = await worker.fetch(req, { MODEL_HEALTH: kv }, {});
  expect(r2.status).toBe(200);
  expect(fetchMock).toHaveBeenCalledTimes(1);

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

  await worker.fetch(req, env, {});
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
