import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import CriacaoScreen from '../screens/CriacaoScreen';
import HomeScreen from '../screens/HomeScreen';
import LoginScreen from '../screens/LoginScreen';
import UniversoScreen from '../screens/UniversoScreen';
import { getUniverso, UNIVERSO_PADRAO } from '../universes';
import { TEMA_BASE, obterTema } from '../ui/tema';
import JogoTabs from './JogoTabs';

const Stack = createNativeStackNavigator();

export default function RootNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: TEMA_BASE.fundo },
        headerTintColor: TEMA_BASE.primaria,
        headerTitleStyle: { fontWeight: '800', color: TEMA_BASE.texto },
        headerShadowVisible: false,
        headerBackTitle: 'Voltar',
        contentStyle: { backgroundColor: TEMA_BASE.fundo },
      }}
    >
      <Stack.Screen
        name="Login"
        component={LoginScreen}
        initialParams={{ universoId: UNIVERSO_PADRAO }}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Home"
        component={HomeScreen}
        options={{ title: 'Universos' }}
      />
      <Stack.Screen
        name="Universo"
        component={UniversoScreen}
        options={({ route }) => {
          const universo = getUniverso(route.params?.universoId);
          const tema = obterTema(universo);
          return {
            title: universo?.config?.nome || 'Universo',
            headerStyle: { backgroundColor: tema.fundo },
            headerTintColor: tema.primaria,
            headerTitleStyle: { fontWeight: '800', color: tema.texto },
            contentStyle: { backgroundColor: tema.fundo },
          };
        }}
      />
      <Stack.Screen
        name="Criacao"
        component={CriacaoScreen}
        options={({ route }) => {
          const universo = getUniverso(route.params?.universoId);
          const tema = obterTema(universo);
          return {
            title: 'Criar personagem',
            headerStyle: { backgroundColor: tema.fundo },
            headerTintColor: tema.primaria,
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
