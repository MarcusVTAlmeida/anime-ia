import charactersData from './characters.json';
import islandsData from './islands.json';
import timelineData from './timeline.json';
import { criarEstadoInicial } from './worldState';
import { criarRng, gerarSeed } from '../../../engine/procedural';
import { obterGanchosArco } from '../../../engine/arcoInicial';

/**
 * Gerador procedural de aberturas de campanha.
 *
 * A seed é a única fonte de aleatoriedade. O mesmo conjunto de dados e a mesma
 * seed produzem exatamente o mesmo início, mesmo depois de fechar o app.
 */

const PERSONAGENS = Array.isArray(charactersData.personagens)
  ? charactersData.personagens
  : [];
const ILHAS = Array.isArray(islandsData.ilhas) ? islandsData.ilhas : [];
const PONTOS = Array.isArray(timelineData.pontos) ? timelineData.pontos : [];

const MARES_POR_PONTO = {
  'romance-dawn': ['East Blue', 'Calm Belt'],
  loguetown: ['East Blue', 'Grand Line'],
  marineford: ['Grand Line', 'Calm Belt'],
  wano: ['New World'],
};

const SITUACOES = [
  {
    id: 'navio',
    titulo: 'A bordo de um navio',
    aberturas: [
      'O convés range sob seus pés e o cheiro de sal e corda molhada preenche o ar. {local} aparece no horizonte, e a tripulação se prepara para atracar.',
      'Você acorda no beliche de um navio que não é seu, com o mar batendo forte contra o casco. Antes do próximo porto, alguém quer saber por que você está a bordo.',
      'A vigia grita de cima do mastro. O navio corta a neblina em direção a {local}, e uma resposta sua parece atrasar a manobra.',
    ],
    problemas: [
      'Há um passageiro escondido no porão e a tripulação quer descobrir quem o escondeu.',
      'Uma vela desconhecida segue o navio desde o amanhecer.',
      'A água doce está no fim e o próximo porto pode estar fechado.',
    ],
    objetivos: [
      'Descobrir quem está sabotando o navio antes de chegar a {local}.',
      'Provar seu valor à tripulação antes da próxima parada.',
      'Encontrar um jeito de entrar em {local} sem chamar atenção.',
    ],
    escolhas: [
      'Oferecer ajuda na manobra de atracação.',
      'Perguntar ao capitão o que ele realmente quer de você.',
      'Observar a vela desconhecida antes de agir.',
      'Procurar o passageiro escondido no porão.',
    ],
  },
  {
    id: 'ilha',
    titulo: 'Numa ilha',
    aberturas: [
      'A praia de {local} ainda guarda marcas de uma tempestade recente. Seus pertences estão espalhados na areia e alguém se aproxima devagar.',
      'Você chega a {local} com a maré baixa e a sensação de que está sendo observado desde o cais.',
      'As luzes de {local} acendem ao anoitecer. A ilha parece tranquila, mas as portas estão fechadas cedo demais.',
    ],
    problemas: [
      'Os moradores estão divididos sobre um acordo com piratas que ninguém quer admitir.',
      'Uma criança desapareceu perto do farol e as buscas oficiais não começaram.',
      'A água da ilha está salgada demais e alguém está desviando o suprimento.',
    ],
    objetivos: [
      'Descobrir o que os moradores escondem antes do próximo navio partir.',
      'Encontrar a criança e voltar com uma resposta clara.',
      'Chegar ao fundo do desvio de água sem provocar pânico.',
    ],
    escolhas: [
      'Conversar com os pescadores no cais.',
      'Seguir as pegadas para fora da vila.',
      'Procurar o líder local e exigir respostas.',
      'Observar quem se move quando as luzes se apagam.',
    ],
  },
  {
    id: 'porto',
    titulo: 'Num porto',
    aberturas: [
      'O cais de {local} cheira a peixe, pólvora e moeda velha. Três conversas diferentes param quando você passa.',
      'Você desembarca em {local} com a bolsa leve e a impressão de que alguém já sabe seu nome.',
      'A maré alta cobre metade das tábuas do porto de {local}. Um mensageiro procura alguém com a sua descrição.',
    ],
    problemas: [
      'Um carregamento lacrado desapareceu do cais e a guarda local quer um culpado rápido.',
      'O preço da travessia subiu de repente e os marinheiros falam em boicote.',
      'Um agente da Marinha está recrutando à força.',
    ],
    objetivos: [
      'Descobrir para onde foi o carregamento antes que a guarda feche o porto.',
      'Conseguir uma passagem sem vender o que lhe resta.',
      'Descobrir quem está por trás do recrutamento forçado.',
    ],
    escolhas: [
      'Perguntar ao mensageiro quem o enviou.',
      'Oferecer seus serviços em troca de informação.',
      'Vigiar os fundos do cais até alguém se mexer.',
      'Procurar o agente da Marinha antes que ele encontre você.',
    ],
  },
  {
    id: 'alto-mar',
    titulo: 'Em alto-mar',
    aberturas: [
      'Não há terra à vista. Apenas água escura, um mastro quebrado e o som de algo batendo sob o casco.',
      'A correnteza leva seu barco para longe de qualquer rota. O sol queima e a água doce está no fim.',
      'Uma onda grande muda a direção do vento. Quando o mar se acalma, há uma vela no horizonte que não estava ali antes.',
    ],
    problemas: [
      'O casco está cedendo e algo pesado está preso na rede.',
      'Um sinal de socorro chega de um barco à deriva que pode ser uma armadilha.',
      'A água doce acabou e a única rota conhecida passa por águas perigosas.',
    ],
    objetivos: [
      'Manter o barco à tona até encontrar terra ou ajuda.',
      'Descobrir se o barco à deriva é uma armadilha antes de se aproximar.',
      'Chegar à próxima ilha sem perder o rumo.',
    ],
    escolhas: [
      'Improvisar um remendo no casco.',
      'Responder ao sinal de socorro com cautela.',
      'Mudar o rumo para a correnteza mais calma.',
      'Esperar a noite para navegar pelas estrelas.',
    ],
  },
  {
    id: 'prisao',
    titulo: 'Numa prisão',
    aberturas: [
      'A cela de {local} é pequena, úmida e cheira a ferro. Do corredor vem o som de botas arrastando.',
      'Você acorda atrás das grades em {local} sem lembrar exatamente como chegou. Um guarda chama seu nome.',
      'A luz da tocha passa entre as barras. O prisioneiro da cela ao lado sussurra que a fuga começa esta noite.',
    ],
    problemas: [
      'Um guarda oferece liberdade em troca de uma informação que você não tem.',
      'O prisioneiro ao lado sabe demais e alguém quer silenciá-lo.',
      'A prisão está sendo transferida e ninguém sabe para onde.',
    ],
    objetivos: [
      'Sair da cela antes da transferência.',
      'Descobrir o que o prisioneiro ao lado sabe.',
      'Provar sua inocência ou encontrar uma saída antes do amanhecer.',
    ],
    escolhas: [
      'Ouvir a proposta do guarda até o fim.',
      'Conversar com o prisioneiro da cela ao lado.',
      'Examinar a fechadura quando a ronda passar.',
      'Provocar uma distração no corredor.',
    ],
  },
  {
    id: 'fuga',
    titulo: 'Em fuga',
    aberturas: [
      'Você corre por telhados e becos de {local} com a respiração curta e passos atrás de você.',
      'A poeira da estrada ainda sobe atrás de você. {local} fica para trás, mas alguém conhece seu rosto.',
      'A corda do barco já está solta quando as vozes chegam ao cais. Você tem uma chance de partir.',
    ],
    problemas: [
      'Quem está atrás de você conhece um segredo que precisa ser enterrado.',
      'O barco de fuga está com a vela comprometida.',
      'Um companheiro ficou para trás e a decisão pesa.',
    ],
    objetivos: [
      'Escapar de {local} sem entregar quem ajudou você.',
      'Descobrir quem ordenou a perseguição.',
      'Voltar para buscar quem ficou para trás sem cair numa armadilha.',
    ],
    escolhas: [
      'Sumir entre os becos e esperar a busca passar.',
      'Roubar um barco menor e sair pela costa.',
      'Voltar pelas sombras para descobrir quem ordenou a perseguição.',
      'Pedir ajuda a alguém que talvez ainda esteja do seu lado.',
    ],
  },
  {
    id: 'naufragio',
    titulo: 'Num naufrágio',
    aberturas: [
      'Você acorda entre tábuas quebradas e redes rasgadas. O mar devolveu apenas parte do que afundou.',
      'O casco do navio está aberto como uma ferida. A praia de {local} recebe os destroços e um sobrevivente chama por ajuda.',
      'A tempestade passou, mas o silêncio é pior. Há um baú preso nas pedras e pegadas que não são suas.',
    ],
    problemas: [
      'Um sobrevivente esconde o que realmente causou o naufrágio.',
      'O baú preso nas pedras pertence a alguém perigoso.',
      'A maré vai levar os suprimentos restantes antes do próximo amanhecer.',
    ],
    objetivos: [
      'Salvar o que ainda pode ser salvo antes da maré subir.',
      'Descobrir o que o sobrevivente esconde.',
      'Encontrar um caminho seguro para fora da costa.',
    ],
    escolhas: [
      'Ajudar o sobrevivente antes de fazer perguntas.',
      'Abrir o baú com cuidado.',
      'Procurar abrigo e suprimentos.',
      'Seguir as pegadas que não são suas.',
    ],
  },
  {
    id: 'viagem',
    titulo: 'Em viagem',
    aberturas: [
      'A estrada para {local} é longa e o mapa está mais velho do que parecia. Um viajante oferece companhia.',
      'Você atravessa {local} em uma caravana lenta, com o sol batendo no mesmo ângulo há horas.',
      'O cheiro de chuva no horizonte anuncia uma parada forçada. A próxima hospedagem fica em {local}.',
    ],
    problemas: [
      'A caravana está sendo seguida e ninguém quer admitir.',
      'O guia desapareceu na última curva da estrada.',
      'Uma ponte importante foi cortada e a rota alternativa passa por território hostil.',
    ],
    objetivos: [
      'Chegar a {local} com a caravana intacta.',
      'Descobrir quem está seguindo o grupo.',
      'Encontrar o guia antes que a noite caia.',
    ],
    escolhas: [
      'Conversar com o viajante que ofereceu companhia.',
      'Examinar as marcas na estrada.',
      'Acelerar o grupo antes da noite.',
      'Voltar para procurar o guia.',
    ],
  },
  {
    id: 'conflito',
    titulo: 'Num conflito',
    aberturas: [
      'O cais de {local} virou um ringue. Mesas quebradas, vozes altas e uma linha invisível entre os dois lados.',
      'A fumaça ainda sobe de uma barraca em {local}. Os moradores estão divididos e alguém quer que você escolha um lado.',
      'O confronto começa quando você chega: dois grupos, uma acusação e nenhuma testemunha disposta a falar.',
    ],
    problemas: [
      'Uma acusação de roubo pode virar guerra entre duas famílias locais.',
      'O líder de um dos grupos quer usar você como prova de força.',
      'A guarda local vai chegar em instantes e alguém precisa impedir o pior.',
    ],
    objetivos: [
      'Evitar que o confronto se espalhe pela ilha.',
      'Descobrir quem realmente começou o conflito.',
      'Sair de {local} sem levar a culpa.',
    ],
    escolhas: [
      'Colocar-se entre os dois grupos.',
      'Procurar a testemunha que ninguém quer ouvir.',
      'Aproveitar a confusão para descobrir quem mentiu.',
      'Oferecer uma solução antes que a guarda chegue.',
    ],
  },
  {
    id: 'outro',
    titulo: 'Uma situação incomum',
    aberturas: [
      'Você chega a {local} sem saber direito como. O lugar parece comum, mas os detalhes não fecham.',
      'A rotina de {local} segue normalmente ao seu redor, exceto por um detalhe que ninguém mais parece notar.',
      'Um estranho pede sua ajuda em {local} e some antes que você possa recusar.',
    ],
    problemas: [
      'Uma promessa antiga voltou para cobrar seu preço.',
      'Um objeto em sua posse não pertence a este lugar.',
      'Alguém está usando seu nome para abrir portas que deveriam estar fechadas.',
    ],
    objetivos: [
      'Descobrir por que você foi trazido a {local}.',
      'Resolver a promessa antes que ela cobre outra vida.',
      'Sair de {local} com uma resposta clara.',
    ],
    escolhas: [
      'Seguir a pessoa que acabou de sumir.',
      'Examinar o objeto que não deveria estar ali.',
      'Perguntar aos moradores quem usou seu nome.',
      'Esperar e observar o próximo erro do lugar.',
    ],
  },
];

