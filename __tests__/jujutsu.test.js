import AsyncStorage from '@react-native-async-storage/async-storage';
import { getUniverso, listarUniversos } from '../src/universes';
import { obterTermosUniverso } from '../src/universes/termos';
import {
  criarCampanha,
  criarMemoria,
  criarPersonagem,
} from '../src/engine/estado';
import { validarMundo } from '../src/engine/worldRules';
import { montarPrompt, montarPromptAbertura } from '../src/ai/promptBuilder';
import { criarAventuraSimples } from '../src/services/modoJogo';
import { criarDesafioSemanal } from '../src/services/desafioSemanal';
import { traduzirLivre } from '../src/i18n';

const jujutsu = getUniverso('jujutsu');
const onepiece = getUniverso('onepiece');
const ATRIBUTOS = {
  forca: 5,
  agilidade: 5,
  resistencia: 5,
  percepcao: 5,
  carisma: 5,
};

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('universo Jujutsu Kaisen', () => {
  test('está registrado com a base importada da API e termos próprios', () => {
    expect(listarUniversos().map(item => item.id)).toEqual([
      'onepiece',
      'jujutsu',
      'naruto',
      'dragonball',
      'hunterxhunter',
    ]);
    expect(jujutsu.config.nome).toBe('Jujutsu Kaisen');
    expect(obterTermosUniverso(jujutsu)).toMatchObject({
      fruta: 'Técnica',
      frutaLongo: 'Técnica Amaldiçoada',
      haki: 'Energia Amaldiçoada',
      moeda: 'Ienes',
      grupo: 'equipe',
      inimigoPadrao: 'Espírito Amaldiçoado',
    });
    expect(jujutsu.knowledge.getPersonagens().length).toBe(283);
    expect(jujutsu.knowledge.getIlhas().length).toBe(51);
    expect(jujutsu.knowledge.getFrutas().length).toBe(187);
    expect(jujutsu.knowledge.getFerramentas().length).toBe(42);
    expect(jujutsu.knowledge.getTimeline()).toHaveLength(4);
    expect(jujutsu.knowledge.getNPC('yuji-itadori').nome).toBe('Yuji Itadori');
    expect(
      jujutsu.knowledge.getFruta('limitless').nome,
    ).toBe('Limitless');
    expect(
      jujutsu.knowledge.getIsland('tokyo-jujutsu-high').nome,
    ).toBe('Tokyo Jujutsu High');
  });

  test('cada estilo de luta cria personagem com kit e arma próprios', () => {
    const estilos = jujutsu.config.estilosDeLuta;
    const kits = estilos.map(estilo => {
      const personagem = criarPersonagem(
        {
          nome: `Aluno ${estilo.id}`,
          estiloLutaId: estilo.id,
          atributos: ATRIBUTOS,
        },
        jujutsu,
      );
      expect(personagem.universoId).toBe('jujutsu');
      expect(personagem.inventario).toContain(estilo.armaInicial);
      expect(personagem.inventario.length).toBe(4);
      expect(personagem.nomeMoeda).toBe('Ienes');
      return [...personagem.inventario].sort().join('|');
    });
    expect(new Set(kits).size).toBe(estilos.length);
  });

  test('cria campanha, mundo e desafio semanal com a timeline da base', () => {
    const personagem = criarPersonagem(
      {
        nome: 'Aluno Teste',
        estiloLutaId: 'punho-amaldicoado',
        atributos: ATRIBUTOS,
      },
      jujutsu,
    );
    const campanha = criarCampanha({
      universo: jujutsu,
      personagem,
      agora: new Date('2026-12-19T12:00:00Z').getTime(),
    });
    expect(campanha.universoId).toBe('jujutsu');
    expect(campanha.narrativaAtual.length).toBeGreaterThan(30);
    expect(campanha.inicio.localId).toBeTruthy();

    const mundo = jujutsu.knowledge.criarEstadoInicial(
      campanha.inicio.pontoDaTimeline || 'inicio',
      Date.now(),
      {
        seed: campanha.seed,
        poderesIniciais: campanha.inicio.poderesIniciais,
      },
    );
    expect(Object.keys(mundo.personagens).length).toBe(283);
    expect(Object.keys(mundo.frutas).length).toBe(187);
    if (campanha.inicio.poderesIniciais?.fruta) {
      expect(
        mundo.frutas[campanha.inicio.poderesIniciais.fruta].dono,
      ).toBe('jogador');
    }

    const inicio = criarEstadoInicialJujutsu('inicio');
    expect(inicio.personagens['satoru-gojo'].vivo).toBe(true);
    expect(inicio.personagens['satoru-gojo'].local).toBe('tokyo-jujutsu-high');
    expect(inicio.personagens['yuji-itadori'].vivo).toBe(true);

    const shibuya = criarEstadoInicialJujutsu('incidente-shibuya');
    expect(shibuya.personagens['satoru-gojo'].vivo).toBe(true);
    expect(shibuya.personagens['satoru-gojo'].local).toBeNull();
    expect(shibuya.personagens['kento-nanami'].vivo).toBe(false);
    expect(shibuya.personagens['yuji-itadori'].local).toBe('shibuya-station');

    const desafio = criarDesafioSemanal(jujutsu, '2026-W51');
    expect(desafio).toBeTruthy();
    expect(desafio.inicio.localId).toBeTruthy();
    expect(desafio.inicio.abertura.length).toBeGreaterThan(20);
  });

  test('modo Simples cria protagonista no universo Jujutsu', async () => {
    const resultado = await criarAventuraSimples({
      universo: jujutsu,
      universoId: 'jujutsu',
    });
    expect(resultado.personagem.universoId).toBe('jujutsu');
    expect(resultado.personagem.nome).toBe('Protagonista');
    expect(resultado.personagem.nomeMoeda).toBe('Ienes');
    expect(resultado.campanha.universoId).toBe('jujutsu');
    expect(resultado.campanha.inicio.localId).toBeTruthy();
    expect(resultado.campanha.inicio.abertura.length).toBeGreaterThan(20);

    const nomeado = await criarAventuraSimples({
      universo: jujutsu,
      universoId: 'jujutsu',
      nome: '  Yuki Kurosawa  ',
    });
    expect(nomeado.personagem.nome).toBe('Yuki Kurosawa');
    expect(nomeado.personagem.universoId).toBe('jujutsu');
    expect(nomeado.personagem.id).not.toBe(resultado.personagem.id);
  });

  test('validador de mundo aceita Jujutsu e isola One Piece', () => {
    const personagem = criarPersonagem(
      {
        nome: 'Aluno Teste',
        estiloLutaId: 'passos-sombra',
        atributos: ATRIBUTOS,
      },
      jujutsu,
    );
    const mundo = jujutsu.knowledge.criarEstadoInicial(
      'inicio',
      Date.now(),
      { seed: 'teste-jujutsu' },
    );
    const opcoes = {
      universo: jujutsu,
      acao: 'Ir até Shibuya e encarar um espírito amaldiçoado.',
      personagem,
      locaisValidos: jujutsu.locais.map(local => local.id),
      locais: jujutsu.locais,
      npcs: jujutsu.npcs,
    };

    const resultado = validarMundo(
      mundo,
      {
        npcs: [
          {
            id: 'yuji-itadori',
            hostil: true,
            hostilMotivo: 'Confundiu o jogador com um inimigo.',
          },
        ],
        evento:
          'O jogador encarou Yuji Itadori na Escola de Tóquio.',
        eventoTipo: 'social',
        eventoPersonagens: ['yuji-itadori'],
      },
      opcoes,
    );
    expect(resultado.violacoesGraves).toEqual([]);
    expect(resultado.valido).toBe(true);
    expect(resultado.mundo.jogador.localAtual).toBe('tokyo-jujutsu-high');
    expect(resultado.mundo.personagens['yuji-itadori'].hostil).toBe(true);

    const nomesConhecidos = new Set();
    for (const tecnica of ['limitless', 'ten-shadows-technique', 'boogie-woogie']) {
      const dono = resultado.mundo.frutas[tecnica]?.dono;
      nomesConhecidos.add(dono);
    }
    expect(nomesConhecidos.has('satoru-gojo')).toBe(true);
    expect(nomesConhecidos.has('megumi-fushiguro')).toBe(true);
    expect(nomesConhecidos.has('aoi-todo')).toBe(true);
    expect(resultado.mundo.frutas['straw-doll-technique'].dono).toBe(
      'nobara-kugisaki',
    );

    const isolado = validarMundo(
      mundo,
      { npcs: [{ id: 'monkey-d-luffy', hostil: true }] },
      opcoes,
    );
    expect(isolado.valido).toBe(false);
    expect(isolado.violacoesGraves.length).toBeGreaterThan(0);

    const luffyNoMundo = validarMundo(
      { ...mundo, universoId: 'onepiece' },
      { npcs: [{ id: 'monkey-d-luffy', hostil: true }] },
      {
        ...opcoes,
        universo: onepiece,
      },
    );
    expect(luffyNoMundo.violacoesGraves).toEqual([]);
  });

  test('prompts de turno e abertura respeitam o limite de 30.000 caracteres', () => {
    const personagem = criarPersonagem(
      {
        nome: 'Aluno Teste',
        estiloLutaId: 'voz-do-feiticeiro',
        atributos: ATRIBUTOS,
      },
      jujutsu,
    );
    const campanha = criarCampanha({ universo: jujutsu, personagem });
    const mundo = jujutsu.knowledge.criarEstadoInicial(
      'inicio',
      Date.now(),
      { seed: campanha.seed },
    );

    const prompt = montarPrompt({
      universo: jujutsu,
      personagem,
      memoria: criarMemoria(),
      acao: 'Conversar com Gojo sobre a missão.',
      localAtual: 'tokyo-jujutsu-high',
      missoes: campanha.missoes,
      mundo,
      campanha,
    });
    expect(prompt.length).toBeLessThanOrEqual(30000);
    expect(prompt).toContain('Jujutsu Kaisen');
    expect(prompt).not.toMatch(/One Piece|Akuma no Mi|Laugh Tale|Belly/i);

    for (const seed of ['a', 'b', 'c', 'd', 'e']) {
      const campanhaSeed = criarCampanha({
        universo: jujutsu,
        personagem,
        inicio: jujutsu.knowledge.criarInicioCampanha({
          universo: jujutsu,
          personagem,
          seed,
        }),
      });
      const mundoSeed = jujutsu.knowledge.criarEstadoInicial(
        campanhaSeed.inicio.pontoDaTimeline || 'inicio',
        Date.now(),
        { seed },
      );
      mundoSeed.jogador.localAtual = campanhaSeed.inicio.localId;
      const abertura = montarPromptAbertura({
        universo: jujutsu,
        personagem,
        campanha: campanhaSeed,
        mundo: mundoSeed,
      });
      expect(abertura.length).toBeLessThanOrEqual(30000);
      expect(abertura).toContain('Jujutsu Kaisen');
      expect(abertura).toContain('NPCS CONFIRMADOS NA CENA');
      expect(abertura).not.toMatch(/One Piece|Akuma no Mi|Laugh Tale|Belly/i);
    }
  });

  test('conteúdo do universo tem tradução em inglês e espanhol', () => {
    expect(traduzirLivre('en', 'Feiticeiros e Maldições')).toBe(
      'Sorcerers and Curses',
    );
    expect(traduzirLivre('es', 'Técnica Amaldiçoada')).toBe('Técnica Maldita');
    expect(traduzirLivre('pt', 'Técnica Amaldiçoada')).toBe(
      'Técnica Amaldiçoada',
    );
  });
});

