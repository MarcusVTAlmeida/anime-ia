#!/usr/bin/env node
'use strict';

/**
 * Importador da enciclopédia de One Piece.
 *
 * Consulta a MediaWiki API de https://onepiece.fandom.com e lê a infobox
 * (portable infobox, atributos data-source) das páginas listadas em
 * scripts/lista.json. Gera apenas os campos usados pelo jogo.
 *
 * Regras:
 * - nunca inventa: campo ausente vira null/[] e recebe "verificar": true;
 * - os textos são resumidos/reescritos, sem copiar parágrafos da wiki;
 * - cada registro mantém fonte e crédito (One Piece Wiki, CC-BY-SA);
 * - falha de uma página não derruba a importação inteira.
 *
 * Uso:
 *   node scripts/importWiki.js
 *   node scripts/importWiki.js --pausa=900
 *   node scripts/importWiki.js --categoria=frutas --limite=50
 *   node scripts/importWiki.js --categoria=Category:East_Blue_Islands --limite=50 --incremental
 *   node scripts/importWiki.js --saida=knowledge-db --limite=2000
 *   node scripts/importWiki.js --lista=/tmp/opencode/lista-full.json --saida=knowledge-db
 */

const fs = require('fs/promises');
const path = require('path');

const API = 'https://onepiece.fandom.com/api.php';
const RAIZ = path.resolve(__dirname, '..');
const LISTA = path.resolve(
  RAIZ,
  String(lerArgumento('lista', path.join('scripts', 'lista.json'))),
);
const MANUAIS = [
  path.join(RAIZ, 'fontes', 'onepiece.json'),
  path.join(RAIZ, 'fontes', 'onepiece-expansao.json'),
  path.join(__dirname, 'fontes', 'onepiece.json'),
];
const VERSAO_BASE = '1.0.0';
const CREDITO = 'One Piece Wiki (Fandom) — CC-BY-SA';
const USER_AGENT =
  'anime-ia-importador/1.0 (projeto educacional; contato local)';

const CATEGORIAS_DESCOBERTA = {
  personagens: 'Category:Straw Hat Pirates',
  ilhas: 'Category:East Blue Islands',
  frutas: 'Category:Devil Fruits',
};

const ARQUIVOS = {
  personagens: 'characters.json',
  ilhas: 'islands.json',
  frutas: 'fruits.json',
};

function lerArgumento(nome, padrao) {
  const prefixo = `--${nome}=`;
  const achado = process.argv.find(arg => arg.startsWith(prefixo));
  if (!achado) {
    return padrao;
  }
  return achado.slice(prefixo.length);
}

const PAUSA_MS = Math.max(0, Number(lerArgumento('pausa', 700)) || 0);
const LIMITE = Math.max(1, Number(lerArgumento('limite', 100)) || 100);
const CATEGORIA_ARG = String(lerArgumento('categoria', '')).trim();
const INCREMENTAL =
  process.argv.includes('--incremental') ||
  ['1', 'true', 'sim'].includes(
    String(lerArgumento('incremental', '')).toLowerCase(),
  );
const SAIDA_ARG = String(lerArgumento('saida', '')).trim();
const DESTINO = SAIDA_ARG
  ? path.resolve(RAIZ, SAIDA_ARG)
  : path.join(RAIZ, 'src', 'universes', 'onepiece', 'knowledge');

