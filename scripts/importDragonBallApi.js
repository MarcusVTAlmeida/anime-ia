/* eslint-env node */
/**
 * Gera a base de conhecimento do universo Dragon Ball a partir do snapshot
 * local da Dragon Ball API (backups/dragonball-api/), que expõe os mesmos
 * dados de https://dragonball-api.com/api.
 *
 * Uso: node scripts/importDragonBallApi.js
 * Saída: src/universes/dragonball/knowledge/{characters,islands,frutas,haki,timeline}.json
 *
 * O script é determinístico: a mesma entrada produz os mesmos arquivos.
 */
const fs = require('fs');
const path = require('path');
const { compactarTimeline } = require('./lib/compactarTimeline');
const { limparPersonagens } = require('./lib/limparPersonagens');

const ROOT = path.resolve(__dirname, '..');
const SNAPSHOT_DIR = path.join(ROOT, 'backups', 'dragonball-api');
const OUT_DIR = path.join(ROOT, 'src', 'universes', 'dragonball', 'knowledge');
const VERSAO_BASE = '1.0.0';

function ler(nome) {
  const caminho = path.join(SNAPSHOT_DIR, nome);
  if (!fs.existsSync(caminho)) {
    throw new Error(
      `Snapshot ausente: ${caminho}. Baixe os dados da Dragon Ball API para backups/dragonball-api.`,
    );
  }
  let conteudo = fs.readFileSync(caminho, 'utf8');
  if (conteudo.charCodeAt(0) === 0xfeff) {
    conteudo = conteudo.slice(1);
  }
  return JSON.parse(conteudo);
}

