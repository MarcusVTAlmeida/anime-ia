import { ErroIA, gerarTurno, validarRespostaIA } from '../src/ai/aiClient';
import { criarMemoria, registrarTurno } from '../src/ai/memory';
import { montarPrompt } from '../src/ai/promptBuilder';
import { criarPersonagem } from '../src/engine/estado';
import { getUniverso } from '../src/universes';

const universo = getUniverso('onepiece');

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

describe('memória narrativa', () => {
  test('guarda os últimos turnos e resume a cada 10', () => {
    let memoria = criarMemoria();

    for (let turno = 1; turno <= 9; turno += 1) {
      memoria = registrarTurno(memoria, {
        acao: `ação ${turno}`,
        narrativa: `narrativa ${turno}`,
      });
    }

    expect(memoria.totalTurnos).toBe(9);
    expect(memoria.resumo).toBe('');

    memoria = registrarTurno(memoria, {
      acao: 'ação 10',
      narrativa: 'narrativa 10',
    });

    expect(memoria.totalTurnos).toBe(10);
    expect(memoria.resumo).toContain('Turnos 1-10');
    expect(memoria.turnos.length).toBeLessThanOrEqual(10);
  });
});

describe('prompt builder', () => {
  test('inclui universo, ficha, resumo e ação', () => {
    let memoria = criarMemoria();
    for (let turno = 1; turno <= 10; turno += 1) {
      memoria = registrarTurno(memoria, {
        acao: `ação ${turno}`,
        narrativa: `narrativa ${turno}`,
      });
    }

    const prompt = montarPrompt({
      universo,
      personagem: personagem(),
      memoria,
      acao: 'Examinar o sino do porto.',
      localAtual: 'porto-brisa-cadente',
      missoes: universo.config.missoesIniciais,
    });

    expect(prompt).toContain(universo.config.nome);
    expect(prompt).toContain('Rina Maré-Baixa');
    expect(prompt).toContain('Turnos 1-10');
    expect(prompt).toContain('Examinar o sino do porto.');
    expect(prompt).toContain('Formato exato');
    expect(prompt).toContain('Capitã Mara');
  });

  test('exige um universo configurado', () => {
    expect(() => montarPrompt({ personagem: personagem() })).toThrow();
  });
});

describe('validação e resposta simulada da IA', () => {
  test('limita valores absurdos e normaliza escolhas', () => {
    const resposta = validarRespostaIA(
      {
        narrativa: 'Uma cena curta.',
        escolhas: [],
        mudancas: {
          vida: 9999,
          itens: ['A', 'B', 'C', 'D'],
        },
      },
      { limiteVida: 20, limiteItens: 3 },
    );

    expect(resposta.mudancas.vida).toBe(20);
    expect(resposta.mudancas.itens).toHaveLength(3);
    expect(resposta.escolhas.length).toBeGreaterThan(0);
  });

  test('aceita JSON dentro de bloco markdown', () => {
    const resposta = validarRespostaIA(
      '```json\n{"narrativa":"Cais coberto de névoa.","escolhas":["Avançar"],"mudancas":{"vida":-2,"itens":[]}}\n```',
    );

    expect(resposta.narrativa).toBe('Cais coberto de névoa.');
    expect(resposta.mudancas.vida).toBe(-2);
  });

  test('rejeita resposta sem narrativa', () => {
    expect(() =>
      validarRespostaIA({ escolhas: ['seguir'], mudancas: {} }),
    ).toThrow(ErroIA);
  });

  test('gera turno simulado completo pelo ponto único de IA', async () => {
    const p = personagem();
    const resposta = await gerarTurno({
      universoId: 'onepiece',
      prompt: 'prompt de teste',
      limites: universo.config.limites,
      contexto: {
        universo,
        personagem: p,
        memoria: criarMemoria(),
        acao: 'Conversar com o Velho Brás sobre o sabre.',
        localAtual: 'porto-brisa-cadente',
      },
    });

    expect(typeof resposta.narrativa).toBe('string');
    expect(resposta.narrativa.length).toBeGreaterThan(20);
    expect(Array.isArray(resposta.escolhas)).toBe(true);
    expect(resposta.escolhas.length).toBeGreaterThan(0);
    expect(resposta.mudancas.vida).toBeGreaterThanOrEqual(-20);
    expect(resposta.mudancas.vida).toBeLessThanOrEqual(20);
    expect(resposta.mudancas.itens.length).toBeLessThanOrEqual(3);
    expect(resposta.mundo).toBeTruthy();
    expect(typeof resposta.mundo).toBe('object');
  });
});
