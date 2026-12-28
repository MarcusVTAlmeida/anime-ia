import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getUniverso,
  listarUniversos,
} from '../src/universes';
import {
  criarCampanha,
  criarMemoria,
  criarPersonagem,
} from '../src/engine/estado';
import { validarMundo } from '../src/engine/worldRules';
import { concluirMissoes } from '../src/engine/missoes';
import { montarPrompt } from '../src/ai/promptBuilder';
import {
  configurarIA,
  gerarTurno,
} from '../src/ai/aiClient';
import {
  exportarBackupLocal,
  importarBackupLocal,
} from '../src/services/backupLocal';
import { criarAventuraSimples } from '../src/services/modoJogo';
import {
  carregarCampanha,
  carregarPersonagem,
  salvarCampanha,
  salvarPersonagem,
} from '../src/services/gameStorage';
import { carregarMundo, salvarMundo } from '../src/services/worldStorage';
import { GameProvider, useGame } from '../src/navigation/GameContext';
import {
  configurarFirebase,
  redefinirFirebase,
} from '../src/services/firebase';

const onepiece = getUniverso('onepiece');
const ATRIBUTOS = {
  forca: 5,
  agilidade: 5,
  resistencia: 5,
  percepcao: 5,
  carisma: 5,
};

/**
 * Universo fictício mínimo para testar o contrato multi-universo sem depender
 * de nenhum anime específico. O próximo universo real (ex.: Jujutsu Kaisen)
 * deve seguir exatamente este contrato em src/universes/<id>/.
 */
