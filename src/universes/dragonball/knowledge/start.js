import charactersData from './characters.json';
import islandsData from './islands.json';
import timelineData from './timeline.json';
import { criarEstadoInicial } from './worldState';
import { criarRng, gerarSeed } from '../../../engine/procedural';
import { obterGanchosArco } from '../../../engine/arcoInicial';

/**
 * Gerador procedural de aberturas de campanha de Dragon Ball.
 * A seed é a única fonte de aleatoriedade: mesma base + mesma seed produzem
 * exatamente o mesmo início, mesmo depois de fechar o app.
 */

const PERSONAGENS = Array.isArray(charactersData.personagens)
  ? charactersData.personagens
  : [];
const ILHAS = Array.isArray(islandsData.ilhas) ? islandsData.ilhas : [];
const PONTOS = Array.isArray(timelineData.pontos) ? timelineData.pontos : [];

const REGIOES_POR_PONTO = {
  inicio: ['Terra'],
  'saga-saiyajin': ['Terra', 'Espaço'],
  'saga-freeza': ['Namek', 'Espaço'],
  'torneio-do-poder': ['Universo 11', 'Templo do Rei de Tudo', 'Outro Mundo'],
};

const SITUACOES = [
  {
    id: 'torneio',
    titulo: 'No Torneio de Artes Marciais',
    aberturas: [
      'A arena de {local} ferve com a multidão, e o som dos tambores ainda ecoa pelas arquibancadas. {npc} aquece os punhos do outro lado do ringue e mede você com os olhos.',
      'Você chega a {local} com uma faixa nova na cintura e o coração acelerado. Perto da entrada dos lutadores, {npc} espera com uma pergunta sobre o seu próximo adversário.',
    ],
    problemas: [
      'Um lutador favorito foi encontrado caído nos vestiários, e alguém claramente quer que a luta dele não aconteça.',
      'Um dos organizadores está vendendo resultados das eliminatórias para apostadores — e um deles já sabe que você descobriu.',
    ],
    objetivos: [
      'Descobrir quem atacou o favorito antes que a próxima luta comece.',
      'Encontrar provas contra o organizador sem ser desclassificado.',
    ],
    escolhas: [
      'Conversar com {npc} antes de subir ao ringue.',
      'Examinar os vestiários em busca de pistas.',
      'Observar a plateia e os apostadores.',
      'Procurar o juiz-chefe e relatar o que sabe.',
    ],
  },
  {
    id: 'cidade',
    titulo: 'Na cidade',
    aberturas: [
      'Os letreiros de {local} piscam sob o sol da tarde, e carros-cápsula passam em silêncio sobre a avenida. {npc} encosta num poste e acena para você como se já esperasse sua chegada.',
      'Você atravessa {local} com uma mochila leve e um radar que pisca de vez em quando. Perto de uma loja de cápsulas, {npc} observa alguma coisa no telhado.',
    ],
    problemas: [
      'Uma cápsula de carga foi roubada em plena luz do dia, e testemunhas dizem que o ladrão voava.',
      'Um grupo mascarado está recrutando lutadores de rua para uma organização misteriosa.',
    ],
    objetivos: [
      'Rastrear a cápsula roubada antes que ela saia da cidade.',
      'Descobrir quem está recrutando os lutadores e para quê.',
    ],
    escolhas: [
      'Perguntar a {npc} o que ele viu.',
      'Seguir as marcas de pneus deixadas na rua.',
      'Interrogar o dono da loja de cápsulas.',
      'Subir aos telhados para ter uma visão melhor.',
    ],
  },
  {
    id: 'estrada',
    titulo: 'Na estrada',
    aberturas: [
      'A estrada de terra corta o deserto perto de {local}, e o calor faz o horizonte tremer. {npc} caminha ao seu lado com uma garrafa de água na mão.',
      'Você para numa curva de {local} para ajustar a mochila. {npc} aponta para uma nuvem de poeira que se aproxima rápido demais para ser vento.',
    ],
    problemas: [
      'Uma caravana de refugiados ficou sem combustível e um bando de saqueadores já foi visto na região.',
      'Uma Esfera do Dragão roubada está sendo levada numa van blindada que passou por aqui há poucos minutos.',
    ],
    objetivos: [
      'Proteger a caravana até o próximo posto antes do anoitecer.',
      'Alcançar a van e descobrir quem está levando a Esfera.',
    ],
    escolhas: [
      'Pedir a {npc} que vigie a retaguarda enquanto você verifica a estrada.',
      'Examinar as marcas deixadas pela van.',
      'Conversar com os viajantes da caravana.',
      'Procurar um atalho pelas colinas.',
    ],
  },
  {
    id: 'dojo',
    titulo: 'No dojô',
    aberturas: [
      'O dojô de {local} cheira a madeira e suor, e o som dos golpes contra o saco de areia ecoa pelas paredes. {npc} faz um sinal para você se aproximar.',
      'Você chega a {local} antes do treino da manhã. {npc} já está no centro do tatame e pergunta se você veio aprender ou desafiar.',
    ],
    problemas: [
      'Um aluno desapareceu depois de dizer que ia treinar sozinho na montanha, e o mestre pediu discrição.',
      'Alguém está ensinando uma técnica perigosa a alunos novatos sem a permissão do mestre.',
    ],
    objetivos: [
      'Descobrir para onde o aluno foi antes que escureça.',
      'Identificar quem está ensinando a técnica proibida.',
    ],
    escolhas: [
      'Treinar com {npc} e observar o que ele sabe.',
      'Conversar com os outros alunos.',
      'Examinar o quadro de avisos e os pertences do desaparecido.',
      'Seguir para a montanha antes do anoitecer.',
    ],
  },
  {
    id: 'espaco',
    titulo: 'No espaço',
    aberturas: [
      'As estrelas passam depressa pela janela da nave em {local}. {npc} ajusta o painel de controle e diz que há uma leitura estranha no radar.',
      'Você acorda em {local} com o alarme de gravidade tocando. {npc} flutua até a porta e pergunta se você está pronto para o que espera lá fora.',
    ],
    problemas: [
      'Um sinal de socorro chega de um planeta próximo, mas o padrão da mensagem é idêntico ao de uma armadilha conhecida.',
      'A nave está com pouco combustível e a única base por perto pertence ao Exército de Freeza.',
    ],
    objetivos: [
      'Descobrir se o sinal de socorro é real antes de pousar.',
      'Encontrar combustível sem entregar a nave a quem quer que esteja esperando.',
    ],
    escolhas: [
      'Pedir a {npc} que analise o sinal antes de agir.',
      'Verificar os suprimentos e calcular a distância até a base.',
      'Responder ao sinal e observar a reação.',
      'Traçar uma rota de fuga caso seja uma armadilha.',
    ],
  },
];

