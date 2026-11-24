import React from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useGame } from '../navigation/GameContext';
import {
  BarraVida,
  Botao,
  Cartao,
  Etiqueta,
  Rotulo,
  TituloSecao,
} from '../ui/components';
import { ESPACO, FONTE, RAIO, comAlfa } from '../ui/tema';

export default function FichaScreen({ navigation }) {
  const { universo, tema, carregando, erroCarga, personagem, campanha } =
    useGame();

  if (carregando) {
    return (
      <SafeAreaView
        style={[estilos.tela, { backgroundColor: tema.fundo }]}
        edges={['left', 'right']}
      >
        <View style={estilos.centro}>
          <ActivityIndicator size="large" color={tema.primaria} />
          <Text style={[estilos.statusTexto, { color: tema.textoSecundario }]}>
            Consultando a ficha...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (erroCarga || !personagem) {
    return (
      <SafeAreaView
        style={[estilos.tela, { backgroundColor: tema.fundo }]}
        edges={['left', 'right']}
      >
        <View style={estilos.centro}>
          <Text style={[estilos.statusTitulo, { color: tema.texto }]}>
            Ficha indisponível
          </Text>
          <Text style={[estilos.statusTexto, { color: tema.textoSecundario }]}>
            {erroCarga || 'Personagem não carregado.'}
          </Text>
          <Botao
            titulo="Voltar"
            tema={tema}
            onPress={() => navigation.goBack()}
            style={estilos.botaoStatus}
          />
        </View>
      </SafeAreaView>
    );
  }

  const config = universo.config;
  const estilo = config.estilosDeLuta.find(
    item => item.id === personagem.estiloLutaId,
  );
  const atributoPrincipal = estilo?.atributoPrincipal;
  const concluidas =
    campanha?.missoes?.filter(missao => missao.status === 'concluida').length ||
    0;
  const totalMissoes = campanha?.missoes?.length || 0;

  return (
    <SafeAreaView
      style={[estilos.tela, { backgroundColor: tema.fundo }]}
      edges={['left', 'right']}
    >
      <ScrollView
        contentContainerStyle={estilos.conteudo}
        showsVerticalScrollIndicator={false}
      >
        <View style={[estilos.cabecalho, { backgroundColor: tema.primaria }]}>
          <View
            style={[
              estilos.avatar,
              { backgroundColor: comAlfa('#FFFFFF', 0.16) },
            ]}
          >
            <Text style={estilos.avatarTexto}>
              {personagem.nome.slice(0, 1).toUpperCase()}
            </Text>
          </View>
          <View style={estilos.cabecalhoInfo}>
            <Text style={estilos.nome}>{personagem.nome}</Text>
            <Text style={estilos.estilo}>
              {estilo?.nome || 'Estilo desconhecido'}
            </Text>
            <View style={estilos.cabecalhoTags}>
              <Etiqueta
                texto={`NÍVEL ${personagem.nivel || 1}`}
                cor="#FFFFFF"
                fundo={comAlfa('#FFFFFF', 0.18)}
              />
              <Etiqueta
                texto={`${totalMissoes} MISSÕES`}
                cor="#FFFFFF"
                fundo={comAlfa('#FFFFFF', 0.18)}
              />
            </View>
          </View>
        </View>

        <Cartao tema={tema} style={estilos.bloco}>
          <View style={estilos.linhaVida}>
            <View>
              <Rotulo tema={tema}>PONTOS DE VIDA</Rotulo>
              <Text style={[estilos.vidaValor, { color: tema.texto }]}>
                {personagem.vida}
                <Text
                  style={[estilos.vidaMaxima, { color: tema.textoSecundario }]}
                >
                  {' '}
                  / {personagem.vidaMaxima}
                </Text>
              </Text>
            </View>
            <Text style={[estilos.percentual, { color: tema.textoSecundario }]}>
              {Math.round(
                (personagem.vida / Math.max(1, personagem.vidaMaxima)) * 100,
              )}
              %
            </Text>
          </View>
          <BarraVida
            vida={personagem.vida}
            vidaMaxima={personagem.vidaMaxima}
            tema={tema}
            altura={14}
          />
        </Cartao>

        <View style={estilos.secao}>
          <TituloSecao tema={tema}>Atributos</TituloSecao>
          <View style={estilos.gradeAtributos}>
            {config.atributos.map(atributo => {
              const principal = atributo.chave === atributoPrincipal;
              return (
                <View
                  key={atributo.chave}
                  style={[
                    estilos.cartaoAtributo,
                    {
                      backgroundColor: principal
                        ? comAlfa(tema.primaria, 0.08)
                        : tema.superficie,
                      borderColor: principal
                        ? comAlfa(tema.primaria, 0.35)
                        : tema.borda,
                    },
                  ]}
                >
                  <Text
                    style={[estilos.valorAtributo, { color: tema.primaria }]}
                  >
                    {personagem.atributos[atributo.chave]}
                  </Text>
                  <Text style={[estilos.nomeAtributo, { color: tema.texto }]}>
                    {atributo.nome}
                  </Text>
                  {principal ? (
                    <Text style={[estilos.marcador, { color: tema.primaria }]}>
                      BASE DO ESTILO
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        </View>

        <View style={estilos.secao}>
          <View style={estilos.linhaTituloSecao}>
            <TituloSecao tema={tema}>Inventário</TituloSecao>
            <Text style={[estilos.contador, { color: tema.textoSecundario }]}>
              {personagem.inventario.length}{' '}
              {personagem.inventario.length === 1 ? 'item' : 'itens'}
            </Text>
          </View>
          <Cartao tema={tema} style={estilos.inventario}>
            {personagem.inventario.length === 0 ? (
              <Text
                style={[estilos.vazioTexto, { color: tema.textoSecundario }]}
              >
                Mochila vazia. Toda aventura começa assim.
              </Text>
            ) : (
              personagem.inventario.map((item, indice) => (
                <View
                  key={`${item}-${indice}`}
                  style={[
                    estilos.item,
                    { borderBottomColor: tema.borda },
                    indice === personagem.inventario.length - 1 &&
                      estilos.ultimoItem,
                  ]}
                >
                  <View
                    style={[
                      estilos.marcadorItem,
                      { backgroundColor: tema.secundaria },
                    ]}
                  />
                  <Text style={[estilos.textoItem, { color: tema.texto }]}>
                    {item}
                  </Text>
                </View>
              ))
            )}
          </Cartao>
        </View>

        <View style={estilos.secao}>
          <TituloSecao tema={tema}>Diário de bordo</TituloSecao>
          <Cartao tema={tema}>
            <View style={estilos.linhaInfo}>
              <Text
                style={[estilos.rotuloInfo, { color: tema.textoSecundario }]}
              >
                Moedas
              </Text>
              <Text style={[estilos.valorInfo, { color: tema.texto }]}>
                {personagem.moeda} {personagem.nomeMoeda}
              </Text>
            </View>
            <View style={[estilos.divisor, { backgroundColor: tema.borda }]} />
            <View style={estilos.linhaInfo}>
              <Text
                style={[estilos.rotuloInfo, { color: tema.textoSecundario }]}
              >
                Turnos narrados
              </Text>
              <Text style={[estilos.valorInfo, { color: tema.texto }]}>
                {campanha?.memoria?.totalTurnos || 0}
              </Text>
            </View>
            <View style={[estilos.divisor, { backgroundColor: tema.borda }]} />
            <View style={estilos.linhaInfo}>
              <Text
                style={[estilos.rotuloInfo, { color: tema.textoSecundario }]}
              >
                Missões concluídas
              </Text>
              <Text style={[estilos.valorInfo, { color: tema.texto }]}>
                {concluidas}/{totalMissoes}
              </Text>
            </View>
          </Cartao>
        </View>

        <Text style={[estilos.rodape, { color: tema.textoSecundario }]}>
          {config.nome} · personagem salvo localmente
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  tela: {
    flex: 1,
  },
  centro: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: ESPACO.xl,
  },
  statusTitulo: {
    fontSize: FONTE.titulo,
    fontWeight: '900',
    textAlign: 'center',
  },
  statusTexto: {
    fontSize: FONTE.corpo,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: ESPACO.sm,
    maxWidth: 320,
  },
  botaoStatus: {
    marginTop: ESPACO.lg,
    minWidth: 180,
  },
  conteudo: {
    padding: ESPACO.lg,
    paddingBottom: ESPACO.xxl,
  },
  cabecalho: {
    borderRadius: RAIO.lg,
    padding: ESPACO.xl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.md,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarTexto: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '900',
  },
  cabecalhoInfo: {
    flex: 1,
  },
  nome: {
    color: '#FFFFFF',
    fontSize: FONTE.titulo,
    fontWeight: '900',
  },
  estilo: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: FONTE.corpo,
    fontWeight: '600',
    marginTop: 2,
  },
  cabecalhoTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: ESPACO.sm,
    marginTop: ESPACO.sm,
  },
  bloco: {
    marginTop: ESPACO.md,
  },
  linhaVida: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: ESPACO.sm,
  },
  vidaValor: {
    fontSize: FONTE.grande,
    fontWeight: '900',
    marginTop: 2,
  },
  vidaMaxima: {
    fontSize: FONTE.corpo,
    fontWeight: '600',
  },
  percentual: {
    fontSize: FONTE.corpo,
    fontWeight: '800',
  },
  secao: {
    marginTop: ESPACO.xl,
  },
  gradeAtributos: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: ESPACO.sm,
    marginTop: ESPACO.md,
  },
  cartaoAtributo: {
    width: '48%',
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: RAIO.md,
    padding: ESPACO.md,
  },
  valorAtributo: {
    fontSize: FONTE.grande,
    fontWeight: '900',
  },
  nomeAtributo: {
    fontSize: FONTE.corpo,
    fontWeight: '800',
    marginTop: 2,
  },
  marcador: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.6,
    marginTop: ESPACO.xs,
  },
  linhaTituloSecao: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  contador: {
    fontSize: FONTE.pequena,
    fontWeight: '600',
  },
  inventario: {
    marginTop: ESPACO.md,
    paddingVertical: ESPACO.xs,
  },
  vazioTexto: {
    fontSize: FONTE.corpo,
    lineHeight: 20,
    paddingVertical: ESPACO.md,
    fontStyle: 'italic',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.md,
    paddingVertical: ESPACO.md,
    borderBottomWidth: 1,
  },
  ultimoItem: {
    borderBottomWidth: 0,
  },
  marcadorItem: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  textoItem: {
    fontSize: FONTE.corpo,
    fontWeight: '600',
  },
  linhaInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: ESPACO.md,
  },
  rotuloInfo: {
    fontSize: FONTE.pequena,
    fontWeight: '600',
  },
  valorInfo: {
    fontSize: FONTE.corpo,
    fontWeight: '800',
  },
  divisor: {
    height: 1,
    marginVertical: ESPACO.md,
  },
  rodape: {
    fontSize: 10,
    textAlign: 'center',
    marginTop: ESPACO.xl,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
});
