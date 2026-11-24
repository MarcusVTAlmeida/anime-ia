import {
  ErroIA,
  configurarIA,
  gerarTurno,
  validarRespostaIA,
} from '../src/ai/aiClient';
import { criarMemoria, registrarTurno } from '../src/ai/memory';
import { montarPrompt } from '../src/ai/promptBuilder';
import { criarPersonagem } from '../src/engine/estado';
import { getUniverso } from '../src/universes';

const universo = getUniverso('onepiece');

function personagem() {
  return criarPersonagem(
    {
      nome: 'Rina Maré-Baixa',
      estiloLutaId: 'passo-da-nevoa',
      atributos: {
        forca: 4,
        agilidade: 6,
        resistencia: 4,
        percepcao: 6,
        carisma: 5,
      },
    },
    universo,
  );
}

describe('memória narrativa', () => {
  test('guarda os últimos turnos e resume a cada 10', () => {
    let memoria = criarMemoria();

    for (let turno = 1; turno <= 9; turno += 1) {
      memoria = registrarTurno(memoria, {
        acao: `ação ${turno}`,
        narrativa: `narrativa ${turno}`,
      });
    }

    expect(memoria.totalTurnos).toBe(9);
    expect(memoria.resumo).toBe('');

    memoria = registrarTurno(memoria, {
      acao: 'ação 10',
      narrativa: 'narrativa 10',
    });

    expect(memoria.totalTurnos).toBe(10);
    expect(memoria.resumo).toContain('Turnos 1-10');
    expect(memoria.turnos.length).toBeLessThanOrEqual(10);
  });
});

describe('prompt builder', () => {
  test('inclui universo, ficha, resumo e ação', () => {
    let memoria = criarMemoria();
    for (let turno = 1; turno <= 10; turno += 1) {
      memoria = registrarTurno(memoria, {
        acao: `ação ${turno}`,
        narrativa: `narrativa ${turno}`,
      });
    }

    const prompt = montarPrompt({
      universo,
      personagem: personagem(),
      memoria,
      acao: 'Examinar o sino do porto.',
      localAtual: 'porto-brisa-cadente',
      missoes: universo.config.missoesIniciais,
    });

    expect(prompt).toContain(universo.config.nome);
    expect(prompt).toContain('Rina Maré-Baixa');
    expect(prompt).toContain('Turnos 1-10');
    expect(prompt).toContain('Examinar o sino do porto.');
    expect(prompt).toContain('Formato exato');
    expect(prompt).toContain('Capitã Mara');
  });

  test('exige um universo configurado', () => {
    expect(() => montarPrompt({ personagem: personagem() })).toThrow();
  });
});

describe('validação e resposta simulada da IA', () => {
  test('limita valores absurdos e normaliza escolhas', () => {
    const resposta = validarRespostaIA(
      {
        narrativa: 'Uma cena curta.',
        escolhas: [],
        mudancas: {
          vida: 9999,
          itens: ['A', 'B', 'C', 'D'],
        },
      },
      { limiteVida: 20, limiteItens: 3 },
    );

    expect(resposta.mudancas.vida).toBe(20);
    expect(resposta.mudancas.itens).toHaveLength(3);
    expect(resposta.escolhas.length).toBeGreaterThan(0);
  });

  test('aceita JSON dentro de bloco markdown', () => {
    const resposta = validarRespostaIA(
      '```json\n{"narrativa":"Cais coberto de névoa.","escolhas":["Avançar"],"mudancas":{"vida":-2,"itens":[]}}\n```',
    );

    expect(resposta.narrativa).toBe('Cais coberto de névoa.');
    expect(resposta.mudancas.vida).toBe(-2);
  });

  test('rejeita resposta sem narrativa', () => {
    expect(() =>
      validarRespostaIA({ escolhas: ['seguir'], mudancas: {} }),
    ).toThrow(ErroIA);
  });

  test('limita as escolhas sugeridas pela IA a três', () => {
    const resposta = validarRespostaIA({
      narrativa: 'Uma cena qualquer.',
      escolhas: ['Primeira', 'Segunda', 'Terceira', 'Quarta'],
      mudancas: {},
    });

    expect(resposta.escolhas).toEqual(['Primeira', 'Segunda', 'Terceira']);
  });

  test('gera turno simulado completo pelo ponto único de IA', async () => {
    const p = personagem();
    const resposta = await gerarTurno({
      universoId: 'onepiece',
      prompt: 'prompt de teste',
      limites: universo.config.limites,
      contexto: {
        universo,
        personagem: p,
        memoria: criarMemoria(),
        acao: 'Conversar com o Velho Brás sobre o sabre.',
        localAtual: 'porto-brisa-cadente',
      },
    });

    expect(typeof resposta.narrativa).toBe('string');
    expect(resposta.narrativa.length).toBeGreaterThan(20);
    expect(Array.isArray(resposta.escolhas)).toBe(true);
    expect(resposta.escolhas.length).toBeGreaterThan(0);
    expect(resposta.mudancas.vida).toBeGreaterThanOrEqual(-20);
    expect(resposta.mudancas.vida).toBeLessThanOrEqual(20);
    expect(resposta.mudancas.itens.length).toBeLessThanOrEqual(3);
    expect(resposta.mundo).toBeTruthy();
    expect(typeof resposta.mundo).toBe('object');
  });
});