function dormir(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function hoje() {
  return new Date().toISOString().slice(0, 10);
}

function slug(valor) {
  return String(valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function resolverCategoria(valor) {
  const bruto = String(valor || '').trim();
  if (!bruto) {
    return null;
  }

  const normalizado = slug(bruto);
  if (['personagens', 'characters', 'character'].includes(normalizado)) {
    return { chave: 'personagens', titulo: CATEGORIAS_DESCOBERTA.personagens };
  }
  if (['ilhas', 'islands', 'island'].includes(normalizado)) {
    return { chave: 'ilhas', titulo: CATEGORIAS_DESCOBERTA.ilhas };
  }
  if (['frutas', 'fruits', 'fruit', 'devil-fruits'].includes(normalizado)) {
    return { chave: 'frutas', titulo: CATEGORIAS_DESCOBERTA.frutas };
  }

  const chave = /island|ilha/i.test(bruto)
    ? 'ilhas'
    : /fruit|fruta/i.test(bruto)
      ? 'frutas'
      : 'personagens';

  return {
    chave,
    titulo: /^Category:/i.test(bruto) ? bruto : `Category:${bruto}`,
  };
}

function limparTexto(valor, maximo = 400) {
  if (typeof valor !== 'string') {
    return '';
  }
  return valor
    .replace(/\s+/g, ' ')
    .replace(/\s*([;,])\s*/g, '$1 ')
    .replace(/^[\s;,.]+|[\s;,]+$/g, '')
    .trim()
    .slice(0, maximo);
}

function decodificarHtml(valor) {
  const entidades = {
    '&nbsp;': ' ',
    '&amp;': '&',
    '&quot;': '"',
    '&#39;': "'",
    '&apos;': "'",
    '&lt;': '<',
    '&gt;': '>',
    '&mdash;': '—',
    '&ndash;': '–',
    '&hellip;': '…',
  };

  return String(valor || '').replace(
    /&(?:nbsp|amp|quot|#39|apos|lt|gt|mdash|ndash|hellip);/g,
    entidade => entidades[entidade] || entidade,
  );
}

function htmlParaTexto(html) {
  return limparTexto(
    decodificarHtml(
      String(html || '')
        .replace(/<sup[^>]*class="reference"[\s\S]*?<\/sup>/gi, '')
        .replace(/<br\s*\/?>/gi, '; ')
        .replace(/<[^>]+>/g, ' '),
    ),
    700,
  );
}

const FILTRO_CRONOLOGIA =
  /\b(arc|saga|chapter|episode|timeline|chronology|timeskip|time skip|years? ago|manga|anime|volume)\b/i;
const FILTRO_ANO = /\b(1\d{3}|20\d{2})\b/;

function textoAtemporal(texto, maximo = 360) {
  const frases = String(texto || '')
    .split(/(?<=[.!?])\s+/)
    .map(frase => frase.trim())
    .filter(frase => frase.length >= 20);

  const mantidas = [];

  for (const frase of frases) {
    if (FILTRO_CRONOLOGIA.test(frase) || FILTRO_ANO.test(frase)) {
      continue;
    }
    mantidas.push(frase);
    if (mantidas.join(' ').length >= maximo) {
      break;
    }
  }

  return limparTexto(mantidas.join(' '), maximo) || null;
}

function extrairParagrafos(html) {
  const paragrafos = [];
  const regex = /<p[^>]*>([\s\S]*?)<\/p>/gi;
  let encontrado;

  while ((encontrado = regex.exec(String(html || '')))) {
    const texto = htmlParaTexto(encontrado[1]);
    if (texto.length >= 20) {
      paragrafos.push(texto);
    }
  }

  return paragrafos;
}

function extrairLead(html) {
  const semInfobox = String(html || '')
    .replace(/<aside[\s\S]*?<\/aside>/gi, ' ')
    .replace(/<table[\s\S]*?<\/table>/gi, ' ');
  const antesDoPrimeiroH2 = semInfobox.split(/<h2/i)[0];
  const paragrafos = extrairParagrafos(antesDoPrimeiroH2);
  const texto = paragrafos.length
    ? paragrafos.slice(0, 3).join(' ')
    : htmlParaTexto(antesDoPrimeiroH2);
  return textoAtemporal(texto);
}

function extrairSecao(html, padrao) {
  const conteudo = String(html || '');
  const titulos = [];
  const regex = /<h([23])[^>]*>([\s\S]*?)<\/h\1>/gi;
  let encontrado;

  while ((encontrado = regex.exec(conteudo))) {
    titulos.push({
      inicio: encontrado.index + encontrado[0].length,
      titulo: htmlParaTexto(encontrado[2]),
    });
  }

  for (let indice = 0; indice < titulos.length; indice += 1) {
    if (!padrao.test(titulos[indice].titulo)) {
      continue;
    }
    const fim =
      indice + 1 < titulos.length ? titulos[indice + 1].inicio : conteudo.length;
    const trecho = conteudo.slice(titulos[indice].inicio, fim);
    const paragrafos = extrairParagrafos(trecho);
    return paragrafos.length ? paragrafos.join(' ') : htmlParaTexto(trecho);
  }

  return '';
}

function extrairLinkHabilidades(html) {
  const link = String(html || '').match(
    /href="\/wiki\/([^"#]*Abilities_and_Powers[^"#]*)"/i,
  );
  if (!link) {
    return null;
  }
  return decodeURIComponent(link[1]).replace(/_/g, ' ');
}

function extrairHistoria(html, chave) {
  const biografia = extrairLead(html);
  let habilidades = null;

  if (chave === 'personagens') {
    habilidades = textoAtemporal(
      extrairSecao(html, /abilities|powers|habilidades|poderes/i),
    );
  } else if (chave === 'frutas') {
    habilidades = textoAtemporal(
      extrairSecao(html, /strengths|weaknesses|abilities|powers|habilidades/i),
    );
  }

  return {
    biografia: biografia || null,
    habilidades: habilidades || null,
  };
}

/**
 * Extrai os pares campo/valor da portable infobox. Cada campo começa em
 * data-source="nome" e o valor fica no primeiro .pi-data-value.
 */
function extrairInfobox(html) {
  const campos = {};
  const marcas = [];
  const regex = /data-source="([^"]+)"/g;
  let encontrado;

  while ((encontrado = regex.exec(html))) {
    marcas.push({ chave: encontrado[1], indice: encontrado.index });
  }

  marcas.forEach((marca, indice) => {
    if (Object.prototype.hasOwnProperty.call(campos, marca.chave)) {
      return;
    }

    const fim = indice + 1 < marcas.length ? marcas[indice + 1].indice : html.length;
    const trecho = html.slice(marca.indice, fim);
    const valor = trecho.match(/pi-data-value[^>]*>([\s\S]*?)<\/div>/i);

    if (valor) {
      const texto = htmlParaTexto(valor[1]);
      if (texto) {
        campos[marca.chave] = texto;
      }
    }
  });

  return campos;
}

function primeiroSegmento(valor) {
  const partes = limparTexto(valor, 500)
    .split(';')
    .map(parte => parte.trim())
    .filter(Boolean);
  return partes.length ? partes[0] : '';
}

function removerParenteses(valor) {
  return limparTexto(String(valor || '').replace(/\s*\([^)]*\)\s*/g, ' '), 160);
}

function extrairNumero(valor) {
  // A infobox pode listar a recompensa atual e as antigas em sequência.
  // Pegamos apenas o primeiro número completo, não os dígitos de todos.
  const texto = String(valor || '').replace(/\s+/g, ' ');
  const agrupado = texto.match(/\d{1,3}(?:,\s*\d{3})+/);
  const bruto = agrupado
    ? agrupado[0].replace(/[,\s]/g, '')
    : (texto.match(/\d+/) || [''])[0];

  if (!bruto) {
    return null;
  }
  const numero = Number(bruto);
  return Number.isFinite(numero) ? numero : null;
}

function statusDoCampo(valor) {
  const texto = limparTexto(valor, 80).toLowerCase();
  if (!texto) {
    return null;
  }
  if (/(alive|vivo|ativa|active)/.test(texto)) {
    return 'vivo';
  }
  if (/(deceased|dead|morto|falecido)/.test(texto)) {
    return 'morto';
  }
  return 'incerto';
}

async function requisitar(url, tentativas = 4) {
  let ultimoErro;

  for (let tentativa = 1; tentativa <= tentativas; tentativa += 1) {
    try {
      const resposta = await fetch(url, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json',
        },
      });

      if (!resposta.ok) {
        if (resposta.status === 429) {
          const retryAfter = Number(resposta.headers.get('retry-after'));
          const espera =
            Number.isFinite(retryAfter) && retryAfter > 0
              ? retryAfter * 1000
              : 5000 * tentativa;
          const erro = new Error('HTTP 429 (limite de requisições)');
          erro.status = 429;
          erro.espera = espera;
          throw erro;
        }
        throw new Error(`HTTP ${resposta.status}`);
      }

      return await resposta.json();
    } catch (erro) {
      ultimoErro = erro;
      if (tentativa < tentativas) {
        await dormir(erro.espera || 1200 * tentativa);
      }
    }
  }

  throw ultimoErro;
}

