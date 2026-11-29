import {
  ErroValidacao,
  aplicarMudancas,
  atualizarCampanha,
  criarCampanha,
  criarPersonagem,
} from '../src/engine/estado';
import { iniciarCombate, resolverTurnoCombate } from '../src/engine/combate';
import { rolarD20 } from '../src/engine/regras';
import { getUniverso } from '../src/universes';

const universo = getUniverso('onepiece');

function atributosValidos() {
  return {
    forca: 5,
    agilidade: 5,
    resistencia: 5,
    percepcao: 5,
    carisma: 5,
  };
}

function personagemValido() {
  return criarPersonagem(
    {
      nome: 'Rina Maré-Baixa',
      estiloLutaId: 'lamina-de-mare',
      atributos: atributosValidos(),
    },
    universo,
    1700000000000,
  );
}

describe('motor de regras e estado', () => {
  test('rola d20 de 1 a 20', () => {
    expect(rolarD20(() => 0)).toBe(1);
    expect(rolarD20(() => 0.5)).toBe(11);
    expect(rolarD20(() => 0.99999)).toBe(20);
  });

  test('cria personagem com vida calculada e inventário inicial', () => {
    const personagem = personagemValido();

    expect(personagem.nome).toBe('Rina Maré-Baixa');
    expect(personagem.vida).toBe(55);
    expect(personagem.vidaMaxima).toBe(55);
    expect(personagem.inventario).toContain('Sabre de treino');
    expect(personagem.inventario).toHaveLength(4);
  });

  test('rejeita distribuição de atributos acima do limite', () => {
    expect(() =>
      criarPersonagem(
        {
          nome: 'Exagerado',
          estiloLutaId: 'punho-da-ancora',
          atributos: {
            forca: 8,
            agilidade: 8,
            resistencia: 8,
            percepcao: 8,
            carisma: 8,
          },
        },
        universo,
      ),
    ).toThrow(ErroValidacao);
  });

  test('aplica mudanças de vida e itens apenas dentro dos limites', () => {
    const personagem = personagemValido();
    const resultado = aplicarMudancas(
      personagem,
      {
        vida: -999,
        itens: ['Fita vermelha', 'Fita vermelha', 'Moeda', 'Mapa', 'Extra'],
      },
      universo,
      1700000000001,
    );

    const limiteVida = universo.config.limites.variacaoVidaPorTurno;

    expect(resultado.valido).toBe(true);
    expect(resultado.personagem.vida).toBe(
      Math.max(0, personagem.vida - limiteVida),
    );
    expect(resultado.personagem.inventario).toContain('Fita vermelha');
    expect(resultado.mudancasAplicadas.itens).toHaveLength(2);
    expect(resultado.avisos.length).toBeGreaterThan(0);
  });

  test('limita cura absurda à vida máxima', () => {
    const personagem = personagemValido();
    const resultado = aplicarMudancas(
      personagem,
      { vida: 9999, itens: [null, 42] },
      universo,
    );

    expect(resultado.personagem.vida).toBe(personagem.vidaMaxima);
    expect(resultado.mudancasAplicadas.vida).toBe(0);
    expect(resultado.avisos.length).toBeGreaterThan(0);
  });

  test('cria campanha com objetivo criativo e histórico narrativo', () => {
    const p = personagemValido();
    const campanha = criarCampanha({
      universo,
      personagem: p,
      modoCriativo: true,
      objetivoCriativo: 'Derrotar um Almirante da Marinha',
    });

    expect(campanha.modoCriativo).toBe(true);
    expect(campanha.objetivoCriativo).toBe(
      'Derrotar um Almirante da Marinha',
    );
    expect(campanha.objetivoCentral).toBe(
      'Derrotar um Almirante da Marinha',
    );
    expect(campanha.historicoNarrativo).toEqual([]);

    const atualizada = atualizarCampanha(
      campanha,
      {
        historicoNarrativo: [
          {
            numero: 1,
            acao: 'Conversar com Luffy.',
            narrativa: 'Luffy respondeu com um sorriso.',
            escolhas: ['Seguir viagem.'],
          },
        ],
      },
      universo,
    );

    expect(atualizada.valido).toBe(true);
    expect(atualizada.campanha.historicoNarrativo[0]).toMatchObject({
      numero: 1,
      acao: 'Conversar com Luffy.',
      narrativa: 'Luffy respondeu com um sorriso.',
    });
  });

  test('cria campanha com cena, missões e memória vazia', () => {
    const personagem = personagemValido();
    const campanha = criarCampanha({ universo, personagem });

    expect(campanha.personagemId).toBe(personagem.id);
    expect(campanha.narrativaAtual.length).toBeGreaterThan(50);
    expect(campanha.missoes.length).toBeGreaterThanOrEqual(1);
    expect(campanha.memoria.totalTurnos).toBe(0);
    expect(campanha.localAtual).toBeTruthy();
    expect(campanha.seed).toBeTruthy();
    expect(campanha.inicio?.seed).toBe(campanha.seed);
  });

  test('atualiza campanha e ignora local inexistente', () => {
    const personagem = personagemValido();
    const campanha = criarCampanha({ universo, personagem });
    const resultado = atualizarCampanha(
      campanha,
      {
        narrativaAtual: 'Uma nova cena começa no cais.',
        escolhasAtuais: ['Olhar o mar.', 'Voltar ao porto.'],
        localAtual: 'ilha-que-nao-existe',
      },
      universo,
    );

    expect(resultado.campanha.narrativaAtual).toBe(
      'Uma nova cena começa no cais.',
    );
    expect(resultado.campanha.localAtual).toBe(campanha.localAtual);
    expect(resultado.avisos.join(' ')).toContain('não existe');
  });
});

describe('combate por turnos', () => {
  test('vence ao reduzir a vida do inimigo a zero', () => {
    const personagem = personagemValido();
    const combateInicial = iniciarCombate(
      {
        personagem,
        inimigo: {
          nome: 'Sombra do Cais',
          vida: 1,
          defesa: 5,
          ataque: 0,
          dano: 1,
        },
      },
      universo,
    );

    const resultado = resolverTurnoCombate({
      combate: combateInicial,
      personagem,
      acao: 'atacar',
      universo,
      rng: () => 0.95,
    });

    expect(resultado.combate.resultado).toBe('vitoria');
    expect(resultado.combate.ativo).toBe(false);
    expect(resultado.combate.inimigo.vida).toBe(0);
    expect(resultado.personagem.vida).toBe(personagem.vida);
  });

  test('aplica dano do inimigo no personagem pelo validador', () => {
    const personagem = personagemValido();
    const combateInicial = iniciarCombate(
      {
        personagem,
        inimigo: {
          nome: 'Brutamontes',
          vida: 80,
          defesa: 25,
          ataque: 10,
          dano: 5,
        },
      },
      universo,
    );

    const resultado = resolverTurnoCombate({
      combate: combateInicial,
      personagem,
      acao: 'atacar',
      universo,
      rng: () => 0.99,
    });

    expect(resultado.personagem.vida).toBeLessThan(personagem.vida);
    expect(resultado.personagem.vida).toBeGreaterThanOrEqual(0);
    expect(resultado.combate.turno).toBe(2);
  });
});
