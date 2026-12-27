import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  criarInicioCampanha,
  criarEstadoInicial,
  getNPC,
} from '../src/universes/onepiece/knowledge';
import { getUniverso } from '../src/universes';
import {
  aplicarPoderesIniciais,
  criarCampanha,
  criarPersonagem,
} from '../src/engine/estado';
import { carregarCampanha, salvarCampanha } from '../src/services/gameStorage';
import { obterRespostaSimulada } from '../src/mocks';

const universo = getUniverso('onepiece');
const AGORA = Date.UTC(2026, 10, 26, 12, 0, 0);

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

function inicios(quantidade = 40) {
  const p = personagem();
  return Array.from({ length: quantidade }, (_, indice) =>
    criarInicioCampanha({
      universo,
      personagem: p,
      seed: `seed-teste-${indice}`,
      agora: AGORA,
    }),
  );
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('início procedural de campanha', () => {
  test('a mesma seed reproduz exatamente o mesmo início', () => {
    const p = personagem();
    const primeiro = criarInicioCampanha({
      universo,
      personagem: p,
      seed: 'seed-reproduzivel',
      agora: AGORA,
    });
    const segundo = criarInicioCampanha({
      universo,
      personagem: p,
      seed: 'seed-reproduzivel',
      agora: AGORA,
    });

    expect(segundo).toEqual(primeiro);
  });

  test('seeds diferentes variam situação, vínculo e local', () => {
    const lista = inicios(40);
    const situacoes = new Set(lista.map(inicio => inicio.situacao));
    const vinculos = new Set(lista.map(inicio => inicio.vinculo));
    const locais = new Set(lista.map(inicio => inicio.localId));
    const combinacoes = new Set(
      lista.map(
        inicio => `${inicio.situacao}|${inicio.vinculo}|${inicio.localId}`,
      ),
    );

    expect(situacoes.size).toBeGreaterThanOrEqual(3);
    expect(vinculos.size).toBeGreaterThanOrEqual(3);
    expect(locais.size).toBeGreaterThanOrEqual(4);
    expect(combinacoes.size).toBeGreaterThanOrEqual(8);
  });

  test('não força personagens canônicos e permite início sem NPC importante', () => {
    const lista = inicios(40);
    const comLuffy = lista.filter(inicio =>
      inicio.npcs.some(npc => npc.id === 'monkey-d-luffy'),
    );
    const comMara = lista.filter(inicio =>
      inicio.npcs.some(npc => npc.id === 'capita-mara'),
    );

    expect(lista.some(inicio => inicio.npcs.length === 0)).toBe(true);
    expect(comLuffy.length).toBeLessThan(lista.length);
    expect(comMara.length).toBeLessThan(lista.length);
  });

  test('preserva a essência dos personagens canônicos usados', () => {
    const lista = inicios(40);
    const canonicos = lista.flatMap(inicio =>
      inicio.npcs.filter(npc => npc.origem === 'canonico'),
    );

    expect(canonicos.length).toBeGreaterThan(0);

    for (const npc of canonicos) {
      const base = getNPC(npc.id);
      expect(base).toBeTruthy();
      expect(npc.essencia).toBe(base.essencia);
    }
  });

  test('persiste seed, divergências e início sem resortear ao reabrir', async () => {
    const p = personagem();
    const inicio = criarInicioCampanha({
      universo,
      personagem: p,
      seed: 'seed-persistida',
      agora: AGORA,
    });
    const campanha = criarCampanha({
      universo,
      personagem: p,
      inicio,
    });

    expect(campanha.seed).toBe(inicio.seed);
    expect(campanha.inicio.seed).toBe(inicio.seed);
    expect(campanha.inicio.divergencias.length).toBeGreaterThan(0);

    await salvarCampanha(campanha);
    const salva = await carregarCampanha(p.id);

    expect(salva.seed).toBe(campanha.seed);
    expect(salva.inicio).toEqual(campanha.inicio);
    expect(salva.narrativaAtual).toBe(campanha.narrativaAtual);
  });

  test('o mock usa o início salvo para variar a abertura', () => {
    const p = personagem();
    const lista = inicios(10);
    const mundo = {
      jogador: { localAtual: 'foosha-village' },
      personagens: {},
      frutas: {},
      eventos: [],
    };
    const narrativas = lista.map(inicio =>
      obterRespostaSimulada({
        universo,
        universoId: 'onepiece',
        personagem: p,
        memoria: { totalTurnos: 0, turnos: [], resumo: '' },
        acao: 'Observar o horizonte.',
        localAtual: inicio.localId,
        mundo,
        inicio,
      }).narrativa,
    );

    expect(new Set(narrativas).size).toBeGreaterThan(1);
  });

  test('alguns inícios trazem fruta, Haki ou arma sem tornar isso obrigatório', () => {
    const lista = inicios(300);
    const comFruta = lista.filter(inicio => inicio.poderesIniciais?.fruta);
    const comHaki = lista.filter(inicio =>
      Object.values(inicio.poderesIniciais?.haki || {}).some(
        nivel => nivel > 0,
      ),
    );
    const comArma = lista.filter(inicio => inicio.poderesIniciais?.arma);
    const comArmaDeNome = lista.filter(inicio =>
      /de nome/i.test(inicio.poderesIniciais?.arma || ''),
    );
    const semPoderes = lista.filter(inicio => {
      const poderes = inicio.poderesIniciais;
      return (
        !poderes?.fruta &&
        !poderes?.arma &&
        !Object.values(poderes?.haki || {}).some(nivel => nivel > 0)
      );
    });

    expect(comFruta.length).toBeGreaterThan(0);
    expect(comHaki.length).toBeGreaterThan(0);
    expect(comArma.length).toBeGreaterThan(0);
    expect(comArmaDeNome.length).toBeGreaterThan(0);
    expect(comArmaDeNome.length).toBeLessThan(comArma.length);
    expect(semPoderes.length).toBeGreaterThan(0);
  });

  test('fruta inicial fica exclusiva do jogador no estado do mundo', () => {
    const mundoBase = criarEstadoInicial('romance-dawn', AGORA, {
      seed: 'seed-poderes',
    });
    const livre = Object.entries(mundoBase.frutas).find(
      ([, estado]) => estado.disponivel,
    )?.[0];

    expect(livre).toBeTruthy();

    const mundo = criarEstadoInicial('romance-dawn', AGORA, {
      seed: 'seed-poderes',
      poderesIniciais: {
        fruta: livre,
        haki: { observacao: 2, armamento: 1, rei: 0 },
        arma: 'Katana sem bainha',
      },
    });

    expect(mundo.jogador.fruta).toBe(livre);
    expect(mundo.frutas[livre]).toEqual({
      disponivel: false,
      dono: 'jogador',
    });
    expect(mundo.jogador.haki).toMatchObject({
      observacao: 2,
      armamento: 1,
      rei: 0,
    });
  });

  test('arma inicial entra no inventário do personagem', () => {
    const p = personagem();
    const resultado = aplicarPoderesIniciais(
      p,
      { arma: 'Katana sem bainha' },
      universo,
    );

    expect(resultado.alterado).toBe(true);
    expect(resultado.personagem.inventario).toContain('Katana sem bainha');
  });
});