const VINCULOS = {
  viajante: {
    titulo: 'Viajante independente',
    motivo: 'Você não tem tripulação fixa; vive de passagens, favores e oportunidades.',
  },
  'tripulacao-canônica': {
    titulo: 'Integrante de uma tripulação canônica',
    motivo: 'Você entrou nesta tripulação nesta linha alternativa.',
  },
  'tripulacao-original': {
    titulo: 'Integrante de uma tripulação original',
    motivo: 'Sua tripulação é original desta campanha; ela não existe no cânone.',
  },
  marinheiro: {
    titulo: 'Marinheiro da Marinha',
    motivo: 'Você serve à Marinha nesta linha alternativa.',
  },
  morador: {
    titulo: 'Habitante da ilha',
    motivo: 'Você conhece este lugar melhor do que a maioria dos forasteiros.',
  },
  outro: {
    titulo: 'Vínculo ainda em aberto',
    motivo: 'Seu passado neste lugar ainda está em aberto.',
  },
};

const VINCULOS_POR_SITUACAO = {
  navio: ['viajante', 'tripulacao-canônica', 'tripulacao-original', 'marinheiro'],
  ilha: ['morador', 'viajante', 'marinheiro'],
  porto: ['viajante', 'marinheiro', 'tripulacao-original', 'tripulacao-canônica'],
  'alto-mar': ['viajante', 'marinheiro', 'tripulacao-original', 'tripulacao-canônica'],
  prisao: ['viajante', 'marinheiro', 'tripulacao-original'],
  fuga: ['viajante', 'tripulacao-original', 'marinheiro'],
  naufragio: ['viajante', 'morador', 'tripulacao-original'],
  viagem: ['viajante', 'tripulacao-canônica', 'tripulacao-original', 'marinheiro'],
  conflito: ['viajante', 'marinheiro', 'tripulacao-canônica', 'tripulacao-original'],
  outro: ['viajante', 'morador'],
};

