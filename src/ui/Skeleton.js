import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { comAlfa } from './tema';

export default function Skeleton({ tema, width = '100%', height = 16, style }) {
  const pulso = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulso, {
          toValue: 0.9,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(pulso, {
          toValue: 0.45,
          duration: 700,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulso]);

  return (
    <Animated.View
      style={[
        estilos.bloco,
        {
          width,
          height,
          backgroundColor: comAlfa(tema.texto, 0.1),
          opacity: pulso,
        },
        style,
      ]}
    />
  );
}

const estilos = StyleSheet.create({
  bloco: {
    borderRadius: 8,
  },
});
