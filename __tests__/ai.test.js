import {
  ErroIA,
  configurarIA,
  gerarTurno,
  validarRespostaIA,
} from '../src/ai/aiClient';
import {
  TURNOS_POR_RESUMO_HISTORIA,
  atualizarResumoDaHistoria,
  criarMemoria,
  registrarTurno,
} from '../src/ai/memory';
import { montarPrompt } from '../src/ai/promptBuilder';
import { criarCampanha, criarPersonagem } from '../src/engine/estado';
import {
  configurarFirebase,
  redefinirFirebase,
} from '../src/services/firebase';
import { criarEstadoInicial } from '../src/universes/onepiece/knowledge';
import { getUniverso } from '../src/universes';

const universo = getUniverso('onepiece');

function configurarAuthFake(token = 'token-teste') {
  configurarFirebase({
    auth: () => ({
      currentUser: {
        getIdToken: jest.fn(async () => token),
      },
    }),
  });
}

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

  test('mantém um resumo curto atualizado a cada N turnos', () => {
    const diario = [
      {
        ordem: 1,
        tipo: 'viagem',
        resumo: 'O jogador partiu de Foosha.',
        local: 'foosha-village',
      },
    ];
    const acoes = ['Partir de Foosha.'];

    const inicial = atualizarResumoDaHistoria({
      resumoAtual: '',
      diario,
      historicoAcoes: acoes,
      totalTurnos: 1,
    });
    expect(inicial).toContain('Partir de Foosha');
    expect(inicial.length).toBeLessThanOrEqual(800);

    const semAtualizar = atualizarResumoDaHistoria({
      resumoAtual: inicial,
      diario,
      historicoAcoes: acoes,
      totalTurnos: 2,
    });
    expect(semAtualizar).toBe(inicial);

    const atualizado = atualizarResumoDaHistoria({
      resumoAtual: inicial,
      diario: [
        ...diario,
        {
          ordem: 2,
          tipo: 'encontro',
          resumo: 'O jogador encontrou Luffy no cais.',
          local: 'foosha-village',
        },
      ],
      historicoAcoes: [...acoes, 'Conversar com Luffy.'],
      totalTurnos: TURNOS_POR_RESUMO_HISTORIA,
    });
    expect(atualizado).toContain('encontrou Luffy');
    expect(atualizado.length).toBeLessThanOrEqual(800);
  });

  test('trunca resumo grande para o limite do prompt', () => {
    const resumo = atualizarResumoDaHistoria({
      resumoAtual: 'x'.repeat(900),
      diario: [],
      historicoAcoes: [],
      totalTurnos: 1,
    });

    expect(resumo.length).toBeLessThanOrEqual(800);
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

  test('inclui diário, resumo, objetivo, ações e essência dos NPCs', () => {
    const p = personagem();
    const campanha = criarCampanha({ universo, personagem: p });
    const mundo = criarEstadoInicial('romance-dawn', Date.now());
    mundo.jogador.localAtual = 'foosha-village';
    mundo.personagens['marinheiro-generico'] = {
      vivo: true,
      local: 'foosha-village',
      procedural: true,
      origem: 'procedural',
      nome: 'Marinheiro genérico',
      papel: 'marinheiro',
      essencia: 'Curioso e desconfiado; fala baixo e observa antes de agir.',
      hostil: false,
      hostilMotivo: null,
      aliado: false,
      memorias: [],
    };

    const prompt = montarPrompt({
      universo,
      personagem: p,
      memoria: campanha.memoria,
      acao: 'Conversar com Luffy.',
      localAtual: 'foosha-village',
      missoes: campanha.missoes,
      mundo,
      campanha: {
        ...campanha,
        diario: [
          {
            ordem: 1,
            tipo: 'viagem',
            resumo: 'O jogador chegou ao porto de Foosha.',
            local: 'foosha-village',
          },
        ],
        resumoDaHistoria: 'Resumo persistido da aventura.',
        objetivoAtual: 'Encontrar o tesouro do porto.',
        proximoPasso: 'Perguntar a Luffy sobre o mar.',
        pistas: ['Uma marca de sal no cais.'],
        historicoAcoes: ['Chegou ao porto.', 'Falou com um marinheiro.'],
      },
    });

    expect(prompt).toContain('Resumo persistido da aventura.');
    expect(prompt).toContain('O jogador chegou ao porto de Foosha.');
    expect(prompt).toContain('Encontrar o tesouro do porto.');
    expect(prompt).toContain('Perguntar a Luffy sobre o mar.');
    expect(prompt).toContain('Chegou ao porto.');
    expect(prompt).toContain('INÍCIO OBRIGATÓRIO DESTA CAMPANHA');
    expect(prompt).toContain(campanha.inicio.situacaoTitulo);
    expect(prompt).toContain(campanha.inicio.problemaInicial);
    expect(prompt).toContain(campanha.inicio.divergencias[0]);
    expect(prompt).toContain('PISTAS DESCOBERTAS');
    expect(prompt).toContain('Uma marca de sal no cais.');
    expect(prompt).toContain('SEGREDOS INTERNOS DA CAMPANHA');
    expect(prompt).toContain('OBJETIVO CENTRAL DA CAMPANHA');
    expect(prompt).toContain('NPCS DISPONÍVEIS NESTE LOCAL');
    expect(prompt).toContain('Marinheiro genérico');
    expect(prompt).toContain('PROCEDURAL DA CAMPANHA');
    expect(prompt).toContain('Essência: Alegre, ingênuo e leal');
    expect(prompt).toContain('Relações: Aliados:');
    expect(prompt).toContain('Habilidades:');
    expect(prompt).toContain('Confiabilidade: verificado');
    expect(prompt).toContain('História canônica');
    expect(prompt).toContain('não registrados na base');
    expect(prompt).toContain('não detalhadas na base');
    expect(prompt).toContain(
      'Nunca repita cenas, locais ou eventos já ocorridos no diário',
    );
    expect(prompt).toContain('A divergência procedural muda os EVENTOS');
  });

  test('marca dados incertos sem apresentá-los como fato confirmado', () => {
    const p = personagem();
    const campanha = criarCampanha({ universo, personagem: p });
    const mundo = criarEstadoInicial('romance-dawn', Date.now());
    mundo.jogador.localAtual = 'foosha-village';
    mundo.personagens['portgas-d-ace'].local = 'foosha-village';

    const prompt = montarPrompt({
      universo,
      personagem: p,
      memoria: campanha.memoria,
      acao: 'Conversar com Ace.',
      localAtual: 'foosha-village',
      missoes: campanha.missoes,
      mundo,
      campanha,
    });

    expect(prompt).toContain('Portgas D. Ace');
    expect(prompt).toContain('INCERTO — não trate como fato confirmado');
    expect(prompt).toContain('verificar');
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

  test('normaliza pistas e segredo revelado propostos pela IA', () => {
    const resposta = validarRespostaIA({
      narrativa: 'Uma pista aparece no cais.',
      escolhas: ['Examinar.'],
      mudancas: { vida: 0, itens: [] },
      mundo: {
        pistas: ['Uma marca de sal.', 'Uma marca de sal.', 'Um fio vermelho.'],
        segredoRevelado: 'one-piece-campanha',
        npcs: [
          {
            id: 'marinheiro-generico',
            nome: 'Marinheiro genérico',
            procedural: true,
            papel: 'marinheiro',
            essencia: 'Curioso e desconfiado.',
          },
        ],
      },
    });

    expect(resposta.mundo.pistas).toEqual([
      'Uma marca de sal.',
      'Um fio vermelho.',
    ]);
    expect(resposta.mundo.segredoRevelado).toBe('one-piece-campanha');
    expect(resposta.mundo.npcs[0]).toMatchObject({
      id: 'marinheiro-generico',
      nome: 'Marinheiro genérico',
      procedural: true,
      origem: 'procedural',
      papel: 'marinheiro',
      essencia: 'Curioso e desconfiado.',
    });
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
      proxyUrl: '',
      timeoutMs: 30000,
    });
    redefinirFirebase();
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
    configurarAuthFake('token-teste');
    configurarIA({
      modo: 'remoto',
      proxyUrl: 'https://proxy.exemplo/v1',
      timeoutMs: 30000,
    });

    const resultado = await gerarTurno({
      prompt: 'prompt remoto',
      limites: universo.config.limites,
    });

    expect(resultado.narrativa).toBe(resposta.narrativa);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const [url, opcoes] = fetchMock.mock.calls[1];
    expect(url).toBe('https://proxy.exemplo/v1');
    expect(opcoes.headers.Authorization).toBe('Bearer token-teste');

    const corpo = JSON.parse(opcoes.body);
    expect(corpo.messages[0].content).toMatch(/somente.*JSON/i);
    expect(corpo.messages[1].content).toBe('prompt remoto');
  });

  test('após duas falhas cai no mock com aviso amigável', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: false,
      status: 503,
    });

    global.fetch = fetchMock;
    configurarAuthFake('token-expirado');
    configurarIA({
      modo: 'remoto',
      proxyUrl: 'https://proxy.exemplo/v1',
      timeoutMs: 30000,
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

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(resultado.aviso).toMatch(/IA real indisponível/i);
    expect(resultado.narrativa).toBeTruthy();
    expect(resultado.mudancas).toEqual({ vida: 0, itens: [] });
    expect(resultado.mundo).toEqual({});
  });

  test('sem proxy configurado cai no mock e não chama fetch', async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock;

    configurarIA({
      modo: 'remoto',
      proxyUrl: '',
      timeoutMs: 30000,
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
    expect(resultado.aviso).toMatch(/IA real ainda não configurada/i);
    expect(resultado.narrativa).toBeTruthy();
  });
});
