import React, { useMemo } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import Ionicons from 'react-native-vector-icons/Ionicons';
import HomeScreen from '../screens/HomeScreen';
import UniversoScreen from '../screens/UniversoScreen';
import SobreScreen from '../screens/SobreScreen';
import RankingScreen from '../screens/RankingScreen';
import ConfiguracoesScreen from '../screens/ConfiguracoesScreen';
import { BotaoConfig } from '../ui/components';
import BarraAbas from '../ui/BarraAbas';
import { getUniverso, UNIVERSO_PADRAO } from '../universes';
import { obterTema } from '../ui/tema';
import { useIdioma } from '../i18n';

const Stack = createNativeStackNavigator();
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
  Inicio: icone('home'),
  Ranking: icone('trophy'),
  Config: icone('settings'),
};

function criarBarra(tema) {
  return function BarraPrincipal(props) {
    return <BarraAbas {...props} tema={tema} />;
  };
}

function InicioStack() {
  const { t } = useIdioma();
  const tema = obterTema(null);

  return (
    <Stack.Navigator
      screenOptions={({ navigation, route }) => ({
        headerStyle: { backgroundColor: tema.fundo },
        headertintColor: tema.acento || tema.primaria,
        headerTitleStyle: { fontWeight: '800', color: tema.texto },
        headerShadowVisible: false,
        headerBackTitle: t('nav.back'),
        contentStyle: { backgroundColor: tema.fundo },
        // eslint-disable-next-line react/no-unstable-nested-components
        headerRight: () =>
          route.name === 'Home' ? undefined : (
            <BotaoConfig
              tema={tema}
              label={t('config.title')}
              onPress={() =>
                navigation.navigate('Config', {
                  universoId: route.params?.universoId || UNIVERSO_PADRAO,
                })
              }
            />
          ),
      })}
    >
      <Stack.Screen
        name="Home"
        component={HomeScreen}
        initialParams={{ universoId: UNIVERSO_PADRAO }}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Universo"
        component={UniversoScreen}
        options={({ route }) => {
          const universo = getUniverso(route.params?.universoId);
          return {
            title: universo?.config?.nome || t('nav.universe'),
          };
        }}
      />
      <Stack.Screen
        name="Sobre"
        component={SobreScreen}
        initialParams={{ universoId: UNIVERSO_PADRAO }}
        options={{ title: t('nav.sobre') }}
      />
    </Stack.Navigator>
  );
}

/**
 * Abas principais do app: ficam visíveis na tela inicial, no universo, no
 * ranking e nos ajustes. A sessão de jogo abre acima delas com as próprias
 * abas para não misturar leitura com navegação global.
 */
export default function RootTabs() {
  const { t } = useIdioma();
  const tema = obterTema(null);
  const Barra = useMemo(() => criarBarra(tema), [tema]);

  return (
    <Tabs.Navigator
      tabBar={Barra}
      screenOptions={{
        headerShown: false,
        headerStyle: { backgroundColor: tema.fundo },
        headertintColor: tema.acento || tema.primaria,
        headerTitleStyle: { fontWeight: '800', color: tema.texto },
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: tema.fundo },
        tabBarActivetintColor: tema.acento || tema.primaria,
        tabBarInactiveTintColor: tema.textoSecundario,
      }}
    >
      <Tabs.Screen
        name="Inicio"
        component={InicioStack}
        options={{
          title: t('tabs.inicio'),
          tabBarIcon: ICONES.Inicio,
          tabBarAccessibilityLabel: t('tabs.inicio'),
        }}
      />
      <Tabs.Screen
        name="Ranking"
        component={RankingScreen}
        initialParams={{ universoId: UNIVERSO_PADRAO }}
        options={{
          title: t('tabs.ranking'),
          tabBarIcon: ICONES.Ranking,
          headerShown: true,
          headerTitle: t('nav.ranking'),
        }}
      />
      <Tabs.Screen
        name="Config"
        component={ConfiguracoesScreen}
        initialParams={{ universoId: UNIVERSO_PADRAO }}
        options={{
          title: t('tabs.config'),
          tabBarIcon: ICONES.Config,
          headerShown: true,
          headerTitle: t('config.title'),
        }}
      />
    </Tabs.Navigator>
  );
}
