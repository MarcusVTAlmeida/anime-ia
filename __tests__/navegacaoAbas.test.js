import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import RootTabs from '../src/navigation/RootTabs';
import BarraAbas from '../src/ui/BarraAbas';
import { obterTema } from '../src/ui/tema';

beforeEach(async () => {
  await AsyncStorage.clear();
});

test('BarraAbas navega entre abas visíveis, ignora ocultas e anuncia a selecionada', async () => {
  const navigation = {
    emit: jest.fn(() => ({ defaultPrevented: false })),
    navigate: jest.fn(),
  };
  const state = {
    index: 0,
    routes: [
      { key: 'inicio', name: 'Inicio', params: {} },
      { key: 'ranking', name: 'Ranking', params: { universoId: 'onepiece' } },
      { key: 'oculta', name: 'Ficha', params: {} },
    ],
  };
  const descriptors = {
    inicio: { options: { title: 'Início', tabBarIcon: () => null } },
    ranking: { options: { title: 'Ranking', tabBarIcon: () => null } },
    oculta: {
      options: {
        title: 'Ficha',
        tabBarButton: null,
        tabBarItemStyle: { display: 'none' },
      },
    },
  };

  let arvore;
  await ReactTestRenderer.act(async () => {
    arvore = ReactTestRenderer.create(
      <SafeAreaProvider>
        <BarraAbas
          state={state}
          descriptors={descriptors}
          navigation={navigation}
          tema={obterTema(null)}
        />
      </SafeAreaProvider>,
    );
  });

  const abas = arvore.root.findAll(
    no =>
      no.props?.accessibilityRole === 'tab' &&
      typeof no.props?.onPress === 'function',
  );
  expect(abas.map(aba => aba.props.accessibilityLabel)).toEqual([
    'Início',
    'Ranking',
  ]);
  expect(abas[0].props.accessibilityState).toEqual({ selected: true });
  expect(abas[1].props.accessibilityState).toEqual({ selected: false });

  await ReactTestRenderer.act(async () => {
    abas[1].props.onPress();
  });
  expect(navigation.emit).toHaveBeenCalledWith(
    expect.objectContaining({ type: 'tabPress', target: 'ranking' }),
  );
  expect(navigation.navigate).toHaveBeenCalledWith('Ranking', {
    universoId: 'onepiece',
  });
});

test('tela inicial abre dentro das abas principais com Início, Ranking e Ajustes', async () => {
  let arvore;
  await ReactTestRenderer.act(async () => {
    arvore = ReactTestRenderer.create(
      <SafeAreaProvider>
        <NavigationContainer>
          <RootTabs />
        </NavigationContainer>
      </SafeAreaProvider>,
    );
  });
  await ReactTestRenderer.act(async () => {
    await new Promise(resolve => setTimeout(resolve, 80));
  });

  const textos = arvore.root
    .findAllByType(Text)
    .map(no => no.props.children)
    .flat(Infinity)
    .filter(valor => typeof valor === 'string' || typeof valor === 'number')
    .join(' ');

  expect(textos).toContain('Qual universo você vai explorar?');
  expect(textos).toContain('Início');
  expect(textos).toContain('Ranking');
  expect(textos).toContain('Ajustes');

  const abas = arvore.root.findAll(
    no =>
      no.props?.accessibilityRole === 'tab' &&
      typeof no.props?.onPress === 'function',
  );
  expect(abas.map(aba => aba.props.accessibilityLabel)).toEqual([
    'Início',
    'Ranking',
    'Ajustes',
  ]);
});
