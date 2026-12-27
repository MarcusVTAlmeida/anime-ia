import React from 'react';
import { StyleSheet, View } from 'react-native';
import Text from './Texto';
import { comAlfa } from './tema';

/**
 * Cena decorativa desenhada só com Views/Text — sem imagens, sem tokens e
 * sem dependências. `variante="mar"` mostra sol, ondas e navio;
 * `variante="cidade"` mostra um horizonte neon de cidade;
 * `variante="vila"` mostra a silhueta de uma vila ninja entre colinas;
 * `variante="esfera"` mostra uma esfera do dragão sobre colinas verdes.
 */
export default function CenaMar({
  tema,
  altura = 420,
  navio = '⛵',
  estilo,
  variante = 'mar',
}) {
  if (variante === 'cidade') {
    return <CenaCidade tema={tema} altura={altura} estilo={estilo} />;
  }
  if (variante === 'vila') {
    return <CenaVila tema={tema} altura={altura} estilo={estilo} />;
  }
  if (variante === 'esfera') {
    return <CenaEsfera tema={tema} altura={altura} estilo={estilo} />;
  }

  return (
    <View
      pointerEvents="none"
      style={[estilos.cena, { height: altura }, estilo]}
    >
      <View
        style={[
          estilos.solHalo,
          { backgroundColor: comAlfa(tema.dourado || '#C9A227', 0.13) },
        ]}
      />
      <View
        style={[
          estilos.sol,
          { backgroundColor: tema.dourado || '#C9A227' },
        ]}
      />
      <View
        style={[
          estilos.ondaFundo,
          { backgroundColor: comAlfa(tema.secundaria, 0.32) },
        ]}
      />
      <View
        style={[
          estilos.ondaMeio,
          { backgroundColor: comAlfa(tema.secundaria, 0.5) },
        ]}
      />
      <View
        style={[
          estilos.ondaFrente,
          { backgroundColor: comAlfa(tema.primaria, 0.96) },
        ]}
      />
      {navio ? (
        <Text
          style={[estilos.navio, { bottom: Math.round(altura * 0.34) }]}
        >
          {navio}
        </Text>
      ) : null}
    </View>
  );
}

const PREDIOS_CIDADE = [
  { left: '2%', width: '15%', height: '46%', cor: 'primaria', luz: 'destaque' },
  { left: '14%', width: '12%', height: '62%', cor: 'primaria', luz: 'secundaria' },
  { left: '25%', width: '17%', height: '40%', cor: 'secundaria', luz: 'dourado' },
  { left: '40%', width: '13%', height: '72%', cor: 'primaria', luz: 'destaque' },
  { left: '52%', width: '16%', height: '52%', cor: 'secundaria', luz: 'dourado' },
  { left: '66%', width: '12%', height: '64%', cor: 'primaria', luz: 'destaque' },
  { left: '77%', width: '18%', height: '44%', cor: 'primaria', luz: 'secundaria' },
];

function CenaCidade({ tema, altura, estilo }) {
  const rosa = tema.secundaria || '#D76D77';
  const neon = tema.destaque || '#00B8A9';
  return (
    <View
      pointerEvents="none"
      style={[estilos.cena, { height: altura }, estilo]}
    >
      <View
        style={[
          estilos.luaHalo,
          { backgroundColor: comAlfa(rosa, 0.16) },
        ]}
      />
      <View
        style={[estilos.luaCidade, { backgroundColor: comAlfa(rosa, 0.72) }]}
      />
      <View
        style={[
          estilos.chuvaCidade,
          {
            backgroundColor: comAlfa(neon, 0.12),
            transform: [{ rotate: '18deg' }],
          },
        ]}
      />
      {PREDIOS_CIDADE.map((predio, indice) => {
        const corBase = tema[predio.cor] || '#3A1C71';
        const corLuz = tema[predio.luz] || neon;
        return (
          <View
            key={`${predio.left}-${indice}`}
            style={[
              estilos.predio,
              {
                left: predio.left,
                width: predio.width,
                height: predio.height,
                backgroundColor: comAlfa(corBase, 0.9),
              },
            ]}
          >
            <View
              style={[
                estilos.predioLuz,
                { backgroundColor: comAlfa(corLuz, 0.75) },
              ]}
            />
            <View
              style={[
                estilos.predioLuz,
                estilos.predioLuzCurta,
                { backgroundColor: comAlfa(corLuz, 0.5) },
              ]}
            />
            <View
              style={[
                estilos.predioLuz,
                { backgroundColor: comAlfa(corLuz, 0.65) },
              ]}
            />
          </View>
        );
      })}
      <View
        style={[
          estilos.chaoCidade,
          { backgroundColor: comAlfa(tema.primaria || '#3A1C71', 0.95) },
        ]}
      />
      <View
        style={[
          estilos.chaoLinha,
          { backgroundColor: comAlfa(neon, 0.6) },
        ]}
      />
      <View
        style={[
          estilos.chaoLinha,
          estilos.chaoLinhaBaixa,
          { backgroundColor: comAlfa(rosa, 0.5) },
        ]}
      />
    </View>
  );
}

