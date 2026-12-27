import React, { useCallback, useEffect, useState } from 'react';
import {
  ImageBackground,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import Text from '../ui/Texto';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { version as APP_VERSION } from '../../package.json';
import { getUniverso, listarUniversos, UNIVERSO_PADRAO } from '../universes';
import { chaveDaSemana } from '../services/desafioSemanal';
import { obterResumoSequencia } from '../services/sequencia';
import { registrarEvento } from '../services/telemetria';
import {
  listarNotificacoes,
  marcarNotificacoesLidas,
  verificarNovoDesafio,
} from '../services/notificacoes';
import { prepararNotificacoesSistema } from '../services/notificacoesSistema';
import { Botao, Etiqueta } from '../ui/components';
import CenaMar from '../ui/CenaMar';
import Onboarding from '../ui/Onboarding';
import Scrim from '../ui/Scrim';
import { useIdioma } from '../i18n';
import {
  ESPACO,
  FONTE,
  RAIO,
  comAlfa,
  elevacao,
  obterTema,
} from '../ui/tema';

const CHAVE_ONBOARDING = '@anime-ia/onboarding-v1';

const PASSOS = [
  { numero: '1', icone: 'planet-outline', titulo: 'home.step1t', texto: 'home.step1s' },
  { numero: '2', icone: 'options-outline', titulo: 'home.step2t', texto: 'home.step2s' },
  { numero: '3', icone: 'sparkles-outline', titulo: 'home.step3t', texto: 'home.step3s' },
];

function textoDaChama(t, chama) {
  if (!chama || (chama.sequencia <= 0 && chama.diasNaSemana <= 0)) {
    return '';
  }
  if (chama.sequencia === 1) {
    return t('ranking.chipOne', { bonus: chama.bonus });
  }
  if (chama.sequencia > 1) {
    return t('ranking.chip', { dias: chama.sequencia, bonus: chama.bonus });
  }
  return t('ranking.weekBonus', {
    dias: chama.diasNaSemana,
    bonus: chama.bonus,
  });
}

export default function HomeScreen({ navigation, route }) {
  const universoId = route.params?.universoId || UNIVERSO_PADRAO;
  const universos = listarUniversos();
  const { t, idioma, traduzir: tr } = useIdioma();
  const tema = obterTema(
    getUniverso(universoId) || getUniverso(UNIVERSO_PADRAO),
  );

  const [onboarding, setOnboarding] = useState(false);
  const [notificacoes, setNotificacoes] = useState([]);
  const [sinoAberto, setSinoAberto] = useState(false);
  const [chama, setChama] = useState(null);

  const carregarAvisos = useCallback(async () => {
    const semana = chaveDaSemana();
    await verificarNovoDesafio(
      semana,
      t('home.newChallengeText', { semana }),
    );
    setNotificacoes(await listarNotificacoes());
  }, [t]);

  useEffect(() => {
    let ativo = true;

    async function iniciar() {
      try {
        const visto = await AsyncStorage.getItem(CHAVE_ONBOARDING);
        if (ativo && visto !== '1') {
          setOnboarding(true);
        }
      } catch {
        // Sem onboarding se o armazenamento falhar.
      }
      await carregarAvisos();
      prepararNotificacoesSistema(idioma);
    }

    iniciar();

    return () => {
      ativo = false;
    };
  }, [carregarAvisos, idioma]);

  useEffect(() => {
    let ativo = true;

    const carregarChama = () => {
      obterResumoSequencia()
        .then(resumo => {
          if (ativo) {
            setChama(resumo);
          }
        })
        .catch(() => {});
    };

    carregarChama();
    const cancelar = navigation?.addListener?.('focus', carregarChama);
    return () => {
      ativo = false;
      if (typeof cancelar === 'function') {
        cancelar();
      }
    };
  }, [navigation]);

  async function concluirOnboarding() {
    setOnboarding(false);
    try {
      await AsyncStorage.setItem(CHAVE_ONBOARDING, '1');
    } catch {
      // O modal não volta nesta sessão.
    }
  }

  async function abrirSino() {
    setSinoAberto(true);
    const lidas = await marcarNotificacoesLidas();
    setNotificacoes(lidas);
  }

  const naoLidas = notificacoes.filter(item => !item.lida).length;
  const passos = PASSOS;
  const chamada = textoDaChama(t, chama);

  return (
    <SafeAreaView
      style={[estilos.tela, { backgroundColor: tema.fundo }]}
      edges={['top', 'left', 'right']}
    >
      <ScrollView
        contentContainerStyle={estilos.conteudo}
        showsVerticalScrollIndicator={false}
      >
        <View style={estilos.topo}>
          <View style={estilos.marca}>
            <View style={[estilos.logo, { backgroundColor: tema.primaria }]}>
              <Ionicons name="compass" size={24} color="#FFFFFF" />
            </View>
            <View style={estilos.marcaTextos}>
              <Text style={[estilos.marcaNome, { color: tema.texto }]}>
                ANIME IA
              </Text>
              <Text
                style={[estilos.marcaSub, { color: tema.textoSecundario }]}
                numberOfLines={1}
              >
                {t('home.brandSub')}
              </Text>
            </View>
          </View>
          <View style={estilos.acoesTopo}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${tr('Notificações')}${
                naoLidas ? `, ${naoLidas} ${tr('não lidas')}` : ''
              }`}
              hitSlop={4}
              onPress={abrirSino}
              style={({ pressed }) => [
                estilos.botaoIcone,
                {
                  borderColor: tema.borda,
                  backgroundColor: tema.superficie,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Ionicons
                name="notifications-outline"
                size={21}
                color={tema.acento || tema.primaria}
              />
              {naoLidas > 0 ? (
                <View style={[estilos.badge, { backgroundColor: tema.destaque }]}>
                  <Text style={estilos.badgeTexto}>
                    {naoLidas > 9 ? '9+' : naoLidas}
                  </Text>
                </View>
              ) : null}
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tr('Conta e sincronização')}
              onPress={() => navigation.navigate('Login', { universoId })}
              style={({ pressed }) => [
                estilos.botaoConta,
                {
                  borderColor: tema.borda,
                  backgroundColor: tema.superficie,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Ionicons
                name="person-circle-outline"
                size={20}
                color={tema.acento || tema.primaria}
              />
              <Text style={[estilos.textoConta, { color: tema.acento || tema.primaria }]}>
                {t('home.account')}
              </Text>
            </Pressable>
          </View>
        </View>

        <Text style={[estilos.titulo, { color: tema.texto }]}>
          {t('home.title')}
        </Text>
        <Text style={[estilos.subtitulo, { color: tema.textoSecundario }]}>
          {t('home.subtitle')}
        </Text>

        {chamada ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={chamada}
            onPress={() => {
              registrarEvento('ranking_opened', { origem: 'home', universoId });
              navigation.navigate('Ranking', { universoId });
            }}
            style={({ pressed }) => [
              estilos.chamaChip,
              {
                backgroundColor: tema.superficie,
                borderColor: comAlfa(tema.acento || tema.primaria, 0.25),
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Ionicons name="flame" size={18} color={tema.destaque} />
            <Text
              numberOfLines={1}
              style={[estilos.chamaChipTexto, { color: tema.texto }]}
            >
              {chamada}
            </Text>
            <Ionicons
              name="chevron-forward"
              size={16}
              color={tema.textoSecundario}
            />
          </Pressable>
        ) : null}

        <View
          style={[
            estilos.passos,
            {
              backgroundColor: tema.superficie,
              borderColor: tema.borda,
            },
          ]}
        >
          {passos.map((passo, indice) => (
            <React.Fragment key={passo.numero}>
              {indice > 0 ? (
                <View
                  style={[estilos.passoDivisor, { backgroundColor: tema.borda }]}
                />
              ) : null}
              <View style={estilos.passo}>
                <View
                  style={[
                    estilos.passoIcone,
                    { backgroundColor: comAlfa(tema.acento || tema.primaria, 0.1) },
                  ]}
                >
                  <Ionicons
                    name={passo.icone}
                    size={18}
                    color={tema.acento || tema.primaria}
                  />
                </View>
                <View style={estilos.passoTextos}>
                  <Text style={[estilos.passoTitulo, { color: tema.texto }]}>
                    {t(passo.titulo)}
                  </Text>
                  <Text
                    style={[estilos.passoTexto, { color: tema.textoSecundario }]}
                  >
                    {t(passo.texto)}
                  </Text>
                </View>
              </View>
            </React.Fragment>
          ))}
        </View>

        <View style={estilos.lista}>
          {universos.map(universo => {
            const temaUniverso = obterTema(universo);
            return (
              <Pressable
                key={universo.id}
                accessibilityRole="button"
                accessibilityLabel={`${t('home.enter')}: ${universo.nome}`}
                onPress={() =>
                  navigation.navigate('Universo', {
                    universoId: universo.id,
                  })
                }
                style={({ pressed }) => [
                  estilos.cartaoUniverso,
                  elevacao(temaUniverso, 'alto'),
                  {
                    backgroundColor: temaUniverso.superficie,
                    borderColor: temaUniverso.borda,
                    opacity: pressed ? 0.92 : 1,
                  },
                ]}
              >
                {universo.capa ? (
                  <ImageBackground
                    source={universo.capa}
                    style={estilos.capa}
                    imageStyle={estilos.capaImagem}
                  >
                    <Scrim />
                    <View style={estilos.capaConteudo}>
                      <Etiqueta
                        texto={t('home.available')}
                        cor="#FFFFFF"
                        fundo="rgba(8, 20, 30, 0.55)"
                      />
                      <View style={estilos.capaEspaco} />
                      <Text style={estilos.nomeUniverso}>{universo.nome}</Text>
                      <Text style={estilos.subtituloUniverso}>
                        {universo.subtitulo}
                      </Text>
                    </View>
                  </ImageBackground>
                ) : (
                  <View
                    style={[
                      estilos.capa,
                      { backgroundColor: temaUniverso.primaria },
                    ]}
                  >
                    <CenaMar
                      tema={temaUniverso}
                      altura={250}
                      estilo={estilos.cenaCapa}
                      variante={universo.cena}
                    />
                    <View style={estilos.capaConteudo}>
                      <Etiqueta
                        texto={t('home.available')}
                        cor="#FFFFFF"
                        fundo={comAlfa('#FFFFFF', 0.2)}
                      />
                      <View style={estilos.capaEspaco} />
                      <Text style={estilos.nomeUniverso}>{universo.nome}</Text>
                      <Text style={estilos.subtituloUniverso}>
                        {universo.subtitulo}
                      </Text>
                    </View>
                  </View>
                )}

                <View style={estilos.corpoCartao}>
                  <Text
                    style={[
                      estilos.descricao,
                      { color: temaUniverso.textoSecundario },
                    ]}
                  >
                    {universo.descricao}
                  </Text>

                  <View
                    style={[
                      estilos.botaoCartao,
                      { backgroundColor: temaUniverso.primaria },
                    ]}
                  >
                    <Text style={estilos.textoBotaoCartao}>
                      {t('home.enter')}
                    </Text>
                    <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                  </View>
                </View>
              </Pressable>
            );
          })}

          <View style={[estilos.cartaoFuturo, { borderColor: tema.borda }]}>
            <View
              style={[
                estilos.futuroIcone,
                { backgroundColor: comAlfa(tema.acento || tema.primaria, 0.08) },
              ]}
            >
              <Ionicons
                name="sparkles-outline"
                size={20}
                color={tema.acento || tema.primaria}
              />
            </View>
            <Text style={[estilos.tituloFuturo, { color: tema.texto }]}>
              {t('home.soonTitle')}
            </Text>
            <Text
              style={[estilos.textoFuturo, { color: tema.textoSecundario }]}
            >
              {t('home.soonText')}
            </Text>
          </View>

          <View style={estilos.rodape}>
            <Text style={[estilos.rodapeTexto, { color: tema.textoSecundario }]}>
              {t('home.version', { version: APP_VERSION })}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tr('Sobre e privacidade')}
              onPress={() => navigation.navigate('Sobre', { universoId })}
              hitSlop={8}
            >
              <Text style={[estilos.rodapeLink, { color: tema.acento || tema.primaria }]}>
                {t('home.about')}
              </Text>
            </Pressable>
            <Text style={[estilos.rodapeTexto, { color: tema.textoSecundario }]}>
              {t('home.fan')}
            </Text>
          </View>
        </View>
      </ScrollView>

      <Modal
        visible={sinoAberto}
        transparent
        animationType="fade"
        onRequestClose={() => setSinoAberto(false)}
      >
        <View style={estilos.modalFundo}>
          <View
            style={[
              estilos.modalCartao,
              { backgroundColor: tema.superficie, borderColor: tema.borda },
            ]}
          >
            <Text style={[estilos.modalTitulo, { color: tema.texto }]}>
              {t('home.notifications')}
            </Text>
            <Text style={[estilos.modalSub, { color: tema.textoSecundario }]}>
              {t('home.notificationsSub')}
            </Text>
            <ScrollView style={estilos.modalLista}>
              {notificacoes.length ? (
                notificacoes.map(item => (
                  <View
                    key={item.id}
                    style={[estilos.notificacao, { borderColor: tema.borda }]}
                  >
                    <View
                      style={[
                        estilos.notificacaoIcone,
                        { backgroundColor: comAlfa(tema.acento || tema.primaria, 0.1) },
                      ]}
                    >
                      <Ionicons
                        name={
                          item.tipo === 'desafio' ? 'trophy' : 'notifications'
                        }
                        size={16}
                        color={tema.acento || tema.primaria}
                      />
                    </View>
                    <View style={estilos.notificacaoInfo}>
                      <Text
                        style={[
                          estilos.notificacaoTitulo,
                          { color: tema.texto },
                        ]}
                      >
                        {item.titulo}
                      </Text>
                      <Text
                        style={[
                          estilos.notificacaoTexto,
                          { color: tema.textoSecundario },
                        ]}
                      >
                        {item.texto}
                      </Text>
                    </View>
                  </View>
                ))
              ) : (
                <Text
                  style={[estilos.modalVazio, { color: tema.textoSecundario }]}
                >
                  {t('home.noNotifications')}
                </Text>
              )}
            </ScrollView>
            <Botao
              titulo={t('home.close')}
              tema={tema}
              tipo="secundario"
              onPress={() => setSinoAberto(false)}
            />
          </View>
        </View>
      </Modal>

      <Onboarding
        visivel={onboarding}
        tema={tema}
        onConcluir={concluirOnboarding}
      />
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
  topo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ESPACO.sm,
  },
  marca: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.sm,
    flex: 1,
  },
  logo: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  marcaTextos: {
    flex: 1,
  },
  marcaNome: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1.6,
  },
  marcaSub: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  acoesTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.sm,
  },
  botaoIcone: {
    width: 44,
    height: 44,
    borderWidth: 1,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeTexto: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
  },
  botaoConta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: RAIO.pilula,
    paddingHorizontal: ESPACO.md,
    paddingVertical: ESPACO.xs,
  },
  textoConta: {
    fontSize: FONTE.pequena,
    fontWeight: '800',
  },
  titulo: {
    fontSize: 32,
    fontWeight: '900',
    marginTop: ESPACO.xl,
    letterSpacing: -0.8,
    lineHeight: 37,
  },
  subtitulo: {
    fontSize: FONTE.corpo,
    lineHeight: 22,
    marginTop: ESPACO.sm,
  },
  chamaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.sm,
    borderWidth: 1,
    borderRadius: RAIO.pilula,
    paddingHorizontal: ESPACO.lg,
    minHeight: 46,
    marginTop: ESPACO.lg,
  },
  chamaChipTexto: {
    flex: 1,
    fontSize: FONTE.pequena,
    fontWeight: '800',
  },
  passos: {
    borderWidth: 1,
    borderRadius: RAIO.lg,
    padding: ESPACO.md,
    marginTop: ESPACO.lg,
    gap: ESPACO.sm,
  },
  passo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.md,
    paddingVertical: ESPACO.xs,
  },
  passoIcone: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  passoTextos: {
    flex: 1,
  },
  passoDivisor: {
    height: 1,
    marginLeft: 52,
  },
  passoTitulo: {
    fontSize: 14,
    fontWeight: '800',
  },
  passoTexto: {
    fontSize: FONTE.pequena,
    lineHeight: 17,
    marginTop: 1,
  },
  lista: {
    gap: ESPACO.lg,
    marginTop: ESPACO.xl,
  },
  cartaoUniverso: {
    borderRadius: RAIO.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  capa: {
    height: 204,
    overflow: 'hidden',
    position: 'relative',
  },
  capaImagem: {
    resizeMode: 'cover',
  },
  cenaCapa: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  capaConteudo: {
    flex: 1,
    padding: ESPACO.xl,
    justifyContent: 'flex-end',
  },
  capaEspaco: {
    flex: 1,
  },
  nomeUniverso: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -0.5,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  subtituloUniverso: {
    color: 'rgba(255,255,255,0.92)',
    fontSize: FONTE.corpo,
    fontWeight: '600',
    marginTop: 2,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  corpoCartao: {
    padding: ESPACO.xl,
  },
  descricao: {
    fontSize: FONTE.corpo,
    lineHeight: 22,
  },
  botaoCartao: {
    marginTop: ESPACO.lg,
    borderRadius: RAIO.pilula,
    paddingVertical: ESPACO.md + 2,
    paddingHorizontal: ESPACO.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  textoBotaoCartao: {
    color: '#FFFFFF',
    fontSize: FONTE.corpo,
    fontWeight: '800',
  },
  cartaoFuturo: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: RAIO.lg,
    padding: ESPACO.xl,
    alignItems: 'center',
  },
  futuroIcone: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tituloFuturo: {
    fontSize: FONTE.media,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: ESPACO.sm,
  },
  textoFuturo: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: ESPACO.xs,
    maxWidth: 300,
  },
  rodape: {
    marginTop: ESPACO.lg,
    alignItems: 'center',
    gap: 2,
  },
  rodapeTexto: {
    fontSize: 10,
    textAlign: 'center',
    lineHeight: 15,
  },
  rodapeLink: {
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'center',
    paddingVertical: 2,
  },
  modalFundo: {
    flex: 1,
    backgroundColor: 'rgba(4, 22, 32, 0.6)',
    justifyContent: 'center',
    padding: ESPACO.lg,
  },
  modalCartao: {
    borderWidth: 1,
    borderRadius: RAIO.xl,
    padding: ESPACO.lg,
    maxHeight: '78%',
  },
  modalTitulo: {
    fontSize: FONTE.titulo,
    fontWeight: '900',
  },
  modalSub: {
    fontSize: FONTE.pequena,
    marginTop: 2,
  },
  modalLista: {
    marginTop: ESPACO.md,
    marginBottom: ESPACO.md,
  },
  notificacao: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: ESPACO.md,
    borderBottomWidth: 1,
    paddingVertical: ESPACO.md,
  },
  notificacaoIcone: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificacaoInfo: {
    flex: 1,
  },
  notificacaoTitulo: {
    fontSize: FONTE.corpo,
    fontWeight: '800',
  },
  notificacaoTexto: {
    fontSize: FONTE.pequena,
    lineHeight: 18,
    marginTop: 2,
  },
  modalVazio: {
    fontSize: FONTE.pequena,
    textAlign: 'center',
    paddingVertical: ESPACO.xl,
  },
});