const MOTIVOS_ENTRADA = [
  'um resgate em alto-mar',
  'uma dívida antiga',
  'um acordo de navegação',
  'um favor a um amigo em comum',
  'uma fuga que terminou no mesmo navio',
  'um desafio perdido em uma aposta',
];

const TRIPULACOES_ORIGINAIS = [
  'Piratas da Maré Quebrada',
  'Companhia do Âncora Torta',
  'Bando do Vento Oco',
  'Tripulação do Corvo Salgado',
  'Piratas do Farol Apagado',
];

const ARMAS_INICIAIS = [
  'Sabre de aço gasto',
  'Katana sem bainha',
  'Florete de oficial',
  'Cutelo de abordagem',
  'Espada curta de caça',
  'Rapieira de convés',
  'Lança de abordagem',
  'Maça de ferro',
  'Martelo de carpinteiro reforçado',
  'Machado de arremesso',
  'Bastão de ferro',
  'Chicote de couro trançado',
  'Manoplas de ferro',
  'Tridente de pesca',
  'Pistola de pederneira',
  'Foice de convés',
];

// Raras: armas de nome originais da campanha, sempre danificadas/adormecidas
// para que restaurá-las ou despertá-las seja um arco de evolução do jogador.
const ARMAS_DE_NOME = [
  'Lâmina de nome "Vento de Sal" (rachada)',
  'Sabre de nome "Maré Partida" (sem fio)',
  'Katana de nome "Corvo Cinza" (trincada)',
  'Lança de nome "Farol Afogado" (empenada)',
  'Maça de nome "Quebra-Mar" (amassada)',
  'Pistola de nome "Último Porto" (travada)',
];

