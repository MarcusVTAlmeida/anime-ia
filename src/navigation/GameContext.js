import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import { gerarTurno, obterConfigIA } from '../ai/aiClient';
import {
  atualizarResumoDaHistoria,
  registrarAcontecimentos,
  registrarTurno,
} from '../ai/memory';
import {
  montarPrompt,
  montarPromptAbertura,
  montarPromptEpilogo,
} from '../ai/promptBuilder';
import {
  MAX_DIARIO,
  MAX_HISTORICO_ACOES,
  MAX_HISTORICO_NARRATIVO,
  aplicarMudancas,
  aplicarPoderesIniciais,
  atualizarCampanha,
  concederRecompensa,
  criarCampanha,
  usarItemConsumivel,
  validarCampanha,
  validarPersonagem,
} from '../engine/estado';
import { concluirMissoes } from '../engine/missoes';
import { validarMundo } from '../engine/worldRules';
import {
  OBJETIVO_TURNOS_CRITICOS,
  infoLocalDoUniverso,
  localAtendeCondicaoLocal,
  normalizarEtapasObjetivo,
} from '../engine/objetivoCentral';
import {
  interpretarAcaoCombate,
  recompensaDoCombate,
} from '../engine/combate';
import { resolverAcaoCombateNoMundo } from '../engine/combateHistoria';
import { sugerirEventoProcedural } from '../engine/procedural';
import { eventoRepetido, normalizarEventos } from '../engine/eventLog';
import { obterIdiomaGlobal, traduzir, traduzirLivre } from '../i18n';
import { salvarEpilogoPendente } from '../services/firebaseSync';
import {
  enviarPontuacaoDesafio,
  registrarTurnoDaSemana,
} from '../services/rankingDesafio';
import { obterPerfil } from '../services/perfil';
import { registrarParticipacaoTemporada } from '../services/temporadaDesafio';
import { registrarDiaJogado } from '../services/sequencia';
import { registrarEvento } from '../services/telemetria';
import {
  appEmSegundoPlano,
  notificarHistoriaPronta,
} from '../services/notificacoesHistoria';
import {
  iniciarProgressoHistoria,
  pararProgressoHistoria,
} from '../services/progressoHistoria';
import {
  carregarCampanha,
  carregarPersonagem,
  removerPersonagem,
  salvarCampanha,
  salvarPersonagem,
} from '../services/gameStorage';
import { carregarMundo, removerMundo, salvarMundo } from '../services/worldStorage';
import { getUniverso } from '../universes';
import { obterTermosUniverso } from '../universes/termos';
import { obterTema } from '../ui/tema';

/**
 * Sessão de jogo compartilhada pelas abas História, Ficha e Missões.
 * O provider carrega personagem + campanha do storage, aplica o turno pelo
 * engine e persiste o resultado.
 */

const GameContext = createContext(null);

const NARRATIVA_SEGURA =
  'A cena se desfaz antes que algo contrário às leis deste mundo se firme. O mar devolve a decisão para as suas mãos, e a história segue sem que o impossível aconteça.';

function diarioDoMundo(mundo) {
  return normalizarEventos(mundo?.eventos).slice(-MAX_DIARIO);
}

function npcsProceduraisDoMundo(mundo) {
  return Object.entries(mundo?.personagens || {})
    .filter(
      ([, estado]) =>
        estado?.procedural === true || estado?.origem === 'procedural',
    )
    .map(([id, estado]) => ({
      id,
      nome: estado.nome || id,
      papel: estado.papel || 'personagem procedural',
      essencia: estado.essencia || '',
      procedural: true,
      origem: 'procedural',
      local: estado.local,
      estado,
    }));
}

function eventoPropostoPelaResposta(mundoAtual, resposta) {
  const mundo = resposta?.mundo;
  if (!mundo || typeof mundo !== 'object') {
    return null;
  }

  const resumo = typeof mundo.evento === 'string' ? mundo.evento.trim() : '';
  if (!resumo) {
    return null;
  }

  return {
    resumo,
    tipo: mundo.eventoTipo || 'outro',
    local: mundo.localAtual ?? mundoAtual?.jogador?.localAtual ?? null,
  };
}

function respostaRepeteUltimoEvento(mundoAtual, resposta, resultadoMundo) {
  const ultimo = normalizarEventos(mundoAtual?.eventos).slice(-1)[0];
  if (!ultimo) {
    return false;
  }

  const eventoValidado = resultadoMundo?.alteracoes?.eventoDetalhado;
  if (eventoValidado && eventoRepetido(ultimo, eventoValidado)) {
    return true;
  }

  const eventoBruto = eventoPropostoPelaResposta(mundoAtual, resposta);
  return eventoBruto ? eventoRepetido(ultimo, eventoBruto) : false;
}

function resultadoTemViolacaoGrave(resultado) {
  if (!resultado) {
    return false;
  }
  if (resultado.grave) {
    return true;
  }
  return (
    Array.isArray(resultado.violacoesGraves) &&
    resultado.violacoesGraves.length > 0
  );
}

function resultadoTemBloqueioLocal(resultado) {
  return Boolean(resultado?.alteracoes?.objetivoBloqueioLocal);
}

function descreverViolacoes(resultado) {
  if (Array.isArray(resultado?.violacoes)) {
    return resultado.violacoes
      .filter(violacao => violacao.grave)
      .map(violacao => `${violacao.regra}: ${violacao.motivo}`)
      .join(' | ');
  }
  if (Array.isArray(resultado?.violacoesGraves)) {
    return resultado.violacoesGraves.join(' | ');
  }
  return 'regra canônica violada.';
}

function mensagemDeErro(erro, padrao) {
  if (erro && typeof erro.message === 'string' && erro.message.trim()) {
    return erro.message;
  }
  return padrao;
}

function nomeDoNpc(universo, id) {
  const canonico = universo?.knowledge?.getNPC?.(id);
  const original = (universo?.npcs || []).find(npc => npc.id === id);
  return canonico?.nome || original?.nome || id;
}

function nomeDoNpcNaMemoria(universo, mundo, id) {
  return mundo?.personagens?.[id]?.nome || nomeDoNpc(universo, id);
}

function nomeDoLocal(universo, id) {
  if (!id) {
    return '';
  }
  const canonico = universo?.knowledge?.getIsland?.(id);
  const original = (universo?.locais || []).find(local => local.id === id);
  return canonico?.nome || original?.nome || id;
}

function nomeDaFruta(universo, id) {
  if (!id) {
    return '';
  }
  const canonica = universo?.knowledge?.getFruta?.(id);
  return canonica?.nome || id;
}

function construirEpilogoLocal({ universo, personagem, mundo, causa }) {
  const eventos = normalizarEventos(mundo?.eventos).slice(-5);
  const feitos = eventos
    .map(evento =>
      evento.resumo.length > 160
        ? `${evento.resumo.slice(0, 157)}...`
        : evento.resumo,
    )
    .filter(Boolean);
  const vinculos = [];

  Object.entries(mundo?.personagens || {}).forEach(([id, estado]) => {
    const memorias = Array.isArray(estado?.memorias)
      ? estado.memorias.filter(Boolean).slice(-2)
      : [];
    if (!memorias.length && !estado?.hostil && !estado?.aliado) {
      return;
    }
    const relacao = estado?.hostil
      ? 'hostil'
      : estado?.aliado
        ? 'aliado'
        : 'neutro';
    vinculos.push(
      `${nomeDoNpc(universo, id)} (${relacao})${
        memorias.length ? `: ${memorias.join(' / ')}` : ''
      }`,
    );
  });

  const vitoriaPorObjetivo = /^Objetivo concluído/i.test(String(causa || ''));
  const aberturaEpilogo = vitoriaPorObjetivo
    ? `A jornada de ${
        personagem?.nome || 'o protagonista'
      } cumpriu seu objetivo. ${causa ? `Registro: ${causa}.` : ''}`
    : `A jornada de ${personagem?.nome || 'o navegante'} terminou. ${
        causa ? `A causa registrada foi: ${causa}.` : ''
      }`;

  return [
    aberturaEpilogo,
    `Os registros da aventura guardam ${
      feitos.length
        ? feitos.join('; ')
        : 'passos que não chegaram a ser registrados em detalhe'
    }.`,
    `Os vínculos deixados pelo caminho ${
      vinculos.length
        ? `incluem ${vinculos.slice(0, 6).join('; ')}`
        : 'foram poucos, mas o mar guarda as marcas de quem passou'
    }.`,
    'A história continua, com outras jornadas, outras escolhas e outros protagonistas. O destino do cânone não termina aqui.',
  ].join('\n\n');
}

