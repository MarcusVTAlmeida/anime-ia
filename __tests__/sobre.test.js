import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import SobreScreen from '../src/screens/SobreScreen';
import { version } from '../package.json';

test('tela Sobre mostra versão, privacidade e aviso de projeto de fã', async () => {
  let arvore;

  await ReactTestRenderer.act(async () => {
    arvore = ReactTestRenderer.create(
      <SafeAreaProvider>
        <SobreScreen route={{ params: { universoId: 'onepiece' } }} />
      </SafeAreaProvider>,
    );
  });

  const textos = arvore.root
    .findAllByType(Text)
    .map(no => no.props.children)
    .flat(Infinity)
    .filter(valor => typeof valor === 'string' || typeof valor === 'number')
    .join(' ');

  expect(textos).toContain('AnimeIA');
  expect(textos).toContain(`VERSÃO ${version}`);
  expect(textos).toContain('Privacidade e dados');
  expect(textos).toContain('Projeto de fã');
  expect(textos).toContain('não tem vínculo oficial');
});
