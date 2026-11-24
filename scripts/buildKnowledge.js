#!/usr/bin/env node
'use strict';

/**
 * Empacota a base completa em versões enxutas para o app.
 *
 * Entrada padrão: knowledge-db/ (base completa, fora do bundle)
 * Saída padrão:   src/universes/onepiece/knowledge/ (o que o app carrega)
 * Seleção padrão: scripts/lista.json (curadoria canônica essencial)
 *
 * Uso:
 *   node scripts/buildKnowledge.js
 *   node scripts/buildKnowledge.js --entrada=knowledge-db --destino=/tmp/knowledge
 *   node scripts/buildKnowledge.js --todos
 */

const fs = require('fs/promises');
const path = require('path');
const { Buffer } = require('node:buffer');

const RAIZ = path.resolve(__dirname, '..');

const ARQUIVOS = {
  personagens: 'characters.json',
  ilhas: 'islands.json',
  frutas: 'fruits.json',
};

function lerArgumento(nome, padrao) {
  const prefixo = `--${nome}=`;
  const achado = process.argv.find(arg => arg.startsWith(prefixo));
  return achado ? achado.slice(prefixo.length) : padrao;
}

const ENTRADA = path.resolve(
  RAIZ,
  lerArgumento('entrada', 'knowledge-db'),
);
const DESTINO = path.resolve(
  RAIZ,
  lerArgumento('destino', path.join('src', 'universes', 'onepiece', 'knowledge')),
);
const SELECAO = path.resolve(
  RAIZ,
  lerArgumento('selecao', path.join('scripts', 'lista.json')),
);
const TODOS = process.argv.includes('--todos');

