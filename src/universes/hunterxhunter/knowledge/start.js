import charactersData from './characters.json';
import islandsData from './islands.json';
import timelineData from './timeline.json';
import { criarEstadoInicial } from './worldState';
import { criarRng, gerarSeed } from '../../../engine/procedural';
import { obterGanchosArco } from '../../../engine/arcoInicial';

/**
 * Gerador procedural de aberturas de campanha de Hunter x Hunter.
 * A seed é a única fonte de aleatoriedade: mesma base + mesma seed produzem
 * exatamente o mesmo início, mesmo depois de fechar o app.
 */

const PERSONAGENS = Array.isArray(charactersData.personagens)
  ? charactersData.personagens
  : [];
const ILHAS = Array.isArray(islandsData.ilhas) ? islandsData.ilhas : [];
const PONTOS = Array.isArray(timelineData.pontos) ? timelineData.pontos : [];

const TRUPE_IDS = [
  'chrollo-lucilfer',
  'feitan-portor',
  'machi-komacine',
  'nobunaga-hazama',
  'pakunoda',
  'uvogin',
  'shalnark-ryuseih',
  'shizuku-murasaki',
  'phinks-magcub',
  'franklin-bordeaux',
  'bonolenov-ndongo',
  'kortopi',
  'kalluto-zoldyck',
];

const REGIOES_POR_PONTO = {
  'exame-hunter': ['Mundo Conhecido'],
  'torre-do-ceu': ['Mundo Conhecido'],
  yorknew: ['Mundo Conhecido'],
  'greed-island': ['Mundo Conhecido'],
  'chimera-ant': ['NGL', 'Mundo Conhecido'],
  sucessao: ['Kakin', 'Continente Escuro', 'Mundo Conhecido'],
};

