/* eslint-env node */
/**
 * Gera a base de conhecimento do universo Jujutsu Kaisen a partir do snapshot
 * local da Jujutsu Kaisen API (backups/jujutsu-api/), que é o mesmo conjunto
 * de dados servido por https://data.jujutsukaisenapi.site/api/v1.
 *
 * Uso: node scripts/importJujutsuApi.js
 * Saída: src/universes/jujutsu/knowledge/{characters,islands,frutas,haki,timeline,ferramentas}.json
 *
 * O script é determinístico: a mesma entrada produz os mesmos arquivos.
 */
const fs = require('fs');
const path = require('path');
const { compactarTimeline } = require('./lib/compactarTimeline');
const { limparPersonagens } = require('./lib/limparPersonagens');

const ROOT = path.resolve(__dirname, '..');
const SNAPSHOT_DIR = path.join(ROOT, 'backups', 'jujutsu-api');
const OUT_DIR = path.join(ROOT, 'src', 'universes', 'jujutsu', 'knowledge');
const VERSAO_BASE = '1.0.0';

const ARQUIVOS = {
  'Characters.json': 'Characters.json',
  'CursedTechniques.json': 'CursedTechniques.json',
  'CursedTools.json': 'CursedTools.json',
  'DomainExpansions.json': 'DomainExpansions.json',
  'Locations.json': 'Locations.json',
  'Affiliations.json': 'Affiliations.json',
  'Arcs.json': 'Arcs.json',
  'SupportTables_Grades.json': 'SupportTables/Grades.json',
  'SupportTables_Status.json': 'SupportTables/Status.json',
  'SupportTables_Species.json': 'SupportTables/Species.json',
  'SupportTables_Gender.json': 'SupportTables/Gender.json',
  'SupportTables_Occupations.json': 'SupportTables/Occupations.json',
  'SupportTables_TechniqueTypes.json': 'SupportTables/TechniqueTypes.json',
  'SupportTables_TechniqueRanges.json': 'SupportTables/TechniqueRanges.json',
};

const RAW_BASE =
  'https://raw.githubusercontent.com/oliuz/JujustuKaisen-API/api-phase/Data';

function lerSnapshots() {
  const dados = {};
  for (const [local, remoto] of Object.entries(ARQUIVOS)) {
    const caminho = path.join(SNAPSHOT_DIR, local);
    if (!fs.existsSync(caminho)) {
      throw new Error(
        `Snapshot ausente: ${caminho}. Baixe de ${RAW_BASE}/${remoto} ou rode o script com a pasta backups/jujutsu-api preenchida.`,
      );
    }
    dados[local] = JSON.parse(fs.readFileSync(caminho, 'utf8'));
  }
  return dados;
}

