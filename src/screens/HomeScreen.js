import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getUniverso, listarUniversos, UNIVERSO_PADRAO } from '../universes';
import { Etiqueta, Rotulo } from '../ui/components';
import { ESPACO, FONTE, RAIO, comAlfa, obterTema } from '../ui/tema';

export default function HomeScreen({ navigation, route }) {
  const universoId = route.params?.universoId || UNIVERSO_PADRAO;
  const universos = listarUniversos();
  const tema = obterTema(
    getUniverso(universoId) || getUniverso(UNIVERSO_PADRAO),
  );

  return (
    <SafeAreaView
      style={[estilos.tela, { backgroundColor: tema.fundo }]}
      edges={['left', 'right', 'bottom']}
    >
      <ScrollView
        contentContainerStyle={estilos.conteudo}
        showsVerticalScrollIndicator={false}
      >
        <Rotulo tema={tema}>BEM-VINDO AO CONVÉS</Rotulo>
        <Text style={[estilos.titulo, { color: tema.texto }]}>
          Escolha seu universo
        </Text>
        <Text style={[estilos.subtitulo, { color: tema.textoSecundario }]}>
          Cada mundo tem suas regras, seus personagens e suas marés. Comece por
          um deles.
        </Text>

        <View style={estilos.lista}>
          {universos.map(universo => {
            const temaUniverso = obterTema(universo);
            return (
              <Pressable
                key={universo.id}
                accessibilityRole="button"
                onPress={() =>
                  navigation.navigate('Universo', {
                    universoId: universo.id,
                  })
                }
                style={({ pressed }) => [
                  estilos.cartaoUniverso,
                  {
                    backgroundColor: temaUniverso.superficie,
                    borderColor: temaUniverso.borda,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <View
                  style={[
                    estilos.capa,
                    {
                      backgroundColor: temaUniverso.primaria,
                    },
                  ]}
                >
                  <View
                    style={[
                      estilos.capaCirculo,
                      {
                        backgroundColor: comAlfa(temaUniverso.secundaria, 0.65),
                      },
                    ]}
                  />
                  <Text style={estilos.emoji}>{universo.emoji}</Text>
                  <Etiqueta
                    texto="DISPONÍVEL"
                    cor="#FFFFFF"
                    fundo={comAlfa('#FFFFFF', 0.2)}
                  />
                  <Text style={estilos.nomeUniverso}>{universo.nome}</Text>
                  <Text style={estilos.subtituloUniverso}>
                    {universo.subtitulo}
                  </Text>
                </View>

                <View style={estilos.corpoCartao}>
                  <Text
                    style={[
                      estilos.descricao,
                      { color: temaUniverso.textoSecundario },
                    ]}
                  >
                    {universo.descricao}
                  </Text>

                  <View style={estilos.metricas}>
                    <View style={estilos.metrica}>
                      <Text
                        style={[
                          estilos.numeroMetrica,
                          { color: temaUniverso.primaria },
                        ]}
                      >
                        {universo.totalAtributos}
                      </Text>
                      <Text
                        style={[
                          estilos.rotuloMetrica,
                          { color: temaUniverso.textoSecundario },
                        ]}
                      >
                        ATRIBUTOS
                      </Text>
                    </View>
                    <View
                      style={[
                        estilos.separadorMetrica,
                        { backgroundColor: temaUniverso.borda },
                      ]}
                    />
                    <View style={estilos.metrica}>
                      <Text
                        style={[
                          estilos.numeroMetrica,
                          { color: temaUniverso.primaria },
                        ]}
                      >
                        {universo.totalEstilos}
                      </Text>
                      <Text
                        style={[
                          estilos.rotuloMetrica,
                          { color: temaUniverso.textoSecundario },
                        ]}
                      >
                        ESTILOS
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[
                      estilos.botaoCartao,
                      { backgroundColor: temaUniverso.primaria },
                    ]}
                  >
                    <Text style={estilos.textoBotaoCartao}>
                      Entrar no universo
                    </Text>
                    <Text style={estilos.seta}>→</Text>
                  </View>
                </View>
              </Pressable>
            );
          })}

          <View style={[estilos.cartaoFuturo, { borderColor: tema.borda }]}>
            <Text style={[estilos.iconeFuturo, { color: tema.primaria }]}>
              ✦
            </Text>
            <Text style={[estilos.tituloFuturo, { color: tema.texto }]}>
              Novos mundos no horizonte
            </Text>
            <Text
              style={[estilos.textoFuturo, { color: tema.textoSecundario }]}
            >
              A arquitetura já aceita outros animes. Novos universos entram como
              conteúdo, sem reescrever as telas.
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  tela: {
    flex: 1,
  },
  conteudo: {
    padding: ESPACO.xl,
    paddingBottom: ESPACO.xxl,
  },
  titulo: {
    fontSize: FONTE.grande,
    fontWeight: '900',
    marginTop: ESPACO.xs,
    letterSpacing: -0.4,
  },
  subtitulo: {
    fontSize: FONTE.corpo,
    lineHeight: 22,
    marginTop: ESPACO.sm,
    marginBottom: ESPACO.xl,
    maxWidth: 360,
  },
  lista: {
    gap: ESPACO.lg,
  },
  cartaoUniverso: {
    borderRadius: RAIO.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  capa: {
    padding: ESPACO.xl,
    minHeight: 190,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  capaCirculo: {
    position: 'absolute',
    width: 210,
    height: 210,
    borderRadius: 105,
    top: -70,
    right: -60,
  },
  emoji: {
    fontSize: 34,
    marginBottom: ESPACO.sm,
  },
  nomeUniverso: {
    color: '#FFFFFF',
    fontSize: FONTE.titulo,
    fontWeight: '900',
    marginTop: ESPACO.sm,
  },
  subtituloUniverso: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: FONTE.corpo,
    marginTop: 2,
  },
  corpoCartao: {
    padding: ESPACO.xl,
  },
  descricao: {
    fontSize: FONTE.corpo,
    lineHeight: 22,
  },
  metricas: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: ESPACO.lg,
  },
  metrica: {
    flex: 1,
  },
  numeroMetrica: {
    fontSize: FONTE.titulo,
    fontWeight: '900',
  },
  rotuloMetrica: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    marginTop: 2,
  },
  separadorMetrica: {
    width: 1,
    height: 32,
    marginHorizontal: ESPACO.lg,
  },
  botaoCartao: {
    marginTop: ESPACO.lg,
    borderRadius: RAIO.pilula,
    paddingVertical: ESPACO.md,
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
  seta: {
    color: '#FFFFFF',
    fontSize: FONTE.media,
    fontWeight: '800',
  },
  cartaoFuturo: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: RAIO.lg,
    padding: ESPACO.xl,
    alignItems: 'center',
  },
  iconeFuturo: {
    fontSize: 26,
    marginBottom: ESPACO.sm,
  },
  tituloFuturo: {
    fontSize: FONTE.media,
    fontWeight: '800',
    textAlign: 'center',
  },
  textoFuturo: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: ESPACO.xs,
    maxWidth: 300,
  },
});
