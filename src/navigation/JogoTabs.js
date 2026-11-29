import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import HistoriaScreen from '../screens/HistoriaScreen';
import HistoricoScreen from '../screens/HistoricoScreen';
import SharedStoriesScreen from '../screens/SharedStoriesScreen';
import { getUniverso, UNIVERSO_PADRAO } from '../universes';
import { obterTema } from '../ui/tema';
import { GameProvider } from './GameContext';

const Tabs = createBottomTabNavigator();

function icone(emoji) {
  return function TabIcon({ focused }) {
    return (
      <Text style={[estilos.icone, !focused && estilos.iconeInativo]}>
        {emoji}
      </Text>
    );
  };
}

function BotaoSair({ cor, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Sair da campanha"
      hitSlop={10}
      onPress={onPress}
      style={estilos.sair}
    >
      <Text style={[estilos.textoSair, { color: cor }]}>Sair</Text>
    </Pressable>
  );
}

export default function JogoTabs({ navigation, route }) {
  const universoId = route.params?.universoId || UNIVERSO_PADRAO;
  const personagemId = route.params?.personagemId;
  const universo = getUniverso(universoId);
  const tema = obterTema(universo);
  const params = { universoId, personagemId };
  const botaoSair = (
    <BotaoSair cor={tema.primaria} onPress={() => navigation.goBack()} />
  );

  return (
    <GameProvider universoId={universoId} personagemId={personagemId}>
      <Tabs.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: tema.fundo },
          headerTitleStyle: {
            color: tema.texto,
            fontWeight: '800',
          },
          headerShadowVisible: false,
          headerTintColor: tema.primaria,
          // A opção do React Navigation exige uma função; o componente já está fora do render.
          // eslint-disable-next-line react/no-unstable-nested-components
          headerRight: () => botaoSair,
          tabBarActiveTintColor: tema.primaria,
          tabBarInactiveTintColor: tema.textoSecundario,
          tabBarStyle: {
            backgroundColor: tema.superficie,
            borderTopColor: tema.borda,
            paddingTop: 5,
          },
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: '700',
            paddingBottom: 3,
          },
        }}
      >
        <Tabs.Screen
          name="Historia"
          component={HistoriaScreen}
          initialParams={params}
          options={{
            title: 'História',
            tabBarIcon: icone('📖'),
          }}
        />
        <Tabs.Screen
          name="Historico"
          component={HistoricoScreen}
          initialParams={params}
          options={{
            title: 'Histórico',
            tabBarIcon: icone('🕰️'),
          }}
        />
        <Tabs.Screen
          name="Inicios"
          component={SharedStoriesScreen}
          initialParams={params}
          options={{
            title: 'Inícios',
            tabBarIcon: icone('🧭'),
          }}
        />
      </Tabs.Navigator>
    </GameProvider>
  );
}

const estilos = StyleSheet.create({
  icone: {
    fontSize: 19,
  },
  iconeInativo: {
    opacity: 0.5,
  },
  sair: {
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  textoSair: {
    fontSize: 14,
    fontWeight: '700',
  },
});
