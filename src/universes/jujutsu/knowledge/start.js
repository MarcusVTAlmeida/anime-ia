import charactersData from './characters.json';
import islandsData from './islands.json';
import timelineData from './timeline.json';
import { criarEstadoInicial } from './worldState';
import { criarRng, gerarSeed } from '../../../engine/procedural';
import { obterGanchosArco } from '../../../engine/arcoInicial';

/**
 * Gerador procedural de aberturas de campanha de Jujutsu Kaisen.
 * A seed é a única fonte de aleatoriedade: mesma base + mesma seed produzem
 * exatamente o mesmo início, mesmo depois de fechar o app.
 */

const PERSONAGENS = Array.isArray(charactersData.personagens)
  ? charactersData.personagens
  : [];
const ILHAS = Array.isArray(islandsData.ilhas) ? islandsData.ilhas : [];
const PONTOS = Array.isArray(timelineData.pontos) ? timelineData.pontos : [];

const REGIOES_POR_PONTO = {
  inicio: ['Tokyo', 'Shibuya, Tokyo', 'Tokyo, Japan'],
  'evento-kyoto': ['Kyoto', 'Kyoto Prefecture', 'Tokyo'],
  'incidente-shibuya': ['Shibuya, Tokyo', 'Tokyo', 'Tokyo, Japan'],
  'jogo-de-exterminio': ['Japan', 'Tokyo, Japan', 'Tokyo'],
};

const SITUACOES = [
  {
    id: 'escola',
    titulo: 'Na Escola de Tóquio',
    aberturas: [
      'A chuva fina cai sobre o campus de {local}. Atrás dos portões, corredores de madeira escondem salas seladas com talismãs, e {npc} observa você se aproximar sem pressa.',
      'Você chega a {local} com uma mochila leve e a sensação de que está sendo avaliado desde o primeiro passo. Perto da entrada, {npc} espera com uma pergunta na ponta da língua.',
    ],
    problemas: [
      'Uma cortina foi erguida nos arredores do dormitório e um aluno ainda não voltou.',
      'Um espírito amaldiçoado de baixo grau foi sentido dentro do depósito de ferramentas, o que deveria ser impossível.',
    ],
    objetivos: [
      'Descobrir quem ergueu a cortina antes que a escola feche o campus.',
      'Investigar o depósito e descobrir como a maldição entrou ali.',
    ],
    escolhas: [
      'Conversar com {npc} antes de se mover.',
      'Examinar os talismãs da entrada em busca de falhas.',
      'Seguir direto para o dormitório.',
      'Procurar um professor e relatar o que sentiu.',
    ],
  },
  {
    id: 'estacao',
    titulo: 'Na estação',
    aberturas: [
      'O movimento de {local} passa ao seu redor como se nada estivesse errado. Só você e {npc} percebem o frio estranho que sai do túnel.',
      'Os painéis de {local} piscam fora de sincronia. {npc} encosta na parede e faz um sinal para você ficar em silêncio.',
    ],
    problemas: [
      'Uma cortina começa a se fechar sobre os trilhos, prendendo civis que não enxergam o que está acontecendo.',
      'Um passageiro carrega um objeto amaldiçoado sem saber, e algo o segue pelos corredores.',
    ],
    objetivos: [
      'Abrir caminho até os civis antes que a cortina se feche por completo.',
      'Descobrir quem colocou o objeto amaldiçoado na mochila do passageiro.',
    ],
    escolhas: [
      'Pedir a {npc} que contenha a multidão enquanto você age.',
      'Descer aos trilhos e investigar a cortina.',
      'Falar com o passageiro com calma.',
      'Procurar a saída de emergência e traçar uma rota.',
    ],
  },
  {
    id: 'rua',
    titulo: 'Nas ruas de Tóquio',
    aberturas: [
      'Os letreiros de {local} refletem na chuva. {npc} aparece ao seu lado como se já soubesse por que você está ali.',
      'Você sente uma presença amaldiçoada entre a multidão de {local}. {npc} também sentiu — e espera sua reação.',
    ],
    problemas: [
      'Uma pessoa está sendo seguida por uma maldição que só se alimenta do medo dos outros.',
      'Um grupo de usuários de maldições está recrutando civis em troca de favores perigosos.',
    ],
    objetivos: [
      'Identificar a maldição e afastá-la das vítimas.',
      'Descobrir quem está por trás do recrutamento antes que mais alguém desapareça.',
    ],
    escolhas: [
      'Perguntar a {npc} o que ele já descobriu.',
      'Seguir a vítima à distância.',
      'Enfrentar a maldição de frente.',
      'Observar o grupo suspeito antes de agir.',
    ],
  },
  {
    id: 'investigacao',
    titulo: 'Numa investigação',
    aberturas: [
      'O lugar parece comum à primeira vista, mas {npc} aponta para um detalhe que não fecha. Você está em {local}, e o silêncio pesa.',
      'Você chega a {local} com ordens para observar e não se envolver. {npc} deixa claro que essa ordem já não faz sentido.',
    ],
    problemas: [
      'Três pessoas diferentes relataram a mesma aparição, sempre no mesmo horário — mas ninguém conhece umas às outras.',
      'Os talismãs de proteção do local foram trocados por cópias quase perfeitas.',
    ],
    objetivos: [
      'Descobrir o padrão por trás dos relatos antes do próximo desaparecimento.',
      'Encontrar quem trocou os talismãs e por quê.',
    ],
    escolhas: [
      'Ouvir {npc} e comparar as versões.',
      'Examinar os talismãs trocados.',
      'Ficar de vigia no horário das aparições.',
      'Procurar pistas em objetos que ninguém mais notou.',
    ],
  },
  {
    id: 'colonia',
    titulo: 'Numa colônia',
    aberturas: [
      'As regras mudaram às pressas. Em {local}, cada esquina pode esconder um jogador ou uma maldição, e {npc} mede você antes de decidir se é ameaça.',
      'Você acorda em {local} com uma marca na pele e nenhuma explicação. {npc} se aproxima devagar, com as mãos à vista.',
    ],
    problemas: [
      'Um jogador novato está prestes a atacar primeiro por medo, e uma luta aqui pode custar pontos demais.',
      'Uma maldição de alto grau usa os escombros do local como tocaia.',
    ],
    objetivos: [
      'Desarmar a tensão antes que ela vire combate.',
      'Atravessar a área em segurança e descobrir o caminho para a próxima colônia.',
    ],
    escolhas: [
      'Falar com {npc} e propor uma trégua.',
      'Observar o terreno em silêncio.',
      'Procurar um ponto seguro para passar a noite.',
      'Seguir as pegadas deixadas no chão.',
    ],
  },
];