const PODERES_INICIAIS_PADRAO = {
  chanceFruta: 0.45,
  chanceHaki: 0.4,
  chanceHakiRei: 0.05,
  chanceArma: 0.35,
  chanceArmaDeNome: 0.03,
};

const RELACOES = {
  viajante: [
    '{npc} cruzou seu caminho há pouco e ainda está avaliando você.',
    'Você e {npc} dividiram uma travessia curta; não há confiança, mas há uma dívida pequena.',
  ],
  'tripulacao-canônica': [
    '{npc} já dividiu o convés com você e espera que você cumpra sua parte.',
    '{npc} foi quem intermediou sua entrada no grupo e observa cada passo seu.',
  ],
  'tripulacao-original': [
    'Você e {npc} navegam juntos desde {local} e existe uma história antiga entre vocês.',
    '{npc} confia em você o suficiente para dividir o convés, mas não para contar tudo.',
  ],
  marinheiro: [
    '{npc} é seu superior ou colega de patrulha e não confia totalmente em você.',
    '{npc} já cobriu uma falha sua em um relatório; isso criou uma dívida silenciosa.',
  ],
  morador: [
    '{npc} é um rosto conhecido de {local}; sabe mais sobre você do que admite.',
    'Você e {npc} cresceram no mesmo lugar, mas os caminhos de vocês se separaram.',
  ],
  outro: [
    '{npc} parece saber por que você está aqui, mas ainda não diz.',
  ],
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

const CHAVES_HAKI = ['observacao', 'armamento', 'rei'];

function normalizarPoderesIniciais(poderes = {}) {
  const haki = CHAVES_HAKI.reduce((saida, chave) => {
    const nivel = Number(poderes?.haki?.[chave]);
    saida[chave] = Number.isFinite(nivel)
      ? Math.min(5, Math.max(0, Math.round(nivel)))
      : 0;
    return saida;
  }, {});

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
  };
}

