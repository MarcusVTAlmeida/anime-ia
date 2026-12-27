import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import Ionicons from 'react-native-vector-icons/Ionicons';
import Text from '../ui/Texto';
import HistoriaScreen from '../screens/HistoriaScreen';
import HistoricoScreen from '../screens/HistoricoScreen';
import SharedStoriesScreen from '../screens/SharedStoriesScreen';
import ConfiguracoesScreen from '../screens/ConfiguracoesScreen';
import RelacoesScreen from '../screens/RelacoesScreen';
import FichaScreen from '../screens/FichaScreen';
import MissoesScreen from '../screens/MissoesScreen';
import BarraAbas from '../ui/BarraAbas';
import { getUniverso, UNIVERSO_PADRAO } from '../universes';
import { obterTema } from '../ui/tema';
import { useIdioma } from '../i18n';
import { GameProvider } from './GameContext';

const Tabs = createBottomTabNavigator();

function icone(nome) {
  return function TabIcon({ focused, color, size }) {
    return (
      <Ionicons
        name={focused ? nome : `${nome}-outline`}
        size={size || 22}
        color={color}
      />
    );
  };
}

const ICONES = {
  Historia: icone('book'),
  Historico: icone('time'),
  Inicios: icone('compass'),
  Relacoes: icone('people'),
  Config: icone('settings'),
};

function criarBarra(tema) {
  return function BarraJogo(props) {
    return <BarraAbas {...props} tema={tema} />;
  };
}

function BotaoSair({ cor, onPress, titulo, descricao }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={descricao}
      hitSlop={10}
      onPress={onPress}
      style={({ pressed }) => [estilos.sair, { opacity: pressed ? 0.65 : 1 }]}
    >
      <Ionicons name="exit-outline" size={18} color={cor} />
      <Text style={[estilos.textoSair, { color: cor }]}>{titulo}</Text>
    </Pressable>
  );
}

export default function JogoTabs({ navigation, route }) {
  const { t } = useIdioma();
  const universoId = route.params?.universoId || UNIVERSO_PADRAO;
  const personagemId = route.params?.personagemId;
  const universo = getUniverso(universoId);
  const tema = obterTema(universo);
  const params = { universoId, personagemId };
  const Barra = useMemo(() => criarBarra(tema), [tema]);
  const botaoSair = (
    <BotaoSair
      cor={tema.acento || tema.primaria}
      onPress={() => navigation.goBack()}
      titulo={t('tabs.exit')}
      descricao={t('tabs.exitHint')}
    />
  );

  return (
    <GameProvider universoId={universoId} personagemId={personagemId}>
      <Tabs.Navigator
        tabBar={Barra}
        screenOptions={{
          headerStyle: { backgroundColor: tema.fundo },
          headerTitleStyle: {
            color: tema.texto,
            fontWeight: '800',
          },
          headerShadowVisible: false,
          headertintColor: tema.acento || tema.primaria,
          sceneStyle: { backgroundColor: tema.fundo },
          // A opção do React Navigation exige uma função; o componente já está fora do render.
          // eslint-disable-next-line react/no-unstable-nested-components
          headerRight: () => (
            <View style={estilos.acoesCabecalho}>{botaoSair}</View>
          ),
          tabBarActivetintColor: tema.acento || tema.primaria,
          tabBarInactiveTintColor: tema.textoSecundario,
        }}
      >
        <Tabs.Screen
          name="Historia"
          component={HistoriaScreen}
          initialParams={params}
          options={{
            title: t('tabs.historia'),
            tabBarIcon: ICONES.Historia,
          }}
        />
        <Tabs.Screen
          name="Historico"
          component={HistoricoScreen}
          initialParams={params}
          options={{
            title: t('tabs.historico'),
            tabBarIcon: ICONES.Historico,
          }}
        />
        <Tabs.Screen
          name="Inicios"
          component={SharedStoriesScreen}
          initialParams={params}
          options={{
            title: t('tabs.inicios'),
            tabBarIcon: ICONES.Inicios,
          }}
        />
        <Tabs.Screen
          name="Relacoes"
          component={RelacoesScreen}
          initialParams={params}
          options={{
            title: t('tabs.relacoes'),
            tabBarIcon: ICONES.Relacoes,
          }}
        />
        <Tabs.Screen
          name="Ficha"
          component={FichaScreen}
          initialParams={params}
          options={{
            title: t('tabs.ficha'),
            tabBarButton: () => null,
            tabBarItemStyle: { display: 'none' },
          }}
        />
        <Tabs.Screen
          name="Missoes"
          component={MissoesScreen}
          initialParams={params}
          options={{
            title: t('tabs.missoes'),
            tabBarButton: () => null,
            tabBarItemStyle: { display: 'none' },
          }}
        />
        <Tabs.Screen
          name="Config"
          component={ConfiguracoesScreen}
          initialParams={params}
          options={{
            title: t('tabs.config'),
            tabBarIcon: ICONES.Config,
          }}
        />
      </Tabs.Navigator>
    </GameProvider>
  );
}

const estilos = StyleSheet.create({
  sair: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 40,
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  textoSair: {
    fontSize: 14,
    fontWeight: '800',
  },
  acoesCabecalho: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 4,
  },
});
