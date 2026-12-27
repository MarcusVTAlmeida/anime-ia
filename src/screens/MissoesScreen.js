import React from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import Text from '../ui/Texto';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useGame } from '../navigation/GameContext';
import { useIdioma } from '../i18n';
import { Botao, Cartao, Etiqueta, Rotulo } from '../ui/components';
import { ESPACO, FONTE, RAIO, comAlfa } from '../ui/tema';

export default function MissoesScreen({ navigation }) {
  const {
    universo,
    tema,
    carregando,
    erroCarga,
    personagem,
    campanha,
    erroTurno,
    limparErro,
    alternarMissao,
    salvandoMissoes,
  } = useGame();
  const { traduzir: tr } = useIdioma();

  async function aoAlternarMissao(missaoId) {
    const resultado = await alternarMissao(missaoId);
    if (resultado?.ok && resultado.recompensa) {
      const partes = [`${resultado.recompensa.xp} XP`];
      if (resultado.recompensa.moeda) {
        partes.push(
          `${resultado.recompensa.moeda} ${
            personagem?.nomeMoeda || universo?.config?.criacao?.nomeMoeda || ''
          }`.trim(),
        );
      }
      Alert.alert(
        tr('Missão concluída!'),
        tr(
          `Recompensa: ${partes.join(' e ')}.${
            resultado.subiuNivel ? ' Você subiu de nível!' : ''
          }`,
        ),
      );
    }
  }

  if (carregando) {
    return (
      <SafeAreaView
        style={[estilos.tela, { backgroundColor: tema.fundo }]}
        edges={['left', 'right']}
      >
        <View style={estilos.centro}>
          <ActivityIndicator size="large" color={tema.acento || tema.primaria} />
          <Text style={[estilos.statusTexto, { color: tema.textoSecundario }]}>
            Abrindo o diário de missões...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (erroCarga || !campanha) {
    return (
      <SafeAreaView
        style={[estilos.tela, { backgroundColor: tema.fundo }]}
        edges={['left', 'right']}
      >
        <View style={estilos.centro}>
          <Text style={[estilos.statusTitulo, { color: tema.texto }]}>
            Missões indisponíveis
          </Text>
          <Text style={[estilos.statusTexto, { color: tema.textoSecundario }]}>
            {erroCarga || 'Campanha não carregada.'}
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

  const missoes = campanha.missoes || [];
  const concluidas = missoes.filter(
    missao => missao.status === 'concluida',
  ).length;
  const percentual =
    missoes.length === 0 ? 0 : Math.round((concluidas / missoes.length) * 100);
  const textos = universo?.config?.textos || {};

  return (
    <SafeAreaView
      style={[estilos.tela, { backgroundColor: tema.fundo }]}
      edges={['left', 'right']}
    >
      <ScrollView
        contentContainerStyle={estilos.conteudo}
        showsVerticalScrollIndicator={false}
      >
        <Rotulo tema={tema}>DIÁRIO DE BORDO</Rotulo>
        <Text style={[estilos.titulo, { color: tema.texto }]}>Missões</Text>
        <Text style={[estilos.subtitulo, { color: tema.textoSecundario }]}>
          O que ficou pendente, o que o caminho cobrou e o que ainda espera uma
          resposta.
        </Text>

        <Cartao tema={tema} style={estilos.resumo}>
          <View style={estilos.linhaResumo}>
            <View>
              <Rotulo tema={tema}>PROGRESSO</Rotulo>
              <Text style={[estilos.contagem, { color: tema.texto }]}>
                {concluidas}
                <Text
                  style={[
                    estilos.contagemTotal,
                    { color: tema.textoSecundario },
                  ]}
                >
                  {` ${tr('de')} ${missoes.length}`}
                </Text>
              </Text>
            </View>
            <Text style={[estilos.percentual, { color: tema.acento || tema.primaria }]}>
              {percentual}%
            </Text>
          </View>
          <View
            style={[
              estilos.trilho,
              { backgroundColor: comAlfa(tema.texto, 0.1) },
            ]}
          >
            <View
              style={[
                estilos.preenchimento,
                {
                  width: `${percentual}%`,
                  backgroundColor: tema.sucesso,
                },
              ]}
            />
          </View>
        </Cartao>

        {erroTurno ? (
          <View
            style={[
              estilos.erro,
              {
                borderColor: comAlfa(tema.vida, 0.4),
                backgroundColor: comAlfa(tema.vida, 0.07),
              },
            ]}
          >
            <Text style={[estilos.erroTexto, { color: tema.vida }]}>
              {erroTurno}
            </Text>
            <Text
              onPress={limparErro}
              style={[estilos.erroFechar, { color: tema.vida }]}
            >
              Fechar
            </Text>
          </View>
        ) : null}

        <View style={estilos.lista}>
          {missoes.length === 0 ? (
            <Cartao tema={tema} style={estilos.vazio}>
              <Ionicons name="clipboard-outline" size={34} color={tema.acento || tema.primaria} style={estilos.vazioEmoji} />
              <Text style={[estilos.vazioTitulo, { color: tema.texto }]}>
                Nenhuma missão
              </Text>
              <Text
                style={[estilos.vazioTexto, { color: tema.textoSecundario }]}
              >
                {textos.missaoVazia ||
                  'Nenhuma missão anotada no seu diário de bordo.'}
              </Text>
            </Cartao>
          ) : (
            missoes.map(missao => {
              const concluida = missao.status === 'concluida';
              return (
                <Cartao key={missao.id} tema={tema} destaque={!concluida}>
                  <View style={estilos.missaoTopo}>
                    <Text
                      style={[
                        estilos.tituloMissao,
                        {
                          color: concluida ? tema.textoSecundario : tema.texto,
                        },
                        concluida && estilos.tituloConcluido,
                      ]}
                    >
                      {missao.titulo}
                    </Text>
                    <Etiqueta
                      texto={concluida ? 'CONCLUÍDA' : 'PENDENTE'}
                      cor={concluida ? tema.sucesso : tema.destaque}
                      fundo={comAlfa(
                        concluida ? tema.sucesso : tema.destaque,
                        0.12,
                      )}
                    />
                  </View>
                  <Text
                    style={[
                      estilos.descricaoMissao,
                      { color: tema.textoSecundario },
                    ]}
                  >
                    {missao.descricao}
                  </Text>
                  {missao.recompensa ? (
                    <Text
                      style={[estilos.recompensa, { color: tema.acento || tema.primaria }]}
                    >
                      {`Recompensa: ${missao.recompensa}`}
                    </Text>
                  ) : null}
                  <View style={estilos.acoesMissao}>
                    <Botao
                      titulo={
                        concluida ? 'Reabrir missão' : 'Marcar como concluída'
                      }
                      tema={tema}
                      tipo={concluida ? 'fantasma' : 'secundario'}
                      onPress={() => aoAlternarMissao(missao.id)}
                      desabilitado={salvandoMissoes}
                      style={estilos.botaoMissao}
                      textoStyle={estilos.textoBotaoMissao}
                    />
                  </View>
                </Cartao>
              );
            })
          )}
        </View>

        <Text style={[estilos.rodape, { color: tema.textoSecundario }]}>
          As missões são registradas pelo universo e persistidas com a campanha.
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
  titulo: {
    fontSize: FONTE.grande,
    fontWeight: '900',
    marginTop: ESPACO.xs,
    letterSpacing: -0.4,
  },
  subtitulo: {
    fontSize: FONTE.corpo,
    lineHeight: 22,
    marginTop: ESPACO.sm,
    marginBottom: ESPACO.lg,
  },
  resumo: {
    marginBottom: ESPACO.lg,
  },
  linhaResumo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: ESPACO.sm,
  },
  contagem: {
    fontSize: FONTE.grande,
    fontWeight: '900',
    marginTop: 2,
  },
  contagemTotal: {
    fontSize: FONTE.corpo,
    fontWeight: '600',
  },
  percentual: {
    fontSize: FONTE.titulo,
    fontWeight: '900',
  },
  trilho: {
    height: 10,
    borderRadius: RAIO.pilula,
    overflow: 'hidden',
  },
  preenchimento: {
    height: 10,
    borderRadius: RAIO.pilula,
  },
  erro: {
    borderWidth: 1,
    borderRadius: RAIO.md,
    padding: ESPACO.md,
    marginBottom: ESPACO.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.sm,
  },
  erroTexto: {
    flex: 1,
    fontSize: FONTE.pequena,
    fontWeight: '600',
  },
  erroFechar: {
    fontSize: FONTE.pequena,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  lista: {
    gap: ESPACO.md,
  },
  missaoTopo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: ESPACO.sm,
  },
  tituloMissao: {
    flex: 1,
    fontSize: FONTE.media,
    fontWeight: '900',
  },
  tituloConcluido: {
    textDecorationLine: 'line-through',
  },
  descricaoMissao: {
    fontSize: FONTE.corpo,
    lineHeight: 21,
    marginTop: ESPACO.sm,
  },
  recompensa: {
    fontSize: FONTE.pequena,
    fontWeight: '800',
    marginTop: ESPACO.md,
  },
  acoesMissao: {
    marginTop: ESPACO.md,
    alignItems: 'flex-start',
  },
  botaoMissao: {
    minHeight: 40,
    paddingVertical: ESPACO.sm,
    paddingHorizontal: ESPACO.lg,
  },
  textoBotaoMissao: {
    fontSize: FONTE.pequena,
  },
  vazio: {
    alignItems: 'center',
    paddingVertical: ESPACO.xl,
  },
  vazioEmoji: {
    fontSize: 32,
    marginBottom: ESPACO.sm,
  },
  vazioTitulo: {
    fontSize: FONTE.media,
    fontWeight: '800',
  },
  vazioTexto: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: ESPACO.xs,
    maxWidth: 300,
  },
  rodape: {
    fontSize: 10,
    textAlign: 'center',
    marginTop: ESPACO.xl,
    lineHeight: 15,
  },
});