const VINCULOS = {
  'artista-marcial': {
    titulo: 'Estudante de artes marciais',
    motivo:
      'Você treina em um dojô e busca um lugar no Torneio de Artes Marciais.',
  },
  'equipe-canonica': {
    titulo: 'Integrante de um time canônico',
    motivo: 'Você entrou para um time já conhecido nesta linha alternativa.',
  },
  'equipe-original': {
    titulo: 'Integrante de um time original',
    motivo: 'Seu time é original desta campanha; ele não existe na base do universo.',
  },
  independente: {
    titulo: 'Lutador independente',
    motivo:
      'Você viaja por conta própria, aceitando desafios e procurando as Esferas do Dragão.',
  },
  patrulha: {
    titulo: 'Membro da Patrulha do Orgulho',
    motivo:
      'Você veste o uniforme dos Pride Troopers e representa o Universo 11 ao lado de Jiren e Toppo.',
  },
  'exercito-freeza': {
    titulo: 'Soldado do Exército de Freeza',
    motivo:
      'Você serve no exército do tirano Freeza — por medo, ambição ou vontade própria.',
  },
  outro: {
    titulo: 'Vínculo ainda em aberto',
    motivo: 'Seu passado no universo ainda está em aberto.',
  },
};

const MOTIVOS_ENTRADA = [
  'um torneio que promete um prêmio alto',
  'uma dívida antiga com seu mestre',
  'um pedido de ajuda de um vilarejo',
  'um rastro de uma Esfera do Dragão',
  'uma dívida com alguém que você nem conhece',
];

