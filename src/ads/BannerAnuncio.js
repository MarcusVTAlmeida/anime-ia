import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { BannerAd, BannerAdSize } from 'react-native-google-mobile-ads';
import { BANNER_AD_UNIT_ID } from './adIds';
import { useEstadoAnuncios } from './ads';

/**
 * Banner adaptativo fixo acima da barra de abas. Só é montado depois do
 * consentimento e da inicialização do SDK; some se falhar ao carregar.
 */
export default function BannerAnuncio({ tema }) {
  const estado = useEstadoAnuncios();
  const [falhou, setFalhou] = useState(false);

  if (estado !== 'pronto' || falhou) {
    return null;
  }

  return (
    <View
      style={[
        estilos.caixa,
        {
          backgroundColor: tema?.superficie,
          borderBottomColor: tema?.borda,
        },
      ]}
    >
      <BannerAd
        unitId={BANNER_AD_UNIT_ID}
        size={BannerAdSize.LARGE_ANCHORED_ADAPTIVE_BANNER}
        onAdFailedToLoad={() => setFalhou(true)}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  caixa: {
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
});
