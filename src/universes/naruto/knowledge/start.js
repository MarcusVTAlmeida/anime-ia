import charactersData from './characters.json';
import islandsData from './islands.json';
import timelineData from './timeline.json';
import { criarEstadoInicial } from './worldState';
import { criarRng, gerarSeed } from '../../../engine/procedural';
import { obterGanchosArco } from '../../../engine/arcoInicial';

/**
 * Gerador procedural de aberturas de campanha de Naruto.
 * A seed é a única fonte de aleatoriedade: mesma base + mesma seed produzem
 * exatamente o mesmo início, mesmo depois de fechar o app.
 */

const PERSONAGENS = Array.isArray(charactersData.personagens)
  ? charactersData.personagens
  : [];
const ILHAS = Array.isArray(islandsData.ilhas) ? islandsData.ilhas : [];
const PONTOS = Array.isArray(timelineData.pontos) ? timelineData.pontos : [];

const AKATSUKI_IDS = [
  'itachi-uchiha',
  'kisame-hoshigaki',
  'deidara',
  'sasori',
  'hidan',
  'kakuzu',
  'konan',
  'nagato',
  'white-zetsu',
  'black-zetsu',
  'obito-uchiha',
];

const REGIOES_POR_PONTO = {
  inicio: ['País do Fogo'],
  'exame-chunin': ['País do Fogo', 'País do Vento', 'País da Chuva'],
  akatsuki: ['País do Vento', 'País do Fogo', 'País da Chuva', 'País do Som'],
  'guerra-ninja': [
    'País do Fogo',
    'País do Relâmpago',
    'País da Terra',
    'País do Vento',
    'País da Água',
  ],
};