function criarUniversoDeTeste() {
  const personagens = [
    {
      id: 'npc-teste',
      nome: 'Npc Teste',
      papel: 'Guia local',
      essencia: 'Ajuda quem chega.',
      local: 'ilha-teste',
      status: 'vivo',
      verificar: false,
    },
  ];
  const ilhas = [
    {
      id: 'ilha-teste',
      nome: 'Ilha Teste',
      mar: 'Mar Teste',
      tipo: 'Ilha',
      descricao: 'Uma ilha de teste.',
      perigo: 'Baixo',
      verificar: false,
    },
    {
      id: 'porto-teste',
      nome: 'Porto Teste',
      mar: 'Mar Teste',
      tipo: 'Porto',
      descricao: 'Um porto de teste.',
      perigo: 'Médio',
      verificar: false,
    },
  ];
  const frutas = [
    {
      id: 'poder-teste',
      nome: 'Poder Teste',
      tipo: 'Classe Teste',
      poder: 'Um poder de teste.',
      usuarioAtualId: null,
      verificar: false,
    },
  ];
  const pontos = [
    {
      id: 'inicio-teste',
      nome: 'Início Teste',
      ordem: 1,
      contexto: 'Começo da história de teste.',
      localInicial: 'ilha-teste',
      personagens: { 'npc-teste': { vivo: true, local: 'ilha-teste' } },
      frutas: { 'poder-teste': null },
    },
  ];
  const agoraISO = agora => new Date(agora).toISOString();
  const clonarMundo = mundo =>
    mundo ? JSON.parse(JSON.stringify(mundo)) : null;
  const criarEstadoInicial = (pontoId, agora = Date.now(), opcoes = {}) => ({
    versaoBase: '1.0.0',
    pontoDaTimeline: pontoId || 'inicio-teste',
    criadoEm: agoraISO(agora),
    atualizadoEm: agoraISO(agora),
    procedural: { seed: opcoes.seed || 'seed-teste', contadorEventos: 0 },
    frutas: {
      'poder-teste': {
        disponivel: !opcoes?.poderesIniciais?.fruta,
        dono: opcoes?.poderesIniciais?.fruta ? 'jogador' : null,
      },
    },
    personagens: {
      'npc-teste': {
        vivo: true,
        local: 'ilha-teste',
        hostil: false,
        hostilMotivo: null,
        aliado: false,
        memorias: [],
      },
    },
    jogador: {
      fruta: opcoes?.poderesIniciais?.fruta || null,
      haki: { observacao: 0, armamento: 0, rei: 0 },
      recompensa: 0,
      tripulacao: [],
      aliados: [],
      inimigos: [],
      localAtual: 'ilha-teste',
    },
    eventos: [],
  });
  const knowledge = {
    versaoBase: '1.0.0',
    personagens,
    ilhas,
    frutas,
    pontosDaTimeline: pontos,
    tiposDeHaki: [],
    niveisDeHaki: [],
    getNPC: id => personagens.find(item => item.id === id) || null,
    getIsland: id => ilhas.find(item => item.id === id) || null,
    getFruta: id => frutas.find(item => item.id === id) || null,
    getPontoDaTimeline: id => pontos.find(item => item.id === id) || null,
    getPersonagens: () => personagens,
    getIlhas: () => ilhas,
    getFrutas: () => frutas,
    getTimeline: () => pontos,
    getNPCsNoLocal: (localId, mundo) =>
      personagens
        .filter(
          item =>
            (mundo?.personagens?.[item.id]?.local || item.local) === localId,
        )
        .map(item => ({
          ...item,
          estado: mundo?.personagens?.[item.id] || null,
        })),
    clonarMundo,
    normalizarMundo: mundo => clonarMundo(mundo),
    criarEstadoInicial,
    criarSegredosIniciais: () => [],
    criarInicioCampanha: ({ personagem, agora = Date.now(), seed } = {}) => ({
      seed: seed || 'seed-teste',
      geradoEm: agoraISO(agora),
      situacao: 'chegada',
      situacaoTitulo: 'Chegada à ilha',
      contexto: 'Começo da história de teste.',
      pontoDaTimeline: 'inicio-teste',
      localId: 'ilha-teste',
      localNome: 'Ilha Teste',
      localOriginal: true,
      vinculo: 'viajante',
      vinculoTitulo: 'Viajante',
      motivoVinculo: 'Sem vínculo fixo.',
      tripulacao: null,
      tripulacaoCanonica: false,
      npcs: [],
      relacoes: [],
      problemaInicial: 'Um problema de teste apareceu.',
      objetivoImediato: 'Resolver o problema de teste.',
      primeiroPasso: 'Observar a ilha.',
      poderesIniciais: { fruta: null, haki: {}, arma: null },
      divergencias: [],
      abertura: 'Você chega à Ilha Teste e percebe que algo não está certo. O que você faz?',
      escolhas: ['Observar a ilha.', 'Falar com Npc Teste.', 'Seguir em frente.'],
      personagemId: personagem?.id || null,
    }),
  };
  return {
    config: {
      ...onepiece.config,
      id: 'teste-anime',
      nome: 'Teste Anime',
      subtitulo: 'Universo de teste',
      descricao: 'Universo fictício para validar o contrato multi-universo.',
      objetivoCentral: 'Resolver o mistério da Ilha Teste.',
      objetivoEtapas: [
        {
          id: 'pista-teste',
          titulo: 'Encontrar a primeira pista',
          descricao:
            'Descobrir uma pista concreta sobre o mistério da Ilha Teste.',
        },
        {
          id: 'revelacao-teste',
          titulo: 'Resolver o mistério',
          descricao: 'Reunir as pistas e resolver o mistério da Ilha Teste.',
        },
      ],
      emoji: '🧪',
      rotulos: {
        fruta: 'Poder',
        frutaLongo: 'Poder',
        haki: 'Habilidade',
        hakiTipos: {
          observacao: 'Percepção',
          armamento: 'Ofensiva',
          rei: 'Suprema',
        },
        arma: 'Arma',
        moeda: 'Fichas',
        unidadeRecompensa: 'fichas',
        grupo: 'grupo',
        inimigoPadrao: 'Inimigo de teste',
        navegante: 'Viajante',
      },
      estilosDeLuta: [
        {
          id: 'estilo-teste',
          nome: 'Estilo Teste',
          descricao: 'Um estilo de luta de teste.',
          atributoPrincipal: 'forca',
          armaInicial: 'Arma de teste',
        },
      ],
      criacao: {
        ...onepiece.config.criacao,
        inventarioInicial: [],
        inventarioPorEstilo: { 'estilo-teste': ['Cantil de teste'] },
        moedaInicial: 50,
        nomeMoeda: 'Fichas',
      },
      missoesIniciais: [],
      compartilhamento: { downloadUrl: '', textoConvite: 'Teste.' },
      textos: {
        boasVindas: 'Bem-vindo ao universo de teste.',
        escolhasTitulo: 'O que você faz?',
      },
      cenaInicial: {
        localId: 'ilha-teste',
        narrativa: 'Você chega à Ilha Teste.',
        escolhas: ['Observar a ilha.'],
      },
    },
    npcs: [
      {
        id: 'npc-original-teste',
        nome: 'Npc Original Teste',
        papel: 'Morador',
        localId: 'porto-teste',
        essencia: 'Um morador original do universo de teste.',
      },
    ],
    locais: [
      {
        id: 'ilha-teste',
        nome: 'Ilha Teste',
        tipo: 'Ilha',
        descricao: 'Uma ilha de teste.',
      },
      {
        id: 'porto-teste',
        nome: 'Porto Teste',
        tipo: 'Porto',
        descricao: 'Um porto de teste.',
      },
    ],
    knowledge,
    capas: {
      capaDoDesafio: () => null,
      capaDaAventura: () => null,
      capaDoPersonagem: () => null,
    },
    prompt: {
      sistema: 'Você é o narrador de Teste Anime.',
      tom: 'Aventura de teste, direta e clara.',
      regrasNarrativas: ['Narre em segunda pessoa, no presente.'],
      regrasCanon: ['Use apenas a base local.'],
      regrasProcedurais: [],
      vocabulario: ['teste'],
      exemplosEscolhas: ['Observar.'],
    },
  };
}