const VINCULOS = {
  estudante: {
    titulo: 'Estudante de jujutsu',
    motivo: 'Você foi matriculado na Escola Técnica de Tóquio e está começando agora.',
  },
  'escola-canonica': {
    titulo: 'Integrante de uma equipe da escola',
    motivo: 'Você entrou para uma equipe já conhecida nesta linha alternativa.',
  },
  'equipe-original': {
    titulo: 'Integrante de uma equipe original',
    motivo: 'Sua equipe é original desta campanha; ela não existe na base do universo.',
  },
  independente: {
    titulo: 'Feiticeiro independente',
    motivo: 'Você trabalha por conta própria, aceitando missões quando aparecem.',
  },
  cla: {
    titulo: 'Membro de um clã',
    motivo: 'Sua família pertence a um dos clãs de feiticeiros e espera algo de você.',
  },
  outro: {
    titulo: 'Vínculo ainda em aberto',
    motivo: 'Seu passado no mundo jujutsu ainda está em aberto.',
  },
};

const MOTIVOS_ENTRADA = [
  'uma missão que ninguém mais quis aceitar',
  'uma dívida antiga com a escola',
  'um favor pedido por um professor',
  'um rastro de energia amaldiçoada que você seguiu até aqui',
  'uma recomendação de alguém que você nem conhece',
];

const EQUIPES_ORIGINAIS = [
  'Trio Cinza',
  'Sentinela de Tóquio',
  'Bando do Templo Rachado',
  'Equipe Vento Frio',
];

const ARMAS_INICIAIS = [
  'Katana de treino',
  'Bastão amaldiçoado',
  'Manoplas de treino',
  'Escudo de treino',
  'Faca de arremesso',
  'Machado de treino',
  'Corrente de ferro',
  'Estilingue de talismãs',
];

const ARMAS_DE_NOME = [
  'Katana de nome "Corte do Crepúsculo" (trincada)',
  'Adaga de nome "Fio de Prata" (cega)',
  'Escudo de nome "Muralha do Templo" (amassado)',
  'Bastão de nome "Último Talismã" (rachado)',
];

const NASCIMENTO_PADRAO = {
  chanceEnergia: 0.45,
  chanceEnergiaReforco: 0.35,
  chanceDominio: 0.04,
  chanceFerramenta: 0.35,
  chanceFerramentaDeNome: 0.03,
};

