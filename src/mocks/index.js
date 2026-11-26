import { mockOnepiece } from './onepiece';
import { mockGenerico } from './generico';

/**
 * Dados de demonstração usados enquanto não há backend.
 * A resposta da IA é gerada aqui no modo mock; quando o modo remoto é
 * habilitado em src/ai/config.json, este arquivo deixa de ser consultado.
 */

const PACOTES = {
  onepiece: mockOnepiece,
};

export const USUARIO_DEMO = {
  apelido: 'Navegante',
  frase:
    'Sessão local. Sem cadastro, sem servidor, sem desculpas para não zarpar.',
};

export const MENSAGENS_LOGIN = [
  'Sua história começa em uma mesa de taverna ou no meio de uma tempestade. Às vezes, nas duas.',
  'Nenhuma escolha é pequena quando o mar está ouvindo.',
];

function hashTexto(texto) {
  let hash = 0;
  const valor = String(texto || '');
  for (let i = 0; i < valor.length; i += 1) {
    hash = (hash * 31 + valor.charCodeAt(i)) % 100000;
  }
  return Math.abs(hash);
}

function semAcentos(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function classificarAcao(acao) {
  const texto = semAcentos(acao);

  if (/(fugir|correr|escapar|esconder|recuar|sair d)/.test(texto)) {
    return 'fuga';
  }
  if (
    /(atacar|lutar|enfrentar|golpear|bater|sacar|disparar|invadir|ameacar|provocar)/.test(
      texto,
    )
  ) {
    return 'combate';
  }
  if (
    /(conversar|falar|perguntar|negociar|oferecer|convencer|ajudar|chamar)/.test(
      texto,
    )
  ) {
    return 'social';
  }
  if (
    /(examinar|investigar|procurar|observar|olhar|analisar|seguir pista|vasculhar)/.test(
      texto,
    )
  ) {
    return 'investigacao';
  }
  return 'padrao';
}

function escolher(lista, semente) {
  if (!Array.isArray(lista) || lista.length === 0) {
    return '';
  }
  return lista[semente % lista.length];
}

function preencher(template, valores) {
  return Object.keys(valores).reduce((texto, chave) => {
    return texto.split(`{${chave}}`).join(valores[chave]);
  }, template);
}

function calcularVida(categoria, acao, totalTurnos, semente) {
  const texto = semAcentos(acao);

  if (totalTurnos > 0 && totalTurnos % 7 === 0) {
    return 2;
  }
  if (categoria === 'combate') {
    return -(2 + (semente % 4));
  }
  if (categoria === 'fuga') {
    return -(1 + (semente % 2));
  }
  if (categoria === 'social' && /(ameacar|provocar|confrontar)/.test(texto)) {
    return -1;
  }
  return 0;
}

function calcularItens(categoria, acao, totalTurnos, semente, pacote) {
  const texto = semAcentos(acao);
  const procuraItem =
    /(pegar|pega|apanhar|procurar|comprar|receber|ganhar|guardar|encontrar)/.test(
      texto,
    );
  const chance = procuraItem || (totalTurnos > 0 && totalTurnos % 3 === 0);

  if (!chance || categoria === 'combate') {
    return [];
  }

  return [escolher(pacote.itens, semente)];
}

export function obterRespostaSimulada({
  universo,
  universoId,
  personagem,
  memoria,
  acao,
  localAtual,
  mundo,
  inicio,
  sugestaoProcedural,
} = {}) {
  const id = universoId || universo?.config?.id || 'generico';
  const pacote = PACOTES[id] || mockGenerico;
  const totalTurnos = Number(memoria?.totalTurnos) || 0;
  const categoria = classificarAcao(acao);
  const semente = hashTexto(`${acao}|${totalTurnos}|${personagem?.nome || ''}`);
  const local = (universo?.locais || []).find(item => item.id === localAtual);
  const ilhaCanonica = universo?.knowledge?.getIsland
    ? universo.knowledge.getIsland(mundo?.jogador?.localAtual)
    : null;
  const npcsCanonicos = universo?.knowledge?.getNPCsNoLocal
    ? universo.knowledge.getNPCsNoLocal(
        mundo?.jogador?.localAtual || localAtual,
        mundo,
      )
    : [];
  const npcDoInicio = Array.isArray(inicio?.npcs) ? inicio.npcs[0] : null;
  const alvoCanonico = npcDoInicio
    ? { id: npcDoInicio.id, nome: npcDoInicio.nome }
    : npcsCanonicos.length
      ? escolher(npcsCanonicos, semente)
      : null;
  const todosNpcs = universo?.npcs || [];
  const npcsLocais = todosNpcs.filter(
    npc => !localAtual || npc.localId === localAtual,
  );
  const npcs = npcsLocais.length ? npcsLocais : todosNpcs;
  const npc = alvoCanonico || (npcs.length ? escolher(npcs, semente) : null);
  const acaoLimpa = String(acao || 'observar o horizonte')
    .trim()
    .slice(0, 140);

  const valores = {
    nome: personagem?.nome || 'você',
    acao: acaoLimpa,
    npc: npc?.nome || 'um marinheiro desconhecido',
    local:
      ilhaCanonica?.nome || local?.nome || universo?.config?.nome || 'o cais',
    detalhe: escolher(pacote.detalhes, semente),
  };

  const ganchoInicio = inicio?.situacaoTitulo
    ? `O fio do início — ${inicio.situacaoTitulo.toLowerCase()} em ${
        inicio.localNome || valores.local
      } — continua puxando você. `
    : '';
  const narrativa = `${ganchoInicio}${preencher(
    escolher(pacote.narracoes[categoria] || pacote.narracoes.padrao, semente),
    valores,
  )}`.trim();

  const npcsDoMundo =
    alvoCanonico && (categoria === 'combate' || categoria === 'social')
      ? [
          {
            id: alvoCanonico.id,
            ...(categoria === 'combate'
              ? { hostil: true }
              : { memoria: `O jogador ${acaoLimpa} perto de mim.` }),
          },
        ]
      : [];

  const eventoMundo =
    alvoCanonico && (categoria === 'combate' || categoria === 'social')
      ? {
          resumo:
            categoria === 'combate'
              ? `O jogador atacou ${alvoCanonico.nome} em ${valores.local}.`
              : `O jogador interagiu com ${alvoCanonico.nome} em ${valores.local}.`,
          tipo: categoria === 'combate' ? 'combate' : 'social',
          causaId: null,
          origem: 'jogador',
          personagens: [alvoCanonico.id],
        }
      : sugestaoProcedural
        ? {
            resumo: sugestaoProcedural.resumo,
            tipo: sugestaoProcedural.tipo,
            causaId: sugestaoProcedural.id,
            origem: 'procedural',
            personagens: Array.isArray(sugestaoProcedural.personagens)
              ? sugestaoProcedural.personagens
              : [],
          }
        : null;

  return {
    narrativa,
    escolhas: (pacote.escolhas[categoria] || pacote.escolhas.padrao).slice(
      0,
      3,
    ),
    mudancas: {
      vida: calcularVida(categoria, acao, totalTurnos, semente),
      itens: calcularItens(categoria, acao, totalTurnos, semente, pacote),
    },
    mundo: {
      localAtual: mundo?.jogador?.localAtual || localAtual || null,
      npcs: npcsDoMundo,
      frutaComida: null,
      haki: {},
      recompensa: null,
      evento: eventoMundo?.resumo || '',
      eventoTipo: eventoMundo?.tipo || null,
      eventoCausaId: eventoMundo?.causaId || null,
      eventoOrigem: eventoMundo?.origem || null,
      eventoPersonagens: eventoMundo?.personagens || [],
      eventoId: null,
    },
  };
}
