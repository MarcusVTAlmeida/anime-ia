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
 */

const fs = require('fs/promises');
const path = require('path');

const API = 'https://onepiece.fandom.com/api.php';
const RAIZ = path.resolve(__dirname, '..');
const DESTINO = path.join(RAIZ, 'src', 'universes', 'onepiece', 'knowledge');
const LISTA = path.join(__dirname, 'lista.json');
const MANUAIS = [
  path.join(RAIZ, 'fontes', 'onepiece.json'),
  path.join(__dirname, 'fontes', 'onepiece.json'),
];
const VERSAO_BASE = '1.0.0';
const CREDITO = 'One Piece Wiki (Fandom) — CC-BY-SA';
const USER_AGENT =
  'anime-ia-importador/1.0 (projeto educacional; contato local)';

function lerArgumento(nome, padrao) {
  const prefixo = `--${nome}=`;
  const achado = process.argv.find(arg => arg.startsWith(prefixo));
  if (!achado) {
    return padrao;
  }
  return achado.slice(prefixo.length);
}

const PAUSA_MS = Math.max(0, Number(lerArgumento('pausa', 700)) || 0);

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

async function requisitar(url, tentativas = 2) {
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
        throw new Error(`HTTP ${resposta.status}`);
      }

      return await resposta.json();
    } catch (erro) {
      ultimoErro = erro;
      if (tentativa < tentativas) {
        await dormir(1200 * tentativa);
      }
    }
  }

  throw ultimoErro;
}

async function consultarPagina(pagina) {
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

  return {
    titulo: resposta.parse.title || pagina,
    campos: extrairInfobox(resposta.parse.text),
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
  for (const caminho of MANUAIS) {
    const dados = await carregarJSON(caminho);
    if (dados) {
      return { dados, caminho: path.relative(RAIZ, caminho) };
    }
  }
  return { dados: {}, caminho: null };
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

function mapaDeFrutas(lista, manual) {
  const mapa = {};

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
    aliados: [],
    inimigos: [],
    local: localBruto ? slug(localBruto) : null,
    fonte: pagina.url,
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
    localizacao: null,
    fonte: pagina.url,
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
    usuarioAtual: limparTexto(campos.user || '', 160) || null,
    usuarioAtualId: null,
    usuarioAnterior: limparTexto(campos.previous || '', 160) || null,
    usuarioAnteriorId: null,
    status: null,
    fonte: pagina.url,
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

async function importarCategoria(chave, lista, manual, mapaFrutas, erros) {
  const registros = [];
  const entradas = Array.isArray(lista) ? lista : [];

  for (const entradaBruta of entradas) {
    const entrada = normalizarEntrada(entradaBruta);
    if (!entrada) {
      erros.push(`${chave}: entrada inválida ignorada.`);
      continue;
    }

    try {
      const pagina = await consultarPagina(entrada.pagina);
      const grupoManual = manual[chave] || {};
      const manualDoId =
        grupoManual[entrada.id] ||
        grupoManual[entrada.pagina] ||
        grupoManual[pagina.titulo] ||
        null;

      let registro;
      if (chave === 'personagens') {
        registro = montarPersonagem(entrada, pagina, manualDoId, mapaFrutas);
      } else if (chave === 'ilhas') {
        registro = montarIlha(entrada, pagina, manualDoId);
      } else {
        registro = montarFruta(entrada, pagina, manualDoId);
      }

      registros.push(registro);
      console.log(
        `[ok] ${chave}/${entrada.id}${registro.verificar ? ' (verificar)' : ''}`,
      );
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

async function gravar(nomeArquivo, chave, registros, erros, manualCaminho) {
  if (!registros.length) {
    console.warn(`[aviso] ${nomeArquivo} não foi gravado: nenhum registro.`);
    return;
  }

  const conteudo = {
    versaoBase: VERSAO_BASE,
    agrupamento: chave,
    geradoEm: new Date().toISOString(),
    importacao: {
      fontePrincipal: API,
      complementoManual: manualCaminho,
      creditos: CREDITO,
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
}

async function principal() {
  const lista = await carregarJSON(LISTA);
  if (!lista) {
    throw new Error('scripts/lista.json não foi encontrado ou é inválido.');
  }

  const { dados: manual, caminho: manualCaminho } = await carregarManual();
  if (manualCaminho) {
    console.log(`[manual] complementando com ${manualCaminho}`);
  }

  const mapaFrutas = mapaDeFrutas(lista, manual);
  const erros = [];

  const personagens = await importarCategoria(
    'personagens',
    lista.personagens,
    manual,
    mapaFrutas,
    erros,
  );
  const ilhas = await importarCategoria(
    'ilhas',
    lista.ilhas,
    manual,
    mapaFrutas,
    erros,
  );
  const frutas = await importarCategoria(
    'frutas',
    lista.frutas,
    manual,
    mapaFrutas,
    erros,
  );

  await gravar('characters.json', 'personagens', personagens, erros, manualCaminho);
  await gravar('islands.json', 'ilhas', ilhas, erros, manualCaminho);
  await gravar('fruits.json', 'frutas', frutas, erros, manualCaminho);

  const marcados = [...personagens, ...ilhas, ...frutas]
    .filter(registro => registro.verificar)
    .map(registro => `${registro.id} (${registro.camposVerificar.join(', ') || 'manual'})`);

  if (marcados.length) {
    console.log(`\n[verificar] ${marcados.join(' | ')}`);
  }
  if (erros.length) {
    console.log(`\n[erros] ${erros.length} página(s) falharam; veja importacao.erros.`);
  }
}

principal().catch(erro => {
  console.error(`[falha] ${erro && erro.message ? erro.message : erro}`);
  process.exitCode = 1;
});