const SITUACOES = [
  {
    id: 'exame',
    titulo: 'No Exame Hunter',
    aberturas: [
      'A fila de candidatos se estende diante de {local}, e cada rosto esconde uma história ou uma mentira. {npc} observa você se aproximar sem pressa, como quem já eliminou alguém mais forte hoje.',
      'Você chega a {local} com uma mochila leve e uma carta de recomendação amassada no bolso. Perto da entrada, {npc} faz uma pergunta simples que parece valer mais que qualquer prova.',
    ],
    problemas: [
      'Um candidato favorito desapareceu na véspera da primeira etapa, e o número de aprovados não pode mudar.',
      'Alguém está sabotando as armadilhas do exame para eliminar concorrentes antes que a prova comece.',
    ],
    objetivos: [
      'Descobrir o que aconteceu com o candidato antes que a prova comece.',
      'Encontrar o sabotador sem chamar atenção dos examinadores.',
    ],
    escolhas: [
      'Conversar com {npc} antes de se mover.',
      'Examinar a entrada e as armadilhas em busca de pistas.',
      'Misturar-se aos candidatos e ouvir conversas.',
      'Procurar um examinador e relatar o que percebeu.',
    ],
  },
  {
    id: 'leilao',
    titulo: 'Num leilão subterrâneo',
    aberturas: [
      'Os lustres de {local} iluminam rostos que preferem a sombra. {npc} encosta numa coluna e acompanha você com os olhos enquanto os lances começam.',
      'A multidão de {local} se aperta diante do palco, e o cheiro de dinheiro quase encobre o de tinta fresca. {npc} faz um sinal discreto para você ficar perto.',
    ],
    problemas: [
      'Uma peça rara do leilão foi trocada por uma falsificação perfeita, e ninguém percebeu ainda.',
      'Um grupo mascarado planeja roubar o leilão inteiro antes da meia-noite.',
    ],
    objetivos: [
      'Encontrar a peça verdadeira antes que o leilão termine.',
      'Descobrir quem está por trás do plano de roubo.',
    ],
    escolhas: [
      'Perguntar a {npc} o que ele já descobriu.',
      'Observar os lances e os seguranças.',
      'Examinar a peça suspeita de perto.',
      'Seguir um dos mascarados até os fundos.',
    ],
  },
  {
    id: 'torre',
    titulo: 'Na Torre do Céu',
    aberturas: [
      'O som das multidões sobe os andares de {local} como uma maré. {npc} termina de enfaixar as mãos e pergunta se você está pronto para o próximo duelo.',
      'Você chega a {local} com o corpo dolorido e o placar ainda zerado. No corredor, {npc} observa os lutadores e mede cada um com um olhar.',
    ],
    problemas: [
      'Um lutador está usando uma técnica de aura proibida para vencer apostas nos andares inferiores.',
      'Alguém está oferecendo atalhos para os andares superiores em troca de favores perigosos.',
    ],
    objetivos: [
      'Descobrir quem está usando aura proibida antes que alguém se machuque de verdade.',
      'Descobrir o preço real dos atalhos oferecidos nos bastidores.',
    ],
    escolhas: [
      'Treinar com {npc} e observar os outros lutadores.',
      'Investigar os bastidores e as apostas.',
      'Aceitar um duelo para testar o que sabe.',
      'Procurar os instrutores do andar superior.',
    ],
  },
  {
    id: 'ilha',
    titulo: 'Numa ilha ou floresta',
    aberturas: [
      'A vegetação fecha sobre {local}, e cada som parece vir de um lugar diferente. {npc} para ao seu lado e aponta para marcas frescas na terra.',
      'O sol atravessa as folhas de {local} em manchas verdes. {npc} caminha a alguns passos de distância, atento a qualquer movimento.',
    ],
    problemas: [
      'Uma criatura rara está ferida perto do acampamento, e caçadores querem capturá-la a qualquer custo.',
      'Uma tempestade se aproxima e um grupo de viajantes se perdeu na trilha.',
    ],
    objetivos: [
      'Proteger a criatura e descobrir quem a feriu.',
      'Encontrar os viajantes antes que a tempestade feche a trilha.',
    ],
    escolhas: [
      'Pedir a {npc} que siga as pegadas enquanto você examina o acampamento.',
      'Seguir o som mais próximo com cuidado.',
      'Preparar um abrigo antes que o tempo mude.',
      'Procurar um ponto alto para avistar a região.',
    ],
  },
  {
    id: 'expedicao',
    titulo: 'Em uma expedição',
    aberturas: [
      'O navio balança devagar em {local}, e os corredores cheiram a metal e sal. {npc} confere uma lista de nomes e pergunta de que lado você está.',
      'Você acorda em {local} com o som de passos apressados do lado de fora. {npc} bate na porta e diz que alguém está mexendo nos suprimentos.',
    ],
    problemas: [
      'Parte dos suprimentos da expedição desapareceu na noite anterior, e há suspeitas sobre a tripulação.',
      'Um passageiro está escondendo uma carta selada que muitos grupos querem interceptar.',
    ],
    objetivos: [
      'Descobrir quem está desviando os suprimentos antes do próximo porto.',
      'Descobrir o que a carta selada contém e para quem ela vai.',
    ],
    escolhas: [
      'Pedir a {npc} que vigie o depósito enquanto você investiga.',
      'Conversar com a tripulação e observar reações.',
      'Examinar o camarote do passageiro suspeito.',
      'Procurar o capitão e relatar o que sabe.',
    ],
  },
];

const VINCULOS = {
  'candidato-exame': {
    titulo: 'Candidato ao Exame Hunter',
    motivo:
      'Você se inscreveu no Exame Hunter e busca a licença que abre qualquer porta.',
  },
  associacao: {
    titulo: 'Caçador da Associação',
    motivo:
      'Você já tem a licença de Hunter e trabalha em missões da Associação — ou usa o crachá para os próprios planos.',
  },
  'equipe-original': {
    titulo: 'Integrante de um grupo original',
    motivo:
      'Seu grupo é original desta campanha; ele não existe na base do universo.',
  },
  independente: {
    titulo: 'Caçador independente',
    motivo:
      'Você viaja por conta própria, aceitando contratos e procurando pistas sobre o Continente Escuro.',
  },
  'trupe-fantasma': {
    titulo: 'Membro da Trupe Fantasma',
    motivo:
      'Você veste o manto da Trupe Fantasma e segue as ordens de Chrollo — ou os seus próprios interesses.',
  },
  outro: {
    titulo: 'Vínculo ainda em aberto',
    motivo: 'Seu passado no mundo dos caçadores ainda está em aberto.',
  },
};

