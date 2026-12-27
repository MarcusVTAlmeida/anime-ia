import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import CriacaoScreen from '../screens/CriacaoScreen';
import ContaScreen from '../screens/ContaScreen';
import LoginScreen from '../screens/LoginScreen';
import { acessoRapidoAtivo } from '../services/acessoRapido';
import { useIdioma } from '../i18n';
import { getUniverso, UNIVERSO_PADRAO } from '../universes';
import { obterTema } from '../ui/tema';
import JogoTabs from './JogoTabs';
import RootTabs from './RootTabs';

const Stack = createNativeStackNavigator();

export default function RootNavigator() {
  const { t } = useIdioma();
  const temaAtual = obterTema(null);
  const [rotaInicial, setRotaInicial] = useState(null);

  useEffect(() => {
    let ativo = true;

    acessoRapidoAtivo().then(rapido => {
      if (ativo) {
        setRotaInicial(rapido ? 'Principal' : 'Login');
      }
    });

    return () => {
      ativo = false;
    };
  }, []);

  if (!rotaInicial) {
    return (
      <View
        style={[estilos.abertura, { backgroundColor: temaAtual.fundo }]}
      >
        <ActivityIndicator size="large" color={temaAtual.primaria} />
      </View>
    );
  }

  return (
    <Stack.Navigator
      initialRouteName={rotaInicial}
      screenOptions={{
        headerStyle: { backgroundColor: temaAtual.fundo },
        headerTintColor: temaAtual.primaria,
        headerTitleStyle: { fontWeight: '800', color: temaAtual.texto },
        headerShadowVisible: false,
        headerBackTitle: t('nav.back'),
        contentStyle: { backgroundColor: temaAtual.fundo },
      }}
    >
      <Stack.Screen
        name="Login"
        component={LoginScreen}
        initialParams={{ universoId: UNIVERSO_PADRAO }}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Principal"
        component={RootTabs}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Criacao"
        component={CriacaoScreen}
        initialParams={{ universoId: UNIVERSO_PADRAO }}
        options={({ route }) => {
          const universo = getUniverso(route.params?.universoId);
          const tema = obterTema(universo);
          return {
            title: t('nav.criar'),
            headerStyle: { backgroundColor: tema.fundo },
            headertintColor: tema.acento || tema.primaria,
            headerTitleStyle: { fontWeight: '800', color: tema.texto },
            contentStyle: { backgroundColor: tema.fundo },
          };
        }}
      />
      <Stack.Screen
        name="Conta"
        component={ContaScreen}
        initialParams={{ universoId: UNIVERSO_PADRAO }}
        options={({ route }) => {
          const universo = getUniverso(route.params?.universoId);
          const tema = obterTema(universo);
          return {
            title: t('conta.title'),
            headerStyle: { backgroundColor: tema.fundo },
            headerTintColor: tema.acento || tema.primaria,
            headerTitleStyle: { fontWeight: '800', color: tema.texto },
            contentStyle: { backgroundColor: tema.fundo },
          };
        }}
      />
      <Stack.Screen
        name="Jogo"
        component={JogoTabs}
        options={{ headerShown: false }}
      />
    </Stack.Navigator>
  );
}

const estilos = StyleSheet.create({
  abertura: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