/**
 * Sorteia poderes de nascimento: fruta, Haki e/ou arma.
 * Não é obrigatório nascer com algum deles, mas também não é proibido — e as
 * combinações são permitidas (uma fruta não impede outra arma nem Haki). A
 * arma pode ser qualquer tipo (lâmina, maça, lança, pistola, chicote...). A
 * fruta sorteada só pode ser uma que esteja livre no ponto da timeline; quando
 * aplicada ao mundo, ela se torna exclusiva do jogador.
 */
function sortearPoderesIniciais({ universo, mundo, rng }) {
  const config = universo?.config?.poderesIniciais || {};
  const opcoes = { ...PODERES_INICIAIS_PADRAO, ...config };
  const frutas = universo?.knowledge?.getFrutas?.() || [];
  const poderes = { fruta: null, haki: {}, arma: null };

  const disponiveis = frutas.filter(fruta => {
    if (!fruta?.id || fruta.verificar === true) {
      return false;
    }
    const estado = mundo?.frutas?.[fruta.id];
    if (estado) {
      return estado.disponivel !== false;
    }
    return !fruta.usuarioAtualId;
  });

  if (disponiveis.length && rng() < Number(opcoes.chanceFruta || 0)) {
    const fruta = escolher(disponiveis, rng);
    if (fruta) {
      poderes.fruta = fruta.id;
    }
  }

  ['observacao', 'armamento'].forEach(tipo => {
    if (rng() < Number(opcoes.chanceHaki || 0)) {
      poderes.haki[tipo] = rng() < 0.25 ? 2 : 1;
    }
  });

  if (rng() < Number(opcoes.chanceHakiRei || 0)) {
    poderes.haki.rei = 1;
  }

  if (rng() < Number(opcoes.chanceArmaDeNome || 0)) {
    poderes.arma = escolher(ARMAS_DE_NOME, rng);
  } else if (rng() < Number(opcoes.chanceArma || 0)) {
    poderes.arma = escolher(ARMAS_INICIAIS, rng);
  }

  return normalizarPoderesIniciais(poderes);
}

