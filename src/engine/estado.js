import {
  calcularVidaMaxima,
  gerarId,
  limitar,
  calcularPontosDisponiveis,
} from './regras';
import { normalizarEventos } from './eventLog';

/**
 * Estado do personagem e da campanha.
 *
 * Regra de ouro: nenhum componente altera o estado diretamente. Toda mudança
 * passa por aplicarMudancas (personagem) ou atualizarCampanha (campanha), que
 * normalizam, limitam valores absurdos e devolvem avisos.
 */

const TURNOS_ARMAZENADOS = 10;
export const MAX_HISTORICO_ACOES = 50;
export const MAX_RESUMO_HISTORIA = 800;
export const MAX_DIARIO = 50;
export const MAX_OBJETIVO = 300;

export class ErroValidacao extends Error {
  constructor(mensagem, detalhes = []) {
    super(mensagem);
    this.name = 'ErroValidacao';
    this.detalhes = detalhes;
  }
}

export function obterRegrasUniverso(universo) {
  if (!universo || !universo.config) {
    throw new ErroValidacao('Universo não encontrado ou sem configuração.');
  }

  const config = universo.config;

  return {
    config,
    criacao: {
      pontosAtributos: 10,
      atributoMin: 3,
      atributoMax: 8,
      vidaBase: 30,
      vidaPorResistencia: 5,
      inventarioInicial: [],
      moedaInicial: 0,
      nomeMoeda: 'moedas',
      ...config.criacao,
    },
    limites: {
      vidaMaxima: 200,
      variacaoVidaPorTurno: 20,
      itensPorTurno: 3,
      itensMaximos: 20,
      tamanhoMaximoItem: 48,
      ...config.limites,
    },
    atributos: Array.isArray(config.atributos) ? config.atributos : [],
    estilos: Array.isArray(config.estilosDeLuta) ? config.estilosDeLuta : [],
    missoes: Array.isArray(config.missoesIniciais)
      ? config.missoesIniciais
      : [],
    cena: config.cenaInicial || {},
    locais: Array.isArray(universo.locais) ? universo.locais : [],
  };
}

function numeroInteiro(valor, padrao = 0) {
  const numero = Number(valor);
  if (!Number.isFinite(numero)) {
    return padrao;
  }
  return Math.round(numero);
}

function limparTexto(valor, maximo) {
  if (typeof valor !== 'string') {
    return '';
  }
  return valor.trim().slice(0, maximo);
}

function normalizarNome(nome) {
  const limpo = limparTexto(nome, 30).replace(/\s+/g, ' ');
  const erros = [];
  if (limpo.length < 2) {
    erros.push('O nome precisa ter pelo menos 2 caracteres.');
  }
  return { nome: limpo, erros };
}

function normalizarAtributos(atributos = {}, regras) {
  const erros = [];
  const normalizados = {};
  const { atributoMin, atributoMax, pontosAtributos } = regras.criacao;

  regras.atributos.forEach(({ chave, nome }) => {
    const bruto = atributos[chave];
    const numero = Number(bruto);

    if (bruto === undefined || bruto === null || !Number.isFinite(numero)) {
      erros.push(`Atributo ${nome || chave} ausente.`);
      normalizados[chave] = atributoMin;
      return;
    }

    if (!Number.isInteger(numero)) {
      erros.push(`Atributo ${nome || chave} precisa ser um número inteiro.`);
    }

    if (numero < atributoMin || numero > atributoMax) {
      erros.push(
        `Atributo ${
          nome || chave
        } deve ficar entre ${atributoMin} e ${atributoMax}.`,
      );
    }

    normalizados[chave] = limitar(Math.round(numero), atributoMin, atributoMax);
  });

  const pontosDisponiveis = calcularPontosDisponiveis(normalizados, {
    config: {
      criacao: { ...regras.criacao, atributoMin },
    },
  });

  if (pontosDisponiveis < 0) {
    erros.push(
      `Você distribuiu ${Math.abs(pontosDisponiveis)} ponto(s) além do limite.`,
    );
  }

  if (pontosAtributos < 0) {
    erros.push('A configuração de pontos do universo é inválida.');
  }

  return { atributos: normalizados, erros, pontosDisponiveis };
}

function normalizarInventario(itens, regras) {
  const vistos = new Set();
  const normalizados = [];

  if (!Array.isArray(itens)) {
    return normalizados;
  }

  itens.forEach(item => {
    if (typeof item !== 'string') {
      return;
    }
    const limpo = item.trim().slice(0, regras.limites.tamanhoMaximoItem);
    const chave = limpo.toLowerCase();
    if (!limpo || vistos.has(chave)) {
      return;
    }
    vistos.add(chave);
    normalizados.push(limpo);
  });

  return normalizados.slice(0, regras.limites.itensMaximos);
}

