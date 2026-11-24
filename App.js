import React from 'react';
import { StatusBar } from 'react-native';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import RootNavigator from './src/navigation/RootNavigator';
import { TEMA_BASE } from './src/ui/tema';

const temaNavegacao = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: TEMA_BASE.primaria,
    background: TEMA_BASE.fundo,
    card: TEMA_BASE.superficie,
    text: TEMA_BASE.texto,
    border: TEMA_BASE.borda,
    notification: TEMA_BASE.destaque,
  },
};

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" backgroundColor={TEMA_BASE.fundo} />
      <NavigationContainer theme={temaNavegacao}>
        <RootNavigator />
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
