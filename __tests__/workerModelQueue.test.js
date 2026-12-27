import worker, {
  MODELOS_GRATUITOS,
  MODELOS_PAGOS,
  corridaComHedge,
  descobrirCatalogoModelos,
  estadoPadraoModelos,
  executarModelos,
  extrairModelosCatalogo,
  limparCacheCatalogoModelos,
  montarCatalogoDinamico,
  normalizarEstadoModelos,
  ordemDisponivelModelos,
  registrarFalhaModelo,
  registrarLentidaoModelo,
  registrarSucessoModelo,
} from '../worker/index';

const AGORA = Date.UTC(2026, 10, 28, 12, 0, 0);

function requisicaoPost() {
  return {
    method: 'POST',
    headers: {
      get: nome => {
        const chave = String(nome).toLowerCase();
        if (chave === 'authorization') return 'Bearer token-teste';
        if (chave === 'content-length') return '100';
        return null;
      },
    },
    text: async () =>
      JSON.stringify({
        messages: [{ role: 'user', content: 'teste' }],
        tarefa: 'turno',
      }),
  };
}

describe('fila adaptativa de modelos do Worker', () => {
  beforeEach(() => {
    limparCacheCatalogoModelos();
  });

  test('a ordem padrão coloca pagos antes dos gratuitos e completa ausentes', () => {
    const padrao = estadoPadraoModelos();

    expect(padrao.ordem.slice(0, MODELOS_PAGOS.length)).toEqual(
      MODELOS_PAGOS,
    );
    expect(padrao.ordem.slice(MODELOS_PAGOS.length)).toEqual(
      MODELOS_GRATUITOS,
    );

    const parcial = normalizarEstadoModelos({
      ordem: [MODELOS_GRATUITOS[0], MODELOS_PAGOS[0], MODELOS_PAGOS[0]],
    });

    expect(parcial.ordem[0]).toBe(MODELOS_GRATUITOS[0]);
    expect(parcial.ordem).toContain(MODELOS_PAGOS[0]);
    expect(parcial.ordem).toHaveLength(
      MODELOS_PAGOS.length + MODELOS_GRATUITOS.length,
    );
    expect(new Set(parcial.ordem).size).toBe(parcial.ordem.length);
  });

  test('duas falhas consecutivas movem o modelo para o fim sem cooldown', () => {
    let estado = estadoPadraoModelos();
    const modelo = MODELOS_PAGOS[0];

    estado = registrarFalhaModelo(estado, modelo, 'timeout', AGORA);
    expect(estado.ordem[0]).toBe(modelo);
    expect(estado.estatisticas[modelo].falhas).toBe(1);

    estado = registrarFalhaModelo(
      estado,
      modelo,
      'timeout',
      AGORA + 1000,
    );
    expect(estado.ordem[estado.ordem.length - 1]).toBe(modelo);
    expect(estado.estatisticas[modelo].rebaixado).toBe(true);

    const disponiveis = ordemDisponivelModelos(estado);
    expect(disponiveis[0]).toBe(MODELOS_PAGOS[1]);
    expect(disponiveis[disponiveis.length - 1]).toBe(modelo);
  });

  test('três lentidões também movem o modelo para o fim', () => {
    let estado = estadoPadraoModelos();
    const modelo = MODELOS_PAGOS[1];

    for (let indice = 0; indice < 3; indice += 1) {
      estado = registrarLentidaoModelo(
        estado,
        modelo,
        AGORA + indice * 1000,
      );
    }

    expect(estado.ordem[estado.ordem.length - 1]).toBe(modelo);
    expect(estado.estatisticas[modelo].rebaixado).toBe(true);
  });

  test('sucesso limpa o rebaixamento e sobe uma posição', () => {
    let estado = estadoPadraoModelos();
    const modelo = MODELOS_PAGOS[0];

    estado = registrarFalhaModelo(estado, modelo, 'timeout', AGORA);
    estado = registrarFalhaModelo(estado, modelo, 'timeout', AGORA + 1);
    expect(estado.ordem[estado.ordem.length - 1]).toBe(modelo);

    const posicaoAntes = estado.ordem.indexOf(modelo);
    estado = registrarSucessoModelo(estado, modelo, AGORA + 2);

    expect(estado.ordem.indexOf(modelo)).toBe(posicaoAntes - 1);
    expect(estado.estatisticas[modelo].falhas).toBe(0);
    expect(estado.estatisticas[modelo].rebaixado).toBe(false);
  });

  test('hedge não inicia o free quando o principal responde antes do grace', async () => {
    const iniciarFallback = jest.fn();
    const principal = {
      modelo: 'principal',
      abortar: jest.fn(),
      promessa: Promise.resolve({
        ok: true,
        modelo: 'principal',
        dados: { escolha: 'principal' },
      }),
    };

    const resultado = await corridaComHedge({
      principal,
      principalId: 'principal',
      iniciarFallback,
      graceMs: 50,
    });

    expect(iniciarFallback).not.toHaveBeenCalled();
    expect(resultado).toMatchObject({
      ok: true,
      origem: 'principal',
      modelo: 'principal',
    });
  });

  test('hedge usa o free quando o principal passa do grace', async () => {
    const abortarPrincipal = jest.fn();
    const principal = {
      modelo: 'principal',
      abortar: abortarPrincipal,
      promessa: new Promise(() => {}),
    };
    const fallback = {
      modelo: 'free',
      abortar: jest.fn(),
      promessa: Promise.resolve({
        ok: true,
        modelo: 'free',
        dados: { escolha: 'free' },
      }),
    };

    const resultado = await corridaComHedge({
      principal,
      principalId: 'principal',
      iniciarFallback: () => fallback,
      graceMs: 10,
    });

    expect(abortarPrincipal).toHaveBeenCalled();
    expect(resultado).toMatchObject({
      ok: true,
      origem: 'fallback',
      modelo: 'free',
      principalLento: true,
    });
  });

  test('free começa no grace, mas só assume a resposta no decide', async () => {
    const inicio = Date.now();
    let fallbackIniciadoEm = 0;
    const principal = {
      modelo: 'principal',
      abortar: jest.fn(),
      promessa: new Promise(() => {}),
    };
    const fallback = {
      modelo: 'free',
      abortar: jest.fn(),
      promessa: Promise.resolve({
        ok: true,
        modelo: 'free',
        dados: { escolha: 'free' },
      }),
    };

    const resultado = await corridaComHedge({
      principal,
      principalId: 'principal',
      iniciarFallback: () => {
        fallbackIniciadoEm = Date.now();
        return fallback;
      },
      graceMs: 10,
      decideMs: 60,
    });

    expect(fallbackIniciadoEm - inicio).toBeGreaterThanOrEqual(8);
    expect(Date.now() - inicio).toBeGreaterThanOrEqual(55);
    expect(resultado).toMatchObject({
      ok: true,
      origem: 'fallback',
      modelo: 'free',
    });
  });

  test('hedge devolve falha dos dois quando principal e free falham', async () => {
    const principal = {
      modelo: 'principal',
      abortar: jest.fn(),
      promessa: new Promise(resolve => {
        setTimeout(
          () =>
            resolve({
              ok: false,
              modelo: 'principal',
              status: 504,
              motivo: 'timeout',
            }),
          20,
        );
      }),
    };
    const fallback = {
      modelo: 'free',
      abortar: jest.fn(),
      promessa: new Promise(resolve => {
        setTimeout(
          () =>
            resolve({
              ok: false,
              modelo: 'free',
              status: 504,
              motivo: 'timeout',
            }),
          15,
        );
      }),
    };

    const resultado = await corridaComHedge({
      principal,
      principalId: 'principal',
      iniciarFallback: () => fallback,
      graceMs: 5,
    });

    expect(resultado.ok).toBe(false);
    expect(resultado.origem).toBe('ambos');
    expect(resultado.falhas).toHaveLength(2);
  });

  test('executarModelos usa o primeiro modelo e registra sucesso', async () => {
    const fetchOriginal = global.fetch;
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [] }),
    });
    global.fetch = fetchMock;

    try {
      const estado = estadoPadraoModelos();
      const resultado = await executarModelos({
        mensagens: [{ role: 'user', content: 'teste' }],
        env: {
          OPENCODE_API_KEY: 'chave-teste',
          OPENCODE_BASE_URL: 'https://provedor.exemplo/v1',
        },
        ctx: null,
        uid: 'uid-teste',
        tarefa: 'turno',
        estado,
      });

      expect(resultado.ok).toBe(true);
      expect(resultado.modelo).toBe(estado.ordem[0]);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      global.fetch = fetchOriginal;
    }
  });

  test('executarModelos usa um free logo após o pago falhar rápido', async () => {
    const fetchOriginal = global.fetch;
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ choices: [] }),
      });
    global.fetch = fetchMock;

    try {
      const estado = estadoPadraoModelos();
      const resultado = await executarModelos({
        mensagens: [{ role: 'user', content: 'teste' }],
        env: {
          OPENCODE_API_KEY: 'chave-teste',
          OPENCODE_BASE_URL: 'https://provedor.exemplo/v1',
        },
        ctx: null,
        uid: 'uid-teste',
        tarefa: 'turno',
        estado,
      });

      expect(resultado.ok).toBe(true);
      expect(resultado.modelo).toBe(MODELOS_GRATUITOS[0]);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(
        resultado.estado.estatisticas[resultado.estado.ordem[0]].falhas,
      ).toBe(1);
    } finally {
      global.fetch = fetchOriginal;
    }
  });

  test('se o primeiro free falhar, tenta o segundo free antes do segundo pago', async () => {
    const fetchOriginal = global.fetch;
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ choices: [] }),
      });
    global.fetch = fetchMock;

    try {
      const estado = estadoPadraoModelos();
      const resultado = await executarModelos({
        mensagens: [{ role: 'user', content: 'teste' }],
        env: {
          OPENCODE_API_KEY: 'chave-teste',
          OPENCODE_BASE_URL: 'https://provedor.exemplo/v1',
        },
        ctx: null,
        uid: 'uid-teste',
        tarefa: 'turno',
        estado,
      });

      expect(resultado.ok).toBe(true);
      expect(resultado.modelo).toBe(MODELOS_GRATUITOS[1]);
      expect(fetchMock).toHaveBeenCalledTimes(3);
    } finally {
      global.fetch = fetchOriginal;
    }
  });

  test('sucesso de um free não o promove acima dos pagos', () => {
    let estado = estadoPadraoModelos();
    const free = MODELOS_GRATUITOS[0];

    estado = registrarLentidaoModelo(estado, free, AGORA);
    const indiceAntes = estado.ordem.indexOf(free);
    estado = registrarSucessoModelo(estado, free, AGORA + 1);

    expect(estado.ordem.indexOf(free)).toBe(indiceAntes);
    expect(estado.estatisticas[free].lentidoes).toBe(0);
  });

  test('handler POST valida o fluxo completo e expõe o modelo usado', async () => {
    const fetchOriginal = global.fetch;
    const fetchMock = jest.fn(async endereco => {
      const url = String(endereco);
      if (url.endsWith('/models')) {
        return {
          ok: true,
          json: async () => ({
            data: [
              {
                id: MODELOS_PAGOS[0],
                type: 'chat',
                cost: { text: { input: { price: 0.1 }, output: { price: 0.5 } } },
              },
              {
                id: MODELOS_GRATUITOS[0],
                type: 'chat',
                cost: { text: { input: { price: 0 }, output: { price: 0 } } },
              },
            ],
          }),
        };
      }
      if (url.includes('accounts:lookup')) {
        return {
          ok: true,
          json: async () => ({ users: [{ localId: 'uid-teste' }] }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          choices: [{ message: { content: '{"narrativa":"ok"}' } }],
        }),
      };
    });
    global.fetch = fetchMock;

    const env = {
      FIREBASE_API_KEY: 'firebase-teste',
      OPENCODE_API_KEY: 'opencode-teste',
      OPENCODE_BASE_URL: 'https://provedor.exemplo/v1',
    };
    const ctx = { waitUntil: promessa => promessa };

    try {
      const resposta = await worker.fetch(requisicaoPost(), env, ctx);
      expect(resposta.status).toBe(200);
      expect(resposta.headers.get('x-anime-ia-model')).toBe(
        MODELOS_PAGOS[0],
      );
      const corpo = await resposta.json();
      expect(corpo.choices).toBeTruthy();
    } finally {
      global.fetch = fetchOriginal;
    }
  });

  test('modelo rebaixado só é tentado depois dos modelos à frente', () => {
    let estado = estadoPadraoModelos();
    const modelo = MODELOS_PAGOS[0];

    estado = registrarFalhaModelo(estado, modelo, 'timeout', AGORA);
    estado = registrarFalhaModelo(estado, modelo, 'timeout', AGORA + 1);

    const ordem = ordemDisponivelModelos(estado);
    expect(ordem[ordem.length - 1]).toBe(modelo);
    expect(ordem.slice(0, -1)).not.toContain(modelo);
    expect(ordem).toHaveLength(
      MODELOS_PAGOS.length + MODELOS_GRATUITOS.length,
    );
  });

  test('extrai do catálogo do provedor só chats de texto e marca gratuitos por custo zero', () => {
    const modelos = extrairModelosCatalogo({
      data: [
        {
          id: 'modelo-pago',
          type: 'chat',
          modalities: { output: ['text'] },
          cost: { text: { input: { price: 0.1 }, output: { price: 0.5 } } },
        },
        {
          id: 'modelo-free',
          type: 'chat',
          cost: { text: { input: { price: 0 }, output: { price: 0 } } },
        },
        {
          id: 'modelo-decisao',
          type: 'decision',
          cost: { text: { input: { price: 0 }, output: { price: 0 } } },
        },
        { id: 'modelo-embedding', type: 'embedding', cost: null },
        {
          id: 'modelo-imagem',
          type: 'chat',
          modalities: { output: ['image'] },
        },
        {
          id: 'modelo-free',
          type: 'chat',
          cost: { text: { input: { price: 0 }, output: { price: 0 } } },
        },
      ],
    });

    expect(modelos).toEqual([
      {
        id: 'modelo-pago',
        gratuito: false,
        custo: { entrada: 0.1, saida: 0.5 },
      },
      {
        id: 'modelo-free',
        gratuito: true,
        custo: { entrada: 0, saida: 0 },
      },
    ]);
  });

  test('monta a fila com preferidos disponíveis, modelos novos por custo e gratuitos', () => {
    const catalogo = montarCatalogoDinamico([
      {
        id: MODELOS_PAGOS[1],
        gratuito: false,
        custo: { entrada: 0.1, saida: 0.5 },
      },
      { id: 'novo-caro', gratuito: false, custo: { entrada: 1, saida: 3 } },
      {
        id: 'novo-barato',
        gratuito: false,
        custo: { entrada: 0.05, saida: 0.2 },
      },
      { id: 'novo-free', gratuito: true, custo: { entrada: 0, saida: 0 } },
      {
        id: MODELOS_GRATUITOS[0],
        gratuito: true,
        custo: { entrada: 0, saida: 0 },
      },
    ]);

    expect(catalogo.pagos).toEqual([
      MODELOS_PAGOS[1],
      'novo-barato',
      'novo-caro',
    ]);
    expect(catalogo.gratuitos).toEqual([
      MODELOS_GRATUITOS[0],
      'novo-free',
    ]);
    expect(estadoPadraoModelos(catalogo).ordem).toEqual([
      ...catalogo.pagos,
      ...catalogo.gratuitos,
    ]);
  });

  test('se todos os modelos fixos sumirem, a fila usa os modelos descobertos', () => {
    const catalogo = montarCatalogoDinamico([
      { id: 'z-modelo', gratuito: false, custo: { entrada: 0.2, saida: 0.4 } },
      { id: 'a-modelo', gratuito: false, custo: { entrada: 0.1, saida: 0.1 } },
    ]);

    expect(catalogo.pagos).toEqual(['a-modelo', 'z-modelo']);
    expect(catalogo.gratuitos).toEqual([]);
    expect(estadoPadraoModelos(catalogo).ordem).toEqual([
      'a-modelo',
      'z-modelo',
    ]);
  });

  test('catálogo novo insere modelos na posição relativa e preserva rebaixados', () => {
    const catalogoBase = { pagos: ['a', 'b', 'c'], gratuitos: ['f'] };
    let estado = estadoPadraoModelos(catalogoBase);

    estado = registrarFalhaModelo(estado, 'a', 'timeout', AGORA, catalogoBase);
    estado = registrarFalhaModelo(
      estado,
      'a',
      'timeout',
      AGORA + 1,
      catalogoBase,
    );
    expect(estado.ordem).toEqual(['b', 'c', 'f', 'a']);

    const catalogoNovo = {
      pagos: ['a', 'novo', 'b', 'c'],
      gratuitos: ['f'],
    };
    const normalizado = normalizarEstadoModelos(estado, catalogoNovo);

    expect(normalizado.ordem).toEqual(['b', 'novo', 'c', 'f', 'a']);
    expect(normalizado.estatisticas.a.rebaixado).toBe(true);
    expect(normalizado.estatisticas.novo.falhas).toBe(0);

    const removido = normalizarEstadoModelos(estado, {
      pagos: ['b', 'c'],
      gratuitos: [],
    });
    expect(removido.ordem).toEqual(['b', 'c']);
    expect(removido.estatisticas.a).toBeUndefined();
  });

  test('descobrirCatalogoModelos busca /models, cacheia e cai para a lista fixa em falha', async () => {
    const fetchOriginal = global.fetch;
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          {
            id: 'modelo-descoberto',
            type: 'chat',
            cost: { text: { input: { price: 0.2 }, output: { price: 0.4 } } },
          },
        ],
      }),
    });
    global.fetch = fetchMock;
    const avisoOriginal = console.warn;
    console.warn = jest.fn();
    const env = {
      OPENCODE_API_KEY: 'chave-teste',
      OPENCODE_BASE_URL: 'https://catalogo.exemplo/v1',
    };

    try {
      const catalogo = await descobrirCatalogoModelos(env, { agora: 1000 });
      expect(catalogo.pagos).toEqual(['modelo-descoberto']);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0][0]).toBe(
        'https://catalogo.exemplo/v1/models',
      );

      const cacheado = await descobrirCatalogoModelos(env, { agora: 2000 });
      expect(cacheado).toEqual(catalogo);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      fetchMock.mockResolvedValueOnce({ ok: false, status: 503 });
      const manteveUltimo = await descobrirCatalogoModelos(env, {
        forcar: true,
        agora: 3000,
      });
      expect(manteveUltimo.pagos).toEqual(['modelo-descoberto']);

      fetchMock.mockResolvedValueOnce({ ok: false, status: 503 });
      const fallback = await descobrirCatalogoModelos(
        {
          ...env,
          OPENCODE_BASE_URL: 'https://outro-provedor.exemplo/v1',
        },
        { agora: 4000 },
      );
      expect(fallback.pagos).toEqual(MODELOS_PAGOS);
      expect(fallback.gratuitos).toEqual(MODELOS_GRATUITOS);
    } finally {
      global.fetch = fetchOriginal;
      console.warn = avisoOriginal;
    }
  });

  test('executarModelos usa o catálogo dinâmico quando os modelos fixos não existem mais', async () => {
    const fetchOriginal = global.fetch;
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [] }),
    });
    global.fetch = fetchMock;

    try {
      const resultado = await executarModelos({
        mensagens: [{ role: 'user', content: 'teste' }],
        env: {
          OPENCODE_API_KEY: 'chave-teste',
          OPENCODE_BASE_URL: 'https://provedor.exemplo/v1',
        },
        ctx: null,
        uid: 'uid-teste',
        tarefa: 'turno',
        estado: estadoPadraoModelos(),
        catalogo: { pagos: ['modelo-novo'], gratuitos: ['free-novo'] },
      });

      expect(resultado.ok).toBe(true);
      expect(resultado.modelo).toBe('modelo-novo');
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(JSON.parse(fetchMock.mock.calls[0][1].body).model).toBe(
        'modelo-novo',
      );
    } finally {
      global.fetch = fetchOriginal;
    }
  });

  test('handler usa automaticamente modelos novos quando os fixos somem do provedor', async () => {
    const fetchOriginal = global.fetch;
    const fetchMock = jest.fn(async endereco => {
      const url = String(endereco);
      if (url.endsWith('/models')) {
        return {
          ok: true,
          json: async () => ({
            data: [
              {
                id: 'novo-modelo-b',
                type: 'chat',
                cost: { text: { input: { price: 0.2 }, output: { price: 0.4 } } },
              },
              {
                id: 'novo-modelo-a',
                type: 'chat',
                cost: { text: { input: { price: 0.1 }, output: { price: 0.2 } } },
              },
            ],
          }),
        };
      }
      if (url.includes('accounts:lookup')) {
        return {
          ok: true,
          json: async () => ({ users: [{ localId: 'uid-novo' }] }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          choices: [{ message: { content: '{"narrativa":"ok"}' } }],
        }),
      };
    });
    global.fetch = fetchMock;
    const env = {
      FIREBASE_API_KEY: 'firebase-teste',
      OPENCODE_API_KEY: 'opencode-teste',
      OPENCODE_BASE_URL: 'https://novo-catalogo.exemplo/v1',
    };
    const ctx = { waitUntil: promessa => promessa };

    try {
      const resposta = await worker.fetch(requisicaoPost(), env, ctx);
      expect(resposta.status).toBe(200);
      expect(resposta.headers.get('x-anime-ia-model')).toBe(
        'novo-modelo-a',
      );

      const statusResposta = await worker.fetch(
        { method: 'GET' },
        env,
        ctx,
      );
      const status = await statusResposta.json();
      expect(status.principal).toBe('novo-modelo-a');
      expect(status.ordem).toEqual(['novo-modelo-a', 'novo-modelo-b']);
    } finally {
      global.fetch = fetchOriginal;
    }
  });
});
