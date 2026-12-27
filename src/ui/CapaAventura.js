import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { comAlfa } from './tema';

/**
 * Miniatura de capa de aventura.
 * Usa a arte registrada em `capas.js` ou o ícone do universo; sem arte,
 * desenha uma capa com as cores do tema.
 */
export default function CapaAventura({
  tema,
  imagem = null,
  icone = null,
  tamanho = 56,
}) {
  const raio = Math.round(tamanho * 0.28);
  const arte = imagem || icone;

  if (arte) {
    return (
      <Image
        source={arte}
        style={{ width: tamanho, height: tamanho, borderRadius: raio }}
      />
    );
  }

  return (
    <View
      style={[
        estilos.capa,
        {
          width: tamanho,
          height: tamanho,
          borderRadius: raio,
          backgroundColor: tema.primaria,
        },
      ]}
    >
      <View
        style={[
          estilos.circulo,
          {
            width: tamanho * 0.82,
            height: tamanho * 0.82,
            borderRadius: tamanho * 0.41,
            backgroundColor: comAlfa(tema.secundaria, 0.8),
          },
        ]}
      />
      <View
        style={[
          estilos.circulo2,
          {
            width: tamanho * 0.5,
            height: tamanho * 0.5,
            borderRadius: tamanho * 0.25,
            backgroundColor: comAlfa(tema.destaque, 0.42),
          },
        ]}
      />
      <Ionicons
        name="compass-outline"
        size={Math.round(tamanho * 0.4)}
        color="#FFFFFF"
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  capa: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  circulo: {
    position: 'absolute',
    top: -14,
    right: -16,
  },
  circulo2: {
    position: 'absolute',
    bottom: -10,
    left: -8,
  },
});