const EQUIPES_ORIGINAIS = [
  'Tropa Estrela Cadente',
  'Time Lótus Vermelha',
  'Esquadrão Cometa',
  'Trio Punho do Dragão',
];

const ARMAS_INICIAIS = [
  'Bastão de treino',
  'Luvas de treino',
  'Faixa de treino',
  'Espada de madeira',
  'Manoplas de treino',
  'Corda de treino',
  'Leque de treino',
  'Bastão retrátil de treino',
];

const ARMAS_DE_NOME = [
  'Bastão de nome "Nuvem Voadora" (lascado)',
  'Luvas de nome "Punho do Dragão" (gastas)',
  'Espada de nome "Corte do Macaco" (cega)',
  'Manoplas de nome "Chama do Ki" (amassadas)',
];

const NASCIMENTO_PADRAO = {
  chanceEnergia: 0.5,
  chanceEnergiaReforco: 0.4,
  chanceDominio: 0.04,
  chanceFerramenta: 0.35,
  chanceFerramentaDeNome: 0.03,
};

const ORIGEM_PADRAO = {
  id: 'terraqueo',
  nome: 'Terráqueo',
  peso: 1,
  podeUsarEnergia: true,
  podeTerTecnica: false,
  podeTerFerramenta: true,
  descricao: '',
};

const RELACOES = {
  'artista-marcial': [
    '{npc} treina com você em {local} e ainda está medindo seu estilo.',
    'Você e {npc} disputam espaço no dojô e se provocam antes de cada treino.',
  ],
  'equipe-canonica': [
    '{npc} já dividiu missões com você e espera que você cumpra sua parte.',
    '{npc} foi quem intermediou sua entrada no time e observa cada passo seu.',
  ],
  'equipe-original': [
    'Você e {npc} trabalham juntos desde {local} e existe uma história antiga entre vocês.',
    '{npc} confia em você o suficiente para dividir uma missão, mas não para contar tudo.',
  ],
  independente: [
    '{npc} cruzou seu caminho em {local} e ainda está avaliando se você é confiável.',
    '{npc} já ouviu falar do seu trabalho e quer saber se os boatos são verdade.',
  ],
  patrulha: [
    '{npc} é seu colega de patrulha e espera que você siga o código dos Pride Troopers.',
    'Você e {npc} foram designados para a mesma missão em {local}; a confiança ainda está em construção.',
  ],
  'exercito-freeza': [
    '{npc} é seu superior (ou parceiro) no Exército de Freeza e observa se você é útil ou descartável.',
    'Você e {npc} dividem a mesma missão no exército; um erro pode custar sua nave — ou sua vida.',
  ],
  outro: ['{npc} parece saber por que você está aqui, mas ainda não diz.'],
};

const VINCULOS_POR_SITUACAO = {
  torneio: ['artista-marcial', 'equipe-original', 'independente', 'equipe-canonica'],
  cidade: ['independente', 'equipe-original', 'artista-marcial', 'exercito-freeza'],
  estrada: ['independente', 'equipe-original', 'artista-marcial', 'equipe-canonica'],
  dojo: ['artista-marcial', 'equipe-canonica', 'independente'],
  espaco: ['patrulha', 'exercito-freeza', 'independente', 'equipe-original'],
};

function escolher(lista, rng) {
  if (!Array.isArray(lista) || !lista.length) {
    return null;
  }
  return lista[Math.floor(rng() * lista.length)] || lista[0];
}

function escolherDistintos(lista, quantidade, rng) {
  const copia = [...(Array.isArray(lista) ? lista : [])];
  const saida = [];

  while (copia.length && saida.length < quantidade) {
    const indice = Math.floor(rng() * copia.length);
    saida.push(copia.splice(indice, 1)[0]);
  }

  return saida;
}

