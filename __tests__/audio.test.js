import AsyncStorage from '@react-native-async-storage/async-storage';
import Sound from 'react-native-sound';
import { configurarIA } from '../src/ai/aiClient';
import {
  carregarPreferenciasAudio,
  definirDuckingTrilha,
  definirHumorTrilha,
  definirTrilhaAtiva,
  iniciarTrilha,
  limparCacheMusicas,
  listarCreditosMusica,
  pararTrilha,
} from '../src/services/audio';

const fetchOriginal = global.fetch;

beforeEach(async () => {
  await AsyncStorage.clear();
  Sound.instancias.length = 0;
  Sound.falhar = null;
  limparCacheMusicas();
  configurarIA({ modo: 'mock', proxyUrl: '', timeoutMs: 30000 });
  definirHumorTrilha('leitura');
  await carregarPreferenciasAudio();
});

afterEach(() => {
  definirDuckingTrilha(false);
  pararTrilha();
  definirHumorTrilha('leitura');
  limparCacheMusicas();
  Sound.instancias.length = 0;
  Sound.falhar = null;
  configurarIA({ modo: 'mock', proxyUrl: '', timeoutMs: 30000 });
  if (fetchOriginal) {
    global.fetch = fetchOriginal;
  } else {
    delete global.fetch;
  }
  jest.restoreAllMocks();
});

function respostaPlaylist(tracks) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ ok: true, tracks }),
  };
}

test('a trilha usa o callback como onError e realmente toca', async () => {
  iniciarTrilha();
  await new Promise(resolve => setTimeout(resolve, 30));

  const trilha = Sound.instancias.find(
    item => item.nome === 'trilha_ambiente',
  );
  expect(trilha).toBeTruthy();
  expect(trilha.basePath).toBeNull();
  expect(trilha.loops).toBe(-1);
  expect(trilha.volume).toBe(0.2);
  expect(trilha.played).toBe(true);
});

test('trilha desligada nas preferências não cria som', async () => {
  await definirTrilhaAtiva(false);
  iniciarTrilha();
  await new Promise(resolve => setTimeout(resolve, 30));
  expect(
    Sound.instancias.some(item => item.nome === 'trilha_ambiente'),
  ).toBe(false);
});

test('a trilha abaixa quando o narrador fala e volta ao volume normal depois', async () => {
  iniciarTrilha();
  await new Promise(resolve => setTimeout(resolve, 30));
  const trilha = Sound.instancias.find(
    item => item.nome === 'trilha_ambiente',
  );
  expect(trilha.volume).toBe(0.2);

  definirDuckingTrilha(true);
  expect(trilha.volume).toBe(0.08);
  definirDuckingTrilha(false);
  expect(trilha.volume).toBe(0.2);
});