const ORIGEM_PADRAO = {
  id: 'humano',
  nome: 'Feiticeiro humano',
  peso: 1,
  podeUsarEnergia: true,
  podeTerTecnica: true,
  chanceTecnica: 0.8,
  podeTerFerramenta: true,
  descricao: '',
};

const RELACOES = {
  estudante: [
    '{npc} foi designado para acompanhar seus primeiros passos em {local}.',
    'Você e {npc} dividiram o mesmo dormitório e ainda estão medindo um ao outro.',
  ],
  'escola-canonica': [
    '{npc} já dividiu missões com você e espera que você cumpra sua parte.',
    '{npc} foi quem intermediou sua entrada na equipe e observa cada passo seu.',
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
  outro: ['{npc} parece saber por que você está aqui, mas ainda não diz.'],
};

const VINCULOS_POR_SITUACAO = {
  escola: ['estudante', 'escola-canonica', 'cla'],
  estacao: ['estudante', 'independente', 'equipe-original'],
  rua: ['independente', 'equipe-original', 'cla'],
  investigacao: ['estudante', 'independente', 'escola-canonica'],
  colonia: ['independente', 'equipe-original', 'estudante'],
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

function sortearPoderesIniciais({ universo, mundo, rng }) {
  const config = universo?.config || {};
  const nascimento = {
    ...NASCIMENTO_PADRAO,
    ...(config.nascimento || {}),
  };
  const origem =
    escolherOrigem(config.nascimento, rng) || ORIGEM_PADRAO;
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
          : 0.8;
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
      ['observacao', 'armamento', 'rei'].forEach(chave => {
        const nivel = Number(energiaInicial[chave]);
        if (Number.isFinite(nivel) && nivel > 0) {
          poderes.haki[chave] = Math.min(5, Math.round(nivel));
        }
      });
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
    partes.push(`possui o traço raro ${tracos.join(', ')}`);
  }
  if (poderes.podeUsarEnergia === false) {
    partes.push('não pode usar energia amaldiçoada');
  }

  const tecnica = poderes.fruta
    ? universo?.knowledge?.getFruta?.(poderes.fruta)
    : null;

  if (poderes.fruta) {
    partes.push(
      `despertou a Técnica Amaldiçoada ${tecnica?.nome || poderes.fruta} (poder inicial deste protagonista)`,
    );
  }

  const rotulos = {
    observacao: 'Leitura de Fluxo',
    armamento: 'Reforço',
    rei: 'Domínio',
  };
  const energias = ['observacao', 'armamento', 'rei']
    .filter(chave => poderes.haki?.[chave] > 0)
    .map(chave => `${rotulos[chave]} ${poderes.haki[chave]}`);

  if (energias.length) {
    partes.push(`despertou Energia Amaldiçoada de ${energias.join(', ')}`);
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
  return local?.nome || local?.id || 'algum lugar de Tóquio';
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
      (!regioes.length || regioes.includes(ilha.mar)),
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

  if (vinculo === 'escola-canonica' || vinculo === 'cla') {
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

  if (vinculo === 'estudante') {
    return {
      tripulacao: 'Tokyo Jujutsu High',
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
      tripulacao: npc.tripulacao || 'a equipe',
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
      : { id: null, nome: 'Tóquio', original: false };
  }

  let montagem = montarNpcs({ universo, local, vinculo, mundo, rng });

  if (
    (vinculo === 'escola-canonica' || vinculo === 'cla') &&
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
    npc: montagem.npcs[0]?.nome || 'um feiticeiro desconhecido',
    grupo: montagem.tripulacao || 'sua equipe',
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
          return ' Você não pode usar energia amaldiçoada.';
        }
        const tracos = Array.isArray(poderesIniciais.tracos)
          ? poderesIniciais.tracos
              .map(traco => traco.nome)
              .filter(Boolean)
          : [];
        return tracos.length
          ? ` Traço raro: ${tracos.join(', ')}.`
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

  if (vinculo === 'escola-canonica') {
    divergencias.push(
      `A entrada do protagonista em ${montagem.tripulacao} é uma divergência desta linha alternativa: ${motivo}.`,
    );
  }
  if (vinculo === 'equipe-original') {
    divergencias.push(
      `A equipe ${montagem.tripulacao} é original desta campanha.`,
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
      ['escola-canonica', 'equipe-original'].includes(vinculo)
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
