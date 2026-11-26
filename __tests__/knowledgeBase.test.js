import {
  personagens,
  ilhas,
  frutas,
  getNPCsNoLocal,
  criarSegredosIniciais,
} from '../src/universes/onepiece/knowledge';
import { criarEstadoInicial } from '../src/universes/onepiece/knowledge/worldState';
import locaisData from '../src/universes/onepiece/locais.json';

const agora = Date.UTC(2026, 10, 24, 12, 0, 0);

describe('base de conhecimento de One Piece', () => {
  test('mantém uma base canônica essencial sem IDs duplicados', () => {
    expect(personagens.length).toBeGreaterThanOrEqual(70);
    expect(ilhas.length).toBeGreaterThanOrEqual(30);
    expect(frutas.length).toBeGreaterThanOrEqual(35);

    const idsPersonagens = personagens.map(item => item.id);
    const idsIlhas = ilhas.map(item => item.id);
    const idsFrutas = frutas.map(item => item.id);

    expect(new Set(idsPersonagens).size).toBe(idsPersonagens.length);
    expect(new Set(idsIlhas).size).toBe(idsIlhas.length);
    expect(new Set(idsFrutas).size).toBe(idsFrutas.length);
  });

  test('cada personagem tem uma essência curta e Luffy preserva a dele', () => {
    for (const personagem of personagens) {
      expect(typeof personagem.essencia).toBe('string');
      expect(personagem.essencia.length).toBeGreaterThan(80);
      expect(personagem.essencia.length).toBeLessThanOrEqual(500);
      expect(personagem.essencia).toMatch(/NUNCA/);
    }

    const luffy = personagens.find(item => item.id === 'monkey-d-luffy');
    expect(luffy.essencia).toMatch(/Rei dos Piratas/);
    expect(luffy.essencia).toMatch(/nunca trai um amigo/i);
  });

  test('cria um segredo original e persistente para a campanha', () => {
    const segredos = criarSegredosIniciais({
      personagemId: 'per-teste',
      seed: 'seed-teste',
    });

    expect(segredos).toHaveLength(1);
    expect(segredos[0]).toMatchObject({
      id: 'one-piece-campanha',
      revelado: false,
      origem: 'campanha',
    });
    expect(segredos[0].conteudo).toMatch(/original/i);
    expect(segredos[0].conteudo).toMatch(/oficial/i);
  });

  test('não possui referências quebradas entre personagens, ilhas e frutas', () => {
    const idsPersonagens = new Set(personagens.map(item => item.id));
    const idsIlhas = new Set(ilhas.map(item => item.id));
    const idsLocais = new Set(locaisData.locais.map(item => item.id));
    const idsFrutas = new Set(frutas.map(item => item.id));

    const locaisInvalidos = personagens
      .filter(
        item =>
          item.local && !idsIlhas.has(item.local) && !idsLocais.has(item.local),
      )
      .map(item => `${item.id}->${item.local}`);

    const frutasInvalidas = personagens
      .filter(item => item.frutaId && !idsFrutas.has(item.frutaId))
      .map(item => `${item.id}->${item.frutaId}`);

    const donosInvalidos = frutas
      .filter(
        item => item.usuarioAtualId && !idsPersonagens.has(item.usuarioAtualId),
      )
      .map(item => `${item.id}->${item.usuarioAtualId}`);

    const aliadosInvalidos = personagens.flatMap(item =>
      [...(item.aliados || []), ...(item.inimigos || [])]
        .filter(id => !idsPersonagens.has(id))
        .map(id => `${item.id}->${id}`),
    );

    expect(locaisInvalidos).toEqual([]);
    expect(frutasInvalidas).toEqual([]);
    expect(donosInvalidos).toEqual([]);
    expect(aliadosInvalidos).toEqual([]);
  });

  test('base empacotada remove campos pesados e limita textos do prompt', () => {
    for (const personagem of personagens) {
      expect(personagem.personalidade?.length || 0).toBeLessThanOrEqual(120);
      expect(personagem.historia?.biografia?.length || 0).toBeLessThanOrEqual(
        200,
      );
      expect(personagem.historia?.habilidades).toBeUndefined();
      expect(personagem.fonte).toBeUndefined();
      expect(personagem.credito).toBeUndefined();
    }

    for (const ilha of ilhas) {
      expect(ilha.descricao?.length || 0).toBeLessThanOrEqual(200);
      expect(ilha.historia).toBeUndefined();
    }

    for (const fruta of frutas) {
      expect(fruta.poder?.length || 0).toBeLessThanOrEqual(200);
      expect(fruta.historia).toBeUndefined();
    }
  });

  test('Wano coloca os personagens e frutas essenciais no estado inicial', () => {
    const mundo = criarEstadoInicial('wano', agora, { seed: 'base-wano' });
    const npcs = getNPCsNoLocal('wano-country', mundo);
    const idsNpcs = npcs.map(item => item.id);

    expect(idsNpcs).toEqual(
      expect.arrayContaining(['kaido', 'yamato', 'kin-emon']),
    );
    expect(mundo.personagens.kaido.vivo).toBe(true);
    expect(mundo.personagens['kozuki-oden'].vivo).toBe(false);
    expect(mundo.frutas['uo-uo-no-mi-model-seiryu'].dono).toBe('kaido');
    expect(mundo.frutas['fude-fude-no-mi'].disponivel).toBe(true);
  });

  test('Marineford coloca os almirantes no estado inicial', () => {
    const mundo = criarEstadoInicial('marineford', agora, {
      seed: 'base-marineford',
    });
    const npcs = getNPCsNoLocal('marineford', mundo);
    const idsNpcs = npcs.map(item => item.id);

    expect(idsNpcs).toEqual(
      expect.arrayContaining(['akainu', 'aokiji', 'kizaru', 'marco']),
    );
  });
});
