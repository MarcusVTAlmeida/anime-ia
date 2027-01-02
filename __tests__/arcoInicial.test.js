import {
  LIMITE_MAX_TURNOS_LOCAL,
  LIMITE_MIN_TURNOS_LOCAL,
  limiteTurnosNoLocal,
  montarPrompt,
  montarPromptAbertura,
} from '../src/ai/promptBuilder';
import { obterGanchosArco } from '../src/engine/arcoInicial';
import { criarCampanha, criarPersonagem } from '../src/engine/estado';
import { getUniverso } from '../src/universes';

const AGORA = new Date(Date.UTC(2026, 11, 26, 12, 0, 0));
const IDS = ['onepiece', 'naruto', 'jujutsu', 'dragonball', 'hunterxhunter'];

function personagemDe(universo) {
  return criarPersonagem(
    {
      nome: 'Teste Arco',
      estiloLutaId: universo.config.estilosDeLuta[0].id,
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

function mundoDe(universo, personagem, inicio, campanha) {
  const ponto =
    inicio.pontoDaTimeline || universo.knowledge?.getTimeline?.()[0]?.id;
  const mundo = universo.knowledge?.criarEstadoInicial
    ? universo.knowledge.criarEstadoInicial(ponto, AGORA, {
        seed: campanha.seed,
        poderesIniciais: inicio.poderesIniciais,
      })
    : null;
  if (mundo && campanha.localAtual) {
    mundo.jogador.localAtual = campanha.localAtual;
  }
  return mundo;
}

describe('inícios e etapas como arcos de anime', () => {
  test('todos os universos têm antagonista ativo e ganchos de arco próprios', () => {
    for (const id of IDS) {
      const universo = getUniverso(id);
      const arco = universo.config.arcoInicial;
      expect(arco?.antagonista?.length).toBeGreaterThan(20);
      const ganchos = obterGanchosArco(universo);
      expect(ganchos.length).toBeGreaterThanOrEqual(3);
      for (const gancho of ganchos) {
        expect(gancho.titulo.length).toBeGreaterThan(5);
        expect(gancho.aberturas.length).toBeGreaterThan(0);
        expect(gancho.problemas.length).toBeGreaterThan(0);
        expect(gancho.objetivos.length).toBeGreaterThan(0);
        expect(gancho.escolhas.length).toBeGreaterThanOrEqual(3);
        expect(gancho.vinculos.length).toBeGreaterThanOrEqual(3);
      }
      const textos = ganchos
        .flatMap(gancho => [
          gancho.titulo,
          ...gancho.aberturas,
          ...gancho.problemas,
          ...gancho.objetivos,
        ])
        .join(' ');
      expect(textos.length).toBeGreaterThan(400);
    }
  });

  test('o início procedural novo usa os ganchos de arco em vez dos templates genéricos', () => {
    for (const id of IDS) {
      const universo = getUniverso(id);
      const ganchos = obterGanchosArco(universo);
      const ids = ganchos.map(gancho => gancho.id);
      const personagem = personagemDe(universo);

      for (let k = 0; k < 8; k += 1) {
        const inicio = universo.knowledge.criarInicioCampanha({
          universo,
          personagem,
          seed: `arco-${id}-${k}`,
          agora: AGORA,
        });
        expect(ids).toContain(inicio.situacao);
        expect(inicio.situacaoTitulo).toBe(
          ganchos.find(gancho => gancho.id === inicio.situacao).titulo,
        );
        expect(inicio.abertura.length).toBeGreaterThan(80);
        expect(inicio.problemaInicial.length).toBeGreaterThan(20);
        expect(inicio.objetivoImediato.length).toBeGreaterThan(20);
      }
    }
  });

  test('prompt de turno e abertura carregam viagem, aliados, antagonista e clímax jogável', () => {
    for (const id of IDS) {
      const universo = getUniverso(id);
      const personagem = personagemDe(universo);
      const inicio = universo.knowledge.criarInicioCampanha({
        universo,
        personagem,
        seed: `prompt-arco-${id}`,
        agora: AGORA,
      });
      const campanha = criarCampanha({ universo, personagem, inicio });
      const mundo = mundoDe(universo, personagem, inicio, campanha);

      const prompt = montarPrompt({
        universo,
        personagem,
        memoria: campanha.memoria,
        acao: 'Seguir viagem.',
        localAtual: campanha.localAtual,
        missoes: campanha.missoes,
        mundo,
        campanha,
      });

      expect(prompt).toContain('ARCO DE ANIME');
      expect(prompt).toContain('VIAGEM E RITMO');
      expect(prompt).toContain('INVESTIGAÇÃO CURTA');
      expect(prompt).toContain('TRIPULAÇÃO E ALIADOS');
      expect(prompt).toContain('ANTAGONISTA ATIVO');
      expect(prompt).toContain('CLÍMAX JOGÁVEL');
      expect(prompt).toContain('"objetivoConcluido": true');
      expect(prompt.length).toBeLessThanOrEqual(30000);

      const abertura = montarPromptAbertura({
        universo,
        personagem,
        campanha,
        mundo,
      });
      expect(abertura).toContain('primeiro capítulo de um arco de anime');
      expect(abertura).toContain('antagonista/força ativa');
      expect(abertura).toContain('chamado concreto para viajar');
      expect(abertura.length).toBeLessThanOrEqual(30000);
    }
  });

  test('alerta de ritmo aparece após turnos no mesmo local e exige virada sem teletransporte', () => {
    const universo = getUniverso('onepiece');
    const personagem = personagemDe(universo);
    const inicio = universo.knowledge.criarInicioCampanha({
      universo,
      personagem,
      seed: 'ritmo-local',
      agora: AGORA,
    });
    const campanha = criarCampanha({ universo, personagem, inicio });
    const mundo = mundoDe(universo, personagem, inicio, campanha);
    const local = mundo?.jogador?.localAtual || campanha.localAtual;
    const criarDiario = quantidade =>
      Array.from({ length: quantidade }, (_, indice) => ({
        ordem: indice + 1,
        tipo: 'investigacao',
        resumo: `Evento local ${indice + 1}`,
        personagens: [],
        local,
        em: new Date(AGORA).toISOString(),
      }));

    const semAlerta = montarPrompt({
      universo,
      personagem,
      memoria: campanha.memoria,
      acao: 'Seguir viagem.',
      localAtual: local,
      missoes: campanha.missoes,
      mundo,
      campanha: { ...campanha, diario: criarDiario(1) },
    });
    expect(semAlerta).not.toContain('VIRADA DE CENA OBRIGATÓRIA');

    const comAlerta = montarPrompt({
      universo,
      personagem,
      memoria: campanha.memoria,
      acao: 'Seguir viagem.',
      localAtual: local,
      missoes: campanha.missoes,
      mundo,
      campanha: { ...campanha, diario: criarDiario(5) },
    });
    expect(comAlerta).toContain('VIRADA DE CENA OBRIGATÓRIA');
    expect(comAlerta).toContain('respeite a escolha');
    expect(comAlerta).not.toContain('mude de local neste turno');
    expect(comAlerta).toMatch(/5 turnos em/);
    expect(comAlerta).toContain('Aliados que acompanham o protagonista');
    expect(comAlerta).toContain('frente a frente');
    expect(comAlerta.length).toBeLessThanOrEqual(30000);
  });

  test('limite de turnos por local é sorteado entre 2 e 5 e estável na mesma estadia', () => {
    const diarioDe = (quantidade, local = 'foosha-village') =>
      Array.from({ length: quantidade }, (_, indice) => ({
        ordem: indice + 1,
        tipo: 'social',
        resumo: `Evento ${indice + 1}`,
        personagens: [],
        local,
        em: new Date(AGORA + indice * 60000).toISOString(),
      }));

    const limites = new Set();
    for (let indice = 0; indice < 40; indice += 1) {
      const limite = limiteTurnosNoLocal({
        seed: `seed-${indice}`,
        localId: 'foosha-village',
        diario: diarioDe(3),
      });
      expect(limite).toBeGreaterThanOrEqual(LIMITE_MIN_TURNOS_LOCAL);
      expect(limite).toBeLessThanOrEqual(LIMITE_MAX_TURNOS_LOCAL);
      limites.add(limite);
    }
    expect(limites.size).toBeGreaterThanOrEqual(2);

    const mesmaEstadia = [2, 3, 4, 5].map(quantidade =>
      limiteTurnosNoLocal({
        seed: 'seed-estavel',
        localId: 'foosha-village',
        diario: diarioDe(quantidade),
      }),
    );
    expect(new Set(mesmaEstadia).size).toBe(1);

    const outraEstadia = [
      ...diarioDe(3, 'foosha-village'),
      ...diarioDe(2, 'gecko-islands'),
      ...diarioDe(1, 'foosha-village'),
    ];
    const limiteDepois = limiteTurnosNoLocal({
      seed: 'seed-estavel',
      localId: 'foosha-village',
      diario: outraEstadia,
    });
    expect(limiteDepois).toBeGreaterThanOrEqual(LIMITE_MIN_TURNOS_LOCAL);
    expect(limiteDepois).toBeLessThanOrEqual(LIMITE_MAX_TURNOS_LOCAL);
  });
});