function criarEstadoInicialJujutsu(ponto) {
  return jujutsu.knowledge.criarEstadoInicial(ponto, Date.now(), {
    seed: `seed-${ponto}`,
  });
}

describe('nascimento e origem em Jujutsu Kaisen', () => {
  const personagemBase = criarPersonagem(
    {
      nome: 'Aluno Nascimento',
      estiloLutaId: 'punho-amaldicoado',
      atributos: ATRIBUTOS,
    },
    jujutsu,
  );
  let cacheNascimentos = null;

  function nascimentosPorSeed() {
    if (cacheNascimentos) {
      return cacheNascimentos;
    }
    const lista = [];
    for (let i = 0; i < 320; i += 1) {
      const seed = `nasc-${i}`;
      const inicio = jujutsu.knowledge.criarInicioCampanha({
        universo: jujutsu,
        personagem: personagemBase,
        seed,
      });
      if (inicio?.poderesIniciais) {
        lista.push({
          seed,
          poderes: inicio.poderesIniciais,
          inicio,
        });
      }
    }
    cacheNascimentos = lista;
    return lista;
  }

  test('distribui origens, Restrição Celestial sem energia, maldição e Seis Olhos', () => {
    const lista = nascimentosPorSeed();
    const origens = new Set(lista.map(item => item.poderes.origemId));
    expect(origens.has('humano')).toBe(true);
    expect(origens.has('espirito-amaldicoado')).toBe(true);
    expect(origens.has('restricao-corpo')).toBe(true);
    expect(origens.has('restricao-energia')).toBe(true);
    expect(origens.has('hibrido')).toBe(true);
    expect(origens.has('corpo-amaldicoado')).toBe(true);

    const semEnergia = lista.filter(
      item => item.poderes.podeUsarEnergia === false,
    );
    expect(semEnergia.length).toBeGreaterThan(0);
    semEnergia.forEach(item => {
      expect(item.poderes.origemId).toBe('restricao-corpo');
      expect(item.poderes.fruta).toBeNull();
      expect(item.poderes.haki).toEqual({
        observacao: 0,
        armamento: 0,
        rei: 0,
      });
    });

    const seisOlhos = lista.filter(item =>
      (item.poderes.tracos || []).some(traco => traco.id === 'seis-olhos'),
    );
    expect(seisOlhos.length).toBeGreaterThan(0);
    seisOlhos.forEach(item => {
      expect(item.poderes.origemId).toBe('humano');
      expect(item.poderes.fruta).toBe('limitless');
    });

    const maldicao = lista.find(
      item => item.poderes.origemId === 'espirito-amaldicoado',
    );
    expect(maldicao.poderes.podeUsarEnergia).toBe(true);
    expect(maldicao.poderes.fruta).toBeTruthy();
    expect(maldicao.poderes.haki.observacao).toBeGreaterThanOrEqual(1);
  });

  test('Restrição Celestial sem energia bloqueia técnicas e energia no estado e no validador', () => {
    const lista = nascimentosPorSeed();
    const escolhido = lista.find(
      item => item.poderes.podeUsarEnergia === false,
    );
    expect(escolhido).toBeTruthy();
    const campanha = criarCampanha({
      universo: jujutsu,
      personagem: personagemBase,
      inicio: escolhido.inicio,
    });
    const mundo = jujutsu.knowledge.criarEstadoInicial(
      campanha.inicio.pontoDaTimeline || 'inicio',
      Date.now(),
      {
        seed: escolhido.seed,
        poderesIniciais: campanha.inicio.poderesIniciais,
      },
    );
    expect(mundo.jogador.origemId).toBe('restricao-corpo');
    expect(mundo.jogador.origemNome).toBe('Restrição Celestial — Corpo');
    expect(mundo.jogador.podeUsarEnergia).toBe(false);
    expect(mundo.jogador.fruta).toBeNull();
    expect(mundo.jogador.haki).toEqual({
      observacao: 0,
      armamento: 0,
      rei: 0,
    });

    const resultado = validarMundo(
      mundo,
      {
        frutaComida: 'sugar-manipulation',
        haki: { observacao: 2, armamento: 1 },
      },
      {
        universo: jujutsu,
        acao: 'Tentar usar uma técnica e reforçar o corpo.',
        personagem: personagemBase,
        locaisValidos: jujutsu.locais.map(local => local.id),
        locais: jujutsu.locais,
        npcs: jujutsu.npcs,
      },
    );
    expect(resultado.mundo.jogador.fruta).toBeNull();
    expect(resultado.mundo.jogador.haki).toEqual({
      observacao: 0,
      armamento: 0,
      rei: 0,
    });
    expect(resultado.violacoesGraves.length).toBeGreaterThan(0);
    expect(resultado.avisos.join(' ')).toMatch(
      /n.o pode usar energia amaldi.oada/i,
    );

    const prompt = montarPrompt({
      universo: jujutsu,
      personagem: personagemBase,
      memoria: criarMemoria(),
      acao: 'Observar a escola.',
      localAtual: 'tokyo-jujutsu-high',
      missoes: campanha.missoes,
      mundo,
      campanha,
    });
    expect(prompt.length).toBeLessThanOrEqual(30000);
    expect(prompt).toContain('Restrição Celestial — Corpo');
    expect(prompt).toMatch(/N.O pode usar energia amaldi.oada/i);
  });

  test('Seis Olhos vem com Limitless e aparece no prompt e no mundo', () => {
    const lista = nascimentosPorSeed();
    const escolhido = lista.find(item =>
      (item.poderes.tracos || []).some(traco => traco.id === 'seis-olhos'),
    );
    expect(escolhido).toBeTruthy();
    const campanha = criarCampanha({
      universo: jujutsu,
      personagem: personagemBase,
      inicio: escolhido.inicio,
    });
    const mundo = jujutsu.knowledge.criarEstadoInicial(
      campanha.inicio.pontoDaTimeline || 'inicio',
      Date.now(),
      {
        seed: escolhido.seed,
        poderesIniciais: campanha.inicio.poderesIniciais,
      },
    );
    expect(mundo.jogador.origemId).toBe('humano');
    expect(mundo.jogador.fruta).toBe('limitless');
    expect(mundo.frutas.limitless.dono).toBe('jogador');
    expect(mundo.jogador.tracos[0].id).toBe('seis-olhos');

    const prompt = montarPrompt({
      universo: jujutsu,
      personagem: personagemBase,
      memoria: criarMemoria(),
      acao: 'Usar os Seis Olhos para observar a escola.',
      localAtual: 'tokyo-jujutsu-high',
      missoes: campanha.missoes,
      mundo,
      campanha,
    });
    expect(prompt).toContain('Seis Olhos');
    expect(prompt).toContain('Origem: Feiticeiro humano');
    expect(prompt).toContain('Limitless');
  });

  test('traduz os nomes das origens e traços raros', () => {
    expect(traduzirLivre('en', 'Seis Olhos')).toBe('Six Eyes');
    expect(traduzirLivre('es', 'Feiticeiro humano')).toBe('Hechicero humano');
    expect(traduzirLivre('en', 'Restrição Celestial — Corpo')).toBe(
      'Heavenly Restriction — Body',
    );
  });
});