function colecao(j, chave) {
  if (Array.isArray(j)) {
    return j;
  }
  if (Array.isArray(j?.[chave])) {
    return j[chave];
  }
  const k = Object.keys(j || {}).find(x => Array.isArray(j[x]));
  return k ? j[k] : [];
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
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function limpar(valor, max = 240) {
  if (typeof valor !== 'string') {
    return '';
  }
  let s = valor
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  s = s.replace(/^File:[^\s]*\s*/i, '');
  if (!s) {
    return '';
  }
  return s.slice(0, max);
}

const RACAS_PT = {
  Saiyan: 'Saiyajin',
  Human: 'Humano',
  Namekian: 'Namekiano',
  'Frieza Race': 'Raça de Freeza',
  Android: 'Android',
  Majin: 'Majin',
  God: 'Deus',
  Angel: 'Anjo',
  Unknown: 'Desconhecido',
  'Jiren Race': 'Raça de Jiren',
  'Nucleico benigno': 'Núcleo benigno',
  Evil: 'Ser maligno',
  Nucleico: 'Núcleo',
};

const AFILIACOES_PT = {
  'Z Fighter': 'Guerreiros Z',
  'Army of Frieza': 'Exército de Freeza',
  Freelancer: 'Autônomo',
  Other: 'Outros',
  Villain: 'Vilões',
  'Assistant of Beerus': 'Assistente de Bills',
  'Pride Troopers': 'Patrulha do Orgulho',
  'Assistant of Vermoud': 'Assistente de Vermoud',
};

const GENEROS_PT = {
  Male: 'Masculino',
  Female: 'Feminino',
  Unknown: 'Desconhecido',
};

const PLANETAS_PT = {
  Namek: 'Namek',
  Tierra: 'Terra',
  Vegeta: 'Planeta Vegeta',
  'Freezer No. 79': 'Planeta Freezer Nº 79',
  Kanassa: 'Kanassa',
  Monmar: 'Monmar',
  Yardrat: 'Yardrat',
  'Kaiō del Norte': 'Planeta do Kaiō do Norte',
  Makyo: 'Makyo',
  Babari: 'Babari',
  'Tsufur (Universo 6)': 'Tsufur (Universo 6)',
  Desconocido: 'Planeta Desconhecido',
  'Otro Mundo': 'Outro Mundo',
  'Planeta de Bills': 'Planeta de Bills',
  'Planeta del Gran Kaio': 'Planeta do Grande Kaiō',
  'Nucleo del Mundo': 'Núcleo do Mundo',
  'Planeta sagrado': 'Planeta Sagrado',
  'Nuevo Planeta Tsufrui': 'Novo Planeta Tsufur',
  'Templo móvil del Rey de Todo': 'Templo Móvel do Rei de Tudo',
  'Universo 11': 'Universo 11',
};

const PLANETAS_DESCRICOES = {
  Namek:
    'Planeta natal dos namekianos, cenário de batalhas importantes e das Esferas do Dragão de Namek.',
  Tierra:
    'A Terra, também chamada de Mundo do Dragão. Lar de Goku, dos Guerreiros Z e das Esferas do Dragão.',
  Vegeta:
    'Planeta natal dos Saiyajins, também conhecido como Planeta Plant. Foi destruído junto com quase todo o povo Saiyajin.',
  'Freezer No. 79':
    'Planeta artificial usado por Freeza como base militar do seu exército.',
  Kanassa:
    'Planeta habitado pelos kanassans, conhecido por seus guerreiros com poderes psíquicos.',
  Monmar: 'Planeta rochoso e pouco habitado, usado como ponto de passagem no espaço.',
  Yardrat: 'Planeta de onde vem a técnica de Teletransporte Instantâneo.',
  'Kaiō del Norte':
    'O pequeno planeta do Kaiō do Norte, onde Goku treina e aprende o Kaio-ken e a Genki Dama.',
  Makyo: 'Planeta sombrio ligado a Janemba e às fronteiras do Outro Mundo.',
  Babari: 'Planeta distante do universo, pouco explorado pelos Guerreiros Z.',
  'Tsufur (Universo 6)':
    'Planeta dos tsufurianos no Universo 6, vizinho do universo de Champa.',
  Desconocido: 'Um planeta não identificado nos registros do universo.',
  'Otro Mundo':
    'O plano espiritual onde ficam as almas dos guerreiros mortos e os deuses do Além.',
  'Planeta de Bills':
    'O planeta do Deus da Destruição Bills, lar também de Whis e de treinos divinos.',
  'Planeta del Gran Kaio':
    'O planeta do Grande Kaiō, no centro do Outro Mundo.',
  'Nucleo del Mundo':
    'O centro do Outro Mundo, onde ficam os Kaiō-shin e a origem da criação.',
  'Planeta sagrado':
    'O planeta sagrado dos Kaiō-shin, ligado ao Núcleo do Mundo.',
  'Nuevo Planeta Tsufrui':
    'O novo planeta dos tsufurianos, com tecnologia muito avançada.',
  'Templo móvil del Rey de Todo':
    'O templo móvel do Rei de Tudo, fora do tempo e do espaço comuns.',
  'Universo 11': 'O Universo 11, lar dos Pride Troopers e do guerreiro Jiren.',
};

const REGIOES_PLANETA = {
  Tierra: 'Terra',
  Namek: 'Namek',
  'Universo 11': 'Universo 11',
  'Templo móvil del Rey de Todo': 'Templo do Rei de Tudo',
  'Planeta de Bills': 'Outro Mundo',
  'Kaiō del Norte': 'Outro Mundo',
  Makyo: 'Outro Mundo',
  'Otro Mundo': 'Outro Mundo',
  'Planeta del Gran Kaio': 'Outro Mundo',
  'Nucleo del Mundo': 'Outro Mundo',
  'Planeta sagrado': 'Outro Mundo',
};

const PERIGO_PLANETA = {
  Namek: 'Alto',
  Vegeta: 'Alto',
  'Freezer No. 79': 'Alto',
  Kanassa: 'Alto',
  Makyo: 'Alto',
  'Universo 11': 'Alto',
  Tierra: 'Médio',
  'Otro Mundo': 'Médio',
  'Planeta de Bills': 'Médio',
  'Templo móvil del Rey de Todo': 'Médio',
  'Nucleo del Mundo': 'Médio',
  'Planeta sagrado': 'Médio',
};

const EXTRAS_LOCAIS = [
  {
    id: 'torneio-de-artes-marciais',
    nome: 'Arena do Torneio de Artes Marciais',
    tipo: 'Arena',
    regiao: 'Terra',
    descricao:
      'O grande palco de pedra onde lutadores de todo o mundo disputam o título de campeão — e onde segredos raramente ficam em paz.',
    perigo: 'Médio',
  },
  {
    id: 'ilha-kame-house',
    nome: 'Ilha Kame House',
    tipo: 'Ilha',
    regiao: 'Terra',
    descricao:
      'Uma casinha rosa numa ilha paradisíaca, casa do Mestre Kame e ponto de treino dos seus alunos.',
    perigo: 'Baixo',
  },
  {
    id: 'monte-paozu',
    nome: 'Monte Paozu',
    tipo: 'Montanha',
    regiao: 'Terra',
    descricao:
      'Uma região montanhosa tranquila, com rios, florestas e a casa onde Goku cresceu.',
    perigo: 'Baixo',
  },
  {
    id: 'cidade-oeste',
    nome: 'Cidade Oeste',
    tipo: 'Cidade',
    regiao: 'Terra',
    descricao:
      'Uma metrópole moderna com carros, cápsulas e arranha-céus; sede da Cápsula Corp.',
    perigo: 'Baixo',
  },
  {
    id: 'torre-karin',
    nome: 'Torre Karin',
    tipo: 'Torre',
    regiao: 'Terra',
    descricao:
      'Uma torre altíssima que atravessa as nuvens, onde vive o Mestre Karin e cresce a água sagrada.',
    perigo: 'Médio',
  },
  {
    id: 'sala-do-tempo',
    nome: 'Sala do Tempo e do Espírito',
    tipo: 'Templo',
    regiao: 'Outro Mundo',
    descricao:
      'Um cômodo sagrado onde um ano de treino equivale a um dia no mundo de fora.',
    perigo: 'Médio',
  },
];

const FORMAS = [
  {
    id: 'super-saiyajin',
    nome: 'Super Saiyajin',
    tipo: 'Transformação Saiyajin',
    poder:
      'Desperta o poder dormente dos Saiyajins: cabelo dourado, Ki e força física em disparada. Surge com emoção intensa ou treino extremo.',
  },
  {
    id: 'super-saiyajin-2',
    nome: 'Super Saiyajin 2',
    tipo: 'Transformação Saiyajin',
    poder:
      'Aura elétrica e poder ainda maiores que o Super Saiyajin; exige controle fino da raiva e do Ki.',
  },
  {
    id: 'super-saiyajin-3',
    nome: 'Super Saiyajin 3',
    tipo: 'Transformação Saiyajin',
    poder:
      'Cabelo longo e aura gigantesca, com consumo brutal de Ki; poucos conseguem sustentar a forma.',
  },
  {
    id: 'super-saiyajin-4',
    nome: 'Super Saiyajin 4',
    tipo: 'Transformação Saiyajin',
    poder:
      'Forma primitiva com cauda e pelos pelo corpo, que combina instinto e controle total do Ki.',
  },
  {
    id: 'super-saiyajin-blue',
    nome: 'Super Saiyajin Blue',
    tipo: 'Transformação Divina',
    poder:
      'Ki divino controlado com precisão, muito acima do Super Saiyajin comum; exige treino com mestres divinos.',
  },
  {
    id: 'super-saiyajin-blue-evoluido',
    nome: 'Super Saiyajin Blue Evoluído',
    tipo: 'Transformação Divina',
    poder:
      'Evolução do Blue que ultrapassa seus limites em troca de um desgaste enorme.',
  },
  {
    id: 'super-saiyajin-raiva',
    nome: 'Super Saiyajin Raiva',
    tipo: 'Transformação Saiyajin',
    poder:
      'Pico de poder explosivo alimentado por uma emoção avassaladora, difícil de controlar.',
  },
  {
    id: 'super-saiyajin-lendario',
    nome: 'Super Saiyajin Lendário',
    tipo: 'Transformação Lendária',
    poder:
      'A forma lendária dos Saiyajins: poder colossal que cresce enquanto a batalha continua.',
  },
  {
    id: 'ultra-instinto',
    nome: 'Ultra Instinto',
    tipo: 'Técnica Divina',
    poder:
      'O corpo age sem pensar, esquiva e contra-ataca no instante exato; estado raríssimo e difícil de dominar.',
  },
  {
    id: 'ultra-ego',
    nome: 'Ultra Ego',
    tipo: 'Técnica Divina',
    poder:
      'Quanto mais ferido o guerreiro fica, mais o seu Ki destrutivo cresce; exige orgulho e resistência extremos.',
  },
  {
    id: 'super-namekiano',
    nome: 'Super Namekiano',
    tipo: 'Transformação Namekiana',
    poder:
      'Aumenta o corpo e a reserva de Ki dos namekianos, elevando força e regeneração.',
  },
  {
    id: 'piccolo-laranja',
    nome: 'Piccolo Laranja',
    tipo: 'Transformação Namekiana',
    poder:
      'Desperta o potencial adormecido dos namekianos em uma forma laranja de Ki imenso.',
  },
  {
    id: 'segunda-forma',
    nome: 'Segunda Forma (Freeza)',
    tipo: 'Transformação da Raça de Freeza',
    poder:
      'Revela uma forma mais alta e poderosa da raça de Freeza, ainda contida.',
  },
  {
    id: 'terceira-forma',
    nome: 'Terceira Forma (Freeza)',
    tipo: 'Transformação da Raça de Freeza',
    poder:
      'Uma forma monstruosa que aumenta muito o Ki e a agressividade.',
  },
  {
    id: 'forma-perfeita',
    nome: 'Forma Perfeita (Freeza)',
    tipo: 'Transformação da Raça de Freeza',
    poder:
      'A forma final e equilibrada da raça de Freeza, com poder muito superior às anteriores.',
  },
  {
    id: 'forma-dourada',
    nome: 'Forma Dourada',
    tipo: 'Transformação da Raça de Freeza',
    poder:
      'Corpo dourado e Ki divino: a forma mais forte da raça de Freeza, alcançada por treino extremo.',
  },
  {
    id: 'forma-monstro',
    nome: 'Forma Monstro',
    tipo: 'Transformação',
    poder:
      'Uma transformação bestial que multiplica a força bruta em troca de controle.',
  },
  {
    id: 'forma-imperfeita',
    nome: 'Forma Imperfeita (Cell)',
    tipo: 'Transformação',
    poder:
      'A primeira forma de um ser artificial que absorve energia e se transforma ao assimilar alvos.',
  },
  {
    id: 'forma-semiperfeita',
    nome: 'Forma Semi-Perfeita (Cell)',
    tipo: 'Transformação',
    poder:
      'Forma intermediária que aumenta o Ki e a velocidade após absorver um alvo compatível.',
  },
  {
    id: 'super-perfeito',
    nome: 'Super Perfeito (Cell)',
    tipo: 'Transformação',
    poder:
      'A forma perfecta de Cell, com Ki colossal, regeneração e técnicas copiadas.',
  },
  {
    id: 'ultimate',
    nome: 'Ultimate',
    tipo: 'Transformação',
    poder:
      'Desperta o potencial máximo latente do guerreiro, sem transformação física e com Ki muito maior.',
  },
  {
    id: 'gohan-beast',
    nome: 'Gohan Beast',
    tipo: 'Transformação',
    poder:
      'Uma explosão de instinto e emoção que desperta o poder mais alto de um meio-Saiyajin.',
  },
  {
    id: 'super-buu',
    nome: 'Super Buu',
    tipo: 'Transformação Majin',
    poder:
      'Forma mais magra e perigosa de Majin Buu, com Ki muito maior e controle aprimorado.',
  },
  {
    id: 'buu-gotenks',
    nome: 'Buu (Gotenks)',
    tipo: 'Transformação Majin',
    poder:
      'Majin Buu após absorver Gotenks: ganha poder e acessa técnicas de fusão.',
  },
  {
    id: 'buu-gohan',
    nome: 'Buu (Gohan)',
    tipo: 'Transformação Majin',
    poder:
      'Majin Buu após absorver Gohan: uma das formas mais fortes e equilibradas do vilão.',
  },
  {
    id: 'buu-puro',
    nome: 'Buu Puro',
    tipo: 'Transformação Majin',
    poder:
      'A forma original e caótica de Majin Buu, guiada apenas pelo instinto destrutivo.',
  },
  {
    id: 'super-janemba',
    nome: 'Super Janemba',
    tipo: 'Transformação',
    poder:
      'Forma demoníaca que manipula a realidade e o espaço com poder vindo do Outro Mundo.',
  },
  {
    id: 'super-saiajin-deus',
    nome: 'Super Saiyajin Deus',
    tipo: 'Transformação Divina',
    poder:
      'A forma divina vermelha alcançada com o ritual dos cinco Saiyajins justos: Ki divino e poder muito acima do Super Saiyajin comum.',
  },
  {
    id: 'super-saiajin-rose',
    nome: 'Super Saiyajin Rosé',
    tipo: 'Transformação Divina',
    poder:
      'Ki divino misturado à natureza de um aprendiz de Kaiō-shin; cabelo e aura rosados, com controle frio e letal.',
  },
];

const MAPA_FORMAS = {
  'Goku SSJ': 'super-saiyajin',
  'Goku SSJ2': 'super-saiyajin-2',
  'Goku SSJ3': 'super-saiyajin-3',
  'Goku SSJ4': 'super-saiyajin-4',
  'Goku SSJB': 'super-saiyajin-blue',
  'Goku Ultra Instinc': 'ultra-instinto',
  'Vegeta SSJ': 'super-saiyajin',
  'Vegeta SSJ2': 'super-saiyajin-2',
  'Vegeta SSJ4': 'super-saiyajin-4',
  'Vegeta SSJB': 'super-saiyajin-blue',
  'Vegeta Mega Instinc Evil': 'ultra-ego',
  'Piccolo Super Namekian': 'super-namekiano',
  'Piccolo Orange': 'piccolo-laranja',
  'Freezer 2nd Form': 'segunda-forma',
  'Freezer 3rd Form': 'terceira-forma',
  'Freezer Perfect Form': 'forma-perfeita',
  'Freezer Perfect Form (Golden)': 'forma-dourada',
  'Zarbon Monster': 'forma-monstro',
  'Imperfect Form': 'forma-imperfeita',
  'Semi Perfect Form': 'forma-semiperfeita',
  'Super Perfect Form': 'super-perfeito',
  'Gohan SSJ': 'super-saiyajin',
  'Gohan SSJ2': 'super-saiyajin-2',
  'Gohan Ultimate': 'ultimate',
  'Gohan Beast': 'gohan-beast',
  'Gotenks SSJ': 'super-saiyajin',
  'Gotenks SSJ3': 'super-saiyajin-3',
  'Trunks SSJ': 'super-saiyajin',
  'Trunks SSJ2': 'super-saiyajin-2',
  'Trunks SSJ3': 'super-saiyajin-3',
  'Trunks Rage': 'super-saiyajin-raiva',
  'Super Buu': 'super-buu',
  'Majin Buu (Gotenks)': 'buu-gotenks',
  'Majin Buu (Gohan)': 'buu-gohan',
  'Majin Buu (Pure)': 'buu-puro',
  'Gogeta SSJ': 'super-saiyajin',
  'Gogeta SSJ4': 'super-saiyajin-4',
  'Gogeta SSJB': 'super-saiyajin-blue',
  'Gogeta SSJB Evolved': 'super-saiyajin-blue-evoluido',
  'Vegetto SSJ': 'super-saiyajin',
  'Vegetto SSJB': 'super-saiyajin-blue',
  'Super Janemba': 'super-janemba',
  'Broly SSJ Legendary': 'super-saiyajin-lendario',
};

// Transformações únicas/lendárias têm dono canônico desde o início; as formas
// comuns ficam livres para serem despertadas durante a história.
const DONOS_FORMAS = {
  'ultra-instinto': 'goku',
  'ultra-ego': 'vegeta',
  'super-saiyajin-lendario': 'broly',
  'forma-dourada': 'freezer',
  'piccolo-laranja': 'piccolo',
  'gohan-beast': 'gohan',
  'super-janemba': 'janemba',
  'super-buu': 'majin-buu',
  'buu-puro': 'majin-buu',
  'super-saiajin-deus': 'goku',
  'super-saiajin-rose': 'goku-black',
};

// Formas adicionadas pela curadoria da Dragon Ball Wiki (Fandom), que não
// aparecem na lista de transformações da Dragon Ball API.
const USUARIOS_FORMAS_EXTRAS = {
  'super-saiajin-deus': ['goku', 'vegeta'],
  'super-saiajin-rose': ['goku-black'],
};

function idsUnicos(itens, base) {
  const usados = new Set();
  const mapa = new Map();
  for (const item of itens) {
    let id = base(item);
    if (!id) {
      id = 'item';
    }
    if (usados.has(id)) {
      let n = 2;
      while (usados.has(`${id}-${n}`)) {
        n += 1;
      }
      id = `${id}-${n}`;
    }
    usados.add(id);
    mapa.set(item.id, id);
  }
  return mapa;
}

function gerarPersonagens(details, planetSlugById, planetNomeById) {
  const personagens = details.map(d => {
    const nome = limpar(d.name, 80);
    const id = slugify(nome);
    const planeta =
      d.originPlanet && typeof d.originPlanet === 'object'
        ? d.originPlanet
        : null;
    const planetaNome = planeta
      ? planetNomeById.get(planeta.id) || limpar(planeta.name, 80)
      : '';
    const local = planeta ? planetSlugById.get(planeta.id) || null : null;
    const raca = RACAS_PT[d.race] || limpar(d.race, 40) || 'Desconhecida';
    const afiliacao =
      AFILIACOES_PT[d.affiliation] || limpar(d.affiliation, 60) || 'Outros';
    const genero = GENEROS_PT[d.gender] || limpar(d.gender, 30) || '';
    const transformacoes = [];
    (Array.isArray(d.transformations) ? d.transformations : []).forEach(t => {
      const nomeForma = limpar(t?.name, 80);
      const formaId = MAPA_FORMAS[nomeForma];
      const forma = FORMAS.find(f => f.id === formaId);
      if (forma && !transformacoes.includes(forma.nome)) {
        transformacoes.push(forma.nome);
      }
    });
    const ki = limpar(String(d.ki ?? ''), 40);
    const kiMaximo = limpar(String(d.maxKi ?? ''), 40);
    const essencia = [
      `Raça: ${raca}.`,
      `Afiliação: ${afiliacao}.`,
      ki ? `Ki: ${ki}${kiMaximo ? ` (máx. ${kiMaximo})` : ''}.` : '',
      planetaNome ? `Planeta natal: ${planetaNome}.` : '',
      transformacoes.length
        ? `Transformações: ${transformacoes.join(', ')}.`
        : '',
    ]
      .filter(Boolean)
      .join(' ');

    return {
      id,
      idApi: d.id,
      nome,
      epiteto: null,
      papel: `${raca} · ${afiliacao}`,
      tripulacao: afiliacao,
      local,
      fruta: null,
      haki: [],
      cla: null,
      raca,
      afiliacao,
      genero,
      ki,
      kiMaximo,
      planetaOrigem: planetaNome || null,
      transformacoes,
      jutsus: [],
      ferramentas: [],
      familiares: [],
      status: 'vivo',
      statusCanonico: 'vivo',
      personalidade: '',
      descricao: limpar(d.description, 240),
      essencia: essencia.slice(0, 300),
      aliados: [],
      inimigos: [],
      imagem: typeof d.image === 'string' ? d.image : null,
      verificar: false,
    };
  });
  return { versaoBase: VERSAO_BASE, fonte: 'Dragon Ball API', personagens };
}

function limparFandom(valor, max = 80) {
  return limpar(
    String(valor || '')
      .replace(/\s*;\s*\}\}+.*$/g, '')
      .replace(/\{\{[^{}]*\}\}/g, ' ')
      .replace(/\s*;\s*$/g, ''),
    max,
  ).trim();
}