const SITUACOES = [
  {
    id: 'academia',
    titulo: 'Na Academia Ninja',
    aberturas: [
      'A manhã começa em {local}, e o pátio da Academia já está cheio de alunos com kunais de treino. {npc} observa você atravessar o portão sem pressa.',
      'Você chega a {local} com uma mochila leve e um pergaminho novo nas mãos. Perto do mural de missões, {npc} espera com uma pergunta na ponta da língua.',
    ],
    problemas: [
      'Um pergaminho de missão rank D desapareceu do mural e ninguém quer admitir que o viu por último.',
      'Uma sombra estranha foi vista nos arredores do campo de treino, e os instrutores pediram discrição.',
    ],
    objetivos: [
      'Encontrar o pergaminho antes que o Hokage perceba o sumiço.',
      'Descobrir quem está rondando o campo de treino antes do anoitecer.',
    ],
    escolhas: [
      'Conversar com {npc} antes de se mover.',
      'Examinar o mural de missões em busca de pistas.',
      'Ir direto ao campo de treino.',
      'Procurar um instrutor e relatar o que ouviu.',
    ],
  },
  {
    id: 'portao',
    titulo: 'No portão da vila',
    aberturas: [
      'O portão de {local} range devagar enquanto os guardas conferem os papéis de quem entra. {npc} acena para você com a cabeça e aponta para fora dos muros.',
      'A fila no portão de {local} anda devagar, e o ar parece pesado. {npc} se aproxima com uma expressão que não promete nada bom.',
    ],
    problemas: [
      'Um mensageiro ferido chega ao portão dizendo que uma caravana foi atacada na estrada.',
      'Um ninja renegado foi visto trocando um pacote com um civil do lado de fora dos muros.',
    ],
    objetivos: [
      'Descobrir para onde o mensageiro estava levando a carta antes que ele desmaie.',
      'Seguir o rastro do renegado antes que ele desapareça na floresta.',
    ],
    escolhas: [
      'Ouvir o relato do mensageiro com {npc}.',
      'Examinar o pacote deixado no chão.',
      'Pedir permissão aos guardas para sair da vila.',
      'Procurar pegadas do lado de fora do portão.',
    ],
  },
  {
    id: 'estrada',
    titulo: 'Na estrada do País do Fogo',
    aberturas: [
      'A estrada entre as árvores é longa, e o sol atravessa a copa em faixas douradas. {npc} caminha ao seu lado em {local}, atento a cada som.',
      'Você e {npc} param para beber água numa curva da estrada. {local} parece calmo demais para o que os aldeões contaram.',
    ],
    problemas: [
      'A ponte à frente foi sabotada e a caravana que você escolta ficará presa até o anoitecer.',
      'Marcas de lâminas e chakra recente aparecem na lama: alguém armou uma emboscada perto daqui.',
    ],
    objetivos: [
      'Consertar a ponte ou encontrar um desvio antes que escureça.',
      'Descobrir quem armou a emboscada antes que o bando ataque.',
    ],
    escolhas: [
      'Pedir a {npc} que vigie a retaguarda enquanto você verifica a estrada.',
      'Examinar as marcas de lâmina na lama.',
      'Conversar com o chefe da caravana.',
      'Procurar um caminho alternativo pela floresta.',
    ],
  },
  {
    id: 'floresta',
    titulo: 'Na Floresta da Morte',
    aberturas: [
      'A floresta fecha sobre você como um teto verde. Em {local}, cada galho parece observar seus passos, e {npc} faz um sinal para você ficar em silêncio.',
      'O cheiro de terra úmida e folhas podres domina {local}. {npc} aponta para uma trilha recente que ninguém deveria ter aberto.',
    ],
    problemas: [
      'As armadilhas da floresta foram redesenhadas por alguém que conhece o exame por dentro.',
      'Um time rival está perdido e com pouca comida, mas desconfia de qualquer aproximação.',
    ],
    objetivos: [
      'Atravessar a área sem cair nas armadilhas e descobrir quem as mudou.',
      'Ajudar o time rival sem entregar sua própria vantagem.',
    ],
    escolhas: [
      'Falar com {npc} e comparar o que cada um notou.',
      'Testar o chão com um galho antes de avançar.',
      'Aproximar-se do time rival com as mãos à vista.',
      'Procurar um ponto alto para observar a floresta.',
    ],
  },
  {
    id: 'missao',
    titulo: 'Em uma missão de escolta',
    aberturas: [
      'A carroça range pela estrada em {local}. {npc} monta guarda na frente enquanto você cuida da retaguarda e observa cada sombra.',
      'Você aceitou a missão por um motivo simples, mas agora, em {local}, o cliente evita olhar nos seus olhos. {npc} também percebeu.',
    ],
    problemas: [
      'O cliente da missão mente sobre o que carrega na carroça, e um bando de ladrões já segue o rastro.',
      'Uma névoa sobrenatural fecha a estrada e apaga as pegadas do guia.',
    ],
    objetivos: [
      'Descobrir o que o cliente esconde antes que o bando ataque.',
      'Atravessar a névoa sem perder a caravana de vista.',
    ],
    escolhas: [
      'Interrogar o cliente com calma.',
      'Pedir a {npc} que abra a carga enquanto você vigia.',
      'Seguir pela beira da estrada e observar o bando.',
      'Procurar abrigo antes que a névoa feche de vez.',
    ],
  },
];

const VINCULOS = {
  genin: {
    titulo: 'Genin da Vila da Folha',
    motivo: 'Você acabou de se formar na Academia e foi designado para um time.',
  },
  'equipe-canonica': {
    titulo: 'Integrante de um time de Konoha',
    motivo: 'Você entrou para um time já conhecido nesta linha alternativa.',
  },
  'equipe-original': {
    titulo: 'Integrante de um time original',
    motivo: 'Seu time é original desta campanha; ele não existe na base do universo.',
  },
  independente: {
    titulo: 'Shinobi independente',
    motivo: 'Você trabalha por conta própria, aceitando missões quando aparecem.',
  },
  cla: {
    titulo: 'Membro de um clã',
    motivo: 'Sua família pertence a um dos clãs shinobi e espera algo de você.',
  },
  akatsuki: {
    titulo: 'Membro da Akatsuki',
    motivo:
      'Você veste o manto negro com nuvens vermelhas e segue os planos da organização — ou os seus próprios.',
  },
  outro: {
    titulo: 'Vínculo ainda em aberto',
    motivo: 'Seu passado no mundo shinobi ainda está em aberto.',
  },
};