export function criarPersonagem(
  { nome, estiloLutaId, atributos } = {},
  universo,
  agora = Date.now(),
) {
  const regras = obterRegrasUniverso(universo);
  const { nome: nomeLimpo, erros: errosNome } = normalizarNome(nome);
  const estilo = regras.estilos.find(item => item.id === estiloLutaId);

  if (!estilo) {
    throw new ErroValidacao('Escolha um estilo de luta válido.', [
      'Estilo de luta desconhecido.',
    ]);
  }

  const { atributos: atributosNormalizados, erros: errosAtributos } =
    normalizarAtributos(atributos, regras);
  const erros = [...errosNome, ...errosAtributos];

  if (erros.length > 0) {
    throw new ErroValidacao('Não foi possível criar o personagem.', erros);
  }

  const vidaMaxima = calcularVidaMaxima(atributosNormalizados, universo);
  const inventarioInicial = [
    ...(estilo.armaInicial ? [estilo.armaInicial] : []),
    ...regras.criacao.inventarioInicial,
  ];
  const agoraIso = new Date(agora).toISOString();

  const personagem = {
    id: gerarId('per'),
    universoId: regras.config.id,
    nome: nomeLimpo,
    estiloLutaId: estilo.id,
    atributos: atributosNormalizados,
    vida: vidaMaxima,
    vidaMaxima,
    inventario: normalizarInventario(inventarioInicial, regras),
    moeda: Math.max(0, numeroInteiro(regras.criacao.moedaInicial)),
    nomeMoeda: String(regras.criacao.nomeMoeda || 'moedas'),
    nivel: 1,
    xp: 0,
    criadoEm: agoraIso,
    atualizadoEm: agoraIso,
  };

  const validacao = validarPersonagem(personagem, universo);

  if (!validacao.valido) {
    throw new ErroValidacao(
      'Não foi possível criar o personagem.',
      validacao.erros,
    );
  }

  return validacao.personagem;
}

export function validarPersonagem(personagem, universo) {
  const regras = obterRegrasUniverso(universo);
  const erros = [];

  if (!personagem || typeof personagem !== 'object') {
    return {
      valido: false,
      erros: ['Personagem inválido.'],
      personagem: null,
    };
  }

  if (typeof personagem.id !== 'string' || !personagem.id.trim()) {
    erros.push('Personagem sem identificador.');
  }

  const { nome } = normalizarNome(personagem.nome);
  if (nome.length < 2) {
    erros.push('O nome do personagem é inválido.');
  }

  const estilo = regras.estilos.find(
    item => item.id === personagem.estiloLutaId,
  );
  if (!estilo) {
    erros.push('Estilo de luta desconhecido.');
  }

  const { atributos, erros: errosAtributos } = normalizarAtributos(
    personagem.atributos,
    regras,
  );
  erros.push(...errosAtributos);

  const vidaMaximaEsperada = calcularVidaMaxima(atributos, universo);
  const vidaMaxima = limitar(
    numeroInteiro(personagem.vidaMaxima, vidaMaximaEsperada),
    1,
    regras.limites.vidaMaxima,
  );

  if (vidaMaxima !== personagem.vidaMaxima) {
    erros.push('A vida máxima não corresponde aos atributos do personagem.');
  }

  if (!Number.isFinite(Number(personagem.vida))) {
    erros.push('A vida do personagem é inválida.');
  }

  const vida = limitar(numeroInteiro(personagem.vida), 0, vidaMaxima);
  const inventario = normalizarInventario(personagem.inventario, regras);

  if (
    Array.isArray(personagem.inventario) &&
    inventario.length !== personagem.inventario.length
  ) {
    erros.push('O inventário contém itens inválidos ou duplicados.');
  }

  const normalizado = {
    ...personagem,
    universoId: personagem.universoId || regras.config.id,
    nome,
    estiloLutaId: estilo ? estilo.id : personagem.estiloLutaId,
    atributos,
    vida,
    vidaMaxima,
    inventario,
    moeda: Math.max(0, numeroInteiro(personagem.moeda)),
    nomeMoeda: String(
      personagem.nomeMoeda || regras.criacao.nomeMoeda || 'moedas',
    ),
    nivel: Math.max(1, numeroInteiro(personagem.nivel, 1)),
    xp: Math.max(0, numeroInteiro(personagem.xp)),
    criadoEm: personagem.criadoEm || new Date().toISOString(),
    atualizadoEm: personagem.atualizadoEm || new Date().toISOString(),
  };

  return {
    valido: erros.length === 0,
    erros,
    personagem: normalizado,
  };
}

