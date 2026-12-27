import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Text from './Texto';
import { comAlfa } from './tema';

function iniciaisDoNome(nome) {
  const partes = String(nome || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!partes.length) {
    return '?';
  }
  if (partes.length === 1) {
    return partes[0].slice(0, 2).toUpperCase();
  }
  return `${partes[0][0]}${partes[1][0]}`.toUpperCase();
}

/**
 * Avatar do usuário: foto do perfil ou iniciais do nome em um círculo.
 */
export default function Avatar({ nome, foto, tamanho = 40, tema, style }) {
  const acento = tema?.acento || tema?.primaria || '#0B3C56';
  const redondo = {
    width: tamanho,
    height: tamanho,
    borderRadius: tamanho / 2,
  };

  if (foto) {
    return (
      <Image
        source={{ uri: foto }}
        accessibilityLabel={nome || 'Avatar'}
        accessibilityIgnoresInvertColors
        style={[
          estilos.foto,
          redondo,
          { backgroundColor: tema?.superficieAlt || '#EFE7D8' },
          style,
        ]}
      />
    );
  }

  return (
    <View
      style={[
        estilos.iniciais,
        redondo,
        { backgroundColor: comAlfa(acento, 0.14) },
        style,
      ]}
    >
      <Text
        style={[
          estilos.texto,
          { color: acento, fontSize: Math.max(11, Math.round(tamanho * 0.36)) },
        ]}
      >
        {iniciaisDoNome(nome)}
      </Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  foto: {
    resizeMode: 'cover',
  },
  iniciais: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  texto: {
    fontWeight: '900',
    letterSpacing: 0.2,
  },
});