const MOTIVOS_ENTRADA = [
  'uma missão de rank C que ninguém mais quis aceitar',
  'uma dívida antiga com a vila',
  'um pedido direto do Hokage',
  'um rastro de ninja renegado que você seguiu até aqui',
  'uma recomendação de um sensei que você mal conhece',
];

const EQUIPES_ORIGINAIS = [
  'Time Falcão',
  'Trio Folha Escarlate',
  'Esquadrão Vento Cortante',
  'Time Lótus Cinza',
];

const ARMAS_INICIAIS = [
  'Kunai de treino',
  'Shuriken de treino',
  'Tantō de treino',
  'Bastão de treino',
  'Manoplas de treino',
  'Fūma Shuriken de treino',
  'Corrente de treino',
  'Leque de guerra de treino',
];

const ARMAS_DE_NOME = [
  'Kunai de nome "Relâmpago Rachado" (trincada)',
  'Tantō de nome "Presas da Névoa" (cego)',
  'Bastão de nome "Raiz da Folha" (amassado)',
  'Fūma Shuriken de nome "Vento Cortante" (lascado)',
];

const NASCIMENTO_PADRAO = {
  chanceEnergia: 0.5,
  chanceEnergiaReforco: 0.4,
  chanceDominio: 0.04,
  chanceFerramenta: 0.35,
  chanceFerramentaDeNome: 0.03,
};

const ORIGEM_PADRAO = {
  id: 'shinobi-vila',
  nome: 'Shinobi de vila',
  peso: 1,
  podeUsarEnergia: true,
  podeTerTecnica: true,
  chanceTecnica: 0.08,
  podeTerFerramenta: true,
  descricao: '',
};

