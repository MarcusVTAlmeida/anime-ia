import {
  interpretarAcaoCombate,
  recompensaDoCombate,
} from '../src/engine/combate';
import { resolverAcaoCombateNoMundo } from '../src/engine/combateHistoria';
import { criarPersonagem } from '../src/engine/estado';
import { validarMundo } from '../src/engine/worldRules';
import { criarEstadoInicial } from '../src/universes/onepiece/knowledge';
import { getUniverso } from '../src/universes';

const universo = getUniverso('onepiece');
const AGORA = new Date(Date.UTC(2026, 11, 17, 12, 0, 0));

function personagem() {
  return criarPersonagem(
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
}

test('interpreta ação de combate em PT, EN e ES', () => {
  expect(interpretarAcaoCombate('Atacar com o sabre')).toBe('atacar');
  expect(interpretarAcaoCombate('Defender o golpe')).toBe('defender');
  expect(interpretarAcaoCombate('Tentar fugir')).toBe('fugir');
  expect(interpretarAcaoCombate('Attack the enemy')).toBe('atacar');
  expect(interpretarAcaoCombate('Block with shield')).toBe('defender');
  expect(interpretarAcaoCombate('Run away')).toBe('fugir');
  expect(interpretarAcaoCombate('Huir del combate')).toBe('fugir');
  expect(interpretarAcaoCombate('cualquier cosa', 'defender')).toBe(
    'defender',
  );
  expect(interpretarAcaoCombate('ação desconhecida')).toBe('atacar');
});

test('recompensa de combate só existe na vitória e cresce com os turnos', () => {
  expect(recompensaDoCombate('derrota', { turno: 3 })).toEqual({
    xp: 0,
    moeda: 0,
  });
  expect(recompensaDoCombate('fuga', { turno: 2 })).toEqual({
    xp: 0,
    moeda: 0,
  });
  const curta = recompensaDoCombate('vitoria', { turno: 1 });
  const longa = recompensaDoCombate('vitoria', { turno: 6 });
  expect(curta.xp).toBe(30);
  expect(curta.moeda).toBe(200);
  expect(longa.xp).toBeGreaterThan(curta.xp);
  expect(longa.moeda).toBeGreaterThan(curta.moeda);
});

test('validarMundo inicia combate explícito com NPC presente', () => {
  const p = personagem();
  const mundo = criarEstadoInicial('romance-dawn', AGORA.getTime());
  const resultado = validarMundo(
    mundo,
    {
      npcs: [{ id: 'monkey-d-luffy', hostil: true }],
      evento: 'Luffy bloqueia o cais.',
      eventoTipo: 'combate',
      eventoPersonagens: ['monkey-d-luffy'],
      combate: { iniciar: true, npcId: 'monkey-d-luffy' },
    },
    {
      agora: AGORA.toISOString(),
      acao: 'Atacar Luffy.',
      personagem: p,
      universo,
    },
  );

  expect(resultado.valido).toBe(true);
  expect(resultado.alteracoes.combateIniciado).toMatchObject({
    npcId: 'monkey-d-luffy',
  });
  expect(resultado.mundo.combate).toMatchObject({
    ativo: true,
    resultado: null,
    inimigo: { id: 'monkey-d-luffy' },
  });
  expect(resultado.mundo.combate.inimigo.nome).toBeTruthy();
  expect(resultado.mundo.combate.inimigo.vida).toBeGreaterThan(0);
});

test('validarMundo inicia combate automático quando a IA narra luta contra NPC presente', () => {
  const p = personagem();
  const mundo = criarEstadoInicial('romance-dawn', AGORA.getTime());
  const resultado = validarMundo(
    mundo,
    {
      npcs: [{ id: 'monkey-d-luffy', hostil: true }],
      evento: 'O jogador atacou Luffy no cais.',
      eventoTipo: 'combate',
      eventoPersonagens: ['monkey-d-luffy'],
    },
    {
      agora: AGORA.toISOString(),
      acao: 'Atacar Luffy.',
      personagem: p,
      universo,
    },
  );

  expect(resultado.alteracoes.combateIniciado).toMatchObject({
    npcId: 'monkey-d-luffy',
  });
  expect(resultado.mundo.combate.ativo).toBe(true);
});

test('validarMundo ignora combate explícito contra NPC inexistente', () => {
  const p = personagem();
  const mundo = criarEstadoInicial('romance-dawn', AGORA.getTime());
  const resultado = validarMundo(
    mundo,
    {
      evento: 'Um vulto ataca.',
      eventoTipo: 'combate',
      combate: { iniciar: true, npcId: 'pirata-inexistente' },
    },
    {
      agora: AGORA.toISOString(),
      acao: 'Atacar o vulto.',
      personagem: p,
      universo,
    },
  );

  expect(resultado.mundo.combate?.ativo).toBeFalsy();
  expect(resultado.alteracoes.combateIniciado).toBeNull();
  expect(resultado.avisos.join(' ')).toMatch(/Combate ignorado/);
});

test('resolver turno de combate persiste vitória, evento e NPC pacificado', () => {
  const p = personagem();
  const mundo = criarEstadoInicial('romance-dawn', AGORA.getTime());
  const inicio = validarMundo(
    mundo,
    {
      npcs: [{ id: 'monkey-d-luffy', hostil: true }],
      evento: 'O confronto começa.',
      eventoTipo: 'combate',
      eventoPersonagens: ['monkey-d-luffy'],
      combate: { iniciar: true, npcId: 'monkey-d-luffy' },
    },
    {
      agora: AGORA.toISOString(),
      acao: 'Atacar Luffy.',
      personagem: p,
      universo,
    },
  ).mundo;

  const primeiro = resolverAcaoCombateNoMundo({
    mundo: inicio,
    personagem: p,
    acao: 'atacar',
    universo,
    rng: () => 0.95,
    agora: AGORA.getTime() + 1000,
  });
  expect(primeiro.resultado).toBeNull();
  expect(primeiro.combate.ativo).toBe(true);
  expect(primeiro.eventoFinal).toBeNull();
  expect(primeiro.combate.inimigo.vida).toBeLessThan(
    inicio.combate.inimigo.vida,
  );

  let atual = primeiro;
  let rodadas = 0;
  while (atual.combate.ativo && rodadas < 10) {
    atual = resolverAcaoCombateNoMundo({
      mundo: atual.mundo,
      personagem: atual.personagem,
      acao: 'atacar',
      universo,
      rng: () => 0.95,
      agora: AGORA.getTime() + 2000 + rodadas * 1000,
    });
    rodadas += 1;
  }

  expect(atual.resultado).toBe('vitoria');
  expect(atual.combate.ativo).toBe(false);
  expect(atual.combate.inimigo.vida).toBe(0);
  expect(atual.eventoFinal).toMatchObject({
    tipo: 'combate',
    personagens: ['monkey-d-luffy'],
  });
  expect(atual.mundo.personagens['monkey-d-luffy'].hostil).toBe(false);
  expect(
    atual.mundo.personagens['monkey-d-luffy'].memorias.join(' '),
  ).toMatch(/derrotado/i);
  expect(atual.mundo.eventos[atual.mundo.eventos.length - 1].tipo).toBe(
    'combate',
  );
});
