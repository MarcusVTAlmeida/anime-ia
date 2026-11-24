import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';

test('renderiza a tela de login', async () => {
  let arvore;
  await ReactTestRenderer.act(async () => {
    arvore = ReactTestRenderer.create(<App />);
  });

  const textos = arvore.root
    .findAllByType(Text)
    .map(no => no.props.children)
    .flat(Infinity)
    .filter(valor => typeof valor === 'string' || typeof valor === 'number')
    .join(' ');

  expect(textos).toContain('ANIME IA');
  expect(textos).toContain('Entrar e escolher universo');
});
