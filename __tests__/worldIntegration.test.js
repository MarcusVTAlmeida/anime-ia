import { gerarTurno } from '../src/ai/aiClient';
import { montarPrompt } from '../src/ai/promptBuilder';
import {
  criarCampanha,
  criarPersonagem,
} from '../src/engine/estado';
import { validarMundo } from '../src/engine/worldRules';
import {
  criarEstadoInicial,
  normalizarMundo,
} from '../src/universes/onepiece/knowledge';
import { getUniverso } from '../src/universes';

const universo = getUniverso('onepiece');

function inicioFixo(localId, localNome) {
  return {
    seed: `seed-teste-${localId}`,
    geradoEm: '2026-11-26T12:00:00.000Z',
    situacao: 'ilha',
    situacaoTitulo: 'Numa ilha',
    contexto: 'Romance Dawn — início fixo de teste.',
    pontoDaTimeline: 'romance-dawn',
    localId,
    localNome,
    localOriginal: localId === 'porto-brisa-cadente',
    vinculo: 'viajante',
    vinculoTitulo: 'Viajante independente',
    motivoVinculo: '',
    tripulacao: null,
    tripulacaoCanonica: false,
    npcs: [],
    relacoes: [],
    problemaInicial: 'Um problema de teste.',
    objetivoImediato: 'Seguir em frente.',
    primeiroPasso: '',
    divergencias: ['Início fixo de teste.'],
    abertura: 'Abertura de teste.',
    escolhas: ['Observar.'],
  };
}

function sessao() {
  const personagem = criarPersonagem(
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
  const campanha = criarCampanha({
    universo,
    personagem,
    inicio: inicioFixo('porto-brisa-cadente', 'Porto de Brisa Cadente'),
  });
  const mundo = normalizarMundo(
    criarEstadoInicial(undefined, Date.now()),
  );
  mundo.jogador.localAtual = campanha.localAtual;

  return { personagem, campanha, mundo };
}

describe('integração do mundo com prompt e IA simulada', () => {
  test('campanha nova começa na ilha canônica da timeline', () => {
    const personagem = criarPersonagem(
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
    const campanha = criarCampanha({
      universo,
      personagem,
      inicio: inicioFixo('foosha-village', 'Foosha Village'),
    });
    const mundo = normalizarMundo(
      criarEstadoInicial('romance-dawn', Date.now()),
    );

    const prompt = montarPrompt({
      universo,
      personagem,
      memoria: campanha.memoria,
      acao: 'Observar o porto.',
      localAtual: campanha.localAtual,
      missoes: campanha.missoes,
      mundo,
    });

    expect(mundo.jogador.localAtual).toBe('foosha-village');
    expect(mundo.procedural.seed).toBeTruthy();
    expect(prompt).toContain('Semente persistente');
    expect(prompt).toContain('Nível de divergência');
    expect(prompt).toContain('EVENTOS RECENTES E CAUSAS');
    expect(prompt).toContain('Foosha Village');
    expect(prompt).toContain('Monkey D. Luffy');

    const blocoLocal =
      prompt
        .split('NPCS DISPONÍVEIS NESTE LOCAL')[1]
        ?.split('NPCS CONHECIDOS')[0] || '';
    expect(blocoLocal).not.toContain('Capitã Mara');
  });

  test('o prompt inclui estado canônico e os NPCs originais do local', () => {
    const { personagem, campanha, mundo } = sessao();

    const prompt = montarPrompt({
      universo,
      personagem,
      memoria: campanha.memoria,
      acao: 'Conversar com a Capitã Mara.',
      localAtual: campanha.localAtual,
      missoes: campanha.missoes,
      mundo,
    });

    expect(prompt).toContain('ESTADO DO MUNDO');
    expect(prompt).toContain('Capitã Mara');
    expect(prompt).toContain('Mera Mera no Mi');
    expect(prompt).toContain('Porto de Brisa Cadente');
    expect(prompt).toContain('"mundo"');
  });

  test('a resposta simulada traz mundo e passa pela validação', async () => {
    const { personagem, campanha, mundo } = sessao();
    const acao = 'Conversar com a Capitã Mara sobre o sino.';

    const prompt = montarPrompt({
      universo,
      personagem,
      memoria: campanha.memoria,
      acao,
      localAtual: campanha.localAtual,
      missoes: campanha.missoes,
      mundo,
    });

    const resposta = await gerarTurno({
      prompt,
      universoId: 'onepiece',
      limites: universo.config.limites,
      contexto: {
        universo,
        personagem,
        memoria: campanha.memoria,
        acao,
        localAtual: campanha.localAtual,
        mundo,
      },
    });

    expect(resposta.mundo).toBeTruthy();

    const resultado = validarMundo(mundo, resposta.mundo, {
      acao,
      locais: universo.locais,
      locaisValidos: universo.locais.map(local => local.id),
      npcs: universo.npcs,
    });

    expect(resultado.grave).not.toBe(true);
    expect(
      Array.isArray(resultado.violacoesGraves)
        ? resultado.violacoesGraves
        : [],
    ).toHaveLength(0);
    expect(resultado.mundo.jogador.localAtual).toBe(campanha.localAtual);
  });

  test('sugestão procedural entra no prompt e vira evento com causa', async () => {
    const personagem = criarPersonagem(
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
    const campanha = criarCampanha({ universo, personagem });
    const mundo = normalizarMundo(
      criarEstadoInicial('romance-dawn', Date.now(), {
        seed: 'seed-integracao',
      }),
    );
    const sugestaoProcedural = {
      id: 'proc-1-integracao',
      tipo: 'encontro',
      resumo: 'Luffy cruza seu caminho em Foosha.',
      personagens: ['monkey-d-luffy'],
      local: 'foosha-village',
      origem: 'procedural',
    };
    const acao = 'Observar o porto com calma.';

    const prompt = montarPrompt({
      universo,
      personagem,
      memoria: campanha.memoria,
      acao,
      localAtual: campanha.localAtual,
      missoes: campanha.missoes,
      mundo,
      sugestaoProcedural,
    });

    expect(prompt).toContain(sugestaoProcedural.id);
    expect(prompt).toContain('SUGESTÃO PROCEDURAL');

    const resposta = await gerarTurno({
      prompt,
      universoId: 'onepiece',
      limites: universo.config.limites,
      contexto: {
        universo,
        personagem,
        memoria: campanha.memoria,
        acao,
        localAtual: campanha.localAtual,
        mundo,
        sugestaoProcedural,
      },
    });

    const resultado = validarMundo(mundo, resposta.mundo, {
      acao,
      agora: new Date(Date.UTC(2026, 10, 24, 12, 0, 0)),
      locais: universo.locais,
      locaisValidos: universo.locais.map(local => local.id),
      npcs: universo.npcs,
      sugestaoProcedural,
    });

    const evento = resultado.mundo.eventos[resultado.mundo.eventos.length - 1];
    expect(evento.causaId).toBe(sugestaoProcedural.id);
    expect(evento.origem).toBe('procedural');
    expect(evento.tipo).toBe('encontro');
    expect(resultado.mundo.procedural.contadorEventos).toBe(evento.ordem);
  });
});
