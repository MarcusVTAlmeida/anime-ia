import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import CriacaoScreen from '../src/screens/CriacaoScreen';
import { getUniverso } from '../src/universes';
import {
  armasDoInventario,
  descreverHaki,
  nomeDoNivelHaki,
} from '../src/ui/poderes';

const universo = getUniverso('onepiece');

function textosDaArvore(arvore) {
  return arvore.root
    .findAllByType(Text)
    .map(no => no.props.children)
    .flat(Infinity)
    .filter(valor => typeof valor === 'string' || typeof valor === 'number')
    .join(' ');
}

test('criação mostra estilo, atributos e poderes de nascimento', async () => {
  let arvore;

  await ReactTestRenderer.act(async () => {
    arvore = ReactTestRenderer.create(
      <SafeAreaProvider>
        <CriacaoScreen
          navigation={{ replace: jest.fn(), goBack: jest.fn() }}
          route={{ params: { universoId: 'onepiece' } }}
        />
      </SafeAreaProvider>,
    );
  });

  const textos = textosDaArvore(arvore);

  expect(textos).toContain('Estilo de luta');
  expect(textos).toContain('Atributos');
  expect(textos).toContain('Poderes de nascimento');
  expect(textos).toContain('Sortear personagem completo');
  expect(textos).toContain('FRUTA');
  expect(textos).toContain('HAKI');
  expect(textos).toContain('ARMA');
  expect(textos).toContain('Vida inicial');
});

test('utilidades reconhecem armas e níveis de Haki', () => {
  expect(armasDoInventario(['Cantil', 'Katana sem bainha', 'Maça de ferro'])).toEqual([
    'Katana sem bainha',
    'Maça de ferro',
  ]);
  expect(nomeDoNivelHaki(2, universo.knowledge)).toBe('Iniciante');
  expect(
    descreverHaki({ observacao: 2, armamento: 0, rei: 0 }, universo.knowledge),
  ).toBe('Observação: Iniciante');
});
