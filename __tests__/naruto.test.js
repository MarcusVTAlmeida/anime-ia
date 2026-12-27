import AsyncStorage from '@react-native-async-storage/async-storage';
import { getUniverso, listarUniversos } from '../src/universes';
import { obterTermosUniverso } from '../src/universes/termos';
import {
  criarCampanha,
  criarMemoria,
  criarPersonagem,
  validarCampanha,
} from '../src/engine/estado';
import { validarMundo } from '../src/engine/worldRules';
import { montarPrompt, montarPromptAbertura } from '../src/ai/promptBuilder';
import { criarAventuraSimples } from '../src/services/modoJogo';
import { criarDesafioSemanal } from '../src/services/desafioSemanal';
import { traduzirLivre } from '../src/i18n';

const naruto = getUniverso('naruto');
const jujutsu = getUniverso('jujutsu');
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

describe('universo Naruto', () => {
  test('está registrado com a base importada da API e termos próprios', () => {
    expect(listarUniversos().map(item => item.id)).toEqual([
      'onepiece',
      'jujutsu',
      'naruto',
      'dragonball',
      'hunterxhunter',
    ]);
    expect(naruto.config.nome).toBe('Naruto');
    expect(naruto.config.cena).toBe('vila');
    expect(naruto.config.objetivoCentral).toMatch(/Kage/i);
    expect(naruto.config.objetivoCentral).toMatch(/herói, anti-herói ou renegado/i);
    expect(naruto.config.objetivoCentral).toMatch(/Akatsuki/);
    expect(naruto.config.objetivosCriativos).toContain(
      'Tornar-se o Kage do país onde mora',
    );
    expect(naruto.config.objetivosCriativos).toContain(
      'Entrar para a Akatsuki e mudar a organização por dentro',
    );
    expect(obterTermosUniverso(naruto)).toMatchObject({
      fruta: 'Kekkei Genkai',
      frutaLongo: 'Kekkei Genkai',
      haki: 'Chakra',
      moeda: 'Ryō',
      grupo: 'equipe',
      inimigoPadrao: 'Ninja renegado',
      semEnergia: 'Sem aptidão para moldar chakra',
    });
    expect(naruto.knowledge.getPersonagens().length).toBe(245);
    expect(naruto.knowledge.getIlhas().length).toBe(45);
    expect(naruto.knowledge.getFrutas().length).toBe(32);
    expect(naruto.knowledge.getBijus()).toHaveLength(10);
    expect(naruto.knowledge.getTimeline()).toHaveLength(4);
    expect(naruto.knowledge.getNPC('naruto-uzumaki').nome).toBe(
      'Naruto Uzumaki',
    );
    expect(naruto.knowledge.getNPC('nagato').cla).toBe('Uzumaki');
    expect(naruto.knowledge.getNPC('nagato').epiteto).toBe('Pain');
    expect(naruto.knowledge.getNPC('obito-uchiha').epiteto).toBe('Tobi');
    expect(naruto.knowledge.getFruta('sharingan').nome).toBe('Sharingan');
    expect(naruto.knowledge.getFruta('sharingan').elegivelInicial).toBe(false);
    expect(naruto.knowledge.getIsland('konohagakure').nome).toBe(
      'Konohagakure',
    );
    expect(naruto.knowledge.getIsland('konohagakure').regiao).toBe(
      'País do Fogo',
    );
    expect(naruto.knowledge.getBiju('kurama').caudas).toBe(9);
    expect(naruto.knowledge.getPontoDaTimeline('inicio').localInicial).toBe(
      'konohagakure',
    );
  });

  test('cada estilo de luta cria personagem com kit e arma próprios', () => {
    const estilos = naruto.config.estilosDeLuta;
    const kits = estilos.map(estilo => {
      const personagem = criarPersonagem(
        {
          nome: `Ninja ${estilo.id}`,
          estiloLutaId: estilo.id,
          atributos: ATRIBUTOS,
        },
        naruto,
      );
      expect(personagem.universoId).toBe('naruto');
      expect(personagem.inventario).toContain(estilo.armaInicial);
      expect(personagem.inventario.length).toBe(4);
      expect(personagem.nomeMoeda).toBe('Ryō');
      return [...personagem.inventario].sort().join('|');
    });
    expect(new Set(kits).size).toBe(estilos.length);
  });

  test('cria campanha, mundo e desafio semanal com a timeline da base', () => {
    const personagem = criarPersonagem(
      {
        nome: 'Ninja Teste',
        estiloLutaId: 'punho-da-folha',
        atributos: ATRIBUTOS,
      },
      naruto,
    );
    const campanha = criarCampanha({
      universo: naruto,
      personagem,
      agora: new Date('2026-12-21T12:00:00Z').getTime(),
    });
    expect(campanha.universoId).toBe('naruto');
    expect(campanha.narrativaAtual.length).toBeGreaterThan(30);
    expect(campanha.inicio.localId).toBeTruthy();

    const mundo = naruto.knowledge.criarEstadoInicial(
      campanha.inicio.pontoDaTimeline || 'inicio',
      Date.now(),
      {
        seed: campanha.seed,
        poderesIniciais: campanha.inicio.poderesIniciais,
      },
    );
    expect(Object.keys(mundo.personagens).length).toBe(245);
    expect(Object.keys(mundo.frutas).length).toBe(32);
    if (campanha.inicio.poderesIniciais?.fruta) {
      expect(
        mundo.frutas[campanha.inicio.poderesIniciais.fruta].dono,
      ).toBe('jogador');
    }

    const inicio = criarEstadoInicialNaruto('inicio');
    expect(inicio.personagens['naruto-uzumaki'].vivo).toBe(true);
    expect(inicio.personagens['naruto-uzumaki'].local).toBe('konohagakure');
    expect(inicio.personagens['sasuke-uchiha'].vivo).toBe(true);
    expect(inicio.personagens['madara-uchiha'].vivo).toBe(false);
    expect(inicio.personagens['itachi-uchiha'].local).toBeNull();
    expect(inicio.personagens['obito-uchiha'].vivo).toBe(true);
    expect(inicio.personagens['obito-uchiha'].local).toBeNull();
    expect(inicio.personagens['hashirama-senju'].vivo).toBe(false);

    const exame = criarEstadoInicialNaruto('exame-chunin');
    expect(exame.personagens['hiruzen-sarutobi'].vivo).toBe(false);
    expect(exame.personagens.gaara.local).toBe('konohagakure');

    const akatsuki = criarEstadoInicialNaruto('akatsuki');
    expect(akatsuki.personagens.gaara.vivo).toBe(true);
    expect(akatsuki.personagens['naruto-uzumaki'].local).toBe('konohagakure');

    const guerra = criarEstadoInicialNaruto('guerra-ninja');
    expect(guerra.personagens['naruto-uzumaki'].local).toBe(
      'campo-de-guerra',
    );
    expect(guerra.personagens.jiraiya.vivo).toBe(false);

    const desafio = criarDesafioSemanal(naruto, '2026-W51');
    expect(desafio).toBeTruthy();
    expect(desafio.inicio.localId).toBeTruthy();
    expect(desafio.inicio.abertura.length).toBeGreaterThan(20);
  });

  test('modo Simples cria protagonista no universo Naruto', async () => {
    const resultado = await criarAventuraSimples({
      universo: naruto,
      universoId: 'naruto',
    });
    expect(resultado.personagem.universoId).toBe('naruto');
    expect(resultado.personagem.nome).toBe('Protagonista');
    expect(resultado.personagem.nomeMoeda).toBe('Ryō');
    expect(resultado.campanha.universoId).toBe('naruto');
    expect(resultado.campanha.inicio.localId).toBeTruthy();
    expect(resultado.campanha.inicio.abertura.length).toBeGreaterThan(20);

    const nomeado = await criarAventuraSimples({
      universo: naruto,
      universoId: 'naruto',
      nome: '  Ren Aoki  ',
    });
    expect(nomeado.personagem.nome).toBe('Ren Aoki');
    expect(nomeado.personagem.universoId).toBe('naruto');
    expect(nomeado.personagem.id).not.toBe(resultado.personagem.id);
  });

  test('validador de mundo aceita Naruto e isola os outros universos', () => {
    const personagem = criarPersonagem(
      {
        nome: 'Ninja Teste',
        estiloLutaId: 'passos-da-sombra',
        atributos: ATRIBUTOS,
      },
      naruto,
    );
    const mundo = naruto.knowledge.criarEstadoInicial(
      'inicio',
      Date.now(),
      { seed: 'teste-naruto' },
    );
    const opcoes = {
      universo: naruto,
      acao: 'Ir até Konohagakure e encarar um ninja renegado.',
      personagem,
      locaisValidos: naruto.locais.map(local => local.id),
      locais: naruto.locais,
      npcs: naruto.npcs,
    };

    const resultado = validarMundo(
      mundo,
      {
        npcs: [
          {
            id: 'naruto-uzumaki',
            hostil: true,
            hostilMotivo: 'Confundiu o jogador com um inimigo.',
          },
        ],
        evento: 'O jogador encarou Naruto Uzumaki em Konohagakure.',
        eventoTipo: 'social',
        eventoPersonagens: ['naruto-uzumaki'],
      },
      opcoes,
    );
    expect(resultado.violacoesGraves).toEqual([]);
    expect(resultado.valido).toBe(true);
    expect(resultado.mundo.jogador.localAtual).toBe('konohagakure');
    expect(resultado.mundo.personagens['naruto-uzumaki'].hostil).toBe(true);

    expect(resultado.mundo.frutas.sharingan.dono).toBe('sasuke-uchiha');
    expect(resultado.mundo.frutas.byakugan.dono).toBe('hinata-hyuga');
    expect(resultado.mundo.frutas.rinnegan.dono).toBe('nagato');
    expect(resultado.mundo.frutas['wood-release'].dono).toBe(
      'hashirama-senju',
    );

    const isolado = validarMundo(
      mundo,
      { npcs: [{ id: 'satoru-gojo', hostil: true }] },
      opcoes,
    );
    expect(isolado.valido).toBe(false);
    expect(isolado.violacoesGraves.length).toBeGreaterThan(0);

    const jujutsuNoMundo = validarMundo(
      { ...mundo, universoId: 'jujutsu' },
      { npcs: [{ id: 'satoru-gojo', hostil: true }] },
      {
        ...opcoes,
        universo: jujutsu,
      },
    );
    expect(jujutsuNoMundo.violacoesGraves).toEqual([]);
  });

  test('prompts de turno e abertura respeitam o limite de 30.000 caracteres', () => {
    const personagem = criarPersonagem(
      {
        nome: 'Ninja Teste',
        estiloLutaId: 'voz-do-hokage',
        atributos: ATRIBUTOS,
      },
      naruto,
    );
    const campanha = criarCampanha({ universo: naruto, personagem });
    const mundo = naruto.knowledge.criarEstadoInicial(
      'inicio',
      Date.now(),
      { seed: campanha.seed },
    );

    const prompt = montarPrompt({
      universo: naruto,
      personagem,
      memoria: criarMemoria(),
      acao: 'Conversar com Kakashi sobre a missão.',
      localAtual: 'konohagakure',
      missoes: campanha.missoes,
      mundo,
      campanha,
    });
    expect(prompt.length).toBeLessThanOrEqual(30000);
    expect(prompt).toContain('Naruto');
    expect(prompt).not.toMatch(
      /One Piece|Akuma no Mi|Laugh Tale|Belly|Jujutsu|Sukuna|maldi.ao|feiticeiro/i,
    );

    for (const seed of ['a', 'b', 'c', 'd', 'e']) {
      const campanhaSeed = criarCampanha({
        universo: naruto,
        personagem,
        inicio: naruto.knowledge.criarInicioCampanha({
          universo: naruto,
          personagem,
          seed,
        }),
      });
      const mundoSeed = naruto.knowledge.criarEstadoInicial(
        campanhaSeed.inicio.pontoDaTimeline || 'inicio',
        Date.now(),
        { seed },
      );
      mundoSeed.jogador.localAtual = campanhaSeed.inicio.localId;
      const abertura = montarPromptAbertura({
        universo: naruto,
        personagem,
        campanha: campanhaSeed,
        mundo: mundoSeed,
      });
      expect(abertura.length).toBeLessThanOrEqual(30000);
      expect(abertura).toContain('Naruto');
      expect(abertura).toContain('NPCS CONFIRMADOS NA CENA');
      expect(abertura).not.toMatch(
        /One Piece|Akuma no Mi|Laugh Tale|Belly|Jujutsu|Sukuna|maldi.ao|feiticeiro/i,
      );
    }
  });

  test('conteúdo do universo tem tradução em inglês e espanhol', () => {
    expect(traduzirLivre('en', 'Crônicas Ninja')).toBe('Ninja Chronicles');
    expect(traduzirLivre('es', 'Clã Uchiha')).toBe('Clan Uchiha');
    expect(traduzirLivre('en', 'Jinchūriki de Kurama')).toBe(
      'Jinchūriki of Kurama',
    );
    expect(traduzirLivre('es', 'Shinobi de vila')).toBe('Shinobi de aldea');
    expect(traduzirLivre('pt', 'Kekkei Genkai')).toBe('Kekkei Genkai');
  });
});

