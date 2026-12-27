import { chaveDaSemana, criarDesafioSemanal } from '../src/services/desafioSemanal';
import { montarCapitulos } from '../src/ui/capitulos';
import { getUniverso } from '../src/universes';

const universo = getUniverso('onepiece');

describe('desafio semanal', () => {
  test('usa uma chave de semana ISO estável', () => {
    expect(chaveDaSemana(new Date(2026, 0, 1))).toBe('2026-W01');
    expect(chaveDaSemana(new Date(2026, 0, 1))).toBe(
      chaveDaSemana(new Date(2026, 0, 2)),
    );
  });

  test('mesma semana gera exatamente o mesmo início', () => {
    const primeiro = criarDesafioSemanal(universo, '2026-W50');
    const segundo = criarDesafioSemanal(universo, '2026-W50');

    expect(primeiro.desafio).toBe(true);
    expect(primeiro.semana).toBe('2026-W50');
    expect(segundo.inicio.seed).toBe(primeiro.inicio.seed);
    expect(segundo.inicio.situacao).toBe(primeiro.inicio.situacao);
    expect(segundo.inicio.localId).toBe(primeiro.inicio.localId);
    expect(segundo.inicio.npcs).toEqual(primeiro.inicio.npcs);
    expect(segundo.inicio.poderesIniciais).toEqual(
      primeiro.inicio.poderesIniciais,
    );
    expect(primeiro.inicio.localId).toBeTruthy();
    expect(primeiro.inicio.poderesIniciais).toBeTruthy();
    expect(primeiro.inicio.personagemId).toBeNull();
  });

  test('semanas diferentes mudam a seed do desafio', () => {
    const atual = criarDesafioSemanal(universo, '2026-W50');
    const seguinte = criarDesafioSemanal(universo, '2026-W51');

    expect(atual.inicio.seed).not.toBe(seguinte.inicio.seed);
  });
});

describe('diário em capítulos', () => {
  test('agrupa turnos em capítulos de cinco', () => {
    const historico = Array.from({ length: 12 }, (_, indice) => ({
      numero: indice + 1,
      acao: `Ação ${indice + 1}`,
    }));

    const capitulos = montarCapitulos(historico);

    expect(capitulos).toHaveLength(3);
    expect(capitulos[0]).toMatchObject({
      numero: 1,
      inicio: 1,
      fim: 5,
      titulo: 'Ação 1',
    });
    expect(capitulos[2]).toMatchObject({ numero: 3, inicio: 11, fim: 12 });
  });

  test('histórico vazio não cria capítulos', () => {
    expect(montarCapitulos([])).toEqual([]);
    expect(montarCapitulos(null)).toEqual([]);
  });
});
