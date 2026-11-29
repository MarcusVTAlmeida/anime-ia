import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import JogoTabs from '../src/navigation/JogoTabs';
import { criarCampanha, criarPersonagem } from '../src/engine/estado';
import { salvarCampanha, salvarPersonagem } from '../src/services/gameStorage';
import { getUniverso } from '../src/universes';

test('abre a sessão de jogo com a campanha salva', async () => {
  const universo = getUniverso('onepiece');
  const personagem = criarPersonagem(
    {
      nome: 'Tomas Vento-Oco',
      estiloLutaId: 'couraca-de-coral',
      atributos: {
        forca: 4,
        agilidade: 4,
        resistencia: 6,
        percepcao: 5,
        carisma: 6,
      },
    },
    universo,
  );
  const campanha = criarCampanha({ universo, personagem });

  await salvarPersonagem(personagem);
  await salvarCampanha(campanha);

  let arvore;
  await ReactTestRenderer.act(async () => {
    arvore = ReactTestRenderer.create(
      <SafeAreaProvider>
        <NavigationContainer>
          <JogoTabs
            navigation={{ goBack: jest.fn() }}
            route={{
              key: 'Jogo-test',
              name: 'Jogo',
              params: {
                universoId: 'onepiece',
                personagemId: personagem.id,
              },
            }}
          />
        </NavigationContainer>
      </SafeAreaProvider>,
    );
  });

  await ReactTestRenderer.act(async () => {
    await new Promise(resolve => setTimeout(resolve, 50));
  });

  const textos = arvore.root
    .findAllByType(Text)
    .map(no => no.props.children)
    .flat(Infinity)
    .filter(valor => typeof valor === 'string' || typeof valor === 'number');

  expect(textos.join(' ')).toContain('Tomas Vento-Oco');
  expect(textos.join(' ')).toContain(campanha.inicio.localNome);
  expect(textos.join(' ')).toContain('VIDA');
  expect(textos.join(' ')).toContain('AKUMA NO MI');
  expect(textos.join(' ')).toContain('ITENS');
  expect(textos.join(' ')).toContain('Inícios');
});