function prepararCampanhaPersistida(campanha, universo, personagem) {
  const validada = validarCampanha(campanha, universo);

  if (!validada.valido || !validada.campanha) {
    return campanha;
  }

  const normalizada = { ...validada.campanha };

  if (!normalizada.inicio) {
    const localId = normalizada.localAtual;
    const local =
      universo.knowledge?.getIsland?.(localId) ||
      (universo.locais || []).find(item => item.id === localId) ||
      null;
    const seed =
      normalizada.seed || `compat-${normalizada.id || personagem.id}`;

    normalizada.seed = seed;
    normalizada.inicio = {
      seed,
      geradoEm: normalizada.criadoEm || '',
      situacao: 'outro',
      situacaoTitulo: 'Campanha existente',
      contexto:
        'Campanha iniciada antes do gerador de inícios variáveis; a abertura original foi preservada.',
      pontoDaTimeline: null,
      localId,
      localNome: local?.nome || localId || '',
      localOriginal: true,
      vinculo: 'viajante',
      vinculoTitulo: 'Vínculo já estabelecido',
      motivoVinculo: '',
      tripulacao: null,
      tripulacaoCanonica: false,
      npcs: [],
      relacoes: [],
      problemaInicial: '',
      objetivoImediato: normalizada.objetivoAtual || '',
      primeiroPasso: normalizada.proximoPasso || '',
      divergencias: [
        'Campanha migrada sem rerrolar o início; a abertura original foi preservada.',
      ],
      abertura: normalizada.narrativaAtual || '',
      escolhas: normalizada.escolhasAtuais || [],
      personagemId: personagem.id,
    };
  } else if (!normalizada.seed || !normalizada.inicio.seed) {
    normalizada.seed =
      normalizada.inicio.seed ||
      normalizada.seed ||
      `compat-${normalizada.id || personagem.id}`;
    normalizada.inicio.seed = normalizada.seed;
  }

  if (!normalizada.objetivoCentral) {
    normalizada.objetivoCentral = universo.config.objetivoCentral || '';
  }

  if (
    !normalizada.segredos?.length &&
    universo.knowledge?.criarSegredosIniciais
  ) {
    normalizada.segredos = universo.knowledge.criarSegredosIniciais({
      personagemId: personagem.id,
      seed: `${personagem.id}|${normalizada.criadoEm || ''}|${
        universo.config.id
      }`,
    });
  }

  return normalizada;
}

function campanhaComEpilogo(campanha, texto, causa) {
  return {
    ...campanha,
    escolhasAtuais: [],
    epilogo: texto,
    causaMorte: causa || 'A jornada chegou ao fim.',
    encerradaEm: new Date().toISOString(),
  };
}

function iaRemotaDisponivel() {
  const config = obterConfigIA();
  const proxyUrl = String(config.proxyUrl || '').trim();

  return Boolean(
    config.modo === 'remoto' &&
      proxyUrl &&
      !/SEU-WORKER|SEU_DOMINIO|exemplo\.workers\.dev/i.test(proxyUrl),
  );
}

function inicioCampanhaDesafio(campanha) {
  return Boolean(campanha?.inicio?.desafio && campanha?.inicio?.semana);
}

// Todo turno marca o dia na chama. No Desafio semanal, cada turno concluído
// soma 1 ao total da conta (qualquer personagem/história) e reenvia a
// pontuação com o perfil público do usuário.
async function registrarTurnoNoRanking({ personagem, campanha, mundo }) {
  try {
    const resumo = await registrarDiaJogado();
    if (!inicioCampanhaDesafio(campanha)) {
      return;
    }
    const semana = resumo.semana;
    try {
      await registrarParticipacaoTemporada({ semana, personagem, campanha, mundo });
    } catch {
      // Registro local da temporada é opcional.
    }
    await registrarTurnoDaSemana(semana);
    const perfil = await obterPerfil();
    await enviarPontuacaoDesafio({
      semana,
      diasAtivos: resumo.diasNaSemana,
      perfil,
    });
  } catch {
    // O ranking é opcional e nunca bloqueia o turno.
  }
}

function limitarMudancasDaAbertura(mundoResposta) {
  if (!mundoResposta || typeof mundoResposta !== 'object') {
    return {};
  }

  return {
    ...mundoResposta,
    localAtual: null,
    frutaComida: null,
    haki: {},
    recompensa: null,
    segredoRevelado: null,
    pistas: Array.isArray(mundoResposta.pistas)
      ? mundoResposta.pistas.slice(0, 1)
      : [],
    eventoTipo: 'inicial',
    eventoOrigem: 'inicial',
    eventoCausaId: null,
    combate: null,
    missoesConcluidas: [],
    objetivoMarco: null,
    objetivoRetrocesso: false,
    objetivoConcluido: false,
  };
}

async function gerarTextoEpilogo({
  universo,
  universoId,
  personagem,
  campanha,
  mundo,
  causa,
}) {
  if (iaRemotaDisponivel()) {
    try {
      const perfil = inicioCampanhaDesafio(campanha) ? 'desafio' : 'normal';
      const promptEpilogo = montarPromptEpilogo({
        universo,
        personagem,
        campanha,
        mundo,
        causa,
        maximoConhecimento: perfil === 'desafio',
      });
      const respostaEpilogo = await gerarTurno({
        prompt: promptEpilogo,
        universoId,
        perfil,
        limites: universo.config.limites,
        contexto: {
          universo,
          personagem,
          memoria: campanha?.memoria,
          acao: 'epilogo',
          localAtual: mundo?.jogador?.localAtual,
          mundo,
          inicio: campanha?.inicio,
        },
      });

      if (!respostaEpilogo.aviso && respostaEpilogo.narrativa) {
        return respostaEpilogo.narrativa;
      }
    } catch {
      // Usa o epílogo local abaixo.
    }
  }

  return construirEpilogoLocal({
    universo,
    personagem,
    mundo,
    causa,
  });
}

/**
 * Gera a primeira cena com a base completa. Se qualquer etapa falhar, mantém
 * a abertura local já salva e marca a campanha para não repetir a tentativa.
 */
async function gerarAberturaComIA({
  universo,
  universoId,
  personagem,
  campanha,
  mundo,
}) {
  if (
    !iaRemotaDisponivel() ||
    campanha?.aberturaIA?.status !== 'pendente' ||
    (Number(campanha?.memoria?.totalTurnos) || 0) > 0 ||
    !mundo
  ) {
    return { personagem, campanha, mundo, aviso: null };
  }

  const opcoesMundo = {
    acao: 'abertura da campanha',
    locaisValidos: (universo.locais || []).map(local => local.id),
    locais: universo.locais || [],
    npcs: universo.npcs || [],
    personagem,
    universo,
    bloquearCombate: true,
    pistas: campanha.pistas || [],
    segredos: campanha.segredos || [],
    sugestaoProcedural: null,
  };

  const perfilAbertura = inicioCampanhaDesafio(campanha)
    ? 'desafio'
    : 'normal';
  const chamar = promptDoTurno =>
    gerarTurno({
      prompt: promptDoTurno,
      universoId,
      tarefa: 'abertura',
      perfil: perfilAbertura,
      limites: universo.config.limites,
      contexto: {
        universo,
        personagem,
        memoria: campanha.memoria,
        acao: 'abertura',
        localAtual: mundo?.jogador?.localAtual || campanha.localAtual,
        mundo,
        inicio: campanha.inicio,
      },
    });

  const finalizarComAberturaLocal = async aviso => {
    const idioma = obterIdiomaGlobal();
    let narrativaLocal =
      campanha?.inicio?.abertura || campanha.narrativaAtual || '';
    let escolhasLocais = campanha?.escolhasAtuais?.length
      ? campanha.escolhasAtuais
      : campanha?.inicio?.escolhas || [];
    // A abertura procedural é escrita em PT. Para quem usa EN/ES, o fallback
    // local usa a cena inicial traduzida do universo em vez de mostrar PT.
    if (idioma !== 'pt' && universo?.config?.cenaInicial?.narrativa) {
      const cena = universo.config.cenaInicial;
      const narrativaTraduzida = traduzirLivre(idioma, cena.narrativa);
      if (narrativaTraduzida) {
        narrativaLocal = narrativaTraduzida;
      }
      const escolhasTraduzidas = Array.isArray(cena.escolhas)
        ? cena.escolhas.map(escolha => traduzirLivre(idioma, escolha))
        : [];
      if (escolhasTraduzidas.length) {
        escolhasLocais = escolhasTraduzidas;
      }
    }
    const resultado = atualizarCampanha(
      campanha,
      {
        aberturaIA: {
          status: 'local',
          origem: 'local',
          geradaEm: new Date().toISOString(),
          narrativa: narrativaLocal,
          escolhas: escolhasLocais,
          aviso,
        },
      },
      universo,
    );
    const campanhaFinal = resultado.valido ? resultado.campanha : campanha;

    try {
      await salvarCampanha(campanhaFinal);
    } catch {
      // Mantém a sessão em memória mesmo se o espelho local falhar.
    }

    return {
      personagem,
      campanha: campanhaFinal,
      mundo,
      aviso,
      modelo: null,
    };
  };

  let prompt;
  try {
    prompt = montarPromptAbertura({
      universo,
      personagem,
      campanha,
      mundo,
      maximoConhecimento: perfilAbertura === 'desafio',
    });
  } catch (erro) {
    return finalizarComAberturaLocal(
      mensagemDeErro(erro, 'A abertura local foi mantida.'),
    );
  }

  let resposta;
  try {
    resposta = await chamar(prompt);
  } catch (erro) {
    return finalizarComAberturaLocal(
      mensagemDeErro(
        erro,
        'O narrador não respondeu; a abertura local foi mantida.',
      ),
    );
  }

  if (resposta.aviso === 'offline') {
    return finalizarComAberturaLocal(
      traduzir(obterIdiomaGlobal(), 'ia.offlineFallback'),
    );
  }

  if (resposta.aviso) {
    return finalizarComAberturaLocal(resposta.aviso);
  }

  let resultadoMundo = validarMundo(
    mundo,
    limitarMudancasDaAbertura(resposta.mundo),
    opcoesMundo,
  );

  if (resultadoTemViolacaoGrave(resultadoMundo)) {
    const promptCorrigido = `${prompt}\n\nCORREÇÃO OBRIGATÓRIA DA ABERTURA: a proposta anterior violou as regras abaixo. Refaça a cena sem repetir a violação e sem inventar personagens, ilhas ou frutas.\n${descreverViolacoes(
      resultadoMundo,
    )}`;

    try {
      const segundaResposta = await chamar(promptCorrigido);
      const segundoResultado = validarMundo(
        mundo,
        limitarMudancasDaAbertura(segundaResposta.mundo),
        opcoesMundo,
      );

      if (
        segundaResposta.aviso ||
        resultadoTemViolacaoGrave(segundoResultado)
      ) {
        return finalizarComAberturaLocal(
          'A abertura sugerida fugiu do cânone; a abertura local foi mantida.',
        );
      }

      resposta = segundaResposta;
      resultadoMundo = segundoResultado;
    } catch (erro) {
      return finalizarComAberturaLocal(
        mensagemDeErro(
          erro,
          'O narrador não respondeu; a abertura local foi mantida.',
        ),
      );
    }
  }

  // A abertura é narrativa: não concede itens, dano, fruta ou progressão.
  const aplicado = aplicarMudancas(
    personagem,
    { vida: 0, itens: [] },
    universo,
  );
  if (!aplicado.valido) {
    return finalizarComAberturaLocal(
      'A abertura proposta não passou na validação do personagem.',
    );
  }

  const mundoFinal = resultadoMundo.mundo || mundo;
  const diario = diarioDoMundo(mundoFinal);
  const pistasAbertura = [
    ...(Array.isArray(campanha.pistas) ? campanha.pistas : []),
    ...(resultadoMundo.alteracoes?.pistas || []),
  ];
  const resumoDaHistoria = atualizarResumoDaHistoria({
    resumoAtual: campanha.resumoDaHistoria,
    diario,
    historicoAcoes: campanha.historicoAcoes,
    totalTurnos: campanha.memoria?.totalTurnos || 0,
  });
  const campanhaAtualizada = atualizarCampanha(
    campanha,
    {
      narrativaAtual: resposta.narrativa,
      escolhasAtuais: resposta.escolhas,
      diario,
      pistas: pistasAbertura,
      resumoDaHistoria,
      objetivoAtual:
        resultadoMundo.alteracoes?.objetivoAtual || campanha.objetivoAtual,
      proximoPasso:
        resultadoMundo.alteracoes?.proximoPasso || campanha.proximoPasso,
      aberturaIA: {
        status: 'gerada',
        origem: 'ia',
        geradaEm: new Date().toISOString(),
        narrativa: resposta.narrativa,
        escolhas: resposta.escolhas,
        aviso: null,
      },
    },
    universo,
  );

  if (!campanhaAtualizada.valido) {
    return finalizarComAberturaLocal(
      'A abertura proposta não passou na validação da campanha.',
    );
  }

  try {
    await Promise.all([
      salvarPersonagem(aplicado.personagem),
      salvarCampanha(campanhaAtualizada.campanha),
      salvarMundo(universoId, personagem.id, mundoFinal),
    ]);
  } catch {
    // A abertura continua válida em memória; o próximo salvamento persiste.
  }

  return {
    personagem: aplicado.personagem,
    campanha: campanhaAtualizada.campanha,
    mundo: mundoFinal,
    aviso: null,
    modelo: resposta.modelo || null,
  };
}