function descreverPoderesIniciais(poderes, universo) {
  if (!poderes) {
    return '';
  }

  const partes = [];
  const fruta = poderes.fruta
    ? universo?.knowledge?.getFruta?.(poderes.fruta)
    : null;

  if (poderes.fruta) {
    partes.push(
      `já comeu a ${fruta?.nome || poderes.fruta} (fruta exclusiva dele)`,
    );
  }

  const rotulos = {
    observacao: 'Observação',
    armamento: 'Armamento',
    rei: 'Rei',
  };
  const hakis = CHAVES_HAKI.filter(chave => poderes.haki?.[chave] > 0).map(
    chave => `${rotulos[chave]} ${poderes.haki[chave]}`,
  );

  if (hakis.length) {
    partes.push(`despertou Haki de ${hakis.join(', ')}`);
  }

  if (poderes.arma) {
    partes.push(`carrega ${poderes.arma}`);
  }

  return partes.join('; ');
}

function preencher(template, valores) {
  return Object.keys(valores).reduce(
    (texto, chave) =>
      texto.split(`{${chave}}`).join(valores[chave] ?? ''),
    String(template || ''),
  );
}

function nomeDoLocal(local) {
  return local?.nome || local?.id || 'algum lugar do mar';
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
      : VINCULOS_POR_SITUACAO[situacao.id] || ['viajante'];
  return escolher(opcoes, rng);
}

function escolherLocal({ universo, ponto, vinculo, mundo, rng }) {
  const mares = MARES_POR_PONTO[ponto.id] || [];
  const canonicos = ILHAS.filter(
    ilha =>
      ilha.verificar !== true &&
      ilha.id !== 'laugh-tale' &&
      mares.includes(ilha.mar),
  );
  const originais = (Array.isArray(universo?.locais) ? universo.locais : [])
    .map(local => ({ ...local, original: true }));
  const todos = [...canonicos, ...originais];

  if (!todos.length) {
    return null;
  }

  if (vinculo === 'tripulacao-canônica') {
    const comTripulacao = todos.filter(local =>
      npcsCanonicosNoLocal(local.id, mundo).some(npc => npc.tripulacao),
    );
    if (comTripulacao.length) {
      return escolher(comTripulacao, rng);
    }
  }

  if (vinculo === 'marinheiro') {
    const comMarinha = todos.filter(local =>
      npcsCanonicosNoLocal(local.id, mundo).some(npc =>
        /marinha|marine/i.test(String(npc.tripulacao || '')),
      ),
    );
    if (comMarinha.length) {
      return escolher(comMarinha, rng);
    }
  }

  return escolher(todos, rng);
}