function criarEstadoInicialNaruto(ponto) {
  return naruto.knowledge.criarEstadoInicial(ponto, Date.now(), {
    seed: `seed-${ponto}`,
  });
}

describe('nascimento e origem em Naruto', () => {
  const personagemBase = criarPersonagem(
    {
      nome: 'Ninja Nascimento',
      estiloLutaId: 'punho-da-folha',
      atributos: ATRIBUTOS,
    },
    naruto,
  );
  let cacheNascimentos = null;

  function nascimentosPorSeed() {
    if (cacheNascimentos) {
      return cacheNascimentos;
    }
    const lista = [];
    for (let i = 0; i < 360; i += 1) {
      const seed = `nasc-naruto-${i}`;
      const inicio = naruto.knowledge.criarInicioCampanha({
        universo: naruto,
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

  test('distribui as quatro origens e respeita clãs, jinchūriki e kekkei genkai', () => {
    const lista = nascimentosPorSeed();
    const origens = new Set(lista.map(item => item.poderes.origemId));
    expect(origens.has('shinobi-vila')).toBe(true);
    expect(origens.has('herdeiro-cla')).toBe(true);
    expect(origens.has('jinchuriki')).toBe(true);
    expect(origens.has('sem-aptidao-ninjutsu')).toBe(true);

    const semEnergia = lista.filter(
      item => item.poderes.podeUsarEnergia === false,
    );
    expect(semEnergia.length).toBeGreaterThan(0);
    semEnergia.forEach(item => {
      expect(item.poderes.origemId).toBe('sem-aptidao-ninjutsu');
      expect(item.poderes.fruta).toBeNull();
      expect(item.poderes.haki).toEqual({
        observacao: 0,
        armamento: 0,
        rei: 0,
      });
    });

    const jinchuriki = lista.filter(
      item => item.poderes.origemId === 'jinchuriki',
    );
    expect(jinchuriki.length).toBeGreaterThan(0);
    jinchuriki.forEach(item => {
      expect(
        (item.poderes.tracos || []).some(traco =>
          traco.id.startsWith('jinchuriki-'),
        ),
      ).toBe(true);
      expect(item.poderes.haki).toEqual({
        observacao: 2,
        armamento: 2,
        rei: 2,
      });
      expect(item.poderes.fruta).not.toBe('sharingan');
    });

    const kggPorCla = {
      'cla-uchiha': ['sharingan'],
      'cla-hyuga': ['byakugan'],
      'cla-senju': ['wood-release'],
      'cla-kaguya': ['shikotsumyaku'],
      'cla-yuki': ['ice-release'],
      'cla-terumi': ['lava-release', 'boil-release'],
    };
    const herdeiros = lista.filter(
      item => item.poderes.origemId === 'herdeiro-cla',
    );
    expect(herdeiros.length).toBeGreaterThan(0);
    herdeiros.forEach(item => {
      const tracoCla = (item.poderes.tracos || []).find(traco =>
        traco.id.startsWith('cla-'),
      );
      expect(tracoCla).toBeTruthy();
      if (kggPorCla[tracoCla.id]) {
        if (item.poderes.fruta) {
          expect(kggPorCla[tracoCla.id]).toContain(item.poderes.fruta);
        }
      } else {
        expect(item.poderes.fruta).toBeNull();
      }
      if (tracoCla.id === 'cla-uzumaki') {
        expect(item.poderes.haki).toEqual({
          observacao: 1,
          armamento: 1,
          rei: 1,
        });
      }
    });

    const bloqueados = [
      'sharingan',
      'byakugan',
      'rinnegan',
      'mangekyo-sharingan',
      'wood-release',
      'ice-release',
      'shikotsumyaku',
    ];
    lista
      .filter(item => item.poderes.origemId !== 'herdeiro-cla')
      .forEach(item => {
        expect(bloqueados).not.toContain(item.poderes.fruta);
      });
  });

  test('sem aptidão para ninjutsu bloqueia chakra e kekkei genkai no estado e no validador', () => {
    const lista = nascimentosPorSeed();
    const escolhido = lista.find(
      item => item.poderes.podeUsarEnergia === false,
    );
    expect(escolhido).toBeTruthy();
    const campanha = criarCampanha({
      universo: naruto,
      personagem: personagemBase,
      inicio: escolhido.inicio,
    });
    const mundo = naruto.knowledge.criarEstadoInicial(
      campanha.inicio.pontoDaTimeline || 'inicio',
      Date.now(),
      {
        seed: escolhido.seed,
        poderesIniciais: campanha.inicio.poderesIniciais,
      },
    );
    expect(mundo.jogador.origemId).toBe('sem-aptidao-ninjutsu');
    expect(mundo.jogador.origemNome).toBe('Sem aptidão para ninjutsu');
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
        frutaComida: 'crystal-release',
        haki: { observacao: 2, armamento: 1 },
      },
      {
        universo: naruto,
        acao: 'Tentar moldar chakra e despertar um kekkei genkai.',
        personagem: personagemBase,
        locaisValidos: naruto.locais.map(local => local.id),
        locais: naruto.locais,
        npcs: naruto.npcs,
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
      /n.o pode usar chakra nem kekkei genkai/i,
    );

    const prompt = montarPrompt({
      universo: naruto,
      personagem: personagemBase,
      memoria: criarMemoria(),
      acao: 'Observar a vila.',
      localAtual: 'konohagakure',
      missoes: campanha.missoes,
      mundo,
      campanha,
    });
    expect(prompt.length).toBeLessThanOrEqual(30000);
    expect(prompt).toContain('Sem aptidão para ninjutsu');
    expect(prompt).toMatch(/N.O pode usar chakra/i);
  });

  test('jinchūriki aparece no estado, no prompt e com a besta sorteada', () => {
    const lista = nascimentosPorSeed();
    const escolhido = lista.find(
      item => item.poderes.origemId === 'jinchuriki',
    );
    expect(escolhido).toBeTruthy();
    const campanha = criarCampanha({
      universo: naruto,
      personagem: personagemBase,
      inicio: escolhido.inicio,
    });
    const mundo = naruto.knowledge.criarEstadoInicial(
      campanha.inicio.pontoDaTimeline || 'inicio',
      Date.now(),
      {
        seed: escolhido.seed,
        poderesIniciais: campanha.inicio.poderesIniciais,
      },
    );
    expect(mundo.jogador.origemId).toBe('jinchuriki');
    expect(mundo.jogador.origemNome).toBe('Jinchūriki');
    expect(mundo.jogador.tracos[0].id).toMatch(/^jinchuriki-/);
    expect(mundo.jogador.tracos[0].nome).toMatch(/^Jinchūriki de /);
    if (mundo.jogador.fruta) {
      expect(mundo.frutas[mundo.jogador.fruta].dono).toBe('jogador');
    }

    const prompt = montarPrompt({
      universo: naruto,
      personagem: personagemBase,
      memoria: criarMemoria(),
      acao: 'Conversar com o jinchūriki interior.',
      localAtual: 'konohagakure',
      missoes: campanha.missoes,
      mundo,
      campanha,
    });
    expect(prompt).toContain('Jinchūriki de ');
    expect(prompt).toContain('Origem: Jinchūriki');
    expect(prompt).toContain('Sensor: Iniciante | Controle: Iniciante | Reserva: Iniciante');
  });

  test('objetivo de se tornar Kage fica aberto a herói, anti-herói ou membro da Akatsuki', () => {
    let escolhido = null;
    for (let i = 0; i < 240 && !escolhido; i += 1) {
      const seed = `akatsuki-${i}`;
      const inicio = naruto.knowledge.criarInicioCampanha({
        universo: naruto,
        personagem: personagemBase,
        seed,
      });
      if (inicio.vinculo === 'akatsuki') {
        escolhido = { seed, inicio };
      }
    }
    expect(escolhido).toBeTruthy();
    const { inicio, seed } = escolhido;
    expect(inicio.vinculoTitulo).toBe('Membro da Akatsuki');
    expect(inicio.motivoVinculo).toMatch(/manto negro/i);
    expect(inicio.npcs.length).toBeGreaterThan(0);
    inicio.npcs.forEach(npc => {
      expect(npc.tripulacao).toBe('Akatsuki');
    });
    expect(inicio.abertura).toContain('Akatsuki');

    const campanha = criarCampanha({
      universo: naruto,
      personagem: personagemBase,
      inicio,
    });
    expect(campanha.objetivoCentral).toMatch(/Tornar-se o Kage do país onde mora/);
    const mundo = naruto.knowledge.criarEstadoInicial(
      campanha.inicio.pontoDaTimeline || 'inicio',
      Date.now(),
      {
        seed,
        poderesIniciais: campanha.inicio.poderesIniciais,
      },
    );
    mundo.jogador.localAtual = campanha.inicio.localId;

    const prompt = montarPrompt({
      universo: naruto,
      personagem: personagemBase,
      memoria: criarMemoria(),
      acao: 'Planejar o próximo passo da Akatsuki.',
      localAtual: campanha.inicio.localId,
      missoes: campanha.missoes,
      mundo,
      campanha,
    });
    expect(prompt.length).toBeLessThanOrEqual(30000);
    expect(prompt).toMatch(/tornar-se o Kage do país/i);
    expect(prompt).toMatch(/herói, anti-herói ou renegado/i);
    expect(prompt).toMatch(/inclusive como membro da Akatsuki/i);
    expect(prompt).toMatch(/não exige bondade nem lealdade a Konoha/i);
    expect(prompt).not.toMatch(/horizonte é proteger a Vila da Folha/i);
    expect(traduzirLivre('en', 'Tornar-se o Kage do país onde mora')).toBe(
      'Become the Kage of the country where you live',
    );
    expect(
      traduzirLivre('es', 'Entrar para a Akatsuki e mudar a organização por dentro'),
    ).toBe('Entrar en la Akatsuki y cambiar la organización desde dentro');
    expect(
      traduzirLivre(
        'en',
        'Tornar-se o Kage do país onde mora — Hokage, Kazekage, Mizukage, Raikage ou Tsuchikage, conforme a vila em que vive — pelo caminho que escolher: como herói, anti-herói ou renegado, inclusive como membro da Akatsuki. O título é o objetivo; a moral do caminho fica em aberto.',
      ),
    ).toMatch(/^Become the Kage of the country where you live/);
  });

  test('migra campanhas antigas para o objetivo de se tornar Kage sem alterar o modo criativo', () => {
    const personagem = criarPersonagem(
      {
        nome: 'Ninja Migração',
        estiloLutaId: 'punho-da-folha',
        atributos: ATRIBUTOS,
      },
      naruto,
    );
    const campanha = criarCampanha({ universo: naruto, personagem });
    const antigo =
      'Proteger a Vila da Folha e o mundo shinobi, enfrentando a Akatsuki e impedindo que o plano do Olho da Lua se concretize.';
    const migrada = validarCampanha(
      { ...campanha, objetivoCentral: antigo },
      naruto,
    );
    expect(migrada.valido).toBe(true);
    expect(migrada.campanha.objetivoCentral).toBe(
      naruto.config.objetivoCentral,
    );

    const criativa = validarCampanha(
      {
        ...campanha,
        modoCriativo: true,
        objetivoCriativo: 'Meu objetivo pessoal',
        objetivoCentral: antigo,
      },
      naruto,
    );
    expect(criativa.campanha.objetivoCentral).toBe(antigo);
  });

  test('abertura é determinística pela seed e traduz origens e traços', () => {
    const a = naruto.knowledge.criarInicioCampanha({
      universo: naruto,
      personagem: personagemBase,
      seed: 'naruto-fixo',
    });
    const b = naruto.knowledge.criarInicioCampanha({
      universo: naruto,
      personagem: personagemBase,
      seed: 'naruto-fixo',
    });
    expect(a.abertura).toBe(b.abertura);
    expect(a.poderesIniciais).toEqual(b.poderesIniciais);
    expect(a.localId).toBeTruthy();
    expect(a.npcs.length).toBeGreaterThan(0);
    expect(traduzirLivre('en', 'Herdeiro de clã')).toBe('Clan heir');
    expect(traduzirLivre('es', 'Jinchūriki')).toBe('Jinchūriki');
  });
});
