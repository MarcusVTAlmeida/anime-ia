import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ESPACO, FONTE, RAIO, comAlfa } from './tema';

export function Cartao({ children, tema, style, destaque = false }) {
  return (
    <View
      style={[
        estilos.cartao,
        {
          backgroundColor: tema.superficie,
          borderColor: destaque ? comAlfa(tema.primaria, 0.35) : tema.borda,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Botao({
  titulo,
  onPress,
  tema,
  tipo = 'primario',
  desabilitado = false,
  style,
  textoStyle,
}) {
  const fundo =
    tipo === 'primario'
      ? tema.primaria
      : tipo === 'destaque'
      ? tema.destaque
      : 'transparent';
  const corTexto =
    tipo === 'primario' || tipo === 'destaque' ? '#FFFFFF' : tema.primaria;
  const borda =
    tipo === 'secundario'
      ? tema.primaria
      : tipo === 'fantasma'
      ? 'transparent'
      : fundo;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={desabilitado}
      style={({ pressed }) => [
        estilos.botao,
        {
          backgroundColor: fundo,
          borderColor: borda,
          opacity: desabilitado ? 0.45 : pressed ? 0.78 : 1,
        },
        style,
      ]}
    >
      <Text style={[estilos.textoBotao, { color: corTexto }, textoStyle]}>
        {titulo}
      </Text>
    </Pressable>
  );
}

export function Etiqueta({ texto, cor, fundo, style }) {
  return (
    <View
      style={[
        estilos.etiqueta,
        { backgroundColor: fundo || 'rgba(255,255,255,0.16)' },
        style,
      ]}
    >
      <Text style={[estilos.textoEtiqueta, { color: cor || '#FFFFFF' }]}>
        {texto}
      </Text>
    </View>
  );
}

export function BarraVida({ vida, vidaMaxima, tema, altura = 10 }) {
  const maxima = Math.max(1, Number(vidaMaxima) || 1);
  const atual = Math.max(0, Math.min(maxima, Number(vida) || 0));
  const proporcao = atual / maxima;
  const cor =
    proporcao <= 0.25
      ? tema.vida
      : proporcao <= 0.55
      ? tema.aviso
      : tema.sucesso;

  return (
    <View
      style={[
        estilos.trilhoVida,
        { height: altura, backgroundColor: comAlfa(tema.texto, 0.12) },
      ]}
    >
      <View
        style={[
          estilos.preenchimentoVida,
          {
            width: `${Math.max(0, proporcao * 100)}%`,
            height: altura,
            backgroundColor: cor,
          },
        ]}
      />
    </View>
  );
}

export function Rotulo({ children, tema, style }) {
  return (
    <Text style={[estilos.rotulo, { color: tema.textoSecundario }, style]}>
      {children}
    </Text>
  );
}

export function TituloSecao({ children, tema, style }) {
  return (
    <Text style={[estilos.tituloSecao, { color: tema.texto }, style]}>
      {children}
    </Text>
  );
}

const estilos = StyleSheet.create({
  cartao: {
    borderWidth: 1,
    borderRadius: RAIO.md,
    padding: ESPACO.lg,
    shadowColor: '#1C2B33',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  botao: {
    borderWidth: 1.5,
    borderRadius: RAIO.pilula,
    minHeight: 48,
    paddingHorizontal: ESPACO.xl,
    paddingVertical: ESPACO.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoBotao: {
    fontSize: FONTE.media,
    fontWeight: '700',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  etiqueta: {
    alignSelf: 'flex-start',
    borderRadius: RAIO.pilula,
    paddingHorizontal: ESPACO.sm + 2,
    paddingVertical: 3,
  },
  textoEtiqueta: {
    fontSize: FONTE.pequena,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  trilhoVida: {
    width: '100%',
    borderRadius: RAIO.pilula,
    overflow: 'hidden',
  },
  preenchimentoVida: {
    borderRadius: RAIO.pilula,
  },
  rotulo: {
    fontSize: FONTE.pequena,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  tituloSecao: {
    fontSize: FONTE.media,
    fontWeight: '800',
  },
});
