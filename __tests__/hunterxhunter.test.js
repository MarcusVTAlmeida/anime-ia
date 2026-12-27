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

const hxh = getUniverso('hunterxhunter');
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

describe('universo Hunter x Hunter', () => {
  test('está registrado com a base híbrida importada e termos próprios', () => {
    expect(listarUniversos().map(item => item.id)).toEqual([
      'onepiece',
      'jujutsu',
      'naruto',
      'dragonball',
      'hunterxhunter',
    ]);
    expect(hxh.config.nome).toBe('Hunter x Hunter');
    expect(hxh.config.objetivoCentral).toMatch(/Continente Escuro/);
    expect(hxh.config.objetivoCentral).toMatch(/Trupe Fantasma/);
    expect(hxh.config.objetivoCentral).toMatch(/moral do caminho fica em aberto/i);
    expect(hxh.config.objetivosCriativos).toContain(
      'Alcançar o Continente Escuro',
    );
    expect(hxh.config.objetivosCriativos).toContain(
      'Entrar para a Trupe Fantasma',
    );
    expect(obterTermosUniverso(hxh)).toMatchObject({
      fruta: 'Técnica',
      frutaLongo: 'Técnica de Nen',
      haki: 'Nen',
      moeda: 'Jenny',
      grupo: 'grupo',
      inimigoPadrao: 'Criminoso',
      semEnergia: 'Sem aptidão para o Nen',
    });
    expect(hxh.knowledge.getPersonagens()).toHaveLength(192);
    expect(hxh.knowledge.getIlhas()).toHaveLength(9);
    expect(hxh.knowledge.getFrutas()).toHaveLength(68);
    expect(hxh.knowledge.getTimeline()).toHaveLength(6);
    expect(hxh.knowledge.getNPC('gon-freecss')).toMatchObject({
      nome: 'Gon Freecss',
      nenTipo: 'Reforço',
      local: 'exame-hunter',
    });
    expect(hxh.knowledge.getNPC('gon-freecss').hatsus).toContain('Jajanken');
    expect(hxh.knowledge.getNPC('killua-zoldyck').nenTipo).toBe(
      'Transmutação',
    );
    expect(hxh.knowledge.getNPC('killua-zoldyck').hatsus).toEqual(
      expect.arrayContaining(['Lightning Palm', 'Godspeed']),
    );
    expect(hxh.knowledge.getNPC('meruem').hatsus).toContain('Aura Synthesis');
    expect(hxh.knowledge.getNPC('franklin-bordeaux').nenTipo).toBe('Emissão');
    expect(hxh.knowledge.getNPC('franklin-bordeaux').hatsus).toContain(
      'Double Machine Gun',
    );
    expect(hxh.knowledge.getNPC('shalnark-ryuseih').hatsus).toEqual(
      expect.arrayContaining(['Black Voice', 'Autopilot']),
    );
    expect(hxh.knowledge.getNPC('hanzou').nenTipo).toBe('Transmutação');
    expect(hxh.knowledge.getNPC('gon-freecss').vozJaponesa).toBe('Megumi Han');
    expect(hxh.knowledge.getFruta('jajanken')).toMatchObject({
      nome: 'Jajanken',
      tipo: 'Reforço',
    });
    expect(hxh.knowledge.getFruta('jajanken').usuarios).toEqual([
      'gon-freecss',
    ]);
    expect(hxh.knowledge.getFruta('remote-punch').elegivelInicial).toBe(true);
    expect(hxh.knowledge.getFruta('jajanken').elegivelInicial).toBe(false);
    expect(hxh.knowledge.getIsland('exame-hunter').nome).toBe(
      'Local do Exame Hunter',
    );
    expect(hxh.knowledge.getIsland('continente-escurido').nome).toBe(
      'Continente Escuro',
    );
    expect(hxh.knowledge.getPontoDaTimeline('yorknew').localInicial).toBe(
      'cidade-de-yorknew',
    );
  });

  test('cada estilo de luta cria personagem com kit e arma próprios', () => {
    const estilos = hxh.config.estilosDeLuta;
    const kits = estilos.map(estilo => {
      const personagem = criarPersonagem(
        {
          nome: `Caçador ${estilo.id}`,
          estiloLutaId: estilo.id,
          atributos: ATRIBUTOS,
        },
        hxh,
      );
      expect(personagem.universoId).toBe('hunterxhunter');
      expect(personagem.inventario).toContain(estilo.armaInicial);
      expect(personagem.inventario.length).toBe(4);
      expect(personagem.nomeMoeda).toBe('Jenny');
      return [...personagem.inventario].sort().join('|');
    });
    expect(new Set(kits).size).toBe(estilos.length);
  });

  test('cria campanha, mundo e desafio semanal com a timeline da base', () => {
    const personagem = criarPersonagem(
      {
        nome: 'Caçador Teste',
        estiloLutaId: 'punho-do-cacador',
        atributos: ATRIBUTOS,
      },
      hxh,
    );
    const campanha = criarCampanha({
      universo: hxh,
      personagem,
      agora: new Date('2026-12-24T12:00:00Z').getTime(),
    });
    expect(campanha.universoId).toBe('hunterxhunter');
    expect(campanha.narrativaAtual.length).toBeGreaterThan(30);
    expect(campanha.inicio.localId).toBeTruthy();

    const mundo = hxh.knowledge.criarEstadoInicial(
      campanha.inicio.pontoDaTimeline || 'exame-hunter',
      Date.now(),
      {
        seed: campanha.seed,
        poderesIniciais: campanha.inicio.poderesIniciais,
      },
    );
    expect(Object.keys(mundo.personagens).length).toBe(192);
    expect(Object.keys(mundo.frutas).length).toBe(68);
    if (campanha.inicio.poderesIniciais?.fruta) {
      expect(
        mundo.frutas[campanha.inicio.poderesIniciais.fruta].dono,
      ).toBe('jogador');
    }

    const exame = criarEstadoInicialHxH('exame-hunter');
    expect(exame.personagens['gon-freecss']).toMatchObject({
      vivo: true,
      local: 'exame-hunter',
    });
    expect(exame.personagens['killua-zoldyck'].local).toBe('exame-hunter');
    expect(exame.personagens['hisoka-morow'].local).toBe('exame-hunter');
    expect(exame.personagens['chrollo-lucilfer'].local).toBe(
      'cidade-de-yorknew',
    );

    const torre = criarEstadoInicialHxH('torre-do-ceu');
    expect(torre.personagens['gon-freecss'].local).toBe('torre-do-ceu');
    expect(torre.personagens['hisoka-morow'].local).toBe('torre-do-ceu');

    const yorknew = criarEstadoInicialHxH('yorknew');
    expect(yorknew.personagens.kurapika.local).toBe('cidade-de-yorknew');
    expect(yorknew.personagens.uvogin).toMatchObject({
      vivo: true,
      local: 'cidade-de-yorknew',
    });
    expect(yorknew.personagens['neon-nostrade'].local).toBe(
      'cidade-de-yorknew',
    );

    const greed = criarEstadoInicialHxH('greed-island');
    expect(greed.personagens['gon-freecss'].local).toBe('ilha-greed');
    expect(greed.personagens['biscuit-krueger'].local).toBe('ilha-greed');
    expect(greed.personagens.uvogin.vivo).toBe(false);
    expect(greed.personagens.pakunoda.vivo).toBe(false);

    const chimera = criarEstadoInicialHxH('chimera-ant');
    expect(chimera.personagens.meruem.local).toBe('quilombo-das-formigas');
    expect(chimera.personagens['isaac-netero'].local).toBe(
      'quilombo-das-formigas',
    );
    expect(chimera.personagens.neferpitou.local).toBe(
      'quilombo-das-formigas',
    );
    expect(chimera.personagens['gon-freecss'].local).toBe(
      'quilombo-das-formigas',
    );

    const sucessao = criarEstadoInicialHxH('sucessao');
    expect(sucessao.personagens['isaac-netero'].vivo).toBe(false);
    expect(sucessao.personagens.meruem.vivo).toBe(false);
    expect(sucessao.personagens.neferpitou.vivo).toBe(false);
    expect(sucessao.personagens.kurapika.local).toBe('navio-black-whale');
    expect(sucessao.personagens['tserriednich-hui-guo-rou'].local).toBe(
      'navio-black-whale',
    );
    expect(sucessao.personagens['beyond-netero'].local).toBe(
      'navio-black-whale',
    );
    expect(sucessao.personagens['chrollo-lucilfer'].local).toBe(
      'navio-black-whale',
    );
    expect(sucessao.personagens['gon-freecss'].local).toBe('ilha-da-baleia');
    expect(sucessao.personagens['killua-zoldyck'].local).toBe(
      'ilha-da-baleia',
    );

    const desafio = criarDesafioSemanal(hxh, '2026-W52');
    expect(desafio).toBeTruthy();
    expect(desafio.inicio.localId).toBeTruthy();
    expect(desafio.inicio.abertura.length).toBeGreaterThan(20);
  });

  test('modo Simples cria protagonista no universo Hunter x Hunter', async () => {
    const resultado = await criarAventuraSimples({
      universo: hxh,
      universoId: 'hunterxhunter',
    });
    expect(resultado.personagem.universoId).toBe('hunterxhunter');
    expect(resultado.personagem.nome).toBe('Protagonista');
    expect(resultado.personagem.nomeMoeda).toBe('Jenny');
    expect(resultado.campanha.universoId).toBe('hunterxhunter');
    expect(resultado.campanha.inicio.localId).toBeTruthy();
    expect(resultado.campanha.inicio.abertura.length).toBeGreaterThan(20);

    const nomeado = await criarAventuraSimples({
      universo: hxh,
      universoId: 'hunterxhunter',
      nome: '  Aria Vale  ',
    });
    expect(nomeado.personagem.nome).toBe('Aria Vale');
    expect(nomeado.personagem.universoId).toBe('hunterxhunter');
    expect(nomeado.personagem.id).not.toBe(resultado.personagem.id);
  });

  test('validador de mundo aceita Hunter x Hunter e isola os outros universos', () => {
    const personagem = criarPersonagem(
      {
        nome: 'Caçador Teste',
        estiloLutaId: 'passos-da-sombra',
        atributos: ATRIBUTOS,
      },
      hxh,
    );
    const mundo = hxh.knowledge.criarEstadoInicial(
      'exame-hunter',
      Date.now(),
      { seed: 'teste-hxh' },
    );
    const opcoes = {
      universo: hxh,
      acao: 'Ir até o Exame Hunter e encarar um criminoso.',
      personagem,
      locaisValidos: hxh.locais.map(local => local.id),
      locais: hxh.locais,
      npcs: hxh.npcs,
    };

    const resultado = validarMundo(
      mundo,
      {
        npcs: [
          {
            id: 'gon-freecss',
            hostil: true,
            hostilMotivo: 'Confundiu o jogador com um inimigo.',
          },
        ],
        evento: 'O jogador encarou Gon Freecss no Exame Hunter.',
        eventoTipo: 'social',
        eventoPersonagens: ['gon-freecss'],
      },
      opcoes,
    );
    expect(resultado.violacoesGraves).toEqual([]);
    expect(resultado.valido).toBe(true);
    expect(resultado.mundo.jogador.localAtual).toBe('exame-hunter');
    expect(resultado.mundo.personagens['gon-freecss'].hostil).toBe(true);
    expect(resultado.mundo.frutas.jajanken.dono).toBe('gon-freecss');
    expect(resultado.mundo.frutas['bungee-gum'].dono).toBe('hisoka-morow');
    expect(resultado.mundo.frutas['chain-jail'].dono).toBe('kurapika');
    expect(resultado.mundo.frutas['hundred-type-guanyin'].dono).toBe(
      'isaac-netero',
    );
    expect(resultado.mundo.frutas['remote-punch'].disponivel).toBe(true);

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
        nome: 'Caçador Teste',
        estiloLutaId: 'voz-do-cacador',
        atributos: ATRIBUTOS,
      },
      hxh,
    );
    const campanha = criarCampanha({ universo: hxh, personagem });
    const mundo = hxh.knowledge.criarEstadoInicial(
      'exame-hunter',
      Date.now(),
      { seed: campanha.seed },
    );

    const prompt = montarPrompt({
      universo: hxh,
      personagem,
      memoria: criarMemoria(),
      acao: 'Conversar com Gon sobre o Exame Hunter.',
      localAtual: 'exame-hunter',
      missoes: campanha.missoes,
      mundo,
      campanha,
    });
    expect(prompt.length).toBeLessThanOrEqual(30000);
    expect(prompt).toContain('Hunter x Hunter');
    expect(prompt).toMatch(/Continente Escuro/);
    expect(prompt).not.toMatch(
      /One Piece|Akuma no Mi|Laugh Tale|Belly|Jujutsu|Sukuna|Naruto|Akatsuki|Dragon Ball|Esferas do Dragão|kekkei genkai|chakra|feiticeiro/i,
    );

    for (const seed of ['a', 'b', 'c', 'd', 'e']) {
      const campanhaSeed = criarCampanha({
        universo: hxh,
        personagem,
        inicio: hxh.knowledge.criarInicioCampanha({
          universo: hxh,
          personagem,
          seed,
        }),
      });
      const mundoSeed = hxh.knowledge.criarEstadoInicial(
        campanhaSeed.inicio.pontoDaTimeline || 'exame-hunter',
        Date.now(),
        { seed },
      );
      mundoSeed.jogador.localAtual = campanhaSeed.inicio.localId;
      const abertura = montarPromptAbertura({
        universo: hxh,
        personagem,
        campanha: campanhaSeed,
        mundo: mundoSeed,
      });
      expect(abertura.length).toBeLessThanOrEqual(30000);
      expect(abertura).toContain('Hunter x Hunter');
      expect(abertura).toContain('NPCS CONFIRMADOS NA CENA');
      expect(abertura).not.toMatch(
        /One Piece|Akuma no Mi|Laugh Tale|Belly|Jujutsu|Sukuna|Naruto|Akatsuki|Dragon Ball|Esferas do Dragão|kekkei genkai|chakra|feiticeiro/i,
      );
    }
  });

  test('conteúdo do universo tem tradução em inglês e espanhol', () => {
    expect(traduzirLivre('en', 'Caçadores e Nen')).toBe('Hunters and Nen');
    expect(traduzirLivre('es', 'Formiga Quimera')).toBe('Hormiga Quimera');
    expect(traduzirLivre('en', 'Sem aptidão para o Nen')).toBe(
      'Unable to use Nen',
    );
    expect(traduzirLivre('en', 'Olhos Escarlates')).toBe('Scarlet Eyes');
    expect(traduzirLivre('en', 'Reforço')).toBe('Enhancement');
    expect(traduzirLivre('es', 'Transmutação')).toBe('Transmutación');
    expect(traduzirLivre('en', 'Entrar para a Trupe Fantasma')).toBe(
      'Join the Phantom Troupe',
    );
    expect(traduzirLivre('pt', 'Técnica de Nen')).toBe('Técnica de Nen');
  });
});

