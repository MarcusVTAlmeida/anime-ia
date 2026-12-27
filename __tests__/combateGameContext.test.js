import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GameProvider, useGame } from '../src/navigation/GameContext';
import { criarCampanha, criarPersonagem } from '../src/engine/estado';
import { iniciarCombate } from '../src/engine/combate';
import { criarEstadoInicial } from '../src/universes/onepiece/knowledge';
import {
  carregarCampanha,
  carregarPersonagem,
  salvarCampanha,
  salvarPersonagem,
} from '../src/services/gameStorage';
import {
  carregarMundo,
  salvarMundo,
} from '../src/services/worldStorage';
import {
  carregarEpilogoPendente,
  removerEpilogoPendente,
} from '../src/services/firebaseSync';
import { configurarIA } from '../src/ai/aiClient';
import {
  configurarFirebase,
  redefinirFirebase,
} from '../src/services/firebase';
import { getUniverso } from '../src/universes';

const universo = getUniverso('onepiece');
const AGORA = new Date(Date.UTC(2026, 11, 17, 12, 0, 0));
const fetchOriginal = global.fetch;

let ultimoContexto = null;

function Sonda() {
  ultimoContexto = useGame();
  return null;
}

async function renderizarSessao(personagemId) {
  await ReactTestRenderer.act(async () => {
    ReactTestRenderer.create(
      <GameProvider universoId="onepiece" personagemId={personagemId}>
        <Sonda />
      </GameProvider>,
    );
  });
  await ReactTestRenderer.act(async () => {
    await new Promise(resolve => setTimeout(resolve, 50));
  });
}

function criarSessaoBase() {
  const personagem = criarPersonagem(
    {
      nome: 'Rina Maré-Baixa',
      estiloLutaId: 'lamina-de-mare',
      atributos: {
        forca: 5,
        agilidade: 5,
        resistencia: 5,
        percepcao: 5,
        carisma: 5,
      },
    },
    universo,
  );
  const campanha = criarCampanha({ universo, personagem });
  campanha.localAtual = 'foosha-village';
  const mundo = criarEstadoInicial('romance-dawn', AGORA.getTime(), {
    seed: 'seed-combate',
  });
  mundo.jogador.localAtual = 'foosha-village';
  mundo.personagens['monkey-d-luffy'] = {
    ...mundo.personagens['monkey-d-luffy'],
    vivo: true,
    local: 'foosha-village',
  };
  return { personagem, campanha, mundo };
}

beforeEach(async () => {
  ultimoContexto = null;
  await AsyncStorage.clear();
  configurarIA({ modo: 'mock', proxyUrl: '', timeoutMs: 30000 });
});

afterEach(async () => {
  configurarIA({ modo: 'mock', proxyUrl: '', timeoutMs: 30000 });
  redefinirFirebase();
  if (fetchOriginal) {
    global.fetch = fetchOriginal;
  } else {
    delete global.fetch;
  }
  jest.restoreAllMocks();
  await removerEpilogoPendente('onepiece');
});