async function consultarRevisao(pagina) {
  const parametros = new URLSearchParams({
    action: 'query',
    prop: 'revisions',
    rvprop: 'timestamp|ids',
    rvslots: 'main',
    titles: pagina,
    redirects: '1',
    format: 'json',
    formatversion: '2',
  });

  const resposta = await requisitar(`${API}?${parametros.toString()}`);
  const paginaApi = resposta.query?.pages?.[0];
  const revisao = paginaApi?.revisions?.[0];

  if (!paginaApi || !revisao || !revisao.timestamp) {
    throw new Error('A página não retornou uma revisão da wiki.');
  }

  return {
    titulo: paginaApi.title || pagina,
    revisaoWiki: revisao.timestamp,
  };
}

async function consultarTextoPagina(pagina) {
  const parametros = new URLSearchParams({
    action: 'parse',
    page: pagina,
    prop: 'text',
    format: 'json',
    formatversion: '2',
    redirects: '1',
  });

  const resposta = await requisitar(`${API}?${parametros.toString()}`);

  if (resposta.error) {
    throw new Error(resposta.error.info || 'Página não encontrada.');
  }
  if (!resposta.parse || !resposta.parse.text) {
    throw new Error('A página não retornou conteúdo.');
  }

  return resposta.parse.text;
}