const universoTeste = criarUniversoDeTeste();
const fetchOriginal = global.fetch;

let ultimoContexto = null;

function Sonda() {
  ultimoContexto = useGame();
  return null;
}

beforeEach(async () => {
  ultimoContexto = null;
  await AsyncStorage.clear();
  configurarIA({ modo: 'mock', proxyUrl: '', timeoutMs: 30000 });
});

afterEach(() => {
  configurarIA({ modo: 'mock', proxyUrl: '', timeoutMs: 30000 });
  redefinirFirebase();
  if (fetchOriginal) {
    global.fetch = fetchOriginal;
  } else {
    delete global.fetch;
  }
  jest.restoreAllMocks();
});

describe('contrato multi-universo (base para o próximo anime)', () => {
  test('registro central mantém os universos oficiais e o fixture segue o contrato', () => {
    expect(listarUniversos().map(item => item.id)).toEqual([
      'onepiece',
      'jujutsu',
      'naruto',
      'dragonball',
      'hunterxhunter',
    ]);
    expect(getUniverso('universo-que-nao-existe')).toBeNull();
    const jujutsu = getUniverso('jujutsu');
    expect(jujutsu.config.nome).toBe('Jujutsu Kaisen');
    expect(jujutsu.knowledge.getPersonagens().length).toBeGreaterThan(200);
    expect(jujutsu.knowledge.getFrutas().length).toBeGreaterThan(150);
    expect(universoTeste.knowledge.getPersonagens().length).toBeGreaterThan(0);
    expect(universoTeste.knowledge.getIlhas().length).toBeGreaterThan(0);
    expect(universoTeste.knowledge.getFrutas().length).toBeGreaterThan(0);
  });

  test('cria personagem, campanha e mundo jogável do zero em outro universo', () => {
    const personagem = criarPersonagem(
      {
        nome: 'Kaito Teste',
        estiloLutaId: 'estilo-teste',
        atributos: ATRIBUTOS,
      },
      universoTeste,
    );
    expect(personagem.universoId).toBe('teste-anime');
    expect(personagem.inventario).toContain('Arma de teste');
    expect(personagem.inventario).toContain('Cantil de teste');

    const campanha = criarCampanha({
      universo: universoTeste,
      personagem,
      agora: new Date('2026-12-19T12:00:00Z').getTime(),
    });
    expect(campanha.universoId).toBe('teste-anime');
    expect(campanha.narrativaAtual.length).toBeGreaterThan(20);

    const mundo = universoTeste.knowledge.criarEstadoInicial(
      'inicio-teste',
      Date.now(),
      { seed: campanha.seed, poderesIniciais: campanha.inicio.poderesIniciais },
    );
    expect(mundo.personagens['npc-teste']).toBeTruthy();
    expect(Object.keys(mundo.frutas).length).toBeGreaterThan(0);
    expect(
      universoTeste.knowledge.getNPCsNoLocal(mundo.jogador.localAtual, mundo)
        .length,
    ).toBeGreaterThan(0);
    expect(
      universoTeste.knowledge.criarSegredosIniciais({ seed: 'x' }),
    ).toEqual([]);
  });

  test('validador de mundo aceita locais e NPCs do universo certo', () => {
    const personagem = criarPersonagem(
      {
        nome: 'Kaito Teste',
        estiloLutaId: 'estilo-teste',
        atributos: ATRIBUTOS,
      },
      universoTeste,
    );
    const mundo = universoTeste.knowledge.criarEstadoInicial(
      'inicio-teste',
      Date.now(),
      { seed: 'teste-fixture' },
    );
    const opcoes = {
      universo: universoTeste,
      acao: 'Ir ao Porto Teste e enfrentar Npc Original Teste.',
      personagem,
      locaisValidos: universoTeste.locais.map(local => local.id),
      locais: universoTeste.locais,
      npcs: universoTeste.npcs,
    };

    const resultado = validarMundo(
      mundo,
      {
        localAtual: 'porto-teste',
        npcs: [
          {
            id: 'npc-original-teste',
            hostil: true,
            hostilMotivo: 'Cobrança de dívida.',
          },
        ],
        evento:
          'O jogador foi ao Porto Teste e encarou Npc Original Teste.',
        eventoTipo: 'social',
        eventoPersonagens: ['npc-original-teste'],
      },
      opcoes,
    );

    expect(resultado.violacoesGraves).toEqual([]);
    expect(resultado.valido).toBe(true);
    expect(resultado.mundo.jogador.localAtual).toBe('porto-teste');
    expect(resultado.mundo.personagens['npc-original-teste'].hostil).toBe(
      true,
    );

    const conhecido = validarMundo(
      mundo,
      {
        npcs: [
          {
            id: 'npc-teste',
            memoria: 'Conversou com o jogador.',
          },
        ],
      },
      opcoes,
    );
    expect(conhecido.valido).toBe(true);
    expect(conhecido.mundo.personagens['npc-teste'].memorias).toContain(
      'Conversou com o jogador.',
    );

    const isolado = validarMundo(
      mundo,
      {
        npcs: [{ id: 'monkey-d-luffy', hostil: true }],
      },
      opcoes,
    );
    expect(isolado.valido).toBe(false);
    expect(isolado.violacoesGraves.length).toBeGreaterThan(0);
  });

  test('prompt de turno usa a base do universo sem vazar termos de One Piece', () => {
    const personagem = criarPersonagem(
      {
        nome: 'Kaito Teste',
        estiloLutaId: 'estilo-teste',
        atributos: ATRIBUTOS,
      },
      universoTeste,
    );
    const campanha = criarCampanha({ universo: universoTeste, personagem });
    const mundo = universoTeste.knowledge.criarEstadoInicial(
      'inicio-teste',
      Date.now(),
      { seed: campanha.seed },
    );
    const prompt = montarPrompt({
      universo: universoTeste,
      personagem,
      memoria: criarMemoria(),
      acao: 'Explorar a Ilha Teste com cuidado.',
      localAtual: mundo.jogador.localAtual,
      missoes: campanha.missoes,
      mundo,
      campanha,
    });
    expect(prompt).toContain('Teste Anime');
    expect(prompt).toContain('Ilha Teste');
    expect(prompt).not.toMatch(/One Piece|Akuma no Mi|Laugh Tale|Belly/i);
  });
});

