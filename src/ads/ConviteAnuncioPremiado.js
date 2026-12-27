import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRewardedInterstitialAd } from 'react-native-google-mobile-ads';
import Text from '../ui/Texto';
import { Botao } from '../ui/components';
import { useIdioma } from '../i18n';
import { ESPACO, FONTE } from '../ui/tema';
import { REWARDED_INTERSTITIAL_AD_UNIT_ID } from './adIds';
import { useEstadoAnuncios } from './ads';

/**
 * Convite para o intersticial premiado. A própria tela de morte funciona como
 * tela de apresentação: explica o prêmio e oferece "Aceitar o fim" ao lado.
 * O prêmio só é concedido depois do evento EARNED_REWARD do SDK.
 */
export default function ConviteAnuncioPremiado({ tema, onRecompensa }) {
  const { t } = useIdioma();
  const estado = useEstadoAnuncios();
  const pronto = estado === 'pronto';
  const { status, show, earnedReward, load, retry } =
    useRewardedInterstitialAd({
      adUnitId: REWARDED_INTERSTITIAL_AD_UNIT_ID,
      autoLoad: pronto,
    });

  const recompensaRef = useRef(false);
  const entregueRef = useRef(false);
  const callbacksRef = useRef({ onRecompensa, load });
  callbacksRef.current = { onRecompensa, load };

  useEffect(() => {
    if (earnedReward) {
      recompensaRef.current = true;
    }
  }, [earnedReward]);

  useEffect(() => {
    if (status !== 'closed') {
      return;
    }
    if (recompensaRef.current && !entregueRef.current) {
      entregueRef.current = true;
      callbacksRef.current.onRecompensa?.();
      return;
    }
    if (!recompensaRef.current) {
      callbacksRef.current.load?.();
    }
  }, [status]);

  if (!pronto) {
    return (
      <View style={estilos.bloco}>
        <Botao
          titulo={
            estado === 'indisponivel'
              ? t('anuncio.indisponivel')
              : t('anuncio.carregando')
          }
          tema={tema}
          tipo="secundario"
          desabilitado
          onPress={() => {}}
        />
      </View>
    );
  }

  const carregando =
    status === 'idle' || status === 'loading' || status === 'closed';
  const falhou = status === 'error' || status === 'no-fill';
  const titulo = carregando
    ? t('anuncio.carregando')
    : status === 'showing'
      ? t('anuncio.emAndamento')
      : t('morte.watchAd');

  return (
    <View style={estilos.bloco}>
      <Botao
        titulo={titulo}
        tema={tema}
        tipo="destaque"
        desabilitado={status !== 'loaded'}
        onPress={() => show()}
      />
      {falhou ? (
        <Botao
          titulo={t('anuncio.tentarDeNovo')}
          tema={tema}
          tipo="fantasma"
          onPress={() => retry?.()}
          style={estilos.secundario}
        />
      ) : null}
      <Text style={[estilos.dica, { color: tema.textoSecundario }]}>
        {t('morte.rewardHint')}
      </Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: {
    marginTop: ESPACO.lg,
  },
  secundario: {
    marginTop: ESPACO.sm,
  },
  dica: {
    fontSize: FONTE.pequena,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: ESPACO.sm,
  },
});