const MOTIVOS_ENTRADA = [
  'um contrato que promete uma fortuna',
  'uma dívida antiga com um mestre',
  'um pedido de ajuda de um vilarejo',
  'um rastro de um Hatsu roubado',
  'uma recomendação de alguém que você mal conhece',
];

const EQUIPES_ORIGINAIS = [
  'Trio Folha de Lâmina',
  'Esquadrão Aurora',
  'Bando do Mapa Rasgado',
  'Grupo Passo Leve',
];

const ARMAS_INICIAIS = [
  'Luvas de treino',
  'Faca de arremesso',
  'Corrente de treino',
  'Bastão de treino',
  'Manoplas de treino',
  'Corda de treino',
  'Leque de treino',
  'Vara de pesca reforçada',
];

const ARMAS_DE_NOME = [
  'Faca de nome "Corte da Névoa" (cega)',
  'Luvas de nome "Punho da Aurora" (gastas)',
  'Bastão de nome "Raiz do Mundo" (lascado)',
  'Corrente de nome "Elo Silencioso" (enferrujada)',
];

const NASCIMENTO_PADRAO = {
  chanceEnergia: 0.5,
  chanceEnergiaReforco: 0.4,
  chanceDominio: 0.04,
  chanceFerramenta: 0.35,
  chanceFerramentaDeNome: 0.03,
};

const ORIGEM_PADRAO = {
  id: 'comum',
  nome: 'Pessoa comum',
  peso: 1,
  podeUsarEnergia: true,
  podeTerTecnica: true,
  chanceTecnica: 0.25,
  podeTerFerramenta: true,
  descricao: '',
};

const RELACOES = {
  'candidato-exame': [
    '{npc} também está no Exame Hunter e ainda está medindo você.',
    'Você e {npc} se conheceram em {local} e dividem a mesma desconfiança dos examinadores.',
  ],
  associacao: [
    '{npc} trabalha com você em missões da Associação Hunter e espera que você cumpra sua parte.',
    '{npc} foi quem assinou sua recomendação e observa cada passo seu.',
  ],
  'equipe-original': [
    'Você e {npc} trabalham juntos desde {local} e existe uma história antiga entre vocês.',
    '{npc} confia em você o suficiente para dividir uma missão, mas não para contar tudo.',
  ],
  independente: [
    '{npc} cruzou seu caminho em {local} e ainda está avaliando se você é confiável.',
    '{npc} já ouviu falar do seu trabalho e quer saber se os boatos são verdade.',
  ],
  'trupe-fantasma': [
    '{npc} é seu companheiro na Trupe Fantasma e observa se você entende o peso do manto.',
    'Você e {npc} dividem a mesma missão na Trupe; um erro pode custar sua vida — ou a confiança de Chrollo.',
  ],
  outro: ['{npc} parece saber por que você está aqui, mas ainda não diz.'],
};