describe('modo Simples sem nomes repetidos', () => {
  test('numera protagonistas quando já existe um com o mesmo nome', async () => {
    const primeiro = await criarAventuraSimples({
      universo: onepiece,
      universoId: 'onepiece',
    });
    const segundo = await criarAventuraSimples({
      universo: onepiece,
      universoId: 'onepiece',
    });
    const terceiro = await criarAventuraSimples({
      universo: universoTeste,
      universoId: 'teste-anime',
    });

    expect(primeiro.personagem.nome).toBe('Protagonista');
    expect(segundo.personagem.nome).toBe('Protagonista 2');
    expect(segundo.personagem.id).not.toBe(primeiro.personagem.id);
    expect(terceiro.personagem.nome).toBe('Protagonista');
    expect(terceiro.personagem.universoId).toBe('teste-anime');
  });
});

describe('missões concluídas automaticamente', () => {
  test('marca missões pendentes, paga XP e moeda uma única vez', () => {
    const personagem = criarPersonagem(
      { nome: 'Rina', estiloLutaId: 'lamina-de-mare', atributos: ATRIBUTOS },
      onepiece,
    );
    const base = criarCampanha({ universo: onepiece, personagem });
    const campanha = {
      ...base,
      missoes: [
        {
          id: 'missao-teste',
          titulo: 'Missão teste',
          descricao: 'Uma missão qualquer.',
          recompensa: '120 Belly',
          status: 'pendente',
        },
      ],
    };

    const resultado = concluirMissoes({
      campanha,
      personagem,
      ids: ['missao-teste', 'nao-existe'],
      universo: onepiece,
    });

    expect(resultado.alterado).toBe(true);
    expect(resultado.campanha.missoes[0].status).toBe('concluida');
    expect(resultado.concluidas).toHaveLength(1);
    expect(resultado.concluidas[0].titulo).toBe('Missão teste');
    expect(resultado.personagem.xp).toBe(25);
    expect(resultado.personagem.moeda).toBe(personagem.moeda + 120);
    expect(resultado.recompensa).toEqual({ xp: 25, moeda: 120 });

    const repetida = concluirMissoes({
      campanha: resultado.campanha,
      personagem: resultado.personagem,
      ids: ['missao-teste'],
      universo: onepiece,
    });
    expect(repetida.alterado).toBe(false);
    expect(repetida.personagem.xp).toBe(25);
  });
});