async function descobrirCategoria(categoria, limite) {
  const paginas = [];
  const titulo = /^Category:/i.test(categoria)
    ? categoria
    : `Category:${categoria}`;
  let continuar = null;

  do {
    const restante = Math.max(1, limite - paginas.length);
    const parametros = new URLSearchParams({
      action: 'query',
      list: 'categorymembers',
      cmtitle: titulo,
      cmtype: 'page',
      cmnamespace: '0',
      cmlimit: String(Math.min(500, restante)),
      format: 'json',
      formatversion: '2',
    });

    if (continuar) {
      parametros.set('cmcontinue', continuar);
    }

    const resposta = await requisitar(`${API}?${parametros.toString()}`);
    const membros = resposta.query?.categorymembers || [];

    membros.forEach(membro => {
      if (membro.ns === 0 && membro.title) {
        paginas.push(membro.title);
      }
    });

    continuar = resposta.continue?.cmcontinue || null;

    if (PAUSA_MS > 0) {
      await dormir(PAUSA_MS);
    }
  } while (continuar && paginas.length < limite);

  return [...new Set(paginas)].slice(0, limite);
}

async function consultarPagina(pagina, opcoes = {}) {
  const parametros = new URLSearchParams({
    action: 'parse',
    page: pagina,
    prop: 'text',
    format: 'json',
    formatversion: '2',
    redirects: '1',
  });

  const resposta = await requisitar(`${API}?${parametros.toString()}`);

  if (resposta.error) {
    throw new Error(resposta.error.info || 'Página não encontrada.');
  }
  if (!resposta.parse || !resposta.parse.text) {
    throw new Error('A página não retornou infobox.');
  }

  const html = resposta.parse.text;
  const historia = extrairHistoria(html, opcoes.chave);

  if (opcoes.chave === 'personagens' && !historia.habilidades) {
    const linkHabilidades = extrairLinkHabilidades(html);
    if (linkHabilidades) {
      try {
        const htmlHabilidades = await consultarTextoPagina(linkHabilidades);
        historia.habilidades = extrairLead(htmlHabilidades);
      } catch (erro) {
        historia.habilidades = null;
      }
    }
  }

  return {
    titulo: resposta.parse.title || pagina,
    campos: extrairInfobox(html),
    historia,
    revisaoWiki: opcoes.revisaoWiki || null,
    url: `https://onepiece.fandom.com/wiki/${encodeURIComponent(
      String(pagina).replace(/\s+/g, '_'),
    )}`,
  };
}

async function carregarJSON(caminho) {
  try {
    return JSON.parse(await fs.readFile(caminho, 'utf8'));
  } catch (erro) {
    return null;
  }
}

async function carregarManual() {
  const combinado = {
    personagens: {},
    ilhas: {},
    frutas: {},
  };
  const caminhos = [];

  for (const caminho of MANUAIS) {
    const dados = await carregarJSON(caminho);
    if (!dados) {
      continue;
    }

    caminhos.push(path.relative(RAIZ, caminho));

    for (const chave of Object.keys(combinado)) {
      Object.assign(combinado[chave], dados[chave] || {});
    }
  }

  return {
    dados: combinado,
    caminho: caminhos.length ? caminhos.join(' + ') : null,
  };
}

function normalizarEntrada(entrada) {
  if (typeof entrada === 'string') {
    return { pagina: entrada, id: slug(entrada) };
  }
  if (!entrada || typeof entrada.pagina !== 'string') {
    return null;
  }
  return {
    pagina: entrada.pagina,
    id: entrada.id || slug(entrada.nome || entrada.pagina),
  };
}

function combinarComManual(registro, manual) {
  if (!manual || typeof manual !== 'object') {
    return registro;
  }

  const saida = { ...registro };

  Object.keys(manual).forEach(chave => {
    const valor = manual[chave];
    if (valor === undefined) {
      return;
    }
    if (Array.isArray(valor) && valor.length === 0 && saida[chave] !== undefined) {
      return;
    }
    saida[chave] = valor;
  });

  return saida;
}