const ROSTOS_MONTANHA = [
  { left: '17%', top: '20%', tamanho: 1 },
  { left: '31%', top: '17%', tamanho: 1.1 },
  { left: '46%', top: '15%', tamanho: 1.15 },
  { left: '61%', top: '18%', tamanho: 1.05 },
  { left: '75%', top: '21%', tamanho: 0.95 },
];

const CASAS_VILA = [
  { left: '4%', width: '16%', height: '20%', cor: 'secundaria' },
  { left: '18%', width: '19%', height: '26%', cor: 'destaque' },
  { left: '35%', width: '15%', height: '18%', cor: 'dourado' },
  { left: '49%', width: '18%', height: '24%', cor: 'secundaria' },
  { left: '65%', width: '15%', height: '19%', cor: 'destaque' },
  { left: '78%', width: '18%', height: '23%', cor: 'secundaria' },
];

function CenaVila({ tema, altura, estilo }) {
  const primaria = tema.primaria || '#1F3A5F';
  const secundaria = tema.secundaria || '#E87524';
  const destaque = tema.destaque || '#D94E1F';
  const dourado = tema.dourado || '#E0A526';
  const cores = { primaria, secundaria, destaque, dourado };

  return (
    <View
      pointerEvents="none"
      style={[estilos.cena, { height: altura }, estilo]}
    >
      <View
        style={[
          estilos.vilaSolHalo,
          { backgroundColor: comAlfa(dourado, 0.16) },
        ]}
      />
      <View
        style={[estilos.vilaSol, { backgroundColor: comAlfa(dourado, 0.85) }]}
      />
      <View
        style={[
          estilos.montanhaVila,
          { backgroundColor: comAlfa(primaria, 0.14) },
        ]}
      />
      {ROSTOS_MONTANHA.map((rosto, indice) => (
        <View
          key={`rosto-${rosto.left}`}
          style={[
            estilos.rostoMontanha,
            {
              left: rosto.left,
              top: rosto.top,
              width: 30 * rosto.tamanho,
              height: 36 * rosto.tamanho,
              borderRadius: 16 * rosto.tamanho,
              backgroundColor: comAlfa(primaria, 0.34),
            },
          ]}
        />
      ))}
      <View
        style={[
          estilos.colinaVila,
          { backgroundColor: comAlfa(primaria, 0.2) },
        ]}
      />
      {CASAS_VILA.map((casa, indice) => (
        <View
          key={`casa-${casa.left}`}
          style={[
            estilos.casaVila,
            {
              left: casa.left,
              width: casa.width,
              height: casa.height,
              backgroundColor: comAlfa(cores[casa.cor] || secundaria, 0.88),
            },
          ]}
        >
          <View
            style={[
              estilos.telhadoCasa,
              { backgroundColor: comAlfa(primaria, 0.9) },
            ]}
          />
          <View
            style={[
              estilos.janelaCasa,
              {
                backgroundColor: comAlfa(
                  indice % 2 === 0 ? '#FFF3D6' : dourado,
                  0.85,
                ),
              },
            ]}
          />
        </View>
      ))}
      <View
        style={[
          estilos.portaoPoste,
          estilos.portaoPosteEsquerdo,
          { backgroundColor: comAlfa(destaque, 0.92) },
        ]}
      />
      <View
        style={[
          estilos.portaoPoste,
          estilos.portaoPosteDireito,
          { backgroundColor: comAlfa(destaque, 0.92) },
        ]}
      />
      <View
        style={[
          estilos.portaoTrave,
          { backgroundColor: comAlfa(destaque, 0.95) },
        ]}
      />
      <View
        style={[
          estilos.vilaChao,
          { backgroundColor: comAlfa(primaria, 0.94) },
        ]}
      />
      <View
        style={[
          estilos.vilaChaoLinha,
          { backgroundColor: comAlfa(dourado, 0.55) },
        ]}
      />
    </View>
  );
}

