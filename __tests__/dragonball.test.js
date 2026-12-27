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

const dragonball = getUniverso('dragonball');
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

describe('universo Dragon Ball', () => {
  test('está registrado com a base importada da API e termos próprios', () => {
    expect(listarUniversos().map(item => item.id)).toEqual([
      'onepiece',
      'jujutsu',
      'naruto',
      'dragonball',
      'hunterxhunter',
    ]);
    expect(dragonball.config.nome).toBe('Dragon Ball');
    expect(dragonball.config.cena).toBe('esfera');
    expect(dragonball.config.objetivoCentral).toMatch(/Esferas do Dragão/);
    expect(dragonball.config.objetivoCentral).toMatch(/vilão/i);
    expect(dragonball.config.objetivoCentral).toMatch(/Exército Red Ribbon/);
    expect(dragonball.config.objetivosCriativos).toContain(
      'Reunir as sete Esferas do Dragão e realizar um desejo',
    );
    expect(dragonball.config.objetivosCriativos).toContain(
      'Entrar para o Exército de Freeza',
    );
    expect(obterTermosUniverso(dragonball)).toMatchObject({
      fruta: 'Transformação',
      frutaLongo: 'Transformação',
      haki: 'Ki',
      moeda: 'Zeni',
      grupo: 'equipe',
      inimigoPadrao: 'Lutador inimigo',
      semEnergia: 'Sem Ki utilizável',
    });
    expect(dragonball.knowledge.getPersonagens()).toHaveLength(148);
    expect(dragonball.knowledge.getIlhas()).toHaveLength(26);
    expect(dragonball.knowledge.getFrutas()).toHaveLength(29);
    expect(dragonball.knowledge.getTimeline()).toHaveLength(4);
    expect(dragonball.knowledge.getNPC('goku')).toMatchObject({
      nome: 'Goku',
      raca: 'Saiyajin',
      tripulacao: 'Guerreiros Z',
      local: 'terra',
    });
    expect(dragonball.knowledge.getNPC('freezer').tripulacao).toBe(
      'Exército de Freeza',
    );
    expect(dragonball.knowledge.getNPC('goten')).toMatchObject({
      nome: 'Goten',
      raca: 'Meio-Saiyajin',
      local: 'terra',
    });
    expect(dragonball.knowledge.getNPC('goten').imagem).toMatch(/^https:/);
    expect(dragonball.knowledge.getNPC('goku-black')).toMatchObject({
      nome: 'Goku Black',
      local: 'planeta-sagrado',
    });
    expect(dragonball.knowledge.getNPC('hit').local).toBe('planeta-de-bills');
    expect(dragonball.knowledge.getNPC('jaco').tripulacao).toBe(
      'Patrulha Galáctica',
    );
    expect(dragonball.knowledge.getNPC('goku').origemBase).toBeUndefined();
    expect(dragonball.knowledge.getNPC('goten').origemBase).toBe(
      'dragonball-wiki',
    );
    expect(dragonball.knowledge.getFruta('super-saiyajin').nome).toBe(
      'Super Saiyajin',
    );
    expect(dragonball.knowledge.getFruta('super-saiyajin').usuarios).toEqual(
      expect.arrayContaining(['goku', 'vegeta', 'gohan']),
    );
    expect(dragonball.knowledge.getFruta('ultra-instinto').usuarios).toEqual([
      'goku',
    ]);
    expect(dragonball.knowledge.getFruta('super-saiajin-deus').usuarios).toEqual(
      ['goku', 'vegeta'],
    );
    expect(dragonball.knowledge.getFruta('super-saiajin-rose').usuarios).toEqual(
      ['goku-black'],
    );
    expect(dragonball.knowledge.getIsland('terra')).toMatchObject({
      nome: 'Terra',
      regiao: 'Terra',
    });
    expect(dragonball.knowledge.getIsland('namek').nome).toBe('Namek');
    expect(dragonball.knowledge.getPontoDaTimeline('inicio').localInicial).toBe(
      'terra',
    );
  });

  test('cada estilo de luta cria personagem com kit e arma próprios', () => {
    const estilos = dragonball.config.estilosDeLuta;
    const kits = estilos.map(estilo => {
      const personagem = criarPersonagem(
        {
          nome: `Lutador ${estilo.id}`,
          estiloLutaId: estilo.id,
          atributos: ATRIBUTOS,
        },
        dragonball,
      );
      expect(personagem.universoId).toBe('dragonball');
      expect(personagem.inventario).toContain(estilo.armaInicial);
      expect(personagem.inventario.length).toBe(4);
      expect(personagem.nomeMoeda).toBe('Zeni');
      return [...personagem.inventario].sort().join('|');
    });
    expect(new Set(kits).size).toBe(estilos.length);
  });

  test('cria campanha, mundo e desafio semanal com a timeline da base', () => {
    const personagem = criarPersonagem(
      {
        nome: 'Lutador Teste',
        estiloLutaId: 'punho-do-dragao',
        atributos: ATRIBUTOS,
      },
      dragonball,
    );
    const campanha = criarCampanha({
      universo: dragonball,
      personagem,
      agora: new Date('2026-12-24T12:00:00Z').getTime(),
    });
    expect(campanha.universoId).toBe('dragonball');
    expect(campanha.narrativaAtual.length).toBeGreaterThan(30);
    expect(campanha.inicio.localId).toBeTruthy();

    const mundo = dragonball.knowledge.criarEstadoInicial(
      campanha.inicio.pontoDaTimeline || 'inicio',
      Date.now(),
      {
        seed: campanha.seed,
        poderesIniciais: campanha.inicio.poderesIniciais,
      },
    );
    expect(Object.keys(mundo.personagens).length).toBe(148);
    expect(Object.keys(mundo.frutas).length).toBe(29);
    if (campanha.inicio.poderesIniciais?.fruta) {
      expect(
        mundo.frutas[campanha.inicio.poderesIniciais.fruta].dono,
      ).toBe('jogador');
    }

    const inicio = criarEstadoInicialDragonball('inicio');
    expect(inicio.personagens.goku.vivo).toBe(true);
    expect(inicio.personagens.goku.local).toBe('terra');
    expect(inicio.personagens.vegeta.local).toBe('planeta-vegeta');
    expect(inicio.personagens.freezer.local).toBe('planeta-freezer-n-79');
    expect(inicio.personagens['majin-buu'].vivo).toBe(true);
    expect(inicio.personagens['majin-buu'].local).toBeNull();

    const sayajin = criarEstadoInicialDragonball('saga-saiyajin');
    expect(sayajin.personagens.vegeta.local).toBe('terra');
    expect(sayajin.personagens.raditz.local).toBe('terra');

    const freeza = criarEstadoInicialDragonball('saga-freeza');
    expect(freeza.personagens.goku.local).toBe('namek');
    expect(freeza.personagens.freezer.local).toBe('namek');
    expect(freeza.personagens.raditz.vivo).toBe(false);

    const torneio = criarEstadoInicialDragonball('torneio-do-poder');
    expect(torneio.personagens.goku.local).toBe('universo-11');
    expect(torneio.personagens.freezer.local).toBe('universo-11');
    expect(torneio.personagens.jiren.local).toBe('universo-11');
    expect(torneio.personagens.celula.vivo).toBe(false);
    expect(torneio.personagens['majin-buu'].local).toBe('terra');

    const desafio = criarDesafioSemanal(dragonball, '2026-W52');
    expect(desafio).toBeTruthy();
    expect(desafio.inicio.localId).toBeTruthy();
    expect(desafio.inicio.abertura.length).toBeGreaterThan(20);
  });

  test('modo Simples cria protagonista no universo Dragon Ball', async () => {
    const resultado = await criarAventuraSimples({
      universo: dragonball,
      universoId: 'dragonball',
    });
    expect(resultado.personagem.universoId).toBe('dragonball');
    expect(resultado.personagem.nome).toBe('Protagonista');
    expect(resultado.personagem.nomeMoeda).toBe('Zeni');
    expect(resultado.campanha.universoId).toBe('dragonball');
    expect(resultado.campanha.inicio.localId).toBeTruthy();
    expect(resultado.campanha.inicio.abertura.length).toBeGreaterThan(20);

    const nomeado = await criarAventuraSimples({
      universo: dragonball,
      universoId: 'dragonball',
      nome: '  Kira Sol  ',
    });
    expect(nomeado.personagem.nome).toBe('Kira Sol');
    expect(nomeado.personagem.universoId).toBe('dragonball');
    expect(nomeado.personagem.id).not.toBe(resultado.personagem.id);
  });

  test('validador de mundo aceita Dragon Ball e isola os outros universos', () => {
    const personagem = criarPersonagem(
      {
        nome: 'Lutador Teste',
        estiloLutaId: 'passos-do-vento',
        atributos: ATRIBUTOS,
      },
      dragonball,
    );
    const mundo = dragonball.knowledge.criarEstadoInicial(
      'inicio',
      Date.now(),
      { seed: 'teste-dragonball' },
    );
    const opcoes = {
      universo: dragonball,
      acao: 'Ir até a Terra e encarar um lutador inimigo.',
      personagem,
      locaisValidos: dragonball.locais.map(local => local.id),
      locais: dragonball.locais,
      npcs: dragonball.npcs,
    };

    const resultado = validarMundo(
      mundo,
      {
        npcs: [
          {
            id: 'goku',
            hostil: true,
            hostilMotivo: 'Confundiu o jogador com um inimigo.',
          },
        ],
        evento: 'O jogador encarou Goku na Terra.',
        eventoTipo: 'social',
        eventoPersonagens: ['goku'],
      },
      opcoes,
    );
    expect(resultado.violacoesGraves).toEqual([]);
    expect(resultado.valido).toBe(true);
    expect(resultado.mundo.jogador.localAtual).toBe('terra');
    expect(resultado.mundo.personagens.goku.hostil).toBe(true);
    expect(resultado.mundo.frutas['ultra-instinto'].dono).toBe('goku');
    expect(resultado.mundo.frutas['forma-dourada'].dono).toBe('freezer');
    expect(resultado.mundo.frutas['super-saiyajin'].disponivel).toBe(true);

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
        nome: 'Lutador Teste',
        estiloLutaId: 'voz-do-campeao',
        atributos: ATRIBUTOS,
      },
      dragonball,
    );
    const campanha = criarCampanha({ universo: dragonball, personagem });
    const mundo = dragonball.knowledge.criarEstadoInicial(
      'inicio',
      Date.now(),
      { seed: campanha.seed },
    );

    const prompt = montarPrompt({
      universo: dragonball,
      personagem,
      memoria: criarMemoria(),
      acao: 'Conversar com Goku sobre as Esferas do Dragão.',
      localAtual: 'terra',
      missoes: campanha.missoes,
      mundo,
      campanha,
    });
    expect(prompt.length).toBeLessThanOrEqual(30000);
    expect(prompt).toContain('Dragon Ball');
    expect(prompt).toMatch(/Esferas do Dragão/);
    expect(prompt).not.toMatch(
      /One Piece|Akuma no Mi|Laugh Tale|Belly|Jujutsu|Sukuna|Naruto|Akatsuki|kekkei genkai|chakra|maldi.ao/i,
    );

    for (const seed of ['a', 'b', 'c', 'd', 'e']) {
      const campanhaSeed = criarCampanha({
        universo: dragonball,
        personagem,
        inicio: dragonball.knowledge.criarInicioCampanha({
          universo: dragonball,
          personagem,
          seed,
        }),
      });
      const mundoSeed = dragonball.knowledge.criarEstadoInicial(
        campanhaSeed.inicio.pontoDaTimeline || 'inicio',
        Date.now(),
        { seed },
      );
      mundoSeed.jogador.localAtual = campanhaSeed.inicio.localId;
      const abertura = montarPromptAbertura({
        universo: dragonball,
        personagem,
        campanha: campanhaSeed,
        mundo: mundoSeed,
      });
      expect(abertura.length).toBeLessThanOrEqual(30000);
      expect(abertura).toContain('Dragon Ball');
      expect(abertura).toContain('NPCS CONFIRMADOS NA CENA');
      expect(abertura).not.toMatch(
        /One Piece|Akuma no Mi|Laugh Tale|Belly|Jujutsu|Sukuna|Naruto|Akatsuki|kekkei genkai|chakra|maldi.ao/i,
      );
    }
  });

  test('conteúdo do universo tem tradução em inglês e espanhol', () => {
    expect(traduzirLivre('en', 'Esferas do Dragão')).toBe('Dragon Balls');
    expect(traduzirLivre('es', 'Transformação')).toBe('Transformación');
    expect(traduzirLivre('en', 'Terráqueo')).toBe('Earthling');
    expect(traduzirLivre('es', 'Sem aptidão para o Ki')).toBe(
      'Sin aptitud para el Ki',
    );
    expect(traduzirLivre('en', 'Cauda de Saiyajin')).toBe('Saiyan Tail');
    expect(traduzirLivre('en', 'Entrar para o Exército de Freeza')).toBe(
      'Join the Frieza Force',
    );
    expect(traduzirLivre('pt', 'Transformação')).toBe('Transformação');
  });
});

