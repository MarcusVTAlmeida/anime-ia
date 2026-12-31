import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Sound from 'react-native-sound';
import JogoTabs from '../src/navigation/JogoTabs';
import { criarCampanha, criarPersonagem } from '../src/engine/estado';
import {
  salvarCampanha,
  salvarPersonagem,
} from '../src/services/gameStorage';
import { getUniverso } from '../src/universes';
import { pararTrilha } from '../src/services/audio';

afterEach(() => {
  pararTrilha();
  Sound.instancias.length = 0;
  Sound.falhar = null;
});

test('a trilha começa ao abrir a História e para ao sair da tela', async () => {
  const universo = getUniverso('onepiece');
  const personagem = criarPersonagem(
    {
      nome: 'Rina Maré-Baixa',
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
              key: 'Jogo-trilha',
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
    await new Promise(resolve => setTimeout(resolve, 80));
  });

  const local = Sound.instancias.find(
    item => item.nome === 'trilha_ambiente',
  );
  expect(local).toBeTruthy();
  expect(local.played).toBe(true);
  expect(local.loops).toBe(-1);

  await ReactTestRenderer.act(async () => {
    arvore.unmount();
  });

  expect(local.stopped).toBe(true);
  expect(local.released).toBe(true);
});