const ESTRELAS_ESFERA = [
  { top: 20, left: 38 },
  { top: 38, left: 22 },
  { top: 44, left: 52 },
  { top: 64, left: 36 },
];

function CenaEsfera({ tema, altura, estilo }) {
  const primaria = tema.primaria || '#1B3A6B';
  const destaque = tema.destaque || '#D9381E';
  const dourado = tema.dourado || '#F2B705';
  const verde = tema.sucesso || '#2E8B57';
  return (
    <View
      pointerEvents="none"
      style={[estilos.cena, { height: altura }, estilo]}
    >
      <View
        style={[
          estilos.esferaHalo,
          { backgroundColor: comAlfa(dourado, 0.2) },
        ]}
      />
      <View
        style={[
          estilos.nuvemEsfera,
          estilos.nuvemEsferaAlta,
          { backgroundColor: comAlfa(primaria, 0.1) },
        ]}
      />
      <View
        style={[
          estilos.nuvemEsfera,
          estilos.nuvemEsferaBaixa,
          { backgroundColor: comAlfa(primaria, 0.08) },
        ]}
      />
      <View
        style={[
          estilos.esfera,
          {
            backgroundColor: comAlfa(dourado, 0.95),
            borderColor: comAlfa(destaque, 0.65),
          },
        ]}
      >
        {ESTRELAS_ESFERA.map((estrela, indice) => (
          <View
            key={`estrela-${indice}`}
            style={[
              estilos.estrelaEsfera,
              {
                top: estrela.top,
                left: estrela.left,
                backgroundColor: destaque,
              },
            ]}
          />
        ))}
        <View
          style={[
            estilos.brilhoEsfera,
            { backgroundColor: comAlfa('#FFFFFF', 0.35) },
          ]}
        />
      </View>
      <View
        style={[
          estilos.colinaEsfera,
          estilos.colinaEsferaFundo,
          { backgroundColor: comAlfa(verde, 0.35) },
        ]}
      />
      <View
        style={[
          estilos.colinaEsfera,
          estilos.colinaEsferaFrente,
          { backgroundColor: comAlfa(verde, 0.55) },
        ]}
      />
      <View
        style={[
          estilos.vilaChao,
          { backgroundColor: comAlfa(primaria, 0.92) },
        ]}
      />
      <View
        style={[
          estilos.vilaChaoLinha,
          { backgroundColor: comAlfa(dourado, 0.55) },
        ]}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  cena: {
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
  },
  luaHalo: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    top: 4,
    right: 12,
  },
  luaCidade: {
    position: 'absolute',
    width: 86,
    height: 86,
    borderRadius: 43,
    top: 48,
    right: 58,
  },
  chuvaCidade: {
    position: 'absolute',
    width: 3,
    height: '120%',
    left: '32%',
    top: '-10%',
  },
  predio: {
    position: 'absolute',
    bottom: 18,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    paddingHorizontal: 6,
    paddingTop: 10,
    gap: 7,
    overflow: 'hidden',
  },
  predioLuz: {
    height: 4,
    borderRadius: 2,
    width: '85%',
  },
  predioLuzCurta: {
    width: '55%',
  },
  chaoCidade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 22,
  },
  chaoLinha: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 15,
    height: 2,
  },
  chaoLinhaBaixa: {
    bottom: 7,
  },
  solHalo: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
    top: 10,
    right: -10,
  },
  sol: {
    position: 'absolute',
    width: 88,
    height: 88,
    borderRadius: 44,
    top: 61,
    right: 41,
  },
  ondaFundo: {
    position: 'absolute',
    width: '150%',
    height: 170,
    borderRadius: 110,
    bottom: 66,
    left: -120,
    transform: [{ rotate: '-6deg' }],
  },
  ondaMeio: {
    position: 'absolute',
    width: '140%',
    height: 150,
    borderRadius: 110,
    bottom: 12,
    left: -40,
    transform: [{ rotate: '4deg' }],
  },
  ondaFrente: {
    position: 'absolute',
    width: '150%',
    height: 130,
    borderRadius: 100,
    bottom: -62,
    left: -60,
    transform: [{ rotate: '-3deg' }],
  },
  navio: {
    position: 'absolute',
    left: '30%',
    fontSize: 54,
  },
  vilaSolHalo: {
    position: 'absolute',
    width: 170,
    height: 170,
    borderRadius: 85,
    top: 14,
    left: 18,
  },
  vilaSol: {
    position: 'absolute',
    width: 76,
    height: 76,
    borderRadius: 38,
    top: 60,
    left: 64,
  },
  montanhaVila: {
    position: 'absolute',
    top: 0,
    left: '10%',
    width: '80%',
    height: '46%',
    borderBottomLeftRadius: 130,
    borderBottomRightRadius: 130,
  },
  rostoMontanha: {
    position: 'absolute',
  },
  colinaVila: {
    position: 'absolute',
    left: '-12%',
    width: '124%',
    height: '30%',
    bottom: 34,
    borderRadius: 120,
    transform: [{ rotate: '-3deg' }],
  },
  casaVila: {
    position: 'absolute',
    bottom: 22,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    paddingTop: 9,
    alignItems: 'center',
    overflow: 'hidden',
  },
  telhadoCasa: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 7,
  },
  janelaCasa: {
    width: 10,
    height: 12,
    borderRadius: 2,
  },
  portaoPoste: {
    position: 'absolute',
    bottom: 22,
    width: 7,
    height: '22%',
    borderRadius: 2,
  },
  portaoPosteEsquerdo: {
    left: '43%',
  },
  portaoPosteDireito: {
    left: '53%',
  },
  portaoTrave: {
    position: 'absolute',
    bottom: '27%',
    left: '39%',
    width: '22%',
    height: 7,
    borderRadius: 3,
  },
  vilaChao: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 22,
  },
  vilaChaoLinha: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 15,
    height: 2,
  },
  esferaHalo: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    top: 0,
    right: -16,
  },
  nuvemEsfera: {
    position: 'absolute',
    height: 26,
    borderRadius: 13,
  },
  nuvemEsferaAlta: {
    width: 150,
    top: 92,
    left: 12,
  },
  nuvemEsferaBaixa: {
    width: 110,
    top: 136,
    left: 58,
  },
  esfera: {
    position: 'absolute',
    width: 108,
    height: 108,
    borderRadius: 54,
    top: 40,
    right: 44,
    borderWidth: 5,
    overflow: 'hidden',
  },
  estrelaEsfera: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  brilhoEsfera: {
    position: 'absolute',
    width: 28,
    height: 18,
    borderRadius: 14,
    top: 8,
    left: 16,
    transform: [{ rotate: '-24deg' }],
  },
  colinaEsfera: {
    position: 'absolute',
    borderRadius: 140,
  },
  colinaEsferaFundo: {
    left: '-20%',
    width: '90%',
    height: '36%',
    bottom: 6,
    transform: [{ rotate: '4deg' }],
  },
  colinaEsferaFrente: {
    right: '-20%',
    width: '95%',
    height: '30%',
    bottom: -20,
    transform: [{ rotate: '-3deg' }],
  },
});