function traduzirRacaFandom(raw) {
  const s = limparFandom(raw, 200).toLowerCase();
  if (!s) {
    return 'Desconhecida';
  }
  const temGlind = /glind|kakai|core person|shinjin/.test(s);
  const temSaiyan = /saiyan/.test(s);
  if (temSaiyan && temGlind) {
    return /1\/2[^;]*saiyan|saiyan[^;]*1\/2/.test(s)
      ? 'Meio-Saiyajin'
      : 'Núcleo';
  }
  if (temSaiyan && /(human|earthling)/.test(s)) {
    return 'Meio-Saiyajin';
  }
  if (temSaiyan) {
    return 'Saiyajin';
  }
  if (/frieza|freeza/.test(s)) {
    return 'Raça de Freeza';
  }
  if (/namek/.test(s)) {
    return 'Namekiano';
  }
  if (/android|bio-android|cyborg/.test(s)) {
    return 'Android';
  }
  if (/majin|djinn/.test(s)) {
    return 'Majin';
  }
  if (/angel|guide/.test(s)) {
    return 'Anjo';
  }
  if (/god of destruction|hakaishin/.test(s)) {
    return 'Deus';
  }
  if (/kakai|core person|glind|shinjin/.test(s)) {
    return 'Núcleo';
  }
  if (/eternal dragon/.test(s)) {
    return 'Dragão Eterno';
  }
  if (/demon|devil|makai/.test(s)) {
    return 'Demônio';
  }
  if (/alien/.test(s)) {
    return 'Alienígena';
  }
  if (/human|earthling|tuffle/.test(s)) {
    return 'Humano';
  }
  return limparFandom(raw, 40) || 'Desconhecida';
}