function finalizarRegistro(registro, obrigatorios) {
  const ausentes = obrigatorios.filter(chave => {
    const valor = registro[chave];
    if (valor === null || valor === undefined || valor === '') {
      return true;
    }
    return Array.isArray(valor) && valor.length === 0;
  });

  const campos = Array.from(
    new Set([...(registro.camposVerificar || []), ...ausentes]),
  );

  const verificar = Boolean(registro.verificar || campos.length > 0);

  return {
    ...registro,
    verificar,
    camposVerificar: campos,
    statusCanonico:
      registro.statusCanonico || (verificar ? 'incerto' : 'confirmado'),
  };
}

function incrementarVersao(versao) {
  const partes = String(versao || '1.0.0').match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!partes) {
    return '1.0.1';
  }
  return `${partes[1]}.${partes[2]}.${Number(partes[3]) + 1}`;
}

function maiorVersao(versoes) {
  const validas = versoes
    .filter(versao => typeof versao === 'string')
    .map(versao => {
      const partes = versao.match(/^(\d+)\.(\d+)\.(\d+)/);
      return partes
        ? [Number(partes[1]), Number(partes[2]), Number(partes[3])]
        : null;
    })
    .filter(Boolean)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);

  return validas.length
    ? validas[validas.length - 1].join('.')
    : VERSAO_BASE;
}

function registroSemVerificadoEm(registro) {
  const copia = { ...registro };
  delete copia.verificadoEm;
  return copia;
}

function registroMudou(anterior, atual) {
  if (!anterior) {
    return true;
  }
  if (anterior.revisaoWiki !== atual.revisaoWiki) {
    return true;
  }
  return (
    JSON.stringify(registroSemVerificadoEm(anterior)) !==
    JSON.stringify(registroSemVerificadoEm(atual))
  );
}

function mesclarRegistros(existentes, processados) {
  const mapa = new Map(
    (Array.isArray(existentes) ? existentes : []).map(registro => [
      registro.id,
      registro,
    ]),
  );
  processados.forEach(registro => {
    mapa.set(registro.id, registro);
  });
  return [...mapa.values()];
}

async function carregarExistentes() {
  const existentes = {};

  for (const chave of Object.keys(ARQUIVOS)) {
    const dados = await carregarJSON(path.join(DESTINO, ARQUIVOS[chave]));
    existentes[chave] = {
      versaoBase: dados?.versaoBase || null,
      registros: Array.isArray(dados?.[chave]) ? dados[chave] : [],
    };
  }

  return existentes;
}

function listaOuNenhum(itens, vazio = 'Nenhum') {
  return itens.length ? itens.map(item => `- ${item}`).join('\n') : `- ${vazio}`;
}

async function gravarDiff({
  versaoAnterior,
  versaoNova,
  categorias,
  limite,
  incremental,
  estatisticas,
  erros,
}) {
  const linhas = [
    '# Importação da Wiki',
    '',
    `Data: ${new Date().toISOString()}`,
    `Versão da base: ${versaoAnterior} -> ${versaoNova}`,
    `Categorias: ${categorias || 'lista.json'}`,
    `Limite por lote: ${limite}`,
    `Modo incremental: ${incremental ? 'sim' : 'não'}`,
    '',
    `## Novos (${estatisticas.novos.length})`,
    listaOuNenhum(estatisticas.novos),
    '',
    `## Alterados (${estatisticas.alterados.length})`,
    listaOuNenhum(estatisticas.alterados),
    '',
    `## Falhas (${erros.length})`,
    listaOuNenhum(erros),
    '',
    `## Ignorados sem alteração (${estatisticas.ignorados.length})`,
    listaOuNenhum(estatisticas.ignorados),
    '',
  ];

  await fs.writeFile(
    path.join(RAIZ, 'IMPORT_DIFF.md'),
    `${linhas.join('\n')}\n`,
    'utf8',
  );
}

function mapaDeFrutas(lista, manual) {  const mapa = {};

  (lista.frutas || []).forEach(entrada => {
    const normalizada = normalizarEntrada(entrada);
    if (normalizada) {
      mapa[normalizada.pagina.toLowerCase()] = normalizada.id;
    }
  });

  Object.keys(manual.frutas || {}).forEach(chave => {
    const registro = manual.frutas[chave] || {};
    const id = registro.id || chave;
    const pagina = registro.pagina || registro.nome || chave;
    if (pagina) {
      mapa[String(pagina).toLowerCase()] = id;
    }
    mapa[String(chave).toLowerCase()] = id;
  });

  return mapa;
}