function normalizarPoderesIniciais(poderes = {}) {
  const haki = ['observacao', 'armamento', 'rei'].reduce((saida, chave) => {
    const nivel = Number(poderes?.haki?.[chave]);
    saida[chave] = Number.isFinite(nivel)
      ? Math.min(5, Math.max(0, Math.round(nivel)))
      : 0;
    return saida;
  }, {});
  const tracos = Array.isArray(poderes?.tracos)
    ? poderes.tracos
        .map(traco => ({
          id: String(traco?.id || '').trim().slice(0, 40),
          nome: String(traco?.nome || traco?.id || '').trim().slice(0, 80),
          descricao: String(traco?.descricao || '').trim().slice(0, 240),
        }))
        .filter(traco => traco.id && traco.nome)
        .filter(
          (traco, indice, lista) =>
            lista.findIndex(item => item.id === traco.id) === indice,
        )
        .slice(0, 3)
    : [];

  return {
    fruta:
      typeof poderes.fruta === 'string' && poderes.fruta.trim()
        ? poderes.fruta.trim()
        : null,
    haki,
    arma:
      typeof poderes.arma === 'string' && poderes.arma.trim()
        ? poderes.arma.trim()
        : null,
    ...(poderes.origemId
      ? {
          origemId: String(poderes.origemId).trim().slice(0, 40),
          origemNome: String(
            poderes.origemNome || poderes.origemId,
          )
            .trim()
            .slice(0, 80),
          origemDescricao: String(poderes.origemDescricao || '')
            .trim()
            .slice(0, 320),
          podeUsarEnergia: poderes.podeUsarEnergia !== false,
        }
      : {}),
    ...(tracos.length ? { tracos } : {}),
  };
}

function escolherOrigem(config, rng) {
  const origens = Array.isArray(config?.origens) ? config.origens : [];
  if (!origens.length) {
    return null;
  }
  const total = origens.reduce(
    (soma, origem) => soma + Math.max(0, Number(origem.peso) || 1),
    0,
  );
  let alvo = rng() * total;
  for (const origem of origens) {
    alvo -= Math.max(0, Number(origem.peso) || 1);
    if (alvo < 0) {
      return origem;
    }
  }
  return origens[origens.length - 1];
}

function aplicarEnergiaInicial(poderes, energiaInicial) {
  if (!energiaInicial || typeof energiaInicial !== 'object') {
    return false;
  }
  let aplicou = false;
  ['observacao', 'armamento', 'rei'].forEach(chave => {
    const nivel = Number(energiaInicial[chave]);
    if (Number.isFinite(nivel) && nivel > 0) {
      poderes.haki[chave] = Math.min(5, Math.round(nivel));
      aplicou = true;
    }
  });
  return aplicou;
}

