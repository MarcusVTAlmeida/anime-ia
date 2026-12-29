import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  ActivityIndicator,
  Alert,
  ImageBackground,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import Text from '../ui/Texto';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {
  carregarCampanha,
  listarPersonagens,
  removerPersonagem,
  salvarPersonagem,
} from '../services/gameStorage';
import { removerMundo } from '../services/worldStorage';
import { concederRecompensa } from '../engine/estado';
import {
  marcarPremioTemporadaRecebido,
  verificarPremioTemporada,
} from '../services/temporadaDesafio';
import {
  carregarEpilogoPendente,
  removerEpilogoPendente,
} from '../services/firebaseSync';
import { getUniverso, UNIVERSO_PADRAO } from '../universes';
import {
  chaveDaSemana,
  criarDesafioSemanal,
} from '../services/desafioSemanal';
import { registrarEvento } from '../services/telemetria';
import { obterResumoSequencia } from '../services/sequencia';
import {
  MODO_RPG,
  MODO_SIMPLES,
  carregarModoJogo,
  criarAventuraSimples,
  definirModoJogo,
  obterModoJogoLocal,
} from '../services/modoJogo';
import { useIdioma } from '../i18n';
import { obterTermosUniverso } from '../universes/termos';
import {
  BarraVida,
  Botao,
  Cartao,
  Emblema,
  Etiqueta,
  Rotulo,
  TituloSecao,
} from '../ui/components';
import CapaDesafio from '../ui/CapaDesafio';
import CapaAventura from '../ui/CapaAventura';
import Scrim from '../ui/Scrim';
import { ESPACO, FONTE, RAIO, comAlfa, obterTema } from '../ui/tema';

function formatarData(iso) {
  if (!iso) {
    return '';
  }
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) {
    return '';
  }
  return data.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
  });
}

function tempoSemJogar(iso) {
  const instante = Date.parse(iso || '');
  if (!Number.isFinite(instante)) {
    return null;
  }

  const horas = (Date.now() - instante) / 3600000;
  if (!Number.isFinite(horas) || horas < 20) {
    return null;
  }

  const dias = Math.floor(horas / 24);
  return {
    dias,
    texto: dias >= 1 ? `há ${dias} dia${dias > 1 ? 's' : ''}` : 'há algumas horas',
  };
}