function montarPersonagem(entrada, pagina, manual, mapaFrutas) {
  const campos = pagina.campos;
  const nomeFruta = removerParenteses(primeiroSegmento(campos.dfname || ''));
  const frutaId = nomeFruta
    ? mapaFrutas[nomeFruta.toLowerCase()] || slug(nomeFruta)
    : null;
  const localBruto = removerParenteses(
    primeiroSegmento(campos.residence || campos.origin || ''),
  );

  const registro = {
    id: entrada.id,
    nome: pagina.titulo,
    epiteto: removerParenteses(campos.epithet || '') || null,
    tripulacao: primeiroSegmento(campos.affiliation || '') || null,
    fruta: nomeFruta ? { id: frutaId, nome: nomeFruta } : null,
    frutaId: frutaId || null,
    haki: [],
    recompensa: extrairNumero(campos.bounty || ''),
    status: statusDoCampo(campos.status || ''),
    personalidade: null,
    historia: pagina.historia || { biografia: null, habilidades: null },
    aliados: [],
    inimigos: [],
    local: localBruto ? slug(localBruto) : null,
    fonte: pagina.url,
    revisaoWiki: pagina.revisaoWiki || null,
    verificadoEm: hoje(),
    statusCanonico: null,
    verificar: false,
    camposVerificar: [],
    credito: CREDITO,
  };

  const combinado = combinarComManual(registro, manual);

  if (
    combinado.fruta &&
    typeof combinado.fruta === 'object' &&
    !Array.isArray(combinado.fruta)
  ) {
    combinado.frutaId = combinado.fruta.id || combinado.frutaId || null;
  } else if (typeof combinado.fruta === 'string') {
    combinado.frutaId = combinado.frutaId || slug(combinado.fruta);
  } else if (!combinado.fruta) {
    combinado.frutaId = null;
  }

  if (combinado.status && !['vivo', 'morto', 'incerto'].includes(combinado.status)) {
    combinado.status = 'incerto';
    combinado.verificar = true;
    combinado.camposVerificar = [
      ...(combinado.camposVerificar || []),
      'status',
    ];
  }

  return finalizarRegistro(combinado, [
    'nome',
    'status',
    'personalidade',
    'local',
  ]);
}

function montarIlha(entrada, pagina, manual) {
  const campos = pagina.campos;

  const registro = {
    id: entrada.id,
    nome: pagina.titulo,
    mar: primeiroSegmento(campos.region || '') || null,
    tipo: null,
    descricao: null,
    historia: pagina.historia || { biografia: null, habilidades: null },
    localizacao: null,
    fonte: pagina.url,
    revisaoWiki: pagina.revisaoWiki || null,
    verificadoEm: hoje(),
    statusCanonico: null,
    verificar: false,
    camposVerificar: [],
    credito: CREDITO,
  };

  return finalizarRegistro(combinarComManual(registro, manual), [
    'nome',
    'mar',
    'tipo',
    'descricao',
  ]);
}

function montarFruta(entrada, pagina, manual) {
  const campos = pagina.campos;

  const registro = {
    id: entrada.id,
    nome: pagina.titulo,
    tipo: primeiroSegmento(campos.type || '') || null,
    poder: null,
    significado: limparTexto(campos.meaning || '', 160) || null,
    historia: pagina.historia || { biografia: null, habilidades: null },
    usuarioAtual: limparTexto(campos.user || '', 160) || null,
    usuarioAtualId: null,
    usuarioAnterior: limparTexto(campos.previous || '', 160) || null,
    usuarioAnteriorId: null,
    status: null,
    fonte: pagina.url,
    revisaoWiki: pagina.revisaoWiki || null,
    verificadoEm: hoje(),
    statusCanonico: null,
    verificar: false,
    camposVerificar: [],
    credito: CREDITO,
  };

  const combinado = finalizarRegistro(combinarComManual(registro, manual), [
    'nome',
    'tipo',
    'poder',
  ]);

  combinado.usuarioAtualId =
    combinado.usuarioAtual && combinado.usuarioAtualId === null
      ? slug(combinado.usuarioAtual)
      : combinado.usuarioAtualId || null;
  combinado.usuarioAnteriorId =
    combinado.usuarioAnterior && combinado.usuarioAnteriorId === null
      ? slug(combinado.usuarioAnterior)
      : combinado.usuarioAnteriorId || null;
  combinado.status =
    combinado.status || (combinado.usuarioAtual ? 'em uso' : 'desconhecido');

  return combinado;
}