function traduzirAfiliacaoFandom(raw) {
  let s = limparFandom(raw, 140);
  if (!s) {
    return null;
  }
  const trocas = [
    [/Dragon Team|Z Fighters/gi, 'Guerreiros Z'],
    [/Frieza Force/gi, 'Exército de Freeza'],
    [/Cooler Force/gi, 'Força de Cooler'],
    [/Red Ribbon Army/gi, 'Exército Red Ribbon'],
    [/Galactic Patrol/gi, 'Patrulha Galáctica'],
    [/Pride Troopers/gi, 'Patrulha do Orgulho'],
    [/Capsule Corporation/gi, 'Cápsula Corp'],
    [/Shadow Dragons/gi, 'Dragões das Sombras'],
    [/Team Universe 6/gi, 'Time do Universo 6'],
    [/Team Universe 7/gi, 'Time do Universo 7'],
    [/Team Universe 11/gi, 'Time do Universo 11'],
    [/House of Vegeta\/Brief family/gi, 'Casa de Vegeta / Família Brief'],
    [/House of Vegeta/gi, 'Casa de Vegeta'],
    [/Orange Star High School/gi, 'Colégio Estrela Laranja'],
    [/Turtle School/gi, 'Escola Tartaruga'],
    [/Kikoukenjutsu Sword School/gi, 'Escola da Espada Kikoukenjutsu'],
    [/Core Area Warriors/gi, 'Guerreiros da Área Central'],
    [/Time Breakers/gi, 'Violadores do Tempo'],
    [/Age (\d+-\d+)/gi, 'Idade $1'],
    [/Warrior\/Supporter/gi, 'Guerreiro/Apoiador'],
    [/\(Support\)/gi, '(Apoio)'],
    [/de facto leader/gi, 'líder de fato'],
  ];
  trocas.forEach(([padrao, texto]) => {
    s = s.replace(padrao, texto);
  });
  return (
    s
      .split(' ; ')
      .map(parte => parte.trim())
      .filter(Boolean)
      .slice(0, 3)
      .join(' ; ') || null
  );
}