describe('modo remoto com fetch simulado', () => {
  const fetchOriginal = global.fetch;

  afterEach(() => {
    configurarIA({
      modo: 'mock',
      baseUrl: '',
      modelo: '',
      apiKey: '',
      timeoutMs: 30000,
    });
    if (fetchOriginal) {
      global.fetch = fetchOriginal;
    } else {
      delete global.fetch;
    }
    jest.restoreAllMocks();
  });

  test('extrai JSON com texto extra e tenta novamente após falha HTTP', async () => {
    const resposta = {
      narrativa: 'Uma cena vinda da IA remota.',
      escolhas: ['Continuar.'],
      mudancas: { vida: 0, itens: [] },
      mundo: {},
    };
    const conteudo = `Texto antes do JSON.\n\`\`\`json\n${JSON.stringify(
      resposta,
    )}\n\`\`\`\nTexto depois.`;

    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 429 })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: conteudo } }],
        }),
      });

    global.fetch = fetchMock;
    configurarIA({
      modo: 'remoto',
      baseUrl: 'https://api.exemplo/v1',
      modelo: 'modelo-teste',
      apiKey: 'chave-teste',
    });

    const resultado = await gerarTurno({
      prompt: 'prompt remoto',
      limites: universo.config.limites,
    });

    expect(resultado.narrativa).toBe(resposta.narrativa);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const [url, opcoes] = fetchMock.mock.calls[1];
    expect(url).toBe('https://api.exemplo/v1/chat/completions');
    expect(opcoes.headers.Authorization).toBe('Bearer chave-teste');
    expect(opcoes.headers['x-opencode-session']).toMatch(/^ses_/);

    const corpo = JSON.parse(opcoes.body);
    expect(corpo.model).toBe('modelo-teste');
    expect(corpo.temperature).toBe(0.7);
    expect(corpo.response_format).toEqual({ type: 'json_object' });
    expect(corpo.messages[0].content).toMatch(/somente.*JSON/i);
  });

  test('após duas falhas devolve erro remoto amigável', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
    });

    global.fetch = fetchMock;
    configurarIA({
      modo: 'remoto',
      baseUrl: 'https://api.exemplo/v1',
      modelo: 'modelo-teste',
      apiKey: 'chave-recusada',
    });

    let erro = null;
    try {
      await gerarTurno({ prompt: 'prompt remoto' });
    } catch (falha) {
      erro = falha;
    }

    expect(erro).toBeTruthy();
    expect(erro.remoto).toBe(true);
    expect(erro.status).toBe(401);
    expect(erro.message).toMatch(/chave do provedor.*recusada/i);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test('sem chave configurada cai no mock e não chama fetch', async () => {
    const fetchMock = jest.fn();
    const consoleWarn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    global.fetch = fetchMock;

    configurarIA({
      modo: 'remoto',
      baseUrl: 'https://api.exemplo/v1',
      modelo: 'modelo-teste',
      apiKey: '',
    });

    const resultado = await gerarTurno({
      universoId: 'onepiece',
      prompt: 'prompt remoto',
      limites: universo.config.limites,
      contexto: {
        universo,
        personagem: personagem(),
        memoria: criarMemoria(),
        acao: 'Observar o porto.',
        localAtual: 'porto-brisa-cadente',
      },
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(consoleWarn).toHaveBeenCalledWith(
      expect.stringMatching(/Chave de API ausente/),
    );
    expect(resultado.narrativa).toBeTruthy();
  });
});