function sortearPoderesIniciais({ universo, mundo, rng }) {
  const config = universo?.config || {};
  const nascimento = {
    ...NASCIMENTO_PADRAO,
    ...(config.nascimento || {}),
  };
  const origem = escolherOrigem(config.nascimento, rng) || ORIGEM_PADRAO;
  const podeUsarEnergia = origem.podeUsarEnergia !== false;
  const poderes = {
    fruta: null,
    haki: {},
    arma: null,
    origemId: origem.id,
    origemNome: origem.nome || origem.id,
    origemDescricao: origem.descricao || '',
    podeUsarEnergia,
    tracos: [],
  };

  let tecnicaGarantida = null;
  const tracosRaros = Array.isArray(nascimento.tracosRaros)
    ? nascimento.tracosRaros
    : [];
  tracosRaros.forEach(traco => {
    if (!traco?.id) {
      return;
    }
    const apenasOrigens = Array.isArray(traco.apenasOrigens)
      ? traco.apenasOrigens
      : null;
    if (apenasOrigens && !apenasOrigens.includes(origem.id)) {
      return;
    }
    if (rng() < Math.max(0, Number(traco.chance) || 0)) {
      poderes.tracos.push({
        id: String(traco.id),
        nome: traco.nome || traco.id,
        descricao: traco.descricao || '',
      });
      if (traco.tecnicaGarantida) {
        tecnicaGarantida = String(traco.tecnicaGarantida);
      }
    }
  });

  if (podeUsarEnergia) {
    if (tecnicaGarantida) {
      const garantida = universo?.knowledge?.getFruta?.(tecnicaGarantida);
      if (garantida) {
        poderes.fruta = garantida.id;
      }
    } else {
      const opcoesIniciais = Array.isArray(origem.transformacoesIniciais)
        ? origem.transformacoesIniciais
        : [];
      for (const opcao of opcoesIniciais) {
        const id = opcao && typeof opcao.id === 'string' ? opcao.id : '';
        if (!id) {
          continue;
        }
        const fruta = universo?.knowledge?.getFruta?.(id);
        if (fruta && rng() < Number(opcao.chance || 0)) {
          poderes.fruta = fruta.id;
          break;
        }
      }
    }

    const energiaInicial =
      origem.energiaInicial && typeof origem.energiaInicial === 'object'
        ? origem.energiaInicial
        : null;
    if (energiaInicial) {
      aplicarEnergiaInicial(poderes, energiaInicial);
    } else {
      if (rng() < Number(nascimento.chanceEnergia || 0)) {
        poderes.haki.observacao = rng() < 0.25 ? 2 : 1;
      }
      if (rng() < Number(nascimento.chanceEnergiaReforco || 0)) {
        poderes.haki.armamento = rng() < 0.25 ? 2 : 1;
      }
      if (rng() < Number(nascimento.chanceDominio || 0)) {
        poderes.haki.rei = 1;
      }
    }
  }

  if (origem.podeTerFerramenta !== false) {
    const chanceNome =
      origem.chanceFerramentaDeNome !== undefined
        ? Number(origem.chanceFerramentaDeNome)
        : Number(nascimento.chanceFerramentaDeNome || 0);
    const chanceFerramenta =
      origem.chanceFerramenta !== undefined
        ? Number(origem.chanceFerramenta)
        : Number(nascimento.chanceFerramenta || 0);
    if (rng() < chanceNome) {
      poderes.arma = escolher(ARMAS_DE_NOME, rng);
    } else if (rng() < chanceFerramenta) {
      poderes.arma = escolher(ARMAS_INICIAIS, rng);
    }
  }

  return normalizarPoderesIniciais(poderes);
}

function descreverPoderesIniciais(poderes, universo) {
  if (!poderes) {
    return '';
  }

  const partes = [];
  if (poderes.origemNome) {
    partes.push(`nasceu como ${poderes.origemNome}`);
  }
  const tracos = Array.isArray(poderes.tracos)
    ? poderes.tracos.map(traco => traco.nome).filter(Boolean)
    : [];
  if (tracos.length) {
    partes.push(`carrega o traço ${tracos.join(', ')}`);
  }
  if (poderes.podeUsarEnergia === false) {
    partes.push('não consegue manipular Ki');
  }

  const tecnica = poderes.fruta
    ? universo?.knowledge?.getFruta?.(poderes.fruta)
    : null;

  if (poderes.fruta) {
    partes.push(
      `despertou a Transformação ${tecnica?.nome || poderes.fruta} (poder inicial deste protagonista)`,
    );
  }

  const rotulos = {
    observacao: 'Detecção',
    armamento: 'Ofensivo',
    rei: 'Divino',
  };
  const energias = ['observacao', 'armamento', 'rei']
    .filter(chave => poderes.haki?.[chave] > 0)
    .map(chave => `${rotulos[chave]} ${poderes.haki[chave]}`);

  if (energias.length) {
    partes.push(`despertou Ki de ${energias.join(', ')}`);
  }

  if (poderes.arma) {
    partes.push(`carrega ${poderes.arma}`);
  }

  return partes.join('; ');
}

function preencher(template, valores) {
  return Object.keys(valores).reduce(
    (texto, chave) => texto.split(`{${chave}}`).join(valores[chave] ?? ''),
    String(template || ''),
  );
}

function nomeDoLocal(local) {
  return local?.nome || local?.id || 'algum lugar do universo';
}