export default function UniversoScreen({ navigation, route }) {
  const universoId = route.params?.universoId || UNIVERSO_PADRAO;
  const universo = getUniverso(universoId);
  const tema = obterTema(universo);
  const { t, traduzir: tr } = useIdioma();
  const termos = obterTermosUniverso(universo);

  const [personagens, setPersonagens] = useState([]);
  const [epilogoPendente, setEpilogoPendente] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(null);
  const [recap, setRecap] = useState('');
  const [premioTemporada, setPremioTemporada] = useState(null);
  const [chama, setChama] = useState(null);
  const [resgatandoPremio, setResgatandoPremio] = useState(false);
  const [modoJogo, setModoJogo] = useState(() => obterModoJogoLocal());
  const [iniciandoSimples, setIniciandoSimples] = useState(false);
  const [nomeModalAberto, setNomeModalAberto] = useState(false);
  const [nomeSimples, setNomeSimples] = useState('');
  const [inicioSimplesPendente, setInicioSimplesPendente] = useState(null);
  const modoSimples = modoJogo !== MODO_RPG;

  async function mudarModoJogo(valor) {
    setModoJogo(valor);
    await definirModoJogo(valor);
  }

  const carregarLista = useCallback(async () => {
    try {
      setErro(null);
      const lista = await listarPersonagens(universoId);
      const epilogo = await carregarEpilogoPendente(universoId);
      setPersonagens(lista);
      setEpilogoPendente(epilogo);
    } catch (falha) {
      setErro('Não foi possível ler os personagens salvos.');
    } finally {
      setCarregando(false);
    }
  }, [universoId]);

  useFocusEffect(
    useCallback(() => {
      let ativo = true;

      async function carregar() {
        try {
          setErro(null);
          const lista = await listarPersonagens(universoId);
          const epilogo = await carregarEpilogoPendente(universoId);
          if (ativo) {
            setPersonagens(lista);
            setEpilogoPendente(epilogo);
          }
        } catch (falha) {
          if (ativo) {
            setErro('Não foi possível ler os personagens salvos.');
          }
        } finally {
          if (ativo) {
            setCarregando(false);
          }
        }
      }

      carregar();

      carregarModoJogo()
        .then(modo => {
          if (ativo) {
            setModoJogo(modo);
          }
        })
        .catch(() => {});

      verificarPremioTemporada()
        .then(resultado => {
          if (ativo) {
            setPremioTemporada(resultado);
          }
        })
        .catch(() => {});

      obterResumoSequencia()
        .then(resultado => {
          if (ativo) {
            setChama(resultado);
          }
        })
        .catch(() => {});

      return () => {
        ativo = false;
      };
    }, [universoId]),
  );

  const semana = chaveDaSemana();
  const desafio = useMemo(
    () => criarDesafioSemanal(universo, semana),
    [universo, semana],
  );

  useEffect(() => {
    let ativo = true;

    async function carregarRecap() {
      const recente = personagens.reduce((melhor, item) => {
        const instante = Date.parse(item.atualizadoEm || '');
        if (!Number.isFinite(instante)) {
          return melhor;
        }
        if (!melhor || instante > melhor.instante) {
          return { item, instante };
        }
        return melhor;
      }, null);
      const horas = recente ? (Date.now() - recente.instante) / 3600000 : 0;
      if (!recente || horas < 20) {
        if (ativo) {
          setRecap('');
        }
        return;
      }
      try {
        const campanhaRecente = await carregarCampanha(recente.item.id);
        const resumo = String(campanhaRecente?.resumoDaHistoria || '').trim();
        if (ativo) {
          setRecap(resumo ? resumo.slice(-160) : '');
        }
      } catch {
        if (ativo) {
          setRecap('');
        }
      }
    }

    carregarRecap();

    return () => {
      ativo = false;
    };
  }, [personagens]);

  async function resgatarPremioTemporada() {
    if (
      !premioTemporada ||
      premioTemporada.jaRecebido ||
      resgatandoPremio
    ) {
      return;
    }
    const alvo = maisRecente?.item;
    if (!alvo) {
      Alert.alert(t('temporada.title'), t('temporada.needCharacter'));
      return;
    }

    setResgatandoPremio(true);
    try {
      const premio = premioTemporada.premio;
      const progresso = concederRecompensa(
        alvo,
        { xp: premio.xp, moeda: premio.moeda },
        universo,
      );
      if (!progresso.alterado) {
        throw new Error('Personagem inválido para receber o prêmio.');
      }
      await salvarPersonagem(progresso.personagem);
      const recebido = await marcarPremioTemporadaRecebido(
        premioTemporada.semana,
        {
          xp: premio.xp,
          moeda: premio.moeda,
          faixa: premio.faixa,
          posicao: premio.posicao,
        },
      );
      await carregarLista();
      setPremioTemporada(anterior =>
        anterior
          ? {
              ...anterior,
              jaRecebido: true,
              recebidoEm: recebido?.recebidoEm || new Date().toISOString(),
            }
          : anterior,
      );
      const mensagem = `${t('temporada.claimSuccess', {
        xp: premio.xp,
        moeda: premio.moeda,
        moedaNome: termos.moeda,
      })}${
        progresso.subiuNivel ? ` ${t('temporada.levelUp')}` : ''
      }`;
      Alert.alert(t('temporada.claimSuccessTitle'), mensagem);
    } catch {
      Alert.alert(t('temporada.title'), t('temporada.error'));
    } finally {
      setResgatandoPremio(false);
    }
  }

  function confirmarExclusao(personagem) {
    Alert.alert(
      tr('Excluir aventura'),
      tr(`Apagar "${personagem.nome}" e o mundo desta aventura?`),
      [
        { text: tr('Cancelar'), style: 'cancel' },
        {
          text: tr('Excluir'),
          style: 'destructive',
          onPress: async () => {
            try {
              await removerPersonagem(personagem.id);
              await removerMundo(universoId, personagem.id);
              await carregarLista();
            } catch (falha) {
              setErro('Não foi possível excluir a aventura.');
            }
          },
        },
      ],
    );
  }

  async function iniciarSimples(inicioCompartilhado = null, nome = '') {
    if (iniciandoSimples) {
      return;
    }
    setErro(null);
    setIniciandoSimples(true);
    try {
      if (!inicioCompartilhado) {
        await removerEpilogoPendente(universoId);
      }
      const { personagem } = await criarAventuraSimples({
        universo,
        universoId,
        inicioCompartilhado,
        nome,
      });
      registrarEvento('character_created', {
        universoId,
        desafio: Boolean(inicioCompartilhado?.desafio),
        modo: MODO_SIMPLES,
      });
      await carregarLista();
      navigation.navigate('Jogo', {
        universoId,
        personagemId: personagem.id,
      });
    } catch (falha) {
      setErro(t('modo.error'));
    } finally {
      setIniciandoSimples(false);
    }
  }

  function abrirNomeSimples(inicioCompartilhado = null) {
    setInicioSimplesPendente(inicioCompartilhado || null);
    setNomeSimples('');
    setNomeModalAberto(true);
  }

  async function confirmarNomeSimples() {
    const nome = nomeSimples.trim().replace(/\s+/g, ' ');
    if (nome.length < 2 || iniciandoSimples) {
      return;
    }
    const inicio = inicioSimplesPendente;
    setNomeModalAberto(false);
    await iniciarSimples(inicio, nome);
  }

  async function comecarNovaHistoria() {
    if (iniciandoSimples) {
      return;
    }
    if (modoJogo === MODO_SIMPLES) {
      abrirNomeSimples();
      return;
    }
    try {
      await removerEpilogoPendente(universoId);
      navigation.navigate('Criacao', { universoId });
    } catch (falha) {
      setErro('Não foi possível iniciar uma nova história.');
    }
  }

  if (!universo) {
    return (
      <SafeAreaView
        style={[estilos.tela, { backgroundColor: tema.fundo }]}
        edges={['left', 'right', 'bottom']}
      >
        <View style={estilos.centro}>
          <Text style={[estilos.titulo, { color: tema.texto }]}>
            Universo não encontrado
          </Text>
          <Botao
            titulo="Voltar"
            tema={tema}
            onPress={() => navigation.goBack()}
            style={estilos.botaoVoltar}
          />
        </View>
      </SafeAreaView>
    );
  }

  const config = universo.config;
  const estiloPorId = id =>
    config.estilosDeLuta.find(estilo => estilo.id === id);
  const frutaDesafioId = desafio?.inicio?.poderesIniciais?.fruta;
  const frutaDesafio = frutaDesafioId
    ? universo.knowledge?.getFruta?.(frutaDesafioId)
    : null;
  const origemDesafio = desafio?.inicio?.poderesIniciais?.origemNome || null;
  const capaDesafio = desafio
    ? universo.capas?.capaDoDesafio?.(desafio.semana) || null
    : null;
  const maisRecente = personagens.reduce((melhor, item) => {
    const instante = Date.parse(item.atualizadoEm || '');
    if (!Number.isFinite(instante)) {
      return melhor;
    }
    if (!melhor || instante > melhor.instante) {
      return { item, instante };
    }
    return melhor;
  }, null);
  const lembrete = maisRecente
    ? tempoSemJogar(maisRecente.item.atualizadoEm)
    : null;

  return (
    <SafeAreaView
      style={[estilos.tela, { backgroundColor: tema.fundo }]}
      edges={['left', 'right']}
    >
      <ScrollView
        contentContainerStyle={estilos.conteudo}
        showsVerticalScrollIndicator={false}
      >
        <ImageBackground
          source={universo.capa || undefined}
          style={[estilos.hero, { backgroundColor: tema.primaria }]}
          imageStyle={estilos.heroImagem}
        >
          <Scrim base={0.02} />
          <Emblema
            tema={tema}
            imagem={universo.icone}
            tamanho={64}
            style={estilos.heroEmblema}
          />
          <Text style={estilos.heroNome}>{config.nome}</Text>
          <Text style={estilos.heroSubtitulo}>{config.subtitulo}</Text>
          <Text style={estilos.heroDescricao}>{config.descricao}</Text>
          <View style={estilos.heroRodape}>
            <Etiqueta
              texto={`${t('modo.title')}: ${
                modoSimples ? t('modo.simple') : t('modo.rpg')
              }`}
              cor="#FFFFFF"
              fundo={comAlfa('#FFFFFF', 0.18)}
            />
          </View>
        </ImageBackground>

        <View style={estilos.secao}>
          <TituloSecao tema={tema}>Acesso rápido</TituloSecao>
          <Cartao tema={tema} destaque style={estilos.acessoRapido}>
            <Text
              style={[estilos.acessoRapidoTitulo, { color: tema.texto }]}
            >
              {carregando
                ? 'Carregando suas aventuras...'
                : maisRecente
                  ? `Continuar com ${maisRecente.item.nome}`
                  : 'Comece sua primeira aventura'}
            </Text>
            <Text
              style={[
                estilos.acessoRapidoTexto,
                { color: tema.textoSecundario },
              ]}
            >
              {maisRecente
                ? `${tr(
                    estiloPorId(maisRecente.item.estiloLutaId)?.nome ||
                      'Estilo desconhecido',
                  )} · Nível ${maisRecente.item.nivel || 1} · Vida ${
                    maisRecente.item.vida
                  }/${maisRecente.item.vidaMaxima}`
                : 'Escolha um nome e entre direto na história; você pode alternar entre Simples e RPG quando quiser.'}
            </Text>
            <View style={estilos.acessoRapidoAcoes}>
              {maisRecente ? (
                <Botao
                  titulo="Continuar aventura"
                  tema={tema}
                  tipo="destaque"
                  onPress={() => {
                    registrarEvento('reminder_clicked', { universoId });
                    navigation.navigate('Jogo', {
                      universoId,
                      personagemId: maisRecente.item.id,
                    });
                  }}
                  style={estilos.acessoRapidoBotao}
                />
              ) : null}
              <Botao
                titulo={
                  iniciandoSimples
                    ? t('modo.creating')
                    : `+ ${t(modoSimples ? 'modo.newQuick' : 'modo.newRpg')}`
                }
                tema={tema}
                tipo={maisRecente ? 'secundario' : 'destaque'}
                onPress={comecarNovaHistoria}
                desabilitado={iniciandoSimples}
                style={estilos.acessoRapidoBotao}
              />
            </View>
          </Cartao>
        </View>

        <View style={estilos.secao}>
          <TituloSecao tema={tema}>{t('modo.title')}</TituloSecao>
          <Cartao tema={tema} style={estilos.modoCartao}>
            <Text
              style={[estilos.modoAjuda, { color: tema.textoSecundario }]}
            >
              {t('modo.chooseHint')}
            </Text>
            <View style={estilos.modoOpcoes}>
              {[
                [MODO_SIMPLES, 'modo.simple', 'modo.simpleHint'],
                [MODO_RPG, 'modo.rpg', 'modo.rpgHint'],
              ].map(([valor, titulo, dica]) => {
                const ativo = modoJogo === valor;
                return (
                  <Pressable
                    key={valor}
                    accessibilityRole="button"
                    accessibilityState={{ selected: ativo }}
                    onPress={() => mudarModoJogo(valor)}
                    style={[
                      estilos.modoOpcao,
                      {
                        borderColor: ativo ? (tema.acento || tema.primaria) : tema.borda,
                        backgroundColor: ativo
                          ? comAlfa(tema.acento || tema.primaria, 0.08)
                          : tema.superficie,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        estilos.modoOpcaoTitulo,
                        { color: ativo ? (tema.acento || tema.primaria) : tema.texto },
                      ]}
                    >
                      {t(titulo)}
                    </Text>
                    <Text
                      style={[
                        estilos.modoOpcaoTexto,
                        { color: tema.textoSecundario },
                      ]}
                    >
                      {t(dica)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Cartao>
        </View>

        {desafio ? (
          <View style={estilos.secao}>
            <TituloSecao tema={tema}>Desafio da semana</TituloSecao>
            <Cartao tema={tema} destaque style={estilos.cartaoDesafio}>
              <CapaDesafio
                tema={tema}
                semana={desafio.semana}
                titulo={
                  desafio.inicio?.situacaoTitulo || 'Um começo para todos'
                }
                local={desafio.inicio?.localNome || 'Local desconhecido'}
                icone={universo.icone}
                imagem={capaDesafio || universo.capa}
              />

              <View
                style={[
                  estilos.corpoDesafio,
                  { backgroundColor: tema.superficie },
                ]}
              >
                <Text
                  style={[estilos.textoDesafio, { color: tema.textoSecundario }]}
                >
                  {desafio.contexto}
                </Text>
                <View style={estilos.tagsDesafio}>
                  <Etiqueta
                    texto={desafio.inicio?.localNome || 'Local desconhecido'}
                    cor={tema.acento || tema.primaria}
                    fundo={comAlfa(tema.acento || tema.primaria, 0.1)}
                  />
                  <Etiqueta
                    texto={frutaDesafio?.nome || tr(termos.semPoder)}
                    cor={tema.secundaria}
                    fundo={comAlfa(tema.secundaria, 0.12)}
                  />
                  {origemDesafio ? (
                    <Etiqueta
                      texto={tr(origemDesafio)}
                      cor={tema.secundaria}
                      fundo={comAlfa(tema.secundaria, 0.1)}
                    />
                  ) : null}
                  {desafio.inicio?.poderesIniciais?.arma ? (
                    <Etiqueta
                      texto={tr(termos.arma)}
                      cor={tema.textoSecundario}
                      fundo={comAlfa(tema.texto, 0.07)}
                    />
                  ) : null}
                </View>
                <View style={estilos.botoesDesafio}>
                  <Botao
                    titulo={
                      iniciandoSimples && modoSimples
                        ? t('modo.creating')
                        : 'Jogar o desafio'
                    }
                    tema={tema}
                    tipo="destaque"
                    desabilitado={iniciandoSimples}
                    onPress={async () => {
                      registrarEvento('challenge_started', {
                        universoId,
                        semana: desafio.semana,
                        modo: modoJogo,
                      });
                      if (modoJogo === MODO_SIMPLES) {
                        abrirNomeSimples(desafio);
                        return;
                      }
                      navigation.navigate('Criacao', {
                        universoId,
                        inicioCompartilhado: desafio,
                      });
                    }}
                    style={estilos.botaoDesafioAcao}
                    textoStyle={estilos.textoBotaoDesafio}
                  />
                  <Botao
                    titulo={t('tabs.ranking')}
                    tema={tema}
                    tipo="secundario"
                    onPress={() => {
                      registrarEvento('ranking_opened', {
                        universoId,
                        semana: desafio.semana,
                      });
                      navigation.navigate('Ranking', {
                        universoId,
                        semana: desafio.semana,
                      });
                    }}
                    style={estilos.botaoRanking}
                    textoStyle={estilos.textoBotaoDesafio}
                  />
                </View>
                <Text
                  style={[estilos.ajudaDesafio, { color: tema.textoSecundario }]}
                >
                  Todos começam do mesmo ponto nesta semana. Compare sua
                  história com a de outros jogadores.
                </Text>
                {chama ? (
                  <View
                    style={[
                      estilos.chamaDesafio,
                      {
                        backgroundColor: comAlfa(tema.destaque, 0.08),
                        borderColor: comAlfa(tema.destaque, 0.22),
                      },
                    ]}
                  >
                    <Ionicons
                      name={chama.sequencia > 0 ? 'flame' : 'flame-outline'}
                      size={16}
                      color={tema.destaque}
                    />
                    <Text
                      style={[
                        estilos.chamaDesafioTexto,
                        { color: tema.texto },
                      ]}
                    >
                      {chama.diasNaSemana > 0
                        ? t('ranking.weekBonus', {
                            dias: chama.diasNaSemana,
                            bonus: chama.bonus,
                          })
                        : t('ranking.weekBonusNone')}
                    </Text>
                  </View>
                ) : null}
                <Text
                  style={[
                    estilos.regrasTemporada,
                    { color: tema.textoSecundario },
                  ]}
                >
                  {t('temporada.rules', { moedaNome: termos.moeda })}
                </Text>
              </View>
            </Cartao>
          </View>
        ) : null}

        {premioTemporada ? (
          <View style={estilos.secao}>
            <TituloSecao tema={tema}>{t('temporada.title')}</TituloSecao>
            <Cartao tema={tema} style={estilos.cartaoTemporada}>
              <Rotulo tema={tema}>
                {t('temporada.closed', { semana: premioTemporada.semana })}
              </Rotulo>
              <Text style={[estilos.tituloTemporada, { color: tema.texto }]}>
                {t(premioTemporada.premio.tituloChave)}
              </Text>
              <Text
                style={[estilos.textoDesafio, { color: tema.textoSecundario }]}
              >
                {premioTemporada.posicao
                  ? t('temporada.position', {
                      posicao: premioTemporada.posicao,
                    })
                  : t('temporada.participated')}
              </Text>
              <Etiqueta
                texto={t('temporada.prize', {
                  xp: premioTemporada.premio.xp,
                  moeda: premioTemporada.premio.moeda,
                  moedaNome: termos.moeda,
                })}
                cor={tema.dourado || tema.primaria}
                fundo={comAlfa(tema.dourado || tema.primaria, 0.12)}
                style={estilos.etiquetaTemporada}
              />
              {premioTemporada.jaRecebido ? (
                <Text
                  style={[estilos.ajudaDesafio, { color: tema.sucesso }]}
                >
                  ✓ {t('temporada.claimed')}
                </Text>
              ) : (
                <Botao
                  titulo={t('temporada.claim')}
                  tema={tema}
                  tipo="destaque"
                  onPress={resgatarPremioTemporada}
                  desabilitado={resgatandoPremio}
                  style={estilos.botaoResgatarTemporada}
                />
              )}
            </Cartao>
          </View>
        ) : null}

        {epilogoPendente ? (
          <View style={estilos.secao}>
            <TituloSecao tema={tema}>Última jornada</TituloSecao>
            <Cartao tema={tema} destaque style={estilos.cartaoEpilogo}>
              <Rotulo tema={tema}>EPÍLOGO PENDENTE</Rotulo>
              <Text style={[estilos.textoEpilogo, { color: tema.texto }]}>
                {epilogoPendente.texto}
              </Text>
              <Botao
                titulo="Começar nova história"
                tema={tema}
                tipo="destaque"
                onPress={comecarNovaHistoria}
                style={estilos.botaoEpilogo}
              />
            </Cartao>
          </View>
        ) : null}

        {lembrete ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr(
              `Continuar a aventura de ${maisRecente.item.nome}`,
            )}
            onPress={() => {
              registrarEvento('reminder_clicked', { universoId });
              navigation.navigate('Jogo', {
                universoId,
                personagemId: maisRecente.item.id,
              });
            }}
            style={[
              estilos.lembrete,
              {
                backgroundColor: comAlfa(tema.acento || tema.primaria, 0.07),
                borderColor: comAlfa(tema.acento || tema.primaria, 0.25),
              },
            ]}
          >
            <View
              style={[
                estilos.lembreteIcone,
                { backgroundColor: comAlfa(tema.dourado || tema.primaria, 0.18) },
              ]}
            >
              <Ionicons name="hourglass-outline" size={22} color={tema.dourado || tema.primaria} />
            </View>
            <View style={estilos.lembreteInfo}>
              <Text style={[estilos.lembreteTitulo, { color: tema.texto }]}>
                {`${maisRecente.item.nome} está esperando`}
              </Text>
              <Text
                style={[estilos.lembreteTexto, { color: tema.textoSecundario }]}
              >
                {`Último turno ${tr(lembrete.texto)}. Toque para continuar de onde parou.${
                  recap ? ` Enquanto você esteve fora: ${recap}` : ''
                }`}
              </Text>
            </View>
            <Text style={[estilos.lembreteSeta, { color: tema.acento || tema.primaria }]}>
              ›
            </Text>
          </Pressable>
        ) : null}

        <View style={estilos.secao}>
          <TituloSecao tema={tema}>Suas aventuras</TituloSecao>
          <Text style={[estilos.modoAtivo, { color: tema.acento || tema.primaria }]}>
            {modoSimples ? t('modo.activeSimple') : t('modo.activeRpg')}
          </Text>
          <Text style={[estilos.textoSecao, { color: tema.textoSecundario }]}>
            Continue uma aventura salva ou comece uma nova neste universo.
          </Text>

          {erro ? (
            <Cartao tema={tema} style={estilos.aviso}>
              <Text style={[estilos.textoAviso, { color: tema.vida }]}>
                {erro}
              </Text>
            </Cartao>
          ) : null}

          {carregando ? (
            <View style={estilos.carregando}>
              <ActivityIndicator color={tema.acento || tema.primaria} />
              <Text
                style={[
                  estilos.textoCarregando,
                  { color: tema.textoSecundario },
                ]}
              >
                Procurando no diário de bordo...
              </Text>
            </View>
          ) : personagens.length === 0 ? (
            <Cartao tema={tema} style={estilos.vazio}>
              <Ionicons name="compass-outline" size={34} color={tema.acento || tema.primaria} style={estilos.vazioEmoji} />
              <Text style={[estilos.vazioTitulo, { color: tema.texto }]}>
                Nenhuma aventura ainda
              </Text>
              <Text
                style={[estilos.vazioTexto, { color: tema.textoSecundario }]}
              >
                O primeiro passo é escolher um nome. A história começa no cânone
                e muda conforme suas ações e escolhas.
              </Text>
            </Cartao>
          ) : (
            <View style={estilos.listaPersonagens}>
              {personagens.map(personagem => {
                const estilo = estiloPorId(personagem.estiloLutaId);
                const capaPersonagem =
                  universo.capas?.capaDaAventura?.(personagem.id) || null;
                return (
                  <Cartao key={personagem.id} tema={tema}>
                    <View style={estilos.linhaPersonagem}>
                      <CapaAventura
                        tema={tema}
                        imagem={capaPersonagem}
                        icone={universo.icone}
                        tamanho={54}
                      />
                      <View style={estilos.infoPersonagem}>
                        <Text
                          style={[
                            estilos.nomePersonagem,
                            { color: tema.texto },
                          ]}
                        >
                          {personagem.nome}
                        </Text>
                        <Text
                          style={[
                            estilos.estiloPersonagem,
                            { color: tema.textoSecundario },
                          ]}
                        >
                          {`${tr(estilo?.nome || 'Estilo desconhecido')} · Nível ${
                            personagem.nivel || 1
                          }`}
                        </Text>
                      </View>
                      {formatarData(personagem.atualizadoEm) ? (
                        <Text
                          style={[
                            estilos.dataPersonagem,
                            { color: tema.textoSecundario },
                          ]}
                        >
                          {formatarData(personagem.atualizadoEm)}
                        </Text>
                      ) : null}
                    </View>

                    <View style={estilos.vidaLinha}>
                      <View style={estilos.vidaTexto}>
                        <Rotulo tema={tema}>VIDA</Rotulo>
                        <Text
                          style={[estilos.vidaValor, { color: tema.texto }]}
                        >
                          {personagem.vida}/{personagem.vidaMaxima}
                        </Text>
                      </View>
                      <BarraVida
                        vida={personagem.vida}
                        vidaMaxima={personagem.vidaMaxima}
                        tema={tema}
                      />
                    </View>

                    <View style={estilos.acoesPersonagem}>
                      <Botao
                        titulo="Continuar aventura"
                        tema={tema}
                        onPress={() =>
                          navigation.navigate('Jogo', {
                            universoId,
                            personagemId: personagem.id,
                          })
                        }
                        style={estilos.botaoContinuar}
                      />
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => confirmarExclusao(personagem)}
                        style={estilos.botaoExcluir}
                      >
                        <Text
                          style={[estilos.textoExcluir, { color: tema.vida }]}
                        >
                          Excluir
                        </Text>
                      </Pressable>
                    </View>
                  </Cartao>
                );
              })}
            </View>
          )}

          <Botao
            titulo={
              iniciandoSimples
                ? t('modo.creating')
                : `+ ${t(modoSimples ? 'modo.newQuick' : 'modo.newRpg')}`
            }
            tema={tema}
            tipo="destaque"
            onPress={comecarNovaHistoria}
            desabilitado={iniciandoSimples}
            style={estilos.botaoCriar}
          />
        </View>
      </ScrollView>

      <Modal
        visible={nomeModalAberto}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!iniciandoSimples) {
            setNomeModalAberto(false);
          }
        }}
      >
        <KeyboardAvoidingView style={estilos.modalFundo} behavior="padding">
          <View
            style={[
              estilos.modalCartao,
              { backgroundColor: tema.superficie, borderColor: tema.borda },
            ]}
          >
            <Text style={[estilos.modalTitulo, { color: tema.texto }]}>
              {t('modo.nameTitle')}
            </Text>
            <Text style={[estilos.modalTexto, { color: tema.textoSecundario }]}>
              {t('modo.nameHint')}
            </Text>
            <TextInput
              value={nomeSimples}
              onChangeText={setNomeSimples}
              autoFocus
              maxLength={30}
              placeholder={t('modo.namePlaceholder')}
              placeholderTextColor={tema.textoSecundario}
              returnKeyType="done"
              onSubmitEditing={confirmarNomeSimples}
              style={[
                estilos.modalEntrada,
                {
                  color: tema.texto,
                  borderColor: tema.borda,
                  backgroundColor: comAlfa(tema.acento || tema.primaria, 0.04),
                },
              ]}
            />
            <View style={estilos.modalAcoes}>
              <Botao
                titulo={t('modo.nameCancel')}
                tema={tema}
                tipo="secundario"
                onPress={() => setNomeModalAberto(false)}
                desabilitado={iniciandoSimples}
                style={estilos.modalBotao}
              />
              <Botao
                titulo={
                  iniciandoSimples
                    ? t('modo.creating')
                    : t('modo.nameStart')
                }
                tema={tema}
                tipo="destaque"
                onPress={confirmarNomeSimples}
                desabilitado={
                  iniciandoSimples || nomeSimples.trim().length < 2
                }
                style={estilos.modalBotao}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  tela: {
    flex: 1,
  },
  conteudo: {
    padding: ESPACO.lg,
    paddingBottom: ESPACO.xxl,
  },
  acessoRapido: {
    marginTop: ESPACO.md,
  },
  acessoRapidoTitulo: {
    fontSize: 18,
    fontWeight: '900',
  },
  acessoRapidoTexto: {
    marginTop: ESPACO.xs,
    fontSize: 13,
    lineHeight: 19,
  },
  acessoRapidoAcoes: {
    marginTop: ESPACO.md,
    gap: ESPACO.sm,
  },
  acessoRapidoBotao: {
    width: '100%',
  },
  centro: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: ESPACO.xl,
  },
  titulo: {
    fontSize: FONTE.titulo,
    fontWeight: '900',
    textAlign: 'center',
  },
  botaoVoltar: {
    marginTop: ESPACO.lg,
    minWidth: 180,
  },
  hero: {
    borderRadius: RAIO.xl,
    padding: ESPACO.xl,
    overflow: 'hidden',
  },
  heroCena: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.32,
  },
  heroImagem: {
    resizeMode: 'cover',
  },
  heroEmblema: {
    alignSelf: 'flex-start',
  },
  heroNome: {
    color: '#FFFFFF',
    fontSize: FONTE.grande,
    fontWeight: '900',
    marginTop: ESPACO.md,
    letterSpacing: -0.6,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  heroSubtitulo: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: FONTE.corpo,
    fontWeight: '700',
    marginTop: 2,
  },
  heroDescricao: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: FONTE.corpo,
    lineHeight: 21,
    marginTop: ESPACO.md,
  },
  heroRodape: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: ESPACO.sm,
    marginTop: ESPACO.lg,
  },
  secao: {
    marginTop: ESPACO.xl,
  },
  textoSecao: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
    marginTop: ESPACO.xs,
    marginBottom: ESPACO.md,
  },
  modoAtivo: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '800',
    marginTop: ESPACO.xs,
  },
  aviso: {
    marginBottom: ESPACO.md,
  },
  cartaoEpilogo: {
    marginTop: ESPACO.md,
  },
  cartaoDesafio: {
    marginTop: ESPACO.md,
    padding: 0,
    overflow: 'hidden',
  },
  corpoDesafio: {
    padding: ESPACO.lg,
  },
  lembrete: {
    marginTop: ESPACO.xl,
    borderWidth: 1,
    borderRadius: 16,
    padding: ESPACO.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.md,
  },
  lembreteIcone: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lembreteEmoji: {
    fontSize: 18,
  },
  lembreteInfo: {
    flex: 1,
  },
  lembreteTitulo: {
    fontSize: FONTE.corpo,
    fontWeight: '800',
  },
  lembreteTexto: {
    fontSize: FONTE.pequena,
    lineHeight: 18,
    marginTop: 2,
  },
  lembreteSeta: {
    fontSize: 24,
    fontWeight: '800',
  },
  tituloDesafio: {
    fontSize: FONTE.media,
    fontWeight: '900',
    marginTop: ESPACO.xs,
  },
  textoDesafio: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
    marginTop: ESPACO.sm,
  },
  tagsDesafio: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: ESPACO.xs,
    marginTop: ESPACO.md,
  },
  botoesDesafio: {
    flexDirection: 'row',
    gap: ESPACO.sm,
    marginTop: ESPACO.lg,
  },
  botaoDesafioAcao: {
    flex: 1.25,
  },
  botaoRanking: {
    flex: 1,
  },
  textoBotaoDesafio: {
    fontSize: 13,
  },
  botaoDesafio: {
    marginTop: ESPACO.lg,
  },
  ajudaDesafio: {
    fontSize: 11,
    lineHeight: 17,
    marginTop: ESPACO.sm,
  },
  chamaDesafio: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.sm,
    borderWidth: 1,
    borderRadius: RAIO.md,
    paddingHorizontal: ESPACO.md,
    paddingVertical: ESPACO.sm,
    marginTop: ESPACO.md,
  },
  chamaDesafioTexto: {
    flex: 1,
    fontSize: FONTE.pequena,
    fontWeight: '700',
    lineHeight: 17,
  },
  regrasTemporada: {
    fontSize: 11,
    lineHeight: 17,
    marginTop: ESPACO.xs,
    fontWeight: '600',
  },
  cartaoTemporada: {
    marginTop: ESPACO.md,
    gap: ESPACO.sm,
  },
  tituloTemporada: {
    fontSize: FONTE.media,
    fontWeight: '900',
    marginTop: ESPACO.xs,
  },
  etiquetaTemporada: {
    marginTop: ESPACO.xs,
  },
  botaoResgatarTemporada: {
    marginTop: ESPACO.sm,
  },
  textoEpilogo: {
    fontSize: FONTE.corpo,
    lineHeight: 22,
    marginTop: ESPACO.sm,
  },
  botaoEpilogo: {
    marginTop: ESPACO.lg,
  },
  textoAviso: {
    fontSize: FONTE.corpo,
    fontWeight: '600',
  },
  carregando: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.sm,
    paddingVertical: ESPACO.lg,
  },
  textoCarregando: {
    fontSize: FONTE.pequena,
  },
  vazio: {
    alignItems: 'center',
    paddingVertical: ESPACO.xl,
  },
  vazioEmoji: {
    fontSize: 32,
    marginBottom: ESPACO.sm,
  },
  vazioTitulo: {
    fontSize: FONTE.media,
    fontWeight: '800',
  },
  vazioTexto: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: ESPACO.xs,
    maxWidth: 300,
  },
  listaPersonagens: {
    gap: ESPACO.md,
  },
  linhaPersonagem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: ESPACO.sm,
  },
  infoPersonagem: {
    flex: 1,
    marginRight: ESPACO.sm,
  },
  nomePersonagem: {
    fontSize: FONTE.media,
    fontWeight: '900',
  },
  estiloPersonagem: {
    fontSize: FONTE.pequena,
    marginTop: 2,
  },
  dataPersonagem: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  vidaLinha: {
    marginTop: ESPACO.md,
  },
  vidaTexto: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: ESPACO.xs,
  },
  vidaValor: {
    fontSize: FONTE.pequena,
    fontWeight: '800',
  },
  acoesPersonagem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.sm,
    marginTop: ESPACO.md,
  },
  botaoContinuar: {
    flex: 1,
    minHeight: 42,
    paddingVertical: ESPACO.sm,
  },
  botaoExcluir: {
    paddingHorizontal: ESPACO.md,
    paddingVertical: ESPACO.sm,
  },
  textoExcluir: {
    fontSize: FONTE.pequena,
    fontWeight: '700',
  },
  botaoCriar: {
    marginTop: ESPACO.lg,
  },
  linhaEstilos: {
    gap: ESPACO.md,
    paddingRight: ESPACO.lg,
  },
  cartaoEstilo: {
    width: 230,
    borderWidth: 1,
    borderRadius: RAIO.md,
    padding: ESPACO.lg,
  },
  nomeEstilo: {
    fontSize: FONTE.media,
    fontWeight: '800',
  },
  textoEstilo: {
    fontSize: FONTE.pequena,
    lineHeight: 18,
    marginTop: ESPACO.xs,
  },
  atributoEstilo: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginTop: ESPACO.sm,
    textTransform: 'uppercase',
  },
  listaLocais: {
    gap: ESPACO.sm,
  },
  local: {
    borderWidth: 1,
    borderRadius: RAIO.md,
    padding: ESPACO.md,
  },
  localTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ESPACO.sm,
  },
  nomeLocal: {
    flex: 1,
    fontSize: FONTE.corpo,
    fontWeight: '800',
  },
  textoLocal: {
    fontSize: FONTE.pequena,
    lineHeight: 18,
    marginTop: ESPACO.xs,
  },
  modoCartao: {
    gap: ESPACO.sm,
  },
  modoAjuda: {
    fontSize: FONTE.pequena,
    lineHeight: 18,
  },
  modoOpcoes: {
    flexDirection: 'row',
    gap: ESPACO.sm,
  },
  modoOpcao: {
    flex: 1,
    borderWidth: 1.5,
    borderRadius: RAIO.md,
    padding: ESPACO.md,
    gap: ESPACO.xs,
  },
  modoOpcaoTitulo: {
    fontSize: FONTE.media,
    fontWeight: '900',
  },
  modoOpcaoTexto: {
    fontSize: 12,
    lineHeight: 17,
  },
  modalFundo: {
    flex: 1,
    backgroundColor: 'rgba(2,20,31,0.55)',
    justifyContent: 'center',
  },
  modalCartao: {
    borderWidth: 1,
    borderRadius: RAIO.lg,
    padding: ESPACO.lg,
    gap: ESPACO.sm,
    margin: ESPACO.lg,
  },
  modalTitulo: {
    fontSize: FONTE.media,
    fontWeight: '900',
  },
  modalTexto: {
    fontSize: FONTE.pequena,
    lineHeight: 18,
  },
  modalEntrada: {
    borderWidth: 1,
    borderRadius: RAIO.md,
    minHeight: 46,
    paddingHorizontal: ESPACO.md,
    fontSize: FONTE.corpo,
    marginTop: ESPACO.xs,
  },
  modalAcoes: {
    flexDirection: 'row',
    gap: ESPACO.sm,
    marginTop: ESPACO.sm,
  },
  modalBotao: {
    flex: 1,
  },
});