function criarEstadoInicialHxH(ponto) {
  return hxh.knowledge.criarEstadoInicial(ponto, Date.now(), {
    seed: `seed-${ponto}`,
  });
}

function tracosDe(poderes) {
  return (poderes.tracos || []).map(traco => traco.id);
}

describe('nascimento e origem em Hunter x Hunter', () => {
  const personagemBase = criarPersonagem(
    {
      nome: 'Caçador Nascimento',
      estiloLutaId: 'punho-do-cacador',
      atributos: ATRIBUTOS,
    },
    hxh,
  );
  let cacheNascimentos = null;

  function nascimentosPorSeed() {
    if (cacheNascimentos) {
      return cacheNascimentos;
    }
    const lista = [];
    for (let i = 0; i < 480; i += 1) {
      const seed = `nasc-hxh-${i}`;
      const inicio = hxh.knowledge.criarInicioCampanha({
        universo: hxh,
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

  test('distribui as origens e respeita traços, Nen e Hatsu iniciais', () => {
    const lista = nascimentosPorSeed();
    const origens = new Set(lista.map(item => item.poderes.origemId));
    [
      'comum',
      'aprendiz-nen',
      'zoldyck',
      'kurta',
      'quimera',
      'herdeiro',
      'sem-nen',
    ].forEach(origem => {
      expect(origens.has(origem)).toBe(true);
    });

    const semNen = lista.filter(item => item.poderes.origemId === 'sem-nen');
    expect(semNen.length).toBeGreaterThan(0);
    semNen.forEach(item => {
      expect(item.poderes.podeUsarEnergia).toBe(false);
      expect(item.poderes.fruta).toBeNull();
      expect(item.poderes.haki).toEqual({
        observacao: 0,
        armamento: 0,
        rei: 0,
      });
    });

    const elegiveis = [
      'remote-punch',
      'doctors-judgment',
      'aura-burst',
      'battle-waltz',
      'snake-arm',
      'biohazard',
      'body-and-soul',
      'erigeron',
    ];
    const comHatsu = lista.filter(item => item.poderes.fruta);
    expect(comHatsu.length).toBeGreaterThan(0);
    comHatsu.forEach(item => {
      expect(elegiveis).toContain(item.poderes.fruta);
      expect(item.poderes.podeUsarEnergia).not.toBe(false);
    });

    const porTraco = id =>
      lista.filter(item => tracosDe(item.poderes).includes(id));
    const olhos = porTraco('olhos-escarlates');
    expect(olhos.length).toBeGreaterThan(0);
    olhos.forEach(item => {
      expect(item.poderes.origemId).toBe('kurta');
      expect(item.poderes.haki).toEqual({
        observacao: 1,
        armamento: 2,
        rei: 1,
      });
    });
    const assassino = porTraco('treinamento-assassino');
    expect(assassino.length).toBeGreaterThan(0);
    assassino.forEach(item => {
      expect(item.poderes.origemId).toBe('zoldyck');
      expect(item.poderes.haki).toEqual({
        observacao: 2,
        armamento: 2,
        rei: 0,
      });
    });
    const instinto = porTraco('instinto-quimera');
    expect(instinto.length).toBeGreaterThan(0);
    instinto.forEach(item => {
      expect(item.poderes.origemId).toBe('quimera');
      expect(item.poderes.haki).toEqual({
        observacao: 1,
        armamento: 2,
        rei: 0,
      });
    });
    const abertura = porTraco('abertura-natural');
    expect(abertura.length).toBeGreaterThan(0);
    abertura.forEach(item => {
      expect(['comum', 'herdeiro']).toContain(item.poderes.origemId);
    });
    const genio = porTraco('genio-nen');
    expect(genio.length).toBeGreaterThan(0);
    genio.forEach(item => {
      expect(['aprendiz-nen', 'comum', 'herdeiro']).toContain(
        item.poderes.origemId,
      );
    });
  });

  test('sem aptidão para o Nen bloqueia Nen e Hatsu no estado e no validador', () => {
    const lista = nascimentosPorSeed();
    const escolhido = lista.find(
      item => item.poderes.origemId === 'sem-nen',
    );
    expect(escolhido).toBeTruthy();
    const campanha = criarCampanha({
      universo: hxh,
      personagem: personagemBase,
      inicio: escolhido.inicio,
    });
    const mundo = hxh.knowledge.criarEstadoInicial(
      campanha.inicio.pontoDaTimeline || 'exame-hunter',
      Date.now(),
      {
        seed: escolhido.seed,
        poderesIniciais: campanha.inicio.poderesIniciais,
      },
    );
    expect(mundo.jogador.origemId).toBe('sem-nen');
    expect(mundo.jogador.origemNome).toBe('Sem aptidão para o Nen');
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
        frutaComida: 'jajanken',
        haki: { observacao: 2, armamento: 1 },
      },
      {
        universo: hxh,
        acao: 'Tentar usar Nen e aprender um Hatsu.',
        personagem: personagemBase,
        locaisValidos: hxh.locais.map(local => local.id),
        locais: hxh.locais,
        npcs: hxh.npcs,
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
      /pode usar nen nem t.*cnicas/i,
    );

    const prompt = montarPrompt({
      universo: hxh,
      personagem: personagemBase,
      memoria: criarMemoria(),
      acao: 'Observar o porto.',
      localAtual: 'exame-hunter',
      missoes: campanha.missoes,
      mundo,
      campanha,
    });
    expect(prompt.length).toBeLessThanOrEqual(30000);
    expect(prompt).toContain('Sem aptidão para o Nen');
    expect(prompt).toMatch(/N.O pode usar nen/i);
  });

  test('Hatsu inicial aparece no estado e no prompt; objetivo é aberto', () => {
    const lista = nascimentosPorSeed();
    const escolhido = lista.find(item => item.poderes.fruta);
    expect(escolhido).toBeTruthy();
    const campanha = criarCampanha({
      universo: hxh,
      personagem: personagemBase,
      inicio: escolhido.inicio,
    });
    expect(campanha.objetivoCentral).toMatch(/Continente Escuro/);
    const mundo = hxh.knowledge.criarEstadoInicial(
      campanha.inicio.pontoDaTimeline || 'exame-hunter',
      Date.now(),
      {
        seed: escolhido.seed,
        poderesIniciais: campanha.inicio.poderesIniciais,
      },
    );
    const hatsu = hxh.knowledge.getFruta(escolhido.poderes.fruta);
    expect(mundo.jogador.fruta).toBe(hatsu.id);
    expect(mundo.frutas[hatsu.id].dono).toBe('jogador');

    const prompt = montarPrompt({
      universo: hxh,
      personagem: personagemBase,
      memoria: criarMemoria(),
      acao: 'Treinar o Hatsu.',
      localAtual: 'exame-hunter',
      missoes: campanha.missoes,
      mundo,
      campanha,
    });
    expect(prompt).toContain(`Técnica: ${hatsu.nome}`);
    expect(prompt).toMatch(/Origem: /);
    expect(prompt).toMatch(
      /tornar-se um Hunter lendário e alcançar o Continente Escuro/i,
    );
    expect(prompt).toMatch(/exige bondade nem lealdade/i);
    expect(prompt).toMatch(/Trupe Fantasma/);
    expect(prompt).toMatch(/herói, anti-herói ou vilão/i);
  });

  test('permite começar na Trupe Fantasma ou na Associação Hunter sem travar a moral', () => {
    const lista = [];
    for (let i = 0; i < 520; i += 1) {
      const seed = `vinculo-hxh-${i}`;
      const inicio = hxh.knowledge.criarInicioCampanha({
        universo: hxh,
        personagem: personagemBase,
        seed,
      });
      if (
        inicio.vinculo === 'trupe-fantasma' ||
        inicio.vinculo === 'associacao'
      ) {
        lista.push({ seed, inicio });
      }
    }
    const trupe = lista.find(item => item.inicio.vinculo === 'trupe-fantasma');
    const associacao = lista.find(item => item.inicio.vinculo === 'associacao');
    expect(trupe).toBeTruthy();
    expect(associacao).toBeTruthy();
    expect(trupe.inicio.vinculoTitulo).toBe('Membro da Trupe Fantasma');
    expect(trupe.inicio.npcs.length).toBeGreaterThan(0);
    trupe.inicio.npcs.forEach(npc => {
      expect(npc.tripulacao).toBe('Trupe Fantasma');
    });
    expect(trupe.inicio.divergencias.join(' ')).toMatch(
      /não dita sua moral nem seu objetivo/i,
    );
    expect(associacao.inicio.vinculoTitulo).toBe('Caçador da Associação');
    expect(associacao.inicio.npcs.length).toBeGreaterThan(0);
    associacao.inicio.npcs.forEach(npc => {
      expect(npc.tripulacao).toBe('Associação Hunter');
    });
  });

  test('abertura é determinística pela seed e traduz origens e traços', () => {
    const a = hxh.knowledge.criarInicioCampanha({
      universo: hxh,
      personagem: personagemBase,
      seed: 'hxh-fixo',
    });
    const b = hxh.knowledge.criarInicioCampanha({
      universo: hxh,
      personagem: personagemBase,
      seed: 'hxh-fixo',
    });
    expect(a.abertura).toBe(b.abertura);
    expect(a.poderesIniciais).toEqual(b.poderesIniciais);
    expect(a.localId).toBeTruthy();
    expect(Array.isArray(a.npcs)).toBe(true);
    expect(traduzirLivre('en', 'Clã Kurta')).toBe('Kurta clan');
    expect(traduzirLivre('es', 'Aprendiz de Nen')).toBe('Aprendiz de Nen');
  });
});