function criarEstadoInicialDragonball(ponto) {
  return dragonball.knowledge.criarEstadoInicial(ponto, Date.now(), {
    seed: `seed-${ponto}`,
  });
}

function tracosDe(poderes) {
  return (poderes.tracos || []).map(traco => traco.id);
}

describe('nascimento e origem em Dragon Ball', () => {
  const personagemBase = criarPersonagem(
    {
      nome: 'Lutador Nascimento',
      estiloLutaId: 'punho-do-dragao',
      atributos: ATRIBUTOS,
    },
    dragonball,
  );
  let cacheNascimentos = null;

  function nascimentosPorSeed() {
    if (cacheNascimentos) {
      return cacheNascimentos;
    }
    const lista = [];
    for (let i = 0; i < 420; i += 1) {
      const seed = `nasc-db-${i}`;
      const inicio = dragonball.knowledge.criarInicioCampanha({
        universo: dragonball,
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

  test('distribui as raças e respeita transformações e traços raciais', () => {
    const lista = nascimentosPorSeed();
    const origens = new Set(lista.map(item => item.poderes.origemId));
    [
      'terraqueo',
      'saiyajin',
      'meio-saiyajin',
      'namekiano',
      'android',
      'raca-freeza',
      'majin',
      'anjo',
      'sem-ki',
    ].forEach(origem => {
      expect(origens.has(origem)).toBe(true);
    });

    const semKi = lista.filter(item => item.poderes.origemId === 'sem-ki');
    expect(semKi.length).toBeGreaterThan(0);
    semKi.forEach(item => {
      expect(item.poderes.podeUsarEnergia).toBe(false);
      expect(item.poderes.fruta).toBeNull();
      expect(item.poderes.haki).toEqual({
        observacao: 0,
        armamento: 0,
        rei: 0,
      });
    });

    const esperadasPorOrigem = {
      saiyajin: ['super-saiyajin', 'super-saiyajin-lendario'],
      'meio-saiyajin': ['super-saiyajin'],
      namekiano: ['super-namekiano'],
      'raca-freeza': ['forma-dourada'],
      majin: ['super-buu'],
    };
    const origensComTransformacao = Object.keys(esperadasPorOrigem);

    lista.forEach(item => {
      const { origemId, fruta } = item.poderes;
      if (fruta) {
        expect(origensComTransformacao).toContain(origemId);
        expect(esperadasPorOrigem[origemId]).toContain(fruta);
      }
      if (origemId === 'terraqueo' || origemId === 'android' || origemId === 'anjo') {
        expect(fruta).toBeNull();
      }
    });

    const saiyajins = lista.filter(
      item => item.poderes.origemId === 'saiyajin',
    );
    saiyajins.forEach(item => {
      expect(item.poderes.haki).toEqual({
        observacao: 1,
        armamento: 2,
        rei: 0,
      });
    });
    const comLenda = saiyajins.filter(item =>
      tracosDe(item.poderes).includes('lenda-saiyajin'),
    );
    expect(comLenda.length).toBeGreaterThan(0);
    comLenda.forEach(item => {
      expect(item.poderes.fruta).toBe('super-saiyajin-lendario');
    });

    const cauda = lista.filter(item =>
      tracosDe(item.poderes).includes('cauda-saiyajin'),
    );
    expect(cauda.length).toBeGreaterThan(0);
    cauda.forEach(item => {
      expect(['saiyajin', 'meio-saiyajin']).toContain(item.poderes.origemId);
    });

    const freeza = lista.filter(
      item => item.poderes.origemId === 'raca-freeza',
    );
    freeza.forEach(item => {
      const tracos = tracosDe(item.poderes);
      if (tracos.includes('sangue-real-freeza')) {
        expect(item.poderes.origemId).toBe('raca-freeza');
      }
      expect(tracos).not.toContain('cauda-saiyajin');
    });

    const androids = lista.filter(
      item => item.poderes.origemId === 'android',
    );
    androids.forEach(item => {
      expect(tracosDe(item.poderes)).not.toContain('cauda-saiyajin');
    });
    const anjo = lista.filter(item => item.poderes.origemId === 'anjo');
    expect(anjo.length).toBeGreaterThan(0);
    anjo.forEach(item => {
      expect(item.poderes.haki).toEqual({
        observacao: 2,
        armamento: 1,
        rei: 1,
      });
    });
  });

  test('sem aptidão para o Ki bloqueia Ki e transformações no estado e no validador', () => {
    const lista = nascimentosPorSeed();
    const escolhido = lista.find(
      item => item.poderes.podeUsarEnergia === false,
    );
    expect(escolhido).toBeTruthy();
    const campanha = criarCampanha({
      universo: dragonball,
      personagem: personagemBase,
      inicio: escolhido.inicio,
    });
    const mundo = dragonball.knowledge.criarEstadoInicial(
      campanha.inicio.pontoDaTimeline || 'inicio',
      Date.now(),
      {
        seed: escolhido.seed,
        poderesIniciais: campanha.inicio.poderesIniciais,
      },
    );
    expect(mundo.jogador.origemId).toBe('sem-ki');
    expect(mundo.jogador.origemNome).toBe('Sem aptidão para o Ki');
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
        frutaComida: 'super-saiyajin',
        haki: { observacao: 2, armamento: 1 },
      },
      {
        universo: dragonball,
        acao: 'Tentar usar Ki e despertar uma transformação.',
        personagem: personagemBase,
        locaisValidos: dragonball.locais.map(local => local.id),
        locais: dragonball.locais,
        npcs: dragonball.npcs,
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
      /n.o pode usar ki nem transforma/i,
    );

    const prompt = montarPrompt({
      universo: dragonball,
      personagem: personagemBase,
      memoria: criarMemoria(),
      acao: 'Observar a cidade.',
      localAtual: 'terra',
      missoes: campanha.missoes,
      mundo,
      campanha,
    });
    expect(prompt.length).toBeLessThanOrEqual(30000);
    expect(prompt).toContain('Sem aptidão para o Ki');
    expect(prompt).toMatch(/N.O pode usar ki/i);
  });

  test('saiyajin com Super Saiyajin aparece no estado e no prompt; objetivo é aberto', () => {
    const lista = nascimentosPorSeed();
    const escolhido = lista.find(
      item =>
        item.poderes.origemId === 'saiyajin' &&
        item.poderes.fruta === 'super-saiyajin',
    );
    expect(escolhido).toBeTruthy();
    const campanha = criarCampanha({
      universo: dragonball,
      personagem: personagemBase,
      inicio: escolhido.inicio,
    });
    expect(campanha.objetivoCentral).toMatch(/Esferas do Dragão/);
    const mundo = dragonball.knowledge.criarEstadoInicial(
      campanha.inicio.pontoDaTimeline || 'inicio',
      Date.now(),
      {
        seed: escolhido.seed,
        poderesIniciais: campanha.inicio.poderesIniciais,
      },
    );
    expect(mundo.jogador.origemId).toBe('saiyajin');
    expect(mundo.jogador.fruta).toBe('super-saiyajin');
    expect(mundo.frutas['super-saiyajin'].dono).toBe('jogador');

    const prompt = montarPrompt({
      universo: dragonball,
      personagem: personagemBase,
      memoria: criarMemoria(),
      acao: 'Treinar o Super Saiyajin.',
      localAtual: 'terra',
      missoes: campanha.missoes,
      mundo,
      campanha,
    });
    expect(prompt).toContain('Transformação: Super Saiyajin');
    expect(prompt).toContain('Origem: Saiyajin');
    expect(prompt).toContain('Detecção: Desperto');
    expect(prompt).toContain('Ofensivo: Iniciante');
    expect(prompt).toMatch(/Esferas do Dragão/);
    expect(prompt).toMatch(/não exige bondade nem lealdade/i);
    expect(prompt).toMatch(/herói, anti-herói ou vilão/i);
    expect(prompt).not.toMatch(/horizonte é proteger a Vila da Folha/i);
  });

  test('permite começar no Exército de Freeza ou na Patrulha do Orgulho sem travar a moral', () => {
    const lista = [];
    for (let i = 0; i < 420; i += 1) {
      const seed = `vinculo-db-${i}`;
      const inicio = dragonball.knowledge.criarInicioCampanha({
        universo: dragonball,
        personagem: personagemBase,
        seed,
      });
      if (
        inicio.vinculo === 'exercito-freeza' ||
        inicio.vinculo === 'patrulha'
      ) {
        lista.push({ seed, inicio });
      }
    }
    const freeza = lista.find(item => item.inicio.vinculo === 'exercito-freeza');
    const patrulha = lista.find(item => item.inicio.vinculo === 'patrulha');
    expect(freeza).toBeTruthy();
    expect(patrulha).toBeTruthy();
    expect(freeza.inicio.vinculoTitulo).toBe('Soldado do Exército de Freeza');
    expect(freeza.inicio.npcs.length).toBeGreaterThan(0);
    freeza.inicio.npcs.forEach(npc => {
      expect(npc.tripulacao).toBe('Exército de Freeza');
    });
    expect(freeza.inicio.divergencias.join(' ')).toMatch(
      /não dita sua moral nem seu objetivo/i,
    );
    expect(patrulha.inicio.vinculoTitulo).toBe(
      'Membro da Patrulha do Orgulho',
    );
    expect(patrulha.inicio.npcs.length).toBeGreaterThan(0);
    patrulha.inicio.npcs.forEach(npc => {
      expect(npc.tripulacao).toBe('Patrulha do Orgulho');
    });
  });

  test('abertura é determinística pela seed e traduz origens e traços', () => {
    const a = dragonball.knowledge.criarInicioCampanha({
      universo: dragonball,
      personagem: personagemBase,
      seed: 'dragonball-fixo',
    });
    const b = dragonball.knowledge.criarInicioCampanha({
      universo: dragonball,
      personagem: personagemBase,
      seed: 'dragonball-fixo',
    });
    expect(a.abertura).toBe(b.abertura);
    expect(a.poderesIniciais).toEqual(b.poderesIniciais);
    expect(a.localId).toBeTruthy();
    expect(Array.isArray(a.npcs)).toBe(true);
    expect(traduzirLivre('en', 'Saiyajin')).toBe('Saiyan');
    expect(traduzirLivre('es', 'Cauda de Saiyajin')).toBe('Cola de Saiyajin');
  });
});
