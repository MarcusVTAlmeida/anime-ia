/* eslint-env node */
/**
 * Gera a base de conhecimento do universo Naruto a partir do snapshot local da
 * Dattebayo API (backups/naruto-api/), que expõe os mesmos dados de
 * https://dattebayo-api.onrender.com.
 *
 * Uso: node scripts/importNarutoApi.js
 * Saída: src/universes/naruto/knowledge/{characters,islands,frutas,haki,timeline,bijuus}.json
 *
 * O script é determinístico: a mesma entrada produz os mesmos arquivos.
 */
const fs = require('fs');
const path = require('path');
const { compactarTimeline } = require('./lib/compactarTimeline');
const { limparPersonagens } = require('./lib/limparPersonagens');

const ROOT = path.resolve(__dirname, '..');
const SNAPSHOT_DIR = path.join(ROOT, 'backups', 'naruto-api');
const OUT_DIR = path.join(ROOT, 'src', 'universes', 'naruto', 'knowledge');
const VERSAO_BASE = '1.0.0';

function ler(nome) {
  const caminho = path.join(SNAPSHOT_DIR, nome);
  if (!fs.existsSync(caminho)) {
    throw new Error(
      `Snapshot ausente: ${caminho}. Baixe os dados da Dattebayo API para backups/naruto-api.`,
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
  if (/is not in the list/i.test(s)) {
    s = s.split('"')[0].trim();
  }
  s = s.replace(/^File:[^\s]*\s*/i, '');
  s = s.replace(/\s*\((Anime|Novel|Manga|Movie|Game|OVA)[^)]*\)/gi, '');
  s = s.replace(/\s+/g, ' ').trim();
  if (
    !s ||
    /this article|stub|springtime of youth wiki|help the narutopedia/i.test(
      s,
    )
  ) {
    return '';
  }
  return s.slice(0, max);
}

function lista(valor, max = 20) {
  const bruto = Array.isArray(valor) ? valor : valor ? [valor] : [];
  const vistos = new Set();
  const saida = [];
  for (const item of bruto) {
    const limpo = limpar(item, 120);
    if (!limpo) {
      continue;
    }
    const chave = limpo.toLowerCase();
    if (vistos.has(chave)) {
      continue;
    }
    vistos.add(chave);
    saida.push(limpo);
    if (saida.length >= max) {
      break;
    }
  }
  return saida;
}

function idsUnicos(itens, base) {
  const usados = new Set();
  const mapa = new Map();
  for (const item of itens) {
    let id = base(item);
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

const KGG_INFO = {
  'Boil Release': {
    tipo: 'Kekkei Genkai',
    poder: 'Combina Água e Fogo para gerar vapor corrosivo e aumentar a força física.',
    elegivel: false,
  },
  Byakugan: {
    tipo: 'Dōjutsu',
    poder: 'Dōjutsu do clã Hyūga: visão quase 360°, enxerga a rede de chakra e os pontos de pressão do corpo.',
    elegivel: false,
  },
  'Crystal Release': {
    tipo: 'Kekkei Genkai',
    poder: 'Transforma matéria em cristais para atacar, prender e se defender.',
    elegivel: true,
  },
  'Dark Release': {
    tipo: 'Kekkei Genkai',
    poder: 'Absorve e manipula o chakra de técnicas inimigas.',
    elegivel: true,
  },
  'Eternal Mangekyō Sharingan': {
    tipo: 'Dōjutsu',
    poder: 'Mangekyō Sharingan imune à perda de visão, obtido ao transplantar os olhos de outro Uchiha.',
    elegivel: false,
  },
  'Explosion Release': {
    tipo: 'Kekkei Genkai',
    poder: 'Combina Terra e Relâmpago para criar explosões com o próprio chakra.',
    elegivel: true,
  },
  "Iburi Clan's Kekkei Genkai": {
    tipo: 'Kekkei Genkai de Clã',
    poder: 'Transforma o corpo em fumaça; instável e ligado ao clã Iburi.',
    elegivel: true,
  },
  'Ice Release': {
    tipo: 'Kekkei Genkai',
    poder: 'Combina Água e Vento para criar e manipular gelo.',
    elegivel: false,
  },
  "Isshiki's Dōjutsu": {
    tipo: 'Dōjutsu',
    poder: 'Dōjutsu de Isshiki Ōtsutsuki: reduz objetos e técnicas e os guarda em uma dimensão.',
    elegivel: false,
  },
  Jōgan: {
    tipo: 'Dōjutsu',
    poder: 'Dōjutsu raro de Boruto Uzumaki, ligado ao poder dos Ōtsutsuki.',
    elegivel: false,
  },
  "Jūgo's Clan's Kekkei Genkai": {
    tipo: 'Kekkei Genkai de Clã',
    poder: 'Absorve energia natural e transforma o corpo, com risco de perder o controle.',
    elegivel: true,
  },
  Ketsuryūgan: {
    tipo: 'Dōjutsu',
    poder: 'Dōjutsu do clã Chinoike: genjutsu poderoso e controle de líquidos com ferro.',
    elegivel: false,
  },
  "Kurama Clan's Kekkei Genkai": {
    tipo: 'Kekkei Genkai de Clã',
    poder: 'Genjutsu tão forte que se torna real.',
    elegivel: true,
  },
  'Lava Release': {
    tipo: 'Kekkei Genkai',
    poder: 'Combina Terra e Fogo para moldar lava e rocha derretida.',
    elegivel: false,
  },
  'Magnet Release': {
    tipo: 'Kekkei Genkai',
    poder: 'Combina Vento e Terra para manipular campos magnéticos, areia e ferro.',
    elegivel: true,
  },
  'Mangekyō Sharingan': {
    tipo: 'Dōjutsu',
    poder: 'Evolução rara do Sharingan com técnicas únicas, como Amaterasu e Susanoo; o uso cega o portador.',
    elegivel: false,
  },
  'Mud Release': {
    tipo: 'Kekkei Genkai',
    poder: 'Combina Água e Terra para criar e controlar lama.',
    elegivel: true,
  },
  "Ranmaru's Kekkei Genkai": {
    tipo: 'Dōjutsu',
    poder: 'Dōjutsu que enxerga através de obstáculos e cria ilusões.',
    elegivel: true,
  },
  "Rinha Clan's Kekkei Genkai": {
    tipo: 'Kekkei Genkai de Clã',
    poder: 'Manipula o próprio corpo para aumentar a força física.',
    elegivel: true,
  },
  Rinnegan: {
    tipo: 'Dōjutsu',
    poder: 'Dōjutsu lendário dos Seis Caminhos: domina gravidade, absorve chakra e revive os mortos.',
    elegivel: false,
  },
  "Ryūzetsu's Kekkei Genkai": {
    tipo: 'Kekkei Genkai de Clã',
    poder: 'Sela o chakra de espíritos em corpos vivos.',
    elegivel: false,
  },
  "Sakon and Ukon's Kekkei Genkai": {
    tipo: 'Kekkei Genkai de Clã',
    poder: 'Dois irmãos que compartilham corpos e se fundem a outras pessoas.',
    elegivel: true,
  },
  'Scorch Release': {
    tipo: 'Kekkei Genkai',
    poder: 'Combina Fogo e Vento para criar calor extremo que desidrata o alvo.',
    elegivel: true,
  },
  Senrigan: {
    tipo: 'Dōjutsu',
    poder: 'Dōjutsu de Ada: vê qualquer lugar do mundo e o futuro próximo.',
    elegivel: false,
  },
  Sharingan: {
    tipo: 'Dōjutsu',
    poder: 'Dōjutsu do clã Uchiha: copia técnicas, enxerga o fluxo de chakra e lança genjutsu.',
    elegivel: false,
  },
  Shikotsumyaku: {
    tipo: 'Kekkei Genkai de Clã',
    poder: 'Kekkei genkai do clã Kaguya: manipula os próprios ossos como armas.',
    elegivel: false,
  },
  'Steel Release': {
    tipo: 'Kekkei Genkai',
    poder: 'Endurece o corpo como aço.',
    elegivel: true,
  },
  'Storm Release': {
    tipo: 'Kekkei Genkai',
    poder: 'Combina Água e Relâmpago em feixes de energia guiados.',
    elegivel: true,
  },
  'Swift Release': {
    tipo: 'Kekkei Genkai',
    poder: 'Concede velocidade sobre-humana.',
    elegivel: true,
  },
  Tenseigan: {
    tipo: 'Dōjutsu',
    poder: 'Dōjutsu do clã Ōtsutsuki descendente de Hamura, obtido com chakra de Hamura e Byakugan.',
    elegivel: false,
  },
  'Typhoon Release': {
    tipo: 'Kekkei Genkai',
    poder: 'Combina Água e Vento em tempestades destrutivas.',
    elegivel: true,
  },
  'Wood Release': {
    tipo: 'Kekkei Genkai',
    poder: 'Combina Terra e Água para criar e controlar madeira; raro e ligado ao clã Senju.',
    elegivel: false,
  },
};

const BIJUU_INFO = {
  Shukaku: { caudas: 1, descricao: 'O Demônio de Uma Cauda, feito de areia e selado em Gaara.' },
  Matatabi: { caudas: 2, descricao: 'O Demônio de Duas Caudas, um gato feito de chamas azuis.' },
  Isobu: { caudas: 3, descricao: 'O Demônio de Três Caudas, uma tartaruga gigante ligada à água.' },
  'Son Gokū': { caudas: 4, descricao: 'O Demônio de Quatro Caudas, o Rei Macaco de lava e fogo.' },
  Kokuō: { caudas: 5, descricao: 'O Demônio de Cinco Caudas, com o poder do vapor.' },
  Saiken: { caudas: 6, descricao: 'O Demônio de Seis Caudas, uma lesma que expele ácido.' },
  Chōmei: { caudas: 7, descricao: 'O Demônio de Sete Caudas, um besouro alado de escamas.' },
  Gyūki: { caudas: 8, descricao: 'O Demônio de Oito Caudas, um polvo-touro de força colossal.' },
  Kurama: { caudas: 9, descricao: 'O Demônio de Nove Caudas, a raposa de chakra imenso e orgulho feroz.' },
  'Ten-Tails': { caudas: 10, descricao: 'O Demônio de Dez Caudas, origem das nove bestas.' },
};

const VILA_DESCRICOES = {
  Konohagakure:
    'A Vila Oculta da Folha, no País do Fogo. Casa do Hokage, da Academia Ninja e do Time 7.',
  Sunagakure:
    'A Vila Oculta da Areia, no País do Vento. Famosa pelo areia e pelos fantoches.',
  Kirigakure:
    'A Vila Oculta da Névoa, no País da Água. Conhecida pela névoa, pelos sete espadachins e pelos exames brutais.',
  Kumogakure:
    'A Vila Oculta das Nuvens, no País do Relâmpago. Ninjas velozes e ligados ao relâmpago.',
  Iwagakure:
    'A Vila Oculta da Pedra, no País da Terra. Forte tradição de Doton e explosivos.',
  Amegakure:
    'A Vila Oculta da Chuva, em guerra constante. Terra de Nagato, Konan e Yahiko.',
  Otogakure:
    'A Vila Oculta do Som, fundada por Orochimaru para experimentos proibidos.',
  Takigakure:
    'A Vila Oculta da Cachoeira, conhecida pela erva da imortalidade e por Kakuzu.',
  Yugakure:
    'A Vila Oculta das Termas, lar de Hidan antes de sua queda.',
  Kusagakure:
    'A Vila Oculta da Erva, campo de batalha e diplomacia entre grandes nações.',
  Uzushiogakure:
    'A antiga Vila da Redemoinho, terra do clã Uzumaki, destruída antes da história atual.',
  'Mount Myōboku':
    'A montanha dos sapos sábios, onde se aprende o Modo Sábio e se invoca sapos ninja.',
  'Ryūchi Cave':
    'A caverna das serpentes, onde se aprendem técnicas de sábio das serpentes.',
  'Shikkotsu Forest':
    'A floresta das lesmas, onde Tsunade e Sakura treinam o poder de cura.',
};

const VILA_REGIAO = {
  Konohagakure: 'País do Fogo',
  Sunagakure: 'País do Vento',
  Kirigakure: 'País da Água',
  Kumogakure: 'País do Relâmpago',
  Iwagakure: 'País da Terra',
  Amegakure: 'País da Chuva',
  Otogakure: 'País do Som',
  Takigakure: 'País da Cachoeira',
  Yugakure: 'País das Termas',
  Kusagakure: 'País da Erva',
  Uzushiogakure: 'País dos Redemoinhos',
  'Mount Myōboku': 'Terra dos Sapos',
  'Ryūchi Cave': 'Caverna das Serpentes',
  'Shikkotsu Forest': 'Floresta das Lesmas',
};

const EXTRAS_LOCAIS = [
  {
    id: 'vale-do-fim',
    nome: 'Vale do Fim',
    tipo: 'Campo de Batalha',
    descricao: 'O vale entre duas estátuas colossais onde Naruto e Sasuke se enfrentaram.',
    perigo: 'Alto',
  },
  {
    id: 'floresta-da-morte',
    nome: 'Floresta da Morte',
    tipo: 'Floresta',
    descricao: 'A floresta gigante da segunda etapa do Exame Chūnin, cheia de armadilhas e criaturas.',
    perigo: 'Alto',
  },
  {
    id: 'campo-de-treino-3',
    nome: 'Campo de Treino 3',
    tipo: 'Campo de Treino',
    descricao: 'O campo de treino do Time 7, com três estacas e muito espaço para treinar.',
    perigo: 'Baixo',
  },
  {
    id: 'campo-de-guerra',
    nome: 'Campo de Batalha da Quarta Guerra',
    tipo: 'Campo de Batalha',
    descricao: 'A planície onde a Aliança Shinobi enfrentou o exército da Akatsuki e os Zetsu.',
    perigo: 'Alto',
  },
  {
    id: 'esconderijo-da-akatsuki',
    nome: 'Esconderijo da Akatsuki',
    tipo: 'Esconderijo',
    descricao: 'Um covil subterrâneo onde os membros da Akatsuki se reúnem e selam bestas de cauda.',
    perigo: 'Alto',
  },
  {
    id: 'templo-do-fogo',
    nome: 'Templo do Fogo',
    tipo: 'Templo',
    descricao: 'O templo dos monges ninja do País do Fogo, guardião de técnicas de selamento.',
    perigo: 'Médio',
  },
];

const EXCLUIR_NOMES = new Set(
  [
    'Boruto Uzumaki',
    'Sarada Uchiha',
    'Mitsuki',
    'Kawaki',
    'Himawari Uzumaki',
    'Shikadai Nara',
    'Inojin Yamanaka',
    'Chocho Akimichi',
    'Metal Lee',
    'Shin Uchiha',
    'Kinshiki Otsutsuki',
    'Momoshiki Otsutsuki',
    'Doshu Goetsu',
    'Eida',
    'Daemon',
  ].map(norm),
);

const KEY_NAMES = [
  'Naruto Uzumaki',
  'Sasuke Uchiha',
  'Sakura Haruno',
  'Kakashi Hatake',
  'Itachi Uchiha',
  'Madara Uchiha',
  'Obito Uchiha',
  'Nagato',
  'Minato Namikaze',
  'Jiraiya',
  'Tsunade',
  'Gaara',
  'Rock Lee',
  'Hinata Hyuga',
  'Neji Hyuga',
  'Kiba Inuzuka',
  'Shikamaru Nara',
  'Choji Akimichi',
  'Ino Yamanaka',
  'Tenten',
  'Might Guy',
  'Killer B',
  'Kurama',
  'Orochimaru',
  'Hashirama Senju',
  'Tobirama Senju',
  'Hiruzen Sarutobi',
  'Asuma Sarutobi',
  'Kurenai Yuhi',
  'Konohamaru Sarutobi',
  'Yamato',
  'Sai',
  'Shino Aburame',
  'Kankuro',
  'Temari',
  'Deidara',
  'Sasori',
  'Kisame Hoshigaki',
  'Hidan',
  'Kakuzu',
  'Konan',
  'Shisui Uchiha',
  'Kushina Uzumaki',
  'Fugaku Uchiha',
  'Mikoto Uchiha',
  'Haku',
  'Zabuza Momochi',
  'Karin',
  'Suigetsu Hozuki',
  'Jugo',
  'Kimimaro',
  'Kabuto Yakushi',
  'Kaguya Otsutsuki',
  'Hagoromo Otsutsuki',
  'Indra Otsutsuki',
  'Asura Otsutsuki',
  'Shukaku',
  'Matatabi',
  'Isobu',
  'Son Goku',
  'Kokuo',
  'Saiken',
  'Chomei',
  'Gyuki',
  'Ten-Tails',
  'Han',
  'Roshi',
  'Yugito Nii',
  'Fu',
  'Utakata',
  'Yagura Karatachi',
  'Rin Nohara',
  'Sakumo Hatake',
  'Mabui',
  'A (Fourth Raikage)',
  'Mei Terumi',
  'Onoki',
  'Kurotsuchi',
  'Chiyo',
  'Darui',
  'Samui',
  'Omoi',
  'Karui',
  'Tayuya',
  'Anko Mitarashi',
  'Shizune',
  'White Zetsu',
  'Black Zetsu',
  'Yahiko',
  'Baki',
  'Hamura Otsutsuki',
  'Izuna Uchiha',
  'Mito Uzumaki',
  'Killer B',
  'Konohamaru Sarutobi',
  'Iruka Umino',
  'Teuchi',
  'Ayame',
];

const BEAST_NAMES = new Set(Object.keys(BIJUU_INFO).map(norm));

function pontuar(c) {
  const p = c.personal || {};
  const jutsu = lista(c.jutsu, 80).length;
  let score = Math.min(jutsu, 10);
  if (lista(p.classification, 20).length) score += 2;
  if (lista(p.kekkeiGenkai, 20).length) score += 2;
  if (p.tailedBeast) score += 3;
  if (p.clan) score += 1;
  if (c.rank && typeof c.rank === 'object' && c.rank.ninjaRank) score += 1;
  if (Array.isArray(c.uniqueTraits) && c.uniqueTraits.length) score += 1;
  if (
    /Kage|Sannin|S-rank|Jinch/i.test(
      JSON.stringify([p.classification, p.occupation, c.rank || {}]),
    )
  ) {
    score += 2;
  }
  if (
    lista(p.affiliation, 20).some(a =>
      /Akatsuki|Konohagakure|Sunagakure|Kirigakure|Kumogakure|Iwagakure|Amegakure|Otogakure/.test(
        a,
      ),
    )
  ) {
    score += 1;
  }
  return score;
}

function gerar(mapas) {
  const {
    villages,
    kkgInfo,
    villageSlugByName,
    charSlug,
    kkgSlugByName,
    selected,
  } = mapas;

  const villageByNorm = new Map(
    villages.map(v => [norm(v.name), villageSlugByName.get(v.id)]),
  );

  const personagens = selected.map(c => {
    const p = c.personal || {};
    const nome = limpar(c.name, 80) || String(c.name || '').trim();
    const id = charSlug.get(c.id) || slugify(nome);
    const afiliacoes = lista(p.affiliation, 10);
    const cla = lista(p.clan, 4).join(' / ');
    const classificacao = lista(p.classification, 8);
    const kkgNomes = lista(p.kekkeiGenkai, 6);
    const kkgValidos = kkgNomes
      .map(itemNome => kkgSlugByName.get(norm(itemNome)))
      .filter(Boolean);
    const kkgDetalhes = kkgNomes
      .map(itemNome => ({
        nome: itemNome,
        info: kkgInfo.get(norm(itemNome)) || null,
      }))
      .filter(item => item.info);

    let fruta = null;
    if (kkgNomes.length) {
      fruta = {
        nome: kkgNomes.slice(0, 4).join(' · '),
        tipo: kkgDetalhes[0]?.info?.tipo || 'Kekkei Genkai',
        poder: kkgDetalhes[0]?.info?.poder || '',
      };
    }

    const rankNinja = c.rank?.ninjaRank && typeof c.rank.ninjaRank === 'object'
      ? c.rank.ninjaRank
      : null;
    const rankTexto = rankNinja
      ? Object.values(rankNinja).filter(Boolean).slice(-1)[0] || ''
      : '';
    const rank = limpar(rankTexto, 40) || null;

    const papel =
      [...classificacao.slice(0, 3), rank].filter(Boolean).join(' · ') ||
      (afiliacoes.length
        ? `Shinobi de ${afiliacoes[0]}`
        : 'Personagem de Naruto');

    const essenciaPartes = [];
    if (cla) {
      essenciaPartes.push(`Clã: ${cla}.`);
    }
    if (kkgNomes.length) {
      essenciaPartes.push(`Kekkei Genkai: ${kkgNomes.join(', ')}.`);
    }
    if (p.tailedBeast) {
      essenciaPartes.push(
        `Besta de cauda: ${lista(p.tailedBeast, 6).join(', ')}.`,
      );
    }
    if (classificacao.length) {
      essenciaPartes.push(`Classificação: ${classificacao.join(', ')}.`);
    }

    const ferramentas = lista(c.tools, 8);
    if (ferramentas.length) {
      essenciaPartes.push(`Ferramentas: ${ferramentas.slice(0, 5).join(', ')}.`);
    }

    const jutsu = lista(c.jutsu, 14);
    const naturezas = lista(c.natureType, 10);

    let local = null;
    for (const afiliacao of afiliacoes) {
      const chave = norm(afiliacao.replace(/\s*\([^)]*\)\s*/g, ''));
      if (villageByNorm.has(chave)) {
        local = villageByNorm.get(chave);
        break;
      }
    }

    const imagens = Array.isArray(c.images) ? c.images : [];
    const familia =
      c.family && typeof c.family === 'object' && !Array.isArray(c.family)
        ? Object.values(c.family)
            .map(valor => limpar(String(valor || ''), 80))
            .filter(Boolean)
            .slice(0, 8)
        : [];

    const statusCanonico = limpar(String(p.status || ''), 40) || 'vivo';

    return {
      id,
      idApi: c.id,
      nome,
      epiteto: null,
      papel,
      tripulacao: afiliacoes.slice(0, 4).join(' / ') || null,
      local,
      fruta,
      haki: [],
      cla: cla || null,
      classificacao,
      rank,
      kekkeiGenkai: kkgNomes,
      kekkeiGenkaiIds: kkgValidos,
      naturezas,
      jutsus: jutsu,
      ferramentas,
      familiares: familia,
      status: 'vivo',
      statusCanonico,
      personalidade: '',
      essencia: essenciaPartes.join(' ').slice(0, 300),
      aliados: [],
      inimigos: [],
      imagem: imagens[0] || null,
      verificar: false,
    };
  });

  return { versaoBase: VERSAO_BASE, fonte: 'Dattebayo API', personagens };
}

function gerarIlhas(mapas) {
  const { villages, villageSlugByName, localSlugByName } = mapas;
  const ilhas = villages.map(v => {
    const nome = limpar(v.name, 80);
    const id = villageSlugByName.get(v.id);
    return {
      id,
      idApi: v.id,
      nome,
      regiao: VILA_REGIAO[nome] || 'Mundo Ninja',
      mar: 'Mundo Ninja',
      tipo: 'Vila Ninja',
      descricao:
        VILA_DESCRICOES[nome] ||
        `Vila ninja de ${nome}, no mundo shinobi.`,
      perigo: /Konohagakure|Sunagakure|Kirigakure|Kumogakure|Iwagakure|Otogakure|Amegakure/.test(
        nome,
      )
        ? 'Médio'
        : 'Baixo',
      verificar: false,
    };
  });
  EXTRAS_LOCAIS.forEach(extra => {
    ilhas.push({
      id: localSlugByName.get(extra.id) || extra.id,
      nome: extra.nome,
      regiao: extra.regiao || 'Mundo Ninja',
      mar: 'Mundo Ninja',
      tipo: extra.tipo,
      descricao: extra.descricao,
      perigo: extra.perigo,
      verificar: false,
    });
  });
  return { versaoBase: VERSAO_BASE, fonte: 'Dattebayo API', ilhas };
}

function gerarFrutas(mapas) {
  const { kkgRaw, kkgInfo, kkgSlugByName, personagens } = mapas;
  const frutas = [];
  const vistos = new Set();
  for (const item of kkgRaw) {
    const nome = limpar(item.name, 80);
    if (!nome) {
      continue;
    }
    const chave = norm(nome);
    if (vistos.has(chave)) {
      continue;
    }
    vistos.add(chave);
    const info = kkgInfo.get(chave) || {
      tipo: 'Kekkei Genkai',
      poder: 'Kekkei genkai hereditário do mundo shinobi.',
      elegivel: true,
    };
    const id = kkgSlugByName.get(chave);
    const usuarios = personagens
      .filter(p => (p.kekkeiGenkai || []).some(n => norm(n) === chave))
      .map(p => p.id);
    frutas.push({
      id,
      idApi: item.id,
      nome,
      tipo: info.tipo,
      poder: info.poder,
      significado: '',
      usuarioAtualId: usuarios[0] || null,
      usuarios,
      elegivelInicial: Boolean(info.elegivel),
      origem: 'kekkei-genkai',
      verificar: false,
    });
  }
  frutas.sort((a, b) => a.id.localeCompare(b.id));
  return { versaoBase: VERSAO_BASE, fonte: 'Dattebayo API', frutas };
}

function gerarHaki() {
  return {
    versaoBase: VERSAO_BASE,
    tipos: [
      {
        id: 'observacao',
        nome: 'Sensor',
        descricao:
          'Perceber assinaturas de chakra, intenções e armadilhas ao redor.',
      },
      {
        id: 'armamento',
        nome: 'Controle',
        descricao:
          'Moldar o chakra para reforçar o corpo, usar ninjutsu e controlar técnicas.',
      },
      {
        id: 'rei',
        nome: 'Reserva',
        descricao:
          'Reserva excepcional de chakra, capaz de sustentar técnicas enormes e modos especiais.',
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

function gerarBijus(mapas) {
  const { beasts, charSlugByName, selChars } = mapas;
  const bijus = [];
  for (const beast of beasts) {
    const nome = limpar(beast.name, 80);
    const info = BIJUU_INFO[nome];
    if (!info) {
      continue;
    }
    const id = slugify(nome);
    const char = selChars.find(c => norm(c.name) === norm(nome));
    bijus.push({
      id,
      idApi: beast.id,
      nome,
      caudas: info.caudas,
      descricao: info.descricao,
      elegivelJinchuriki: info.caudas >= 1 && info.caudas <= 9,
      personagemId: char ? charSlugByName.get(norm(char.name)) : null,
    });
  }
  bijus.sort((a, b) => a.caudas - b.caudas);
  return { versaoBase: VERSAO_BASE, fonte: 'Dattebayo API', bijus };
}

function gerarTimeline(mapas, frutasInfo) {
  const { personagens, localSlugByName, villageSlugByName, villages } = mapas;
  const porNome = new Map(personagens.map(p => [norm(p.nome), p.id]));
  const localPorNome = new Map(
    villages.map(v => [norm(v.name), villageSlugByName.get(v.id)]),
  );
  const loc = nome => {
    const extra = EXTRAS_LOCAIS.find(
      l => l.id === slugify(nome) || norm(l.nome) === norm(nome),
    );
    if (extra) {
      return extra.id;
    }
    if (localPorNome.has(norm(nome))) {
      return localPorNome.get(norm(nome));
    }
    return localSlugByName.get(slugify(nome)) || null;
  };
  const c = (nome, nomeLocal = undefined, vivo = true) => {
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
        local: nomeLocal === undefined ? undefined : nomeLocal ? loc(nomeLocal) : null,
      },
    ];
  };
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

  const foraDeCena = [
    'Minato Namikaze',
    'Kushina Uzumaki',
    'Hashirama Senju',
    'Tobirama Senju',
    'Sakumo Hatake',
    'Fugaku Uchiha',
    'Mikoto Uchiha',
    'Rin Nohara',
    'Shisui Uchiha',
    'Madara Uchiha',
    'Izuna Uchiha',
    'Kaguya Otsutsuki',
    'Hagoromo Otsutsuki',
    'Hamura Otsutsuki',
    'Indra Otsutsuki',
    'Asura Otsutsuki',
    'Mito Uzumaki',
    'Yahiko',
    'Dan Kato',
  ].map(nome => c(nome, null, false));

  const akatsuki = [
    'Itachi Uchiha',
    'Kisame Hoshigaki',
    'Deidara',
    'Sasori',
    'Hidan',
    'Kakuzu',
    'Konan',
    'Nagato',
    'White Zetsu',
    'Black Zetsu',
    'Obito Uchiha',
  ].map(nome => c(nome, null));

  const inicio = pares([
    c('Naruto Uzumaki', 'Konohagakure'),
    c('Sasuke Uchiha', 'Konohagakure'),
    c('Sakura Haruno', 'Konohagakure'),
    c('Kakashi Hatake', 'Konohagakure'),
    c('Konohamaru Sarutobi', 'Konohagakure'),
    c('Iruka Umino', 'Konohagakure'),
    c('Hiruzen Sarutobi', 'Konohagakure'),
    c('Shikamaru Nara', 'Konohagakure'),
    c('Choji Akimichi', 'Konohagakure'),
    c('Ino Yamanaka', 'Konohagakure'),
    c('Kiba Inuzuka', 'Konohagakure'),
    c('Shino Aburame', 'Konohagakure'),
    c('Hinata Hyuga', 'Konohagakure'),
    c('Neji Hyuga', 'Konohagakure'),
    c('Tenten', 'Konohagakure'),
    c('Rock Lee', 'Konohagakure'),
    c('Might Guy', 'Konohagakure'),
    c('Kurenai Yuhi', 'Konohagakure'),
    c('Asuma Sarutobi', 'Konohagakure'),
    c('Jiraiya', null),
    c('Tsunade', null),
    c('Orochimaru', null),
    c('Kabuto Yakushi', null),
    c('Gaara', 'Sunagakure'),
    c('Temari', 'Sunagakure'),
    c('Kankuro', 'Sunagakure'),
    c('Killer B', 'Kumogakure'),
    ...akatsuki,
    ...foraDeCena,
  ]);

  const exame = {
    ...inicio,
    ...pares([
      c('Hiruzen Sarutobi', null, false),
      c('Orochimaru', null),
      c('Kabuto Yakushi', null),
      c('Gaara', 'Konohagakure'),
      c('Temari', 'Konohagakure'),
      c('Kankuro', 'Konohagakure'),
      c('Naruto Uzumaki', 'Konohagakure'),
      c('Sasuke Uchiha', 'Konohagakure'),
      c('Sakura Haruno', 'Konohagakure'),
    ]),
  };

  const shippuden = {
    ...exame,
    ...pares([
      c('Naruto Uzumaki', 'Konohagakure'),
      c('Sakura Haruno', 'Konohagakure'),
      c('Kakashi Hatake', 'Konohagakure'),
      c('Tsunade', 'Konohagakure'),
      c('Jiraiya', null),
      c('Sasuke Uchiha', 'Otogakure'),
      c('Orochimaru', 'Otogakure'),
      c('Kabuto Yakushi', 'Otogakure'),
      c('Gaara', 'Sunagakure'),
      c('Temari', 'Sunagakure'),
      c('Kankuro', 'Sunagakure'),
      c('Chiyo', 'Sunagakure'),
      c('Itachi Uchiha', null),
      c('Kisame Hoshigaki', null),
      c('Deidara', null),
      c('Sasori', null),
    ]),
  };

  const mortosNaGuerra = [
    'Hiruzen Sarutobi',
    'Jiraiya',
    'Asuma Sarutobi',
    'Nagato',
    'Konan',
    'Kisame Hoshigaki',
    'Deidara',
    'Sasori',
    'Chiyo',
    'Kimimaro',
    'Itachi Uchiha',
  ].map(nome => c(nome, null, false));

  const guerra = {
    ...shippuden,
    ...pares([
      c('Naruto Uzumaki', 'Campo de Batalha da Quarta Guerra'),
      c('Sakura Haruno', 'Campo de Batalha da Quarta Guerra'),
      c('Kakashi Hatake', 'Campo de Batalha da Quarta Guerra'),
      c('Sasuke Uchiha', null),
      c('Gaara', 'Campo de Batalha da Quarta Guerra'),
      c('Killer B', 'Campo de Batalha da Quarta Guerra'),
      c('Might Guy', 'Campo de Batalha da Quarta Guerra'),
      c('Rock Lee', 'Campo de Batalha da Quarta Guerra'),
      c('Hinata Hyuga', 'Campo de Batalha da Quarta Guerra'),
      c('Shikamaru Nara', 'Campo de Batalha da Quarta Guerra'),
      c('Tsunade', 'Konohagakure'),
      c('Orochimaru', null),
      c('Kabuto Yakushi', null),
      ...mortosNaGuerra,
    ]),
  };

  const pontos = [
    {
      id: 'inicio',
      nome: 'Início na Vila da Folha',
      ordem: 1,
      contexto:
        'Você começa em Konohagakure, na época em que Naruto Uzumaki, Sasuke Uchiha e Sakura Haruno formam o Time 7 sob Kakashi Hatake. A Akatsuki age nas sombras e o Exame Chūnin se aproxima.',
      localInicial: loc('Konohagakure'),
      personagens: inicio,
      frutas: { ...frutasInfo },
    },
    {
      id: 'exame-chunin',
      nome: 'Exame Chūnin',
      ordem: 2,
      contexto:
        'As três etapas do Exame Chūnin reúnem genin de várias vilas em Konohagakure. Orochimaru infiltrou-se na prova e o Terceiro Hokage morreu protegendo a vila durante a invasão.',
      localInicial: loc('Konohagakure'),
      personagens: exame,
      frutas: { ...frutasInfo },
    },
    {
      id: 'akatsuki',
      nome: 'Ataque da Akatsuki',
      ordem: 3,
      contexto:
        'Dois anos e meio depois, a Akatsuki caça os jinchūriki para selar as nove bestas de cauda. Sasuke treina com Orochimaru e o Kazekage Gaara foi sequestrado.',
      localInicial: loc('Sunagakure'),
      personagens: shippuden,
      frutas: { ...frutasInfo },
    },
    {
      id: 'guerra-ninja',
      nome: 'Quarta Guerra Ninja',
      ordem: 4,
      contexto:
        'A Aliança Shinobi enfrenta o exército de Zetsu, a Akatsuki e os reanimados da Técnica de Reencarnação Impura. O plano do Olho da Lua e o despertar de Kaguya Ōtsutsuki ameaçam o mundo inteiro.',
      localInicial: loc('Campo de Batalha da Quarta Guerra'),
      personagens: guerra,
      frutas: { ...frutasInfo },
    },
  ];

  return { versaoBase: VERSAO_BASE, fonte: 'Dattebayo API', pontos };
}

function main() {
  const chars = colecao(ler('Characters.json'), 'characters');
  const villages = colecao(ler('villages.json'), 'villages').filter(v =>
    limpar(v.name, 80),
  );
  const kkgRaw = colecao(ler('kekkei-genkai.json'), 'kekkei-genkai');
  const beasts = colecao(ler('tailed-beasts.json'), 'tailed-beasts');

  const keyNames = new Set(KEY_NAMES.map(norm));

  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  const borutoSomente = c => {
    const bruto = JSON.stringify(c.debut || {});
    if (!/Boruto/i.test(bruto)) {
      return false;
    }
    const narutoSerie =
      /Naruto\s+(Chapter|Episode)/i.test(bruto) ||
      /Naruto\s+Shipp[uū]den/i.test(bruto);
    return !narutoSerie;
  };
  const base = chars.filter(
    c =>
      isObj(c.personal) &&
      c.name !== 'Local Sitemap' &&
      !EXCLUIR_NOMES.has(norm(c.name)) &&
      c.debut &&
      !borutoSomente(c) &&
      !/^Game$/i.test(String(c.debut.appearsIn || '')),
  );

  const selectedMap = new Map();
  base.forEach(c => {
    const mobile = /Naruto Mobile|Shinobi Collection/i.test(
      JSON.stringify(c.debut || {}),
    );
    if (pontuar(c) >= 5 && !mobile) {
      selectedMap.set(c.id, c);
    }
  });
  chars.forEach(c => {
    if (!isObj(c.personal) || EXCLUIR_NOMES.has(norm(c.name))) {
      return;
    }
    const nome = norm(c.name);
    if (
      (keyNames.has(nome) || BEAST_NAMES.has(nome)) &&
      !borutoSomente(c)
    ) {
      selectedMap.set(c.id, c);
    }
  });

  // Hokage e personagens icônicos sempre presentes.
  const selected = [...selectedMap.values()].sort(
    (a, b) => pontuar(b) - pontuar(a) || String(a.name).localeCompare(String(b.name)),
  );

  const charSlug = idsUnicos(selected, c => slugify(c.name));
  const charSlugByName = new Map(
    selected.map(c => [norm(c.name), charSlug.get(c.id)]),
  );
  const villageSlugByName = idsUnicos(villages, v => slugify(v.name));

  const kkgInfo = new Map(
    Object.entries(KGG_INFO).map(([nome, info]) => [norm(nome), info]),
  );
  const kkgEntries = [];
  const kkgSeen = new Set();
  kkgRaw.forEach(k => {
    const nome = limpar(k.name, 80);
    const chave = norm(nome);
    if (!nome || kkgSeen.has(chave)) {
      return;
    }
    kkgSeen.add(chave);
    kkgEntries.push({ id: chave, nome, raw: k });
  });
  const kkgSlugByName = new Map(kkgEntries.map(e => [e.id, slugify(e.nome)]));

  const extraSlugs = new Map(EXTRAS_LOCAIS.map(l => [l.id, l.id]));

  const mapas = {
    chars,
    villages,
    kkgRaw,
    beasts,
    kkgInfo,
    villageSlugByName,
    charSlug,
    charSlugByName,
    kkgSlugByName,
    selected,
    selChars: selected,
    personagens: [],
    localSlugByName: extraSlugs,
  };

  const personagensJson = gerar(mapas);
  const EPITETOS_EXTRAS = {
    nagato: 'Pain',
    'obito-uchiha': 'Tobi',
  };
  personagensJson.personagens.forEach(personagem => {
    if (EPITETOS_EXTRAS[personagem.id]) {
      personagem.epiteto = EPITETOS_EXTRAS[personagem.id];
    }
  });
  personagensJson.personagens = limparPersonagens(
    personagensJson.personagens,
  );
  mapas.personagens = personagensJson.personagens;

  // Os locais extras precisam de slug estável no mapa de locais.
  const ilhasJson = gerarIlhas({
    ...mapas,
    localSlugByName: extraSlugs,
  });
  const frutasJson = gerarFrutas(mapas);

  // Donos iniciais das kekkei genkai mais raras (bloqueia aquisição livre).
  const donosKkg = {
    sharingan: 'sasuke-uchiha',
    'mangekyo-sharingan': 'itachi-uchiha',
    'eternal-mangekyo-sharingan': 'sasuke-uchiha',
    rinnegan: 'nagato',
    byakugan: 'hinata-hyuga',
    'wood-release': 'hashirama-senju',
    shikotsumyaku: 'kimimaro',
    'ice-release': 'haku',
    'lava-release': 'mei-terumi',
    'boil-release': 'mei-terumi',
    'magnet-release': 'gaara',
    'storm-release': 'darui',
    'explosion-release': 'deidara',
    'scorch-release': 'pakura',
    'tenseigan': null,
  };
  const frutasDono = {};
  Object.entries(donosKkg).forEach(([id, dono]) => {
    if (frutasJson.frutas.some(f => f.id === id) && personagensJson.personagens.some(p => p.id === dono)) {
      frutasDono[id] = dono;
    }
  });

  const bijusJson = gerarBijus(mapas);
  const hakiJson = gerarHaki();
  const timelineJson = gerarTimeline(mapas, frutasDono);
  timelineJson.pontos = compactarTimeline(
    timelineJson.pontos,
    personagensJson.personagens,
  );

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const saidas = {
    'characters.json': personagensJson,
    'islands.json': ilhasJson,
    'frutas.json': frutasJson,
    'haki.json': hakiJson,
    'timeline.json': timelineJson,
    'bijuus.json': bijusJson,
  };
  for (const [nome, conteudo] of Object.entries(saidas)) {
    fs.writeFileSync(
      path.join(OUT_DIR, nome),
      `${JSON.stringify(conteudo, null, 2)}\n`,
      'utf8',
    );
  }

  console.log(
    `Naruto: ${personagensJson.personagens.length} personagens, ${ilhasJson.ilhas.length} locais, ${frutasJson.frutas.length} kekkei genkai, ${bijusJson.bijus.length} bestas de cauda, ${timelineJson.pontos.length} pontos de timeline.`,
  );
}

main();
