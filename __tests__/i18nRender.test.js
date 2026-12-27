import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { IdiomaProvider } from '../src/i18n';
import HomeScreen from '../src/screens/HomeScreen';

beforeEach(async () => {
  await AsyncStorage.clear();
});

test('Home renderiza em inglês quando o idioma salvo é en', async () => {
  await AsyncStorage.setItem('@anime-ia/idioma', 'en');

  let arvore;

  await ReactTestRenderer.act(async () => {
    arvore = ReactTestRenderer.create(
      <SafeAreaProvider>
        <IdiomaProvider>
          <HomeScreen
            navigation={{ navigate: jest.fn() }}
            route={{ params: { universoId: 'onepiece' } }}
          />
        </IdiomaProvider>
      </SafeAreaProvider>,
    );
  });
  await ReactTestRenderer.act(async () => {});

  const textos = arvore.root
    .findAllByType(Text)
    .map(no => no.props.children)
    .flat(Infinity)
    .filter(valor => typeof valor === 'string' || typeof valor === 'number')
    .join(' ');

  expect(textos).toContain('Which universe will you explore?');
  expect(textos).toContain('Create your protagonist');
  expect(textos).toContain('Enter the universe');
  expect(textos).toContain('About · Privacy');
  expect(textos).not.toContain('Qual universo você vai explorar?');
  expect(textos).not.toContain('Create your pirate');
});
