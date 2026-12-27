import React from 'react';
import { StyleSheet, View } from 'react-native';

const FAIXAS = Array.from({ length: 16 }, (_, indice) => `${(indice + 1) * 5}%`);

/**
 * Escurece a parte de baixo de uma imagem em faixas sobrepostas de 5% com
 * pouca opacidade cada, formando um degradê suave sem biblioteca nativa.
 */
export default function Scrim({ base = 0.04 }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: `rgba(4, 16, 26, ${base})` },
        ]}
      />
      {FAIXAS.map(altura => (
        <View
          key={altura}
          style={[estilos.faixa, { height: altura }]}
        />
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  faixa: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(4, 16, 26, 0.085)',
  },
});
