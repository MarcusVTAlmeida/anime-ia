import { montarPrompt, montarPromptAbertura } from '../src/ai/promptBuilder';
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
      expect(prompt).toContain('Local x objetivo');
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

  test('viagem depende do contexto e não existe prazo de turnos para sair do local', () => {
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
    const diario = Array.from({ length: 8 }, (_, indice) => ({
      ordem: indice + 1,
      tipo: indice % 2 === 0 ? 'investigacao' : 'social',
      resumo: `Evento local ${indice + 1}`,
      personagens: [],
      local,
      em: new Date(AGORA + indice * 60000).toISOString(),
    }));

    const prompt = montarPrompt({
      universo,
      personagem,
      memoria: campanha.memoria,
      acao: 'Treinar mais um dia na vila.',
      localAtual: local,
      missoes: campanha.missoes,
      mundo,
      campanha: { ...campanha, diario },
    });

    expect(prompt).toContain('VIAGEM E RITMO (CONTEXTO)');
    expect(prompt).toContain('Não há prazo nem contagem de turnos para sair');
    expect(prompt).toContain('avise antes');
    expect(prompt).toContain('respeite a escolha');
    expect(prompt).toContain('Local x objetivo');
    expect(prompt).toContain('objetivoConcluido');
    expect(prompt).toContain('Se não permitir');
    expect(prompt).not.toContain('VIRADA DE CENA OBRIGATÓRIA');
    expect(prompt).not.toContain('limite sorteado');
    expect(prompt).toContain('Aliados que acompanham o protagonista');
    expect(prompt).toContain('frente a frente');
    expect(prompt.length).toBeLessThanOrEqual(30000);
  });

  test('prompt mostra onde cumprir a etapa e bloqueia conclusao no local errado', () => {
    const universo = getUniverso('onepiece');
    const personagem = personagemDe(universo);
    const inicio = universo.knowledge.criarInicioCampanha({
      universo,
      personagem,
      seed: 'objetivo-local-prompt',
      agora: AGORA,
    });
    const base = criarCampanha({ universo, personagem, inicio });
    const mundo = mundoDe(universo, personagem, inicio, base);
    mundo.jogador.localAtual = 'foosha-village';
    const campanhaFinal = {
      ...base,
      inicio: { ...base.inicio, localId: 'foosha-village' },
      objetivoEtapa: 3,
      objetivoTurnosSemAvanco: 11,
      objetivoUltimoMarco: 'Etapa anterior.',
    };
    const noErrado = montarPrompt({
      universo,
      personagem,
      memoria: campanhaFinal.memoria,
      acao: 'Esperar na praia.',
      localAtual: 'foosha-village',
      missoes: campanhaFinal.missoes,
      mundo,
      campanha: campanhaFinal,
    });
    expect(noErrado).toContain('Onde cumprir a etapa:');
    expect(noErrado).toContain('Em Laugh Tale');
    expect(noErrado).toContain('NÃO PERMITE ESTA ETAPA');
    expect(noErrado).toMatch(
      /CRÍTICO \(parado há 11 turnos\): a etapa atual/,
    );
    expect(noErrado).toContain('convergir para a viagem');
    expect(noErrado.length).toBeLessThanOrEqual(30000);

    mundo.jogador.localAtual = 'laugh-tale';
    const noCerto = montarPrompt({
      universo,
      personagem,
      memoria: campanhaFinal.memoria,
      acao: 'Entrar em Laugh Tale.',
      localAtual: 'laugh-tale',
      missoes: campanhaFinal.missoes,
      mundo,
      campanha: campanhaFinal,
    });
    expect(noCerto).toContain('Onde cumprir a etapa:');
    expect(noCerto).not.toContain('NÃO PERMITE ESTA ETAPA');
    expect(noCerto).not.toContain('convergir para a viagem');
    expect(noCerto.length).toBeLessThanOrEqual(30000);
  });
});
