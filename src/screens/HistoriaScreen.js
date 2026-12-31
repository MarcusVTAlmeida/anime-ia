import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import Text from '../ui/Texto';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useGame } from '../navigation/GameContext';
import { ehItemConsumivel } from '../engine/estado';
import { removerPersonagem } from '../services/gameStorage';
import { removerEpilogoPendente } from '../services/firebaseSync';
import { denunciarCenaConteudo } from '../services/denunciasConteudo';
import { removerMundo } from '../services/worldStorage';
import {
  BarraVida,
  Botao,
  Cartao,
  Etiqueta,
  Rotulo,
  TituloSecao,
} from '../ui/components';
import {
  armasDoInventario,
  descreverHaki,
  formatarNumero,
} from '../ui/poderes';
import { obterTermosUniverso } from '../universes/termos';
import Skeleton from '../ui/Skeleton';
import { registrarEvento } from '../services/telemetria';
import {
  definirNarradorAtivo,
  narradorAtivo,
  narradorDisponivel,
  narrarTexto,
  pararNarracao,
} from '../services/narrador';
import { useIsFocused } from '@react-navigation/native';
import { useIdioma } from '../i18n';
import useAlturaCabecalho from '../ui/useAlturaCabecalho';
import { iniciarTrilha, pararTrilha } from '../services/audio';
import { humorDaCena } from '../services/trilhaAdaptativa';
import { ESPACO, FONTE, RAIO, comAlfa } from '../ui/tema';
import CartaoMomento from '../ui/CartaoMomento';
import ConviteAnuncioPremiado from '../ads/ConviteAnuncioPremiado';

function TelaStatus({ tema, children }) {
  return (
    <SafeAreaView
      style={[estilos.tela, { backgroundColor: tema.fundo }]}
      edges={['left', 'right']}
    >
      <View style={estilos.centro}>{children}</View>
    </SafeAreaView>
  );
}