const TRADUCOES_OCUPACAO = [
  [/Martial Artist/gi, 'Artista marcial'],
  [/Assassin/gi, 'Assassino'],
  [/Researcher/gi, 'Pesquisador'],
  [/Scientist/gi, 'Cientista'],
  [/Emperor/gi, 'Imperador'],
  [/Leader of the Cooler Force/gi, 'Líder da Força de Cooler'],
  [/Leader/gi, 'Líder'],
  [/King of Planet Vegeta/gi, 'Rei do Planeta Vegeta'],
  [/Commander-in-Chief of the Saiyan Army/gi, 'Comandante do Exército Saiyajin'],
  [/God of Destruction/gi, 'Deus da Destruição'],
  [/Apprentice Supreme Kai/gi, 'Aprendiz de Kaiō-shin'],
  [/Unofficial Supreme Kai/gi, 'Kaiō-shin não oficial'],
  [/Supreme Kai/gi, 'Kaiō-shin Supremo'],
  [/North Kai of Universe (\d+)/gi, 'Kaiō do Norte do Universo $1'],
  [/North Kai/gi, 'Kaiō do Norte'],
  [/Galactic Patrolman/gi, 'Patrulheiro Galáctico'],
  [/Superhero \(on Earth\)/gi, 'Super-herói (na Terra)'],
  [/High school student/gi, 'Estudante'],
  [/Crime Fighter/gi, 'Justiceiro'],
  [/Park Ranger/gi, 'Guarda-florestal'],
  [/part time job/gi, 'tempo parcial'],
  [/Martial Arts teacher/gi, 'Professor de artes marciais'],
  [/Teacher/gi, 'Professor'],
  [/publicist/gi, 'publicitária'],
  [/Gangster\/Crime Boss/gi, 'Gângster'],
  [/Prince/gi, 'Príncipe'],
  [/Princess/gi, 'Princesa'],
  [/Doctor/gi, 'Médico'],
  [/Engineer/gi, 'Engenheiro'],
  [/Student/gi, 'Estudante'],
];

function traduzirOcupacaoFandom(raw) {
  let s = limparFandom(raw, 100);
  if (!s) {
    return null;
  }
  TRADUCOES_OCUPACAO.forEach(([padrao, texto]) => {
    s = s.replace(padrao, texto);
  });
  return (
    s
      .split(' ; ')
      .map(parte => parte.trim())
      .filter(Boolean)
      .slice(0, 3)
      .join(' ; ')
      .slice(0, 70) || null
  );
}

function localFandom(nome, afiliacao) {
  const a = `${afiliacao || ''} ${nome || ''}`.toLowerCase();
  if (/king kai|old kai|grand elder guru|enma|other world/.test(a)) {
    return 'outro-mundo';
  }
  if (/planeta vegeta|saiyan army|exército saiyajin/.test(a)) {
    return 'planeta-vegeta';
  }
  if (/namek/.test(a)) {
    return 'namek';
  }
  if (/guerreiros z/.test(afiliacao ? afiliacao.toLowerCase() : '')) {
    return 'terra';
  }
  if (/frieza|freeza|cooler|king cold|chilled|exército de freeza/.test(a)) {
    return 'planeta-freezer-n-79';
  }
  if (
    /god of destruction|anjo|angel|beerus|bills|champa|vados|whis|zeno|grand priest|time do universo|patrulha do orgulho/.test(
      a,
    )
  ) {
    return 'planeta-de-bills';
  }
  if (/kaioshin|supreme kai|zamasu|goku black|núcleo|glind/.test(a)) {
    return 'planeta-sagrado';
  }
  return 'terra';
}

