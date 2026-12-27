import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Text from './Texto';
import { comAlfa } from './tema';
import BannerAnuncio from '../ads/BannerAnuncio';

/**
 * Barra de abas desenhada pelo app: ícones vetoriais, alvo de toque de
 * 48dp, estado selecionado anunciado e respeito à área segura inferior.
 */
export default function BarraAbas({ state, descriptors, navigation, tema }) {
  const insets = useSafeAreaInsets();
  const rotas = state.routes.filter(rota => {
    const opcoes = descriptors[rota.key]?.options || {};
    return (
      opcoes.tabBarButton !== null &&
      opcoes.tabBarItemStyle?.display !== 'none'
    );
  });
  const rotaFocada = state.routes[state.index]?.key;

  return (
    <View
      style={[
        estilos.rodape,
        {
          backgroundColor: tema.superficie,
          borderTopColor: tema.borda,
        },
      ]}
    >
      <BannerAnuncio tema={tema} />
      <View
        style={[
          estilos.barra,
          { paddingBottom: Math.max(insets.bottom, 8) },
        ]}
      >
      {rotas.map(rota => {
        const opcoes = descriptors[rota.key]?.options || {};
        const focado = rota.key === rotaFocada;
        const titulo = opcoes.tabBarLabel ?? opcoes.title ?? rota.name;
        const rotulo = typeof titulo === 'string' ? titulo : rota.name;
        const cor = focado ? (tema.acento || tema.primaria) : tema.textoSecundario;

        return (
          <Pressable
            key={rota.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focado }}
            accessibilityLabel={opcoes.tabBarAccessibilityLabel || rotulo}
            onPress={() => {
              const evento = navigation.emit({
                type: 'tabPress',
                target: rota.key,
                canPreventDefault: true,
              });
              if (!focado && !evento.defaultPrevented) {
                navigation.navigate(rota.name, rota.params);
              }
            }}
            onLongPress={() =>
              navigation.emit({ type: 'tabLongPress', target: rota.key })
            }
            style={({ pressed }) => [
              estilos.item,
              { opacity: pressed ? 0.65 : 1 },
            ]}
          >
            <View
              style={[
                estilos.iconeCaixa,
                focado && { backgroundColor: comAlfa(tema.acento || tema.primaria, 0.12) },
              ]}
            >
              {typeof opcoes.tabBarIcon === 'function'
                ? opcoes.tabBarIcon({ focused: focado, color: cor, size: 22 })
                : null}
            </View>
            <Text
              numberOfLines={1}
              style={[
                estilos.rotulo,
                { color: cor },
                focado ? estilos.rotuloFocado : estilos.rotuloInativo,
              ]}
            >
              {rotulo}
            </Text>
          </Pressable>
        );
      })}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  rodape: {
    borderTopWidth: 1,
  },
  barra: {
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingTop: 6,
    paddingHorizontal: 6,
  },
  item: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 2,
  },
  iconeCaixa: {
    width: 48,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rotulo: {
    fontSize: 11,
    letterSpacing: 0.1,
  },
  rotuloFocado: {
    fontWeight: '900',
  },
  rotuloInativo: {
    fontWeight: '700',
  },
});
