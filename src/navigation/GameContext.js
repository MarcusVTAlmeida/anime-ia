import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { gerarTurno } from '../ai/aiClient';
import { registrarTurno } from '../ai/memory';
import { montarPrompt } from '../ai/promptBuilder';
import {
  aplicarMudancas,
  atualizarCampanha,
  criarCampanha,
} from '../engine/estado';
import { validarMundo } from '../engine/worldRules';
import {
  carregarCampanha,
  carregarPersonagem,
  salvarCampanha,
  salvarPersonagem,
} from '../services/gameStorage';
import { carregarMundo, salvarMundo } from '../services/worldStorage';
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

        let campanhaSalva = await carregarCampanha(personagemId);
        if (!campanhaSalva) {
          campanhaSalva = criarCampanha({
            universo,
            personagem: personagemSalvo,
          });
          await salvarCampanha(campanhaSalva);
        }

        let mundoSalvo = await carregarMundo(universoId, personagemId);

        if (!mundoSalvo && universo.knowledge?.criarEstadoInicial) {
          mundoSalvo = universo.knowledge.criarEstadoInicial(
            undefined,
            Date.now(),
          );
          if (mundoSalvo) {
            await salvarMundo(universoId, personagemId, mundoSalvo);
          }
        } else if (mundoSalvo && universo.knowledge?.normalizarMundo) {
          mundoSalvo = universo.knowledge.normalizarMundo(mundoSalvo);
        }

        if (!ativo) {
          return;
        }

        setPersonagem(personagemSalvo);
        setCampanha(campanhaSalva);
        setMundo(mundoSalvo || null);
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

      try {
        const mundoAtual = mundo;
        const prompt = montarPrompt({
          universo,
          personagem,
          memoria: campanha.memoria,
          acao,
          localAtual: campanha.localAtual,
          missoes: campanha.missoes,
          mundo: mundoAtual,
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
            },
          });

        const opcoesMundo = {
          acao,
          locaisValidos: (universo.locais || []).map(local => local.id),
          locais: universo.locais || [],
          npcs: universo.npcs || [],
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
            avisosMundo.push(
              'A IA insistiu em uma mudança fora do cânone; o mundo foi mantido e uma narrativa segura foi exibida.',
            );
          } else {
            resposta = segundaResposta;
            mundoFinal = segundoResultado.mundo;
            avisosMundo.push(...(segundoResultado.avisos || []));
          }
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

        const localDoMundo = mundoFinal?.jogador?.localAtual;
        const localValidoNoUniverso =
          localDoMundo &&
          (universo.locais || []).some(local => local.id === localDoMundo);

        const campanhaAtualizada = atualizarCampanha(
          campanha,
          {
            narrativaAtual: resposta.narrativa,
            escolhasAtuais: resposta.escolhas,
            memoria: novaMemoria,
            ...(localValidoNoUniverso ? { localAtual: localDoMundo } : {}),
          },
          universo,
        );

        if (!aplicado.valido || !campanhaAtualizada.valido) {
          throw new Error('O turno gerado não passou na validação do motor.');
        }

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
          avisos: [
            ...aplicado.avisos,
            ...campanhaAtualizada.avisos,
            ...avisosMundo,
          ],
        };
      } catch (erro) {
        setErroTurno(
          mensagemDeErro(
            erro,
            'A maré virou. Não foi possível concluir este turno.',
          ),
        );
        return { ok: false };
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
