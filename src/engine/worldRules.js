import {
  frutas as frutasBase,
  getFruta,
  getIsland,
  getNPC,
  ilhas as ilhasBase,
  personagens as personagensBase,
  versaoBase,
} from '../universes/onepiece/knowledge';
import { clonarMundo } from '../universes/onepiece/knowledge/worldState';

/**
 * Único ponto do app que altera o estado do mundo.
 *
 * A IA propõe "mundo" no JSON do turno; este validador aceita o que é
 * compatível com a base canônica e com o estado atual, descarta o resto e
 * registra o motivo. Violações graves (NPC/ilha/fruta inventados, fruta
 * indisponível, morte/ressurreição sem justificativa) são devolvidas em
 * "violacoesGraves" para o GameContext repetir a chamada uma vez.
 */

export const MAX_MEMORIAS_POR_NPC = 20;
export const MAX_CARACTERES_MEMORIA = 240;
export const MAX_CARACTERES_RESUMO = 600;
export const MAX_CARACTERES_EVENTO = 400;
export const MAX_EVENTOS = 100;
export const MAX_NPC_POR_TURNO = 8;
export const LIMITE_RECOMPENSA_POR_TURNO = 30000000;
export const HAKI_MAXIMO = 5;

const CHAVES_HAKI = ['observacao', 'armamento', 'rei'];
const PALAVRAS_MORTE =
  /(mat(ou|a|ar|aram|ando)|morr(er|eu|e|am|endo)|morte|assassin|execut(ou|a|ar|ado)|ressuscit|revive|retorn(ou|a|ar) (dos mortos|à vida))/i;

function texto(valor, maximo) {
  if (typeof valor !== 'string') {
    return '';
  }
  return valor.trim().replace(/\s+/g, ' ').slice(0, maximo);
}