async function importarCategoria(
  chave,
  lista,
  manual,
  mapaFrutas,
  erros,
  opcoes = {},
) {
  const registros = [];
  const entradas = (Array.isArray(lista) ? lista : []).slice(0, LIMITE);
  const existentes = Array.isArray(opcoes.existentes) ? opcoes.existentes : [];
  const mapaExistentes = new Map(
    existentes.map(registro => [registro.id, registro]),
  );
  const estatisticas = opcoes.estatisticas || {
    novos: [],
    alterados: [],
    ignorados: [],
  };
  const grupoManual = manual[chave] || {};

  for (const entradaBruta of entradas) {
    const entrada = normalizarEntrada(entradaBruta);
    if (!entrada) {
      erros.push(`${chave}: entrada inválida ignorada.`);
      continue;
    }

    try {
      const revisao = await consultarRevisao(entrada.pagina);
      const existente = mapaExistentes.get(entrada.id) || null;
      const manualDoId =
        grupoManual[entrada.id] ||
        grupoManual[entrada.pagina] ||
        grupoManual[revisao.titulo] ||
        null;

      if (
        INCREMENTAL &&
        existente?.revisaoWiki &&
        existente.revisaoWiki === revisao.revisaoWiki
      ) {
        const atualizado = combinarComManual(existente, manualDoId);
        registros.push(atualizado);

        if (registroMudou(existente, atualizado)) {
          estatisticas.alterados.push(`${chave}/${entrada.id}`);
        } else {
          estatisticas.ignorados.push(`${chave}/${entrada.id}`);
        }

        console.log(`[ignorado] ${chave}/${entrada.id} (sem mudança)`);
      } else {
        const pagina = await consultarPagina(entrada.pagina, {
          chave,
          revisaoWiki: revisao.revisaoWiki,
        });

        let registro;
        if (chave === 'personagens') {
          registro = montarPersonagem(entrada, pagina, manualDoId, mapaFrutas);
        } else if (chave === 'ilhas') {
          registro = montarIlha(entrada, pagina, manualDoId);
        } else {
          registro = montarFruta(entrada, pagina, manualDoId);
        }

        if (!existente) {
          // Registros sem complemento manual continuam marcados para revisão.
          // Registros com manual só ficam incertos se faltar campo obrigatório.
          if (!manualDoId) {
            registro.verificar = true;
            registro.statusCanonico = 'incerto';
          }
          estatisticas.novos.push(`${chave}/${registro.id}`);
        } else {
          if (existente.verificar) {
            registro.verificar = true;
            registro.camposVerificar = Array.from(
              new Set([
                ...(existente.camposVerificar || []),
                ...(registro.camposVerificar || []),
              ]),
            );
          }
          if (registroMudou(existente, registro)) {
            estatisticas.alterados.push(`${chave}/${registro.id}`);
          }
        }

        registros.push(registro);
        console.log(
          `[ok] ${chave}/${entrada.id}${registro.verificar ? ' (verificar)' : ''}`,
        );
      }
    } catch (erro) {
      const mensagem = `${chave}/${entrada.pagina}: ${
        erro && erro.message ? erro.message : 'falha desconhecida'
      }`;
      erros.push(mensagem);
      console.warn(`[erro] ${mensagem}`);
    }

    if (PAUSA_MS > 0) {
      await dormir(PAUSA_MS);
    }
  }

  return registros;
}

async function gravar(
  nomeArquivo,
  chave,
  registros,
  erros,
  manualCaminho,
  versaoBase = VERSAO_BASE,
  metadados = {},
) {
  if (!registros.length) {
    console.warn(`[aviso] ${nomeArquivo} não foi gravado: nenhum registro.`);
    return false;
  }

  const conteudo = {
    versaoBase,
    agrupamento: chave,
    geradoEm: new Date().toISOString(),
    importacao: {
      fontePrincipal: API,
      complementoManual: manualCaminho,
      creditos: CREDITO,
      limite: LIMITE,
      modoIncremental: INCREMENTAL,
      ...metadados,
      erros,
    },
    [chave]: registros,
  };

  await fs.mkdir(DESTINO, { recursive: true });
  await fs.writeFile(
    path.join(DESTINO, nomeArquivo),
    `${JSON.stringify(conteudo, null, 2)}\n`,
    'utf8',
  );
  console.log(`[gravado] ${path.relative(RAIZ, path.join(DESTINO, nomeArquivo))}`);
  return true;
}

