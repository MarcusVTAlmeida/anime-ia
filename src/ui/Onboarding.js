import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import Text from './Texto';
import { Botao } from './components';
import { useIdioma } from '../i18n';
import { ESPACO, FONTE, comAlfa } from './tema';

const PASSOS = [
  { icone: 'planet-outline', titulo: 'onboarding.1t', texto: 'onboarding.1x' },
  { icone: 'options-outline', titulo: 'onboarding.2t', texto: 'onboarding.2x' },
  { icone: 'trophy-outline', titulo: 'onboarding.3t', texto: 'onboarding.3x' },
];

export default function Onboarding({ visivel, tema, onConcluir }) {
  const { t } = useIdioma();
  const [indice, setIndice] = useState(0);
  const passo = PASSOS[indice] || PASSOS[0];
  const ultimo = indice >= PASSOS.length - 1;

  function avancar() {
    if (ultimo) {
      onConcluir?.();
      return;
    }
    setIndice(indice + 1);
  }

  return (
    <Modal
      visible={Boolean(visivel)}
      transparent
      animationType="fade"
      onRequestClose={() => onConcluir?.()}
    >
      <View style={estilos.fundo}>
        <View
          style={[
            estilos.cartao,
            { backgroundColor: tema.superficie, borderColor: tema.borda },
          ]}
        >
          <View
            style={[
              estilos.emojiCaixa,
              { backgroundColor: comAlfa(tema.acento || tema.primaria, 0.08) },
            ]}
          >
            <Ionicons
              name={passo.icone}
              size={28}
              color={tema.acento || tema.primaria}
            />
          </View>

          <Text style={[estilos.titulo, { color: tema.texto }]}>
            {t(passo.titulo)}
          </Text>
          <Text style={[estilos.texto, { color: tema.textoSecundario }]}>
            {t(passo.texto)}
          </Text>

          <View style={estilos.pontos}>
            {PASSOS.map((item, posicao) => (
              <View
                key={item.titulo}
                style={[
                  estilos.ponto,
                  {
                    backgroundColor:
                      posicao === indice
                        ? (tema.acento || tema.primaria)
                        : comAlfa(tema.texto, 0.15),
                  },
                ]}
              />
            ))}
          </View>

          <Botao
            titulo={ultimo ? t('onboarding.start') : t('onboarding.next')}
            tema={tema}
            tipo="destaque"
            onPress={avancar}
          />

          {!ultimo ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => onConcluir?.()}
              hitSlop={8}
              style={estilos.pular}
            >
              <Text style={[estilos.pularTexto, { color: tema.textoSecundario }]}>
                {t('onboarding.skip')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  fundo: {
    flex: 1,
    backgroundColor: 'rgba(4, 22, 32, 0.62)',
    justifyContent: 'center',
    padding: ESPACO.lg,
  },
  cartao: {
    borderRadius: 26,
    borderWidth: 1,
    padding: ESPACO.xl,
    alignItems: 'center',
    shadowColor: '#02141F',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.3,
    shadowRadius: 28,
    elevation: 14,
  },
  emojiCaixa: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: {
    fontSize: 38,
  },
  titulo: {
    fontSize: FONTE.titulo,
    fontWeight: '900',
    textAlign: 'center',
    marginTop: ESPACO.lg,
  },
  texto: {
    fontSize: FONTE.corpo,
    lineHeight: 22,
    textAlign: 'center',
    marginTop: ESPACO.sm,
  },
  pontos: {
    flexDirection: 'row',
    gap: 6,
    marginVertical: ESPACO.lg,
  },
  ponto: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  pular: {
    marginTop: ESPACO.md,
    paddingVertical: ESPACO.xs,
  },
  pularTexto: {
    fontSize: FONTE.pequena,
    fontWeight: '700',
  },
});
