import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Text from './Texto';
import IconeApp from './IconeApp';
import { comAlfa } from './tema';

/**
 * Cartão 9:16 usado para compartilhar um momento da história como imagem.
 * A largura base é 300 (altura 533,3); a captura é exportada em 1080x1920.
 */
export default function CartaoMomento({
  tema,
  universoNome,
  personagemNome,
  localNome,
  trecho,
  linhas = [],
  rodape,
  emblema = '✨',
  emblemaImagem = null,
}) {
  const corFundo = tema?.primaria || '#0B3C56';
  const corDestaque = tema?.dourado || tema?.destaque || '#C9A227';

  return (
    <View style={[estilos.cartao, { backgroundColor: corFundo }]}>
      <View
        style={[
          estilos.brilhoGrande,
          { backgroundColor: comAlfa('#FFFFFF', 0.1) },
        ]}
      />
      <View
        style={[
          estilos.brilhoPequeno,
          { backgroundColor: comAlfa(corDestaque, 0.35) },
        ]}
      />

      <View style={estilos.topo}>
        <View style={estilos.marcaArea}>
          <IconeApp tamanho={20} raio={6} />
          <Text style={[estilos.marca, { color: comAlfa('#FFFFFF', 0.85) }]}>
            ANIME IA
          </Text>
        </View>
        <Text style={[estilos.universo, { color: corDestaque }]}>
          {universoNome}
        </Text>
      </View>

      <View style={estilos.conteudo}>
        <View
          style={[
            estilos.emblema,
            { backgroundColor: comAlfa('#FFFFFF', 0.14) },
          ]}
        >
          {emblemaImagem ? (
            <Image source={emblemaImagem} style={estilos.emblemaImagem} />
          ) : (
            <Text style={estilos.emblemaTexto}>{emblema}</Text>
          )}
        </View>
        <Text style={estilos.personagem} numberOfLines={2}>
          {personagemNome}
        </Text>
        <Text style={[estilos.local, { color: comAlfa('#FFFFFF', 0.78) }]}>
          {localNome}
        </Text>

        <View
          style={[
            estilos.citacao,
            {
              backgroundColor: comAlfa('#000000', 0.18),
              borderColor: comAlfa(corDestaque, 0.55),
            },
          ]}
        >
          <Text style={estilos.trecho} numberOfLines={8}>
            “{trecho}”
          </Text>
        </View>
      </View>

      <View style={estilos.rodapeArea}>
        <View style={estilos.linhas}>
          {linhas.slice(0, 4).map((linha, indice) => (
            <Text
              key={`${linha}-${indice}`}
              style={[estilos.linha, { color: comAlfa('#FFFFFF', 0.92) }]}
              numberOfLines={2}
            >
              {linha}
            </Text>
          ))}
        </View>
        <Text style={[estilos.rodape, { color: comAlfa('#FFFFFF', 0.72) }]}>
          {rodape}
        </Text>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: {
    width: 300,
    aspectRatio: 9 / 16,
    borderRadius: 22,
    padding: 18,
    overflow: 'hidden',
    justifyContent: 'space-between',
  },
  brilhoGrande: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    top: -120,
    right: -90,
  },
  brilhoPequeno: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    bottom: -60,
    left: -50,
  },
  topo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  marcaArea: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  marca: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 2,
  },
  universo: {
    fontSize: 9,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    flexShrink: 1,
    textAlign: 'right',
  },
  conteudo: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: 10,
  },
  emblema: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  emblemaTexto: {
    fontSize: 19,
  },
  emblemaImagem: {
    width: 42,
    height: 42,
    borderRadius: 21,
  },
  personagem: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '900',
    lineHeight: 28,
  },
  local: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  citacao: {
    marginTop: 12,
    borderLeftWidth: 3,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  trecho: {
    color: '#FFFFFF',
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '600',
  },
  rodapeArea: {
    gap: 8,
  },
  linhas: {
    gap: 3,
  },
  linha: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '700',
  },
  rodape: {
    fontSize: 9,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
});