async function principal() {
  const lista = await carregarJSON(LISTA);
  if (!lista) {
    throw new Error(
      `${path.relative(RAIZ, LISTA)} não foi encontrado ou é inválido.`,
    );
  }

  const { dados: manual, caminho: manualCaminho } = await carregarManual();
  if (manualCaminho) {
    console.log(`[manual] complementando com ${manualCaminho}`);
  }
  console.log(`[saída] ${path.relative(RAIZ, DESTINO) || '.'}`);

  const existentes = await carregarExistentes();
  const versaoAnterior = maiorVersao([
    existentes.personagens?.versaoBase,
    existentes.ilhas?.versaoBase,
    existentes.frutas?.versaoBase,
  ]);
  let versaoNova = versaoAnterior;
  let gravou = false;

  const mapaFrutas = mapaDeFrutas(lista, manual);
  const erros = [];
  const estatisticas = { novos: [], alterados: [], ignorados: [] };
  const categoria = resolverCategoria(CATEGORIA_ARG);
  const chaves = categoria
    ? [categoria.chave]
    : ['personagens', 'ilhas', 'frutas'];
  const entradasPorCategoria = {
    personagens: lista.personagens,
    ilhas: lista.ilhas,
    frutas: lista.frutas,
  };

  if (categoria) {
    try {
      const paginas = await descobrirCategoria(categoria.titulo, LIMITE);
      entradasPorCategoria[categoria.chave] = paginas.map(pagina => ({
        pagina,
        id: slug(pagina),
      }));

      if (!paginas.length) {
        erros.push(`Categoria ${categoria.titulo}: nenhuma página encontrada.`);
      }

      console.log(
        `[categoria] ${categoria.titulo} (${categoria.chave}): ${paginas.length} página(s)`,
      );
    } catch (erro) {
      const mensagem = `Categoria ${categoria.titulo}: ${
        erro && erro.message ? erro.message : 'falha desconhecida'
      }`;
      erros.push(mensagem);
      console.warn(`[erro] ${mensagem}`);
      entradasPorCategoria[categoria.chave] = [];
    }
  }

  const processadosPorCategoria = {};

  for (const chave of chaves) {
    const entradas = entradasPorCategoria[chave] || [];
    if (!entradas.length) {
      console.warn(`[aviso] ${chave}: nenhuma entrada para importar.`);
      processadosPorCategoria[chave] = [];
      continue;
    }

    const antesNovos = estatisticas.novos.length;
    const antesAlterados = estatisticas.alterados.length;

    const processados = await importarCategoria(
      chave,
      entradas,
      manual,
      mapaFrutas,
      erros,
      {
        existentes: existentes[chave]?.registros || [],
        estatisticas,
      },
    );

    processadosPorCategoria[chave] = processados;

    const mudou =
      estatisticas.novos.length > antesNovos ||
      estatisticas.alterados.length > antesAlterados;

    if (!processados.length) {
      console.warn(`[aviso] ${chave}: nenhum registro processado.`);
      continue;
    }

    if (!mudou) {
      console.log(`[sem mudança] ${chave}: arquivo não regravado.`);
      continue;
    }

    const finalizados = mesclarRegistros(
      existentes[chave]?.registros || [],
      processados,
    );

    if (!gravou) {
      versaoNova = incrementarVersao(versaoAnterior);
      gravou = true;
    }

    await gravar(
      ARQUIVOS[chave],
      chave,
      finalizados,
      erros,
      manualCaminho,
      versaoNova,
      { categoria: categoria?.titulo || 'lista.json' },
    );
  }

  await gravarDiff({
    versaoAnterior,
    versaoNova,
    categorias: categoria?.titulo || 'lista.json',
    limite: LIMITE,
    incremental: INCREMENTAL,
    estatisticas,
    erros,
  });

  const marcados = Object.values(processadosPorCategoria)
    .flat()
    .filter(registro => registro.verificar)
    .map(
      registro =>
        `${registro.id} (${(registro.camposVerificar || []).join(', ') || 'manual'})`,
    );

  if (marcados.length) {
    console.log(`\n[verificar] ${marcados.join(' | ')}`);
  }
  if (erros.length) {
    console.log(`\n[erros] ${erros.length} página(s) falharam; veja importacao.erros.`);
  }

  console.log(
    `\n[resumo] novos=${estatisticas.novos.length} alterados=${estatisticas.alterados.length} falhas=${erros.length} ignorados=${estatisticas.ignorados.length} versao=${versaoAnterior}->${versaoNova}`,
  );
}

principal().catch(erro => {
  console.error(`[falha] ${erro && erro.message ? erro.message : erro}`);
  process.exitCode = 1;
});