export default function HistoriaScreen({ navigation }) {
  const {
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
    preparandoAbertura,
    mortePendente,
    finalizando,
    aceitarFim,
    reviverComAnuncio,
    executarTurno,
    executarAcaoCombate,
    usarItem,
    limparErro,
  } = useGame();

  const { t, idioma, traduzir: tr } = useIdioma();
  const focado = useIsFocused();
  const termos = obterTermosUniverso(universo);
  const alturaCabecalho = useAlturaCabecalho();
  const [entrada, setEntrada] = useState('');
  const [humorForcado, setHumorForcado] = useState(null);
  const [narradorLigado, setNarradorLigado] = useState(false);
  const vozDisponivel = narradorDisponivel();
  const [campoAcaoAberto, setCampoAcaoAberto] = useState(false);
  const [appAtivo, setAppAtivo] = useState(
    () =>
      AppState.currentState !== 'background' &&
      AppState.currentState !== 'inactive',
  );
  const [reiniciando, setReiniciando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [itensModalAberto, setItensModalAberto] = useState(false);
  const [painelAberto, setPainelAberto] = useState(false);
  const [momento, setMomento] = useState(null);
  const [compartilhandoImagem, setCompartilhandoImagem] = useState(false);
  const cardRef = useRef(null);
  const scrollRef = useRef(null);
  const ultimaAcaoRef = useRef('');
  const fadeNarrativa = useRef(new Animated.Value(1)).current;
  const respostaEmAndamento = pensando || preparandoAbertura;
  const slideNarrativa = fadeNarrativa.interpolate({
    inputRange: [0, 1],
    outputRange: [10, 0],
  });

  useEffect(() => {
    if (!campanha?.narrativaAtual) {
      return;
    }
    fadeNarrativa.setValue(0);
    Animated.timing(fadeNarrativa, {
      toValue: 1,
      duration: 380,
      useNativeDriver: true,
    }).start();
  }, [campanha?.narrativaAtual, fadeNarrativa]);

  useEffect(() => {
    let ativo = true;
    narradorAtivo().then(valor => {
      if (ativo) {
        setNarradorLigado(valor);
      }
    });
    return () => {
      ativo = false;
      pararNarracao();
    };
  }, []);

  useEffect(() => {
    if (!narradorLigado || !campanha?.narrativaAtual) {
      return;
    }
    narrarTexto(campanha.narrativaAtual, idioma);
  }, [campanha?.narrativaAtual, narradorLigado, idioma]);

  useEffect(() => {
    const inscricao = AppState.addEventListener?.('change', estado => {
      setAppAtivo(estado === 'active');
      if (estado !== 'active') {
        pararNarracao();
      }
    });
    return () => {
      inscricao?.remove?.();
    };
  }, []);

  useEffect(() => {
    const cancelar = navigation?.addListener?.('blur', () => {
      pararNarracao();
    });
    return () => {
      if (typeof cancelar === 'function') {
        cancelar();
      } else {
        cancelar?.remove?.();
      }
    };
  }, [navigation]);

  // A trilha só toca enquanto a História está em foco, o app está aberto e
  // existe uma aventura carregada. Ao sair da aba, minimizar ou desligar a
  // preferência, pararTrilha encerra o áudio remoto e o loop local.
  useEffect(() => {
    if (!focado || !appAtivo || !campanha) {
      pararTrilha();
      return;
    }
    const base = humorDaCena({ campanha, mundo, personagem, mortePendente });
    const forcado =
      humorForcado && humorForcado.ate > Date.now() ? humorForcado.humor : null;
    iniciarTrilha(base === 'epilogo' ? 'epilogo' : forcado || base);
  }, [focado, appAtivo, campanha, mundo, personagem, mortePendente, humorForcado]);

  useEffect(() => {
    if (!humorForcado) {
      return undefined;
    }
    const restante = Math.max(0, humorForcado.ate - Date.now());
    const timer = setTimeout(() => setHumorForcado(null), restante);
    return () => clearTimeout(timer);
  }, [humorForcado]);

  useEffect(
    () => () => {
      pararTrilha();
    },
    [],
  );

  async function enviarDenunciaCena(motivo) {
    try {
      await denunciarCenaConteudo({
        universoId,
        personagemId: personagem?.id,
        narrativa: campanha?.narrativaAtual,
        motivo,
      });
      Alert.alert(t('cena.denunciar'), t('cena.denunciaEnviada'));
    } catch {
      Alert.alert(t('cena.denunciar'), t('cena.denunciaErro'));
    }
  }

  function denunciarCenaAtual() {
    Alert.alert(t('cena.denunciarTitulo'), t('cena.denunciarTexto'), [
      {
        text: t('cena.motivoOfensivo'),
        onPress: () => enviarDenunciaCena('ofensivo'),
      },
      {
        text: t('cena.motivoImproprio'),
        onPress: () => enviarDenunciaCena('improprio'),
      },
      { text: t('conta.cancel'), style: 'cancel' },
    ]);
  }

  async function alternarNarrador() {
    const novo = !narradorLigado;
    setNarradorLigado(novo);
    await definirNarradorAtivo(novo);
    if (novo) {
      narrarTexto(campanha?.narrativaAtual, idioma);
    } else {
      pararNarracao();
    }
  }

  useEffect(() => {
    if (!respostaEmAndamento) {
      setSegundos(0);
      return undefined;
    }

    const inicio = Date.now();
    setSegundos(0);
    const id = setInterval(() => {
      setSegundos(Math.floor((Date.now() - inicio) / 1000));
    }, 250);

    return () => clearInterval(id);
  }, [respostaEmAndamento]);

  const localId = mundo?.jogador?.localAtual || campanha?.localAtual;
  const local = universo?.locais?.find(item => item.id === localId);
  const ilha = universo?.knowledge?.getIsland?.(localId);
  const nomeLocal = ilha?.nome || local?.nome || 'Local desconhecido';
  const turnoAtual = campanha?.memoria?.totalTurnos || 0;
  const aberturaLocal =
    turnoAtual === 0 && campanha?.aberturaIA?.status !== 'gerada';
  const escolhasSugeridas = (campanha?.escolhasAtuais || []).slice(0, 3);
  const combateAtivo = Boolean(mundo?.combate?.ativo);
  const inimigoCombate = mundo?.combate?.inimigo || null;
  const turnoCombate = Number(mundo?.combate?.turno) || 1;
  const frutaId = mundo?.jogador?.fruta;
  const fruta = frutaId ? universo?.knowledge?.getFruta?.(frutaId) : null;
  const origemJogador = mundo?.jogador?.origemNome || null;
  const tracosJogador = Array.isArray(mundo?.jogador?.tracos)
    ? mundo.jogador.tracos
    : [];
  const podeUsarEnergia = mundo?.jogador?.podeUsarEnergia !== false;
  const inventario = Array.isArray(personagem?.inventario)
    ? personagem.inventario
    : [];
  const itensCura = inventario.filter(ehItemConsumivel);
  const itensResumo = inventario.length
    ? `${inventario.slice(0, 4).join(' · ')}${
        inventario.length > 4
          ? ` · +${inventario.length - 4}`
          : ''
      }`
    : 'Nenhum item';

  useEffect(() => {
    const id = setTimeout(() => {
      if (pensando || erroTurno) {
        scrollRef.current?.scrollToEnd({ animated: true });
      } else {
        scrollRef.current?.scrollTo({ y: 0, animated: true });
      }
    }, 120);
    return () => clearTimeout(id);
  }, [campanha?.narrativaAtual, pensando, erroTurno]);

  async function enviar(acao) {
    const texto = String(acao || '').trim();
    if (!texto || pensando) {
      return;
    }

    ultimaAcaoRef.current = texto;
    const resultado = await executarTurno(texto);
    if (resultado?.ok) {
      ultimaAcaoRef.current = '';
      setEntrada('');
      setCampoAcaoAberto(false);
      if (Array.isArray(resultado.missoesConcluidas) && resultado.missoesConcluidas.length) {
        const titulos = resultado.missoesConcluidas
          .map(item => item.titulo)
          .filter(Boolean)
          .join(', ');
        const recompensa = resultado.recompensaMissoes || {};
        const moeda =
          personagem?.nomeMoeda ||
          universo?.config?.criacao?.nomeMoeda ||
          '';
        const partes = [
          `${recompensa.xp || 0} XP`,
          recompensa.moeda
            ? `${recompensa.moeda} ${moeda}`.trim()
            : null,
        ]
          .filter(Boolean)
          .join(' · ');
        Alert.alert(
          tr('Missão concluída!'),
          `${titulos}\n${tr('Recompensa:')} ${partes}${
            resultado.subiuNivelMissoes ? `\n${t('temporada.levelUp')}` : ''
          }`,
        );
      }
    }
  }

  async function enviarCombate(tipo) {
    if (pensando) {
      return;
    }
    const texto = t(`combate.${tipo}`);
    ultimaAcaoRef.current = texto;
    const resultado = await executarAcaoCombate(tipo);
    if (resultado?.ok) {
      ultimaAcaoRef.current = '';
      setEntrada('');
      setCampoAcaoAberto(false);
      if (resultado.combate?.resultado === 'vitoria') {
        setHumorForcado({ humor: 'vitoria', ate: Date.now() + 9000 });
      }
    }
  }

  async function usarItemNaHistoria(item) {
    if (pensando) {
      return;
    }
    const resultado = await usarItem(item);
    if (resultado.ok) {
      Alert.alert(
        tr('Item usado'),
        tr(`Você recuperou ${resultado.cura} de vida.`),
      );
    } else if (resultado.aviso) {
      Alert.alert(tr('Item'), tr(resultado.aviso));
    }
  }

  async function compartilharMomento() {
    const trechoBruto = String(campanha?.narrativaAtual || '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!trechoBruto) {
      return;
    }

    const trecho =
      trechoBruto.length > 520
        ? `${trechoBruto.slice(0, 517)}...`
        : trechoBruto;
    const armas = armasDoInventario(inventario);
    const hakiTexto = descreverHaki(
      mundo?.jogador?.haki,
      universo?.knowledge,
      termos.hakiTipos,
    );
    const nenhuma = tr('nenhuma');
    const linhas = [
      `🍈 ${tr(termos.fruta)}: ${fruta?.nome || nenhuma}`,
      `🥋 ${tr(termos.haki)}: ${hakiTexto}`,
      `⚔️ ${tr(`${termos.arma}s`)}: ${
        armas.length ? armas.join(', ') : nenhuma
      }`,
      `💰 ${tr('Recompensa:')} ${formatarNumero(
        mundo?.jogador?.recompensa,
      )} ${tr(termos.unidadeRecompensa)} · ${t('combate.turn', {
        turno: turnoAtual,
      })}`,
    ];
    const mensagem = [
      `✨ ${personagem.nome} — ${nomeLocal}`,
      '',
      `"${trecho}"`,
      '',
      ...linhas,
      '',
      tr('Crie sua própria história no AnimeIA.'),
    ].join('\n');

    setMomento({
      mensagem,
      titulo: tr('Meu momento no AnimeIA'),
      trecho,
      linhas,
      localNome: nomeLocal,
      personagemNome: personagem.nome,
    });
    registrarEvento('share_card_opened', { origem: 'momento', universoId });
  }

  async function compartilharTextoMomento() {
    if (!momento) {
      return;
    }
    try {
      await Share.share({
        message: momento.mensagem,
        title: momento.titulo,
      });
      registrarEvento('share_clicked', { origem: 'momento', universoId });
      setMomento(null);
    } catch {
      // Compartilhamento cancelado ou indisponível; a cena continua.
    }
  }

  async function compartilharImagemMomento() {
    if (!momento || compartilhandoImagem) {
      return;
    }
    setCompartilhandoImagem(true);
    try {
      // Módulos nativos pesados só são carregados quando a imagem é compartilhada.
      const { captureRef } = require('react-native-view-shot');
      const moduloShare = require('react-native-share');
      const ShareArquivo = moduloShare.default || moduloShare;
      await new Promise(resolve => setTimeout(resolve, 120));
      const uri = await captureRef(cardRef, {
        format: 'png',
        quality: 1,
        result: 'tmpfile',
        width: 1080,
        height: 1920,
        sizeUnit: 'px',
      });
      await ShareArquivo.open({
        title: momento.titulo,
        subject: momento.titulo,
        message: momento.mensagem,
        url: uri,
        type: 'image/png',
        filename: 'animeia-momento.png',
        failOnCancel: false,
      });
      registrarEvento('share_clicked', {
        origem: 'momento-imagem',
        universoId,
      });
      setMomento(null);
    } catch {
      Alert.alert(
        tr('Não foi possível gerar a imagem'),
        tr('Compartilhando o momento em texto.'),
      );
      await compartilharTextoMomento();
    } finally {
      setCompartilhandoImagem(false);
    }
  }

  async function comecarNovaHistoria() {
    if (!personagem?.id || reiniciando) {
      return;
    }

    setReiniciando(true);

    try {
      await removerPersonagem(personagem.id);
      await removerMundo(universoId, personagem.id);
      await removerEpilogoPendente(universoId);
      const pai = navigation.getParent?.();
      if (pai?.replace) {
        pai.replace('Criacao', { universoId });
      } else {
        navigation.navigate('Criacao', { universoId });
      }
    } catch {
      setReiniciando(false);
      Alert.alert(
        tr('Não foi possível começar outra história'),
        tr(
          'Os dados da aventura anterior não puderam ser removidos. Tente novamente.',
        ),
      );
    }
  }

  if (carregando) {
    return (
      <SafeAreaView
        style={[estilos.tela, { backgroundColor: tema.fundo }]}
        edges={['left', 'right']}
      >
        <ScrollView
          contentContainerStyle={estilos.esqueletoConteudo}
          showsVerticalScrollIndicator={false}
        >
          <Skeleton tema={tema} width="42%" height={22} />
          <Skeleton tema={tema} width="70%" height={28} />
          <View
            style={[
              estilos.esqueletoCartao,
              {
                backgroundColor: tema.superficie,
                borderColor: tema.borda,
              },
            ]}
          >
            <Skeleton tema={tema} width="38%" height={16} />
            <Skeleton tema={tema} height={10} />
            <Skeleton tema={tema} width="80%" height={14} />
            <Skeleton tema={tema} width="60%" height={14} />
          </View>
          <View
            style={[
              estilos.esqueletoCartao,
              {
                backgroundColor: tema.superficie,
                borderColor: tema.borda,
              },
            ]}
          >
            <Skeleton tema={tema} width="30%" height={12} />
            <Skeleton tema={tema} height={14} />
            <Skeleton tema={tema} width="94%" height={14} />
            <Skeleton tema={tema} width="88%" height={14} />
            <Skeleton tema={tema} width="72%" height={14} />
          </View>
          <Skeleton tema={tema} height={56} />
          <Skeleton tema={tema} height={56} />
          <Text style={[estilos.esqueletoTexto, { color: tema.textoSecundario }]}>
            {preparandoAbertura
              ? `Tecendo o prólogo... ${segundos}s`
              : 'Abrindo o diário de bordo...'}
          </Text>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (erroCarga || !personagem || !campanha) {
    return (
      <TelaStatus tema={tema}>
        <Text style={estilos.statusEmoji}>🧭</Text>
        <Text style={[estilos.statusTitulo, { color: tema.texto }]}>
          Não foi possível abrir a história
        </Text>
        <Text style={[estilos.statusTexto, { color: tema.textoSecundario }]}>
          {erroCarga || 'A campanha ainda não está pronta.'}
        </Text>
        <Botao
          titulo="Voltar ao universo"
          tema={tema}
          onPress={() => navigation.goBack()}
          style={estilos.botaoStatus}
        />
      </TelaStatus>
    );
  }

  if (mortePendente) {
    return (
      <SafeAreaView
        style={[estilos.tela, { backgroundColor: tema.fundo }]}
        edges={['left', 'right']}
      >
        <ScrollView
          contentContainerStyle={estilos.conteudo}
          showsVerticalScrollIndicator={false}
        >
          <View style={estilos.cabecalho}>
            <View style={estilos.cabecalhoInfo}>
              <Rotulo tema={tema}>{tr('FIM DA JORNADA')}</Rotulo>
              <Text style={[estilos.local, { color: tema.texto }]}>
                {personagem.nome}
              </Text>
            </View>
            <Etiqueta
              texto={tr('CAIU')}
              cor={tema.vida}
              fundo={comAlfa(tema.vida, 0.1)}
            />
          </View>

          <Cartao tema={tema} destaque style={estilos.narrativa}>
            <Text style={[estilos.tituloMorte, { color: tema.texto }]}>
              {t('morte.title')}
            </Text>
            <Text
              style={[
                estilos.textoMorte,
                { color: tema.textoSecundario },
              ]}
            >
              {t('morte.text')}
            </Text>

            {erroTurno ? (
              <Text style={[estilos.erroMorte, { color: tema.vida }]}>
                {erroTurno}
              </Text>
            ) : null}

            <ConviteAnuncioPremiado
              tema={tema}
              onRecompensa={reviverComAnuncio}
            />

            <Botao
              titulo={
                finalizando ? t('morte.finishing') : t('morte.accept')
              }
              tema={tema}
              tipo="secundario"
              onPress={aceitarFim}
              desabilitado={finalizando}
              style={estilos.botaoStatus}
            />
          </Cartao>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (campanha.epilogo) {
    return (
      <SafeAreaView
        style={[estilos.tela, { backgroundColor: tema.fundo }]}
        edges={['left', 'right']}
      >
        <ScrollView
          contentContainerStyle={estilos.conteudo}
          showsVerticalScrollIndicator={false}
        >
          <View style={estilos.cabecalho}>
            <View style={estilos.cabecalhoInfo}>
              <Rotulo tema={tema}>
                {campanha.objetivoConcluido
                  ? tr('Objetivo concluído')
                  : 'FIM DA JORNADA'}
              </Rotulo>
              <Text style={[estilos.local, { color: tema.texto }]}>
                {personagem.nome}
              </Text>
            </View>
            <Etiqueta
              texto={campanha.objetivoConcluido ? tr('VITÓRIA') : 'EPÍLOGO'}
              cor={tema.acento || tema.primaria}
              fundo={comAlfa(tema.acento || tema.primaria, 0.1)}
            />
          </View>

          <Cartao tema={tema} style={estilos.narrativa}>
            <Text style={[estilos.textoNarrativa, { color: tema.texto }]}>
              {campanha.epilogo}
            </Text>
            <View style={[estilos.assinatura, { borderTopColor: tema.borda }]}>
              <Text
                style={[
                  estilos.assinaturaTexto,
                  { color: tema.textoSecundario },
                ]}
              >
                {tr(
                  campanha.objetivoConcluido
                    ? 'Objetivo concluído. A história continua.'
                    : 'A jornada deste personagem terminou. A história continua.',
                )}
              </Text>
            </View>
          </Cartao>

          <Botao
            titulo={
              reiniciando ? 'Preparando nova história...' : 'Começar nova história'
            }
            tema={tema}
            tipo="destaque"
            onPress={comecarNovaHistoria}
            desabilitado={reiniciando}
            style={estilos.botaoStatus}
          />
        </ScrollView>
      </SafeAreaView>
    );
  }

  const config = universo.config;
  const textos = config.textos || {};

  return (
    <SafeAreaView
      style={[estilos.tela, { backgroundColor: tema.fundo }]}
      edges={['left', 'right']}
    >
      <KeyboardAvoidingView
        style={estilos.tela}
        behavior="padding"
        keyboardVerticalOffset={alturaCabecalho}
      >
        <ScrollView
          ref={scrollRef}
          style={estilos.rolagem}
          contentContainerStyle={estilos.conteudo}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={estilos.cabecalho}>
            <View style={estilos.cabecalhoInfo}>
              <Rotulo tema={tema}>
                {turnoAtual === 0
                  ? textos.narrativaInicialTitulo || 'Prólogo'
                  : `TURNO ${turnoAtual}`}
              </Rotulo>
              <Text style={[estilos.local, { color: tema.texto }]}>
                {nomeLocal}
              </Text>
            </View>
            <View style={estilos.cabecalhoAcoes}>
              <Etiqueta
                texto={personagem.nome}
                cor={tema.acento || tema.primaria}
                fundo={comAlfa(tema.acento || tema.primaria, 0.1)}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('historia.options')}
                accessibilityState={{ expanded: painelAberto }}
                hitSlop={8}
                onPress={() => setPainelAberto(aberto => !aberto)}
                style={({ pressed }) => [
                  estilos.botaoPainel,
                  {
                    backgroundColor: painelAberto
                      ? (tema.acento || tema.primaria)
                      : tema.superficie,
                    borderColor: painelAberto ? (tema.acento || tema.primaria) : tema.borda,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    estilos.botaoPainelTexto,
                    painelAberto
                      ? estilos.botaoPainelTextoAberto
                      : { color: tema.acento || tema.primaria },
                  ]}
                >
                  {painelAberto ? '×' : '⋯'}
                </Text>
              </Pressable>
            </View>
          </View>

          {painelAberto ? (
            <View
              style={[
                estilos.painelOpcoes,
                {
                  backgroundColor: tema.superficie,
                  borderColor: tema.borda,
                },
              ]}
            >
              <Text style={[estilos.painelTitulo, { color: tema.texto }]}>
                {t('historia.options')}
              </Text>
              <Text
                style={[
                  estilos.painelDica,
                  { color: tema.textoSecundario },
                ]}
              >
                {t('historia.optionsHint')}
              </Text>

              <View style={estilos.atalhos}>
            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate('Ficha')}
              style={[
                estilos.atalho,
                {
                  backgroundColor: comAlfa(tema.acento || tema.primaria, 0.08),
                  borderColor: comAlfa(tema.acento || tema.primaria, 0.25),
                },
              ]}
            >
              <Text style={[estilos.atalhoTexto, { color: tema.acento || tema.primaria }]}>
                📋 {t('tabs.ficha')}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate('Missoes')}
              style={[
                estilos.atalho,
                {
                  backgroundColor: comAlfa(tema.dourado || tema.primaria, 0.1),
                  borderColor: comAlfa(
                    tema.dourado || tema.primaria,
                    0.28,
                  ),
                },
              ]}
            >
              <Text
                style={[
                  estilos.atalhoTexto,
                  { color: tema.dourado || tema.primaria },
                ]}
              >
                🎯 {t('tabs.missoes')}
              </Text>
            </Pressable>
              </View>

              <View
                style={[
                  estilos.statusPersonagem,
                  {
                    backgroundColor: tema.superficie,
                    borderColor: tema.borda,
                  },
                ]}
              >
            <View style={estilos.statusLinha}>
              <View style={estilos.statusVidaInfo}>
                <View style={estilos.statusTileCabecalho}>
                  <Text style={estilos.statusIcone}>❤️</Text>
                  <Rotulo tema={tema}>VIDA</Rotulo>
                </View>
                <Text
                  style={[estilos.statusVidaValor, { color: tema.texto }]}
                >
                  {personagem.vida}
                  <Text
                    style={[
                      estilos.statusVidaMaxima,
                      { color: tema.textoSecundario },
                    ]}
                  >
                    {' '}
                    / {personagem.vidaMaxima}
                  </Text>
                </Text>
              </View>

              <View
                style={[estilos.statusDivisor, { backgroundColor: tema.borda }]}
              />

              <View style={estilos.statusFruta}>
                <View style={estilos.statusTileCabecalho}>
                  <Text style={estilos.statusIcone}>🍈</Text>
                  <Rotulo tema={tema}>
                    {tr(termos.frutaLongo).toUpperCase()}
                  </Rotulo>
                </View>
                <Text
                  numberOfLines={1}
                  style={[estilos.statusFrutaNome, { color: tema.texto }]}
                >
                  {fruta?.nome || 'Nenhuma'}
                </Text>
              </View>
            </View>

            <BarraVida
              vida={personagem.vida}
              vidaMaxima={personagem.vidaMaxima}
              tema={tema}
              altura={10}
            />

            {origemJogador ? (
              <Text
                style={[
                  estilos.statusOrigem,
                  { color: tema.textoSecundario },
                ]}
              >
                {`${tr('Origem')}: ${tr(origemJogador)}${
                  tracosJogador.length
                    ? ` · ${tr('Traços raros')}: ${tracosJogador
                        .map(traco => tr(traco.nome))
                        .join(', ')}`
                    : ''
                }${
                  podeUsarEnergia ? '' : ` · ${tr(termos.semEnergia)}`
                }`}
              </Text>
            ) : null}

            <Pressable
              accessibilityRole={inventario.length ? 'button' : undefined}
              accessibilityLabel={
                inventario.length ? 'Abrir inventário completo' : undefined
              }
              disabled={!inventario.length}
              onPress={() => {
                if (inventario.length) {
                  setItensModalAberto(true);
                }
              }}
              style={[
                estilos.statusItens,
                {
                  borderColor: comAlfa(tema.acento || tema.primaria, 0.14),
                  backgroundColor: comAlfa(tema.acento || tema.primaria, 0.035),
                },
              ]}
            >
              <View style={estilos.statusItensCabecalho}>
                <Text
                  style={[
                    estilos.statusItensRotulo,
                    { color: tema.acento || tema.primaria },
                  ]}
                >
                  🎒 ITENS ({inventario.length})
                </Text>
                {inventario.length ? (
                  <Text
                    style={[
                      estilos.statusItensAbrir,
                      { color: tema.acento || tema.primaria },
                    ]}
                  >
                    {inventario.length > 3 ? 'Ver todos ›' : 'Abrir ›'}
                  </Text>
                ) : null}
              </View>
              <Text
                numberOfLines={2}
                style={[estilos.statusItensLista, { color: tema.textoSecundario }]}
              >
                {itensResumo}
              </Text>
            </Pressable>
              <View style={estilos.acoesNarrativa}>
                <Botao
                  titulo="Compartilhar"
                  tema={tema}
                  tipo="secundario"
                  onPress={compartilharMomento}
                  style={estilos.acaoNarrativa}
                  textoStyle={estilos.textoAcaoNarrativa}
                />
                <Botao
                  titulo={
                    narradorLigado
                      ? `🔊 ${t('config.narratorOn')}`
                      : `🔇 ${t('config.narratorOff')}`
                  }
                  tema={tema}
                  tipo={narradorLigado ? 'primario' : 'secundario'}
                  onPress={alternarNarrador}
                  style={estilos.acaoNarrativa}
                  textoStyle={estilos.textoAcaoNarrativa}
                />
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('cena.denunciar')}
                onPress={denunciarCenaAtual}
                hitSlop={8}
                style={estilos.denunciarCena}
              >
                <Text
                  style={[
                    estilos.denunciarCenaTexto,
                    { color: tema.textoSecundario },
                  ]}
                >
                  {t('cena.denunciar')}
                </Text>
              </Pressable>

              {!vozDisponivel && narradorLigado ? (
                <Text
                  style={[estilos.avisoNarrador, { color: tema.aviso }]}
                >
                  🔈 Narração por voz indisponível neste aparelho (motor de voz
                  do Android não encontrado).
                </Text>
              ) : null}
            </View>
            </View>
          ) : null}

          {semConexao ? (
            <View
              style={[
                estilos.avisoOffline,
                {
                  borderColor: comAlfa(tema.aviso, 0.45),
                  backgroundColor: comAlfa(tema.aviso, 0.1),
                },
              ]}
            >
              <Text style={[estilos.avisoOfflineTexto, { color: tema.texto }]}>
                📶 {tr('ia.offlineFallback')}
              </Text>
            </View>
          ) : null}

          <Animated.View
            style={[
              estilos.narrativaWrap,
              {
                opacity: fadeNarrativa,
                transform: [{ translateY: slideNarrativa }],
              },
            ]}
          >
            <Cartao tema={tema} style={estilos.narrativa}>
              <View
                style={[
                  estilos.narrativaBarra,
                  { backgroundColor: tema.dourado },
                ]}
              />
            <Text style={[estilos.textoNarrativa, { color: tema.texto }]}>
              {campanha.narrativaAtual}
            </Text>
            <View style={[estilos.assinatura, { borderTopColor: tema.borda }]}>
              <Text
                style={[
                  estilos.assinaturaTexto,
                  { color: tema.textoSecundario },
                ]}
              >
                {combateAtivo
                  ? t('combate.engine')
                  : aberturaLocal
                  ? `${tr('Prólogo')} · ${config.nome}`
                  : config.nome}
              </Text>
            </View>
            </Cartao>
          </Animated.View>

          {erroTurno ? (
            <View
              style={[
                estilos.erro,
                {
                  borderColor: comAlfa(tema.vida, 0.4),
                  backgroundColor: comAlfa(tema.vida, 0.07),
                },
              ]}
            >
              <Text style={[estilos.erroTexto, { color: tema.vida }]}>
                {erroTurno}
              </Text>
              <View style={estilos.erroAcoes}>
                {ultimaAcaoRef.current ? (
                  <Text
                    onPress={() => enviar(ultimaAcaoRef.current)}
                    style={[estilos.erroAcaoTexto, { color: tema.acento || tema.primaria }]}
                  >
                    Tentar novamente
                  </Text>
                ) : null}
                <Text
                  onPress={limparErro}
                  style={[estilos.erroAcaoTexto, { color: tema.vida }]}
                >
                  Fechar
                </Text>
              </View>
            </View>
          ) : null}

          {pensando ? (
            <View
              style={[
                estilos.pensando,
                {
                  backgroundColor: comAlfa(tema.acento || tema.primaria, 0.06),
                  borderColor: comAlfa(tema.acento || tema.primaria, 0.18),
                },
              ]}
            >
              <ActivityIndicator color={tema.acento || tema.primaria} />
              <View style={estilos.pensandoInfo}>
                <Text
                  style={[estilos.pensandoTexto, { color: tema.acento || tema.primaria }]}
                >
                  O narrador está tecendo a próxima cena...
                </Text>
                <Text
                  style={[
                    estilos.pensandoDetalhe,
                    { color: tema.textoSecundario },
                  ]}
                >
                  {segundos}s
                </Text>
              </View>
            </View>
          ) : null}

          {combateAtivo ? (
            <View
              style={[
                estilos.combateCartao,
                {
                  backgroundColor: tema.superficie,
                  borderColor: comAlfa(tema.destaque || tema.vida, 0.4),
                },
              ]}
            >
              <View style={estilos.combateTopo}>
                <TituloSecao tema={tema}>
                  ⚔️ {t('combate.title')}
                </TituloSecao>
                <Etiqueta
                  texto={t('combate.turn', { turno: turnoCombate })}
                  cor={tema.destaque || tema.vida}
                  fundo={comAlfa(tema.destaque || tema.vida, 0.12)}
                />
              </View>
              <Text style={[estilos.combateInimigo, { color: tema.texto }]}>
                {inimigoCombate?.nome || t('combate.enemy')}
              </Text>
              <BarraVida
                vida={inimigoCombate?.vida || 0}
                vidaMaxima={inimigoCombate?.vidaMaxima || 1}
                tema={tema}
                altura={12}
              />
              <Text
                style={[estilos.combateVida, { color: tema.textoSecundario }]}
              >
                {`${t('combate.enemyHealth')}: ${
                  inimigoCombate?.vida || 0
                }/${inimigoCombate?.vidaMaxima || 1}`}
              </Text>
              <View style={estilos.combateBotoes}>
                <Botao
                  titulo={`⚔️ ${t('combate.attack')}`}
                  tema={tema}
                  tipo="destaque"
                  onPress={() => enviarCombate('atacar')}
                  desabilitado={pensando}
                  style={estilos.combateBotao}
                  textoStyle={estilos.combateBotaoTexto}
                />
                <Botao
                  titulo={`🛡️ ${t('combate.defend')}`}
                  tema={tema}
                  tipo="secundario"
                  onPress={() => enviarCombate('defender')}
                  desabilitado={pensando}
                  style={estilos.combateBotao}
                  textoStyle={estilos.combateBotaoTexto}
                />
                <Botao
                  titulo={`🏃 ${t('combate.flee')}`}
                  tema={tema}
                  tipo="secundario"
                  onPress={() => enviarCombate('fugir')}
                  desabilitado={pensando}
                  style={estilos.combateBotao}
                  textoStyle={estilos.combateBotaoTexto}
                />
              </View>
              {personagem.vida < personagem.vidaMaxima && itensCura.length ? (
                <View style={estilos.combateCura}>
                  <Text
                    style={[
                      estilos.combateCuraTitulo,
                      { color: tema.textoSecundario },
                    ]}
                  >
                    {tr('Itens de cura')}
                  </Text>
                  {itensCura.slice(0, 2).map(item => (
                    <Botao
                      key={item}
                      titulo={tr(`Usar ${item}`)}
                      tema={tema}
                      tipo="secundario"
                      onPress={() => usarItemNaHistoria(item)}
                      desabilitado={pensando}
                      style={estilos.combateBotao}
                      textoStyle={estilos.combateBotaoTexto}
                    />
                  ))}
                </View>
              ) : null}
              <Botao
                titulo="Fazer outra coisa…"
                tema={tema}
                tipo="fantasma"
                onPress={() => setCampoAcaoAberto(true)}
                desabilitado={pensando}
                style={estilos.botaoEscolha}
                textoStyle={estilos.textoEscolha}
              />
            </View>
          ) : (
          <View style={estilos.escolhas}>
            <TituloSecao tema={tema}>
              {textos.escolhasTitulo || 'O que você faz?'}
            </TituloSecao>
            {escolhasSugeridas.map((escolha, indice) => (
              <Pressable
                key={`${indice}-${escolha}`}
                accessibilityRole="button"
                disabled={pensando}
                onPress={() => enviar(escolha)}
                style={({ pressed }) => [
                  estilos.escolha,
                  {
                    backgroundColor: tema.superficie,
                    borderColor: tema.borda,
                    opacity: pensando ? 0.45 : pressed ? 0.82 : 1,
                    transform: [{ scale: pressed ? 0.99 : 1 }],
                  },
                ]}
              >
                <View
                  style={[
                    estilos.escolhaNumero,
                    { backgroundColor: comAlfa(tema.acento || tema.primaria, 0.1) },
                  ]}
                >
                  <Text
                    style={[estilos.escolhaNumeroTexto, { color: tema.acento || tema.primaria }]}
                  >
                    {indice + 1}
                  </Text>
                </View>
                <Text style={[estilos.escolhaTexto, { color: tema.texto }]}>
                  {escolha}
                </Text>
                <Text style={[estilos.escolhaSeta, { color: tema.acento || tema.primaria }]}>
                  ›
                </Text>
              </Pressable>
            ))}
            <Botao
              titulo="Fazer outra coisa…"
              tema={tema}
              tipo="fantasma"
              onPress={() => setCampoAcaoAberto(true)}
              desabilitado={pensando}
              style={estilos.botaoEscolha}
              textoStyle={estilos.textoEscolha}
            />
          </View>
          )}
        </ScrollView>

        {campoAcaoAberto ? (
          <View
            style={[
              estilos.areaAcao,
              {
                backgroundColor: tema.superficie,
                borderTopColor: tema.borda,
              },
            ]}
          >
            <View style={estilos.tituloAcao}>
              <TituloSecao tema={tema}>
                {textos.acaoLivreTitulo || 'Ação livre'}
              </TituloSecao>
              <Text style={[estilos.contador, { color: tema.textoSecundario }]}>
                {entrada.length}/300
              </Text>
            </View>
            <View style={estilos.linhaEntrada}>
              <TextInput
                value={entrada}
                onChangeText={valor => {
                  setEntrada(valor);
                  if (erroTurno) {
                    limparErro();
                  }
                }}
                placeholder={tr(
                  textos.placeholderAcao || 'Descreva sua ação...',
                )}
                placeholderTextColor={tema.textoSecundario}
                multiline
                maxLength={300}
                autoFocus
                style={[
                  estilos.entrada,
                  {
                    color: tema.texto,
                    borderColor: tema.borda,
                    backgroundColor: comAlfa(tema.acento || tema.primaria, 0.03),
                  },
                ]}
              />
              <Botao
                titulo={pensando ? '...' : 'Enviar'}
                tema={tema}
                onPress={() => enviar(entrada)}
                desabilitado={pensando || entrada.trim().length === 0}
                style={estilos.botaoEnviar}
                textoStyle={estilos.textoEnviar}
              />
            </View>
            <Text style={[estilos.dica, { color: tema.textoSecundario }]}>
              {textos.dica || 'Suas escolhas mudam a maré.'}
            </Text>
          </View>
        ) : null}
      </KeyboardAvoidingView>

      <Modal
        visible={itensModalAberto}
        transparent
        animationType="slide"
        onRequestClose={() => setItensModalAberto(false)}
      >
        <View style={estilos.modalFundo}>
          <View
            style={[
              estilos.modalCartao,
              { backgroundColor: tema.superficie },
            ]}
          >
            <View style={estilos.modalCabecalho}>
              <View style={estilos.modalCabecalhoInfo}>
                <Rotulo tema={tema}>INVENTÁRIO</Rotulo>
                <Text style={[estilos.modalTitulo, { color: tema.texto }]}>
                  Itens de {personagem.nome}
                </Text>
                <Text
                  style={[
                    estilos.modalContagem,
                    { color: tema.textoSecundario },
                  ]}
                >
                  {inventario.length} itens
                  {fruta ? ` · 1 ${tr(termos.frutaLongo)}` : ''}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={tr('Fechar inventário')}
                onPress={() => setItensModalAberto(false)}
                hitSlop={10}
              >
                <Text
                  style={[estilos.modalFechar, { color: tema.acento || tema.primaria }]}
                >
                  Fechar
                </Text>
              </Pressable>
            </View>

            <ScrollView
              style={estilos.modalLista}
              showsVerticalScrollIndicator={false}
            >
              {fruta ? (
                <View
                  style={[
                    estilos.modalItem,
                    {
                      borderColor: tema.borda,
                      backgroundColor: comAlfa(tema.acento || tema.primaria, 0.06),
                    },
                  ]}
                >
                  <Text style={estilos.modalItemEmoji}>🍎</Text>
                  <View style={estilos.modalItemInfo}>
                    <Text
                      style={[estilos.modalItemNome, { color: tema.acento || tema.primaria }]}
                    >
                      {tr(termos.frutaLongo)}
                    </Text>
                    <Text
                      style={[estilos.modalItemDetalhe, { color: tema.texto }]}
                    >
                      {fruta.nome}
                    </Text>
                  </View>
                </View>
              ) : null}

              {inventario.length ? (
                inventario.map((item, indice) => (
                  <View
                    key={`${item}-${indice}`}
                    style={[estilos.modalItem, { borderColor: tema.borda }]}
                  >
                    <Text
                      style={[
                        estilos.modalItemIndice,
                        { color: tema.textoSecundario },
                      ]}
                    >
                      {indice + 1}
                    </Text>
                    <Text
                      style={[estilos.modalItemDetalhe, { color: tema.texto }]}
                    >
                      {item}
                    </Text>
                    {ehItemConsumivel(item) &&
                    personagem.vida < personagem.vidaMaxima ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={tr(`Usar ${item}`)}
                        onPress={() => usarItemNaHistoria(item)}
                        style={[
                          estilos.modalUsar,
                          { borderColor: comAlfa(tema.acento || tema.primaria, 0.35) },
                        ]}
                      >
                        <Text
                          style={[
                            estilos.modalUsarTexto,
                            { color: tema.acento || tema.primaria },
                          ]}
                        >
                          {tr('Usar')}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                ))
              ) : !fruta ? (
                <Text
                  style={[estilos.modalVazio, { color: tema.textoSecundario }]}
                >
                  Nenhum item no inventário.
                </Text>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={Boolean(momento)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!compartilhandoImagem) {
            setMomento(null);
          }
        }}
      >
        <View style={estilos.modalFundo}>
          <ScrollView
            contentContainerStyle={estilos.cardModalConteudo}
            showsVerticalScrollIndicator={false}
          >
            <View
              ref={cardRef}
              collapsable={false}
              style={estilos.cardCaptura}
            >
              {momento ? (
                <CartaoMomento
                  tema={tema}
                  universoNome={universo?.config?.nome || ''}
                  personagemNome={momento.personagemNome}
                  localNome={momento.localNome}
                  trecho={momento.trecho}
                  linhas={momento.linhas}
                  rodape={tr('Crie sua história no AnimeIA')}
                  emblemaImagem={universo?.icone || null}
                />
              ) : null}
            </View>
            <View style={estilos.cardBotoes}>
              <Botao
                titulo={
                  compartilhandoImagem
                    ? tr('Gerando imagem...')
                    : `🖼️ ${tr('Compartilhar imagem 9:16')}`
                }
                tema={tema}
                onPress={compartilharImagemMomento}
                desabilitado={compartilhandoImagem}
                style={estilos.cardBotao}
              />
              <Botao
                titulo={`📝 ${tr('Compartilhar texto')}`}
                tema={tema}
                tipo="secundario"
                onPress={compartilharTextoMomento}
                desabilitado={compartilhandoImagem}
                style={estilos.cardBotao}
              />
              <Botao
                titulo={tr('Fechar')}
                tema={tema}
                tipo="fantasma"
                onPress={() => setMomento(null)}
                desabilitado={compartilhandoImagem}
                style={estilos.cardBotao}
              />
            </View>
          </ScrollView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  tela: {
    flex: 1,
  },
  centro: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: ESPACO.xl,
  },
  statusEmoji: {
    fontSize: 36,
    marginBottom: ESPACO.sm,
  },
  statusTitulo: {
    fontSize: FONTE.titulo,
    fontWeight: '900',
    textAlign: 'center',
    marginTop: ESPACO.md,
  },
  statusTexto: {
    fontSize: FONTE.corpo,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: ESPACO.sm,
    maxWidth: 320,
  },
  statusTempo: {
    fontSize: FONTE.pequena,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: ESPACO.md,
  },
  botaoStatus: {
    marginTop: ESPACO.xl,
    minWidth: 220,
  },
  rolagem: {
    flex: 1,
  },
  conteudo: {
    padding: ESPACO.lg,
    paddingBottom: ESPACO.xl,
  },
  cabecalho: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ESPACO.md,
    marginBottom: ESPACO.md,
  },
  avisoOffline: {
    borderWidth: 1,
    borderRadius: RAIO.md,
    paddingVertical: ESPACO.sm,
    paddingHorizontal: ESPACO.md,
    marginBottom: ESPACO.md,
  },
  avisoOfflineTexto: {
    fontSize: FONTE.pequena,
    fontWeight: '700',
    lineHeight: 17,
  },
  atalhos: {
    flexDirection: 'row',
    gap: ESPACO.sm,
    marginBottom: ESPACO.md,
  },
  atalho: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RAIO.md,
    paddingVertical: ESPACO.sm,
    paddingHorizontal: ESPACO.sm,
    alignItems: 'center',
  },
  atalhoTexto: {
    fontSize: FONTE.pequena,
    fontWeight: '900',
  },
  combateCura: {
    gap: ESPACO.xs,
    marginTop: ESPACO.xs,
  },
  combateCuraTitulo: {
    fontSize: 11,
    fontWeight: '800',
  },
  modalUsar: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: ESPACO.md,
    paddingVertical: 5,
  },
  modalUsarTexto: {
    fontSize: 11,
    fontWeight: '800',
  },
  statusOrigem: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '700',
  },
  statusPersonagem: {
    borderWidth: 1,
    borderRadius: 16,
    padding: ESPACO.md + 2,
    marginBottom: ESPACO.md,
    gap: ESPACO.sm,
    shadowColor: '#0A2A3A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 3,
  },
  statusLinha: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: ESPACO.md,
  },
  statusTileCabecalho: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.xs,
  },
  statusIcone: {
    fontSize: 12,
  },
  statusDivisor: {
    width: 1,
    marginVertical: 2,
  },
  statusVidaInfo: {
    flex: 1,
  },
  statusVidaValor: {
    fontSize: 24,
    fontWeight: '900',
    marginTop: 3,
  },
  statusVidaMaxima: {
    fontSize: 13,
    fontWeight: '600',
  },
  statusFruta: {
    flex: 1.3,
  },
  statusFrutaNome: {
    fontSize: FONTE.pequena,
    fontWeight: '700',
    marginTop: 6,
    textAlign: 'left',
  },
  statusItens: {
    marginTop: ESPACO.xs,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: ESPACO.sm + 2,
    paddingVertical: ESPACO.sm,
  },
  statusItensCabecalho: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ESPACO.sm,
  },
  statusItensRotulo: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  statusItensAbrir: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  statusItensLista: {
    fontSize: FONTE.pequena,
    lineHeight: 18,
    marginTop: 2,
  },
  modalFundo: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    padding: ESPACO.lg,
  },
  cardModalConteudo: {
    alignItems: 'center',
    paddingVertical: ESPACO.lg,
    gap: ESPACO.md,
  },
  cardCaptura: {
    borderRadius: 22,
    overflow: 'hidden',
    elevation: 6,
  },
  cardBotoes: {
    width: '100%',
    maxWidth: 320,
    gap: ESPACO.sm,
  },
  cardBotao: {
    minHeight: 44,
  },
  modalCartao: {
    borderRadius: RAIO.md,
    padding: ESPACO.lg,
    maxHeight: '80%',
  },
  modalCabecalho: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: ESPACO.md,
  },
  modalCabecalhoInfo: {
    flex: 1,
  },
  modalTitulo: {
    fontSize: FONTE.media,
    fontWeight: '900',
    marginTop: 2,
  },
  modalContagem: {
    fontSize: FONTE.pequena,
    marginTop: 2,
  },
  modalFechar: {
    fontSize: FONTE.pequena,
    fontWeight: '800',
  },
  modalLista: {
    marginTop: ESPACO.md,
  },
  modalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.sm,
    paddingVertical: ESPACO.sm,
    borderBottomWidth: 1,
  },
  modalItemEmoji: {
    width: 26,
    fontSize: 18,
    textAlign: 'center',
  },
  modalItemIndice: {
    width: 26,
    fontSize: FONTE.pequena,
    fontWeight: '800',
    textAlign: 'center',
  },
  modalItemInfo: {
    flex: 1,
  },
  modalItemNome: {
    fontSize: FONTE.pequena,
    fontWeight: '800',
  },
  modalItemDetalhe: {
    flex: 1,
    fontSize: FONTE.corpo,
    lineHeight: 20,
  },
  modalVazio: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: ESPACO.lg,
  },
  cabecalhoAcoes: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.sm,
  },
  botaoPainel: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botaoPainelTexto: {
    fontSize: 19,
    fontWeight: '900',
    lineHeight: 21,
  },
  botaoPainelTextoAberto: {
    color: '#FFFFFF',
  },
  painelOpcoes: {
    borderWidth: 1,
    borderRadius: RAIO.lg,
    padding: ESPACO.md,
    marginBottom: ESPACO.md,
  },
  painelTitulo: {
    fontSize: FONTE.corpo,
    fontWeight: '900',
  },
  painelDica: {
    fontSize: 11,
    lineHeight: 16,
    marginTop: 2,
    marginBottom: ESPACO.sm,
  },
  cabecalhoInfo: {
    flex: 1,
  },
  local: {
    fontSize: FONTE.media,
    fontWeight: '900',
    marginTop: 2,
  },
  narrativaWrap: {},
  narrativa: {
    padding: ESPACO.xl,
  },
  esqueletoConteudo: {
    padding: ESPACO.lg,
    gap: ESPACO.md,
  },
  esqueletoCartao: {
    borderWidth: 1,
    borderRadius: RAIO.lg,
    padding: ESPACO.lg,
    gap: ESPACO.sm,
    marginTop: ESPACO.xs,
  },
  esqueletoTexto: {
    fontSize: FONTE.pequena,
    textAlign: 'center',
    marginTop: ESPACO.xs,
  },
  narrativaBarra: {
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: ESPACO.md,
  },
  compartilhar: {
    marginTop: ESPACO.sm,
  },
  acoesNarrativa: {
    flexDirection: 'row',
    gap: ESPACO.sm,
    marginTop: ESPACO.sm,
  },
  acaoNarrativa: {
    flex: 1,
  },
  textoAcaoNarrativa: {
    fontSize: 12,
  },
  denunciarCena: {
    alignSelf: 'center',
    marginTop: ESPACO.sm,
    paddingVertical: ESPACO.xs,
    paddingHorizontal: ESPACO.sm,
  },
  denunciarCenaTexto: {
    fontSize: FONTE.pequena,
    fontWeight: '700',
  },
  avisoNarrador: {
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
    marginTop: ESPACO.sm,
  },
  textoNarrativa: {
    fontSize: FONTE.corpo + 1,
    lineHeight: 25,
  },
  assinatura: {
    borderTopWidth: 1,
    marginTop: ESPACO.lg,
    paddingTop: ESPACO.sm,
  },
  assinaturaTexto: {
    fontSize: 10,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  erro: {
    borderWidth: 1,
    borderRadius: RAIO.md,
    padding: ESPACO.md,
    marginTop: ESPACO.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.sm,
  },
  erroTexto: {
    flex: 1,
    fontSize: FONTE.pequena,
    lineHeight: 18,
    fontWeight: '600',
  },
  erroFechar: {
    fontSize: FONTE.pequena,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  erroAcoes: {
    alignItems: 'flex-end',
    gap: 6,
  },
  erroAcaoTexto: {
    fontSize: 11,
    fontWeight: '800',
  },
  pensando: {
    borderWidth: 1,
    borderRadius: RAIO.md,
    padding: ESPACO.md,
    marginTop: ESPACO.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.sm,
  },
  pensandoInfo: {
    flex: 1,
  },
  pensandoTexto: {
    fontSize: FONTE.pequena,
    fontWeight: '700',
  },
  pensandoDetalhe: {
    fontSize: 11,
    marginTop: 3,
  },
  escolhas: {
    marginTop: ESPACO.xl,
    gap: ESPACO.sm,
  },
  botaoEscolha: {
    alignItems: 'flex-start',
    borderRadius: RAIO.md,
    minHeight: 50,
    paddingHorizontal: ESPACO.lg,
  },
  textoEscolha: {
    textAlign: 'left',
    fontWeight: '600',
    fontSize: FONTE.corpo,
    lineHeight: 20,
  },
  escolha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.md,
    borderWidth: 1,
    borderRadius: RAIO.md,
    paddingVertical: ESPACO.md,
    paddingHorizontal: ESPACO.md,
    minHeight: 56,
    shadowColor: '#0A2A3A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  escolhaNumero: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  escolhaNumeroTexto: {
    fontSize: 12,
    fontWeight: '900',
  },
  escolhaTexto: {
    flex: 1,
    fontSize: FONTE.corpo,
    fontWeight: '600',
    lineHeight: 20,
  },
  escolhaSeta: {
    fontSize: 22,
    fontWeight: '800',
    lineHeight: 22,
  },
  areaAcao: {
    borderTopWidth: 1,
    paddingHorizontal: ESPACO.lg,
    paddingTop: ESPACO.md,
    paddingBottom: ESPACO.md,
  },
  tituloAcao: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  contador: {
    fontSize: 10,
  },
  linhaEntrada: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: ESPACO.sm,
    marginTop: ESPACO.sm,
  },
  entrada: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RAIO.md,
    minHeight: 48,
    maxHeight: 100,
    paddingHorizontal: ESPACO.md,
    paddingTop: ESPACO.sm + 2,
    paddingBottom: ESPACO.sm + 2,
    fontSize: FONTE.corpo,
    textAlignVertical: 'top',
  },
  botaoEnviar: {
    minHeight: 48,
    paddingHorizontal: ESPACO.lg,
    paddingVertical: ESPACO.sm,
  },
  textoEnviar: {
    fontSize: FONTE.corpo,
  },
  dica: {
    fontSize: 10,
    lineHeight: 14,
    marginTop: ESPACO.sm,
    fontStyle: 'italic',
  },
  combateCartao: {
    borderWidth: 1,
    borderRadius: 16,
    padding: ESPACO.lg,
    marginTop: ESPACO.md,
    gap: ESPACO.sm,
  },
  combateTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ESPACO.sm,
  },
  combateInimigo: {
    fontSize: FONTE.media,
    fontWeight: '900',
    marginTop: 2,
  },
  combateVida: {
    fontSize: FONTE.pequena,
    fontWeight: '700',
  },
  combateBotoes: {
    gap: ESPACO.sm,
    marginTop: ESPACO.sm,
  },
  combateBotao: {
    minHeight: 46,
  },
  combateBotaoTexto: {
    fontSize: FONTE.corpo,
  },
  tituloMorte: {
    fontSize: FONTE.titulo,
    fontWeight: '900',
    letterSpacing: -0.3,
    marginBottom: ESPACO.sm,
  },
  textoMorte: {
    fontSize: FONTE.corpo,
    lineHeight: 23,
  },
  erroMorte: {
    fontSize: FONTE.pequena,
    lineHeight: 18,
    fontWeight: '700',
    marginTop: ESPACO.md,
  },
});
