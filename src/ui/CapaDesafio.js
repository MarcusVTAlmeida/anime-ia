import React from 'react';
import { Image, ImageBackground, StyleSheet, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import Text from './Texto';
import { ESPACO, FONTE, comAlfa } from './tema';
import Scrim from './Scrim';

/**
 * Capa do desafio semanal.
 *
 * Com `imagem`, usa a arte do universo (ou uma capa específica da semana) com
 * um degradê escuro para o texto ficar legível. No canto aparece o ícone do
 * universo. Sem imagem, desenha uma capa com Views.
 */
export default function CapaDesafio({
  tema,
  semana,
  titulo,
  local,
  icone = null,
  imagem = null,
}) {
  const conteudo = (
    <>
      <View style={estilos.topo}>
        <View
          style={[
            estilos.selo,
            { backgroundColor: comAlfa(tema.dourado || '#C9A227', 0.24) },
          ]}
        >
          <Text style={[estilos.seloTexto, { color: tema.dourado }]}>
            SEMANA {semana}
          </Text>
        </View>
        {icone ? (
          <Image source={icone} style={estilos.icone} />
        ) : (
          <Ionicons
            name="sparkles"
            size={24}
            color={comAlfa('#FFFFFF', 0.9)}
          />
        )}
      </View>

      <Text style={estilos.titulo}>{titulo}</Text>
      <Text style={estilos.local}>{local}</Text>
    </>
  );

  if (imagem) {
    return (
      <ImageBackground
        source={imagem}
        style={estilos.capa}
        imageStyle={estilos.capaImagem}
      >
        <Scrim base={0.06} />
        {conteudo}
      </ImageBackground>
    );
  }

  return (
    <View style={[estilos.capa, { backgroundColor: tema.primaria }]}>
      <View
        style={[
          estilos.circuloGrande,
          { backgroundColor: comAlfa(tema.secundaria, 0.75) },
        ]}
      />
      <View
        style={[
          estilos.circuloPequeno,
          { backgroundColor: comAlfa(tema.destaque, 0.42) },
        ]}
      />
      <View style={[estilos.faixa, { backgroundColor: comAlfa('#FFFFFF', 0.07) }]} />
      {conteudo}
    </View>
  );
}

const estilos = StyleSheet.create({
  capa: {
    padding: ESPACO.xl,
    minHeight: 176,
    overflow: 'hidden',
  },
  capaImagem: {
    resizeMode: 'cover',
  },
  circuloGrande: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
    top: -110,
    right: -70,
  },
  circuloPequeno: {
    position: 'absolute',
    width: 130,
    height: 130,
    borderRadius: 65,
    bottom: -55,
    left: -35,
  },
  faixa: {
    position: 'absolute',
    width: '150%',
    height: 80,
    bottom: -40,
    left: -40,
    transform: [{ rotate: '-8deg' }],
  },
  topo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selo: {
    borderRadius: 999,
    paddingHorizontal: ESPACO.md,
    paddingVertical: 5,
  },
  seloTexto: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  icone: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.75)',
  },
  titulo: {
    color: '#FFFFFF',
    fontSize: FONTE.titulo,
    fontWeight: '900',
    letterSpacing: -0.4,
    marginTop: ESPACO.xl,
    maxWidth: '92%',
  },
  local: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: FONTE.corpo,
    fontWeight: '700',
    marginTop: 3,
  },
});
