import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import Text from '../ui/Texto';
import { useFocusEffect } from '@react-navigation/native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {
  ativarAcessoRapido,
  desativarAcessoRapido,
} from '../services/acessoRapido';
import {
  authDisponivel,
  criarConta,
  entrar,
  inicializarAuth,
  sair,
} from '../services/authService';
import { registrarEvento } from '../services/telemetria';
import { useIdioma } from '../i18n';
import { Botao, BotaoConfig, Etiqueta } from '../ui/components';
import CenaMar from '../ui/CenaMar';
import { ESPACO, FONTE, RAIO, comAlfa, obterTema } from '../ui/tema';
import IconeApp from '../ui/IconeApp';
import { getUniverso, UNIVERSO_PADRAO } from '../universes';

export default function LoginScreen({ navigation, route }) {
  const universoId = route.params?.universoId || UNIVERSO_PADRAO;
  const universo = getUniverso(universoId);
  const tema = obterTema(universo);
  const { t } = useIdioma();
  const firebaseAtivo = authDisponivel();
  const insets = useSafeAreaInsets();

  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [usuario, setUsuario] = useState(null);
  const [erro, setErro] = useState(null);
  const [autenticando, setAutenticando] = useState(false);

  useEffect(() => {
    const limpar = inicializarAuth(setUsuario);
    return limpar;
  }, []);

  useFocusEffect(
    useCallback(() => {
      StatusBar.setBarStyle('light-content');
      return () => StatusBar.setBarStyle('dark-content');
    }, []),
  );

  function irParaInicio() {
    const cena = { screen: 'Home', params: { universoId } };
    if (typeof navigation.reset === 'function') {
      navigation.reset({
        index: 0,
        routes: [
          { name: 'Principal', params: { screen: 'Inicio', params: cena } },
        ],
      });
      return;
    }
    navigation.navigate('Principal', { screen: 'Inicio', params: cena });
  }

  async function entrarLocal() {
    await ativarAcessoRapido();
    registrarEvento('guest_started');
    irParaInicio();
  }

  async function autenticar(criar = false) {
    if (autenticando) {
      return;
    }

    setErro(null);

    if (!String(email).trim() || !String(senha)) {
      setErro(t('login.need'));
      return;
    }

    setAutenticando(true);

    try {
      const resultado = criar
        ? await criarConta(email, senha)
        : await entrar(email, senha);

      if (!resultado.ok) {
        setErro(resultado.mensagem);
        return;
      }

      await ativarAcessoRapido();
      registrarEvento('login', {
        tipo: criar ? 'cadastro' : 'entrada',
      });
      setSenha('');
      irParaInicio();
    } finally {
      setAutenticando(false);
    }
  }

  async function sairConta() {
    await sair();
    await desativarAcessoRapido();
    setUsuario(null);
    setSenha('');
    setErro(null);
  }

  return (
    <SafeAreaView
      style={[estilos.tela, { backgroundColor: tema.primaria }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <CenaMar tema={tema} altura={560} estilo={estilos.cenaFundo} />

      {navigation?.canGoBack?.() ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('nav.back')}
          hitSlop={8}
          onPress={() => navigation.goBack()}
          style={({ pressed }) => [
            estilos.voltarFlutuante,
            { opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </Pressable>
      ) : null}

      <BotaoConfig
        tema={tema}
        label={t('config.title')}
        onPress={() =>
          navigation.navigate('Principal', {
            screen: 'Config',
            params: { universoId },
          })
        }
        style={estilos.botaoConfigFlutuante}
      />

      <KeyboardAvoidingView
        style={estilos.tela}
        behavior="padding"
        keyboardVerticalOffset={insets.top}
      >
        <ScrollView
          contentContainerStyle={estilos.conteudo}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
        <View style={estilos.marca}>
          <IconeApp
            tamanho={78}
            raio={22}
            style={estilos.emblemaMarca}
          />
          <Etiqueta
            texto={t('login.badge')}
            cor="#FFFFFF"
            fundo={comAlfa('#FFFFFF', 0.16)}
            style={estilos.etiquetaMarca}
          />
          <Text style={estilos.titulo}>ANIME IA</Text>
          <Text style={estilos.subtitulo}>{t('login.tagline')}</Text>
        </View>

        <View
          style={[
            estilos.cartao,
            {
              backgroundColor: tema.superficie,
              borderColor: comAlfa(tema.dourado, 0.35),
            },
          ]}
        >
          <View style={[estilos.linhaOuro, { backgroundColor: tema.dourado }]} />
          <Text style={[estilos.rotulo, { color: tema.textoSecundario }]}>
            {firebaseAtivo ? t('login.account') : t('login.localMode')}
          </Text>

          {firebaseAtivo ? (
            usuario ? (
              <>
                <View style={estilos.linhaUsuario}>
                  <View
                    style={[
                      estilos.avatar,
                      { backgroundColor: comAlfa(tema.acento || tema.primaria, 0.12) },
                    ]}
                  >
                    <Text
                      style={[estilos.avatarTexto, { color: tema.acento || tema.primaria }]}
                    >
                      {(usuario.email || 'U').slice(0, 1).toUpperCase()}
                    </Text>
                  </View>
                  <View style={estilos.dadosUsuario}>
                    <Text style={[estilos.nomeUsuario, { color: tema.texto }]}>
                      {usuario.email || t('login.connected')}
                    </Text>
                    <Text
                      style={[
                        estilos.textoApoio,
                        { color: tema.textoSecundario },
                      ]}
                    >
                      {t('login.synced')}
                    </Text>
                  </View>
                </View>

                <View
                  style={[estilos.divisor, { backgroundColor: tema.borda }]}
                />

                <Botao
                  titulo={t('login.continue')}
                  onPress={entrarLocal}
                  tema={tema}
                  style={estilos.botaoEntrar}
                />
                <Pressable onPress={sairConta} accessibilityRole="button">
                  <Text style={[estilos.link, { color: tema.textoSecundario }]}>
                    {t('login.logout')}
                  </Text>
                </Pressable>
              </>
            ) : (
              <>
                <Text style={[estilos.descricao, { color: tema.texto }]}>
                  Entre ou crie uma conta para sincronizar suas aventuras.
                </Text>

                <TextInput
                  value={email}
                  onChangeText={valor => {
                    setEmail(valor);
                    setErro(null);
                  }}
                  placeholder={t('login.email')}
                  placeholderTextColor={tema.textoSecundario}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  editable={!autenticando}
                  style={[
                    estilos.entrada,
                    {
                      color: tema.texto,
                      borderColor: tema.borda,
                      backgroundColor: comAlfa(tema.acento || tema.primaria, 0.03),
                    },
                  ]}
                />

                <TextInput
                  value={senha}
                  onChangeText={valor => {
                    setSenha(valor);
                    setErro(null);
                  }}
                  placeholder={t('login.password')}
                  placeholderTextColor={tema.textoSecundario}
                  secureTextEntry
                  editable={!autenticando}
                  style={[
                    estilos.entrada,
                    {
                      color: tema.texto,
                      borderColor: tema.borda,
                      backgroundColor: comAlfa(tema.acento || tema.primaria, 0.03),
                    },
                  ]}
                />

                {erro ? (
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
                      {erro}
                    </Text>
                  </View>
                ) : null}

                <View style={estilos.acoesAuth}>
                  <Botao
                    titulo={
                      autenticando ? t('login.entering') : t('login.enter')
                    }
                    onPress={() => autenticar(false)}
                    tema={tema}
                    desabilitado={autenticando}
                    style={estilos.botaoAuth}
                  />
                  <Botao
                    titulo={t('login.create')}
                    onPress={() => autenticar(true)}
                    tema={tema}
                    tipo="secundario"
                    desabilitado={autenticando}
                    style={estilos.botaoAuth}
                  />
                </View>

                {autenticando ? (
                  <ActivityIndicator
                    color={tema.acento || tema.primaria}
                    style={estilos.indicador}
                  />
                ) : null}

                <View
                  style={[estilos.divisor, { backgroundColor: tema.borda }]}
                />

                <Pressable
                  accessibilityRole="button"
                  onPress={entrarLocal}
                  style={estilos.linkSemConta}
                >
                  <Text style={[estilos.linkSemContaTexto, { color: tema.acento || tema.primaria }]}>
                    {t('login.guest')}
                  </Text>
                  <Text
                    style={[estilos.textoApoio, { color: tema.textoSecundario }]}
                  >
                    {t('login.guestHint')}
                  </Text>
                </Pressable>
              </>
            )
          ) : (
            <>
              <Text style={[estilos.descricao, { color: tema.texto }]}>
                {t('login.firebaseOff')}
              </Text>

              <Botao
                titulo={t('login.localContinue')}
                onPress={entrarLocal}
                tema={tema}
                style={estilos.botaoEntrar}
              />

              <Text
                style={[estilos.link, { color: tema.textoSecundario }]}
              >
                {t('login.noPassword')}
              </Text>
            </>
          )}
        </View>

        <Text style={[estilos.rodape, { color: comAlfa('#FFFFFF', 0.7) }]}>
          {t('login.footer')}
        </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  tela: {
    flex: 1,
  },
  botaoConfigFlutuante: {
    position: 'absolute',
    top: 16,
    right: 16,
    zIndex: 5,
  },
  voltarFlutuante: {
    position: 'absolute',
    top: 16,
    left: 16,
    zIndex: 5,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  cenaFundo: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  conteudo: {
    flexGrow: 1,
    paddingHorizontal: ESPACO.xl,
    paddingTop: ESPACO.xxl,
    paddingBottom: ESPACO.xl,
    justifyContent: 'center',
  },
  marca: {
    alignItems: 'center',
    marginBottom: ESPACO.xxl,
  },
  emblemaMarca: {
    marginBottom: ESPACO.md,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  etiquetaMarca: {
    alignSelf: 'center',
  },
  titulo: {
    color: '#FFFFFF',
    fontSize: 43,
    fontWeight: '900',
    letterSpacing: 3,
    marginTop: ESPACO.md,
  },
  subtitulo: {
    color: 'rgba(255,255,255,0.86)',
    fontSize: FONTE.media,
    marginTop: ESPACO.sm,
    textAlign: 'center',
    maxWidth: 280,
    lineHeight: 23,
  },
  cartao: {
    borderRadius: 28,
    borderWidth: 1,
    padding: ESPACO.xl,
    shadowColor: '#02141F',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.28,
    shadowRadius: 28,
    elevation: 12,
  },
  linhaOuro: {
    width: 44,
    height: 4,
    borderRadius: 2,
    marginBottom: ESPACO.md,
  },
  rotulo: {
    fontSize: FONTE.pequena,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  linhaUsuario: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: ESPACO.md,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarTexto: {
    fontSize: 22,
    fontWeight: '900',
  },
  dadosUsuario: {
    flex: 1,
    marginLeft: ESPACO.md,
  },
  nomeUsuario: {
    fontSize: FONTE.media,
    fontWeight: '800',
  },
  textoApoio: {
    fontSize: FONTE.pequena,
    lineHeight: 17,
    marginTop: 2,
  },
  divisor: {
    height: 1,
    marginVertical: ESPACO.lg,
  },
  entrada: {
    borderWidth: 1,
    borderRadius: RAIO.md,
    fontSize: FONTE.corpo,
    paddingHorizontal: ESPACO.md,
    paddingVertical: ESPACO.sm,
    marginTop: ESPACO.md,
    minHeight: 48,
  },
  erro: {
    borderWidth: 1,
    borderRadius: RAIO.md,
    padding: ESPACO.sm,
    marginTop: ESPACO.md,
  },
  erroTexto: {
    fontSize: FONTE.pequena,
    lineHeight: 18,
    fontWeight: '600',
  },
  acoesAuth: {
    flexDirection: 'row',
    gap: ESPACO.sm,
    marginTop: ESPACO.lg,
  },
  botaoAuth: {
    flex: 1,
    minHeight: 46,
  },
  indicador: {
    marginTop: ESPACO.md,
  },
  descricao: {
    fontSize: FONTE.corpo,
    lineHeight: 23,
  },
  botaoEntrar: {
    marginTop: ESPACO.xl,
  },
  link: {
    fontSize: FONTE.pequena,
    textAlign: 'center',
    marginTop: ESPACO.md,
  },
  linkSemConta: {
    alignItems: 'center',
    paddingVertical: ESPACO.xs,
  },
  linkSemContaTexto: {
    fontSize: FONTE.corpo,
    fontWeight: '800',
    textAlign: 'center',
  },
  rodape: {
    fontSize: FONTE.pequena,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: ESPACO.xl,
    fontStyle: 'italic',
  },
});
