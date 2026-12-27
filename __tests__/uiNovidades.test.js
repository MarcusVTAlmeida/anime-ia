import React from 'react';
import { ScrollView, Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import JogoTabs from '../src/navigation/JogoTabs';
import UniversoScreen from '../src/screens/UniversoScreen';
import { criarCampanha, criarPersonagem } from '../src/engine/estado';
import { iniciarCombate } from '../src/engine/combate';
import { criarEstadoInicial } from '../src/universes/onepiece/knowledge';
import { salvarCampanha, salvarPersonagem } from '../src/services/gameStorage';
import { salvarMundo } from '../src/services/worldStorage';
import { registrarParticipacaoTemporada, semanaAnterior } from '../src/services/temporadaDesafio';
import { getUniverso } from '../src/universes';

const universo = getUniverso('onepiece');
const AGORA = new Date(Date.UTC(2026, 11, 17, 12, 0, 0));

function textosDaArvore(arvore) {
  return arvore.root
    .findAllByType(Text)
    .map(no => no.props.children)
    .flat(Infinity)
    .filter(valor => typeof valor === 'string' || typeof valor === 'number')
    .join(' ');
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

test('História mostra painel de combate com inimigo e ações quando há combate ativo', async () => {
  const personagem = criarPersonagem(
    {
      nome: 'Rina Maré-Baixa',
      estiloLutaId: 'lamina-de-mare',
      atributos: {
        forca: 5,
        agilidade: 5,
        resistencia: 5,
        percepcao: 5,
        carisma: 5,
      },
    },
    universo,
  );
  const campanha = criarCampanha({ universo, personagem });
  const mundo = criarEstadoInicial('romance-dawn', AGORA.getTime());
  mundo.jogador.localAtual = 'foosha-village';
  mundo.combate = iniciarCombate(
    {
      personagem,
      inimigo: { id: 'monkey-d-luffy', nome: 'Monkey D. Luffy' },
    },
    universo,
  );
  await salvarPersonagem(personagem);
  await salvarCampanha(campanha);
  await salvarMundo('onepiece', personagem.id, mundo);

  let arvore;
  await ReactTestRenderer.act(async () => {
    arvore = ReactTestRenderer.create(
      <SafeAreaProvider>
        <NavigationContainer>
          <JogoTabs
            navigation={{ goBack: jest.fn() }}
            route={{
              key: 'Jogo-combate',
              name: 'Jogo',
              params: { universoId: 'onepiece', personagemId: personagem.id },
            }}
          />
        </NavigationContainer>
      </SafeAreaProvider>,
    );
  });
  await ReactTestRenderer.act(async () => {
    await new Promise(resolve => setTimeout(resolve, 80));
  });

  const textos = textosDaArvore(arvore);
  expect(textos).toContain('Combate');
  expect(textos).toContain('Monkey D. Luffy');
  expect(textos).toContain('Atacar');
  expect(textos).toContain('Defender');
  expect(textos).toContain('Fugir');
  expect(textos).toContain('Vida do inimigo');
});

test('História fica limpa para leitura e expande opções pelo botão discreto no topo', async () => {
  const personagem = criarPersonagem(
    {
      nome: 'Rina Maré-Baixa',
      estiloLutaId: 'lamina-de-mare',
      atributos: {
        forca: 5,
        agilidade: 5,
        resistencia: 5,
        percepcao: 5,
        carisma: 5,
      },
    },
    universo,
  );
  const campanha = criarCampanha({ universo, personagem });
  const mundo = criarEstadoInicial('romance-dawn', AGORA.getTime());
  await salvarPersonagem(personagem);
  await salvarCampanha(campanha);
  await salvarMundo('onepiece', personagem.id, mundo);

  let arvore;
  await ReactTestRenderer.act(async () => {
    arvore = ReactTestRenderer.create(
      <SafeAreaProvider>
        <NavigationContainer>
          <JogoTabs
            navigation={{ goBack: jest.fn() }}
            route={{
              key: 'Jogo-leitura',
              name: 'Jogo',
              params: { universoId: 'onepiece', personagemId: personagem.id },
            }}
          />
        </NavigationContainer>
      </SafeAreaProvider>,
    );
  });
  await ReactTestRenderer.act(async () => {
    await new Promise(resolve => setTimeout(resolve, 80));
  });

  const rolagens = arvore.root.findAllByType(ScrollView);
  expect(
    rolagens.every(
      no =>
        !no.props.stickyHeaderIndices ||
        no.props.stickyHeaderIndices.length === 0,
    ),
  ).toBe(true);

  expect(textosDaArvore(arvore)).not.toContain('Compartilhar');
  expect(textosDaArvore(arvore)).not.toContain('Ficha');

  const botoes = arvore.root.findAll(
    no =>
      no.props?.accessibilityLabel === 'Opções' &&
      typeof no.props?.onPress === 'function',
  );
  expect(botoes.length).toBeGreaterThan(0);

  await ReactTestRenderer.act(async () => {
    botoes[0].props.onPress();
  });

  const textos = textosDaArvore(arvore);
  expect(textos).toContain('Opções');
  expect(textos).toContain('Compartilhar');
  expect(textos).toContain('Ficha');
  expect(textos).toContain('Missões');
});

test('Universo mostra o cartão de temporada encerrada com prêmio para resgatar', async () => {
  const semana = semanaAnterior(new Date());
  await registrarParticipacaoTemporada({
    semana,
    personagem: { nome: 'Rina', nivel: 1 },
    campanha: { memoria: { totalTurnos: 6 } },
    mundo: { jogador: { recompensa: 800 } },
  });

  let arvore;
  await ReactTestRenderer.act(async () => {
    arvore = ReactTestRenderer.create(
      <SafeAreaProvider>
        <NavigationContainer>
          <UniversoScreen
            navigation={{ navigate: jest.fn(), goBack: jest.fn() }}
            route={{ params: { universoId: 'onepiece' } }}
          />
        </NavigationContainer>
      </SafeAreaProvider>,
    );
  });
  await ReactTestRenderer.act(async () => {
    await new Promise(resolve => setTimeout(resolve, 80));
  });

  const textos = textosDaArvore(arvore);
  expect(textos).toContain('Modo de jogo');
  expect(textos).toContain('Simples');
  expect(textos).toContain('RPG');
  expect(textos).toContain('Modo Simples: novas aventuras entram direto na história.');
  expect(textos).toContain('Nova aventura rápida');
  expect(textos).toContain('Temporada do desafio');
  expect(textos).toContain(`Temporada ${semana} encerrada`);
  expect(textos).toContain('Participante da temporada');
  expect(textos).toContain('Resgatar prêmio');
});
