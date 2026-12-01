import {
  criarMemoria,
  obterContextoMemoria,
  registrarAcontecimentos,
  registrarTurno,
} from '../src/ai/memory';
import {
  montarPrompt,
  montarPromptAbertura,
} from '../src/ai/promptBuilder';
import {
  atualizarCampanha,
  criarCampanha,
  criarPersonagem,
  normalizarMemoria,
} from '../src/engine/estado';
import { criarEstadoInicial } from '../src/universes/onepiece/knowledge';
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

describe('memória persistente da campanha', () => {
  test('registra fatos e decisões validados sem alterar o histórico original', () => {
    let memoria = criarMemoria();
    for (let turno = 1; turno <= 5; turno += 1) {
      memoria = registrarTurno(memoria, {
        acao: `ação ${turno}`,
        narrativa: `narrativa ${turno}`,
      });
    }

    const historicoAntes = JSON.parse(JSON.stringify(memoria));

    const atualizada = registrarAcontecimentos(memoria, {
      acao: 'Enfrentar Luffy no cais.',
      evento: {
        tipo: 'conflito',
        resumo: 'Luffy passou a tratar o jogador como rival.',
      },
      alteracoes: {
        npcs: [{ id: 'monkey-d-luffy', hostil: true }],
        localAtual: true,
        frutaComida: true,
        segredoRevelado: 'one-piece-campanha',
      },
      personagens: {
        'monkey-d-luffy': {
          hostilMotivo: 'O jogador o desafiou diante da vila.',
        },
      },
      nomesPersonagens: { 'monkey-d-luffy': 'Monkey D. Luffy' },
      nomeLocal: 'Foosha Village',
      frutaNome: 'Gomu Gomu no Mi',
      segredoTitulo: 'A promessa de Joy Boy',
    });

    expect(memoria).toEqual(historicoAntes);
    expect(atualizada.fatos.join(' ')).toContain('Monkey D. Luffy');
    expect(atualizada.fatos.join(' ')).toContain('Foosha Village');
    expect(atualizada.fatos.join(' ')).toContain('Gomu Gomu no Mi');
    expect(atualizada.fatos.join(' ')).toContain('A promessa de Joy Boy');
    expect(atualizada.decisoes).toContainEqual(
      expect.stringContaining('T5: Enfrentar Luffy no cais.'),
    );
    expect(atualizada.decisoes).toContainEqual(
      expect.stringContaining('Luffy passou a tratar o jogador como rival.'),
    );

    const repetida = registrarAcontecimentos(atualizada, {
      acao: 'Enfrentar Luffy no cais.',
      evento: {
        tipo: 'conflito',
        resumo: 'Luffy passou a tratar o jogador como rival.',
      },
      alteracoes: {
        npcs: [{ id: 'monkey-d-luffy', hostil: true }],
        localAtual: true,
        frutaComida: true,
        segredoRevelado: 'one-piece-campanha',
      },
      personagens: {
        'monkey-d-luffy': {
          hostilMotivo: 'O jogador o desafiou diante da vila.',
        },
      },
      nomesPersonagens: { 'monkey-d-luffy': 'Monkey D. Luffy' },
      nomeLocal: 'Foosha Village',
      frutaNome: 'Gomu Gomu no Mi',
      segredoTitulo: 'A promessa de Joy Boy',
    });

    expect(repetida.fatos).toHaveLength(atualizada.fatos.length);
    expect(repetida.decisoes).toHaveLength(atualizada.decisoes.length);
  });

  test('normalização e atualização da campanha preservam fatos e decisões', () => {
    const p = personagem();
    const campanha = criarCampanha({ universo, personagem: p });
    const memoria = normalizarMemoria({
      ...campanha.memoria,
      fatos: ['Um fato permanente.', 'Um fato permanente.'],
      decisoes: ['T1: escolha → consequência.'],
    });

    expect(memoria.fatos).toEqual(['Um fato permanente.']);
    expect(memoria.decisoes).toEqual(['T1: escolha → consequência.']);

    const atualizada = atualizarCampanha(
      campanha,
      { memoria },
      universo,
    );

    expect(atualizada.valido).toBe(true);
    expect(atualizada.campanha.memoria.fatos).toContain(
      'Um fato permanente.',
    );
    expect(atualizada.campanha.memoria.decisoes).toContain(
      'T1: escolha → consequência.',
    );
  });

  test('o prompt recebe fatos, escolhas e resumo sem depender do histórico integral', () => {
    const p = personagem();
    const campanha = criarCampanha({ universo, personagem: p });
    const memoria = normalizarMemoria({
      ...campanha.memoria,
      totalTurnos: 12,
      resumo: 'Turnos 1-10: o jogador partiu de Foosha e fez uma promessa.',
      fatos: ['O jogador prometeu voltar a Foosha.'],
      decisoes: ['T11: Ajudar Luffy → Luffy tornou-se aliado.'],
    });

    const prompt = montarPrompt({
      universo,
      personagem: p,
      memoria,
      acao: 'Conversar com Luffy.',
      localAtual: campanha.localAtual,
      missoes: campanha.missoes,
      campanha: {
        ...campanha,
        memoria,
        resumoDaHistoria: 'Resumo recente diferente do acumulado.',
      },
    });

    expect(prompt).toContain('MEMÓRIA PERSISTENTE DA CAMPANHA');
    expect(prompt).toContain('O jogador prometeu voltar a Foosha.');
    expect(prompt).toContain('Ajudar Luffy → Luffy tornou-se aliado.');
    expect(prompt).toContain('RESUMO ACUMULADO');
  });

  test('a abertura usa a base completa de forma compacta e respeita o limite', () => {
    const p = personagem();
    const campanha = criarCampanha({ universo, personagem: p });
    const mundo = criarEstadoInicial('romance-dawn', Date.now());

    const prompt = montarPromptAbertura({
      universo,
      personagem: p,
      campanha,
      mundo,
    });

    expect(prompt).toContain('BASE DE CONHECIMENTO COMPLETA');
    expect(prompt).toContain('Monkey D. Luffy');
    expect(prompt).toContain('Foosha Village');
    expect(prompt).toContain('Gomu Gomu no Mi');
    expect(prompt).toContain('INÍCIO OBRIGATÓRIO');
    expect(prompt).toContain('INSTRUÇÃO DE ABERTURA');
    expect(prompt).toContain('Laugh Tale');
    expect(prompt).toContain('Exército Revolucionário');
    expect(prompt).toContain('Formato exato');
    expect(prompt).toContain('PONTOS DA TIMELINE ATÉ O MOMENTO ATUAL');
    expect(prompt).toContain('NPCS CONFIRMADOS NA CENA');
    expect(prompt.length).toBeLessThanOrEqual(30000);
  });

  test('modo criativo exige dificuldade com caminho possível e etapas próprias', () => {
    const p = personagem();
    const campanha = criarCampanha({
      universo,
      personagem: p,
      modoCriativo: true,
      objetivoCriativo: 'Derrotar um Almirante da Marinha',
    });

    const prompt = montarPrompt({
      universo,
      personagem: p,
      memoria: campanha.memoria,
      acao: 'Treinar antes de enfrentar a Marinha.',
      localAtual: campanha.localAtual,
      missoes: campanha.missoes,
      campanha,
    });

    expect(prompt).toContain('MODO CRIATIVO');
    expect(prompt).toContain('Derrotar um Almirante da Marinha');
    expect(prompt).toContain('nunca impossível');
    expect(prompt).toContain('etapas próprias');
  });

  test('mantém o prompt abaixo do limite sem descartar fatos e decisões prioritários', () => {
    const p = personagem();
    const campanha = criarCampanha({ universo, personagem: p });
    const mundo = criarEstadoInicial('romance-dawn', Date.now());
    mundo.jogador.localAtual = 'foosha-village';

    const ids = universo.knowledge
      .getPersonagens()
      .slice(0, 8)
      .map(item => item.id);

    ids.forEach((id, indice) => {
      mundo.personagens[id] = {
        ...mundo.personagens[id],
        vivo: true,
        local: 'foosha-village',
        memorias: Array.from(
          { length: 12 },
          (_, memoria) =>
            `Memória ${indice}-${memoria}: o jogador fez uma promessa importante e o NPC lembra do conflito.`,
        ),
      };
    });

    let memoria = criarMemoria();
    for (let turno = 1; turno <= 10; turno += 1) {
      memoria = registrarTurno(memoria, {
        acao: `Ação longa do jogador no turno ${turno}. `.repeat(10),
        narrativa: `Narrativa longa do turno ${turno}. `.repeat(35),
      });
    }
    memoria = normalizarMemoria({
      ...memoria,
      fatos: Array.from({ length: 30 }, (_, indice) =>
        `FATO PERMANENTE ${indice + 1}: consequência importante preservada. `
          .repeat(6)
          .slice(0, 280),
      ),
      decisoes: Array.from({ length: 24 }, (_, indice) =>
        `T${indice + 1}: DECISÃO IMPORTANTE ${indice + 1} → consequência duradoura. `
          .repeat(6)
          .slice(0, 320),
      ),
    });

    const prompt = montarPrompt({
      universo,
      personagem: p,
      memoria,
      acao: 'Conversar com os presentes no cais.',
      localAtual: 'foosha-village',
      missoes: campanha.missoes,
      mundo,
      campanha: {
        ...campanha,
        memoria,
        diario: Array.from({ length: 12 }, (_, indice) => ({
          ordem: indice + 1,
          tipo: 'social',
          resumo: `Evento importante ${indice + 1} com consequência registrada.`,
          local: 'foosha-village',
        })),
        resumoDaHistoria: 'Resumo recente da aventura. '.repeat(30),
        historicoAcoes: Array.from(
          { length: 12 },
          (_, indice) => `Ação histórica ${indice + 1}. `.repeat(8),
        ),
        pistas: Array.from(
          { length: 12 },
          (_, indice) => `Pista ${indice + 1} descoberta no cais.`,
        ),
      },
    });

    expect(prompt.length).toBeLessThanOrEqual(30000);
    expect(prompt).toContain('MEMÓRIA PERSISTENTE DA CAMPANHA');
    expect(prompt).toContain('FATO PERMANENTE 1:');
    expect(prompt).toContain('DECISÃO IMPORTANTE 24');
    expect(prompt).toContain('ESCOLHAS E CONSEQUÊNCIAS IMPORTANTES');
    expect(obterContextoMemoria(memoria).totalTurnos).toBe(10);
  });
});
