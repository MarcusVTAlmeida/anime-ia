import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MENSAGENS_LOGIN } from '../mocks';
import {
  authDisponivel,
  criarConta,
  entrar,
  inicializarAuth,
  sair,
} from '../services/authService';
import { Botao, Etiqueta } from '../ui/components';
import { ESPACO, FONTE, RAIO, comAlfa, obterTema } from '../ui/tema';
import { getUniverso, UNIVERSO_PADRAO } from '../universes';

export default function LoginScreen({ navigation, route }) {
  const universoId = route.params?.universoId || UNIVERSO_PADRAO;
  const universo = getUniverso(universoId);
  const tema = obterTema(universo);
  const firebaseAtivo = authDisponivel();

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

  function entrarLocal() {
    navigation.navigate('Home', { universoId });
  }

  async function autenticar(criar = false) {
    if (autenticando) {
      return;
    }

    setErro(null);

    if (!String(email).trim() || !String(senha)) {
      setErro('Informe e-mail e senha.');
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

      setSenha('');
      navigation.navigate('Home', { universoId });
    } finally {
      setAutenticando(false);
    }
  }

  async function sairConta() {
    await sair();
    setUsuario(null);
    setSenha('');
    setErro(null);
  }

  return (
    <SafeAreaView
      style={[estilos.tela, { backgroundColor: tema.primaria }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <View
        style={[
          estilos.circuloGrande,
          { backgroundColor: comAlfa(tema.secundaria, 0.45) },
        ]}
      />
      <View
        style={[
          estilos.circuloPequeno,
          { backgroundColor: comAlfa(tema.destaque, 0.35) },
        ]}
      />

      <ScrollView
        contentContainerStyle={estilos.conteudo}
        showsVerticalScrollIndicator={false}
      >
        <View style={estilos.marca}>
          <Text style={estilos.emoji}>🏴‍☠️</Text>
          <Etiqueta
            texto="RPG NARRATIVO"
            cor="#FFFFFF"
            fundo={comAlfa('#FFFFFF', 0.18)}
            style={estilos.etiquetaMarca}
          />
          <Text style={estilos.titulo}>ANIME IA</Text>
          <Text style={estilos.subtitulo}>
            O mar escreve a história. Você decide o rumo.
          </Text>
        </View>

        <View
          style={[
            estilos.cartao,
            {
              backgroundColor: tema.superficie,
              borderColor: comAlfa('#FFFFFF', 0.5),
            },
          ]}
        >
          <Text style={[estilos.rotulo, { color: tema.textoSecundario }]}>
            {firebaseAtivo ? 'SUA CONTA' : 'MODO LOCAL'}
          </Text>

          {firebaseAtivo ? (
            usuario ? (
              <>
                <View style={estilos.linhaUsuario}>
                  <View
                    style={[
                      estilos.avatar,
                      { backgroundColor: comAlfa(tema.primaria, 0.12) },
                    ]}
                  >
                    <Text
                      style={[estilos.avatarTexto, { color: tema.primaria }]}
                    >
                      {(usuario.email || 'U').slice(0, 1).toUpperCase()}
                    </Text>
                  </View>
                  <View style={estilos.dadosUsuario}>
                    <Text style={[estilos.nomeUsuario, { color: tema.texto }]}>
                      {usuario.email || 'Conta conectada'}
                    </Text>
                    <Text
                      style={[
                        estilos.textoApoio,
                        { color: tema.textoSecundario },
                      ]}
                    >
                      Sessão sincronizada com o Firebase.
                    </Text>
                  </View>
                </View>

                <View
                  style={[estilos.divisor, { backgroundColor: tema.borda }]}
                />

                <Botao
                  titulo="Continuar"
                  onPress={entrarLocal}
                  tema={tema}
                  style={estilos.botaoEntrar}
                />
                <Pressable onPress={sairConta} accessibilityRole="button">
                  <Text style={[estilos.link, { color: tema.textoSecundario }]}>
                    Sair desta conta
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
                  placeholder="E-mail"
                  placeholderTextColor={tema.textoSecundario}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  editable={!autenticando}
                  style={[
                    estilos.entrada,
                    {
                      color: tema.texto,
                      borderColor: tema.borda,
                      backgroundColor: comAlfa(tema.primaria, 0.03),
                    },
                  ]}
                />

                <TextInput
                  value={senha}
                  onChangeText={valor => {
                    setSenha(valor);
                    setErro(null);
                  }}
                  placeholder="Senha"
                  placeholderTextColor={tema.textoSecundario}
                  secureTextEntry
                  editable={!autenticando}
                  style={[
                    estilos.entrada,
                    {
                      color: tema.texto,
                      borderColor: tema.borda,
                      backgroundColor: comAlfa(tema.primaria, 0.03),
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
                    titulo={autenticando ? 'Entrando...' : 'Entrar'}
                    onPress={() => autenticar(false)}
                    tema={tema}
                    desabilitado={autenticando}
                    style={estilos.botaoAuth}
                  />
                  <Botao
                    titulo="Criar conta"
                    onPress={() => autenticar(true)}
                    tema={tema}
                    tipo="secundario"
                    desabilitado={autenticando}
                    style={estilos.botaoAuth}
                  />
                </View>

                {autenticando ? (
                  <ActivityIndicator
                    color={tema.primaria}
                    style={estilos.indicador}
                  />
                ) : null}
              </>
            )
          ) : (
            <>
              <Text style={[estilos.descricao, { color: tema.texto }]}>
                Firebase ainda não está configurado neste build. O jogo continua
                salvando suas aventuras apenas neste dispositivo.
              </Text>

              <Botao
                titulo="Continuar no modo local"
                onPress={entrarLocal}
                tema={tema}
                style={estilos.botaoEntrar}
              />

              <Text
                style={[estilos.link, { color: tema.textoSecundario }]}
              >
                Nenhuma senha é armazenada pelo app.
              </Text>
            </>
          )}
        </View>

        <Text style={[estilos.rodape, { color: comAlfa('#FFFFFF', 0.7) }]}>
          {MENSAGENS_LOGIN[1]}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  tela: {
    flex: 1,
  },
  circuloGrande: {
    position: 'absolute',
    width: 340,
    height: 340,
    borderRadius: 170,
    top: -130,
    right: -110,
  },
  circuloPequeno: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
    bottom: -50,
    left: -70,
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
  emoji: {
    fontSize: 46,
    marginBottom: ESPACO.md,
  },
  etiquetaMarca: {
    alignSelf: 'center',
  },
  titulo: {
    color: '#FFFFFF',
    fontSize: FONTE.heroi,
    fontWeight: '900',
    letterSpacing: 2.5,
    marginTop: ESPACO.md,
  },
  subtitulo: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: FONTE.corpo,
    marginTop: ESPACO.sm,
    textAlign: 'center',
    maxWidth: 300,
    lineHeight: 21,
  },
  cartao: {
    borderRadius: RAIO.lg,
    borderWidth: 1,
    padding: ESPACO.xl,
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
  rodape: {
    fontSize: FONTE.pequena,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: ESPACO.xl,
    fontStyle: 'italic',
  },
});