const RELACOES = {
  genin: [
    '{npc} foi designado para acompanhar seus primeiros passos em {local}.',
    'Você e {npc} dividiram o mesmo treinamento e ainda estão medindo um ao outro.',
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
  cla: [
    '{npc} representa os interesses de um clã em {local} e vê você como peça útil.',
    'Você e {npc} compartilham o peso do nome da família, mas não as mesmas lealdades.',
  ],
  akatsuki: [
    '{npc} é seu parceiro de célula na Akatsuki e observa se você merece confiança.',
    'Você e {npc} dividem a mesma missão no manto negro; um erro pode custar a cabeça.',
  ],
  outro: ['{npc} parece saber por que você está aqui, mas ainda não diz.'],
};

const VINCULOS_POR_SITUACAO = {
  academia: ['genin', 'equipe-canonica', 'cla'],
  portao: ['genin', 'independente', 'equipe-original', 'akatsuki'],
  estrada: ['independente', 'equipe-original', 'equipe-canonica', 'akatsuki'],
  floresta: ['genin', 'equipe-canonica', 'independente'],
  missao: ['equipe-original', 'independente', 'genin', 'akatsuki'],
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

  let energiaDeOrigemAplicada = false;

  // Herdeiro de clã: a linhagem define o kekkei genkai e, em alguns casos
  // (Uzumaki), uma reserva de chakra maior.
  if (origem.id === 'herdeiro-cla') {
    const cla = escolher(nascimento.clans, rng);
    if (cla) {
      poderes.tracos.push({
        id: `cla-${cla.id}`,
        nome: cla.nome || cla.id,
        descricao: cla.descricao || '',
      });
      energiaDeOrigemAplicada = aplicarEnergiaInicial(
        poderes,
        cla.energiaInicial,
      );
      const kggs = Array.isArray(cla.kekkeiGenkai) ? cla.kekkeiGenkai : [];
      const chance = Number(cla.chanceKekkeiGenkai) || 0;
      if (podeUsarEnergia && kggs.length && rng() < chance) {
        const kgg = escolher(kggs, rng);
        if (kgg && universo?.knowledge?.getFruta?.(kgg)) {
          poderes.fruta = kgg;
        }
      }
    }
  }

  // Jinchūriki: uma das nove bestas de cauda está selada no protagonista.
  if (origem.id === 'jinchuriki') {
    const bijuus = (universo?.knowledge?.getBijus?.() || []).filter(
      bijuu => bijuu?.elegivelJinchuriki === true,
    );
    const bijuu = escolher(bijuus, rng);
    if (bijuu) {
      poderes.tracos.push({
        id: `jinchuriki-${bijuu.id}`,
        nome: `Jinchūriki de ${bijuu.nome}`,
        descricao: `${bijuu.descricao} A besta está selada em você e reage a emoções fortes.`,
      });
    }
  }

  if (podeUsarEnergia) {
    if (tecnicaGarantida) {
      const garantida = universo?.knowledge?.getFruta?.(tecnicaGarantida);
      if (garantida) {
        poderes.fruta = garantida.id;
      }
    } else if (
      origem.id !== 'herdeiro-cla' &&
      origem.podeTerTecnica !== false
    ) {
      const chanceTecnica =
        origem.chanceTecnica !== undefined
          ? Number(origem.chanceTecnica)
          : 0.08;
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
      energiaDeOrigemAplicada =
        aplicarEnergiaInicial(poderes, energiaInicial) ||
        energiaDeOrigemAplicada;
    } else if (!energiaDeOrigemAplicada) {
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
    partes.push('não pode moldar chakra para ninjutsu ou genjutsu');
  }

  const tecnica = poderes.fruta
    ? universo?.knowledge?.getFruta?.(poderes.fruta)
    : null;

  if (poderes.fruta) {
    partes.push(
      `despertou o Kekkei Genkai ${tecnica?.nome || poderes.fruta} (poder inicial deste protagonista)`,
    );
  }

  const rotulos = {
    observacao: 'Sensor',
    armamento: 'Controle',
    rei: 'Reserva',
  };
  const energias = ['observacao', 'armamento', 'rei']
    .filter(chave => poderes.haki?.[chave] > 0)
    .map(chave => `${rotulos[chave]} ${poderes.haki[chave]}`);

  if (energias.length) {
    partes.push(`despertou Chakra de ${energias.join(', ')}`);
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
  return local?.nome || local?.id || 'algum lugar do mundo shinobi';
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

  if (vinculo === 'akatsuki') {
    const membros = AKATSUKI_IDS.map(id =>
      PERSONAGENS.find(personagem => personagem.id === id),
    )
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
        tripulacao: 'Akatsuki',
        essencia: personagem.essencia || '',
        origem: 'canonico',
      }));
    return {
      tripulacao: 'Akatsuki',
      tripulacaoCanonica: true,
      npcs: escolherDistintos(membros, 1 + (rng() < 0.4 ? 1 : 0), rng),
    };
  }

  if (vinculo === 'equipe-canonica' || vinculo === 'cla') {
    const comGrupo = canonicos.filter(npc => npc.tripulacao);
    if (comGrupo.length) {
      const base = escolher(comGrupo, rng);
      const mesmoGrupo = canonicos.filter(
        npc =>
          npc.tripulacao === base.tripulacao &&
          npc.id !== base.id,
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

  if (vinculo === 'genin') {
    return {
      tripulacao: 'Time 7',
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
      : { id: null, nome: 'Konohagakure', original: false };
  }

  let montagem = montarNpcs({ universo, local, vinculo, mundo, rng });

  if (
    (vinculo === 'equipe-canonica' || vinculo === 'cla') &&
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
    npc: montagem.npcs[0]?.nome || 'um shinobi desconhecido',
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
          return ' Você não pode moldar chakra para ninjutsu ou genjutsu.';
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
  let abertura = preencher(
    `${notaOrigem}${aberturaTemplate}\n\n${relacaoTexto}\n\nO problema imediato é claro: ${problema} ${objetivo} O que você faz?`,
    valores,
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (vinculo === 'akatsuki') {
    abertura = `${abertura}\n\nO manto negro com nuvens vermelhas da Akatsuki pesa nos seus ombros: a organização não dita seu objetivo nem sua moral.`;
  }
  abertura = abertura.replace(/\n{3,}/g, '\n\n').trim().slice(0, 4000);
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
  if (vinculo === 'akatsuki') {
    divergencias.push(
      'O protagonista começa como membro da Akatsuki. A organização não dita o objetivo dele nem sua moral: ele pode trabalhar por dentro, traí-la, usar o manto em benefício próprio ou mudar de lado.',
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
      ['equipe-canonica', 'equipe-original', 'akatsuki'].includes(vinculo)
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