function imagemFandom(info, imagens) {
  const urls = imagens?.urls || {};
  if (!info?.imagemRaw) {
    return null;
  }
  const candidatos = [];
  String(info.imagemRaw)
    .split(/[;|\n]/)
    .forEach(parte => {
      const m = parte.match(/([^:=]+?\.(?:png|jpe?g|webp|gif))/i);
      if (m) {
        const nome = m[1].trim().replace(/^File:/i, '').replace(/\s+/g, ' ');
        if (nome && !candidatos.includes(nome)) {
          candidatos.push(nome);
        }
      }
    });
  for (const nome of candidatos) {
    const chave = nome.replace(/_/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    if (urls[chave]) {
      return urls[chave];
    }
  }
  return null;
}

function gerarPersonagensFandom(fandom, existentes = [], imagens = null) {
  const porNome = new Set(existentes.map(p => norm(p.nome)));
  const usados = new Set(existentes.map(p => p.id));
  const paginasVistas = new Set();
  const novos = [];

  Object.entries(fandom?.personagens || {}).forEach(([chave, info]) => {
    const pagina = norm(info?.pageTitle || chave);
    if (!pagina || paginasVistas.has(pagina)) {
      return;
    }
    paginasVistas.add(pagina);

    const nome = limparFandom(info?.nome || info?.pageTitle || chave, 80);
    if (!nome || porNome.has(norm(nome))) {
      return;
    }

    let id = slugify(nome);
    if (usados.has(id)) {
      let n = 2;
      while (usados.has(`${id}-${n}`)) {
        n += 1;
      }
      id = `${id}-${n}`;
    }
    usados.add(id);
    porNome.add(norm(nome));

    const raca = traduzirRacaFandom(info?.racaRaw);
    const afiliacao = traduzirAfiliacaoFandom(info?.afiliacao);
    const primeiraAfiliacao = afiliacao
      ? afiliacao.split(' ; ')[0].trim().slice(0, 60)
      : null;
    const ocupacao = traduzirOcupacaoFandom(info?.ocupacao);
    const local = localFandom(nome, afiliacao);
    const descricao = limparFandom(info?.lead || '', 200);
    const essencia = [
      `Raça: ${raca}.`,
      ocupacao ? `Ocupação: ${ocupacao}.` : '',
      primeiraAfiliacao ? `Afiliação: ${primeiraAfiliacao}.` : '',
    ]
      .filter(Boolean)
      .join(' ')
      .slice(0, 300);

    novos.push({
      id,
      idApi: null,
      nome,
      epiteto: null,
      papel: `${raca} · ${
        ocupacao || primeiraAfiliacao || 'Lutador'
      }`.slice(0, 100),
      tripulacao: primeiraAfiliacao,
      local,
      fruta: null,
      haki: [],
      cla: null,
      raca,
      afiliacao,
      genero: limparFandom(info?.genero, 30) || null,
      ki: '',
      kiMaximo: '',
      planetaOrigem: null,
      transformacoes: [],
      jutsus: [],
      ferramentas: [],
      familiares: [],
      status: 'vivo',
      statusCanonico: info?.morte ? 'Deceased' : null,
      personalidade: '',
      descricao,
      essencia,
      aliados: [],
      inimigos: [],
      imagem: imagemFandom(info, imagens),
      verificar: false,
      origemBase: 'dragonball-wiki',
    });
  });

  return novos;
}

function gerarIlhas(planets) {
  const ilhas = planets.map(p => {
    const nomeOriginal = limpar(p.name, 80);
    const nome = PLANETAS_PT[nomeOriginal] || nomeOriginal;
    return {
      id: slugify(nome),
      idApi: p.id,
      nome,
      regiao: REGIOES_PLANETA[nomeOriginal] || 'Espaço',
      mar: 'Multiverso',
      tipo: 'Planeta',
      descricao:
        PLANETAS_DESCRICOES[nomeOriginal] ||
        limpar(p.description, 240) ||
        `Planeta de ${nome}.`,
      perigo: PERIGO_PLANETA[nomeOriginal] || 'Baixo',
      destruido: Boolean(p.isDestroyed),
      imagem: typeof p.image === 'string' ? p.image : null,
      verificar: false,
    };
  });
  EXTRAS_LOCAIS.forEach(extra => {
    ilhas.push({
      id: extra.id,
      nome: extra.nome,
      regiao: extra.regiao,
      mar: 'Multiverso',
      tipo: extra.tipo,
      descricao: extra.descricao,
      perigo: extra.perigo,
      destruido: false,
      verificar: false,
    });
  });
  return { versaoBase: VERSAO_BASE, fonte: 'Dragon Ball API', ilhas };
}

function gerarFrutas(details, personagens = []) {
  const idsPersonagens = new Set(personagens.map(p => p.id));
  const porForma = new Map();
  for (const d of details) {
    const donoId = slugify(limpar(d.name, 80));
    for (const t of Array.isArray(d.transformations) ? d.transformations : []) {
      const nomeForma = limpar(t?.name, 80);
      const formaId = MAPA_FORMAS[nomeForma];
      if (!formaId) {
        continue;
      }
      if (!porForma.has(formaId)) {
        porForma.set(formaId, {
          idApi: t.id,
          usuarios: [],
          imagem: typeof t.image === 'string' ? t.image : null,
        });
      }
      const registro = porForma.get(formaId);
      if (donoId && !registro.usuarios.includes(donoId)) {
        registro.usuarios.push(donoId);
      }
      if (!registro.imagem && typeof t.image === 'string') {
        registro.imagem = t.image;
      }
    }
  }

  const frutas = FORMAS.map(forma => {
    const registro = porForma.get(forma.id) || {
      idApi: null,
      usuarios: [],
      imagem: null,
    };
    const usuarios = [...registro.usuarios];
    (USUARIOS_FORMAS_EXTRAS[forma.id] || []).forEach(id => {
      if (idsPersonagens.has(id) && !usuarios.includes(id)) {
        usuarios.push(id);
      }
    });
    return {
      id: forma.id,
      idApi: registro.idApi,
      nome: forma.nome,
      tipo: forma.tipo,
      poder: forma.poder,
      significado: '',
      usuarioAtualId: usuarios[0] || null,
      usuarios,
      elegivelInicial: false,
      origem: 'transformacao',
      imagem: registro.imagem,
      verificar: false,
    };
  });

  return {
    versaoBase: VERSAO_BASE,
    fonte: 'Dragon Ball API',
    frutas,
    formasSemMapeamento: [],
  };
}

function gerarHaki() {
  return {
    versaoBase: VERSAO_BASE,
    tipos: [
      {
        id: 'observacao',
        nome: 'Detecção de Ki',
        descricao:
          'Perceber assinaturas de Ki, intenções e movimentos ao redor, mesmo à distância.',
      },
      {
        id: 'armamento',
        nome: 'Ki Ofensivo',
        descricao:
          'Concentrar e projetar Ki em golpes, rajadas e técnicas de combate.',
      },
      {
        id: 'rei',
        nome: 'Ki Divino',
        descricao:
          'Energia divina raríssima, acessível a deuses, anjos e guerreiros que ultrapassam limites comuns.',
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

function gerarTimeline(details, frutas, localSlugPorNome, personagens = []) {
  const porNome = new Map(
    details.map(d => [norm(limpar(d.name, 80)), slugify(limpar(d.name, 80))]),
  );
  const idsPorForma = new Set(frutas.map(f => f.id));
  const idsPersonagens = new Set(personagens.map(p => p.id));
  const existePersonagem = id =>
    idsPersonagens.has(id) || [...porNome.values()].includes(id);
  const loc = nome => {
    if (nome === null || nome === undefined) {
      return null;
    }
    return localSlugPorNome.get(norm(nome)) || slugify(nome);
  };

  const c = (nome, local = undefined, vivo = true) => {
    const id = porNome.get(norm(nome));
    if (!id) {
      return null;
    }
    if (!vivo) {
      return [id, { vivo: false, local: null }];
    }
    return [
      id,
      {
        vivo: true,
        local: local === undefined ? undefined : loc(local),
      },
    ];
  };
  const h = nome => c(nome, null, true);
  const pares = itens => {
    const obj = {};
    itens.filter(Boolean).forEach(([id, valor]) => {
      obj[id] =
        valor.local === undefined
          ? { vivo: valor.vivo !== false }
          : valor;
    });
    return obj;
  };

  const frutasDonos = {};
  Object.entries(DONOS_FORMAS).forEach(([formaId, donoId]) => {
    if (idsPorForma.has(formaId) && existePersonagem(donoId)) {
      frutasDonos[formaId] = donoId;
    }
  });

  const ocultosClassicos = [
    'Babidi',
    'Majin Buu',
    'Celula',
    'Android 16',
    'Android 19',
    'Android 20 (Dr. Gero)',
    'Android 13',
    'Android 14',
    'Android 15',
    'Android 17',
    'Android 18',
    'Trunks',
    'Gotenks',
    'Gogeta',
    'Vegetto',
    'Janemba',
  ].map(h);

  const inicio = pares([
    c('Goku', 'Tierra'),
    c('Bulma', 'Tierra'),
    c('Krillin', 'Tierra'),
    c('Yamcha', 'Tierra'),
    c('Tenshinhan', 'Tierra'),
    c('Chi-Chi', 'Tierra'),
    c('Launch', 'Tierra'),
    c('Mr. Satan', 'Tierra'),
    c('Master Roshi', 'ilha-kame-house'),
    c('Piccolo', 'Tierra'),
    c('Gohan', 'Tierra'),
    c('Dende', 'Namek'),
    c('Nail', 'Namek'),
    c('Vegeta', 'Vegeta'),
    c('Bardock', 'Vegeta'),
    c('Raditz', 'Vegeta'),
    c('Broly', 'Vegeta'),
    c('Freezer', 'Freezer No. 79'),
    c('Zarbon', 'Freezer No. 79'),
    c('Dodoria', 'Freezer No. 79'),
    c('Ginyu', 'Namek'),
    c('Bills', 'Planeta de Bills'),
    c('Whis', 'Planeta de Bills'),
    c('Zeno', 'Templo móvil del Rey de Todo'),
    c('Grand Priest', 'Templo móvil del Rey de Todo'),
    c('Jiren', 'Universo 11'),
    c('Toppo', 'Universo 11'),
    c('Dyspo', 'Universo 11'),
    c('Marcarita', 'Universo 11'),
    c('Vermoudh', 'Universo 11'),
    ...ocultosClassicos,
  ]);

  const sagaSaiyajin = {
    ...inicio,
    ...pares([
      c('Vegeta', 'Tierra'),
      c('Raditz', 'Tierra'),
      c('Goku', 'Tierra'),
      c('Piccolo', 'Tierra'),
      c('Gohan', 'Tierra'),
      c('Krillin', 'Tierra'),
      c('Bulma', 'Tierra'),
      c('Yamcha', 'Tierra'),
      c('Tenshinhan', 'Tierra'),
      c('Chi-Chi', 'Tierra'),
    ]),
  };

  const ocultosFreeza = [
    'Babidi',
    'Majin Buu',
    'Celula',
    'Android 16',
    'Android 19',
    'Android 20 (Dr. Gero)',
    'Android 13',
    'Android 14',
    'Android 15',
    'Android 17',
    'Android 18',
    'Trunks',
    'Gotenks',
    'Gogeta',
    'Vegetto',
    'Janemba',
  ].map(h);

  const sagaFreeza = {
    ...sagaSaiyajin,
    ...pares([
      c('Raditz', null, false),
      c('Goku', 'Namek'),
      c('Vegeta', 'Namek'),
      c('Gohan', 'Namek'),
      c('Piccolo', 'Namek'),
      c('Krillin', 'Namek'),
      c('Bulma', 'Namek'),
      c('Freezer', 'Namek'),
      c('Zarbon', 'Namek'),
      c('Dodoria', 'Namek'),
      c('Ginyu', 'Namek'),
      c('Nail', 'Namek'),
      c('Dende', 'Namek'),
      ...ocultosFreeza,
    ]),
  };

  const torneioDoPoder = pares([
    c('Goku', 'Universo 11'),
    c('Vegeta', 'Universo 11'),
    c('Gohan', 'Universo 11'),
    c('Piccolo', 'Universo 11'),
    c('Android 17', 'Universo 11'),
    c('Android 18', 'Universo 11'),
    c('Krillin', 'Universo 11'),
    c('Tenshinhan', 'Universo 11'),
    c('Master Roshi', 'Universo 11'),
    c('Freezer', 'Universo 11'),
    c('Jiren', 'Universo 11'),
    c('Toppo', 'Universo 11'),
    c('Dyspo', 'Universo 11'),
    c('Vermoudh', 'Universo 11'),
    c('Marcarita', 'Universo 11'),
    c('Zeno', 'Templo móvil del Rey de Todo'),
    c('Grand Priest', 'Templo móvil del Rey de Todo'),
    c('Bills', 'Templo móvil del Rey de Todo'),
    c('Whis', 'Templo móvil del Rey de Todo'),
    c('Bulma', 'Tierra'),
    c('Chi-Chi', 'Tierra'),
    c('Mr. Satan', 'Tierra'),
    c('Launch', 'Tierra'),
    c('Yamcha', 'Tierra'),
    c('Trunks', 'Tierra'),
    c('Gotenks', 'Tierra'),
    c('Gogeta', 'Tierra'),
    c('Vegetto', 'Tierra'),
    c('Dende', 'Tierra'),
    c('Majin Buu', 'Tierra'),
    c('Babidi', null, false),
    c('Celula', null, false),
    c('Raditz', null, false),
    c('Zarbon', null, false),
    c('Dodoria', null, false),
    c('Ginyu', null, false),
    c('Janemba', null, false),
    c('Android 16', null, false),
    c('Android 19', null, false),
    c('Android 20 (Dr. Gero)', null, false),
    c('Android 13', null, false),
    c('Android 14', null, false),
    c('Android 15', null, false),
    c('Broly', null),
  ]);

  const pontos = [
    {
      id: 'inicio',
      nome: 'Caçada às Esferas do Dragão',
      ordem: 1,
      contexto:
        'Você começa na Terra, na era em que Goku ainda explora o mundo em busca das Esferas do Dragão. O Exército Red Ribbon, o Mestre Kame, os torneios de artes marciais e as primeiras grandes ameaças movem o mundo — e as sete Esferas do Dragão podem realizar qualquer desejo.',
      localInicial: 'terra',
      personagens: inicio,
      frutas: { ...frutasDonos },
    },
    {
      id: 'saga-saiyajin',
      nome: 'Saga dos Saiyajins',
      ordem: 2,
      contexto:
        'Os Saiyajins chegam à Terra: Raditz, Vegeta e os guerreiros do Exército de Freeza descobrem o poder de Goku e dos defensores do planeta. A batalha pela Terra decide se o mundo continuará de pé.',
      localInicial: 'terra',
      personagens: sagaSaiyajin,
      frutas: { ...frutasDonos },
    },
    {
      id: 'saga-freeza',
      nome: 'Batalha em Namek',
      ordem: 3,
      contexto:
        'A batalha se transfere para Namek. Freeza e seu exército caçam as Esferas do Dragão do planeta enquanto Goku, Vegeta, Gohan, Krillin e Piccolo tentam impedir que o tirano alcance a imortalidade.',
      localInicial: 'namek',
      personagens: sagaFreeza,
      frutas: { ...frutasDonos },
    },
    {
      id: 'torneio-do-poder',
      nome: 'Torneio do Poder',
      ordem: 4,
      contexto:
        'O Torneio do Poder reúne lutadores de vários universos diante do Rei de Tudo e do Grande Sacerdote. O universo perdedor será apagado — e cada guerreiro escolhe por que luta: salvar o seu universo ou seus próprios interesses.',
      localInicial: 'universo-11',
      personagens: torneioDoPoder,
      frutas: { ...frutasDonos },
    },
  ];

  return { versaoBase: VERSAO_BASE, fonte: 'Dragon Ball API', pontos };
}

function main() {
  const details = colecao(ler('character-details.json'), 'character-details');
  if (!details.length) {
    throw new Error('character-details.json está vazio.');
  }
  const planets = colecao(ler('planets.json'), 'planets');

  const planetSlugById = idsUnicos(planets, p =>
    slugify(PLANETAS_PT[limpar(p.name, 80)] || limpar(p.name, 80)),
  );
  const planetNomeById = new Map(
    planets.map(p => [
      p.id,
      PLANETAS_PT[limpar(p.name, 80)] || limpar(p.name, 80),
    ]),
  );

  const localSlugPorNome = new Map();
  planets.forEach(p => {
    const raw = limpar(p.name, 80);
    const slug = planetSlugById.get(p.id);
    localSlugPorNome.set(norm(raw), slug);
    localSlugPorNome.set(norm(PLANETAS_PT[raw] || raw), slug);
  });
  EXTRAS_LOCAIS.forEach(extra => {
    localSlugPorNome.set(norm(extra.id), extra.id);
    localSlugPorNome.set(norm(extra.nome), extra.id);
  });

  const personagensJson = gerarPersonagens(
    details,
    planetSlugById,
    planetNomeById,
  );
  // Garante IDs únicos mesmo se dois nomes normalizarem igual.
  const vistos = new Set();
  personagensJson.personagens.forEach(p => {
    if (vistos.has(p.id)) {
      let n = 2;
      while (vistos.has(`${p.id}-${n}`)) {
        n += 1;
      }
      p.id = `${p.id}-${n}`;
    }
    vistos.add(p.id);
  });

  let fandom = null;
  try {
    fandom = ler('fandom/characters.json');
  } catch {
    fandom = null;
  }
  const personagensFandom = gerarPersonagensFandom(
    fandom,
    personagensJson.personagens,
    (() => {
      try {
        return ler('fandom/images.json');
      } catch {
        return null;
      }
    })(),
  );
  if (personagensFandom.length) {
    personagensJson.personagens.push(...personagensFandom);
    personagensJson.fontesComplementares = ['Dragon Ball Wiki (Fandom)'];
  }
  personagensJson.personagens = limparPersonagens(
    personagensJson.personagens,
  );

  const ilhasJson = gerarIlhas(planets);
  const frutasJson = gerarFrutas(details, personagensJson.personagens);
  const hakiJson = gerarHaki();
  const timelineJson = gerarTimeline(
    details,
    frutasJson.frutas,
    localSlugPorNome,
    personagensJson.personagens,
  );
  timelineJson.pontos = compactarTimeline(
    timelineJson.pontos,
    personagensJson.personagens,
  );
  delete frutasJson.formasSemMapeamento;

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
    `Dragon Ball: ${personagensJson.personagens.length} personagens, ${ilhasJson.ilhas.length} locais, ${frutasJson.frutas.length} transformações, ${timelineJson.pontos.length} pontos de timeline.`,
  );
}

main();
