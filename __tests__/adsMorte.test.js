import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { IdiomaProvider } from '../src/i18n';
import { getUniverso } from '../src/universes';
import { criarCampanha, criarPersonagem } from '../src/engine/estado';
import { criarEstadoInicial } from '../src/universes/onepiece/knowledge';
import { iniciarCombate } from '../src/engine/combate';
import { GameProvider, useGame } from '../src/navigation/GameContext';
import {
  carregarPersonagem,
  salvarCampanha,
  salvarPersonagem,
} from '../src/services/gameStorage';
import { carregarMundo, salvarMundo } from '../src/services/worldStorage';
import { configurarIA } from '../src/ai/aiClient';
import { redefinirFirebase } from '../src/services/firebase';
import ConviteAnuncioPremiado from '../src/ads/ConviteAnuncioPremiado';
import BannerAnuncio from '../src/ads/BannerAnuncio';
import {
  BANNER_AD_UNIT_ID,
  REWARDED_INTERSTITIAL_AD_UNIT_ID,
} from '../src/ads/adIds';
import {
  BannerAd,
  TestIds,
  useRewardedInterstitialAd,
} from 'react-native-google-mobile-ads';
import { obterTema } from '../src/ui/tema';
import { Botao } from '../src/ui/components';

const AGORA = Date.UTC(2026, 11, 27, 12, 0, 0);

async function montarConvite(onRecompensa) {
  let arvore;
  await ReactTestRenderer.act(async () => {
    arvore = ReactTestRenderer.create(
      <IdiomaProvider>
        <ConviteAnuncioPremiado
          tema={obterTema(null)}
          onRecompensa={onRecompensa}
        />
      </IdiomaProvider>,
    );
    await new Promise(resolve => setTimeout(resolve, 20));
  });
  return arvore;
}

function atualizar(arvore, onRecompensa) {
  return ReactTestRenderer.act(async () => {
    arvore.update(
      <IdiomaProvider>
        <ConviteAnuncioPremiado
          tema={obterTema(null)}
          onRecompensa={onRecompensa}
        />
      </IdiomaProvider>,
    );
  });
}

function botaoPorTitulo(arvore, titulo) {
  return arvore.root
    .findAllByType(Botao)
    .find(botao => botao.props.titulo === titulo);
}

beforeEach(async () => {
  await AsyncStorage.clear();
  redefinirFirebase();
  configurarIA({ modo: 'mock', proxyUrl: '', timeoutMs: 30000 });
});

describe('anúncios: configuração e convite', () => {
  test('builds comuns usam os ids oficiais de teste do Google', () => {
    expect(BANNER_AD_UNIT_ID).toBe(TestIds.ADAPTIVE_BANNER);
    expect(REWARDED_INTERSTITIAL_AD_UNIT_ID).toBe(
      TestIds.REWARDED_INTERSTITIAL,
    );
  });

  test('convite só concede o prêmio depois de ganhar e fechar o anúncio', async () => {
    const show = jest.fn();
    const load = jest.fn();
    const retry = jest.fn();
    let estado = { status: 'loaded', earnedReward: false, show, load, retry };
    useRewardedInterstitialAd.mockImplementation(() => estado);
    const onRecompensa = jest.fn();
    const arvore = await montarConvite(onRecompensa);

    const assistir = botaoPorTitulo(arvore, 'Assistir anúncio e continuar');
    expect(assistir).toBeTruthy();
    expect(assistir.props.desabilitado).toBe(false);
    await ReactTestRenderer.act(async () => {
      assistir.props.onPress();
    });
    expect(show).toHaveBeenCalledTimes(1);
    expect(onRecompensa).not.toHaveBeenCalled();

    estado = { ...estado, status: 'showing' };
    await atualizar(arvore, onRecompensa);
    estado = { ...estado, status: 'closed', earnedReward: true };
    await atualizar(arvore, onRecompensa);

    expect(onRecompensa).toHaveBeenCalledTimes(1);
    arvore.unmount();
  });

  test('fechar o anúncio sem prêmio não revive e recarrega o anúncio', async () => {
    const show = jest.fn();
    const load = jest.fn();
    const retry = jest.fn();
    let estado = { status: 'loaded', earnedReward: false, show, load, retry };
    useRewardedInterstitialAd.mockImplementation(() => estado);
    const onRecompensa = jest.fn();
    const arvore = await montarConvite(onRecompensa);

    estado = { ...estado, status: 'showing' };
    await atualizar(arvore, onRecompensa);
    estado = { ...estado, status: 'closed', earnedReward: false };
    await atualizar(arvore, onRecompensa);

    expect(onRecompensa).not.toHaveBeenCalled();
    expect(load).toHaveBeenCalled();
    arvore.unmount();
  });

  test('banner usa o id adaptativo de teste quando os anúncios estão prontos', async () => {
    let arvore;
    await ReactTestRenderer.act(async () => {
      arvore = ReactTestRenderer.create(
        <BannerAnuncio tema={obterTema(null)} />,
      );
      await new Promise(resolve => setTimeout(resolve, 20));
    });
    const banners = arvore.root.findAllByType(BannerAd);
    expect(banners).toHaveLength(1);
    expect(banners[0].props.unitId).toBe(TestIds.ADAPTIVE_BANNER);
    expect(banners[0].props.size).toBe('banner');
    arvore.unmount();
  });
});

