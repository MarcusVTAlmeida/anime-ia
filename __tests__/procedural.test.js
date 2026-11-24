import {
  criarEstadoInicial,
  normalizarMundo,
} from '../src/universes/onepiece/knowledge';
import {
  normalizarNivelDivergencia,
  normalizarProcedural,
  sugerirEventoProcedural,
} from '../src/engine/procedural';
import { getUniverso } from '../src/universes';

const UNIVERSO = getUniverso('onepiece');
const AGORA = new Date(Date.UTC(2026, 10, 24, 12, 0, 0));

function mundoComSeed(seed = 'seed-teste', nivel = 'medio') {
  const mundo = criarEstadoInicial('romance-dawn', AGORA, {
    seed,
    nivelDivergencia: nivel,
  });
  mundo.jogador.localAtual = 'foosha-village';
  return mundo;
}

function primeiraSugestao(mundo, acao = 'Observar o porto.', limite = 80) {
  for (let turno = 1; turno <= limite; turno += 1) {
    const sugestao = sugerirEventoProcedural({
      universo: UNIVERSO,
      mundo,
      acao,
      turno,
    });
    if (sugestao) {
      return { sugestao, turno };
    }
  }
  return null;
}

describe('procedural — seed, determinismo e repetição', () => {
  test('campanha nova recebe seed persistente e nível padrão médio', () => {
    const primeira = mundoComSeed('seed-a');
    const segunda = mundoComSeed('seed-b', 'alto');

    expect(primeira.procedural.seed).toBe('seed-a');
    expect(primeira.procedural.nivelDivergencia).toBe('medio');
    expect(primeira.procedural.contadorEventos).toBe(0);
    expect(segunda.procedural.seed).toBe('seed-b');
    expect(segunda.procedural.nivelDivergencia).toBe('alto');
  });

  test('normalizar um save mantém a seed existente', () => {
    const mundo = mundoComSeed('seed-save');
    const normalizado = normalizarMundo(mundo);
    const novamente = normalizarMundo(normalizado);

    expect(normalizado.procedural.seed).toBe('seed-save');
    expect(novamente.procedural.seed).toBe('seed-save');
  });

  test('save antigo sem seed ganha seed de compatibilidade estável', () => {
    const antigo = mundoComSeed('seed-antiga');
    delete antigo.procedural;
    antigo.eventos = ['Um evento antigo em Foosha.'];

    const normalizado = normalizarMundo(antigo);
    const novamente = normalizarMundo(antigo);

    expect(normalizado.procedural.seed).toMatch(/^compat-/);
    expect(normalizado.procedural.seed).toBe(novamente.procedural.seed);
    expect(normalizado.eventos[0]).toMatchObject({
      resumo: 'Um evento antigo em Foosha.',
      tipo: 'legado',
      origem: 'legado',
    });
    expect(normalizado.jogador.localAtual).toBe('foosha-village');
  });

  test('mesma seed, estado e ação produzem a mesma sugestão', () => {
    const mundo = mundoComSeed('seed-deterministica');
    const primeira = primeiraSugestao(mundo);

    expect(primeira).not.toBeNull();

    const repetida = sugerirEventoProcedural({
      universo: UNIVERSO,
      mundo,
      acao: 'Observar o porto.',
      turno: primeira.turno,
    });

    expect(repetida).toEqual(primeira.sugestao);
  });

  test('sugestão usa apenas personagens/locais existentes', () => {
    const mundo = mundoComSeed('seed-dados');
    const primeira = primeiraSugestao(mundo, 'Conversar com quem estiver por perto.');

    expect(primeira).not.toBeNull();
    expect(primeira.sugestao.local).toBe('foosha-village');

    primeira.sugestao.personagens.forEach(id => {
      const canonico = UNIVERSO.knowledge.getNPC(id);
      const original = UNIVERSO.npcs.find(npc => npc.id === id);
      expect(Boolean(canonico || original)).toBe(true);
    });
  });

  test('não repete um evento procedural recém-registrado', () => {
    const mundo = mundoComSeed('seed-repeticao', 'alto');
    const primeira = primeiraSugestao(mundo, 'Caminhar pelo cais.');

    expect(primeira).not.toBeNull();

    mundo.eventos = [
      {
        id: 'evento-recente',
        ordem: 1,
        tipo: primeira.sugestao.tipo,
        resumo: primeira.sugestao.resumo,
        personagens: primeira.sugestao.personagens,
        causaId: primeira.sugestao.id,
        origem: 'procedural',
        local: primeira.sugestao.local,
        em: AGORA.toISOString(),
      },
    ];

    for (let turno = primeira.turno + 1; turno <= primeira.turno + 20; turno += 1) {
      const sugestao = sugerirEventoProcedural({
        universo: UNIVERSO,
        mundo,
        acao: 'Caminhar pelo cais.',
        turno,
      });
      if (sugestao) {
        expect(sugestao.resumo).not.toBe(primeira.sugestao.resumo);
      }
    }
  });

  test('sem local confiável não cria sugestão nem dados inventados', () => {
    const mundo = {
      jogador: { localAtual: 'local-inexistente' },
      personagens: {},
      eventos: [],
      procedural: {
        seed: 'seed-sem-dados',
        nivelDivergencia: 'alto',
        contadorEventos: 0,
      },
    };

    expect(
      sugerirEventoProcedural({
        universo: { knowledge: null, locais: [], npcs: [] },
        mundo,
        acao: 'Olhar ao redor.',
        turno: 1,
      }),
    ).toBeNull();
  });

  test('normaliza níveis desconhecidos para médio', () => {
    expect(normalizarNivelDivergencia('alto')).toBe('alto');
    expect(normalizarNivelDivergencia('baixo')).toBe('baixo');
    expect(normalizarNivelDivergencia('caótico')).toBe('medio');
    expect(
      normalizarProcedural({ seed: 'x', nivelDivergencia: 'inventado' }, 'y', [])
        .nivelDivergencia,
    ).toBe('medio');
  });
});
