import React from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import Text from './Texto';
import { ESPACO, FONTE, RAIO, comAlfa, elevacao } from './tema';
import { tocarEfeito } from '../services/audio';

export function BotaoConfig({ onPress, tema, label = 'Configurações', style }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={evento => {
        tocarEfeito('sfx_click');
        onPress?.(evento);
      }}
      style={({ pressed }) => [
        estilos.botaoConfig,
        {
          backgroundColor: tema.superficie,
          borderColor: tema.borda,
          opacity: pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      <Ionicons name="settings-outline" size={20} color={tema.acento || tema.primaria} />
    </Pressable>
  );
}

export function Cartao({ children, tema, style, destaque = false }) {
  return (
    <View
      style={[
        estilos.cartao,
        elevacao(tema),
        {
          backgroundColor: tema.superficie,
          borderColor: destaque ? comAlfa(tema.acento || tema.primaria, 0.32) : tema.borda,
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
  const solido = tipo === 'primario' || tipo === 'destaque';
  const fundo =
    tipo === 'primario'
      ? tema.primaria
      : tipo === 'destaque'
        ? tema.destaque
        : tipo === 'secundario'
          ? comAlfa(tema.acento || tema.primaria, 0.1)
          : 'transparent';
  const corTexto = solido ? '#FFFFFF' : tema.acento || tema.primaria;
  const borda =
    tipo === 'secundario'
      ? comAlfa(tema.acento || tema.primaria, 0.32)
      : tipo === 'fantasma'
        ? 'transparent'
        : fundo;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: desabilitado }}
      onPress={evento => {
        if (!desabilitado) {
          tocarEfeito('sfx_click');
        }
        onPress?.(evento);
      }}
      disabled={desabilitado}
      style={({ pressed }) => [
        estilos.botao,
        solido && estilos.botaoSolido,
        solido && { shadowColor: tema.sombra || '#0A2A3A' },
        {
          backgroundColor: fundo,
          borderColor: borda,
          opacity: desabilitado ? 0.45 : pressed ? 0.86 : 1,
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
        {
          height: altura,
          backgroundColor: comAlfa(tema.texto, 0.1),
          borderColor: comAlfa(tema.texto, 0.08),
        },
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
      >
        <View style={estilos.brilhoVida} />
      </View>
    </View>
  );
}

export function Emblema({
  tema,
  emoji = '⚓',
  icone = null,
  corIcone = null,
  imagem = null,
  tamanho = 56,
  style,
}) {
  const ladoImagem = Math.max(1, tamanho - 6);
  return (
    <View
      style={[
        estilos.emblema,
        {
          width: tamanho,
          height: tamanho,
          borderRadius: tamanho / 2,
          borderColor: comAlfa(tema.dourado || '#C9A227', 0.8),
          backgroundColor: comAlfa(tema.acento || tema.primaria, 0.1),
        },
        style,
      ]}
    >
      {imagem ? (
        <Image
          source={imagem}
          style={{
            width: ladoImagem,
            height: ladoImagem,
            borderRadius: ladoImagem / 2,
          }}
        />
      ) : icone ? (
        <Ionicons
          name={icone}
          size={Math.round(tamanho * 0.46)}
          color={corIcone || tema.acento || tema.primaria}
        />
      ) : (
        <Text style={{ fontSize: Math.round(tamanho * 0.46) }}>{emoji}</Text>
      )}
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
  botaoConfig: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartao: {
    borderWidth: 1,
    borderRadius: RAIO.lg,
    padding: ESPACO.lg,
  },
  botao: {
    borderWidth: 1,
    borderRadius: RAIO.pilula,
    minHeight: 50,
    paddingHorizontal: ESPACO.xl,
    paddingVertical: ESPACO.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botaoSolido: {
    borderWidth: 0,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 5,
  },
  textoBotao: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  etiqueta: {
    alignSelf: 'flex-start',
    borderRadius: RAIO.pilula,
    paddingHorizontal: ESPACO.sm + 2,
    paddingVertical: 4,
  },
  textoEtiqueta: {
    fontSize: FONTE.micro,
    fontWeight: '800',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
  trilhoVida: {
    width: '100%',
    borderRadius: RAIO.pilula,
    borderWidth: 1,
    overflow: 'hidden',
  },
  preenchimentoVida: {
    borderRadius: RAIO.pilula,
    overflow: 'hidden',
  },
  brilhoVida: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '45%',
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  emblema: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  rotulo: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  tituloSecao: {
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
});