describe('backup local', () => {
  test('exporta apenas chaves do AnimeIA e importa de volta', async () => {
    await AsyncStorage.setItem('@anime-ia/personagens/onepiece', '[]');
    await AsyncStorage.setItem('@outro-app/segredo', 'nao exportar');

    const texto = await exportarBackupLocal();
    const pacote = JSON.parse(texto);
    expect(pacote.dados['@anime-ia/personagens/onepiece']).toBe('[]');
    expect(pacote.dados['@outro-app/segredo']).toBeUndefined();

    await AsyncStorage.clear();
    await AsyncStorage.setItem('@outro-app/segredo', 'continua');
    const total = await importarBackupLocal(texto);
    expect(total).toBe(1);
    expect(await AsyncStorage.getItem('@anime-ia/personagens/onepiece')).toBe(
      '[]',
    );
    expect(await AsyncStorage.getItem('@outro-app/segredo')).toBe('continua');

    await expect(importarBackupLocal('{quebrado')).rejects.toThrow(
      /inválido/i,
    );
    await expect(
      importarBackupLocal(JSON.stringify({ dados: { '@outro/x': '1' } })),
    ).rejects.toThrow(/vazio|sem dados/i);
  });
});

describe('modo offline com narrador local de emergência', () => {
  test('falha de rede cai no narrador local em vez de deixar a história travada', async () => {
    const fetchMock = jest
      .fn()
      .mockRejectedValue(new Error('Network request failed'));
    global.fetch = fetchMock;
    configurarFirebase({
      auth: () => ({
        currentUser: {
          getIdToken: jest.fn(async () => 'token-teste'),
        },
      }),
    });
    configurarIA({
      modo: 'remoto',
      proxyUrl: 'https://proxy.exemplo/v1',
      timeoutMs: 30000,
    });

    const personagem = criarPersonagem(
      { nome: 'Rina', estiloLutaId: 'lamina-de-mare', atributos: ATRIBUTOS },
      onepiece,
    );
    const resposta = await gerarTurno({
      universoId: 'onepiece',
      prompt: 'prompt remoto',
      limites: onepiece.config.limites,
      contexto: {
        universo: onepiece,
        personagem,
        memoria: criarMemoria(),
        acao: 'Observar o porto com atenção.',
        localAtual: 'porto-brisa-cadente',
      },
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(resposta.fallbackOffline).toBe(true);
    expect(resposta.aviso).toBe('offline');
    expect(resposta.narrativa.length).toBeGreaterThan(20);
    expect(Array.isArray(resposta.escolhas)).toBe(true);
  });

  test('convidado sem conta joga com o narrador local em vez de travar o turno', async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock;
    configurarFirebase({ auth: () => ({ currentUser: null }) });
    configurarIA({
      modo: 'remoto',
      proxyUrl: 'https://proxy.exemplo/v1',
      timeoutMs: 30000,
    });

    const personagem = criarPersonagem(
      { nome: 'Rina', estiloLutaId: 'lamina-de-mare', atributos: ATRIBUTOS },
      onepiece,
    );
    const resposta = await gerarTurno({
      universoId: 'onepiece',
      prompt: 'prompt remoto',
      limites: onepiece.config.limites,
      contexto: {
        universo: onepiece,
        personagem,
        memoria: criarMemoria(),
        acao: 'Observar o porto com atenção.',
        localAtual: 'porto-brisa-cadente',
      },
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(resposta.fallbackSemConta).toBe(true);
    expect(resposta.fallbackOffline).toBe(false);
    expect(resposta.aviso).toBe('conta');
    expect(resposta.narrativa.length).toBeGreaterThan(20);
  });
});

describe('GameContext: editar personagem e relações', () => {
  test('salva edição de nome/atributos e recruta aliado no mundo', async () => {
    const personagem = criarPersonagem(
      { nome: 'Rina', estiloLutaId: 'lamina-de-mare', atributos: ATRIBUTOS },
      onepiece,
    );
    const campanha = criarCampanha({ universo: onepiece, personagem });
    const mundo = onepiece.knowledge.criarEstadoInicial(
      'romance-dawn',
      Date.now(),
      { seed: 'teste-edicao' },
    );
    await salvarPersonagem(personagem);
    await salvarCampanha(campanha);
    await salvarMundo('onepiece', personagem.id, mundo);

    await ReactTestRenderer.act(async () => {
      ReactTestRenderer.create(
        <GameProvider universoId="onepiece" personagemId={personagem.id}>
          <Sonda />
        </GameProvider>,
      );
    });
    await ReactTestRenderer.act(async () => {
      await new Promise(resolve => setTimeout(resolve, 60));
    });

    await ReactTestRenderer.act(async () => {
      const edicao = await ultimoContexto.editarPersonagem({
        nome: 'Rina Editada',
        atributos: {
          forca: 4,
          agilidade: 6,
          resistencia: 5,
          percepcao: 6,
          carisma: 4,
        },
      });
      expect(edicao.ok).toBe(true);
    });
    expect(ultimoContexto.personagem.nome).toBe('Rina Editada');
    expect(ultimoContexto.personagem.atributos.agilidade).toBe(6);
    expect((await carregarPersonagem(personagem.id)).nome).toBe('Rina Editada');

    await ReactTestRenderer.act(async () => {
      const relacao = await ultimoContexto.alterarRelacao(
        'capita-mara',
        'recrutar',
      );
      expect(relacao.ok).toBe(true);
    });
    expect(ultimoContexto.mundo.jogador.tripulacao).toContain('capita-mara');
    expect(ultimoContexto.mundo.personagens['capita-mara'].aliado).toBe(true);
    const mundoSalvo = await carregarMundo('onepiece', personagem.id);
    expect(mundoSalvo.jogador.tripulacao).toContain('capita-mara');

    const campanhaSalva = await carregarCampanha(personagem.id);
    expect(campanhaSalva.id).toBe(campanha.id);
  });
});
