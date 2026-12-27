/* eslint-env node */
/**
 * Gera a base de conhecimento do universo Hunter x Hunter a partir dos
 * snapshots locais em backups/hxh-api/:
 *  - AniList (GraphQL): personagens do mangá (inclui o arco de Sucessão),
 *    descrições, imagens e dubladores japoneses;
 *  - Kitsu (REST): nomes japoneses e conferência de personagens;
 *  - Hunterpedia (Fandom, MediaWiki API): tipo de Nen, Hatsu, afiliação,
 *    ocupação e status extraídos do infobox de cada personagem.
 *
 * Uso: node scripts/importHxHApi.js
 * Saída: src/universes/hunterxhunter/knowledge/{characters,islands,frutas,haki,timeline}.json
 *
 * O script é determinístico: a mesma entrada produz os mesmos arquivos.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SNAPSHOT_DIR = path.join(ROOT, 'backups', 'hxh-api');
const OUT_DIR = path.join(
  ROOT,
  'src',
  'universes',
  'hunterxhunter',
  'knowledge',
);
const VERSAO_BASE = '1.0.0';

function ler(relativo) {
  const caminho = path.join(SNAPSHOT_DIR, relativo);
  if (!fs.existsSync(caminho)) {
    throw new Error(
      `Snapshot ausente: ${caminho}. Baixe os dados de Hunter x Hunter para backups/hxh-api.`,
    );
  }
  let conteudo = fs.readFileSync(caminho, 'utf8');
  if (conteudo.charCodeAt(0) === 0xfeff) {
    conteudo = conteudo.slice(1);
  }
  return JSON.parse(conteudo);
}

function slugify(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function norm(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function limpar(valor, max = 240) {
  if (typeof valor !== 'string') {
    return '';
  }
  const s = valor
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return s.slice(0, max);
}

function limparDescricaoAnilist(texto, max = 240) {
  if (typeof texto !== 'string') {
    return '';
  }
  let s = texto
    .replace(/~![\s\S]*?!~/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*|__|~~/g, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
  return s.slice(0, max);
}

const NEN_TIPOS_PT = [
  ['Specialization', 'Especialização'],
  ['Enhancement', 'Reforço'],
  ['Transmutation', 'Transmutação'],
  ['Conjuration', 'Materialização'],
  ['Manipulation', 'Manipulação'],
  ['Emission', 'Emissão'],
  ['Unknown', 'Desconhecido'],
];

function traduzirNenTipo(raw) {
  if (!raw) {
    return 'Desconhecido';
  }
  const s = String(raw).split('||')[0].trim();
  if (!s) {
    return 'Desconhecido';
  }
  const tokens = [];
  NEN_TIPOS_PT.forEach(([en, pt]) => {
    if (s.includes(en) && !tokens.includes(pt)) {
      tokens.push(pt);
    }
  });
  let extra = s;
  NEN_TIPOS_PT.forEach(([en]) => {
    extra = extra.split(en).join(' ');
  });
  extra = extra
    .replace(/When eyes are scarlet/gi, 'com olhos escarlates')
    .replace(/Since lost/gi, 'desde que perdeu')
    .replace(/Formerly/gi, 'anteriormente')
    .replace(/[()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const base = tokens.length ? tokens.join(' / ') : 'Desconhecido';
  return `${base}${extra && extra.toLowerCase() !== 'unknown' ? ` (${extra})` : ''}`.slice(
    0,
    80,
  );
}

const LOCAIS = [
  {
    id: 'ilha-da-baleia',
    nome: 'Ilha da Baleia',
    tipo: 'Ilha',
    regiao: 'Mundo Conhecido',
    descricao:
      'Ilha natal de Gon Freecss, com porto de pescadores, morros verdes e a árvore gigante que marca o horizonte. É de onde partem muitos jovens em busca do Exame Hunter.',
    perigo: 'Baixo',
  },
  {
    id: 'exame-hunter',
    nome: 'Local do Exame Hunter',
    tipo: 'Prova',
    regiao: 'Mundo Conhecido',
    descricao:
      'Local itinerante do Exame Hunter, escolhido a cada ano pela Associação. Florestas, túneis, torres e armadilhas separam os candidatos que sobrevivem dos que desistem.',
    perigo: 'Alto',
  },
  {
    id: 'torre-do-ceu',
    nome: 'Torre do Céu',
    tipo: 'Arena',
    regiao: 'Mundo Conhecido',
    descricao:
      'A Heavens Arena: uma torre de 200 andares onde lutadores brigam por prêmios em dinheiro e, nos andares superiores, aprendem os princípios do Nen.',
    perigo: 'Médio',
  },
  {
    id: 'cidade-de-yorknew',
    nome: 'Cidade de Yorknew',
    tipo: 'Cidade',
    regiao: 'Mundo Conhecido',
    descricao:
      'Uma metrópole dominada por mafiosos, leilões secretos e pela Trupe Fantasma. À noite, os letreiros escondem mais acordos do que anúncios.',
    perigo: 'Alto',
  },
  {
    id: 'ilha-greed',
    nome: 'Ilha Greed',
    tipo: 'Ilha',
    regiao: 'Mundo Conhecido',
    descricao:
      'O mundo dentro do jogo Greed Island, criado com Nen. Cartas, monstros e missões transformam cada dia em uma caçada por tesouros raros.',
    perigo: 'Alto',
  },
  {
    id: 'quilombo-das-formigas',
    nome: 'Quilombo das Formigas',
    tipo: 'Território',
    regiao: 'NGL',
    descricao:
      'O território das Formigas Quimera: floresta fechada, ninhos subterrâneos e uma hierarquia de predadores que devora tudo para evoluir.',
    perigo: 'Alto',
  },
  {
    id: 'mansao-zoldyck',
    nome: 'Mansão Zoldyck',
    tipo: 'Mansão',
    regiao: 'Mundo Conhecido',
    descricao:
      'A propriedade da Família Zoldyck, protegida por portões gigantes, criaturas treinadas e empregados leais. Poucos visitantes saem ilesos.',
    perigo: 'Médio',
  },
  {
    id: 'navio-black-whale',
    nome: 'Navio Black Whale',
    tipo: 'Navio',
    regiao: 'Kakin',
    descricao:
      'O navio colossal que leva os príncipes de Kakin, caçadores e criminosos rumo ao Continente Escuro — e um campo de batalha da Guerra de Sucessão.',
    perigo: 'Alto',
  },
  {
    id: 'continente-escurido',
    nome: 'Continente Escuro',
    tipo: 'Continente',
    regiao: 'Continente Escuro',
    descricao:
      'O continente além do mapa conhecido, cheio de criaturas gigantescas, tesouros e perigos que desafiam a lógica do Nen. Oficialmente, quase todas as expedições terminam em desastre.',
    perigo: 'Alto',
  },
];

// Catálogo de Hatsu (técnicas de Nen) derivado dos campos "abilities" da
// Hunterpedia e do payload comunitário, com curadoria de nomes e descrições.
const HATSU = [
  { id: 'jajanken', nome: 'Jajanken', tipo: 'Reforço', poder: 'Concentra aura no punho e escolhe entre Pedra (impacto), Papel (rajada de aura) ou Tesoura (corte).', usuarios: ['gon-freecss'] },
  { id: 'bungee-gum', nome: 'Bungee Gum', tipo: 'Transmutação', poder: 'Aura elástica e grudenta que imita borracha e chiclete.', usuarios: ['hisoka-morow'] },
  { id: 'texture-surprise', nome: 'Texture Surprise', tipo: 'Transmutação', poder: 'Cobre superfícies com uma camada de aura que imita texturas e mensagens.', usuarios: ['hisoka-morow'] },
  { id: 'lightning-palm', nome: 'Lightning Palm', tipo: 'Transmutação', poder: 'Eletrifica a aura na palma da mão para choques e golpes elétricos.', usuarios: ['killua-zoldyck'] },
  { id: 'thunderbolt', nome: 'Thunderbolt', tipo: 'Transmutação', poder: 'Lança uma descarga elétrica à distância com aura transformada em eletricidade.', usuarios: ['killua-zoldyck'] },
  { id: 'godspeed', nome: 'Godspeed', tipo: 'Transmutação', poder: 'Reveste o corpo de eletricidade e reage em velocidade sobre-humana; Whirlwind e Speed of Lightning são aplicações.', usuarios: ['killua-zoldyck'] },
  { id: 'chain-jail', nome: 'Chain Jail', tipo: 'Materialização', poder: 'Corrente que prende o alvo com força absoluta, mas só pode ser usada contra a Trupe Fantasma.', usuarios: ['kurapika'] },
  { id: 'dowsing-chain', nome: 'Dowsing Chain', tipo: 'Materialização', poder: 'Corrente que rastreia pessoas e detecta mentiras.', usuarios: ['kurapika'] },
  { id: 'judgment-chain', nome: 'Judgment Chain', tipo: 'Materialização', poder: 'Corrente com uma lâmina que impõe uma regra ao coração do alvo.', usuarios: ['kurapika'] },
  { id: 'holy-chain', nome: 'Holy Chain', tipo: 'Materialização', poder: 'Corrente que acelera a cura de ferimentos.', usuarios: ['kurapika'] },
  { id: 'steal-chain', nome: 'Steal Chain', tipo: 'Materialização', poder: 'Corrente que rouba temporariamente o Hatsu de outro usuário de Nen.', usuarios: ['kurapika'] },
  { id: 'emperor-time', nome: 'Emperor Time', tipo: 'Especialização', poder: 'Desperta todos os tipos de Nen, mas consome a expectativa de vida enquanto os olhos escarlates estão ativos.', usuarios: ['kurapika'] },
  { id: 'remote-punch', nome: 'Remote Punch', tipo: 'Emissão', poder: 'Projeta um punho de aura à distância.', usuarios: ['leorio-paradinight', 'ging-freecss'], elegivelInicial: true },
  { id: 'doctors-judgment', nome: "Doctor's Judgment", tipo: 'Emissão', poder: 'Usa aura emitida para diagnóstico e tratamento médico.', usuarios: ['leorio-paradinight'], elegivelInicial: true },
  { id: 'skill-hunter', nome: 'Skill Hunter', tipo: 'Especialização', poder: 'Rouba o Hatsu de outros usuários ao cumprir condições e o guarda em um livro.', usuarios: ['chrollo-lucilfer'] },
  { id: 'indoor-fish', nome: 'Indoor Fish', tipo: 'Especialização', poder: 'Invoca peixes de aura que devoram o alvo em espaços fechados.', usuarios: ['chrollo-lucilfer'] },
  { id: 'fun-fun-cloth', nome: 'Fun Fun Cloth', tipo: 'Especialização', poder: 'Um manto de aura que encolhe e guarda o que cobre.', usuarios: ['chrollo-lucilfer'] },
  { id: 'gallery-fake', nome: 'Gallery Fake', tipo: 'Especialização', poder: 'Cria cópias perfeitas de objetos por um dia.', usuarios: ['kortopi', 'chrollo-lucilfer'] },
  { id: 'blinky', nome: 'Blinky', tipo: 'Materialização', poder: 'Aspirador de aura que suga objetos e coisas que a usuária considera descartáveis.', usuarios: ['shizuku-murasaki'] },
  { id: 'ripper-cyclotron', nome: 'Ripper Cyclotron', tipo: 'Reforço', poder: 'Gira o braço para acumular aura e desferir um soco devastador.', usuarios: ['phinks-magcub'] },
  { id: 'pain-packer', nome: 'Pain Packer', tipo: 'Transmutação', poder: 'Transforma a dor recebida em uma armadura de aura que devolve o dano.', usuarios: ['feitan-portor'] },
  { id: 'rising-sun', nome: 'Rising Sun', tipo: 'Transmutação', poder: 'Cria um sol de aura incandescente que incinera tudo ao redor.', usuarios: ['feitan-portor'] },
  { id: 'big-bang-impact', nome: 'Big Bang Impact', tipo: 'Reforço', poder: 'Soco concentrado de aura com poder de explosão.', usuarios: ['uvogin'] },
  { id: 'nen-stitches', nome: 'Nen Stitches', tipo: 'Transmutação', poder: 'Fios de aura que costuram ferimentos e objetos.', usuarios: ['machi-komacine'] },
  { id: 'psychometry', nome: 'Psychometry', tipo: 'Especialização', poder: 'Lê memórias de objetos ao tocá-los.', usuarios: ['pakunoda'] },
  { id: 'memory-bomb', nome: 'Memory Bomb', tipo: 'Especialização', poder: 'Dispara memórias em forma de bala de aura.', usuarios: ['pakunoda'] },
  { id: 'hundred-type-guanyin', nome: '100-Type Guanyin Bodhisattva', tipo: 'Reforço', poder: 'Manifesta cem braços de aura que golpeiam em sequência.', usuarios: ['isaac-netero'] },
  { id: 'zero-hand', nome: 'Zero Hand', tipo: 'Reforço', poder: 'Libera toda a aura restante em um único feixe devastador.', usuarios: ['isaac-netero'] },
  { id: 'terpsichora', nome: 'Terpsichora', tipo: 'Especialização', poder: 'Manipula o corpo da usuária como uma marionete para lutar além dos limites.', usuarios: ['neferpitou'] },
  { id: 'doctor-blythe', nome: 'Doctor Blythe', tipo: 'Especialização', poder: 'Manifesta uma boneca cirurgiã para tratar ferimentos graves.', usuarios: ['neferpitou'] },
  { id: 'aura-synthesis', nome: 'Aura Synthesis', tipo: 'Emissão', poder: 'Absorve aura e potencial de quem devora, crescendo em poder.', usuarios: ['meruem'] },
  { id: 'rage-blast', nome: 'Rage Blast', tipo: 'Emissão', poder: 'Dispara uma explosão de aura em forma de leque.', usuarios: ['meruem', 'menthuthuyoupi'] },
  { id: 'photon', nome: 'Photon', tipo: 'Emissão', poder: 'Dispara pequenas rajadas de aura em sequência.', usuarios: ['meruem'] },
  { id: 'crazy-slots', nome: 'Crazy Slots', tipo: 'Materialização', poder: 'Sorteia uma arma aleatória de um slot numerado; a arma fica mais forte conforme a sorte.', usuarios: ['kite'] },
  { id: 'hakoware', nome: 'Hakoware', tipo: 'Materialização', poder: 'Marca o alvo com juros de aura: quanto mais tempo passa, mais aura é cobrada até a falência.', usuarios: ['knuckle-bine'] },
  { id: 'deep-purple', nome: 'Deep Purple', tipo: 'Manipulação', poder: 'Cria soldados de fumaça de aura que obedecem ao usuário.', usuarios: ['morel-mackernasey'] },
  { id: 'smoky-jail', nome: 'Smoky Jail', tipo: 'Manipulação', poder: 'Prende alguém dentro de uma jaula de fumaça de aura.', usuarios: ['morel-mackernasey'] },
  { id: 'perfect-plan', nome: 'Perfect Plan', tipo: 'Especialização', poder: 'Torna o usuário invisível e indetectável ao prender a respiração.', usuarios: ['meleoron'] },
  { id: 'gods-accomplice', nome: "God's Accomplice", tipo: 'Especialização', poder: 'Estende a invisibilidade de Perfect Plan a quem o usuário tocar.', usuarios: ['meleoron'] },
  { id: 'little-flower', nome: 'Little Flower', tipo: 'Materialização', poder: 'Marca o alvo com uma flor de aura que explode após uma contagem.', usuarios: ['genthru'] },
  { id: 'countdown', nome: 'Countdown', tipo: 'Materialização', poder: 'Imprime uma contagem regressiva de aura no alvo até a explosão.', usuarios: ['genthru'] },
  { id: 'exorcism', nome: 'Exorcism', tipo: 'Materialização', poder: 'Exorciza maldições e efeitos de Nen.', usuarios: ['abengane'] },
  { id: 'cross-game', nome: 'Cross Game', tipo: 'Emissão', poder: 'Cria barreiras e prisões de aura e obriga o alvo a um jogo de perguntas.', usuarios: ['mizaistom-nana'] },
  { id: 'hide-and-seek', nome: 'Hide and Seek', tipo: 'Emissão', poder: 'Cria um portal de aura para um espaço escondido; Scream teleporta o alvo para fora.', usuarios: ['knov'] },
  { id: 'magical-esthetician', nome: 'Magical Esthetician', tipo: 'Transmutação', poder: 'Massageia e remodela o corpo com aura, podendo rejuvenescer ou curar.', usuarios: ['biscuit-krueger'] },
  { id: 'body-transformation', nome: 'Body Transformation', tipo: 'Transmutação', poder: 'Transforma o corpo em uma forma musculosa e mais forte.', usuarios: ['biscuit-krueger'] },
  { id: 'enchanting-music', nome: 'Enchanting Music', tipo: 'Emissão', poder: 'Toca uma melodia de aura que induz emoções e revela intenções.', usuarios: ['senritsu'] },
  { id: 'lovely-ghostwriter', nome: 'Lovely Ghostwriter', tipo: 'Especialização', poder: 'Escreve previsões do futuro em forma de poema quando entra em transe.', usuarios: ['neon-nostrade'] },
  { id: 'laplace-devil', nome: 'Laplace Devil', tipo: 'Especialização', poder: 'Manifesta um demônio de aura que revela informações e executa ordens.', usuarios: ['tserriednich-hui-guo-rou'] },
  { id: 'contagion', nome: 'Contagion', tipo: 'Especialização', poder: 'Espalha o Nen por contato, transformando quem é infectado em aliado da usuária.', usuarios: ['morena-prudo'] },
  { id: 'cats-name', nome: "Cat's Name", tipo: 'Especialização', poder: 'Invoca um gato de aura que mata quem responder errado à pergunta do usuário.', usuarios: ['camilla-hui-guo-rou'] },
  { id: 'benjamin-baton', nome: 'Benjamin Baton', tipo: 'Especialização', poder: 'Herda os Hatsu dos soldados de Benjamin após a morte deles.', usuarios: ['benjamin-hui-guo-rou'] },
  { id: 'grimmel-dissonance', nome: 'Grimmel the Dissonance', tipo: 'Especialização', poder: 'Dispara flechas de aura que seguem regras do grupo.', usuarios: ['halkenburg-hui-guo-rou'] },
  { id: 'dragon-dive', nome: 'Dragon Dive', tipo: 'Emissão', poder: 'Dispara rajadas de aura em forma de dragão do alto.', usuarios: ['zeno-zoldyck'] },
  { id: 'explosive-orbs', nome: 'Explosive Orbs', tipo: 'Emissão', poder: 'Cria orbes de aura explosivos à distância.', usuarios: ['silva-zoldyck'] },
  { id: 'needle-people', nome: 'Needle People', tipo: 'Manipulação', poder: 'Espeta agulhas de aura em pessoas para controlar seus corpos.', usuarios: ['illumi-zoldyck'] },
  { id: 'aura-burst', nome: 'Aura Burst', tipo: 'Emissão', poder: 'Dispara um jato bruto de aura pelas mãos.', usuarios: ['riehlvelt'], elegivelInicial: true },
  { id: 'battle-waltz', nome: 'Battle Waltz', tipo: 'Reforço', poder: 'Gira o corpo com aura para criar um redemoinho de golpes.', usuarios: ['gido'], elegivelInicial: true },
  { id: 'snake-arm', nome: 'Snake Arm', tipo: 'Transmutação', poder: 'Alonga e fortalece o braço como uma serpente de aura.', usuarios: ['gel'], elegivelInicial: true },
  { id: 'biohazard', nome: 'Biohazard', tipo: 'Materialização', poder: 'Cria uma nuvem tóxica de aura em área.', usuarios: ['hinrigh-biganduffno'], elegivelInicial: true },
  { id: 'body-and-soul', nome: 'Body and Soul', tipo: 'Emissão', poder: 'Dispara a própria aura para ler e atacar o alvo.', usuarios: ['lynch-fullbokko'], elegivelInicial: true },
  { id: 'erigeron', nome: 'Erigeron', tipo: 'Reforço', poder: 'Concentra aura para aumentar o poder de golpes e projéteis.', usuarios: ['bill'], elegivelInicial: true },
  { id: 'double-machine-gun', nome: 'Double Machine Gun', tipo: 'Emissão', poder: 'Dispara rajadas rápidas de balas de aura pelos dois punhos.', usuarios: ['franklin-bordeaux'] },
  { id: 'black-voice', nome: 'Black Voice', tipo: 'Manipulação', poder: 'Usa um celular e antenas de aura para controlar o corpo de quem recebe a chamada.', usuarios: ['shalnark-ryuseih', 'chrollo-lucilfer'] },
  { id: 'autopilot', nome: 'Autopilot', tipo: 'Manipulação', poder: 'Assume o controle do próprio corpo com uma programação definida, lutando em piloto automático.', usuarios: ['shalnark-ryuseih'] },
  { id: 'hanzo-skill-4', nome: 'Hanzo Skill 4', tipo: 'Transmutação', poder: 'Técnica ninja de Hanzo que combina velocidade, fumaça e ilusões para confundir o alvo.', usuarios: ['hanzou'] },
  { id: 'eleven-black-children', nome: 'Eleven Black Children', tipo: 'Emissão', poder: 'Cria onze pequenos bonecos de aura que rastreiam e atacam o alvo.', usuarios: ['sachmono-tocino'] },
  { id: 'three-monkeys', nome: 'Three Monkeys', tipo: 'Desconhecido', poder: 'Três macacos de aura que auxiliam o usuário em combate e tarefas.', usuarios: ['saiyuu'] },
];

// Hatsu icônicos têm dono canônico desde o início; os demais ficam livres
// para serem aprendidos/despertados durante a história.
const DONOS_HATSU = {
  jajanken: 'gon-freecss',
  'bungee-gum': 'hisoka-morow',
  'texture-surprise': 'hisoka-morow',
  'chain-jail': 'kurapika',
  'judgment-chain': 'kurapika',
  'emperor-time': 'kurapika',
  'lightning-palm': 'killua-zoldyck',
  godspeed: 'killua-zoldyck',
  'skill-hunter': 'chrollo-lucilfer',
  'hundred-type-guanyin': 'isaac-netero',
  'zero-hand': 'isaac-netero',
  terpsichora: 'neferpitou',
  'aura-synthesis': 'meruem',
  'rage-blast': 'meruem',
  'crazy-slots': 'kite',
  hakoware: 'knuckle-bine',
  'deep-purple': 'morel-mackernasey',
  'perfect-plan': 'meleoron',
  'little-flower': 'genthru',
  'laplace-devil': 'tserriednich-hui-guo-rou',
  contagion: 'morena-prudo',
  'cats-name': 'camilla-hui-guo-rou',
  'benjamin-baton': 'benjamin-hui-guo-rou',
  'grimmel-dissonance': 'halkenburg-hui-guo-rou',
  'pain-packer': 'feitan-portor',
  'big-bang-impact': 'uvogin',
  blinky: 'shizuku-murasaki',
  'ripper-cyclotron': 'phinks-magcub',
  'magical-esthetician': 'biscuit-krueger',
  'cross-game': 'mizaistom-nana',
  'hide-and-seek': 'knov',
  'dragon-dive': 'zeno-zoldyck',
  'explosive-orbs': 'silva-zoldyck',
  'needle-people': 'illumi-zoldyck',
};

function localPadrao(nome, fandom) {
  const afiliacao = String(fandom?.affiliation || '').toLowerCase();
  const ocupacao = String(fandom?.occupation || '').toLowerCase();
  const texto = `${afiliacao} ${ocupacao}`;
  const nomeLower = String(nome || '').toLowerCase();
  if (/hui guo rou/.test(nomeLower) || /kakin/.test(texto)) {
    return 'navio-black-whale';
  }
  if (/phantom troupe|troupe/.test(texto)) {
    return 'cidade-de-yorknew';
  }
  if (/zoldyck/.test(texto) || /zoldyck/.test(nomeLower)) {
    return 'mansao-zoldyck';
  }
  if (/chimera ant/.test(texto) || /chimera/.test(nomeLower)) {
    return 'quilombo-das-formigas';
  }
  if (/hunter association/.test(texto)) {
    return 'exame-hunter';
  }
  if (/greed island/.test(texto)) {
    return 'ilha-greed';
  }
  if (/heavens arena/.test(texto)) {
    return 'torre-do-ceu';
  }
  return 'cidade-de-yorknew';
}

function gerarPersonagens({ anilist, kitsu, fandom, animeVa }) {
  const kitsuPorNome = new Map();
  (kitsu?.items || []).forEach(item => {
    const attrs = item.character?.attributes || {};
    if (attrs.canonicalName) {
      kitsuPorNome.set(norm(attrs.canonicalName), attrs);
    }
  });
  const aliasesKitsu = {
    'leorio paradinight': 'leorio paladiknight',
    hanzou: 'hanzo',
  };
  const fandomChars = fandom?.characters || {};
  const fandomPorNorm = new Map();
  Object.entries(fandomChars).forEach(([nome, info]) => {
    fandomPorNorm.set(norm(nome), info);
  });

  const hatsuPorUsuario = new Map();
  HATSU.forEach(h => {
    (h.usuarios || []).forEach(uid => {
      if (!hatsuPorUsuario.has(uid)) {
        hatsuPorUsuario.set(uid, []);
      }
      hatsuPorUsuario.get(uid).push(h.nome);
    });
  });

  const usados = new Set();
  const personagens = (anilist.items || []).map(item => {
    const node = item.node || {};
    const nome = limpar(node.name?.full || '', 80) || `Personagem ${node.id}`;
    let id = slugify(nome) || `personagem-${node.id}`;
    if (usados.has(id)) {
      let n = 2;
      while (usados.has(`${id}-${n}`)) {
        n += 1;
      }
      id = `${id}-${n}`;
    }
    usados.add(id);

    const f =
      fandomChars[nome] ||
      fandomPorNorm.get(norm(nome)) || {
        nenType: '',
        abilities: '',
        affiliation: '',
        occupation: '',
        status: '',
        gender: '',
        age: '',
        birthday: '',
        height: '',
        weight: '',
        kana: '',
      };
    const k =
      kitsuPorNome.get(norm(nome)) ||
      kitsuPorNome.get(
        norm(aliasesKitsu[norm(nome)] || ''),
      ) || null;

    const nenTipo = f.nenType
      ? traduzirNenTipo(f.nenType)
      : 'Desconhecido';
    const hatsus = hatsuPorUsuario.get(id) || [];
    const japones = limpar(k?.names?.ja_jp || f.kana || '', 60)
      .split('|')[0]
      .trim();
    const voz =
      (Array.isArray(item.voiceActors) && item.voiceActors[0]
        ? item.voiceActors[0]?.name?.full
        : null) ||
      animeVa.get(node.id) ||
      null;
    const afiliacao = limpar(f.affiliation || '', 80) || null;
    const ocupacao = limpar(f.occupation || '', 80) || null;
    const descricao = limparDescricaoAnilist(node.description || '', 240);
    const habilidadesTexto = limpar(f.abilities || '', 160);
    const papel = [nenTipo, ocupacao || afiliacao || 'Caçador']
      .filter(Boolean)
      .join(' · ')
      .slice(0, 100);
    const essencia = [
      `Nen: ${nenTipo}.`,
      ocupacao ? `Ocupação: ${ocupacao}.` : '',
      afiliacao ? `Afiliação: ${afiliacao}.` : '',
      hatsus.length
        ? `Hatsu: ${hatsus.join(', ')}.`
        : habilidadesTexto
          ? `Habilidades: ${habilidadesTexto}.`
          : '',
    ]
      .filter(Boolean)
      .join(' ')
      .slice(0, 300);

    return {
      id,
      idApi: node.id,
      nome,
      papel,
      tripulacao: afiliacao,
      local: localPadrao(nome, f),
      nenTipo,
      afiliacao,
      ocupacao,
      nomeJapones: japones || null,
      vozJaponesa: voz,
      genero: limpar(f.gender || node.gender || '', 30) || null,
      idade: limpar(f.age || node.age || '', 60) || null,
      aniversario: limpar(f.birthday || '', 60) || null,
      altura: limpar(f.height || '', 40) || null,
      peso: limpar(f.weight || '', 40) || null,
      hatsus,
      status: 'vivo',
      statusCanonico: limpar(f.status || '', 40) || null,
      descricao,
      essencia,
      imagem: node.image?.large || node.image?.medium || null,
      verificar: false,
    };
  });

  return { versaoBase: VERSAO_BASE, fonte: 'AniList + Kitsu + Hunterpedia', personagens };
}

function gerarIlhas() {
  return {
    versaoBase: VERSAO_BASE,
    fonte: 'Hunter x Hunter (curadoria)',
    ilhas: LOCAIS.map(local => ({ ...local, verificar: false })),
  };
}

function gerarFrutas() {
  return {
    versaoBase: VERSAO_BASE,
    fonte: 'Hunterpedia + comunidade HxH (curadoria)',
    frutas: HATSU.map(h => ({
      id: h.id,
      idApi: null,
      nome: h.nome,
      tipo: h.tipo,
      poder: h.poder,
      significado: '',
      usuarioAtualId: h.usuarios?.[0] || null,
      usuarios: [...(h.usuarios || [])],
      elegivelInicial: h.elegivelInicial === true,
      origem: 'hatsu',
      verificar: false,
    })),
  };
}

function gerarHaki() {
  return {
    versaoBase: VERSAO_BASE,
    tipos: [
      {
        id: 'observacao',
        nome: 'Percepção de Aura',
        descricao:
          'Ler o fluxo de aura, intenções e emoções ao redor — a base de técnicas como Gyo e En.',
      },
      {
        id: 'armamento',
        nome: 'Ren',
        descricao:
          'Explodir e moldar a própria aura para reforçar o corpo, atacar e defender.',
      },
      {
        id: 'rei',
        nome: 'Aura Especial',
        descricao:
          'Reserva excepcional de aura ou domínio de princípios avançados do Nen.',
      },
    ],
    niveis: [
      { nivel: 0, id: 'nenhum', nome: 'Nenhum' },
      { nivel: 1, id: 'desperto', nome: 'Desperto' },
      { nivel: 2, id: 'iniciante', nome: 'Iniciante' },
      { nivel: 3, id: 'intermediario', nome: 'Intermediário' },
      { nivel: 4, id: 'avancado', nome: 'Avançado' },
      { nivel: 5, id: 'mestre', nome: 'Mestre' },
    ],
  };
}

function gerarTimeline(personagens, frutas) {
  const porNome = new Map(personagens.map(p => [norm(p.nome), p]));
  const porId = new Map(personagens.map(p => [p.id, p]));
  const idsFruta = new Set(frutas.map(f => f.id));
  const faltando = new Set();

  const c = (nome, local = undefined, vivo = true) => {
    const alvo = porNome.get(norm(nome));
    if (!alvo) {
      faltando.add(nome);
      return null;
    }
    if (!vivo) {
      return [alvo.id, { vivo: false, local: null }];
    }
    return [
      alvo.id,
      {
        vivo: true,
        local: local === undefined ? alvo.local : local,
      },
    ];
  };
  const base = {};
  personagens.forEach(p => {
    base[p.id] = { vivo: true, local: p.local };
  });
  const montar = overrides => {
    const obj = {};
    Object.entries(base).forEach(([id, valor]) => {
      obj[id] = { ...valor };
    });
    overrides.filter(Boolean).forEach(([id, valor]) => {
      if (id && porId.has(id)) {
        obj[id] = { ...valor };
      }
    });
    return obj;
  };

  // Guarda só as diferenças em relação ao estado base de cada personagem
  // (vivo no local de origem). O worldState já sabe completar o que falta,
  // então a timeline fica muito menor sem mudar o estado expandido.
  const compactar = completo => {
    const diff = {};
    Object.entries(completo).forEach(([id, valor]) => {
      const referencia = base[id];
      if (!referencia) {
        return;
      }
      if (valor.vivo !== referencia.vivo) {
        diff[id] = { vivo: valor.vivo, local: valor.local };
      } else if (valor.local !== referencia.local) {
        diff[id] = { local: valor.local };
      }
    });
    return diff;
  };

  const donos = {};
  Object.entries(DONOS_HATSU).forEach(([hatsuId, donoId]) => {
    if (idsFruta.has(hatsuId) && porId.has(donoId)) {
      donos[hatsuId] = donoId;
    }
  });

  const trompe = [
    ['Chrollo Lucilfer', 'cidade-de-yorknew'],
    ['Feitan Portor', 'cidade-de-yorknew'],
    ['Machi Komacine', 'cidade-de-yorknew'],
    ['Nobunaga Hazama', 'cidade-de-yorknew'],
    ['Pakunoda', 'cidade-de-yorknew'],
    ['Uvogin', 'cidade-de-yorknew'],
    ['Shalnark Ryuseih', 'cidade-de-yorknew'],
    ['Shizuku Murasaki', 'cidade-de-yorknew'],
    ['Phinks Magcub', 'cidade-de-yorknew'],
    ['Franklin Bordeaux', 'cidade-de-yorknew'],
    ['Bonolenov Ndongo', 'cidade-de-yorknew'],
    ['Kortopi', 'cidade-de-yorknew'],
    ['Kalluto Zoldyck', 'cidade-de-yorknew'],
  ].map(([nome, local]) => c(nome, local));

  const exame = [
    c('Gon Freecss', 'exame-hunter'),
    c('Killua Zoldyck', 'exame-hunter'),
    c('Kurapika', 'exame-hunter'),
    c('Leorio Paradinight', 'exame-hunter'),
    c('Hisoka Morow', 'exame-hunter'),
    c('Tonpa', 'exame-hunter'),
    c('Satotz', 'exame-hunter'),
    c('Menchi', 'exame-hunter'),
    c('Buhara', 'exame-hunter'),
    c('Lippo', 'exame-hunter'),
    c('Hanzou', 'exame-hunter'),
    c('Ponzu', 'exame-hunter'),
    c('Isaac Netero', 'exame-hunter'),
    c('Kite', 'ilha-da-baleia'),
    c('Mito Freecss', 'ilha-da-baleia'),
    ...trompe,
  ];

  const torre = [
    c('Gon Freecss', 'torre-do-ceu'),
    c('Killua Zoldyck', 'torre-do-ceu'),
    c('Hisoka Morow', 'torre-do-ceu'),
    c('Wing', 'torre-do-ceu'),
    c('Zushi', 'torre-do-ceu'),
    c('Kurapika', 'cidade-de-yorknew'),
    c('Leorio Paradinight', 'cidade-de-yorknew'),
    c('Kite', 'ilha-da-baleia'),
    c('Mito Freecss', 'ilha-da-baleia'),
    ...trompe,
  ];

  const yorknew = [
    c('Gon Freecss', 'cidade-de-yorknew'),
    c('Killua Zoldyck', 'cidade-de-yorknew'),
    c('Kurapika', 'cidade-de-yorknew'),
    c('Leorio Paradinight', 'cidade-de-yorknew'),
    c('Hisoka Morow', 'cidade-de-yorknew'),
    c('Zeno Zoldyck', 'cidade-de-yorknew'),
    c('Silva Zoldyck', 'cidade-de-yorknew'),
    c('Illumi Zoldyck', 'cidade-de-yorknew'),
    c('Senritsu', 'cidade-de-yorknew'),
    c('Neon Nostrade', 'cidade-de-yorknew'),
    c('Basho', 'cidade-de-yorknew'),
    c('Baise', 'cidade-de-yorknew'),
    c('Squala', 'cidade-de-yorknew'),
    c('Kite', 'ilha-da-baleia'),
    c('Mito Freecss', 'ilha-da-baleia'),
    ...trompe,
  ];

  const greed = [
    c('Gon Freecss', 'ilha-greed'),
    c('Killua Zoldyck', 'ilha-greed'),
    c('Biscuit Krueger', 'ilha-greed'),
    c('Hisoka Morow', 'ilha-greed'),
    c('Genthru', 'ilha-greed'),
    c('Bara', 'ilha-greed'),
    c('Sub', 'ilha-greed'),
    c('Abengane', 'ilha-greed'),
    c('Razor', 'ilha-greed'),
    c('Goreinu', 'ilha-greed'),
    c('Tsezguerra', 'ilha-greed'),
    c('Binolt', 'ilha-greed'),
    c('Kess', 'ilha-greed'),
    c('Kurapika', 'cidade-de-yorknew'),
    c('Leorio Paradinight', 'cidade-de-yorknew'),
    c('Kite', 'ilha-da-baleia'),
    c('Mito Freecss', 'ilha-da-baleia'),
    ...trompe,
    c('Uvogin', null, false),
    c('Pakunoda', null, false),
  ];

  const chimera = [
    c('Gon Freecss', 'quilombo-das-formigas'),
    c('Killua Zoldyck', 'quilombo-das-formigas'),
    c('Kite', 'quilombo-das-formigas'),
    c('Neferpitou', 'quilombo-das-formigas'),
    c('Meruem', 'quilombo-das-formigas'),
    c('Shaiapouf', 'quilombo-das-formigas'),
    c('Menthuthuyoupi', 'quilombo-das-formigas'),
    c('Cheetu', 'quilombo-das-formigas'),
    c('Colt', 'quilombo-das-formigas'),
    c('Ikalgo', 'quilombo-das-formigas'),
    c('Meleoron', 'quilombo-das-formigas'),
    c('Knuckle Bine', 'quilombo-das-formigas'),
    c('Shoot McMahon', 'quilombo-das-formigas'),
    c('Morel Mackernasey', 'quilombo-das-formigas'),
    c('Knov', 'quilombo-das-formigas'),
    c('Palm Siberia', 'quilombo-das-formigas'),
    c('Komugi', 'quilombo-das-formigas'),
    c('Welfin', 'quilombo-das-formigas'),
    c('Leol', 'quilombo-das-formigas'),
    c('Rammot', 'quilombo-das-formigas'),
    c('Zazan', 'quilombo-das-formigas'),
    c('Chimera Ant no Joou', 'quilombo-das-formigas'),
    c('Isaac Netero', 'quilombo-das-formigas'),
    c('Zeno Zoldyck', 'quilombo-das-formigas'),
    c('Kurapika', 'cidade-de-yorknew'),
    c('Leorio Paradinight', 'cidade-de-yorknew'),
    c('Hisoka Morow', 'cidade-de-yorknew'),
    ...trompe,
    c('Uvogin', null, false),
    c('Pakunoda', null, false),
  ];

  const sucessao = [
    c('Gon Freecss', 'ilha-da-baleia'),
    c('Killua Zoldyck', 'ilha-da-baleia'),
    c('Alluka Zoldyck', 'ilha-da-baleia'),
    c('Biscuit Krueger', 'ilha-da-baleia'),
    c('Mito Freecss', 'ilha-da-baleia'),
    c('Kurapika', 'navio-black-whale'),
    c('Leorio Paradinight', 'navio-black-whale'),
    c('Oito Hui Guo Rou', 'navio-black-whale'),
    c('Woble Hui Guo Rou', 'navio-black-whale'),
    c('Bill', 'navio-black-whale'),
    c('Babimyna', 'navio-black-whale'),
    c('Vergei', 'navio-black-whale'),
    c('Longhi', 'navio-black-whale'),
    c('Tserriednich Hui Guo Rou', 'navio-black-whale'),
    c('Benjamin Hui Guo Rou', 'navio-black-whale'),
    c('Camilla Hui Guo Rou', 'navio-black-whale'),
    c('Nasubi Hui Guo Rou', 'navio-black-whale'),
    c('Halkenburg Hui Guo Rou', 'navio-black-whale'),
    c('Tubeppa Hui Guo Rou', 'navio-black-whale'),
    c('Luzurus Hui Guo Rou', 'navio-black-whale'),
    c('Fugetsu Hui Guo Rou', 'navio-black-whale'),
    c('Zhang Lei Hui Guo Rou', 'navio-black-whale'),
    c('Kacho Hui Guo Rou', 'navio-black-whale'),
    c('Momoze Hui Guo Rou', 'navio-black-whale'),
    c('Marayam Hui Guo Rou', 'navio-black-whale'),
    c('Salé salé Hui Guo Rou', 'navio-black-whale'),
    c('Tyson Hui Guo Rou', 'navio-black-whale'),
    c('Theta', 'navio-black-whale'),
    c('Morena Prudo', 'navio-black-whale'),
    c('Lynch Fullbokko', 'navio-black-whale'),
    c('Hinrigh Biganduffno', 'navio-black-whale'),
    c('Zakuro Custard', 'navio-black-whale'),
    c('Beyond Netero', 'navio-black-whale'),
    c('Ging Freecss', 'navio-black-whale'),
    c('Chrollo Lucilfer', 'navio-black-whale'),
    c('Feitan Portor', 'navio-black-whale'),
    c('Machi Komacine', 'navio-black-whale'),
    c('Nobunaga Hazama', 'navio-black-whale'),
    c('Phinks Magcub', 'navio-black-whale'),
    c('Shizuku Murasaki', 'navio-black-whale'),
    c('Kalluto Zoldyck', 'navio-black-whale'),
    c('Bonolenov Ndongo', 'navio-black-whale'),
    c('Illumi Zoldyck', 'navio-black-whale'),
    c('Zeno Zoldyck', 'mansao-zoldyck'),
    c('Silva Zoldyck', 'mansao-zoldyck'),
    c('Isaac Netero', null, false),
    c('Meruem', null, false),
    c('Komugi', null, false),
    c('Neferpitou', null, false),
    c('Shaiapouf', null, false),
    c('Menthuthuyoupi', null, false),
    c('Cheetu', null, false),
    c('Leol', null, false),
    c('Rammot', null, false),
    c('Zazan', null, false),
    c('Uvogin', null, false),
    c('Pakunoda', null, false),
    c('Kite', 'ilha-da-baleia'),
  ];

  const pontos = [
    {
      id: 'exame-hunter',
      nome: 'Exame Hunter',
      ordem: 1,
      contexto:
        'O Exame Hunter reúne candidatos de todo o mundo em provas secretas e perigosas. Gon Freecss, Killua Zoldyck, Kurapika e Leorio se conhecem na corrida por uma licença que abre qualquer porta — e Hisoka observa todos como possíveis frutas maduras.',
      localInicial: 'exame-hunter',
      personagens: compactar(montar(exame)),
      frutas: { ...donos },
    },
    {
      id: 'torre-do-ceu',
      nome: 'Torre do Céu',
      ordem: 2,
      contexto:
        'Na Torre do Céu, Gon e Killua sobem os andares lutando por prêmios e descobrem o Nen sob a tutela de Wing e Zushi. Acima do 200º andar, Hisoka espera por adversários à altura.',
      localInicial: 'torre-do-ceu',
      personagens: compactar(montar(torre)),
      frutas: { ...donos },
    },
    {
      id: 'yorknew',
      nome: 'Cidade de Yorknew',
      ordem: 3,
      contexto:
        'A Cidade de Yorknew se prepara para o leilão subterrâneo, e a Trupe Fantasma planeja roubá-lo. Kurapika caça os assassinos do clã Kurta enquanto Gon, Killua e Leorio tentam ganhar dinheiro — e a máfia contrata os Zoldyck para matar os ladrões.',
      localInicial: 'cidade-de-yorknew',
      personagens: compactar(montar(yorknew)),
      frutas: { ...donos },
    },
    {
      id: 'greed-island',
      nome: 'Ilha Greed',
      ordem: 4,
      contexto:
        'Gon e Killua entram em Greed Island, um jogo criado com Nen onde cartas raras valem fortunas. Ao lado de Biscuit Krueger, eles enfrentam a Bomber e seus aliados enquanto Kurapika continua sua busca em Yorknew.',
      localInicial: 'ilha-greed',
      personagens: compactar(montar(greed)),
      frutas: { ...donos },
    },
    {
      id: 'chimera-ant',
      nome: 'Formigas Quimera',
      ordem: 5,
      contexto:
        'As Formigas Quimera tomam o território do NGL e evoluem devorando humanos. O Rei Meruem nasce, a Associação Hunter envia uma equipe de extermínio e Gon e Killua correm contra o tempo para salvar Kite.',
      localInicial: 'quilombo-das-formigas',
      personagens: compactar(montar(chimera)),
      frutas: { ...donos },
    },
    {
      id: 'sucessao',
      nome: 'Guerra de Sucessão de Kakin',
      ordem: 6,
      contexto:
        'Os príncipes de Kakin embarcam no Black Whale rumo ao Continente Escuro, enquanto a Guerra de Sucessão transforma o navio em um tabuleiro de assassinatos e alianças. Kurapika protege o príncipe Woble, a Trupe Fantasma está a bordo e Beyond Netero espera no destino.',
      localInicial: 'navio-black-whale',
      personagens: compactar(montar(sucessao)),
      frutas: { ...donos },
    },
  ];

  return {
    versaoBase: VERSAO_BASE,
    fonte: 'AniList + Kitsu + Hunterpedia',
    pontos,
    referenciasFaltando: [...faltando],
  };
}

function main() {
  const anilist = ler('anilist/manga-30026-characters.json');
  const anime = ler('anilist/media-11061-characters.json');
  const kitsu = ler('kitsu/anime-6448-characters-with-details.json');
  const fandom = ler('fandom/fandom-characters.json');
  const animeVa = new Map();
  (anime.items || []).forEach(item => {
    const nodeId = item.node?.id;
    const va = item.voiceActors?.[0]?.name?.full;
    if (nodeId && va) {
      animeVa.set(nodeId, va);
    }
  });

  const personagensJson = gerarPersonagens({
    anilist,
    kitsu,
    fandom,
    animeVa,
  });
  const ilhasJson = gerarIlhas();
  const frutasJson = gerarFrutas();
  const hakiJson = gerarHaki();
  const timelineJson = gerarTimeline(
    personagensJson.personagens,
    frutasJson.frutas,
  );

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const saidas = {
    'characters.json': personagensJson,
    'islands.json': ilhasJson,
    'frutas.json': frutasJson,
    'haki.json': hakiJson,
    'timeline.json': timelineJson,
  };
  for (const [nome, conteudo] of Object.entries(saidas)) {
    fs.writeFileSync(
      path.join(OUT_DIR, nome),
      `${JSON.stringify(conteudo, null, 2)}\n`,
      'utf8',
    );
  }

  console.log(
    `Hunter x Hunter: ${personagensJson.personagens.length} personagens, ${ilhasJson.ilhas.length} locais, ${frutasJson.frutas.length} Hatsu, ${timelineJson.pontos.length} pontos de timeline.`,
  );
  if (timelineJson.referenciasFaltando.length) {
    console.log(
      `Referências de timeline não encontradas (${timelineJson.referenciasFaltando.length}): ${timelineJson.referenciasFaltando.join(', ')}`,
    );
  }
}

main();