export function GameProvider({ universoId, personagemId, children }) {
  const universo = useMemo(() => getUniverso(universoId), [universoId]);
  const tema = useMemo(() => obterTema(universo), [universo]);

  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState(null);
  const [personagem, setPersonagem] = useState(null);
  const [campanha, setCampanha] = useState(null);
  const [mundo, setMundo] = useState(null);
  const [pensando, setPensando] = useState(false);
  const [erroTurno, setErroTurno] = useState(null);
  const [semConexao, setSemConexao] = useState(false);
  const [salvandoMissoes, setSalvandoMissoes] = useState(false);
  const [preparandoAbertura, setPreparandoAbertura] = useState(false);
  const [modeloResposta, setModeloResposta] = useState(null);
  const [causaPendente, setCausaPendente] = useState(null);
  const [finalizando, setFinalizando] = useState(false);
  const turnoEmAndamento = useRef(false);

  useEffect(() => {
    let ativo = true;

    async function carregarSessao() {
      setCarregando(true);
      setErroCarga(null);

      try {
        if (!universo) {
          throw new Error('Universo não encontrado.');
        }
        if (!personagemId) {
          throw new Error('Nenhum personagem selecionado.');
        }

        const personagemSalvo = await carregarPersonagem(personagemId);
        if (!personagemSalvo) {
          throw new Error('Personagem não encontrado no armazenamento local.');
        }

        const campanhaCarregada = await carregarCampanha(personagemId);
        const mundoCarregado = await carregarMundo(universoId, personagemId);

        if (personagemSalvo.vida <= 0) {
          const causa =
            campanhaCarregada?.causaMorte ||
            (mundoCarregado?.combate?.inimigo?.nome
              ? `Derrota em combate contra ${mundoCarregado.combate.inimigo.nome}`
              : 'A jornada chegou ao fim.');

          if (campanhaCarregada?.epilogo) {
            await removerPersonagem(personagemSalvo.id);
            await removerMundo(universoId, personagemSalvo.id);
          }

          if (!ativo) {
            return;
          }

          const campanhaBase = campanhaCarregada
            ? prepararCampanhaPersistida(
                campanhaCarregada,
                universo,
                personagemSalvo,
              )
            : criarCampanha({ universo, personagem: personagemSalvo });
          const mundoNormalizado =
            mundoCarregado && universo.knowledge?.normalizarMundo
              ? universo.knowledge.normalizarMundo(mundoCarregado)
              : mundoCarregado;

          // A morte fica pendente até a escolha (reviver com anúncio ou aceitar o fim).
          setCausaPendente(causa);
          setPersonagem(personagemSalvo);
          setCampanha(campanhaBase);
          setMundo(mundoNormalizado || null);
          return;
        }

        let campanhaSalva = campanhaCarregada
          ? prepararCampanhaPersistida(
              campanhaCarregada,
              universo,
              personagemSalvo,
            )
          : null;

        if (
          campanhaSalva &&
          JSON.stringify(campanhaSalva) !== JSON.stringify(campanhaCarregada)
        ) {
          await salvarCampanha(campanhaSalva);
        }

        if (!campanhaSalva) {
          campanhaSalva = criarCampanha({
            universo,
            personagem: personagemSalvo,
          });
          await salvarCampanha(campanhaSalva);
        }

        let mundoSalvo = mundoCarregado;

        if (!mundoSalvo && universo.knowledge?.criarEstadoInicial) {
          const inicio = campanhaSalva.inicio || {};
          const agoraInicio =
            Date.parse(campanhaSalva.criadoEm || '') || Date.now();

          mundoSalvo = universo.knowledge.criarEstadoInicial(
            inicio.pontoDaTimeline || undefined,
            agoraInicio,
            {
              seed: inicio.seed || campanhaSalva.seed,
              nivelDivergencia: inicio.nivelDivergencia,
              poderesIniciais: inicio.poderesIniciais,
            },
          );

          if (mundoSalvo && inicio.localId) {
            mundoSalvo.jogador.localAtual = inicio.localId;
          }

          if (mundoSalvo) {
            await salvarMundo(universoId, personagemId, mundoSalvo);
          }
        } else if (mundoSalvo && universo.knowledge?.normalizarMundo) {
          const antes = JSON.stringify(mundoSalvo);
          mundoSalvo = universo.knowledge.normalizarMundo(mundoSalvo);
          if (mundoSalvo && JSON.stringify(mundoSalvo) !== antes) {
            await salvarMundo(universoId, personagemId, mundoSalvo);
          }
        }

        let personagemFinal = personagemSalvo;
        let campanhaFinal = campanhaSalva;
        let mundoFinal = mundoSalvo;

        if (personagemFinal) {
          const poderesIniciais = campanhaSalva?.inicio?.poderesIniciais;
          const preparado = aplicarPoderesIniciais(
            personagemFinal,
            poderesIniciais,
            universo,
          );

          if (
            JSON.stringify(preparado.personagem) !==
            JSON.stringify(personagemFinal)
          ) {
            personagemFinal = preparado.personagem;
            try {
              await salvarPersonagem(personagemFinal);
            } catch {
              // O personagem normalizado segue válido em memória.
            }
          }
        }

        if (
          campanhaFinal?.aberturaIA?.status === 'pendente' &&
          (Number(campanhaFinal?.memoria?.totalTurnos) || 0) === 0 &&
          iaRemotaDisponivel()
        ) {
          if (ativo) {
            setPreparandoAbertura(true);
          }
          iniciarProgressoHistoria({
            tipo: 'abertura',
            idioma: obterIdiomaGlobal(),
          });

          let abertura = null;
          try {
            abertura = await gerarAberturaComIA({
              universo,
              universoId,
              personagem: personagemFinal,
              campanha: campanhaFinal,
              mundo: mundoFinal,
            });
            personagemFinal = abertura.personagem;
            campanhaFinal = abertura.campanha;
            mundoFinal = abertura.mundo;

            if (ativo && abertura.modelo) {
              setModeloResposta(abertura.modelo);
            }
          } finally {
            pararProgressoHistoria();
            if (ativo) {
              setPreparandoAbertura(false);
            }
          }
          if (ativo && abertura && appEmSegundoPlano(AppState.currentState)) {
            notificarHistoriaPronta({
              tipo: 'abertura',
              nome: abertura.personagem?.nome || personagemFinal?.nome,
              idioma: obterIdiomaGlobal(),
            }).catch(() => {});
          }
        }

        if (!ativo) {
          return;
        }

        setPersonagem(personagemFinal);
        setCampanha(campanhaFinal);
        setMundo(mundoFinal || null);
      } catch (erro) {
        if (ativo) {
          setErroCarga(
            mensagemDeErro(erro, 'Não foi possível carregar a campanha.'),
          );
        }
      } finally {
        if (ativo) {
          setCarregando(false);
        }
      }
    }

    carregarSessao();

    return () => {
      ativo = false;
    };
  }, [universo, universoId, personagemId]);

  const executarTurnoBase = useCallback(
    async (acaoBruta, opcoes = {}) => {
      const acao = String(acaoBruta || '').trim();

      if (!universo || !personagem || !campanha) {
        setErroTurno('A sessão ainda não está pronta.');
        return { ok: false };
      }
      if (campanha.epilogo) {
        setErroTurno(
          'A jornada deste personagem terminou. Comece uma nova história.',
        );
        return { ok: false };
      }
      if (personagem.vida <= 0) {
        setErroTurno(
          'Você caiu. Escolha continuar com um anúncio ou aceitar o fim.',
        );
        return { ok: false };
      }
      if (pensando || turnoEmAndamento.current) {
        return { ok: false };
      }
      if (!acao) {
        setErroTurno('Escreva uma ação antes de enviar.');
        return { ok: false };
      }
      if (acao.length > 300) {
        setErroTurno('A ação deve ter no máximo 300 caracteres.');
        return { ok: false };
      }

      turnoEmAndamento.current = true;
      setPensando(true);
      setErroTurno(null);

      async function resolverCombateDoTurno(mundoAtual, acaoTexto, tipoForcado) {
        const idiomaAtual = obterIdiomaGlobal();
        const tipo = interpretarAcaoCombate(acaoTexto, tipoForcado);
        const nomeInimigoInicial =
          mundoAtual?.combate?.inimigo?.nome || 'Inimigo';
        const textoNormalizado = String(acaoTexto || '').trim().toLowerCase();
        const acaoExibida =
          tipoForcado || ['atacar', 'defender', 'fugir'].includes(textoNormalizado)
            ? traduzir(idiomaAtual, `combate.${tipo}`)
            : acaoTexto;

        const resolucao = resolverAcaoCombateNoMundo({
          mundo: mundoAtual,
          personagem,
          acao: tipo,
          universo,
          resumos: {
            vitoria: traduzir(idiomaAtual, 'combate.eventVictory', {
              nome: nomeInimigoInicial,
            }),
            fuga: traduzir(idiomaAtual, 'combate.eventFlee', {
              nome: nomeInimigoInicial,
            }),
            derrota: traduzir(idiomaAtual, 'combate.eventDefeat', {
              nome: nomeInimigoInicial,
            }),
          },
          memoriaDerrotado: traduzir(idiomaAtual, 'combate.npcDefeated'),
        });

        const mundoFinal = resolucao.mundo;
        let personagemFinal = resolucao.personagem;
        const resultadoFinal = resolucao.resultado || null;
        const nomeInimigoFinal =
          mundoFinal?.combate?.inimigo?.nome || nomeInimigoInicial;
        const escolhas = resultadoFinal
          ? [
              traduzir(idiomaAtual, 'combate.continue'),
              traduzir(idiomaAtual, 'combate.observe'),
            ]
          : [
              traduzir(idiomaAtual, 'combate.attack'),
              traduzir(idiomaAtual, 'combate.defend'),
              traduzir(idiomaAtual, 'combate.flee'),
            ];

        let narrativa = (resolucao.eventos || [])
          .map(linha => traduzirLivre(idiomaAtual, linha))
          .join('\n');
        const avisos = [];
        let recompensa = null;

        const progresso = concederRecompensa(
          personagemFinal,
          { xp: 10 },
          universo,
        );
        if (progresso.alterado) {
          personagemFinal = progresso.personagem;
        }
        let subiuNivel = progresso.subiuNivel;

        if (resultadoFinal === 'vitoria') {
          const bonus = recompensaDoCombate(resultadoFinal, resolucao.combate);
          const progressoBonus = concederRecompensa(
            personagemFinal,
            bonus,
            universo,
          );
          if (progressoBonus.alterado) {
            personagemFinal = progressoBonus.personagem;
          }
          subiuNivel = subiuNivel || progressoBonus.subiuNivel;
          recompensa = {
            xp: 10 + bonus.xp,
            moeda: bonus.moeda,
            subiuNivel,
          };
          if (narrativa) {
            narrativa = `${narrativa}\n\n${traduzir(
              idiomaAtual,
              'combate.reward',
              {
                xp: bonus.xp,
                moeda: bonus.moeda,
                moedaNome:
                  personagemFinal.nomeMoeda ||
                  universo?.config?.criacao?.nomeMoeda ||
                  '',
              },
            )}`;
          }
        }

        const novaMemoria = registrarTurno(campanha.memoria, {
          acao: acaoExibida,
          narrativa,
        });
        const nomesPersonagens = {};
        if (mundoFinal?.combate?.inimigo?.id) {
          nomesPersonagens[mundoFinal.combate.inimigo.id] = nomeInimigoFinal;
        }
        const memoriaDoTurno = registrarAcontecimentos(novaMemoria, {
          acao: acaoExibida,
          evento: resolucao.eventoFinal,
          alteracoes: null,
          personagens: mundoFinal?.personagens || {},
          nomesPersonagens,
          nomeLocal: nomeDoLocal(universo, mundoFinal?.jogador?.localAtual),
        });
        const diario = diarioDoMundo(mundoFinal);
        const historicoAcoes = [
          ...(Array.isArray(campanha.historicoAcoes)
            ? campanha.historicoAcoes
            : []),
          acaoExibida,
        ].slice(-MAX_HISTORICO_ACOES);
        const resumoDaHistoria = atualizarResumoDaHistoria({
          resumoAtual: campanha.resumoDaHistoria,
          diario,
          historicoAcoes,
          totalTurnos: memoriaDoTurno.totalTurnos,
        });
        const historicoNarrativo = [
          ...(Array.isArray(campanha.historicoNarrativo)
            ? campanha.historicoNarrativo
            : []),
          {
            numero: memoriaDoTurno.totalTurnos,
            acao: acaoExibida,
            narrativa,
            escolhas,
            em: new Date().toISOString(),
          },
        ].slice(-MAX_HISTORICO_NARRATIVO);

        const campanhaAtualizada = atualizarCampanha(
          campanha,
          {
            narrativaAtual: narrativa,
            escolhasAtuais: escolhas,
            memoria: memoriaDoTurno,
            diario,
            resumoDaHistoria,
            historicoAcoes,
            historicoNarrativo,
          },
          universo,
        );
        if (!campanhaAtualizada.valido) {
          throw new Error(
            'O turno de combate não passou na validação do motor.',
          );
        }

        const morreu =
          personagemFinal.vida <= 0 || resultadoFinal === 'derrota';

        registrarTurnoNoRanking({
          personagem: personagemFinal,
          campanha: campanhaAtualizada.campanha,
          mundo: mundoFinal,
        }).catch(() => {});

        if (morreu) {
          const causa = `Derrota em combate contra ${nomeInimigoFinal}`;
          await Promise.all([
            salvarPersonagem(personagemFinal),
            salvarCampanha(campanhaAtualizada.campanha),
            mundoFinal
              ? salvarMundo(universoId, personagemFinal.id, mundoFinal)
              : Promise.resolve(),
          ]);
          setCausaPendente(causa);
          setPersonagem(personagemFinal);
          setCampanha(campanhaAtualizada.campanha);
          setMundo(mundoFinal);

          return {
            ok: true,
            narrativa,
            escolhas: [],
            combate: mundoFinal?.combate || null,
            recompensa,
            mortePendente: true,
            aviso: null,
            avisos,
          };
        }

        await Promise.all([
          salvarPersonagem(personagemFinal),
          salvarCampanha(campanhaAtualizada.campanha),
          mundoFinal
            ? salvarMundo(universoId, personagemFinal.id, mundoFinal)
            : Promise.resolve(),
        ]);
        setPersonagem(personagemFinal);
        setCampanha(campanhaAtualizada.campanha);
        if (mundoFinal) {
          setMundo(mundoFinal);
        }

        registrarEvento('turn_completed', {
          universoId,
          turno: campanhaAtualizada.campanha?.memoria?.totalTurnos || 0,
          combate: true,
        });

        return {
          ok: true,
          narrativa,
          escolhas,
          combate: mundoFinal?.combate || null,
          recompensa,
          aviso: null,
          avisos,
        };
      }

      if (mundo?.combate?.ativo) {
        try {
          return await resolverCombateDoTurno(mundo, acao, opcoes?.combate);
        } catch (erro) {
          const mensagem = mensagemDeErro(
            erro,
            'Não foi possível resolver o turno de combate; tente novamente.',
          );
          setErroTurno(mensagem);
          return { ok: false, aviso: mensagem };
        } finally {
          turnoEmAndamento.current = false;
          setPensando(false);
        }
      }

      try {
        const mundoAtual = mundo;
        const sugestaoProcedural = sugerirEventoProcedural({
          universo,
          mundo: mundoAtual,
          acao,
          turno: Number(campanha.memoria?.totalTurnos || 0) + 1,
        });
        const perfilTurno = inicioCampanhaDesafio(campanha)
          ? 'desafio'
          : 'normal';
        const prompt = montarPrompt({
          universo,
          personagem,
          memoria: campanha.memoria,
          acao,
          localAtual: campanha.localAtual,
          missoes: campanha.missoes,
          mundo: mundoAtual,
          campanha,
          sugestaoProcedural,
          maximoConhecimento: perfilTurno === 'desafio',
        });

        const chamarIA = async promptDoTurno => {
          const respostaTurno = await gerarTurno({
            prompt: promptDoTurno,
            universoId,
            perfil: perfilTurno,
            limites: universo.config.limites,
            contexto: {
              universo,
              personagem,
              memoria: campanha.memoria,
              acao,
              localAtual: campanha.localAtual,
              mundo: mundoAtual,
              inicio: campanha.inicio,
              sugestaoProcedural,
            },
          });
          const offline = Boolean(respostaTurno.fallbackOffline);
          setSemConexao(offline);
          if (respostaTurno.aviso === 'offline') {
            return {
              ...respostaTurno,
              aviso: traduzir(obterIdiomaGlobal(), 'ia.offlineFallback'),
            };
          }
          if (respostaTurno.aviso === 'conta') {
            return {
              ...respostaTurno,
              aviso: traduzir(obterIdiomaGlobal(), 'ia.guestFallback'),
            };
          }
          return respostaTurno;
        };

        const opcoesMundo = {
          acao,
          locaisValidos: (universo.locais || []).map(local => local.id),
          locais: universo.locais || [],
          npcs: [
            ...(universo.npcs || []),
            ...npcsProceduraisDoMundo(mundoAtual),
          ],
          personagem,
          universo,
          inicio: campanha.inicio,
          localInicial: campanha.inicio?.localId || null,
          pistas: campanha.pistas || [],
          segredos: campanha.segredos || [],
          objetivoCriativo: campanha.objetivoCriativo || '',
          progressoObjetivo: {
            etapa: campanha.objetivoEtapa,
            turnosSemAvanco: campanha.objetivoTurnosSemAvanco,
            ultimoMarco: campanha.objetivoUltimoMarco,
          },
          sugestaoProcedural,
        };

        const validarRespostaDoMundo = respostaIA => {
          if (!mundoAtual || !respostaIA.mundo) {
            return {
              mundo: mundoAtual,
              grave: false,
              aplicado: {},
              avisos: [],
              violacoes: [],
            };
          }
          return validarMundo(mundoAtual, respostaIA.mundo, opcoesMundo);
        };

        let resposta = await chamarIA(prompt);
        let resultadoMundo = validarRespostaDoMundo(resposta);
        let mundoFinal = resultadoMundo.mundo;
        const avisosMundo = [...(resultadoMundo.avisos || [])];

        if (resultadoTemViolacaoGrave(resultadoMundo)) {
          const regrasVioladas = descreverViolacoes(resultadoMundo);

          const promptCorrigido = `${prompt}\n\nCORREÇÃO OBRIGATÓRIA DO CÂNONE: a proposta anterior violou as regras abaixo. Refaça o turno sem repetir a violação e sem inventar personagens, ilhas ou frutas.\n${regrasVioladas}`;

          const segundaResposta = await chamarIA(promptCorrigido);
          const segundoResultado = validarRespostaDoMundo(segundaResposta);

          if (resultadoTemViolacaoGrave(segundoResultado)) {
            resposta = {
              ...segundaResposta,
              narrativa: NARRATIVA_SEGURA,
            };
            mundoFinal = mundoAtual;
            resultadoMundo = {
              mundo: mundoAtual,
              alteracoes: {},
              avisos: [],
              violacoesGraves: [],
            };
            avisosMundo.push(
              'Uma mudança fora do cânone foi sugerida; o mundo foi mantido e uma narrativa segura foi exibida.',
            );
          } else {
            resposta = segundaResposta;
            resultadoMundo = segundoResultado;
            mundoFinal = segundoResultado.mundo;
            avisosMundo.push(...(segundoResultado.avisos || []));
          }
        }

        const etapasObjetivo = campanha.modoCriativo
          ? []
          : normalizarEtapasObjetivo(universo);
        const etapaObjetivoAtual = Number(campanha.objetivoEtapa) || 0;
        const turnosObjetivo = Number(campanha.objetivoTurnosSemAvanco) || 0;
        const naEtapaFinalObjetivo =
          etapasObjetivo.length > 0 &&
          etapaObjetivoAtual === etapasObjetivo.length - 1;
        const etapaFinalObjetivo = naEtapaFinalObjetivo
          ? etapasObjetivo[etapasObjetivo.length - 1]
          : null;
        const localInicialObjetivo = campanha.inicio?.localId || null;

        let tentouCorrecaoLocal = false;
        if (resultadoTemBloqueioLocal(resultadoMundo) && !resposta.aviso) {
          tentouCorrecaoLocal = true;
          const bloqueio =
            resultadoMundo.alteracoes.objetivoBloqueioLocal;
          const etapaBloqueada =
            etapasObjetivo[bloqueio.etapa] || etapaFinalObjetivo;
          const tituloBloqueado =
            etapaBloqueada?.titulo || 'etapa atual';
          const promptLocal = `${prompt}\n\nCORREÇÃO OBRIGATÓRIA DO OBJETIVO (local): a etapa atual "${tituloBloqueado}" exige outro local (${bloqueio.descricao}), mas o protagonista está em ${bloqueio.localNome}. Reescreva o turno SEM marcar "mundo.objetivoMarco" nem "mundo.objetivoConcluido": mostre na cena e nas escolhas que é preciso viajar para cumprir a etapa (avise antes, ofereça uma escolha explícita de viajar ou desenvolva a preparação no local atual). Se a ação do jogador já for viajar para esse destino, narre a viagem e a chegada em cena; só então, se a etapa for realmente cumprida ali, marque o marco.`;
          try {
            const respostaLocal = await chamarIA(promptLocal);
            const resultadoLocal = validarRespostaDoMundo(respostaLocal);
            if (
              respostaLocal &&
              !respostaLocal.aviso &&
              !resultadoTemViolacaoGrave(resultadoLocal) &&
              !resultadoTemBloqueioLocal(resultadoLocal)
            ) {
              resposta = respostaLocal;
              resultadoMundo = resultadoLocal;
              mundoFinal = resultadoLocal.mundo;
              avisosMundo.push(...(resultadoLocal.avisos || []));
              avisosMundo.push(
                'O objetivo não podia avançar neste local; o narrador conduziu a cena para a viagem.',
              );
            }
          } catch {
            // Mantém o turno original se a correção de local falhar.
          }
        }

        const localFinalAposCorrecao = infoLocalDoUniverso(
          universo,
          mundoFinal?.jogador?.localAtual || campanha.localAtual,
        );
        const etapaFinalPermitida = localAtendeCondicaoLocal(
          etapaFinalObjetivo?.condicaoLocal,
          localFinalAposCorrecao,
          localInicialObjetivo,
        );
        if (
          naEtapaFinalObjetivo &&
          turnosObjetivo + 1 >= OBJETIVO_TURNOS_CRITICOS &&
          !resultadoMundo.alteracoes?.progressoObjetivo?.avancou &&
          (etapaFinalPermitida || !tentouCorrecaoLocal)
        ) {
          const etapaFinal = etapaFinalObjetivo;
          const requisitoFinal = etapaFinal.requisitoConclusao?.descricao
            ? ` Para concluir, o evento e "objetivoMarco" devem mostrar em cena: ${etapaFinal.requisitoConclusao.descricao}.`
            : '';
          const promptClimax = etapaFinalPermitida
            ? `${prompt}\n\nCORREÇÃO OBRIGATÓRIA DO OBJETIVO (o jogador está há ${turnosObjetivo + 1} turnos na etapa final "${etapaFinal.titulo}" sem avanço): a resposta anterior ignorou o aviso CRÍTICO e continuou uma subtrama menor. Reescreva o turno para que a ficção convirja e cumpra a etapa final AGORA: ${etapaFinal.descricao}${requisitoFinal} Você tem autorização para resumir um intervalo de tempo (dias, semanas, meses ou anos) em uma frase, se necessário, sem pedir nova confirmação ao jogador. Se a ação do jogador não for claramente contrária ao objetivo, faça o desfecho acontecer neste turno (a nomeação, conquista, chegada ou proclamação ocorre) e mostre o momento decisivo em cena, com o antagonista/obstáculo frente a frente, diálogo e consequência — sem resumir o clímax em burocracia; narre as consequências e preencha "mundo.objetivoMarco" e "mundo.objetivoConcluido": true com um "mundo.evento" concreto. Se a ação do jogador for claramente contrária, mostre o custo e inclua nas "escolhas" uma opção direta e decisiva para cumprir a etapa no próximo turno.`
            : `${prompt}\n\nCORREÇÃO OBRIGATÓRIA DO OBJETIVO (local): o jogador está há ${turnosObjetivo + 1} turnos na etapa final "${etapaFinal.titulo}" sem avanço, mas essa etapa exige outro local (${etapaFinal.condicaoLocal?.descricao || 'outro local'}), e o protagonista está em ${localFinalAposCorrecao?.nome || localFinalAposCorrecao?.id || campanha.localAtual}. NÃO conclua a etapa aqui: resuma a preparação e faça a ficção convergir para a viagem — mostre o caminho ou destino e ofereça uma escolha explícita de viajar; se a ação do jogador já for viajar para lá, narre a viagem e a chegada em cena. Não marque "mundo.objetivoMarco" nem "mundo.objetivoConcluido" se o protagonista não chegar ao local exigido neste turno.`;
          let respostaClimax = null;
          try {
            respostaClimax = await chamarIA(promptClimax);
          } catch {
            respostaClimax = null;
          }
          if (respostaClimax) {
            const resultadoClimax = validarRespostaDoMundo(respostaClimax);
            if (
              !respostaClimax.aviso &&
              !resultadoTemViolacaoGrave(resultadoClimax) &&
              !resultadoTemBloqueioLocal(resultadoClimax)
            ) {
              resposta = respostaClimax;
              resultadoMundo = resultadoClimax;
              mundoFinal = resultadoClimax.mundo;
              avisosMundo.push(...(resultadoClimax.avisos || []));
              avisosMundo.push(
                'O caminho do objetivo estava parado; o narrador foi conduzido ao clímax da etapa final.',
              );
            }
          }
        }

        if (respostaRepeteUltimoEvento(mundoAtual, resposta, resultadoMundo)) {
          const promptAvanco = `${prompt}\n\nAVANÇO OBRIGATÓRIO: a resposta anterior repetiu o último evento do diário. Não repita cenas, locais ou eventos já ocorridos. Avance a trama com uma nova informação, consequência, mudança de local, novo encontro ou conflito. Não reinicie a história nem retorne ao ponto de partida.`;

          const respostaAvanco = await chamarIA(promptAvanco);
          const resultadoAvanco = validarRespostaDoMundo(respostaAvanco);

          if (
            !resultadoTemViolacaoGrave(resultadoAvanco) &&
            !resultadoTemBloqueioLocal(resultadoAvanco)
          ) {
            resposta = respostaAvanco;
            resultadoMundo = resultadoAvanco;
            mundoFinal = resultadoAvanco.mundo;
            avisosMundo.push(...(resultadoAvanco.avisos || []));
            avisosMundo.push(
              'O último evento se repetiu; foi pedido um avanço da trama.',
            );
          } else {
            avisosMundo.push(
              'A tentativa de avanço violou o cânone; o turno original foi mantido.',
            );
          }
        }

        // Ritmo e variedade: se a cena repetir o mesmo tipo de evento, pede
        // uma virada ao narrador antes de aceitar — sem forçar troca de local.
        const localAntesRitmo =
          mundoAtual?.jogador?.localAtual || campanha.localAtual;
        const localDepoisRitmo =
          mundoFinal?.jogador?.localAtual || localAntesRitmo;
        const avancouObjetivoRitmo = Boolean(
          resultadoMundo.alteracoes?.progressoObjetivo?.avancou,
        );
        const combateAgoraRitmo =
          Boolean(resultadoMundo.alteracoes?.combateIniciado) ||
          Boolean(mundoFinal?.combate?.ativo);
        const mudouLocalRitmo =
          String(localDepoisRitmo) !== String(localAntesRitmo);
        const tiposRecentesRitmo = (
          Array.isArray(campanha.diario) ? campanha.diario : []
        )
          .slice(-3)
          .map(evento => evento?.tipo)
          .filter(Boolean);
        const tipoAtualRitmo =
          resultadoMundo.alteracoes?.eventoDetalhado?.tipo || null;
        const repetiuTipoRitmo =
          Boolean(tipoAtualRitmo) &&
          tipoAtualRitmo !== 'combate' &&
          tiposRecentesRitmo.length >= 3 &&
          tiposRecentesRitmo.every(tipo => tipo === tipoAtualRitmo);
        const cenaParadaRitmo =
          !avancouObjetivoRitmo &&
          !combateAgoraRitmo &&
          !mudouLocalRitmo &&
          repetiuTipoRitmo;
        if (cenaParadaRitmo && !resposta.aviso) {
          const motivoRitmo = `Os últimos turnos repetiram cenas do tipo "${tipoAtualRitmo}"`;
          const promptRitmo = `${prompt}\n\nVIRADA DE CENA (ritmo): ${motivoRitmo}. Reescreva este turno com uma virada concreta dentro do contexto: o antagonista age, uma pista ou convite chega, ou o protagonista avança o objetivo com um evento concreto; só mude o local se a história pedir e se a ação do jogador ou a narrativa mostrar a viagem e a chegada — nunca teletransporte o protagonista nem ignore a ação escolhida. Ofereça escolhas com métodos diferentes (ação direta/movimento, custo social/astúcia, risco) e não repita negociação/investigação no mesmo lugar. Respeite o local exigido pela etapa atual do objetivo: não conclua a etapa em local que não permite, mostrando em vez disso a viagem ou a preparação.`;
          try {
            const respostaRitmo = await chamarIA(promptRitmo);
            const resultadoRitmo = validarRespostaDoMundo(respostaRitmo);
            if (
              respostaRitmo &&
              !respostaRitmo.aviso &&
              !resultadoTemViolacaoGrave(resultadoRitmo) &&
              !resultadoTemBloqueioLocal(resultadoRitmo)
            ) {
              resposta = respostaRitmo;
              resultadoMundo = resultadoRitmo;
              mundoFinal = resultadoRitmo.mundo;
              avisosMundo.push(...(resultadoRitmo.avisos || []));
              avisosMundo.push(
                'O ritmo estava parado; o narrador conduziu a cena a um novo rumo.',
              );
            }
          } catch {
            // Mantém o turno original se a correção de ritmo falhar.
          }
        }

        if (resposta.modelo) {
          setModeloResposta(resposta.modelo);
        }

        const idiomaAtual = obterIdiomaGlobal();
        const combateIniciado =
          resultadoMundo.alteracoes?.combateIniciado || null;
        let narrativaTurno = resposta.narrativa;
        let escolhasTurno = resposta.escolhas;
        if (combateIniciado && mundoFinal?.combate?.ativo) {
          const linhaInicio = Array.isArray(mundoFinal.combate.log)
            ? mundoFinal.combate.log[0]
            : '';
          if (linhaInicio) {
            narrativaTurno = `${narrativaTurno}\n\n${traduzirLivre(
              idiomaAtual,
              linhaInicio,
            )}`;
          }
          escolhasTurno = [
            traduzir(idiomaAtual, 'combate.attack'),
            traduzir(idiomaAtual, 'combate.defend'),
            traduzir(idiomaAtual, 'combate.flee'),
          ];
        }

        const aplicado = aplicarMudancas(
          personagem,
          resposta.mudancas,
          universo,
        );

        if (aplicado.valido) {
          const progresso = concederRecompensa(
            aplicado.personagem,
            { xp: 10 },
            universo,
          );
          if (progresso.alterado) {
            aplicado.personagem = progresso.personagem;
          }
        }

        const missoesAutomaticas = aplicado.valido
          ? concluirMissoes({
              campanha,
              personagem: aplicado.personagem,
              ids: resposta.mundo?.missoesConcluidas || [],
              universo,
            })
          : {
              alterado: false,
              campanha,
              personagem: aplicado.personagem,
              concluidas: [],
              subiuNivel: false,
              recompensa: null,
            };
        if (missoesAutomaticas.alterado) {
          aplicado.personagem = missoesAutomaticas.personagem;
        }

        const novaMemoria = registrarTurno(campanha.memoria, {
          acao,
          narrativa: narrativaTurno,
        });
        const nomesPersonagens = {};
        (resultadoMundo.alteracoes?.npcs || []).forEach(item => {
          if (item?.id) {
            nomesPersonagens[item.id] = nomeDoNpcNaMemoria(
              universo,
              mundoFinal,
              item.id,
            );
          }
        });
        const segredoReveladoId =
          resultadoMundo.alteracoes?.segredoRevelado || null;
        const segredoTitulo = segredoReveladoId
          ? (campanha.segredos || []).find(
              segredo => segredo.id === segredoReveladoId,
            )?.titulo || ''
          : '';
        const memoriaDoTurno = registrarAcontecimentos(novaMemoria, {
          acao,
          evento: resultadoMundo.alteracoes?.eventoDetalhado || null,
          alteracoes: resultadoMundo.alteracoes || null,
          personagens: mundoFinal?.personagens || {},
          nomesPersonagens,
          nomeLocal: nomeDoLocal(universo, mundoFinal?.jogador?.localAtual),
          frutaNome: nomeDaFruta(universo, mundoFinal?.jogador?.fruta),
          segredoTitulo,
          termos: obterTermosUniverso(universo),
        });
        const diario = diarioDoMundo(mundoFinal);
        const historicoAcoes = [
          ...(Array.isArray(campanha.historicoAcoes)
            ? campanha.historicoAcoes
            : []),
          acao,
        ].slice(-MAX_HISTORICO_ACOES);
        const resumoDaHistoria = atualizarResumoDaHistoria({
          resumoAtual: campanha.resumoDaHistoria,
          diario,
          historicoAcoes,
          totalTurnos: memoriaDoTurno.totalTurnos,
        });
        const pistas = [
          ...(Array.isArray(campanha.pistas) ? campanha.pistas : []),
          ...(resultadoMundo.alteracoes?.pistas || []),
        ];
        const segredoRevelado =
          resultadoMundo.alteracoes?.segredoRevelado || null;
        const segredos = (
          Array.isArray(campanha.segredos) ? campanha.segredos : []
        ).map(segredo =>
          segredo.id === segredoRevelado
            ? { ...segredo, revelado: true }
            : segredo,
        );
        const objetivoAtual =
          resultadoMundo.alteracoes?.objetivoAtual ||
          campanha.objetivoAtual ||
          '';
        const proximoPasso =
          resultadoMundo.alteracoes?.proximoPasso ||
          campanha.proximoPasso ||
          '';
        const historicoNarrativo = [
          ...(Array.isArray(campanha.historicoNarrativo)
            ? campanha.historicoNarrativo
            : []),
          {
            numero: memoriaDoTurno.totalTurnos,
            acao,
            narrativa: narrativaTurno,
            escolhas: escolhasTurno,
            em: new Date().toISOString(),
          },
        ].slice(-MAX_HISTORICO_NARRATIVO);

        const localDoMundo = mundoFinal?.jogador?.localAtual;
        const localValidoNoUniverso =
          localDoMundo &&
          ((universo.locais || []).some(local => local.id === localDoMundo) ||
            Boolean(universo.knowledge?.getIsland?.(localDoMundo)));

        const campanhaAtualizada = atualizarCampanha(
          campanha,
          {
            narrativaAtual: narrativaTurno,
            escolhasAtuais: escolhasTurno,
            memoria: memoriaDoTurno,
            diario,
            resumoDaHistoria,
            objetivoAtual,
            proximoPasso,
            pistas,
            segredos,
            historicoAcoes,
            historicoNarrativo,
            ...(resultadoMundo.alteracoes?.progressoObjetivo
              ? {
                  objetivoEtapa:
                    resultadoMundo.alteracoes.progressoObjetivo.etapa,
                  objetivoTurnosSemAvanco:
                    resultadoMundo.alteracoes.progressoObjetivo.turnosSemAvanco,
                  objetivoUltimoMarco:
                    resultadoMundo.alteracoes.progressoObjetivo.ultimoMarco,
                }
              : {}),
            ...(missoesAutomaticas.alterado
              ? { missoes: missoesAutomaticas.campanha.missoes }
              : {}),
            ...(localValidoNoUniverso ? { localAtual: localDoMundo } : {}),
          },
          universo,
        );

        if (!aplicado.valido || !campanhaAtualizada.valido) {
          throw new Error('O turno gerado não passou na validação do motor.');
        }

        const morreu = aplicado.personagem.vida <= 0;
        const objetivoConcluido = Boolean(
          resultadoMundo.alteracoes?.objetivoConcluido,
        );

        if (resposta.aviso) {
          setErroTurno(resposta.aviso);
        }

        if (!morreu && objetivoConcluido) {
          const objetivoVencido = campanha.modoCriativo
            ? campanha.objetivoCriativo
            : campanha.objetivoCentral;
          const causaObjetivo = `Objetivo concluído: ${objetivoVencido}`;
          const epilogoGerado = await gerarTextoEpilogo({
            universo,
            universoId,
            personagem: aplicado.personagem,
            campanha: campanhaAtualizada.campanha,
            mundo: mundoFinal,
            causa: causaObjetivo,
          });
          // O clímax jogado neste turno aparece antes do epílogo: a cena
          // decisiva do jogador não fica escondida atrás do resumo final.
          const cenaFinal = String(narrativaTurno || '').trim();
          const textoEpilogo =
            cenaFinal && !String(epilogoGerado || '').includes(cenaFinal)
              ? `${cenaFinal}\n\n${epilogoGerado}`.trim()
              : epilogoGerado;
          const campanhaEncerrada = campanhaComEpilogo(
            campanhaAtualizada.campanha,
            textoEpilogo,
            causaObjetivo,
          );
          const comObjetivo = atualizarCampanha(
            campanhaEncerrada,
            { objetivoConcluido: true },
            universo,
          );
          const campanhaFinal = comObjetivo.valido
            ? comObjetivo.campanha
            : campanhaEncerrada;
          const salvamentos = [
            salvarPersonagem(aplicado.personagem),
            salvarCampanha(campanhaFinal),
          ];

          if (mundoFinal) {
            salvamentos.push(
              salvarMundo(universoId, personagem.id, mundoFinal),
            );
          }

          await Promise.all(salvamentos);
          setPersonagem(aplicado.personagem);
          setCampanha(campanhaFinal);
          if (mundoFinal) {
            setMundo(mundoFinal);
          }

          return {
            ok: true,
            narrativa: textoEpilogo,
            escolhas: [],
            aviso: resposta.aviso || null,
            avisos: [
              ...(resposta.aviso ? [resposta.aviso] : []),
              ...aplicado.avisos,
              ...campanhaAtualizada.avisos,
              ...avisosMundo,
              'Objetivo da campanha concluído. A história foi encerrada.',
            ],
          };
        }

        if (!morreu) {
          const salvamentos = [
            salvarPersonagem(aplicado.personagem),
            salvarCampanha(campanhaAtualizada.campanha),
          ];

          if (mundoFinal) {
            salvamentos.push(
              salvarMundo(universoId, personagem.id, mundoFinal),
            );
          }

          await Promise.all(salvamentos);

          setPersonagem(aplicado.personagem);
          setCampanha(campanhaAtualizada.campanha);
          if (mundoFinal) {
            setMundo(mundoFinal);
          }

          registrarEvento('turn_completed', {
            universoId,
            turno: campanhaAtualizada.campanha?.memoria?.totalTurnos || 0,
          });

          registrarTurnoNoRanking({
            personagem: aplicado.personagem,
            campanha: campanhaAtualizada.campanha,
            mundo: mundoFinal,
          }).catch(() => {});

          return {
            ok: true,
            narrativa: narrativaTurno,
            escolhas: escolhasTurno,
            combate: mundoFinal?.combate || null,
            missoesConcluidas: missoesAutomaticas.concluidas,
            recompensaMissoes: missoesAutomaticas.recompensa,
            subiuNivelMissoes: missoesAutomaticas.subiuNivel,
            aviso: resposta.aviso || null,
            avisos: [
              ...(resposta.aviso ? [resposta.aviso] : []),
              ...aplicado.avisos,
              ...campanhaAtualizada.avisos,
              ...avisosMundo,
            ],
          };
        }

        const causa = `Ação final: ${acao}`;
        registrarTurnoNoRanking({
          personagem: aplicado.personagem,
          campanha: campanhaAtualizada.campanha,
          mundo: mundoFinal,
        }).catch(() => {});

        const salvamentosMorte = [
          salvarPersonagem(aplicado.personagem),
          salvarCampanha(campanhaAtualizada.campanha),
        ];
        if (mundoFinal) {
          salvamentosMorte.push(
            salvarMundo(universoId, personagem.id, mundoFinal),
          );
        }
        await Promise.all(salvamentosMorte);

        setCausaPendente(causa);
        setPersonagem(aplicado.personagem);
        setCampanha(campanhaAtualizada.campanha);
        if (mundoFinal) {
          setMundo(mundoFinal);
        }

        return {
          ok: true,
          narrativa: narrativaTurno,
          escolhas: [],
          combate: mundoFinal?.combate || null,
          mortePendente: true,
          aviso: resposta.aviso || null,
          avisos: [
            ...(resposta.aviso ? [resposta.aviso] : []),
            ...aplicado.avisos,
            ...campanhaAtualizada.avisos,
            ...avisosMundo,
          ],
        };
      } catch (erro) {
        const mensagem = mensagemDeErro(
          erro,
          'O narrador não respondeu. Nenhuma mudança foi feita; tente novamente.',
        );

        setErroTurno(mensagem);
        return { ok: false, aviso: mensagem };
      } finally {
        turnoEmAndamento.current = false;
        setPensando(false);
      }
    },
    [universo, universoId, personagem, campanha, mundo, pensando],
  );

  // Quando o jogador minimiza o app durante um turno, avisa no sistema assim
  // que a nova cena fica pronta (o turno é salvo normalmente pelo provider).
  const executarTurno = useCallback(
    async (acaoBruta, opcoes = {}) => {
      // O serviço de primeiro plano mantém a geração viva se o app for
      // minimizado; sem ele o sistema cancela a requisição em andamento.
      iniciarProgressoHistoria({
        tipo: 'turno',
        idioma: obterIdiomaGlobal(),
      });
      let resultado;
      try {
        resultado = await executarTurnoBase(acaoBruta, opcoes);
      } finally {
        pararProgressoHistoria();
      }
      if (resultado?.ok && appEmSegundoPlano(AppState.currentState)) {
        notificarHistoriaPronta({
          tipo: 'turno',
          nome: personagem?.nome,
          idioma: obterIdiomaGlobal(),
        }).catch(() => {});
      }
      return resultado;
    },
    [executarTurnoBase, personagem],
  );

  const mortePendente = Boolean(
    personagem && campanha && !campanha.epilogo && personagem.vida <= 0,
  );

  const aceitarFim = useCallback(async () => {
    if (
      !universo ||
      !personagem ||
      !campanha ||
      campanha.epilogo ||
      personagem.vida > 0
    ) {
      return { ok: false };
    }
    setFinalizando(true);
    try {
      const causa = causaPendente || 'A jornada chegou ao fim.';
      const textoEpilogo = await gerarTextoEpilogo({
        universo,
        universoId,
        personagem,
        campanha,
        mundo,
        causa,
      });
      await salvarEpilogoPendente({
        universoId,
        personagemId: personagem.id,
        personagemNome: personagem.nome,
        causaMorte: causa,
        texto: textoEpilogo,
        criadoEm: new Date().toISOString(),
      });
      await removerPersonagem(personagem.id);
      await removerMundo(universoId, personagem.id);

      const campanhaFinal = campanhaComEpilogo(campanha, textoEpilogo, causa);
      setCampanha(campanhaFinal);
      setCausaPendente(null);
      return { ok: true, narrativa: textoEpilogo };
    } catch (erro) {
      const mensagem = mensagemDeErro(
        erro,
        'Não foi possível encerrar a história agora. Tente novamente.',
      );
      setErroTurno(mensagem);
      return { ok: false, aviso: mensagem };
    } finally {
      setFinalizando(false);
    }
  }, [universo, universoId, personagem, campanha, mundo, causaPendente]);

  const reviverComAnuncio = useCallback(async () => {
    if (
      !universo ||
      !personagem ||
      !campanha ||
      campanha.epilogo ||
      personagem.vida > 0
    ) {
      return { ok: false };
    }
    const vidaMaxima = Math.max(1, Number(personagem.vidaMaxima) || 1);
    const vidaNova = Math.max(1, Math.ceil(vidaMaxima / 2));
    const personagemRevivido = {
      ...personagem,
      vida: Math.min(vidaMaxima, Math.max(personagem.vida, vidaNova)),
    };
    const combate = mundo?.combate;
    const retomarCombate = Boolean(
      combate &&
        combate.inimigo &&
        !combate.ativo &&
        combate.resultado === 'derrota',
    );
    const mundoRevivido = mundo
      ? {
          ...mundo,
          ...(retomarCombate
            ? {
                combate: {
                  ...combate,
                  ativo: true,
                  resultado: null,
                  respiroUsado: true,
                },
              }
            : {}),
        }
      : null;
    const avisoRevive =
      'Você se recusa a cair. O fôlego volta aos poucos; a jornada continua.';
    const campanhaRevivida = {
      ...campanha,
      narrativaAtual: campanha.narrativaAtual
        ? `${campanha.narrativaAtual}\n\n${avisoRevive}`
        : avisoRevive,
    };

    try {
      await Promise.all([
        salvarPersonagem(personagemRevivido),
        salvarCampanha(campanhaRevivida),
        mundoRevivido
          ? salvarMundo(universoId, personagemRevivido.id, mundoRevivido)
          : Promise.resolve(),
      ]);
    } catch {
      return { ok: false };
    }

    setPersonagem(personagemRevivido);
    setCampanha(campanhaRevivida);
    if (mundoRevivido) {
      setMundo(mundoRevivido);
    }
    setCausaPendente(null);
    setErroTurno(null);
    return { ok: true };
  }, [universo, universoId, personagem, campanha, mundo]);

  const alternarMissao = useCallback(
    async missaoId => {
      if (!universo || !campanha || salvandoMissoes) {
        return { ok: false };
      }

      setSalvandoMissoes(true);
      setErroTurno(null);

      try {
        const alvo = campanha.missoes.find(missao => missao.id === missaoId);
        const concluindo = Boolean(alvo && alvo.status !== 'concluida');

        const missoes = campanha.missoes.map(missao =>
          missao.id === missaoId
            ? {
                ...missao,
                status:
                  missao.status === 'concluida' ? 'pendente' : 'concluida',
              }
            : missao,
        );

        const resultado = atualizarCampanha(campanha, { missoes }, universo);

        if (!resultado.valido) {
          throw new Error('A atualização das missões não passou na validação.');
        }

        let personagemNovo = null;
        let recompensa = null;
        let subiuNivel = false;

        if (concluindo && personagem) {
          const moeda = Number(
            String(alvo.recompensa || '').replace(/[^\d]/g, ''),
          );
          const progresso = concederRecompensa(
            personagem,
            {
              xp: 25,
              moeda: Number.isFinite(moeda) ? moeda : 0,
            },
            universo,
          );
          if (progresso.alterado) {
            personagemNovo = progresso.personagem;
            subiuNivel = progresso.subiuNivel;
            recompensa = {
              moeda: progresso.moedaGanha,
              xp: progresso.xpGanho,
            };
          }
        }

        const salvamentos = [salvarCampanha(resultado.campanha)];
        if (personagemNovo) {
          salvamentos.push(salvarPersonagem(personagemNovo));
        }
        await Promise.all(salvamentos);
        setCampanha(resultado.campanha);
        if (personagemNovo) {
          setPersonagem(personagemNovo);
        }

        return {
          ok: true,
          avisos: resultado.avisos,
          recompensa,
          subiuNivel,
        };
      } catch (erro) {
        setErroTurno(
          mensagemDeErro(erro, 'Não foi possível atualizar as missões.'),
        );
        return { ok: false };
      } finally {
        setSalvandoMissoes(false);
      }
    },
    [universo, campanha, salvandoMissoes, personagem],
  );

  const usarItem = useCallback(
    async itemNome => {
      if (!universo || !personagem) {
        return { ok: false };
      }

      const resultado = usarItemConsumivel(
        personagem,
        itemNome,
        universo,
      );
      if (!resultado.usado) {
        return { ok: false, aviso: resultado.motivo };
      }

      try {
        await salvarPersonagem(resultado.personagem);
      } catch {
        // O item continua consumido em memória; o próximo save persiste.
      }
      setPersonagem(resultado.personagem);
      return { ok: true, cura: resultado.cura };
    },
    [universo, personagem],
  );

  const editarPersonagem = useCallback(
    async ({ nome, estiloLutaId, atributos } = {}) => {
      if (!universo || !personagem) {
        return { ok: false, erros: ['Personagem não carregado.'] };
      }
      const validacao = validarPersonagem(
        {
          ...personagem,
          nome: nome !== undefined ? nome : personagem.nome,
          estiloLutaId:
            estiloLutaId !== undefined
              ? estiloLutaId
              : personagem.estiloLutaId,
          atributos:
            atributos !== undefined ? atributos : personagem.atributos,
        },
        universo,
      );
      if (!validacao.valido) {
        return {
          ok: false,
          erros: validacao.erros?.length
            ? validacao.erros
            : ['Não foi possível validar as alterações.'],
        };
      }
      const atualizado = {
        ...validacao.personagem,
        atualizadoEm: new Date().toISOString(),
      };
      try {
        await salvarPersonagem(atualizado);
      } catch {
        return { ok: false, erros: ['Não foi possível salvar as alterações.'] };
      }
      setPersonagem(atualizado);
      return { ok: true, personagem: atualizado };
    },
    [universo, personagem],
  );

  const alterarRelacao = useCallback(
    async (npcId, acao) => {
      if (!universo || !personagem || !mundo || !npcId) {
        return { ok: false };
      }
      const acoes = ['recrutar', 'aliado', 'inimigo', 'neutro'];
      if (!acoes.includes(acao)) {
        return { ok: false };
      }
      const novo = JSON.parse(JSON.stringify(mundo));
      novo.jogador = novo.jogador && typeof novo.jogador === 'object'
        ? novo.jogador
        : {};
      const semId = lista =>
        (Array.isArray(lista) ? lista : []).filter(id => id !== npcId);
      const tripulacao = semId(novo.jogador.tripulacao);
      const aliados = semId(novo.jogador.aliados);
      const inimigos = semId(novo.jogador.inimigos);
      novo.personagens = novo.personagens && typeof novo.personagens === 'object'
        ? novo.personagens
        : {};
      const estado = {
        vivo: true,
        local: novo.jogador.localAtual || null,
        hostil: false,
        hostilMotivo: null,
        aliado: false,
        memorias: [],
        ...(novo.personagens[npcId] || {}),
      };
      const memorias = Array.isArray(estado.memorias)
        ? [...estado.memorias]
        : [];
      let memoria = '';

      if (acao === 'recrutar') {
        tripulacao.push(npcId);
        aliados.push(npcId);
        estado.aliado = true;
        estado.hostil = false;
        estado.hostilMotivo = null;
        memoria = 'Passou a viajar com o jogador.';
      } else if (acao === 'aliado') {
        aliados.push(npcId);
        estado.aliado = true;
        estado.hostil = false;
        estado.hostilMotivo = null;
        memoria = 'Foi reconhecido como aliado do jogador.';
      } else if (acao === 'inimigo') {
        inimigos.push(npcId);
        estado.aliado = false;
        estado.hostil = true;
        estado.hostilMotivo =
          estado.hostilMotivo || 'Marcado como inimigo pelo jogador.';
        memoria = 'Foi marcado como inimigo pelo jogador.';
      } else {
        estado.aliado = false;
        estado.hostil = false;
        estado.hostilMotivo = null;
        memoria = 'Teve a relação redefinida como neutra pelo jogador.';
      }

      if (memoria && !memorias.some(item => item === memoria)) {
        estado.memorias = [...memorias, memoria].slice(-20);
      }
      novo.personagens[npcId] = estado;
      novo.jogador.tripulacao = tripulacao;
      novo.jogador.aliados = aliados;
      novo.jogador.inimigos = inimigos;
      novo.atualizadoEm = new Date().toISOString();

      try {
        await salvarMundo(universoId, personagem.id, novo);
        setMundo(novo);
      } catch {
        return { ok: false };
      }
      return { ok: true };
    },
    [universo, universoId, personagem, mundo],
  );

  const executarAcaoCombate = useCallback(
    tipo => executarTurno(tipo, { combate: tipo }),
    [executarTurno],
  );

  const limparErro = useCallback(() => setErroTurno(null), []);

  const valor = useMemo(
    () => ({
      universoId,
      universo,
      tema,
      carregando,
      erroCarga,
      personagem,
      campanha,
      mundo,
      pensando,
      erroTurno,
      semConexao,
      salvandoMissoes,
      preparandoAbertura,
      modeloResposta,
      mortePendente,
      finalizando,
      aceitarFim,
      reviverComAnuncio,
      executarTurno,
      executarAcaoCombate,
      editarPersonagem,
      alterarRelacao,
      alternarMissao,
      usarItem,
      limparErro,
    }),
    [
      universoId,
      universo,
      tema,
      carregando,
      erroCarga,
      personagem,
      campanha,
      mundo,
      pensando,
      erroTurno,
      semConexao,
      salvandoMissoes,
      preparandoAbertura,
      modeloResposta,
      mortePendente,
      finalizando,
      aceitarFim,
      reviverComAnuncio,
      executarTurno,
      executarAcaoCombate,
      editarPersonagem,
      alterarRelacao,
      alternarMissao,
      usarItem,
      limparErro,
    ],
  );

  return <GameContext.Provider value={valor}>{children}</GameContext.Provider>;
}

export function useGame() {
  const contexto = useContext(GameContext);
  if (!contexto) {
    throw new Error('useGame precisa estar dentro de GameProvider.');
  }
  return contexto;
}

export function useGameOpcional() {
  return useContext(GameContext);
}