function montarNpcs({ universo, local, vinculo, mundo, rng }) {
  const canonicos = npcsCanonicosNoLocal(local.id, mundo);
  const originais = npcsOriginaisNoLocal(universo, local.id);
  const disponiveis = [...canonicos, ...originais];

  if (vinculo === 'tripulacao-canônica') {
    const comTripulacao = canonicos.filter(npc => npc.tripulacao);
    if (comTripulacao.length) {
      const base = escolher(comTripulacao, rng);
      const mesmaTripulacao = canonicos.filter(
        npc => npc.tripulacao === base.tripulacao,
      );
      return {
        tripulacao: base.tripulacao,
        tripulacaoCanonica: true,
        npcs: escolherDistintos(mesmaTripulacao, 1 + (rng() < 0.4 ? 1 : 0), rng),
      };
    }
    return { tripulacao: null, tripulacaoCanonica: false, npcs: [] };
  }

  if (vinculo === 'tripulacao-original') {
    return {
      tripulacao: escolher(TRIPULACOES_ORIGINAIS, rng),
      tripulacaoCanonica: false,
      npcs: rng() < 0.55 ? [] : escolherDistintos(originais, 1, rng),
    };
  }

  if (vinculo === 'marinheiro') {
    const marinheiros = canonicos.filter(npc =>
      /marinha|marine/i.test(String(npc.tripulacao || '')),
    );
    return {
      tripulacao: 'Marinha',
      tripulacaoCanonica: false,
      npcs: escolherDistintos(marinheiros, rng() < 0.6 ? 1 : 2, rng),
    };
  }

  if (vinculo === 'morador') {
    return {
      tripulacao: null,
      tripulacaoCanonica: false,
      npcs: rng() < 0.5 ? [] : escolherDistintos(originais, 1, rng),
    };
  }

  if (vinculo === 'viajante') {
    return {
      tripulacao: null,
      tripulacaoCanonica: false,
      npcs:
        rng() < 0.45
          ? []
          : escolherDistintos(disponiveis, 1 + (rng() < 0.3 ? 1 : 0), rng),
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
      tripulacao: npc.tripulacao || 'a tripulação',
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

  let vinculo = escolherVinculo(situacao, rng);
  let local = ponto
    ? escolherLocal({ universo, ponto, vinculo, mundo, rng })
    : null;

  if (!local) {
    const original = (universo?.locais || [])[0] || null;
    local = original
      ? { ...original, original: true }
      : { id: null, nome: 'alto-mar', original: false };
  }

  let montagem = montarNpcs({ universo, local, vinculo, mundo, rng });

  if (vinculo === 'tripulacao-canônica' && !montagem.tripulacao) {
    vinculo = 'viajante';
    montagem = montarNpcs({ universo, local, vinculo, mundo, rng });
  }

  const vinculoInfo = VINCULOS[vinculo] || VINCULOS.viajante;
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
    npc: montagem.npcs[0]?.nome || 'um desconhecido',
    tripulacao: montagem.tripulacao || 'sua tripulação',
    vinculo: vinculoInfo.titulo,
    motivo,
  };
  const problema = preencher(
    escolher(situacao.problemas, rng),
    valores,
  );
  const objetivo = preencher(
    escolher(situacao.objetivos, rng),
    valores,
  );
  const relacaoTexto = relacoes.length
    ? relacoes.map(relacao => relacao.relacao).join(' ')
    : 'Nenhum rosto importante se destaca ainda; o lugar e o problema são tudo o que você tem.';
  const aberturaTemplate = escolher(situacao.aberturas, rng);
  const abertura = preencher(
    `${aberturaTemplate}\n\n${relacaoTexto}\n\nO problema imediato é claro: ${problema} ${objetivo} O que você faz?`,
    valores,
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 4000);
  const escolhas = escolherDistintos(situacao.escolhas, 3, rng);
  const contexto = ponto
    ? `${ponto.nome}: ${ponto.contexto || ''}`
    : 'Contexto temporal não definido.';
  const divergencias = [
    `Ponto de partida alternativo: ${contexto}`,
    local.id !== ponto?.localInicial
      ? `O protagonista começa em ${localNome}, não no local canônico do ponto (${ponto?.localInicial || 'não definido'}).`
      : `O protagonista começa em ${localNome}, mas a situação e o vínculo são próprios desta campanha.`,
    `Vínculo definido nesta linha: ${vinculoInfo.titulo}${
      montagem.tripulacao ? ` (${montagem.tripulacao})` : ''
    }.`,
    'Apenas os NPCs listados estão confirmados na cena; outros membros e acontecimentos do cânone não são presumidos.',
    'Habilidades, frutas e Haki de NPCs seguem o estado do mundo no ponto escolhido; a biografia completa da base não é presumida.',
  ];

  if (vinculo === 'tripulacao-canônica') {
    divergencias.push(
      `A entrada do protagonista em ${montagem.tripulacao} é uma divergência desta linha alternativa: ${motivo}.`,
    );
  }
  if (vinculo === 'tripulacao-original') {
    divergencias.push(
      `A tripulação ${montagem.tripulacao} é original desta campanha.`,
    );
  }
  if (vinculo === 'marinheiro') {
    divergencias.push('O protagonista serve à Marinha nesta linha alternativa.');
  }

  const descricaoPoderes = descreverPoderesIniciais(
    poderesIniciais,
    universo,
  );
  if (descricaoPoderes) {
    divergencias.push(
      `Poderes iniciais desta linha: o protagonista ${descricaoPoderes}. Pode desenvolver esses poderes ao longo da história.`,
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
    vinculo,
    vinculoTitulo: vinculoInfo.titulo,
    motivoVinculo: `${
      vinculoInfo.motivo
    }${
      ['tripulacao-canônica', 'tripulacao-original', 'marinheiro'].includes(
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
