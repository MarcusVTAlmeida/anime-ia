import {
  XP_POR_NIVEL,
  aplicarMudancas,
  concederRecompensa,
  criarPersonagem,
  ehItemConsumivel,
  usarItemConsumivel,
} from '../src/engine/estado';
import { getUniverso } from '../src/universes';

const universo = getUniverso('onepiece');

function personagem() {
  return criarPersonagem(
    {
      nome: 'Rina',
      estiloLutaId: 'lamina-de-mare',
      atributos: {
        forca: 4,
        agilidade: 5,
        resistencia: 4,
        percepcao: 5,
        carisma: 5,
      },
    },
    universo,
  );
}

test('concede XP, sobe de nível e soma moeda', () => {
  expect(XP_POR_NIVEL).toBe(100);
  const base = personagem();
  const primeiro = concederRecompensa(base, { xp: 90, moeda: 80 }, universo);
  expect(primeiro.personagem.xp).toBe(90);
  expect(primeiro.personagem.nivel).toBe(1);
  expect(primeiro.personagem.moeda).toBe(base.moeda + 80);
  expect(primeiro.subiuNivel).toBe(false);

  const segundo = concederRecompensa(
    primeiro.personagem,
    { xp: 25, moeda: 0 },
    universo,
  );
  expect(segundo.personagem.xp).toBe(115);
  expect(segundo.personagem.nivel).toBe(2);
  expect(segundo.subiuNivel).toBe(true);
});

test('item consumível cura e sai do inventário', () => {
  expect(ehItemConsumivel('Cantil de água')).toBe(true);
  expect(ehItemConsumivel('Sabre de treino')).toBe(false);

  const base = personagem();
  expect(base.inventario).toContain('Cantil de água');

  const machucado = aplicarMudancas(
    base,
    { vida: -3, itens: [] },
    universo,
  ).personagem;
  expect(machucado.vida).toBe(base.vidaMaxima - 3);

  const resultado = usarItemConsumivel(
    machucado,
    'Cantil de água',
    universo,
  );
  expect(resultado.usado).toBe(true);
  expect(resultado.cura).toBe(3);
  expect(resultado.personagem.vida).toBe(base.vidaMaxima);
  expect(resultado.personagem.inventario).not.toContain('Cantil de água');
});

test('item consumível não é gasto com vida cheia', () => {
  const base = personagem();
  const resultado = usarItemConsumivel(base, 'Cantil de água', universo);
  expect(resultado.usado).toBe(false);
  expect(resultado.personagem.inventario).toContain('Cantil de água');
});