function listaDe(dados, arquivo) {
  const bruto = dados[arquivo];
  const chave = Object.keys(bruto)[0];
  return Object.values(bruto[chave] || {}).sort((a, b) => a.id - b.id);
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

function textoLimpo(valor, maximo = 400) {
  if (typeof valor !== 'string') {
    return '';
  }
  return valor.trim().replace(/\s+/g, ' ').slice(0, maximo);
}

function idsUnicos(lista, base) {
  const usados = new Set();
  const mapa = new Map();
  for (const item of lista) {
    let id = base(item);
    if (usados.has(id)) {
      let sufixo = 2;
      while (usados.has(`${id}-${sufixo}`)) {
        sufixo += 1;
      }
      id = `${id}-${sufixo}`;
    }
    usados.add(id);
    mapa.set(item.id, id);
  }
  return mapa;
}

function criarMapas(dados) {
  const characters = listaDe(dados, 'Characters.json');
  const techniques = listaDe(dados, 'CursedTechniques.json');
  const tools = listaDe(dados, 'CursedTools.json');
  const domains = listaDe(dados, 'DomainExpansions.json');
  const locations = listaDe(dados, 'Locations.json');
  const affiliations = listaDe(dados, 'Affiliations.json');
  const grades = listaDe(dados, 'SupportTables_Grades.json');
  const status = listaDe(dados, 'SupportTables_Status.json');
  const species = listaDe(dados, 'SupportTables_Species.json');
  const genders = listaDe(dados, 'SupportTables_Gender.json');
  const occupations = listaDe(dados, 'SupportTables_Occupations.json');
  const techniqueTypes = listaDe(dados, 'SupportTables_TechniqueTypes.json');
  const techniqueRanges = listaDe(dados, 'SupportTables_TechniqueRanges.json');

  return {
    characters,
    techniques,
    tools,
    domains,
    locations,
    affiliations,
    grades,
    status,
    species,
    genders,
    occupations,
    techniqueTypes,
    techniqueRanges,
    charSlug: idsUnicos(characters, item => slugify(item.name)),
    techSlug: idsUnicos(techniques, item => slugify(item.technique_name)),
    localSlug: idsUnicos(locations, item => slugify(item.location_name)),
    domainSlug: idsUnicos(domains, item => `dominio-${slugify(item.name)}`),
  };
}

function porId(lista) {
  return new Map(lista.map(item => [item.id, item]));
}

// Local padrão de cada personagem, derivado da primeira afiliação.
const LOCAL_POR_AFILIACAO = {
  1: 'Tokyo Jujutsu High',
  2: 'Kyoto Jujutsu High',
  3: 'Zenin Clan Household',
  4: 'Tokyo Jujutsu High',
  5: 'Kyoto Jujutsu High',
  6: 'Tokyo Jujutsu High',
  7: "Suguru Geto's Family Temple",
  8: 'Shibuya Station',
  9: 'Tombs of The Star',
  10: 'Shibuya Station',
  11: 'Tokyo Jujutsu High',
  12: 'Tokyo No. 1 Colony',
  14: 'Shinjuku',
  15: 'Gachinko Fight Club',
  16: 'Shinjuku',
  17: 'Zenin Clan Household',
  18: 'Zenin Clan Household',
  19: 'Zenin Clan Household',
  20: 'Tokyo Jujutsu High',
};

// Técnicas únicas/lendárias: não entram no sorteio inicial e pertencem ao
// primeiro usuário registrado na base.
const TECNICAS_ELITE = new Set([
  'Limitless',
  'Six Eyes',
  'Infinity',
  'Ten Shadows Technique',
  'Straw Doll Technique',
  'Idle Transfiguration',
  'Cursed Spirit Manipulation',
  'Copy',
  'Construction',
  'Immortality',
  'Comedian',
  'Brain Transplant',
  'Boogie Woogie',
  'Ratio Technique',
  'Projection Sorcery',
  'Disaster Flames',
  'Disaster Plants',
  'Cursed Speech',
  'Ice Formation',
  'Star Rage',
  'Sky Manipulation',
  'Mythical Beast Amber',
  'Heavenly Restriction',
]);

const TIPOS_ELEGIVEIS_INICIAL = new Set([1, 7, 9, 10, 12]);

// Corrige donos em que a API lista mais de um usuário e o primeiro não é o
// dono canônico mais reconhecido da técnica.
const DONO_ELITE_POR_NOME = {
  Limitless: 'Satoru Gojo',
  'Six Eyes': 'Satoru Gojo',
  Infinity: 'Satoru Gojo',
  'Ten Shadows Technique': 'Megumi Fushiguro',
  'Straw Doll Technique': 'Nobara Kugisaki',
  'Idle Transfiguration': 'Mahito',
  'Boogie Woogie': 'Aoi Todo',
  'Ratio Technique': 'Kento Nanami',
  'Projection Sorcery': 'Naobito Zenin',
  'Disaster Flames': 'Jogo',
  'Disaster Plants': 'Hanami',
  'Cursed Speech': 'Toge Inumaki',
  'Ice Formation': 'Uraume',
  'Star Rage': 'Yuki Tsukumo',
  'Heavenly Restriction': 'Maki Zenin',
  Copy: 'Yuta Okkotsu',
  'Cursed Spirit Manipulation': 'Suguru Geto',
  Construction: 'Mai Zenin',
};

function perigoDoLocal(nome) {
  if (
    /colony|shibuya|shinjuku|zenin|roppongi|eishu|sewers|juvenile|curse|detention/i.test(
      nome,
    )
  ) {
    return 'Alto';
  }
  if (/jujutsu high|dormitory|classroom|morgue|isolation|clinic|school/i.test(nome)) {
    return 'Baixo';
  }
  return 'Médio';
}

function gerarPersonagens(mapas) {
  const {
    characters,
    charSlug,
    status,
    species,
    genders,
    grades,
    occupations,
    affiliations,
    techniques,
    tools,
    domains,
    locations,
  } = mapas;
  const techById = porId(techniques);
  const toolById = porId(tools);
  const domainById = porId(domains);
  const gradeById = porId(grades);
  const speciesById = porId(species);
  const genderById = porId(genders);
  const occupationById = porId(occupations);
  const affiliationById = porId(affiliations);
  const locationSlugByName = new Map(
    locations.map(local => [local.location_name, mapas.localSlug.get(local.id)]),
  );

  const personagens = characters.map(personagem => {
    const aliases = Array.isArray(personagem.alias) ? personagem.alias : [];
    const ocupacoes = (personagem.occupationId || [])
      .map(id => occupationById.get(id)?.occupation_name)
      .filter(Boolean);
    const afiliacoes = (personagem.affiliationId || [])
      .map(id => affiliationById.get(id)?.affiliation_name?.trim())
      .filter(Boolean);
    const grau = gradeById.get(personagem.gradeId)?.grade || null;
    const especie = speciesById.get(personagem.speciesId)?.specie_name || null;
    const genero = genderById.get(personagem.gender)?.gender || null;
    const tecIds = Array.isArray(personagem.cursedTechniquesIds)
      ? personagem.cursedTechniquesIds
      : [];
    const tecNomes = tecIds
      .map(id => techById.get(id)?.technique_name)
      .filter(Boolean);
    const ferramentas = (Array.isArray(personagem.cursedToolId)
      ? personagem.cursedToolId
      : []
    )
      .map(id => toolById.get(id)?.name)
      .filter(Boolean);
    const dominio = personagem.domainExpansionId
      ? domainById.get(personagem.domainExpansionId)
      : null;

    let fruta = null;
    if (tecNomes.length) {
      const primeira = techById.get(tecIds[0]);
      fruta = {
        nome: tecNomes.slice(0, 4).join(' · '),
        tipo: 'Técnicas Amaldiçoadas',
        poder: textoLimpo(primeira?.description || '', 180),
      };
    } else if (dominio) {
      fruta = {
        nome: dominio.name,
        tipo: 'Expansão de Domínio',
        poder: textoLimpo(dominio.description || '', 180),
      };
    }

    const partesEssencia = [];
    if (dominio) {
      partesEssencia.push(`Domínio: ${dominio.name}.`);
    }
    if (ferramentas.length) {
      partesEssencia.push(
        `Ferramentas amaldiçoadas: ${ferramentas.slice(0, 4).join(', ')}.`,
      );
    }
    if (aliases.length) {
      partesEssencia.push(`Também conhecido como: ${aliases.slice(0, 3).join(', ')}.`);
    }

    const primeiraAfiliacao = (personagem.affiliationId || [])[0];
    const localNome = LOCAL_POR_AFILIACAO[primeiraAfiliacao] || null;

    const papel = [
      ocupacoes.slice(0, 2).join(' / '),
      grau,
      especie && especie !== 'Human' ? especie : null,
    ]
      .filter(Boolean)
      .join(' · ');

    return {
      id: charSlug.get(personagem.id),
      idApi: personagem.id,
      nome: personagem.name,
      epiteto: aliases.slice(0, 2).join(' · ') || null,
      papel: papel || 'Personagem de Jujutsu Kaisen',
      tripulacao: afiliacoes.join(' / ') || null,
      local: localNome ? locationSlugByName.get(localNome) || null : null,
      fruta,
      haki: [],
      glifo: null,
      altura: personagem.height || null,
      idade: personagem.age || null,
      aniversario: personagem.birthday || null,
      genero,
      especie,
      grau,
      status: 'vivo',
      statusCanonico: (status.find(item => item.id === personagem.status) || {})
        .status || 'Unknown',
      personalidade: '',
      essencia: partesEssencia.join(' '),
      aliados: [],
      inimigos: [],
      tecnicas: tecNomes,
      dominio: dominio ? dominio.name : null,
      ferramentasAmaldicoadas: ferramentas,
      familiares: Array.isArray(personagem.relatives) ? personagem.relatives : [],
      estreiaAnime: personagem.animeDebut || null,
      estreiaManga: personagem.mangaDebut || null,
      imagem: personagem.image || null,
      verificar: false,
    };
  });

  return { versaoBase: VERSAO_BASE, fonte: 'Jujutsu Kaisen API', personagens };
}

function gerarIlhas(mapas) {
  const { locations, localSlug } = mapas;
  const ilhas = locations.map(local => ({
    id: localSlug.get(local.id),
    idApi: local.id,
    nome: local.location_name,
    regiao: local.located_in || 'Japão',
    mar: local.located_in || 'Japão',
    tipo: 'Local',
    descricao: textoLimpo(local.description || '', 500),
    perigo: perigoDoLocal(local.location_name),
    eventos: Array.isArray(local.events) ? local.events : [],
    verificar: false,
  }));
  return { versaoBase: VERSAO_BASE, fonte: 'Jujutsu Kaisen API', ilhas };
}

function gerarFrutas(mapas) {
  const {
    techniques,
    domains,
    techSlug,
    domainSlug,
    charSlug,
    techniqueTypes,
    techniqueRanges,
  } = mapas;
  const tipoPorId = new Map(techniqueTypes.map(item => [item.id, item.technique_type]));
  const rangePorId = new Map(
    techniqueRanges.map(item => [item.id, item.technique_type]),
  );

  const frutas = [];
  const donoElite = {};

  for (const tecnica of techniques) {
    const nome = tecnica.technique_name;
    const elite = TECNICAS_ELITE.has(nome);
    const usuarios = (Array.isArray(tecnica.users) ? tecnica.users : [])
      .map(id => charSlug.get(id))
      .filter(Boolean);
    const usuarioAtualId = usuarios[0] || null;
    const id = techSlug.get(tecnica.id);
    const donoOverride = DONO_ELITE_POR_NOME[nome];

    if (elite && (donoOverride || usuarioAtualId)) {
      donoElite[id] = donoOverride
        ? slugify(donoOverride)
        : usuarioAtualId;
    }

    frutas.push({
      id,
      idApi: tecnica.id,
      nome,
      tipo: tipoPorId.get(tecnica.type) || 'Técnica Amaldiçoada',
      poder: textoLimpo(tecnica.description || '', 500),
      significado: rangePorId.get(tecnica.range) || '',
      tipoId: tecnica.type,
      alcanceId: tecnica.range,
      usuarioAtualId,
      usuarios,
      elegivelInicial: !elite && TIPOS_ELEGIVEIS_INICIAL.has(tecnica.type),
      origem: 'tecnica',
      verificar: false,
    });
  }

  for (const dominio of domains) {
    const id = domainSlug.get(dominio.id);
    const usuario = dominio.user ? charSlug.get(dominio.user) || null : null;
    frutas.push({
      id,
      idApi: dominio.id,
      nome: dominio.name,
      tipo: 'Expansão de Domínio',
      poder: textoLimpo(dominio.description || '', 500),
      significado: typeof dominio.range === 'string' ? dominio.range : '',
      usuarioAtualId: usuario,
      usuarios: usuario ? [usuario] : [],
      elegivelInicial: false,
      origem: 'dominio',
      verificar: false,
    });
  }

  return {
    versaoBase: VERSAO_BASE,
    fonte: 'Jujutsu Kaisen API',
    frutas,
    donoElite,
  };
}

function gerarHaki() {
  return {
    versaoBase: VERSAO_BASE,
    tipos: [
      {
        id: 'observacao',
        nome: 'Leitura de Fluxo',
        descricao:
          'Perceber intenções, rastros de energia amaldiçoada e antecipar golpes.',
      },
      {
        id: 'armamento',
        nome: 'Reforço',
        descricao:
          'Envolver o corpo ou uma arma em energia amaldiçoada para ampliar ataque e defesa.',
      },
      {
        id: 'rei',
        nome: 'Domínio',
        descricao:
          'Aptidão rara para expandir um domínio próprio; não se aprende apenas com treino.',
      },
    ],
    niveis: [
      { nivel: 5, id: 'mestre', nome: 'Mestre' },
      { nivel: 4, id: 'avancado', nome: 'Avançado' },
      { nivel: 3, id: 'intermediario', nome: 'Intermediário' },
      { nivel: 2, id: 'iniciante', nome: 'Iniciante' },
      { nivel: 1, id: 'desperto', nome: 'Desperto' },
      { nivel: 0, id: 'nenhum', nome: 'Nenhum' },
    ].sort((a, b) => a.nivel - b.nivel),
  };
}

function gerarFerramentas(mapas) {
  const { tools, charSlug } = mapas;
  const ferramentas = tools.map(ferramenta => ({
    id: slugify(ferramenta.name),
    idApi: ferramenta.id,
    nome: ferramenta.name,
    tipo: ferramenta.type || 'Ferramenta Amaldiçoada',
    descricao: textoLimpo(ferramenta.description || '', 400),
    donos: (Array.isArray(ferramenta.owners) ? ferramenta.owners : [])
      .map(id => charSlug.get(id))
      .filter(Boolean),
    imagem: ferramenta.image || null,
    verificar: false,
  }));
  return { versaoBase: VERSAO_BASE, ferramentas };
}

function gerarTimeline(mapas, donoElite) {
  const { locations, localSlug, characters, charSlug, techniques, techSlug } = mapas;
  const localPorNome = new Map(
    locations.map(item => [item.location_name, localSlug.get(item.id)]),
  );
  const charPorNome = new Map(
    characters.map(item => [item.name, charSlug.get(item.id)]),
  );
  const techPorNome = new Map(
    techniques.map(item => [item.technique_name, techSlug.get(item.id)]),
  );

  function local(nome) {
    // Tóquio é a âncora padrão quando o local citado não está na base.
    return localPorNome.get(nome) || localPorNome.get('Tokyo Jujutsu High');
  }
  function c(nome, nomeLocal = null, vivo = true) {
    const id = charPorNome.get(nome);
    if (!id) {
      return null;
    }
    return [
      id,
      vivo
        ? { vivo: true, local: nomeLocal ? local(nomeLocal) : null }
        : { vivo: false, local: null },
    ];
  }
  function pares(lista) {
    return Object.fromEntries(lista.filter(Boolean));
  }

  function frutasDoPonto(extras = {}) {
    const frutas = { ...donoElite };
    for (const [nome, dono] of Object.entries(extras)) {
      const id = techPorNome.get(nome);
      if (id) {
        frutas[id] = dono ? charSlug.get(charPorNome.get(dono)) || null : null;
      }
    }
    return frutas;
  }

  const eliteDe = nome => techPorNome.get(nome) || null;

  const mortosAntesDoInicio = [
    'Riko Amanai',
    'Wasuke Itadori',
    'Toji FUshiguro',
    'Jin Itadori',
    'Kaori Itadori',
    // Sukuna existe dentro de Yuji, não como NPC separado passeando pela cidade.
    "Ryomen Sukuna (Yuji's Body)",
    "Ryomen Sukuna (Megumi's Body)",
    'Ryomen Sukuna (True Form)',
  ];

  const inicio = pares([
    c('Yuji Itadori', 'Tokyo Jujutsu High'),
    c('Megumi Fushiguro', 'Tokyo Jujutsu High'),
    c('Nobara Kugisaki', 'Tokyo Jujutsu High'),
    c('Satoru Gojo', 'Tokyo Jujutsu High'),
    c('Maki Zenin', 'Tokyo Jujutsu High'),
    c('Toge Inumaki', 'Tokyo Jujutsu High'),
    c('Panda', 'Tokyo Jujutsu High'),
    c('Masamichi Yaga', 'Tokyo Jujutsu High'),
    c('Shoko Ieiri', 'Tokyo Jujutsu High'),
    c('Kiyotaka Ijichi ', 'Tokyo Jujutsu High'),
    c('Kento Nanami', null),
    c('Yuta Okkotsu', null),
    c('Suguru Geto', null, false),
    c("Kenjaku (Geto' Body)", null),
    ...mortosAntesDoInicio.map(nome => c(nome, null, false)),
  ]);

  const kyoto = {
    ...inicio,
    ...pares([
      c('Yuji Itadori', 'Kyoto Jujutsu High'),
      c('Megumi Fushiguro', 'Kyoto Jujutsu High'),
      c('Nobara Kugisaki', 'Kyoto Jujutsu High'),
      c('Satoru Gojo', null),
      c('Aoi Todo', 'Kyoto Jujutsu High'),
      c('Kasumi Miwa', 'Kyoto Jujutsu High'),
      c('Mai Zenin', 'Kyoto Jujutsu High'),
      c('Momo Nishimiya', 'Kyoto Jujutsu High'),
      c('Noritoshi Kamo', 'Kyoto Jujutsu High'),
      c('Utahime Iori', 'Kyoto Jujutsu High'),
      c('Yoshinobu Gakuganji', 'Kyoto Jujutsu High'),
      c('Junpei Yoshino', null, false),
      c('Hanami', null, false),
    ]),
  };

  const shibuya = {
    ...kyoto,
    ...pares([
      c('Satoru Gojo', null),
      c('Yuji Itadori', 'Shibuya Station'),
      c('Megumi Fushiguro', 'Shibuya Station'),
      c('Nobara Kugisaki', 'Shibuya Station'),
      c('Maki Zenin', 'Shibuya Station'),
      c('Naobito Zenin', null, false),
      c('Kento Nanami', null, false),
      c('Jogo', null, false),
      c('Dagon (Real Form)', null, false),
      c('Mahito', null, false),
      c('Choso', 'Shibuya Station'),
      c('Aoi Todo', 'Shibuya Station'),
      c("Kenjaku (Geto' Body)", 'Shibuya Station'),
    ]),
  };

  const exterminio = {
    ...shibuya,
    ...pares([
      c('Satoru Gojo', null),
      c('Yuji Itadori', 'Tokyo No. 1 Colony'),
      c('Megumi Fushiguro', 'Tokyo No. 1 Colony'),
      c('Choso', 'Tokyo No. 1 Colony'),
      c('Yuta Okkotsu', 'Sendai Colony'),
      c('Maki Zenin', 'Tokyo No. 2 Colony'),
      c('Kinji Hakari', 'Tokyo No. 2 Colony'),
      c('Kirara Hoshi', 'Tokyo No. 2 Colony'),
      c('Hajime Kashimo', 'Tokyo No. 1 Colony'),
      c('Hiromi Higuruma', 'Tokyo No. 1 Colony'),
      c('Kenjaku (Geto\' Body)', 'Shinjuku'),
    ]),
  };

  // Garante que técnicas de elite sem dono explícito continuem rastreadas.
  if (eliteDe('Limitless')) {
    donoElite[eliteDe('Limitless')] = charPorNome.get('Satoru Gojo');
  }

  const pontos = [
    {
      id: 'inicio',
      nome: 'Início na Escola de Tóquio',
      ordem: 1,
      contexto:
        'Você chega ao mundo jujutsu no início do ano letivo da Escola Técnica de Jujutsu de Tóquio. Yuji Itadori foi declarado morto e voltou à vida como receptáculo de Sukuna; ele, Megumi Fushiguro e Nobara Kugisaki formam o trio de primeiros anos sob supervisão de Satoru Gojo. Espíritos amaldiçoados atacam Tóquio e os clãs ainda escondem suas ambições.',
      localInicial: local('Tokyo Jujutsu High'),
      personagens: inicio,
      frutas: frutasDoPonto(),
    },
    {
      id: 'evento-kyoto',
      nome: 'Evento de Intercâmbio de Kyoto',
      ordem: 2,
      contexto:
        'As escolas de Tóquio e Kyoto se enfrentam em uma competição que vira caos quando espíritos amaldiçoados invadem o evento. Alianças entre alunos mudam o tabuleiro, e Sukuna desperta um pouco mais.',
      localInicial: local('Kyoto Jujutsu High'),
      personagens: kyoto,
      frutas: frutasDoPonto(),
    },
    {
      id: 'incidente-shibuya',
      nome: 'Incidente de Shibuya',
      ordem: 3,
      contexto:
        'Uma cortina fecha Shibuya. Satoru Gojo é selado, e a cidade vira campo de batalha entre feiticeiros, maldições e o plano de Kenjaku. O mundo jujutsu nunca mais será o mesmo.',
      localInicial: local('Shibuya Station'),
      personagens: shibuya,
      frutas: frutasDoPonto(),
    },
    {
      id: 'jogo-de-exterminio',
      nome: 'Jogo de Extermínio',
      ordem: 4,
      contexto:
        'Kenjaku ativou o Jogo de Extermínio em colônias por todo o Japão. Feiticeiros e jogadores recém-despertos lutam por pontos enquanto Gojo continua selado. Encontrar aliados e sobreviver às regras do jogo é a única saída.',
      localInicial: local('Tokyo No. 1 Colony'),
      personagens: exterminio,
      frutas: frutasDoPonto(),
    },
  ];

  return { versaoBase: VERSAO_BASE, fonte: 'Jujutsu Kaisen API', pontos };
}

function main() {
  const dados = lerSnapshots();
  const mapas = criarMapas(dados);
  mapas.techById = porId(mapas.techniques);
  mapas.toolById = porId(mapas.tools);
  mapas.domainById = porId(mapas.domains);

  const personagens = gerarPersonagens(mapas);
  personagens.personagens = limparPersonagens(personagens.personagens);
  const ilhas = gerarIlhas(mapas);
  const frutas = gerarFrutas(mapas);
  const haki = gerarHaki();
  const ferramentas = gerarFerramentas(mapas);
  const timeline = gerarTimeline(mapas, frutas.donoElite);
  timeline.pontos = compactarTimeline(timeline.pontos, personagens.personagens);
  const { donoElite, ...frutasJson } = frutas;

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const saidas = {
    'characters.json': personagens,
    'islands.json': ilhas,
    'frutas.json': frutasJson,
    'haki.json': haki,
    'timeline.json': timeline,
    'ferramentas.json': ferramentas,
  };
  for (const [nome, conteudo] of Object.entries(saidas)) {
    fs.writeFileSync(
      path.join(OUT_DIR, nome),
      `${JSON.stringify(conteudo, null, 2)}\n`,
      'utf8',
    );
  }

  const elegiveis = frutasJson.frutas.filter(f => f.elegivelInicial).length;
  console.log(
    `Jujutsu: ${personagens.personagens.length} personagens, ${ilhas.ilhas.length} locais, ${frutasJson.frutas.length} técnicas/domínios (${elegiveis} elegíveis no início), ${ferramentas.ferramentas.length} ferramentas, ${timeline.pontos.length} pontos de timeline.`,
  );
}

main();