/**
 * Única porta de entrada para mudanças no personagem.
 * Aceita apenas { vida, itens } e clampa qualquer exagero da IA.
 */
export function aplicarMudancas(
  personagem,
  mudancas = {},
  universo,
  agora = Date.now(),
) {
  const validacao = validarPersonagem(personagem, universo);

  if (!validacao.valido) {
    return {
      personagem,
      valido: false,
      avisos: validacao.erros,
      mudancasAplicadas: { vida: 0, itens: [] },
    };
  }

  const regras = obterRegrasUniverso(universo);
  const avisos = [];
  const novo = {
    ...validacao.personagem,
    atributos: { ...validacao.personagem.atributos },
    inventario: [...validacao.personagem.inventario],
  };

  const mudancasAplicadas = { vida: 0, itens: [] };

  if (mudancas && Object.prototype.hasOwnProperty.call(mudancas, 'vida')) {
    if (typeof mudancas.vida !== 'number' || !Number.isFinite(mudancas.vida)) {
      avisos.push('A mudança de vida foi ignorada: valor inválido.');
    } else {
      const limiteDelta = Math.max(
        0,
        Number(regras.limites.variacaoVidaPorTurno) || 0,
      );
      const deltaSeguro = limitar(
        Math.round(mudancas.vida),
        -limiteDelta,
        limiteDelta,
      );

      if (deltaSeguro !== Math.round(mudancas.vida)) {
        avisos.push(
          `A mudança de vida foi limitada a ${limiteDelta} por turno.`,
        );
      }

      const alvo = limitar(novo.vida + deltaSeguro, 0, novo.vidaMaxima);
      mudancasAplicadas.vida = alvo - novo.vida;
      novo.vida = alvo;
    }
  }

  if (mudancas && Object.prototype.hasOwnProperty.call(mudancas, 'itens')) {
    if (!Array.isArray(mudancas.itens)) {
      avisos.push('A lista de itens foi ignorada: formato inválido.');
    } else {
      const porTurno = Math.max(0, Number(regras.limites.itensPorTurno) || 0);
      const excedente = Math.max(0, mudancas.itens.length - porTurno);

      if (excedente > 0) {
        avisos.push(
          `Apenas ${porTurno} item(ns) podem ser recebidos por turno.`,
        );
      }

      mudancas.itens.slice(0, porTurno).forEach(itemBruto => {
        if (typeof itemBruto !== 'string') {
          avisos.push('Um item inválido foi ignorado.');
          return;
        }

        const item = itemBruto
          .trim()
          .slice(0, regras.limites.tamanhoMaximoItem);

        if (!item) {
          return;
        }

        const jaExiste = novo.inventario.some(
          existente => existente.toLowerCase() === item.toLowerCase(),
        );

        if (jaExiste) {
          return;
        }

        if (novo.inventario.length >= regras.limites.itensMaximos) {
          avisos.push('O inventário está cheio; um item foi descartado.');
          return;
        }

        novo.inventario.push(item);
        mudancasAplicadas.itens.push(item);
      });
    }
  }

  if (mudancas && mudancas.atributos) {
    avisos.push('Atributos não podem ser alterados pela narrativa.');
  }

  novo.atualizadoEm = new Date(agora).toISOString();

  return {
    personagem: novo,
    valido: true,
    avisos,
    mudancasAplicadas,
  };
}

export function criarMemoria() {
  return {
    turnos: [],
    resumo: '',
    totalTurnos: 0,
  };
}

export function normalizarMemoria(memoria) {
  const bruto = memoria && typeof memoria === 'object' ? memoria : {};
  const turnos = Array.isArray(bruto.turnos)
    ? bruto.turnos
        .slice(-TURNOS_ARMAZENADOS)
        .map((turno, indice) => ({
          numero: Math.max(1, numeroInteiro(turno?.numero, indice + 1)),
          acao: limparTexto(turno?.acao, 300),
          narrativa: limparTexto(turno?.narrativa, 1200),
          em: typeof turno?.em === 'string' ? turno.em : '',
        }))
        .filter(turno => turno.narrativa || turno.acao)
    : [];
  const ultimoNumero = turnos.length > 0 ? turnos[turnos.length - 1].numero : 0;

  return {
    turnos,
    resumo: limparTexto(bruto.resumo, 1200),
    totalTurnos: Math.max(
      numeroInteiro(bruto.totalTurnos),
      ultimoNumero,
      turnos.length,
    ),
  };
}

