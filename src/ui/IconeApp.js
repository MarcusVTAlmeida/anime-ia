import React from 'react';
import { Image, StyleSheet } from 'react-native';

// Ícone oficial do app (mesma arte do launcher e da ficha da Play Store).
const ICONE_APP = require('../../assets/icone/icone-play-512.png');

export default function IconeApp({ tamanho = 44, raio, style }) {
  return (
    <Image
      source={ICONE_APP}
      accessibilityLabel="AnimeIA"
      accessibilityIgnoresInvertColors
      style={[
        estilos.icone,
        {
          width: tamanho,
          height: tamanho,
          borderRadius:
            typeof raio === 'number' ? raio : Math.round(tamanho * 0.24),
        },
        style,
      ]}
    />
  );
}

const estilos = StyleSheet.create({
  icone: {
    resizeMode: 'cover',
  },
});