describe('reviver após a morte', () => {
  let ultimoContexto = null;

  function Sonda() {
    ultimoContexto = useGame();
    return null;
  }

  function criarSessao() {
    const universo = getUniverso('onepiece');
    const personagem = criarPersonagem(
      {
        nome: 'Astra',
        estiloLutaId: universo.config.estilosDeLuta[0].id,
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
    const mundo = criarEstadoInicial('romance-dawn', AGORA, {
      seed: 'seed-revive',
    });
    mundo.jogador.localAtual = campanha.localAtual;
    return { universo, personagem, campanha, mundo };
  }

  async function renderizar(personagemId) {
    await ReactTestRenderer.act(async () => {
      ReactTestRenderer.create(
        <GameProvider universoId="onepiece" personagemId={personagemId}>
          <Sonda />
        </GameProvider>,
      );
    });
    await ReactTestRenderer.act(async () => {
      await new Promise(resolve => setTimeout(resolve, 50));
    });
  }

  test('retoma o combate com metade da vida e sem novo respiro gratuito', async () => {
    const { universo, personagem, campanha, mundo } = criarSessao();
    const vidaMaxima = personagem.vidaMaxima;
    mundo.combate = iniciarCombate(
      {
        personagem,
        inimigo: {
          nome: 'Brutamontes',
          id: 'brutamontes',
          vida: 80,
          defesa: 25,
          ataque: 10,
          dano: 5,
        },
      },
      universo,
    );
    mundo.combate.ativo = false;
    mundo.combate.resultado = 'derrota';
    mundo.combate.respiroUsado = true;
    personagem.vida = 0;

    await salvarPersonagem(personagem);
    await salvarCampanha(campanha);
    await salvarMundo('onepiece', personagem.id, mundo);
    await renderizar(personagem.id);

    expect(ultimoContexto.mortePendente).toBe(true);
    expect(ultimoContexto.campanha.epilogo).toBeFalsy();

    let resultado;
    await ReactTestRenderer.act(async () => {
      resultado = await ultimoContexto.reviverComAnuncio();
    });

    expect(resultado.ok).toBe(true);
    expect(ultimoContexto.mortePendente).toBe(false);
    expect(ultimoContexto.personagem.vida).toBe(Math.ceil(vidaMaxima / 2));
    expect(ultimoContexto.mundo.combate.ativo).toBe(true);
    expect(ultimoContexto.mundo.combate.resultado).toBeNull();
    expect(ultimoContexto.mundo.combate.respiroUsado).toBe(true);
    expect(ultimoContexto.campanha.epilogo).toBeFalsy();

    const salvo = await carregarPersonagem(personagem.id);
    expect(salvo.vida).toBe(Math.ceil(vidaMaxima / 2));
    const mundoSalvo = await carregarMundo('onepiece', personagem.id);
    expect(mundoSalvo.combate.ativo).toBe(true);
  });

  test('morte fora de combate volta com metade da vida e retoma a narrativa', async () => {
    const { personagem, campanha, mundo } = criarSessao();
    const vidaMaxima = personagem.vidaMaxima;
    personagem.vida = 0;

    await salvarPersonagem(personagem);
    await salvarCampanha(campanha);
    await salvarMundo('onepiece', personagem.id, mundo);
    await renderizar(personagem.id);

    expect(ultimoContexto.mortePendente).toBe(true);
    await ReactTestRenderer.act(async () => {
      await ultimoContexto.reviverComAnuncio();
    });

    expect(ultimoContexto.personagem.vida).toBe(Math.ceil(vidaMaxima / 2));
    expect(ultimoContexto.campanha.narrativaAtual).toMatch(/recusa a cair/i);
    expect(ultimoContexto.mundo.combate || null).toBeNull();
    expect((await carregarPersonagem(personagem.id)).vida).toBe(
      Math.ceil(vidaMaxima / 2),
    );
  });
});