function npcsCanonicosNoLocal(localId, mundo) {
  if (!localId) {
    return [];
  }

  return PERSONAGENS.filter(personagem => {
    const estado = mundo?.personagens?.[personagem.id];
    const local = estado ? estado.local : personagem.local;
    return (
      local === localId &&
      (!estado || estado.vivo !== false) &&
      personagem.verificar !== true
    );
  }).map(personagem => ({
    id: personagem.id,
    nome: personagem.nome,
    papel: personagem.papel || null,
    tripulacao: personagem.tripulacao || null,
    essencia: personagem.essencia || '',
    origem: 'canonico',
  }));
}

function npcsOriginaisNoLocal(universo, localId) {
  return (Array.isArray(universo?.npcs) ? universo.npcs : [])
    .filter(npc => npc?.localId === localId)
    .map(npc => ({
      id: npc.id,
      nome: npc.nome || npc.id,
      papel: npc.papel || 'personagem local',
      tripulacao: npc.tripulacao || null,
      essencia: npc.essencia || '',
      origem: 'original',
    }));
}

function membrosDeFaccao(padrao, mundo, tripulacao) {
  return PERSONAGENS.filter(personagem => {
    if (!padrao.test(String(personagem.afiliacao || ''))) {
      return false;
    }
    const estado = mundo?.personagens?.[personagem.id];
    return !estado || estado.vivo !== false;
  }).map(personagem => ({
    id: personagem.id,
    nome: personagem.nome,
    papel: personagem.papel || null,
    tripulacao,
    essencia: personagem.essencia || '',
    origem: 'canonico',
  }));
}

function escolherVinculo(situacao, rng) {
  const opcoes =
    Array.isArray(situacao.vinculos) && situacao.vinculos.length
      ? situacao.vinculos
      : VINCULOS_POR_SITUACAO[situacao.id] || ['independente'];
  return escolher(opcoes, rng);
}

function escolherLocal({ universo, ponto, rng }) {
  const regioes = REGIOES_POR_PONTO[ponto.id] || [];
  const canonicos = ILHAS.filter(
    ilha =>
      ilha.verificar !== true &&
      (!regioes.length ||
        regioes.includes(ilha.regiao) ||
        regioes.includes(ilha.mar)),
  );
  const originais = (Array.isArray(universo?.locais)
    ? universo.locais
    : []
  ).map(local => ({ ...local, original: true }));
  const todos = [...canonicos, ...originais];

  if (!todos.length) {
    return null;
  }
  return escolher(todos, rng);
}

function montarNpcs({ universo, local, vinculo, mundo, rng }) {
  const canonicos = npcsCanonicosNoLocal(local.id, mundo);
  const originais = npcsOriginaisNoLocal(universo, local.id);
  const disponiveis = [...canonicos, ...originais];

  if (vinculo === 'exercito-freeza') {
    const membros = membrosDeFaccao(
      /Exército de Freeza/i,
      mundo,
      'Exército de Freeza',
    );
    return {
      tripulacao: 'Exército de Freeza',
      tripulacaoCanonica: true,
      npcs: escolherDistintos(membros, 1 + (rng() < 0.4 ? 1 : 0), rng),
    };
  }

  if (vinculo === 'patrulha') {
    const membros = membrosDeFaccao(
      /Patrulha do Orgulho|Assistente de Vermoud/i,
      mundo,
      'Patrulha do Orgulho',
    );
    return {
      tripulacao: 'Patrulha do Orgulho',
      tripulacaoCanonica: true,
      npcs: escolherDistintos(membros, 1 + (rng() < 0.4 ? 1 : 0), rng),
    };
  }

  if (vinculo === 'equipe-canonica') {
    const comGrupo = canonicos.filter(npc => npc.tripulacao);
    if (comGrupo.length) {
      const base = escolher(comGrupo, rng);
      const mesmoGrupo = canonicos.filter(
        npc => npc.tripulacao === base.tripulacao && npc.id !== base.id,
      );
      return {
        tripulacao: base.tripulacao,
        tripulacaoCanonica: true,
        npcs: [base, ...escolherDistintos(mesmoGrupo, 1, rng)],
      };
    }
    return { tripulacao: null, tripulacaoCanonica: false, npcs: [] };
  }

  if (vinculo === 'equipe-original') {
    return {
      tripulacao: escolher(EQUIPES_ORIGINAIS, rng),
      tripulacaoCanonica: false,
      npcs: rng() < 0.65 ? [] : escolherDistintos(originais, 1, rng),
    };
  }

  if (vinculo === 'artista-marcial') {
    return {
      tripulacao: 'Torneio de Artes Marciais',
      tripulacaoCanonica: false,
      npcs:
        rng() < 0.35
          ? escolherDistintos(canonicos, 1, rng)
          : escolherDistintos(originais, 1, rng),
    };
  }

  if (vinculo === 'independente') {
    return {
      tripulacao: null,
      tripulacaoCanonica: false,
      npcs:
        rng() < 0.4
          ? []
          : escolherDistintos(disponiveis, 1 + (rng() < 0.35 ? 1 : 0), rng),
    };
  }

  return { tripulacao: null, tripulacaoCanonica: false, npcs: [] };
}