function slug(valor) {
  return String(valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function idDaSelecao(entrada) {
  if (typeof entrada === 'string') {
    return slug(entrada);
  }
  if (!entrada || typeof entrada !== 'object') {
    return null;
  }
  return entrada.id || slug(entrada.pagina || entrada.nome || '');
}

function limitarTexto(valor, maximo) {
  if (typeof valor !== 'string') {
    return null;
  }
  const limpo = valor.replace(/\s+/g, ' ').trim();
  if (!limpo) {
    return null;
  }
  if (limpo.length <= maximo) {
    return limpo;
  }
  return `${limpo.slice(0, maximo - 1).trimEnd()}…`;
}

function lista(valor) {
  return Array.isArray(valor) ? valor : [];
}

function numeroOuNulo(valor) {
  if (valor === null || valor === undefined || valor === '') {
    return null;
  }
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

async function lerJSON(caminho) {
  try {
    return JSON.parse(await fs.readFile(caminho, 'utf8'));
  } catch (erro) {
    return null;
  }
}

async function carregarSelecao() {
  if (TODOS) {
    return null;
  }

  const dados = await lerJSON(SELECAO);
  if (!dados) {
    throw new Error(
      `Seleção não encontrada em ${path.relative(RAIZ, SELECAO)}. Use --todos para empacotar a base inteira.`,
    );
  }

  return Object.fromEntries(
    Object.keys(ARQUIVOS).map(chave => {
      const ids = new Set(
        (Array.isArray(dados[chave]) ? dados[chave] : [])
          .map(idDaSelecao)
          .filter(Boolean),
      );
      return [chave, ids];
    }),
  );
}

function montarPersonagem(registro) {
  const fruta =
    registro.fruta && typeof registro.fruta === 'object'
      ? {
          id: registro.fruta.id || registro.frutaId || null,
          nome: registro.fruta.nome || null,
        }
      : registro.fruta
        ? { id: registro.frutaId || null, nome: String(registro.fruta) }
        : null;
  const biografia = limitarTexto(registro.historia?.biografia, 200);

  return {
    id: registro.id,
    nome: registro.nome,
    epiteto: registro.epiteto || null,
    tripulacao: registro.tripulacao || null,
    fruta,
    frutaId: registro.frutaId || fruta?.id || null,
    haki: lista(registro.haki),
    recompensa: numeroOuNulo(registro.recompensa),
    status: registro.status || null,
    personalidade: limitarTexto(registro.personalidade, 120),
    local: registro.local || null,
    aliados: lista(registro.aliados),
    inimigos: lista(registro.inimigos),
    historia: biografia ? { biografia } : null,
    verificar: Boolean(registro.verificar),
    camposVerificar: lista(registro.camposVerificar),
    revisaoWiki: registro.revisaoWiki || null,
    verificadoEm: registro.verificadoEm || null,
  };
}

function montarIlha(registro) {
  return {
    id: registro.id,
    nome: registro.nome,
    mar: registro.mar || null,
    localizacao: registro.localizacao || null,
    descricao: limitarTexto(registro.descricao, 200),
    perigo: registro.perigo || null,
    verificar: Boolean(registro.verificar),
    revisaoWiki: registro.revisaoWiki || null,
    verificadoEm: registro.verificadoEm || null,
  };
}

function montarFruta(registro) {
  return {
    id: registro.id,
    nome: registro.nome,
    tipo: registro.tipo || null,
    poder: limitarTexto(registro.poder, 200),
    significado: registro.significado || null,
    usuarioAtualId: registro.usuarioAtualId || null,
    verificar: Boolean(registro.verificar),
    revisaoWiki: registro.revisaoWiki || null,
    verificadoEm: registro.verificadoEm || null,
  };
}

const MONTADORES = {
  personagens: montarPersonagem,
  ilhas: montarIlha,
  frutas: montarFruta,
};

function formatarBytes(bytes) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

async function principal() {
  const selecao = await carregarSelecao();
  const resumo = [];
  let bytesEntrada = 0;
  let bytesSaida = 0;

  for (const chave of Object.keys(ARQUIVOS)) {
    const arquivo = ARQUIVOS[chave];
    const caminhoEntrada = path.join(ENTRADA, arquivo);
    const dados = await lerJSON(caminhoEntrada);

    if (!dados) {
      throw new Error(
        `Base completa não encontrada em ${path.relative(RAIZ, caminhoEntrada)}.`,
      );
    }

    const registros = Array.isArray(dados[chave]) ? dados[chave] : [];
    const idsDisponiveis = new Set(registros.map(item => item.id));
    const idsSelecionados = selecao?.[chave] || null;
    const faltando = idsSelecionados
      ? [...idsSelecionados].filter(id => !idsDisponiveis.has(id))
      : [];

    if (faltando.length) {
      console.warn(
        `[aviso] ${chave}: ${faltando.length} ID(s) da seleção não existem na base: ${faltando
          .slice(0, 10)
          .join(', ')}${faltando.length > 10 ? '…' : ''}`,
      );
    }

    const selecionados = idsSelecionados
      ? registros.filter(item => idsSelecionados.has(item.id))
      : registros;
    const saida = {
      ...dados,
      [chave]: selecionados.map(MONTADORES[chave]),
    };
    const json = `${JSON.stringify(saida, null, 2)}\n`;
    const caminhoSaida = path.join(DESTINO, arquivo);

    await fs.mkdir(DESTINO, { recursive: true });
    await fs.writeFile(caminhoSaida, json, 'utf8');

    const tamanhoEntrada = Buffer.byteLength(
      await fs.readFile(caminhoEntrada, 'utf8'),
    );
    const tamanhoSaida = Buffer.byteLength(json, 'utf8');
    bytesEntrada += tamanhoEntrada;
    bytesSaida += tamanhoSaida;

    resumo.push({
      chave,
      base: registros.length,
      selecionados: selecionados.length,
      entrada: tamanhoEntrada,
      saida: tamanhoSaida,
    });
  }

  resumo.forEach(item => {
    console.log(
      `[build] ${item.chave}: ${item.base} na base -> ${item.selecionados} no app ` +
        `(${formatarBytes(item.entrada)} -> ${formatarBytes(item.saida)})`,
    );
  });

  const reducao = bytesEntrada
    ? ((1 - bytesSaida / bytesEntrada) * 100).toFixed(1)
    : '0.0';

  console.log(
    `[build] total: ${formatarBytes(bytesEntrada)} -> ${formatarBytes(
      bytesSaida,
    )} (${reducao}% de redução)`,
  );
  console.log(
    `[build] entrada: ${path.relative(RAIZ, ENTRADA) || '.'} | saída: ${
      path.relative(RAIZ, DESTINO) || '.'
    }`,
  );
  console.log(
    `[build] seleção: ${TODOS ? 'base inteira (--todos)' : path.relative(RAIZ, SELECAO)}`,
  );
}

principal().catch(erro => {
  console.error(`[falha] ${erro?.message || erro}`);
  process.exitCode = 1;
});
