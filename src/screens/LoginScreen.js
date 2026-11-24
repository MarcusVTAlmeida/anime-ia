import React, { useCallback } from 'react';
import {
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MENSAGENS_LOGIN, USUARIO_DEMO } from '../mocks';
import { Botao, Etiqueta } from '../ui/components';
import { ESPACO, FONTE, RAIO, comAlfa, obterTema } from '../ui/tema';
import { getUniverso, UNIVERSO_PADRAO } from '../universes';

export default function LoginScreen({ navigation, route }) {
  const universoId = route.params?.universoId || UNIVERSO_PADRAO;
  const universo = getUniverso(universoId);
  const tema = obterTema(universo);

  useFocusEffect(
    useCallback(() => {
      StatusBar.setBarStyle('light-content');
      return () => StatusBar.setBarStyle('dark-content');
    }, []),
  );

  function entrar() {
    navigation.navigate('Home', { universoId });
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
            SUA SESSÃO
          </Text>
          <View style={estilos.linhaUsuario}>
            <View
              style={[
                estilos.avatar,
                { backgroundColor: comAlfa(tema.primaria, 0.12) },
              ]}
            >
              <Text style={[estilos.avatarTexto, { color: tema.primaria }]}>
                {USUARIO_DEMO.apelido.slice(0, 1).toUpperCase()}
              </Text>
            </View>
            <View style={estilos.dadosUsuario}>
              <Text style={[estilos.nomeUsuario, { color: tema.texto }]}>
                {USUARIO_DEMO.apelido}
              </Text>
              <Text
                style={[estilos.textoApoio, { color: tema.textoSecundario }]}
              >
                {USUARIO_DEMO.frase}
              </Text>
            </View>
          </View>

          <View style={[estilos.divisor, { backgroundColor: tema.borda }]} />

          <Text style={[estilos.descricao, { color: tema.texto }]}>
            {universo?.config?.textos?.boasVindas || MENSAGENS_LOGIN[0]}
          </Text>

          <Botao
            titulo="Entrar e escolher universo"
            onPress={entrar}
            tema={tema}
            style={estilos.botaoEntrar}
          />

          <Pressable onPress={entrar} accessibilityRole="button">
            <Text style={[estilos.link, { color: tema.textoSecundario }]}>
              Dados salvos apenas neste dispositivo.
            </Text>
          </Pressable>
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