function montarRelacoes({ npcs, vinculo, local, rng }) {
  const opcoes = RELACOES[vinculo] || RELACOES.outro;

  return npcs.map(npc => ({
    id: npc.id,
    nome: npc.nome,
    relacao: preencher(escolher(opcoes, rng), {
      npc: npc.nome,
      local: nomeDoLocal(local),
      tripulacao: npc.tripulacao || 'o time',
    }),
  }));
}

export function criarInicioCampanha({
  universo,
  personagem,
  agora = Date.now(),
  seed,
} = {}) {
  const seedFinal =
    typeof seed === 'string' && seed.trim() ? seed.trim() : gerarSeed(agora);
  const rng = criarRng(seedFinal);
  const ponto = escolher(PONTOS, rng) || PONTOS[0] || null;
  // Começa por um arco de incidente incitante ligado ao objetivo central
  // (viagem, tripulação/aliados e antagonista ativo); os templates genéricos
  // ficam apenas como fallback.
  const ganchosArco = obterGanchosArco(universo);
  const situacao =
    (ganchosArco.length ? escolher(ganchosArco, rng) : null) ||
    escolher(SITUACOES, rng) ||
    SITUACOES[0];
  const mundo =
    ponto && criarEstadoInicial
      ? criarEstadoInicial(ponto.id, agora, { seed: seedFinal })
      : null;

  const vinculo = escolherVinculo(situacao, rng);
  let local = ponto ? escolherLocal({ universo, ponto, rng }) : null;

  if (!local) {
    const original = (universo?.locais || [])[0] || null;
    local = original
      ? { ...original, original: true }
      : { id: null, nome: 'Terra', original: false };
  }

  let montagem = montarNpcs({ universo, local, vinculo, mundo, rng });

  if (vinculo === 'equipe-canonica' && !montagem.npcs.length) {
    montagem = montarNpcs({
      universo,
      local,
      vinculo: 'independente',
      mundo,
      rng,
    });
  }

  const vinculoInfo = VINCULOS[vinculo] || VINCULOS.independente;
  const localNome = nomeDoLocal(local);
  const motivo = escolher(MOTIVOS_ENTRADA, rng);
  const poderesIniciais = sortearPoderesIniciais({ universo, mundo, rng });
  const relacoes = montarRelacoes({
    npcs: montagem.npcs,
    vinculo,
    local,
    rng,
  });
  const valores = {
    local: localNome,
    npc: montagem.npcs[0]?.nome || 'um lutador desconhecido',
    grupo: montagem.tripulacao || 'seu time',
    vinculo: vinculoInfo.titulo,
    motivo,
  };
  const problema = preencher(escolher(situacao.problemas, rng), valores);
  const objetivo = preencher(escolher(situacao.objetivos, rng), valores);
  const relacaoTexto = relacoes.length
    ? relacoes.map(relacao => relacao.relacao).join(' ')
    : 'Nenhum rosto importante se destaca ainda; o lugar e o problema são tudo o que você tem.';
  const aberturaTemplate = escolher(situacao.aberturas, rng);
  const notaOrigem = poderesIniciais?.origemDescricao
    ? `${poderesIniciais.origemDescricao}${(() => {
        if (!poderesIniciais.podeUsarEnergia) {
          return ' Você não consegue manipular Ki.';
        }
        const tracos = Array.isArray(poderesIniciais.tracos)
          ? poderesIniciais.tracos
              .map(traco => traco.nome)
              .filter(Boolean)
          : [];
        return tracos.length
          ? ` Traço: ${tracos.join(', ')}.`
          : '';
      })()}\n\n`
    : '';
  const abertura = preencher(
    `${notaOrigem}${aberturaTemplate}\n\n${relacaoTexto}\n\nO problema imediato é claro: ${problema} ${objetivo} O que você faz?`,
    valores,
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 4000);
  const escolhas = escolherDistintos(
    (situacao.escolhas || []).map(item => preencher(item, valores)),
    3,
    rng,
  );
  const contexto = ponto
    ? `${ponto.nome}: ${ponto.contexto || ''}`
    : 'Contexto temporal não definido.';
  const divergencias = [
    `Ponto de partida alternativo: ${contexto}`,
    local.id !== ponto?.localInicial
      ? `O protagonista começa em ${localNome}, não no local inicial do ponto (${ponto?.localInicial || 'não definido'}).`
      : `O protagonista começa em ${localNome}, mas a situação e o vínculo são próprios desta campanha.`,
    `Vínculo definido nesta linha: ${vinculoInfo.titulo}${
      montagem.tripulacao ? ` (${montagem.tripulacao})` : ''
    }.`,
    'Apenas os NPCs listados estão confirmados na cena; outros personagens e acontecimentos da base não são presumidos.',
  ];

  if (vinculo === 'equipe-canonica') {
    divergencias.push(
      `A entrada do protagonista em ${montagem.tripulacao} é uma divergência desta linha alternativa: ${motivo}.`,
    );
  }
  if (vinculo === 'equipe-original') {
    divergencias.push(
      `A equipe ${montagem.tripulacao} é original desta campanha.`,
    );
  }
  if (vinculo === 'exercito-freeza') {
    divergencias.push(
      'O protagonista começa como soldado do Exército de Freeza. A organização não dita sua moral nem seu objetivo: ele pode obedecer, trair ou usar o exército em benefício próprio.',
    );
  }
  if (vinculo === 'patrulha') {
    divergencias.push(
      'O protagonista começa como membro da Patrulha do Orgulho. Isso não o obriga a obedecer a Vermoudh ou a Jiren em todas as situações.',
    );
  }

  const descricaoPoderes = descreverPoderesIniciais(
    poderesIniciais,
    universo,
  );
  if (descricaoPoderes) {
    divergencias.push(
      `Poderes iniciais desta linha: o protagonista ${descricaoPoderes}. Pode desenvolvê-los ao longo da história.`,
    );
  }

  return {
    seed: seedFinal,
    geradoEm: new Date(agora).toISOString(),
    situacao: situacao.id,
    situacaoTitulo: situacao.titulo,
    contexto,
    pontoDaTimeline: ponto?.id || null,
    localId: local.id || null,
    localNome,
    localOriginal: Boolean(local.original),
    vinculo: vinculoInfo === VINCULOS.independente ? 'independente' : vinculo,
    vinculoTitulo: vinculoInfo.titulo,
    motivoVinculo: `${vinculoInfo.motivo}${
      ['equipe-canonica', 'equipe-original', 'patrulha', 'exercito-freeza'].includes(
        vinculo,
      )
        ? ` Motivo desta linha: ${motivo}.`
        : ''
    }`,
    tripulacao: montagem.tripulacao,
    tripulacaoCanonica: montagem.tripulacaoCanonica,
    npcs: montagem.npcs.map(npc => ({
      id: npc.id,
      nome: npc.nome,
      papel: npc.papel || null,
      tripulacao: npc.tripulacao || null,
      essencia: npc.essencia || '',
      origem: npc.origem,
      relacao:
        relacoes.find(relacao => relacao.id === npc.id)?.relacao || '',
    })),
    relacoes,
    problemaInicial: problema,
    objetivoImediato: objetivo,
    primeiroPasso: escolhas[0] || '',
    poderesIniciais,
    divergencias,
    abertura,
    escolhas,
    personagemId: personagem?.id || null,
  };
}