test('IA inicia combate e turnos seguintes são resolvidos pelo motor sem chamar IA de novo', async () => {
  const { personagem, campanha, mundo } = criarSessaoBase();
  await salvarPersonagem(personagem);
  await salvarCampanha(campanha);
  await salvarMundo('onepiece', personagem.id, mundo);
  await renderizarSessao(personagem.id);

  const respostaIA = {
    narrativa: 'Luffy cerra os punhos e avança pelo cais.',
    escolhas: ['Atacar', 'Recuar'],
    mudancas: { vida: 0, itens: [] },
    mundo: {
      localAtual: null,
      npcs: [
        {
          id: 'monkey-d-luffy',
          hostil: true,
          hostilMotivo: 'O jogador o desafiou no cais.',
        },
      ],
      frutaComida: null,
      haki: {},
      recompensa: null,
      objetivoAtual: null,
      proximoPasso: null,
      pistas: [],
      segredoRevelado: null,
      objetivoConcluido: false,
      evento: 'O jogador desafiou Luffy no cais.',
      eventoTipo: 'combate',
      eventoCausaId: null,
      eventoOrigem: 'jogador',
      eventoPersonagens: ['monkey-d-luffy'],
      eventoId: null,
      combate: { iniciar: true, npcId: 'monkey-d-luffy' },
    },
  };

  let chamadasPost = 0;
  global.fetch = jest.fn().mockImplementation((url, opcoes = {}) => {
    if (opcoes.method !== 'POST') {
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({
          principal: 'modelo-teste',
          ordem: ['modelo-teste'],
        }),
      });
    }
    chamadasPost += 1;
    return Promise.resolve({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({
        choices: [{ message: { content: JSON.stringify(respostaIA) } }],
      }),
    });
  });
  configurarFirebase({
    auth: () => ({
      currentUser: {
        getIdToken: jest.fn(async () => 'token-combate'),
      },
    }),
  });
  configurarIA({
    modo: 'remoto',
    proxyUrl: 'https://proxy.exemplo/v1',
    timeoutMs: 30000,
  });

  let resultado;
  await ReactTestRenderer.act(async () => {
    resultado = await ultimoContexto.executarTurno('Atacar Luffy.');
  });

  expect(resultado.ok).toBe(true);
  expect(chamadasPost).toBe(1);
  expect(ultimoContexto.mundo.combate).toMatchObject({
    ativo: true,
    resultado: null,
    inimigo: { id: 'monkey-d-luffy' },
  });
  expect(ultimoContexto.mundo.personagens['monkey-d-luffy'].hostil).toBe(true);
  expect(ultimoContexto.campanha.narrativaAtual).toContain(
    'Luffy bloqueia o caminho',
  );
  expect(ultimoContexto.campanha.escolhasAtuais).toEqual([
    'Atacar',
    'Defender',
    'Fugir',
  ]);

  const mundoSalvo = await carregarMundo('onepiece', personagem.id);
  expect(mundoSalvo.combate.ativo).toBe(true);

  jest.spyOn(Math, 'random').mockReturnValue(0.95);
  const xpAntes = ultimoContexto.personagem.xp;
  const moedaAntes = ultimoContexto.personagem.moeda;

  for (let rodada = 0; rodada < 6 && ultimoContexto.mundo.combate.ativo; rodada += 1) {
    await ReactTestRenderer.act(async () => {
      resultado = await ultimoContexto.executarAcaoCombate('atacar');
    });
    expect(resultado.ok).toBe(true);
  }

  expect(chamadasPost).toBe(1);
  expect(ultimoContexto.mundo.combate.ativo).toBe(false);
  expect(ultimoContexto.mundo.combate.resultado).toBe('vitoria');
  expect(ultimoContexto.mundo.personagens['monkey-d-luffy'].hostil).toBe(false);
  expect(ultimoContexto.personagem.xp).toBeGreaterThan(xpAntes);
  expect(ultimoContexto.mundo.jogador.localAtual).toBe('foosha-village');
  expect(ultimoContexto.personagem.moeda).toBeGreaterThan(moedaAntes);
  expect(ultimoContexto.campanha.narrativaAtual).toContain(
    'Recompensa de vitória',
  );
  expect(ultimoContexto.campanha.escolhasAtuais).toEqual([
    'Seguir em frente',
    'Observar ao redor',
  ]);
  expect(
    ultimoContexto.mundo.eventos[ultimoContexto.mundo.eventos.length - 1],
  ).toMatchObject({
    tipo: 'combate',
    personagens: ['monkey-d-luffy'],
  });
  expect(
    ultimoContexto.campanha.historicoNarrativo.length,
  ).toBeGreaterThanOrEqual(3);

  const personagemSalvo = await carregarPersonagem(personagem.id);
  const mundoFinalSalvo = await carregarMundo('onepiece', personagem.id);
  expect(personagemSalvo.xp).toBe(ultimoContexto.personagem.xp);
  expect(mundoFinalSalvo.combate.resultado).toBe('vitoria');
  expect(mundoFinalSalvo.combate.ativo).toBe(false);

  const campanhaSalva = await carregarCampanha(personagem.id);
  expect(campanhaSalva.narrativaAtual).toBe(
    ultimoContexto.campanha.narrativaAtual,
  );
});

test('derrota em combate fica pendente e aceitar o fim salva o epílogo', async () => {
  const { personagem, campanha, mundo } = criarSessaoBase();
  personagem.vida = 1;
  // Sem o respiro disponível para testar a derrota definitiva.
  mundo.combate = iniciarCombate(
    {
      personagem,
      inimigo: {
        nome: 'Brutamontes',
        id: 'brutamontes',
        vida: 80,
        defesa: 25,
        ataque: 10,
        dano: 5,
      },
    },
    universo,
  );
  mundo.combate.respiroUsado = true;
  await salvarPersonagem(personagem);
  await salvarCampanha(campanha);
  await salvarMundo('onepiece', personagem.id, mundo);
  await renderizarSessao(personagem.id);

  expect(ultimoContexto.mundo.combate.ativo).toBe(true);
  jest.spyOn(Math, 'random').mockReturnValue(0.99);

  let resultado;
  await ReactTestRenderer.act(async () => {
    resultado = await ultimoContexto.executarAcaoCombate('atacar');
  });

  expect(resultado.ok).toBe(true);
  expect(ultimoContexto.personagem.vida).toBe(0);
  expect(ultimoContexto.mortePendente).toBe(true);
  expect(ultimoContexto.campanha.epilogo).toBeFalsy();
  expect(await carregarPersonagem(personagem.id)).not.toBeNull();
  expect(await carregarMundo('onepiece', personagem.id)).not.toBeNull();

  await ReactTestRenderer.act(async () => {
    await ultimoContexto.aceitarFim();
  });

  expect(ultimoContexto.mortePendente).toBe(false);
  expect(ultimoContexto.campanha.epilogo).toBeTruthy();
  expect(ultimoContexto.campanha.epilogo).toMatch(/jornada.*terminou/i);
  expect(await carregarPersonagem(personagem.id)).toBeNull();
  expect(await carregarMundo('onepiece', personagem.id)).toBeNull();
  const epilogo = await carregarEpilogoPendente('onepiece');
  expect(epilogo.texto).toBe(ultimoContexto.campanha.epilogo);
});
