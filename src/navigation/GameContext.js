import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  gerarTurno,
  obterConfigIA,
  obterStatusModelos,
} from '../ai/aiClient';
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
  atualizarCampanha,
  criarCampanha,
  validarCampanha,
} from '../engine/estado';
import { validarMundo } from '../engine/worldRules';
import { sugerirEventoProcedural } from '../engine/procedural';
import { eventoRepetido, normalizarEventos } from '../engine/eventLog';
import { salvarEpilogoPendente } from '../services/firebaseSync';
import {
  carregarCampanha,
  carregarPersonagem,
  removerPersonagem,
  salvarCampanha,
  salvarPersonagem,
} from '../services/gameStorage';
import { carregarMundo, removerMundo, salvarMundo } from '../services/worldStorage';
import { getUniverso } from '../universes';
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

  return [
    `A jornada de ${personagem?.nome || 'o navegante'} terminou. ${
      causa ? `A causa registrada foi: ${causa}.` : ''
    }`,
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
    'O mar de One Piece continua, com outras histórias, outras escolhas e outros navegantes. O destino do cânone não termina aqui.',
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
      const promptEpilogo = montarPromptEpilogo({
        universo,
        personagem,
        campanha,
        mundo,
        causa,
      });
      const respostaEpilogo = await gerarTurno({
        prompt: promptEpilogo,
        universoId,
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
    pistas: campanha.pistas || [],
    segredos: campanha.segredos || [],
    sugestaoProcedural: null,
  };

  const chamar = promptDoTurno =>
    gerarTurno({
      prompt: promptDoTurno,
      universoId,
      tarefa: 'abertura',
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
    const resultado = atualizarCampanha(
      campanha,
      {
        aberturaIA: {
          status: 'local',
          origem: 'local',
          geradaEm: new Date().toISOString(),
          narrativa:
            campanha?.inicio?.abertura || campanha.narrativaAtual || '',
          escolhas:
            campanha?.escolhasAtuais?.length
              ? campanha.escolhasAtuais
              : campanha?.inicio?.escolhas || [],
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
    prompt = montarPromptAbertura({ universo, personagem, campanha, mundo });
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
        'A IA não respondeu; a abertura local foi mantida.',
      ),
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
          'A IA propôs uma abertura fora do cânone; a abertura local foi mantida.',
        );
      }

      resposta = segundaResposta;
      resultadoMundo = segundoResultado;
    } catch (erro) {
      return finalizarComAberturaLocal(
        mensagemDeErro(
          erro,
          'A IA não respondeu; a abertura local foi mantida.',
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
  const [salvandoMissoes, setSalvandoMissoes] = useState(false);
  const [preparandoAbertura, setPreparandoAbertura] = useState(false);
  const [modeloAtual, setModeloAtual] = useState(null);
  const [modeloResposta, setModeloResposta] = useState(null);
  const turnoEmAndamento = useRef(false);

  useEffect(() => {
    let ativo = true;

    async function carregarSessao() {
      setCarregando(true);
      setErroCarga(null);

      obterStatusModelos()
        .then(status => {
          if (ativo && status?.principal) {
            setModeloAtual(status.principal);
          }
        })
        .catch(() => {});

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
            'A jornada terminou antes de um novo registro.';
          const texto =
            campanhaCarregada?.epilogo ||
            construirEpilogoLocal({
              universo,
              personagem: personagemSalvo,
              mundo: mundoCarregado,
              causa,
            });

          await salvarEpilogoPendente({
            universoId,
            personagemId: personagemSalvo.id,
            personagemNome: personagemSalvo.nome,
            causaMorte: causa,
            texto,
            criadoEm: new Date().toISOString(),
          });
          await removerPersonagem(personagemSalvo.id);
          await removerMundo(universoId, personagemSalvo.id);

          if (!ativo) {
            return;
          }

          const campanhaFinal = campanhaComEpilogo(
            campanhaCarregada ||
              criarCampanha({ universo, personagem: personagemSalvo }),
            texto,
            causa,
          );

          setPersonagem(personagemSalvo);
          setCampanha(campanhaFinal);
          setMundo(mundoCarregado || null);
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

        if (
          campanhaFinal?.aberturaIA?.status === 'pendente' &&
          (Number(campanhaFinal?.memoria?.totalTurnos) || 0) === 0 &&
          iaRemotaDisponivel()
        ) {
          if (ativo) {
            setPreparandoAbertura(true);
          }

          try {
            const abertura = await gerarAberturaComIA({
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
            if (ativo) {
              setPreparandoAbertura(false);
            }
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

  const executarTurno = useCallback(
    async acaoBruta => {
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

      obterStatusModelos()
        .then(status => {
          if (status?.principal) {
            setModeloAtual(status.principal);
          }
        })
        .catch(() => {});

      try {
        const mundoAtual = mundo;
        const sugestaoProcedural = sugerirEventoProcedural({
          universo,
          mundo: mundoAtual,
          acao,
          turno: Number(campanha.memoria?.totalTurnos || 0) + 1,
        });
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
        });

        const chamarIA = promptDoTurno =>
          gerarTurno({
            prompt: promptDoTurno,
            universoId,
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

        const opcoesMundo = {
          acao,
          locaisValidos: (universo.locais || []).map(local => local.id),
          locais: universo.locais || [],
          npcs: [
            ...(universo.npcs || []),
            ...npcsProceduraisDoMundo(mundoAtual),
          ],
          pistas: campanha.pistas || [],
          segredos: campanha.segredos || [],
          objetivoCriativo: campanha.objetivoCriativo || '',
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
              'A IA insistiu em uma mudança fora do cânone; o mundo foi mantido e uma narrativa segura foi exibida.',
            );
          } else {
            resposta = segundaResposta;
            resultadoMundo = segundoResultado;
            mundoFinal = segundoResultado.mundo;
            avisosMundo.push(...(segundoResultado.avisos || []));
          }
        }

        if (respostaRepeteUltimoEvento(mundoAtual, resposta, resultadoMundo)) {
          const promptAvanco = `${prompt}\n\nAVANÇO OBRIGATÓRIO: a resposta anterior repetiu o último evento do diário. Não repita cenas, locais ou eventos já ocorridos. Avance a trama com uma nova informação, consequência, mudança de local, novo encontro ou conflito. Não reinicie a história nem retorne ao ponto de partida.`;

          const respostaAvanco = await chamarIA(promptAvanco);
          const resultadoAvanco = validarRespostaDoMundo(respostaAvanco);

          if (!resultadoTemViolacaoGrave(resultadoAvanco)) {
            resposta = respostaAvanco;
            resultadoMundo = resultadoAvanco;
            mundoFinal = resultadoAvanco.mundo;
            avisosMundo.push(...(resultadoAvanco.avisos || []));
            avisosMundo.push(
              'A IA repetiu o último evento; foi solicitado um avanço da trama.',
            );
          } else {
            avisosMundo.push(
              'A tentativa de avanço violou o cânone; o turno original foi mantido.',
            );
          }
        }

        if (resposta.modelo) {
          setModeloResposta(resposta.modelo);
        }

        const aplicado = aplicarMudancas(
          personagem,
          resposta.mudancas,
          universo,
        );
        const novaMemoria = registrarTurno(campanha.memoria, {
          acao,
          narrativa: resposta.narrativa,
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
            narrativa: resposta.narrativa,
            escolhas: resposta.escolhas,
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
            narrativaAtual: resposta.narrativa,
            escolhasAtuais: resposta.escolhas,
            memoria: memoriaDoTurno,
            diario,
            resumoDaHistoria,
            objetivoAtual,
            proximoPasso,
            pistas,
            segredos,
            historicoAcoes,
            historicoNarrativo,
            ...(localValidoNoUniverso ? { localAtual: localDoMundo } : {}),
          },
          universo,
        );

        if (!aplicado.valido || !campanhaAtualizada.valido) {
          throw new Error('O turno gerado não passou na validação do motor.');
        }

        const morreu = aplicado.personagem.vida <= 0;
        const objetivoConcluido =
          Boolean(campanha.modoCriativo) &&
          Boolean(resultadoMundo.alteracoes?.objetivoConcluido);

        if (resposta.aviso) {
          setErroTurno(resposta.aviso);
        }

        if (!morreu && objetivoConcluido) {
          const causaObjetivo = `Objetivo concluído: ${campanha.objetivoCriativo}`;
          const textoEpilogo = await gerarTextoEpilogo({
            universo,
            universoId,
            personagem: aplicado.personagem,
            campanha: campanhaAtualizada.campanha,
            mundo: mundoFinal,
            causa: causaObjetivo,
          });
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

          return {
            ok: true,
            narrativa: resposta.narrativa,
            escolhas: resposta.escolhas,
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
        const textoEpilogo = await gerarTextoEpilogo({
          universo,
          universoId,
          personagem: aplicado.personagem,
          campanha: campanhaAtualizada.campanha,
          mundo: mundoFinal,
          causa,
        });

        await salvarEpilogoPendente({
          universoId,
          personagemId: aplicado.personagem.id,
          personagemNome: aplicado.personagem.nome,
          causaMorte: causa,
          texto: textoEpilogo,
          criadoEm: new Date().toISOString(),
        });

        await removerPersonagem(aplicado.personagem.id);
        await removerMundo(universoId, aplicado.personagem.id);

        const campanhaFinal = campanhaComEpilogo(
          campanhaAtualizada.campanha,
          textoEpilogo,
          causa,
        );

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
            'A jornada deste personagem terminou. Comece uma nova história.',
          ],
        };
      } catch (erro) {
        const mensagem = mensagemDeErro(
          erro,
          'A IA não respondeu. Nenhuma mudança foi feita; tente novamente.',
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

  const alternarMissao = useCallback(
    async missaoId => {
      if (!universo || !campanha || salvandoMissoes) {
        return { ok: false };
      }

      setSalvandoMissoes(true);
      setErroTurno(null);

      try {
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

        await salvarCampanha(resultado.campanha);
        setCampanha(resultado.campanha);

        return { ok: true, avisos: resultado.avisos };
      } catch (erro) {
        setErroTurno(
          mensagemDeErro(erro, 'Não foi possível atualizar as missões.'),
        );
        return { ok: false };
      } finally {
        setSalvandoMissoes(false);
      }
    },
    [universo, campanha, salvandoMissoes],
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
      salvandoMissoes,
      preparandoAbertura,
      modeloAtual,
      modeloResposta,
      executarTurno,
      alternarMissao,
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
      salvandoMissoes,
      preparandoAbertura,
      modeloAtual,
      modeloResposta,
      executarTurno,
      alternarMissao,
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