function normalizarHistoricoAcoes(historico) {
  if (!Array.isArray(historico)) {
    return [];
  }

  return historico
    .map(item => (typeof item === 'string' ? item : item?.acao))
    .map(item => limparTexto(item, 300))
    .filter(Boolean)
    .slice(-MAX_HISTORICO_ACOES);
}

function normalizarDiario(diario) {
  return normalizarEventos(diario).slice(-MAX_DIARIO);
}

export function criarCampanha({ universo, personagem, agora = Date.now() }) {
  const regras = obterRegrasUniverso(universo);
  const agoraIso = new Date(agora).toISOString();
  const cena = regras.cena;
  const localIdValido =
    cena.localId && regras.locais.some(local => local.id === cena.localId)
      ? cena.localId
      : regras.locais[0]?.id || null;

  const missoes = regras.missoes
    .slice(0, 30)
    .map(missao => ({
      id: String(missao.id),
      titulo: limparTexto(missao.titulo, 120),
      descricao: limparTexto(missao.descricao, 500),
      recompensa: limparTexto(missao.recompensa, 80),
      status: missao.status === 'concluida' ? 'concluida' : 'pendente',
    }))
    .filter(missao => missao.id && missao.titulo);

  const campanha = {
    id: gerarId('cam'),
    universoId: regras.config.id,
    personagemId: personagem.id,
    localAtual: localIdValido,
    narrativaAtual: limparTexto(
      cena.narrativa || regras.config.textos?.boasVindas,
      4000,
    ),
    escolhasAtuais: Array.isArray(cena.escolhas)
      ? cena.escolhas
          .slice(0, 4)
          .map(escolha => limparTexto(escolha, 160))
          .filter(Boolean)
      : [],
    missoes,
    memoria: criarMemoria(),
    diario: [],
    resumoDaHistoria: '',
    objetivoAtual:
      missoes.find(missao => missao.status !== 'concluida')?.titulo || '',
    proximoPasso: '',
    historicoAcoes: [],
    criadoEm: agoraIso,
    atualizadoEm: agoraIso,
  };

  const validacao = validarCampanha(campanha, universo);

  if (!validacao.valido) {
    throw new ErroValidacao(
      'Não foi possível criar a campanha.',
      validacao.erros,
    );
  }

  return validacao.campanha;
}

export function validarCampanha(campanha, universo) {
  const regras = obterRegrasUniverso(universo);
  const erros = [];

  if (!campanha || typeof campanha !== 'object') {
    return {
      valido: false,
      erros: ['Campanha inválida.'],
      campanha: null,
    };
  }

  if (typeof campanha.id !== 'string' || !campanha.id.trim()) {
    erros.push('Campanha sem identificador.');
  }

  if (
    typeof campanha.personagemId !== 'string' ||
    !campanha.personagemId.trim()
  ) {
    erros.push('Campanha sem personagem vinculado.');
  }

  const locaisValidos = new Set(regras.locais.map(local => local.id));
  const localAtual = locaisValidos.has(campanha.localAtual)
    ? campanha.localAtual
    : null;

  if (campanha.localAtual && !localAtual) {
    erros.push('Local atual desconhecido.');
  }

  const escolhas = Array.isArray(campanha.escolhasAtuais)
    ? campanha.escolhasAtuais
        .slice(0, 4)
        .map(escolha => limparTexto(escolha, 160))
        .filter(Boolean)
    : [];

  const missoes = Array.isArray(campanha.missoes)
    ? campanha.missoes
        .slice(0, 30)
        .map(missao => ({
          id: limparTexto(missao?.id, 80),
          titulo: limparTexto(missao?.titulo, 120),
          descricao: limparTexto(missao?.descricao, 500),
          recompensa: limparTexto(missao?.recompensa, 80),
          status: missao?.status === 'concluida' ? 'concluida' : 'pendente',
        }))
        .filter(missao => missao.id && missao.titulo)
    : [];

  return {
    valido: erros.length === 0,
    erros,
    campanha: {
      ...campanha,
      universoId: campanha.universoId || regras.config.id,
      localAtual,
      narrativaAtual: limparTexto(campanha.narrativaAtual, 4000),
      escolhasAtuais: escolhas,
      missoes,
      memoria: normalizarMemoria(campanha.memoria),
      diario: normalizarDiario(campanha.diario),
      resumoDaHistoria: limparTexto(
        campanha.resumoDaHistoria,
        MAX_RESUMO_HISTORIA,
      ),
      objetivoAtual: limparTexto(campanha.objetivoAtual, MAX_OBJETIVO),
      proximoPasso: limparTexto(campanha.proximoPasso, MAX_OBJETIVO),
      historicoAcoes: normalizarHistoricoAcoes(campanha.historicoAcoes),
      criadoEm: campanha.criadoEm || new Date().toISOString(),
      atualizadoEm: campanha.atualizadoEm || new Date().toISOString(),
    },
  };
}