function slug(valor) {
  return String(valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function numeroInteiro(valor, padrao = 0) {
  const numero = Number(valor);
  return Number.isFinite(numero) ? Math.round(numero) : padrao;
}

function limitar(valor, minimo, maximo) {
  return Math.min(maximo, Math.max(minimo, valor));
}

function resolverPersonagem(valor, contexto = {}) {
  if (typeof valor !== 'string' || !valor.trim()) {
    return null;
  }
  const limpo = valor.trim();
  const direto = getNPC(limpo);
  if (direto) {
    return direto;
  }
  const alvo = slug(limpo);
  const canonico = personagensBase.find(
    item => item.id === alvo || slug(item.nome) === alvo,
  );
  if (canonico) {
    return canonico;
  }

  // NPCs originais do universo continuam válidos para a campanha. Eles não
  // estão na enciclopédia canônica, mas já existem na base do próprio app.
  const extras = Array.isArray(contexto.npcs) ? contexto.npcs : [];
  const extra = extras.find(
    item => item && (item.id === limpo || item.id === alvo || slug(item.nome) === alvo),
  );

  if (!extra) {
    return null;
  }

  return {
    id: extra.id,
    nome: extra.nome || extra.id,
    status: extra.status || 'vivo',
    local: extra.local || extra.localId || null,
    original: true,
  };
}

function resolverIlha(valor, contexto = {}) {
  if (typeof valor !== 'string' || !valor.trim()) {
    return null;
  }
  const limpo = valor.trim();
  const direto = getIsland(limpo);
  if (direto) {
    return direto;
  }
  const alvo = slug(limpo);
  const canonica = ilhasBase.find(
    item => item.id === alvo || slug(item.nome) === alvo,
  );
  if (canonica) {
    return canonica;
  }

  const locaisValidos = Array.isArray(contexto.locaisValidos)
    ? contexto.locaisValidos
    : [];
  if (locaisValidos.includes(limpo) || locaisValidos.includes(alvo)) {
    return { id: limpo, nome: limpo };
  }

  const locaisExtras = Array.isArray(contexto.locais) ? contexto.locais : [];
  const extra = locaisExtras.find(
    item => item && (item.id === limpo || item.id === alvo || slug(item.nome) === alvo),
  );

  return extra ? { ...extra } : null;
}

function resolverFruta(valor) {
  if (typeof valor !== 'string' || !valor.trim()) {
    return null;
  }
  const limpo = valor.trim();
  const direto = getFruta(limpo);
  if (direto) {
    return direto;
  }
  const alvo = slug(limpo);
  return (
    frutasBase.find(item => item.id === alvo || slug(item.nome) === alvo) || null
  );
}

function normalizarHaki(origem = {}) {
  return CHAVES_HAKI.reduce((saida, chave) => {
    saida[chave] = limitar(numeroInteiro(origem[chave]), 0, HAKI_MAXIMO);
    return saida;
  }, {});
}

function interpretarHaki(valor, atual) {
  if (valor === undefined || valor === null) {
    return { nivel: atual, tentou: false, limitado: false };
  }

  if (typeof valor === 'boolean') {
    return {
      nivel: valor ? limitar(atual + 1, 0, HAKI_MAXIMO) : atual,
      tentou: valor,
      limitado: false,
    };
  }

  let alvo = null;
  if (typeof valor === 'number' && Number.isFinite(valor)) {
    alvo = Math.round(valor);
  } else if (typeof valor === 'string') {
    const chave = slug(valor);
    const porNome = [
      'nenhum',
      'desperto',
      'iniciante',
      'intermediario',
      'avancado',
      'mestre',
    ];
    const indice = porNome.indexOf(chave);
    if (indice >= 0) {
      alvo = indice;
    } else if (/^\d+$/.test(chave)) {
      alvo = Number(chave);
    }
  } else if (valor && typeof valor === 'object') {
    alvo = interpretarHaki(valor.nivel ?? valor.level, atual).nivel;
  }

  if (alvo === null || !Number.isFinite(alvo)) {
    return { nivel: atual, tentou: true, limitado: true };
  }

  const seguro = limitar(Math.round(alvo), 0, HAKI_MAXIMO);
  if (seguro <= atual) {
    return { nivel: atual, tentou: true, limitado: seguro !== atual };
  }
  if (seguro > atual + 1) {
    return { nivel: atual + 1, tentou: true, limitado: true };
  }
  return { nivel: seguro, tentou: true, limitado: false };
}

function eventoJustifica(evento, personagem) {
  const linha = texto(evento, MAX_CARACTERES_EVENTO).toLowerCase();
  if (!linha || !PALAVRAS_MORTE.test(linha)) {
    return false;
  }

  const nome = String(personagem.nome || '').toLowerCase();
  const partesDoNome = nome
    .split(/\s+/)
    .map(parte => parte.replace(/[^a-z0-9]/g, ''))
    .filter(parte => parte.length >= 3);

  return (
    linha.includes(String(personagem.id).toLowerCase()) ||
    linha.includes(nome) ||
    partesDoNome.some(parte => linha.includes(parte))
  );
}

function adicionarMemoria(memorias, memoria) {
  const lista = Array.isArray(memorias)
    ? memorias.filter(item => typeof item === 'string' && item.trim())
    : [];
  const limpa = texto(memoria, MAX_CARACTERES_MEMORIA);

  if (
    !limpa ||
    lista.some(item => item.toLowerCase() === limpa.toLowerCase())
  ) {
    return lista;
  }

  const comNova = [...lista, limpa];
  if (comNova.length <= MAX_MEMORIAS_POR_NPC) {
    return comNova;
  }

  const quantasAntigas = comNova.length - (MAX_MEMORIAS_POR_NPC - 1);
  const antigas = comNova.slice(0, quantasAntigas);
  const resumo = `Resumo de memórias antigas: ${antigas.join(' / ')}`.slice(
    0,
    MAX_CARACTERES_RESUMO,
  );

  return [resumo, ...comNova.slice(-(MAX_MEMORIAS_POR_NPC - 1))];
}

function adicionarEvento(eventos, evento) {
  const limpo = texto(evento, MAX_CARACTERES_EVENTO);
  if (!limpo) {
    return eventos;
  }

  const lista = Array.isArray(eventos)
    ? eventos.filter(item => typeof item === 'string' && item.trim())
    : [];

  if (lista[lista.length - 1] === limpo) {
    return lista;
  }

  return [...lista, limpo].slice(-MAX_EVENTOS);
}

function garantirPersonagem(novo, personagem) {
  if (!novo.personagens[personagem.id]) {
    novo.personagens[personagem.id] = {
      vivo: personagem.status !== 'morto',
      local: personagem.local || null,
      hostil: false,
      hostilMotivo: null,
      aliado: false,
      memorias: [],
    };
  }
  return novo.personagens[personagem.id];
}

export function validarMundo(mundoAtual, mudancasMundo = {}, contexto = {}) {
  const avisos = [];
  const violacoesGraves = [];
  const npcsAlterados = [];
  const hakiAlterado = {};
  const acaoAtaca = /(atacar|atacou|ataque|golpear|golpe|socar|soco|esfaquear|ferir|ameacar|provocar|enfrentar|bater|disparar)/i.test(
    String(contexto?.acao || ''),
  );
  const alteracoes = {
    localAtual: false,
    npcs: npcsAlterados,
    frutaComida: false,
    haki: hakiAlterado,
    recompensa: 0,
    evento: null,
  };

  const novo = clonarMundo(mundoAtual);

  if (!novo) {
    return {
      valido: false,
      mundo: mundoAtual,
      avisos: ['O estado do mundo atual é inválido.'],
      violacoesGraves: [],
      alteracoes,
    };
  }

  if (!novo.frutas || typeof novo.frutas !== 'object') {
    novo.frutas = {};
  }
  if (!novo.personagens || typeof novo.personagens !== 'object') {
    novo.personagens = {};
  }
  novo.jogador = novo.jogador && typeof novo.jogador === 'object' ? novo.jogador : {};
  novo.jogador.haki = normalizarHaki(novo.jogador.haki);
  novo.jogador.fruta =
    typeof novo.jogador.fruta === 'string' && novo.jogador.fruta.trim()
      ? novo.jogador.fruta.trim()
      : null;
  novo.jogador.recompensa = Math.max(
    0,
    numeroInteiro(novo.jogador.recompensa),
  );
  novo.jogador.localAtual =
    typeof novo.jogador.localAtual === 'string'
      ? novo.jogador.localAtual
      : null;
  novo.jogador.tripulacao = Array.isArray(novo.jogador.tripulacao)
    ? novo.jogador.tripulacao.filter(item => typeof item === 'string')
    : [];
  novo.jogador.aliados = Array.isArray(novo.jogador.aliados)
    ? novo.jogador.aliados.filter(item => typeof item === 'string')
    : [];
  novo.jogador.inimigos = Array.isArray(novo.jogador.inimigos)
    ? novo.jogador.inimigos.filter(item => typeof item === 'string')
    : [];
  novo.eventos = Array.isArray(novo.eventos)
    ? novo.eventos.filter(item => typeof item === 'string').slice(-MAX_EVENTOS)
    : [];
  novo.versaoBase = novo.versaoBase || versaoBase;

  if (!mudancasMundo || typeof mudancasMundo !== 'object') {
    return {
      valido: true,
      mundo: novo,
      avisos: ['Nenhuma mudança de mundo foi proposta.'],
      violacoesGraves,
      alteracoes,
    };
  }

  const eventoBruto = mudancasMundo.evento;
  const evento = texto(eventoBruto, MAX_CARACTERES_EVENTO);
  if (evento) {
    novo.eventos = adicionarEvento(novo.eventos, evento);
    alteracoes.evento = evento;
  } else if (eventoBruto !== undefined && eventoBruto !== null) {
    avisos.push('O evento do turno era inválido e foi ignorado.');
  }

  if (
    Object.prototype.hasOwnProperty.call(mudancasMundo, 'localAtual') &&
    mudancasMundo.localAtual !== null &&
    mudancasMundo.localAtual !== undefined &&
    String(mudancasMundo.localAtual).trim()
  ) {
    const ilha = resolverIlha(mudancasMundo.localAtual, contexto);
    if (ilha) {
      if (ilha.id !== novo.jogador.localAtual) {
        novo.jogador.localAtual = ilha.id;
        alteracoes.localAtual = true;
      }
    } else {
      const descricao =
        typeof mudancasMundo.localAtual === 'string'
          ? mudancasMundo.localAtual.slice(0, 80)
          : 'valor inválido';
      avisos.push(`Local desconhecido descartado: ${descricao}.`);
      violacoesGraves.push(
        `A IA tentou mover o jogador para um local fora da base: ${descricao}.`,
      );
    }
  }

  const jogadorNaoTemFruta = !novo.jogador.fruta;

  if (
    Object.prototype.hasOwnProperty.call(mudancasMundo, 'frutaComida') &&
    mudancasMundo.frutaComida !== null &&
    mudancasMundo.frutaComida !== undefined &&
    String(mudancasMundo.frutaComida).trim()
  ) {
    const fruta = resolverFruta(mudancasMundo.frutaComida);
    if (!fruta) {
      avisos.push('Fruta desconhecida descartada.');
      violacoesGraves.push(
        'A IA tentou usar uma fruta que não existe na base de conhecimento.',
      );
    } else if (novo.jogador.fruta === fruta.id) {
      avisos.push(`O jogador já possui ${fruta.nome}; nada mudou.`);
    } else if (!jogadorNaoTemFruta) {
      avisos.push('O jogador já possui uma fruta; a nova fruta foi ignorada.');
      violacoesGraves.push(
        'O jogador tentou comer uma segunda fruta sem perder a primeira.',
      );
    } else {
      const estadoFruta = novo.frutas[fruta.id] || {
        disponivel: true,
        dono: null,
      };
      if (!estadoFruta.disponivel) {
        avisos.push(
          `A fruta ${fruta.nome} está indisponível (dono: ${
            estadoFruta.dono || 'desconhecido'
          }).`,
        );
        violacoesGraves.push(
          `A IA ofereceu ${fruta.nome}, mas a fruta já tem dono ou não pode ser comida.`,
        );
      } else {
        novo.jogador.fruta = fruta.id;
        novo.frutas[fruta.id] = {
          ...estadoFruta,
          disponivel: false,
          dono: 'jogador',
        };
        alteracoes.frutaComida = true;
      }
    }
  }

  if (mudancasMundo.haki && typeof mudancasMundo.haki === 'object') {
    CHAVES_HAKI.forEach(chave => {
      const resultado = interpretarHaki(
        mudancasMundo.haki[chave],
        novo.jogador.haki[chave],
      );
      if (resultado.tentou && resultado.limitado) {
        avisos.push(
          `O Haki de ${chave} só evolui um passo por turno.`,
        );
      }
      if (resultado.nivel !== novo.jogador.haki[chave]) {
        novo.jogador.haki[chave] = resultado.nivel;
        hakiAlterado[chave] = resultado.nivel;
      }
    });
  }

  if (
    Object.prototype.hasOwnProperty.call(mudancasMundo, 'recompensa') &&
    mudancasMundo.recompensa !== null &&
    mudancasMundo.recompensa !== undefined
  ) {
    const bruta = Number(mudancasMundo.recompensa);
    if (Number.isFinite(bruta)) {
      const alvo = Math.max(0, Math.round(bruta));
      const atual = novo.jogador.recompensa;
      const delta = limitar(
        alvo - atual,
        -LIMITE_RECOMPENSA_POR_TURNO,
        LIMITE_RECOMPENSA_POR_TURNO,
      );
      if (delta !== alvo - atual) {
        avisos.push(
          `A recompensa variou no máximo ${LIMITE_RECOMPENSA_POR_TURNO} por turno.`,
        );
      }
      novo.jogador.recompensa = Math.max(0, atual + delta);
      alteracoes.recompensa = novo.jogador.recompensa - atual;
    } else {
      avisos.push('A variação de recompensa era inválida e foi ignorada.');
    }
  }

  if (Array.isArray(mudancasMundo.npcs)) {
    const processados = new Set();

    mudancasMundo.npcs.slice(0, MAX_NPC_POR_TURNO).forEach(entrada => {
      if (!entrada || typeof entrada !== 'object') {
        avisos.push('Uma entrada de NPC inválida foi ignorada.');
        return;
      }

      const personagem = resolverPersonagem(entrada.id, contexto);
      if (!personagem) {
        const id =
          typeof entrada.id === 'string' ? entrada.id.slice(0, 80) : '???';
        avisos.push(`NPC desconhecido descartado: ${id}.`);
        violacoesGraves.push(
          `A IA tentou usar um NPC que não existe na base: ${id}.`,
        );
        return;
      }

      if (processados.has(personagem.id)) {
        avisos.push(`O NPC ${personagem.nome} apareceu duas vezes no turno.`);
        return;
      }
      processados.add(personagem.id);

      const estado = garantirPersonagem(novo, personagem);
      const alterou = { id: personagem.id };

      if (typeof entrada.vivo === 'boolean' && entrada.vivo !== estado.vivo) {
        if (!eventoJustifica(evento, personagem)) {
          avisos.push(
            `Morte/ressurreição de ${personagem.nome} sem justificativa no evento.`,
          );
          violacoesGraves.push(
            `A IA mudou a vida de ${personagem.nome} sem justificar no evento.`,
          );
        } else {
          estado.vivo = entrada.vivo;
          alterou.vivo = entrada.vivo;
          if (!entrada.vivo) {
            estado.hostil = false;
          }
        }
      }

      if (typeof entrada.hostil === 'boolean') {
        estado.hostil = entrada.hostil;
        if (entrada.hostil) {
          const motivo =
            texto(
              entrada.hostilMotivo || entrada.memoria || evento,
              MAX_CARACTERES_MEMORIA,
            ) || 'Conflito recente com o jogador.';
          estado.hostilMotivo = motivo;
          alterou.hostil = true;
        } else {
          estado.hostilMotivo = null;
          alterou.hostil = false;
        }
      }

      if (typeof entrada.aliado === 'boolean') {
        estado.aliado = entrada.aliado;
        alterou.aliado = entrada.aliado;
      }

      const memoria = texto(entrada.memoria, MAX_CARACTERES_MEMORIA);
      if (memoria) {
        const localDaCena = novo.jogador.localAtual;
        const presente = estado.vivo && estado.local === localDaCena;
        if (!presente) {
          avisos.push(
            `Memória de ${personagem.nome} descartada: ele não está na cena.`,
          );
        } else {
          const antes = estado.memorias.length;
          estado.memorias = adicionarMemoria(estado.memorias, memoria);
          if (estado.memorias.length !== antes) {
            alterou.memoria = memoria;
            novo.eventos = adicionarEvento(
              novo.eventos,
              `${personagem.nome}: ${memoria}`,
            );
          }
        }
      }

      if (
        entrada.hostil === undefined &&
        acaoAtaca &&
        estado.vivo &&
        estado.local === novo.jogador.localAtual &&
        !estado.aliado
      ) {
        estado.hostil = true;
        estado.hostilMotivo =
          memoria ||
          evento ||
          `Ação do jogador: ${texto(contexto.acao, MAX_CARACTERES_MEMORIA)}`;
        alterou.hostil = true;
      }

      if (Object.keys(alterou).length > 1) {
        npcsAlterados.push(alterou);
      }
    });
  } else if (mudancasMundo.npcs !== undefined) {
    avisos.push('A lista de NPCs era inválida e foi ignorada.');
  }

  novo.atualizadoEm = new Date().toISOString();

  return {
    valido: violacoesGraves.length === 0,
    mundo: novo,
    avisos,
    violacoesGraves,
    alteracoes,
  };
}

export default validarMundo;
