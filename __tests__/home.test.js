import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import HomeScreen from '../src/screens/HomeScreen';

test('Home renderiza o novo layout com passos e universo', async () => {
  let arvore;

  await ReactTestRenderer.act(async () => {
    arvore = ReactTestRenderer.create(
      <SafeAreaProvider>
        <HomeScreen
          navigation={{ navigate: jest.fn() }}
          route={{ params: { universoId: 'onepiece' } }}
        />
      </SafeAreaProvider>,
    );
  });

  const textos = arvore.root
    .findAllByType(Text)
    .map(no => no.props.children)
    .flat(Infinity)
    .filter(valor => typeof valor === 'string' || typeof valor === 'number')
    .join(' ');

  expect(textos).toContain('Qual universo você vai explorar?');
  expect(textos).toContain('Escolha o universo');
  expect(textos).toContain('Defina o modo');
  expect(textos).not.toContain('Modo de jogo');
  expect(textos).toContain('One Piece');
  expect(textos).toContain('Jujutsu Kaisen');
  expect(textos).toContain('Entrar no universo');
  expect(textos).toContain('Sobre · Privacidade');
  expect(textos).not.toContain('Crie seu pirata');
});
