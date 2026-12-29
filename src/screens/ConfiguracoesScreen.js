import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import Text from '../ui/Texto';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { version as APP_VERSION } from '../../package.json';
import { IDIOMAS, useIdioma } from '../i18n';
import { useGameOpcional } from '../navigation/GameContext';
import { getUniverso, UNIVERSO_PADRAO } from '../universes';
import { obterPerfil } from '../services/perfil';
import Avatar from '../ui/Avatar';
import {
  agendarLembretesDiarios,
  cancelarLembretes,
  definirNotificacoesSistemaAtivas,
  notificacoesSistemaAtivas,
  pedirPermissaoNotificacoes,
  sistemaDisponivel,
} from '../services/notificacoesSistema';
import { salvarAparencia } from '../services/aparencia';
import {
  carregarPreferenciasAudio,
  definirEfeitosAtivos,
  definirTrilhaAtiva,
  obterPreferenciasAudio,
} from '../services/audio';
import {
  exportarBackupLocal,
  importarBackupLocal,
} from '../services/backupLocal';
import {
  MODO_RPG,
  MODO_SIMPLES,
  carregarModoJogo,
  definirModoJogo,
  obterModoJogoLocal,
} from '../services/modoJogo';
import { obterUsuarioFirebase } from '../services/firebase';
import {
  definirNarradorAtivo,
  definirVelocidadeNarracao,
  definirVozSelecionada,
  listarVozesDisponiveis,
  narradorAtivo,
  narradorDisponivel,
  obterVelocidadeNarracao,
  obterVozSelecionada,
  testarVoz,
} from '../services/narrador';
import {
  Botao,
  Cartao,
  Etiqueta,
  Rotulo,
  TituloSecao,
} from '../ui/components';
import {
  ESPACO,
  FONTE,
  RAIO,
  comAlfa,
  obterAparenciaAtual,
  obterTema,
} from '../ui/tema';