/**
 * Única porta de entrada para mudanças na campanha.
 */
export function atualizarCampanha(
  campanha,
  alteracoes = {},
  universo,
  agora = Date.now(),
) {
  const base = validarCampanha(campanha, universo);

  if (!base.valido) {
    return {
      campanha,
      valido: false,
      avisos: base.erros,
    };
  }

  const regras = obterRegrasUniverso(universo);
  const avisos = [];
  const nova = { ...base.campanha };

  if (Object.prototype.hasOwnProperty.call(alteracoes, 'narrativaAtual')) {
    if (typeof alteracoes.narrativaAtual === 'string') {
      nova.narrativaAtual = limparTexto(alteracoes.narrativaAtual, 4000);
    } else {
      avisos.push('A narrativa recebida era inválida e foi ignorada.');
    }
  }

  if (Object.prototype.hasOwnProperty.call(alteracoes, 'escolhasAtuais')) {
    if (Array.isArray(alteracoes.escolhasAtuais)) {
      nova.escolhasAtuais = alteracoes.escolhasAtuais
        .slice(0, 4)
        .map(escolha => limparTexto(escolha, 160))
        .filter(Boolean);
    } else {
      avisos.push('As escolhas recebidas eram inválidas e foram ignoradas.');
    }
  }

  if (Object.prototype.hasOwnProperty.call(alteracoes, 'localAtual')) {
    const localValido = regras.locais.some(
      local => local.id === alteracoes.localAtual,
    );
    if (localValido) {
      nova.localAtual = alteracoes.localAtual;
    } else {
      avisos.push('O local informado não existe neste universo.');
    }
  }

  if (Object.prototype.hasOwnProperty.call(alteracoes, 'missoes')) {
    if (Array.isArray(alteracoes.missoes)) {
      nova.missoes = alteracoes.missoes;
    } else {
      avisos.push('A lista de missões recebida era inválida.');
    }
  }

  if (Object.prototype.hasOwnProperty.call(alteracoes, 'memoria')) {
    nova.memoria = normalizarMemoria(alteracoes.memoria);
  }

  if (Object.prototype.hasOwnProperty.call(alteracoes, 'diario')) {
    nova.diario = normalizarDiario(alteracoes.diario);
  }

  if (Object.prototype.hasOwnProperty.call(alteracoes, 'resumoDaHistoria')) {
    if (typeof alteracoes.resumoDaHistoria === 'string') {
      nova.resumoDaHistoria = limparTexto(
        alteracoes.resumoDaHistoria,
        MAX_RESUMO_HISTORIA,
      );
    } else {
      avisos.push('O resumo da história recebido era inválido.');
    }
  }

  if (Object.prototype.hasOwnProperty.call(alteracoes, 'objetivoAtual')) {
    if (typeof alteracoes.objetivoAtual === 'string') {
      nova.objetivoAtual = limparTexto(
        alteracoes.objetivoAtual,
        MAX_OBJETIVO,
      );
    } else {
      avisos.push('O objetivo atual recebido era inválido.');
    }
  }

  if (Object.prototype.hasOwnProperty.call(alteracoes, 'proximoPasso')) {
    if (typeof alteracoes.proximoPasso === 'string') {
      nova.proximoPasso = limparTexto(alteracoes.proximoPasso, MAX_OBJETIVO);
    } else {
      avisos.push('O próximo passo recebido era inválido.');
    }
  }

  if (Object.prototype.hasOwnProperty.call(alteracoes, 'historicoAcoes')) {
    if (Array.isArray(alteracoes.historicoAcoes)) {
      nova.historicoAcoes = normalizarHistoricoAcoes(
        alteracoes.historicoAcoes,
      );
    } else {
      avisos.push('O histórico de ações recebido era inválido.');
    }
  }

  nova.atualizadoEm = new Date(agora).toISOString();

  const validada = validarCampanha(nova, universo);

  return {
    campanha: validada.campanha,
    valido: validada.valido,
    avisos: [...avisos, ...validada.erros],
  };
}