describe('trilha adaptativa online', () => {
  test('busca a playlist do clima, toca uma faixa e registra os créditos', async () => {
    configurarIA({
      modo: 'remoto',
      proxyUrl: 'https://proxy.exemplo/v1',
      timeoutMs: 30000,
    });
    global.fetch = jest.fn(async endereco => {
      const url = String(endereco);
      if (url.includes('/music?humor=leitura')) {
        return respostaPlaylist([
          {
            id: 'l1',
            titulo: 'Leitura 1',
            autor: 'Autor A',
            licenca: 'CC0 1.0',
            url: 'https://cdn.exemplo/l1.mp3',
            attribution: 'Leitura 1 attribution',
          },
          {
            id: 'l2',
            titulo: 'Leitura 2',
            autor: 'Autor B',
            licenca: 'CC BY 4.0',
            url: 'https://cdn.exemplo/l2.mp3',
            attribution: 'Leitura 2 attribution',
          },
        ]);
      }
      if (url.includes('/music?humor=terror')) {
        return respostaPlaylist([
          {
            id: 't1',
            titulo: 'Terror 1',
            autor: 'Autor T',
            licenca: 'CC0 1.0',
            url: 'https://cdn.exemplo/t1.mp3',
            attribution: 'Terror attribution',
          },
        ]);
      }
      return respostaPlaylist([]);
    });

    iniciarTrilha();
    await new Promise(resolve => setTimeout(resolve, 30));

    const primeira = Sound.instancias.find(item =>
      item.nome.startsWith('https://cdn.exemplo/l'),
    );
    expect(primeira).toBeTruthy();
    expect(primeira.basePath).toBeNull();
    expect(primeira.loops).toBe(0);
    expect(primeira.volume).toBe(0.2);
    expect(primeira.played).toBe(true);

    const creditos = await listarCreditosMusica();
    expect(creditos).toHaveLength(1);
    expect(creditos[0].attribution).toMatch(/Leitura/);

    definirHumorTrilha('terror');
    await new Promise(resolve => setTimeout(resolve, 30));

    const terror = Sound.instancias.find(
      item => item.nome === 'https://cdn.exemplo/t1.mp3',
    );
    expect(terror).toBeTruthy();
    expect(terror.played).toBe(true);
    expect(primeira.stopped).toBe(true);
    expect((await listarCreditosMusica()).length).toBeGreaterThanOrEqual(2);
  });

  test('quando a faixa termina escolhe outra do mesmo clima sem repetir', async () => {
    configurarIA({
      modo: 'remoto',
      proxyUrl: 'https://proxy.exemplo/v1',
      timeoutMs: 30000,
    });
    jest.spyOn(Math, 'random').mockReturnValue(0);
    global.fetch = jest.fn(async endereco => {
      const url = String(endereco);
      if (url.includes('/music?humor=leitura')) {
        return respostaPlaylist([
          {
            id: 'a',
            titulo: 'A',
            url: 'https://cdn.exemplo/a.mp3',
            attribution: 'A credit',
          },
          {
            id: 'b',
            titulo: 'B',
            url: 'https://cdn.exemplo/b.mp3',
            attribution: 'B credit',
          },
        ]);
      }
      return respostaPlaylist([]);
    });

    iniciarTrilha();
    await new Promise(resolve => setTimeout(resolve, 30));
    const primeira = Sound.instancias.find(
      item => item.nome === 'https://cdn.exemplo/a.mp3',
    );
    expect(primeira).toBeTruthy();

    primeira.finish();
    await new Promise(resolve => setTimeout(resolve, 30));

    const segunda = Sound.instancias.find(
      item => item.nome === 'https://cdn.exemplo/b.mp3',
    );
    expect(segunda).toBeTruthy();
    expect(segunda.played).toBe(true);
  });

  test('sem internet ou sem faixas cai na trilha local em loop', async () => {
    configurarIA({
      modo: 'remoto',
      proxyUrl: 'https://proxy.exemplo/v1',
      timeoutMs: 30000,
    });
    global.fetch = jest.fn().mockRejectedValue(new Error('offline'));

    iniciarTrilha();
    await new Promise(resolve => setTimeout(resolve, 30));

    const local = Sound.instancias.find(
      item => item.nome === 'trilha_ambiente',
    );
    expect(local).toBeTruthy();
    expect(local.basePath).toBeNull();
    expect(local.loops).toBe(-1);
    expect(local.volume).toBe(0.2);
    expect(local.played).toBe(true);
  });

  test('o loop local começa na hora e cobre o carregamento da faixa remota', async () => {
    configurarIA({
      modo: 'remoto',
      proxyUrl: 'https://proxy.exemplo/v1',
      timeoutMs: 30000,
    });
    let resolverLeitura;
    global.fetch = jest.fn(endereco => {
      const url = String(endereco);
      if (url.includes('/music?humor=leitura')) {
        return new Promise(resolve => {
          resolverLeitura = resolve;
        });
      }
      return Promise.resolve(respostaPlaylist([]));
    });

    iniciarTrilha();
    await new Promise(resolve => setTimeout(resolve, 30));

    const local = Sound.instancias.find(
      item => item.nome === 'trilha_ambiente',
    );
    expect(local).toBeTruthy();
    expect(local.played).toBe(true);
    expect(local.loops).toBe(-1);
    expect(local.paused).toBe(false);

    resolverLeitura(
      respostaPlaylist([
        {
          id: 'r1',
          titulo: 'Remota 1',
          url: 'https://cdn.exemplo/r1.mp3',
          attribution: 'Remota 1',
        },
      ]),
    );
    await new Promise(resolve => setTimeout(resolve, 30));

    const remota = Sound.instancias.find(
      item => item.nome === 'https://cdn.exemplo/r1.mp3',
    );
    expect(remota).toBeTruthy();
    expect(remota.played).toBe(true);
    expect(local.paused).toBe(true);
  });

  test('se a próxima faixa falhar, o loop local assume sem silêncio', async () => {
    configurarIA({
      modo: 'remoto',
      proxyUrl: 'https://proxy.exemplo/v1',
      timeoutMs: 30000,
    });
    jest.spyOn(Math, 'random').mockReturnValue(0);
    global.fetch = jest.fn(async endereco => {
      if (String(endereco).includes('/music?humor=leitura')) {
        return respostaPlaylist([
          {
            id: 'a',
            titulo: 'A',
            url: 'https://cdn.exemplo/a.mp3',
            attribution: 'A',
          },
          {
            id: 'b',
            titulo: 'B',
            url: 'https://cdn.exemplo/b.mp3',
            attribution: 'B',
          },
        ]);
      }
      return respostaPlaylist([]);
    });

    iniciarTrilha();
    await new Promise(resolve => setTimeout(resolve, 30));
    const local = Sound.instancias.find(
      item => item.nome === 'trilha_ambiente',
    );
    const primeira = Sound.instancias.find(
      item => item.nome === 'https://cdn.exemplo/a.mp3',
    );
    expect(primeira.played).toBe(true);
    expect(local.paused).toBe(true);

    Sound.falhar = /b\.mp3$/;
    primeira.finish();
    await new Promise(resolve => setTimeout(resolve, 40));

    const segunda = Sound.instancias.find(
      item => item.nome === 'https://cdn.exemplo/b.mp3',
    );
    expect(segunda).toBeTruthy();
    expect(segunda.released).toBe(true);
    expect(local.paused).toBe(false);
    expect(local.played).toBe(true);
  });

  test('pararTrilha encerra a faixa remota e o loop local', async () => {
    configurarIA({
      modo: 'remoto',
      proxyUrl: 'https://proxy.exemplo/v1',
      timeoutMs: 30000,
    });
    global.fetch = jest.fn(async endereco => {
      if (String(endereco).includes('/music?humor=leitura')) {
        return respostaPlaylist([
          {
            id: 'r1',
            titulo: 'Remota 1',
            url: 'https://cdn.exemplo/r1.mp3',
            attribution: 'Remota 1',
          },
        ]);
      }
      return respostaPlaylist([]);
    });

    iniciarTrilha();
    await new Promise(resolve => setTimeout(resolve, 30));
    const local = Sound.instancias.find(
      item => item.nome === 'trilha_ambiente',
    );
    const remota = Sound.instancias.find(
      item => item.nome === 'https://cdn.exemplo/r1.mp3',
    );
    expect(remota.played).toBe(true);

    pararTrilha();
    expect(remota.stopped).toBe(true);
    expect(remota.released).toBe(true);
    expect(local.stopped).toBe(true);
    expect(local.released).toBe(true);
  });

  test('ligar a preferência não inicia a trilha fora da História', async () => {
    await definirTrilhaAtiva(false);
    await definirTrilhaAtiva(true);
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(Sound.instancias).toHaveLength(0);
  });
});