export default function ConfiguracoesScreen({ navigation, route }) {
  const jogo = useGameOpcional();
  const universoId =
    route?.params?.universoId || jogo?.universoId || UNIVERSO_PADRAO;
  const universo = getUniverso(universoId);
  const tema = jogo?.tema || obterTema(universo);
  const { t, idioma, definirIdioma } = useIdioma();
  const [narrador, setNarrador] = useState(false);
  const [usuario, setUsuario] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [vozes, setVozes] = useState([]);
  const [vozSelecionada, setVozSelecionada] = useState(null);
  const [velocidade, setVelocidade] = useState(0.5);
  const [carregandoVozes, setCarregandoVozes] = useState(false);
  const [notifSistema, setNotifSistema] = useState(false);
  const [aparencia, setAparencia] = useState(() => obterAparenciaAtual());
  const [modoJogo, setModoJogo] = useState(() => obterModoJogoLocal());
  const [audioPrefs, setAudioPrefs] = useState(() => obterPreferenciasAudio());
  const [backupAberto, setBackupAberto] = useState(false);
  const [backupTexto, setBackupTexto] = useState('');
  const [importandoBackup, setImportandoBackup] = useState(false);
  const scrollRef = useRef(null);
  const secoesRef = useRef({});
  const [secaoAtiva, setSecaoAtiva] = useState('appearance');
  const temMotor = narradorDisponivel();
  const idiomaNome =
    IDIOMAS.find(item => item.id === idioma)?.nome || idioma;

  const gruposConfig = [
    ['appearance', 'config.quickAppearance'],
    ['mode', 'config.quickGame'],
    ['audio', 'config.quickAudio'],
    ['language', 'config.quickLanguage'],
    ['narrator', 'config.quickNarrator'],
    ['notifications', 'config.quickNotifications'],
    ['account', 'config.quickAccount'],
    ['help', 'config.quickHelp'],
  ];

  function registrarSecao(chave) {
    return event => {
      secoesRef.current[chave] = event.nativeEvent.layout.y;
    };
  }

  function irParaSecao(chave) {
    const y = secoesRef.current[chave];
    setSecaoAtiva(chave);
    if (typeof y === 'number' && scrollRef.current?.scrollTo) {
      scrollRef.current.scrollTo({ y: Math.max(0, y - 8), animated: true });
    }
  }

  useEffect(() => {
    let ativo = true;
    narradorAtivo().then(valor => {
      if (ativo) {
        setNarrador(valor);
      }
    });
    notificacoesSistemaAtivas().then(valor => {
      if (ativo) {
        setNotifSistema(valor);
      }
    });
    carregarModoJogo().then(valor => {
      if (ativo) {
        setModoJogo(valor);
      }
    });
    carregarPreferenciasAudio().then(valor => {
      if (ativo) {
        setAudioPrefs(valor);
      }
    });
    return () => {
      ativo = false;
    };
  }, []);

  useEffect(() => {
    let ativo = true;

    async function carregarVozes() {
      if (!temMotor) {
        return;
      }
      setCarregandoVozes(true);
      const [lista, atual, rate] = await Promise.all([
        listarVozesDisponiveis(idioma),
        obterVozSelecionada(idioma),
        obterVelocidadeNarracao(),
      ]);
      if (ativo) {
        setVozes(lista);
        setVozSelecionada(atual);
        setVelocidade(rate);
        setCarregandoVozes(false);
      }
    }

    carregarVozes();

    return () => {
      ativo = false;
    };
  }, [idioma, temMotor]);

  useFocusEffect(
    useCallback(() => {
      setUsuario(obterUsuarioFirebase());
      obterPerfil()
        .then(setPerfil)
        .catch(() => {});
      narradorAtivo().then(setNarrador);
    }, []),
  );

  async function alternarNarrador(valor) {
    setNarrador(valor);
    await definirNarradorAtivo(valor);
  }

  async function escolherVoz(vozId) {
    setVozSelecionada(vozId);
    await definirVozSelecionada(idioma, vozId);
    testarVoz(idioma);
  }

  async function escolherVelocidade(rate) {
    setVelocidade(rate);
    await definirVelocidadeNarracao(rate);
    testarVoz(idioma);
  }

  async function mudarAparencia(parcial) {
    const nova = { ...aparencia, ...parcial };
    setAparencia(nova);
    await salvarAparencia(nova);
  }

  async function mudarModoJogo(valor) {
    setModoJogo(valor);
    await definirModoJogo(valor);
  }

  async function alternarEfeitos(valor) {
    setAudioPrefs(atual => ({ ...atual, efeitos: valor }));
    setAudioPrefs(await definirEfeitosAtivos(valor));
  }

  async function alternarTrilha(valor) {
    setAudioPrefs(atual => ({ ...atual, trilha: valor }));
    setAudioPrefs(await definirTrilhaAtiva(valor));
  }

  async function exportarBackup() {
    try {
      const json = await exportarBackupLocal();
      await Share.share({
        title: t('backup.exportTitle'),
        message: json,
      });
    } catch {
      Alert.alert(t('config.backup'), t('backup.error'));
    }
  }

  async function importarBackup() {
    if (!backupTexto.trim() || importandoBackup) {
      return;
    }
    setImportandoBackup(true);
    try {
      const total = await importarBackupLocal(backupTexto);
      setBackupAberto(false);
      setBackupTexto('');
      Alert.alert(
        t('config.backup'),
        t('backup.success', { total }),
      );
    } catch {
      Alert.alert(t('config.backup'), t('backup.errorImport'));
    } finally {
      setImportandoBackup(false);
    }
  }

  async function alternarNotificacoesSistema(valor) {
    setNotifSistema(valor);
    await definirNotificacoesSistemaAtivas(valor);
    if (!valor) {
      await cancelarLembretes();
      return;
    }
    if (sistemaDisponivel()) {
      const permissao = await pedirPermissaoNotificacoes();
      if (!permissao.concedida) {
        Alert.alert(
          t('config.sysNotifications'),
          t('config.sysNotificationsBlocked'),
        );
      }
      await agendarLembretesDiarios(idioma);
    }
  }

  function irPara(nome, params = {}) {
    const pai = navigation?.getParent?.();
    if (pai?.navigate) {
      pai.navigate(nome, { universoId, ...params });
      return;
    }
    navigation?.navigate?.(nome, { universoId, ...params });
  }

  return (
    <SafeAreaView
      style={[estilos.tela, { backgroundColor: tema.fundo }]}
      edges={['left', 'right']}
    >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={estilos.conteudo}
        showsVerticalScrollIndicator={false}
      >
        <View style={[estilos.hero, { backgroundColor: tema.primaria }]}>
          <View
            style={[
              estilos.heroCirculo,
              { backgroundColor: comAlfa(tema.secundaria, 0.65) },
            ]}
          />
          <View style={estilos.heroIcone}>
            <Ionicons name="settings-outline" size={24} color="#FFFFFF" />
          </View>
          <Rotulo tema={tema} style={estilos.heroRotulo}>
            {t('tabs.config')}
          </Rotulo>
          <Text style={estilos.heroTitulo}>{t('config.title')}</Text>
          <Text style={estilos.heroSubtitulo}>{t('config.subtitle')}</Text>
        </View>

        <View style={estilos.navegacaoRapida}>
          <Text
            style={[
              estilos.navegacaoRapidaTitulo,
              { color: tema.textoSecundario },
            ]}
          >
            {t('config.quickNav')}
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={estilos.navegacaoRapidaItens}
          >
            {gruposConfig.map(([chave, rotulo]) => {
              const ativo = secaoAtiva === chave;
              return (
                <Pressable
                  key={chave}
                  accessibilityRole="button"
                  accessibilityState={{ selected: ativo }}
                  onPress={() => irParaSecao(chave)}
                  style={[
                    estilos.navegacaoRapidaChip,
                    {
                      borderColor: ativo ? (tema.acento || tema.primaria) : tema.borda,
                      backgroundColor: ativo
                        ? comAlfa(tema.acento || tema.primaria, 0.1)
                        : tema.superficie,
                    },
                  ]}
                >
                  <Text
                    style={[
                      estilos.navegacaoRapidaTexto,
                      { color: ativo ? (tema.acento || tema.primaria) : tema.texto },
                    ]}
                  >
                    {t(rotulo)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <View
          style={estilos.secao}
          onLayout={registrarSecao('appearance')}
        >
          <TituloSecao tema={tema}>{t('config.appearance')}</TituloSecao>
          <Cartao tema={tema} style={estilos.cartao}>
            <Text style={[estilos.ajuda, { color: tema.textoSecundario }]}>
              {t('config.appearanceHint')}
            </Text>
            <Text style={[estilos.vozTitulo, { color: tema.texto }]}>
              {t('config.mode')}
            </Text>
            <View style={estilos.idiomas}>
              {[
                ['claro', 'config.modeClaro'],
                ['escuro', 'config.modeEscuro'],
                ['leitura', 'config.modeLeitura'],
              ].map(([modo, chave]) => {
                const ativo = aparencia.modo === modo;
                return (
                  <Pressable
                    key={modo}
                    accessibilityRole="button"
                    accessibilityState={{ selected: ativo }}
                    onPress={() => mudarAparencia({ modo })}
                    style={[
                      estilos.idioma,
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
                        estilos.idiomaTexto,
                        { color: ativo ? (tema.acento || tema.primaria) : tema.texto },
                      ]}
                    >
                      {t(chave)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text
              style={[
                estilos.vozTitulo,
                { color: tema.texto, marginTop: ESPACO.md },
              ]}
            >
              {t('config.fontSize')}
            </Text>
            <View style={estilos.idiomas}>
              {[
                [0.9, 'config.fontSmall'],
                [1, 'config.fontNormal'],
                [1.15, 'config.fontLarge'],
                [1.3, 'config.fontXLarge'],
              ].map(([escala, chave]) => {
                const ativo = aparencia.escalaFonte === escala;
                return (
                  <Pressable
                    key={chave}
                    accessibilityRole="button"
                    accessibilityState={{ selected: ativo }}
                    onPress={() => mudarAparencia({ escalaFonte: escala })}
                    style={[
                      estilos.idioma,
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
                        estilos.idiomaTexto,
                        { color: ativo ? (tema.acento || tema.primaria) : tema.texto },
                      ]}
                    >
                      {t(chave)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Cartao>
        </View>

        <View style={estilos.secao} onLayout={registrarSecao('mode')}>
          <TituloSecao tema={tema}>{t('modo.title')}</TituloSecao>
          <Cartao tema={tema} style={estilos.cartao}>
            <Text style={[estilos.ajuda, { color: tema.textoSecundario }]}>
              {t('modo.configHint')}
            </Text>
            <View style={[estilos.idiomas, { marginTop: ESPACO.sm }]}>
              {[
                [MODO_SIMPLES, 'modo.simple'],
                [MODO_RPG, 'modo.rpg'],
              ].map(([valor, chave]) => {
                const ativo = modoJogo === valor;
                return (
                  <Pressable
                    key={valor}
                    accessibilityRole="button"
                    accessibilityState={{ selected: ativo }}
                    onPress={() => mudarModoJogo(valor)}
                    style={[
                      estilos.idioma,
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
                        estilos.idiomaTexto,
                        { color: ativo ? (tema.acento || tema.primaria) : tema.texto },
                      ]}
                    >
                      {t(chave)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text
              style={[
                estilos.ajuda,
                { color: tema.textoSecundario, marginTop: ESPACO.sm },
              ]}
            >
              {t(modoJogo === MODO_RPG ? 'modo.rpgHint' : 'modo.simpleHint')}
            </Text>
          </Cartao>
        </View>

        <View style={estilos.secao} onLayout={registrarSecao('audio')}>
          <TituloSecao tema={tema}>{t('config.audio')}</TituloSecao>
          <Cartao tema={tema} style={estilos.cartao}>
            <View style={estilos.linhaNarrador}>
              <View style={estilos.narradorInfo}>
                <Text style={[estilos.narradorTitulo, { color: tema.texto }]}>
                  {`🔊 ${t('config.sfx')}`}
                </Text>
                <Text
                  style={[estilos.ajuda, { color: tema.textoSecundario }]}
                >
                  {t('config.sfxHint')}
                </Text>
              </View>
              <Switch
                value={audioPrefs.efeitos}
                onValueChange={alternarEfeitos}
                trackColor={{
                  false: comAlfa(tema.texto, 0.2),
                  true: comAlfa(tema.acento || tema.primaria, 0.55),
                }}
                thumbColor={
                  audioPrefs.efeitos ? (tema.acento || tema.primaria) : tema.superficie
                }
                accessibilityLabel={t('config.sfx')}
              />
            </View>
            <View style={[estilos.linhaNarrador, { marginTop: ESPACO.md }]}>
              <View style={estilos.narradorInfo}>
                <Text style={[estilos.narradorTitulo, { color: tema.texto }]}>
                  {`🎵 ${t('config.music')}`}
                </Text>
                <Text
                  style={[estilos.ajuda, { color: tema.textoSecundario }]}
                >
                  {t('config.musicHint')}
                </Text>
              </View>
              <Switch
                value={audioPrefs.trilha}
                onValueChange={alternarTrilha}
                trackColor={{
                  false: comAlfa(tema.texto, 0.2),
                  true: comAlfa(tema.acento || tema.primaria, 0.55),
                }}
                thumbColor={
                  audioPrefs.trilha ? (tema.acento || tema.primaria) : tema.superficie
                }
                accessibilityLabel={t('config.music')}
              />
            </View>
          </Cartao>
        </View>

        <View style={estilos.secao} onLayout={registrarSecao('language')}>
          <TituloSecao tema={tema}>{t('config.language')}</TituloSecao>
          <Cartao tema={tema} style={estilos.cartao}>
            <View style={estilos.idiomas}>
              {IDIOMAS.map(item => {
                const ativo = item.id === idioma;
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: ativo }}
                    onPress={() => definirIdioma(item.id)}
                    style={[
                      estilos.idioma,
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
                        estilos.idiomaTexto,
                        { color: ativo ? (tema.acento || tema.primaria) : tema.texto },
                      ]}
                    >
                      {item.nome}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={[estilos.ajuda, { color: tema.textoSecundario }]}>
              {t('config.languageHint')}
            </Text>
          </Cartao>
        </View>

        <View style={estilos.secao} onLayout={registrarSecao('narrator')}>
          <TituloSecao tema={tema}>{t('config.narrator')}</TituloSecao>
          <Cartao tema={tema} style={estilos.cartao}>
            <View style={estilos.linhaNarrador}>
              <View style={estilos.narradorInfo}>
                <Text style={[estilos.narradorTitulo, { color: tema.texto }]}>
                  🎙️ {t('config.narrator')}
                </Text>
                <Text
                  style={[estilos.ajuda, { color: tema.textoSecundario }]}
                >
                  {t('config.narratorHint')}
                </Text>
              </View>
              <Switch
                value={narrador}
                onValueChange={alternarNarrador}
                trackColor={{
                  false: comAlfa(tema.texto, 0.2),
                  true: comAlfa(tema.acento || tema.primaria, 0.55),
                }}
                thumbColor={narrador ? (tema.acento || tema.primaria) : tema.superficie}
                accessibilityLabel={t('config.narrator')}
              />
            </View>
            <View style={estilos.statusLinha}>
              <Etiqueta
                texto={
                  narrador ? t('config.narratorOn') : t('config.narratorOff')
                }
                cor={narrador ? tema.sucesso : tema.textoSecundario}
                fundo={comAlfa(
                  narrador ? tema.sucesso : tema.texto,
                  0.1,
                )}
              />
              {!temMotor ? (
                <Text
                  style={[estilos.ajuda, { color: tema.textoSecundario }]}
                >
                  {t('config.narratorBeta')}
                </Text>
              ) : null}
            </View>

            {temMotor ? (
              <View
                style={[estilos.vozBloco, { borderTopColor: tema.borda }]}
              >
                <Text style={[estilos.vozTitulo, { color: tema.texto }]}>
                  🔊 {t('config.voice')}
                </Text>
                <Text style={[estilos.ajuda, { color: tema.textoSecundario }]}>
                  {t('config.voiceHint', { idioma: idiomaNome })}
                </Text>

                {carregandoVozes ? (
                  <Text
                    style={[estilos.ajuda, { color: tema.textoSecundario }]}
                  >
                    {t('config.voiceLoading')}
                  </Text>
                ) : (
                  <>
                    <View style={estilos.listaVozes}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected: !vozSelecionada }}
                        onPress={() => escolherVoz(null)}
                        style={[
                          estilos.vozItem,
                          {
                            borderColor: !vozSelecionada
                              ? (tema.acento || tema.primaria)
                              : tema.borda,
                            backgroundColor: !vozSelecionada
                              ? comAlfa(tema.acento || tema.primaria, 0.07)
                              : tema.superficie,
                          },
                        ]}
                      >
                        <View style={estilos.vozInfo}>
                          <Text
                            style={[estilos.vozNome, { color: tema.texto }]}
                          >
                            {t('config.voiceAuto')}
                          </Text>
                        </View>
                        {!vozSelecionada ? (
                          <Text
                            style={[estilos.vozCheck, { color: tema.acento || tema.primaria }]}
                          >
                            ✓
                          </Text>
                        ) : null}
                      </Pressable>

                      {vozes.map(voz => {
                        const selecionada = vozSelecionada === voz.id;
                        return (
                          <Pressable
                            key={voz.id}
                            accessibilityRole="button"
                            accessibilityState={{ selected: selecionada }}
                            onPress={() => escolherVoz(voz.id)}
                            style={[
                              estilos.vozItem,
                              {
                                borderColor: selecionada
                                  ? (tema.acento || tema.primaria)
                                  : tema.borda,
                                backgroundColor: selecionada
                                  ? comAlfa(tema.acento || tema.primaria, 0.07)
                                  : tema.superficie,
                              },
                            ]}
                          >
                            <View style={estilos.vozInfo}>
                              <Text
                                numberOfLines={1}
                                style={[
                                  estilos.vozNome,
                                  { color: tema.texto },
                                ]}
                              >
                                {voz.nome}
                              </Text>
                              <Text
                                style={[
                                  estilos.vozDetalhe,
                                  { color: tema.textoSecundario },
                                ]}
                              >
                                {voz.idioma} ·{' '}
                                {voz.rede
                                  ? t('config.voiceNetwork')
                                  : t('config.voiceOffline')}
                              </Text>
                            </View>
                            {selecionada ? (
                              <Text
                                style={[
                                  estilos.vozCheck,
                                  { color: tema.acento || tema.primaria },
                                ]}
                              >
                                ✓
                              </Text>
                            ) : null}
                          </Pressable>
                        );
                      })}
                    </View>

                    {!carregandoVozes && vozes.length === 0 ? (
                      <Text
                        style={[
                          estilos.ajuda,
                          { color: tema.textoSecundario },
                        ]}
                      >
                        {t('config.voiceEmpty')}
                      </Text>
                    ) : null}

                    <Text
                      style={[
                        estilos.vozTitulo,
                        estilos.velocidadeTitulo,
                        { color: tema.texto },
                      ]}
                    >
                      ⏩ {t('config.speed')}
                    </Text>
                    <View style={estilos.velocidades}>
                      {[
                        { valor: 0.4, chave: 'config.speedSlow' },
                        { valor: 0.5, chave: 'config.speedNormal' },
                        { valor: 0.65, chave: 'config.speedFast' },
                        { valor: 0.8, chave: 'config.speedVeryFast' },
                      ].map(item => {
                        const ativa = velocidade === item.valor;
                        return (
                          <Pressable
                            key={item.chave}
                            accessibilityRole="button"
                            accessibilityState={{ selected: ativa }}
                            onPress={() => escolherVelocidade(item.valor)}
                            style={[
                              estilos.velocidade,
                              {
                                borderColor: ativa
                                  ? (tema.acento || tema.primaria)
                                  : tema.borda,
                                backgroundColor: ativa
                                  ? comAlfa(tema.acento || tema.primaria, 0.08)
                                  : tema.superficie,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                estilos.velocidadeTexto,
                                {
                                  color: ativa ? (tema.acento || tema.primaria) : tema.texto,
                                },
                              ]}
                            >
                              {t(item.chave)}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    <Botao
                      titulo={t('config.voiceTest')}
                      tema={tema}
                      tipo="secundario"
                      onPress={() => testarVoz(idioma)}
                      style={estilos.botao}
                    />
                  </>
                )}
              </View>
            ) : null}
          </Cartao>
        </View>

        <View
          style={estilos.secao}
          onLayout={registrarSecao('notifications')}
        >
          <TituloSecao tema={tema}>{t('config.sysNotifications')}</TituloSecao>
          <Cartao tema={tema} style={estilos.cartao}>
            <View style={estilos.linhaNarrador}>
              <View style={estilos.narradorInfo}>
                <Text style={[estilos.narradorTitulo, { color: tema.texto }]}>
                  🔔 {t('config.sysNotifications')}
                </Text>
                <Text
                  style={[estilos.ajuda, { color: tema.textoSecundario }]}
                >
                  {t('config.sysNotificationsHint')}
                </Text>
              </View>
              <Switch
                value={notifSistema}
                onValueChange={alternarNotificacoesSistema}
                trackColor={{
                  false: comAlfa(tema.texto, 0.2),
                  true: comAlfa(tema.acento || tema.primaria, 0.55),
                }}
                thumbColor={notifSistema ? (tema.acento || tema.primaria) : tema.superficie}
                accessibilityLabel={t('config.sysNotifications')}
              />
            </View>
            {!sistemaDisponivel() ? (
              <Text style={[estilos.ajuda, { color: tema.textoSecundario }]}>
                {t('config.sysNotificationsBeta')}
              </Text>
            ) : null}
          </Cartao>
        </View>

        <View style={estilos.secao} onLayout={registrarSecao('account')}>
          <TituloSecao tema={tema}>{t('config.account')}</TituloSecao>
          <Cartao tema={tema} style={estilos.cartao}>
            {usuario?.email ? (
              <>
                <View style={estilos.resumoConta}>
                  <Avatar
                    nome={perfil?.nome || usuario.email}
                    foto={perfil?.foto}
                    tamanho={48}
                    tema={tema}
                  />
                  <View style={estilos.resumoContaInfo}>
                    <Text
                      style={[estilos.resumoContaNome, { color: tema.texto }]}
                    >
                      {perfil?.nome || usuario.email}
                    </Text>
                    <Text
                      style={[
                        estilos.ajuda,
                        estilos.resumoContaEmail,
                        { color: tema.textoSecundario },
                      ]}
                    >
                      {usuario.email}
                    </Text>
                  </View>
                </View>
                <Botao
                  titulo={t('conta.manage')}
                  tema={tema}
                  tipo="secundario"
                  onPress={() => irPara('Conta')}
                  style={estilos.botao}
                />
              </>
            ) : (
              <>
                <Text
                  style={[estilos.ajuda, { color: tema.textoSecundario }]}
                >
                  {t('config.guest')}
                </Text>
                <Botao
                  titulo={t('config.signIn')}
                  tema={tema}
                  tipo="secundario"
                  onPress={() => irPara('Login')}
                  style={estilos.botao}
                />
              </>
            )}
          </Cartao>
        </View>

        <View style={estilos.secao} onLayout={registrarSecao('backup')}>
          <TituloSecao tema={tema}>{t('config.backup')}</TituloSecao>
          <Cartao tema={tema} style={estilos.cartao}>
            <Text style={[estilos.ajuda, { color: tema.textoSecundario }]}>
              {t('backup.hint')}
            </Text>
            <Botao
              titulo={t('backup.export')}
              tema={tema}
              tipo="secundario"
              onPress={exportarBackup}
              style={estilos.botao}
            />
            <Botao
              titulo={t('backup.import')}
              tema={tema}
              tipo="secundario"
              onPress={() => setBackupAberto(true)}
              style={estilos.botao}
            />
          </Cartao>
        </View>

        <View style={estilos.secao} onLayout={registrarSecao('help')}>
          <TituloSecao tema={tema}>{t('config.helpTitle')}</TituloSecao>
          <Cartao tema={tema} style={estilos.cartao}>
            <Text style={[estilos.ajuda, { color: tema.texto }]}>
              {t('config.helpText')}
            </Text>
          </Cartao>
        </View>

        <View style={estilos.secao} onLayout={registrarSecao('about')}>
          <TituloSecao tema={tema}>{t('config.about')}</TituloSecao>
          <Cartao tema={tema} style={estilos.cartao}>
            <Text style={[estilos.ajuda, { color: tema.textoSecundario }]}>
              {t('config.aboutHint')}
            </Text>
            <Botao
              titulo={t('config.about')}
              tema={tema}
              tipo="secundario"
              onPress={() => irPara('Sobre')}
              style={estilos.botao}
            />
          </Cartao>
        </View>

        <Text style={[estilos.rodape, { color: tema.textoSecundario }]}>
          {t('config.version', { version: APP_VERSION })} ·{' '}
          {t('config.saved')}
        </Text>
      </ScrollView>

      <Modal
        visible={backupAberto}
        transparent
        animationType="slide"
        onRequestClose={() => setBackupAberto(false)}
      >
        <KeyboardAvoidingView style={estilos.modalFundo} behavior="padding">
          <View
            style={[
              estilos.modalCartao,
              { backgroundColor: tema.superficie, borderColor: tema.borda },
            ]}
          >
            <Text style={[estilos.modalTitulo, { color: tema.texto }]}>
              {t('backup.importTitle')}
            </Text>
            <Text style={[estilos.ajuda, { color: tema.textoSecundario }]}>
              {t('backup.paste')}
            </Text>
            <TextInput
              value={backupTexto}
              onChangeText={setBackupTexto}
              multiline
              placeholder={t('backup.pastePlaceholder')}
              placeholderTextColor={tema.textoSecundario}
              style={[
                estilos.modalEntrada,
                {
                  color: tema.texto,
                  borderColor: tema.borda,
                  backgroundColor: comAlfa(tema.acento || tema.primaria, 0.03),
                },
              ]}
            />
            <View style={estilos.modalAcoes}>
              <Botao
                titulo={t('config.cancel')}
                tema={tema}
                tipo="secundario"
                onPress={() => setBackupAberto(false)}
                desabilitado={importandoBackup}
                style={estilos.modalBotao}
              />
              <Botao
                titulo={
                  importandoBackup ? t('backup.importing') : t('backup.confirm')
                }
                tema={tema}
                onPress={importarBackup}
                desabilitado={importandoBackup || !backupTexto.trim()}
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
  modalFundo: {
    flex: 1,
    backgroundColor: 'rgba(2,20,31,0.55)',
    justifyContent: 'flex-end',
  },
  modalCartao: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    padding: ESPACO.lg,
    gap: ESPACO.sm,
  },
  modalTitulo: {
    fontSize: FONTE.media,
    fontWeight: '900',
  },
  modalEntrada: {
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 130,
    padding: ESPACO.md,
    fontSize: 12,
    textAlignVertical: 'top',
  },
  modalAcoes: {
    flexDirection: 'row',
    gap: ESPACO.sm,
    marginTop: ESPACO.xs,
  },
  modalBotao: {
    flex: 1,
  },
  conteudo: {
    padding: ESPACO.lg,
    paddingBottom: ESPACO.xxl,
  },
  hero: {
    borderRadius: RAIO.xl,
    padding: ESPACO.xl,
    overflow: 'hidden',
  },
  heroIcone: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  heroCirculo: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    top: -80,
    right: -50,
  },
  heroRotulo: {
    color: comAlfa('#FFFFFF', 0.78),
    marginTop: ESPACO.md,
  },
  heroTitulo: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -0.5,
    marginTop: 2,
  },
  heroSubtitulo: {
    color: 'rgba(255,255,255,0.84)',
    fontSize: FONTE.pequena,
    lineHeight: 19,
    marginTop: ESPACO.xs,
  },
  secao: {
    marginTop: ESPACO.xl,
  },
  navegacaoRapida: {
    marginTop: ESPACO.lg,
  },
  navegacaoRapidaTitulo: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: ESPACO.sm,
  },
  navegacaoRapidaItens: {
    gap: ESPACO.sm,
    paddingRight: ESPACO.md,
  },
  navegacaoRapidaChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: ESPACO.md,
    paddingVertical: 8,
  },
  navegacaoRapidaTexto: {
    fontSize: 13,
    fontWeight: '700',
  },
  cartao: {
    marginTop: ESPACO.md,
  },
  idiomas: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: ESPACO.sm,
  },
  idioma: {
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: ESPACO.lg,
    paddingVertical: ESPACO.sm,
    minWidth: 96,
    alignItems: 'center',
  },
  idiomaTexto: {
    fontSize: FONTE.pequena,
    fontWeight: '800',
  },
  linhaNarrador: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.md,
  },
  narradorInfo: {
    flex: 1,
  },
  narradorTitulo: {
    fontSize: FONTE.corpo,
    fontWeight: '800',
  },
  statusLinha: {
    marginTop: ESPACO.md,
    gap: ESPACO.xs,
  },
  vozBloco: {
    marginTop: ESPACO.lg,
    paddingTop: ESPACO.md,
    borderTopWidth: 1,
  },
  vozTitulo: {
    fontSize: FONTE.corpo,
    fontWeight: '800',
  },
  listaVozes: {
    marginTop: ESPACO.sm,
    gap: ESPACO.xs,
  },
  vozItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.sm,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: ESPACO.sm,
    paddingHorizontal: ESPACO.md,
  },
  vozInfo: {
    flex: 1,
  },
  vozNome: {
    fontSize: FONTE.pequena,
    fontWeight: '700',
  },
  vozDetalhe: {
    fontSize: 10,
    marginTop: 1,
  },
  vozCheck: {
    fontSize: 16,
    fontWeight: '900',
  },
  velocidadeTitulo: {
    marginTop: ESPACO.md,
  },
  velocidades: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: ESPACO.xs,
    marginTop: ESPACO.sm,
  },
  velocidade: {
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: ESPACO.md,
    paddingVertical: 6,
  },
  velocidadeTexto: {
    fontSize: 11,
    fontWeight: '800',
  },
  ajuda: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
    marginTop: ESPACO.xs,
  },
  botao: {
    marginTop: ESPACO.md,
  },
  resumoConta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.md,
  },
  resumoContaInfo: {
    flex: 1,
  },
  resumoContaNome: {
    fontSize: FONTE.corpo,
    fontWeight: '900',
  },
  resumoContaEmail: {
    marginTop: 0,
  },
  excluirConta: {
    marginTop: ESPACO.md,
    alignItems: 'center',
    paddingVertical: ESPACO.xs,
  },
  excluirContaTexto: {
    fontSize: FONTE.pequena,
    fontWeight: '800',
  },
  rodape: {
    fontSize: 10,
    textAlign: 'center',
    marginTop: ESPACO.xl,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
});