const VINCULOS_POR_SITUACAO = {
  exame: ['candidato-exame', 'equipe-original', 'independente'],
  leilao: ['independente', 'equipe-original', 'associacao', 'trupe-fantasma'],
  torre: ['candidato-exame', 'independente', 'equipe-original', 'associacao'],
  ilha: ['independente', 'equipe-original', 'associacao', 'trupe-fantasma'],
  expedicao: ['associacao', 'independente', 'equipe-original', 'trupe-fantasma'],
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
    } else if (origem.podeTerTecnica !== false) {
      const chanceTecnica =
        origem.chanceTecnica !== undefined
          ? Number(origem.chanceTecnica)
          : 0.25;
      const disponiveis = (universo?.knowledge?.getFrutas?.() || []).filter(
        fruta =>
          fruta?.elegivelInicial === true &&
          fruta.verificar !== true &&
          mundo?.frutas?.[fruta.id]?.disponivel !== false,
      );
      if (disponiveis.length && rng() < chanceTecnica) {
        const fruta = escolher(disponiveis, rng);
        if (fruta) {
          poderes.fruta = fruta.id;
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
    partes.push('não consegue abrir seus nós de aura nem usar Nen');
  }

  const tecnica = poderes.fruta
    ? universo?.knowledge?.getFruta?.(poderes.fruta)
    : null;

  if (poderes.fruta) {
    partes.push(
      `aprendeu o Hatsu ${tecnica?.nome || poderes.fruta} (técnica inicial deste protagonista)`,
    );
  }

  const rotulos = {
    observacao: 'Percepção',
    armamento: 'Ren',
    rei: 'Aura Especial',
  };
  const energias = ['observacao', 'armamento', 'rei']
    .filter(chave => poderes.haki?.[chave] > 0)
    .map(chave => `${rotulos[chave]} ${poderes.haki[chave]}`);

  if (energias.length) {
    partes.push(`despertou Nen de ${energias.join(', ')}`);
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
  return local?.nome || local?.id || 'algum lugar do mundo dos caçadores';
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

function membrosTrupe(mundo) {
  return TRUPE_IDS.map(id => PERSONAGENS.find(p => p.id === id))
    .filter(personagem => {
      if (!personagem) {
        return false;
      }
      const estado = mundo?.personagens?.[personagem.id];
      return !estado || estado.vivo !== false;
    })
    .map(personagem => ({
      id: personagem.id,
      nome: personagem.nome,
      papel: personagem.papel || null,
      tripulacao: 'Trupe Fantasma',
      essencia: personagem.essencia || '',
      origem: 'canonico',
    }));
}

function membrosAssociacao(mundo) {
  return PERSONAGENS.filter(personagem => {
    if (!/Hunter Association/i.test(String(personagem.afiliacao || ''))) {
      return false;
    }
    const estado = mundo?.personagens?.[personagem.id];
    return !estado || estado.vivo !== false;
  }).map(personagem => ({
    id: personagem.id,
    nome: personagem.nome,
    papel: personagem.papel || null,
    tripulacao: 'Associação Hunter',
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

  if (vinculo === 'trupe-fantasma') {
    const membros = membrosTrupe(mundo);
    return {
      tripulacao: 'Trupe Fantasma',
      tripulacaoCanonica: true,
      npcs: escolherDistintos(membros, 1 + (rng() < 0.4 ? 1 : 0), rng),
    };
  }

  if (vinculo === 'associacao') {
    const membros = membrosAssociacao(mundo);
    const locais = membros.filter(npc =>
      canonicos.some(c => c.id === npc.id),
    );
    const pool = locais.length ? locais : membros;
    return {
      tripulacao: 'Associação Hunter',
      tripulacaoCanonica: true,
      npcs: escolherDistintos(pool, 1 + (rng() < 0.4 ? 1 : 0), rng),
    };
  }

  if (vinculo === 'equipe-original') {
    return {
      tripulacao: escolher(EQUIPES_ORIGINAIS, rng),
      tripulacaoCanonica: false,
      npcs: rng() < 0.65 ? [] : escolherDistintos(originais, 1, rng),
    };
  }

  if (vinculo === 'candidato-exame') {
    return {
      tripulacao: 'Exame Hunter',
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
      tripulacao: npc.tripulacao || 'o grupo',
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
      : { id: null, nome: 'Ilha da Baleia', original: false };
  }

  let montagem = montarNpcs({ universo, local, vinculo, mundo, rng });

  if (
    (vinculo === 'associacao' || vinculo === 'trupe-fantasma') &&
    !montagem.npcs.length
  ) {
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
    npc: montagem.npcs[0]?.nome || 'um caçador desconhecido',
    grupo: montagem.tripulacao || 'seu grupo',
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
          return ' Você não consegue abrir seus nós de aura nem usar Nen.';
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

  if (vinculo === 'associacao') {
    divergencias.push(
      `A filiação do protagonista à Associação Hunter nesta linha é uma divergência: ${motivo}.`,
    );
  }
  if (vinculo === 'equipe-original') {
    divergencias.push(
      `O grupo ${montagem.tripulacao} é original desta campanha.`,
    );
  }
  if (vinculo === 'trupe-fantasma') {
    divergencias.push(
      'O protagonista começa como membro da Trupe Fantasma. A Trupe não dita sua moral nem seu objetivo: ele pode obedecer a Chrollo, trair o grupo ou usar o manto em benefício próprio.',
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
      ['associacao', 'equipe-original', 'trupe-fantasma'].includes(vinculo)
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
