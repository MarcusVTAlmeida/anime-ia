import React, { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { listarPersonagens, removerPersonagem } from '../services/gameStorage';
import { getUniverso, UNIVERSO_PADRAO } from '../universes';
import {
  BarraVida,
  Botao,
  Cartao,
  Etiqueta,
  Rotulo,
  TituloSecao,
} from '../ui/components';
import { ESPACO, FONTE, RAIO, comAlfa, obterTema } from '../ui/tema';

function formatarData(iso) {
  if (!iso) {
    return '';
  }
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) {
    return '';
  }
  return data.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
  });
}

export default function UniversoScreen({ navigation, route }) {
  const universoId = route.params?.universoId || UNIVERSO_PADRAO;
  const universo = getUniverso(universoId);
  const tema = obterTema(universo);

  const [personagens, setPersonagens] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(null);

  const carregarLista = useCallback(async () => {
    try {
      setErro(null);
      const lista = await listarPersonagens(universoId);
      setPersonagens(lista);
    } catch (falha) {
      setErro('Não foi possível ler os personagens salvos.');
    } finally {
      setCarregando(false);
    }
  }, [universoId]);

  useFocusEffect(
    useCallback(() => {
      let ativo = true;

      async function carregar() {
        try {
          setErro(null);
          const lista = await listarPersonagens(universoId);
          if (ativo) {
            setPersonagens(lista);
          }
        } catch (falha) {
          if (ativo) {
            setErro('Não foi possível ler os personagens salvos.');
          }
        } finally {
          if (ativo) {
            setCarregando(false);
          }
        }
      }

      carregar();

      return () => {
        ativo = false;
      };
    }, [universoId]),
  );

  function confirmarExclusao(personagem) {
    Alert.alert(
      'Excluir personagem',
      `Apagar "${personagem.nome}" e a campanha deste personagem?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            try {
              await removerPersonagem(personagem.id);
              await carregarLista();
            } catch (falha) {
              setErro('Não foi possível excluir o personagem.');
            }
          },
        },
      ],
    );
  }

  if (!universo) {
    return (
      <SafeAreaView
        style={[estilos.tela, { backgroundColor: tema.fundo }]}
        edges={['left', 'right', 'bottom']}
      >
        <View style={estilos.centro}>
          <Text style={[estilos.titulo, { color: tema.texto }]}>
            Universo não encontrado
          </Text>
          <Botao
            titulo="Voltar"
            tema={tema}
            onPress={() => navigation.goBack()}
            style={estilos.botaoVoltar}
          />
        </View>
      </SafeAreaView>
    );
  }

  const config = universo.config;
  const estiloPorId = id =>
    config.estilosDeLuta.find(estilo => estilo.id === id);

  return (
    <SafeAreaView
      style={[estilos.tela, { backgroundColor: tema.fundo }]}
      edges={['left', 'right', 'bottom']}
    >
      <ScrollView
        contentContainerStyle={estilos.conteudo}
        showsVerticalScrollIndicator={false}
      >
        <View style={[estilos.hero, { backgroundColor: tema.primaria }]}>
          <View
            style={[
              estilos.heroCirculo,
              { backgroundColor: comAlfa(tema.secundaria, 0.6) },
            ]}
          />
          <Text style={estilos.heroEmoji}>{config.emoji}</Text>
          <Text style={estilos.heroNome}>{config.nome}</Text>
          <Text style={estilos.heroSubtitulo}>{config.subtitulo}</Text>
          <Text style={estilos.heroDescricao}>{config.descricao}</Text>
          <View style={estilos.heroRodape}>
            <Etiqueta
              texto={`${config.atributos.length} ATRIBUTOS`}
              cor="#FFFFFF"
              fundo={comAlfa('#FFFFFF', 0.18)}
            />
            <Etiqueta
              texto={`${config.estilosDeLuta.length} ESTILOS`}
              cor="#FFFFFF"
              fundo={comAlfa('#FFFFFF', 0.18)}
            />
            <Etiqueta
              texto={`${universo.locais.length} LOCAIS`}
              cor="#FFFFFF"
              fundo={comAlfa('#FFFFFF', 0.18)}
            />
          </View>
        </View>

        <View style={estilos.secao}>
          <TituloSecao tema={tema}>Seus personagens</TituloSecao>
          <Text style={[estilos.textoSecao, { color: tema.textoSecundario }]}>
            Continue uma campanha salva ou crie um novo navegante para este
            universo.
          </Text>

          {erro ? (
            <Cartao tema={tema} style={estilos.aviso}>
              <Text style={[estilos.textoAviso, { color: tema.vida }]}>
                {erro}
              </Text>
            </Cartao>
          ) : null}

          {carregando ? (
            <View style={estilos.carregando}>
              <ActivityIndicator color={tema.primaria} />
              <Text
                style={[
                  estilos.textoCarregando,
                  { color: tema.textoSecundario },
                ]}
              >
                Procurando no diário de bordo...
              </Text>
            </View>
          ) : personagens.length === 0 ? (
            <Cartao tema={tema} style={estilos.vazio}>
              <Text style={estilos.vazioEmoji}>⚓</Text>
              <Text style={[estilos.vazioTitulo, { color: tema.texto }]}>
                Nenhum personagem ainda
              </Text>
              <Text
                style={[estilos.vazioTexto, { color: tema.textoSecundario }]}
              >
                O primeiro passo é escolher um nome, um estilo de luta e como
                você distribui seus atributos.
              </Text>
            </Cartao>
          ) : (
            <View style={estilos.listaPersonagens}>
              {personagens.map(personagem => {
                const estilo = estiloPorId(personagem.estiloLutaId);
                return (
                  <Cartao key={personagem.id} tema={tema}>
                    <View style={estilos.linhaPersonagem}>
                      <View style={estilos.infoPersonagem}>
                        <Text
                          style={[
                            estilos.nomePersonagem,
                            { color: tema.texto },
                          ]}
                        >
                          {personagem.nome}
                        </Text>
                        <Text
                          style={[
                            estilos.estiloPersonagem,
                            { color: tema.textoSecundario },
                          ]}
                        >
                          {estilo?.nome || 'Estilo desconhecido'} · Nível{' '}
                          {personagem.nivel || 1}
                        </Text>
                      </View>
                      {formatarData(personagem.atualizadoEm) ? (
                        <Text
                          style={[
                            estilos.dataPersonagem,
                            { color: tema.textoSecundario },
                          ]}
                        >
                          {formatarData(personagem.atualizadoEm)}
                        </Text>
                      ) : null}
                    </View>

                    <View style={estilos.vidaLinha}>
                      <View style={estilos.vidaTexto}>
                        <Rotulo tema={tema}>VIDA</Rotulo>
                        <Text
                          style={[estilos.vidaValor, { color: tema.texto }]}
                        >
                          {personagem.vida}/{personagem.vidaMaxima}
                        </Text>
                      </View>
                      <BarraVida
                        vida={personagem.vida}
                        vidaMaxima={personagem.vidaMaxima}
                        tema={tema}
                      />
                    </View>

                    <View style={estilos.acoesPersonagem}>
                      <Botao
                        titulo="Continuar"
                        tema={tema}
                        onPress={() =>
                          navigation.navigate('Jogo', {
                            universoId,
                            personagemId: personagem.id,
                          })
                        }
                        style={estilos.botaoContinuar}
                      />
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => confirmarExclusao(personagem)}
                        style={estilos.botaoExcluir}
                      >
                        <Text
                          style={[estilos.textoExcluir, { color: tema.vida }]}
                        >
                          Excluir
                        </Text>
                      </Pressable>
                    </View>
                  </Cartao>
                );
              })}
            </View>
          )}

          <Botao
            titulo="+ Criar novo personagem"
            tema={tema}
            tipo="destaque"
            onPress={() => navigation.navigate('Criacao', { universoId })}
            style={estilos.botaoCriar}
          />
        </View>

        <View style={estilos.secao}>
          <TituloSecao tema={tema}>Estilos de luta</TituloSecao>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={estilos.linhaEstilos}
          >
            {config.estilosDeLuta.map(estilo => {
              const atributo = config.atributos.find(
                item => item.chave === estilo.atributoPrincipal,
              );
              return (
                <View
                  key={estilo.id}
                  style={[
                    estilos.cartaoEstilo,
                    {
                      backgroundColor: tema.superficie,
                      borderColor: tema.borda,
                    },
                  ]}
                >
                  <Text style={[estilos.nomeEstilo, { color: tema.texto }]}>
                    {estilo.nome}
                  </Text>
                  <Text
                    style={[
                      estilos.textoEstilo,
                      { color: tema.textoSecundario },
                    ]}
                  >
                    {estilo.descricao}
                  </Text>
                  <Text
                    style={[estilos.atributoEstilo, { color: tema.primaria }]}
                  >
                    Base: {atributo?.nome || estilo.atributoPrincipal}
                  </Text>
                </View>
              );
            })}
          </ScrollView>
        </View>

        <View style={estilos.secao}>
          <TituloSecao tema={tema}>Locais conhecidos</TituloSecao>
          <View style={estilos.listaLocais}>
            {universo.locais.map(local => (
              <View
                key={local.id}
                style={[
                  estilos.local,
                  {
                    backgroundColor: comAlfa(tema.primaria, 0.06),
                    borderColor: comAlfa(tema.primaria, 0.16),
                  },
                ]}
              >
                <View style={estilos.localTopo}>
                  <Text style={[estilos.nomeLocal, { color: tema.texto }]}>
                    {local.nome}
                  </Text>
                  <Etiqueta
                    texto={local.perigo.toUpperCase()}
                    cor={local.perigo === 'Alto' ? tema.vida : tema.primaria}
                    fundo={comAlfa(
                      local.perigo === 'Alto' ? tema.vida : tema.primaria,
                      0.12,
                    )}
                  />
                </View>
                <Text
                  style={[estilos.textoLocal, { color: tema.textoSecundario }]}
                >
                  {local.descricao}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  tela: {
    flex: 1,
  },
  conteudo: {
    padding: ESPACO.lg,
    paddingBottom: ESPACO.xxl,
  },
  centro: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: ESPACO.xl,
  },
  titulo: {
    fontSize: FONTE.titulo,
    fontWeight: '900',
    textAlign: 'center',
  },
  botaoVoltar: {
    marginTop: ESPACO.lg,
    minWidth: 180,
  },
  hero: {
    borderRadius: RAIO.lg,
    padding: ESPACO.xl,
    overflow: 'hidden',
  },
  heroCirculo: {
    position: 'absolute',
    width: 230,
    height: 230,
    borderRadius: 115,
    top: -100,
    right: -50,
  },
  heroEmoji: {
    fontSize: 38,
  },
  heroNome: {
    color: '#FFFFFF',
    fontSize: FONTE.grande,
    fontWeight: '900',
    marginTop: ESPACO.sm,
    letterSpacing: -0.6,
  },
  heroSubtitulo: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: FONTE.corpo,
    fontWeight: '700',
    marginTop: 2,
  },
  heroDescricao: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: FONTE.corpo,
    lineHeight: 21,
    marginTop: ESPACO.md,
  },
  heroRodape: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: ESPACO.sm,
    marginTop: ESPACO.lg,
  },
  secao: {
    marginTop: ESPACO.xl,
  },
  textoSecao: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
    marginTop: ESPACO.xs,
    marginBottom: ESPACO.md,
  },
  aviso: {
    marginBottom: ESPACO.md,
  },
  textoAviso: {
    fontSize: FONTE.corpo,
    fontWeight: '600',
  },
  carregando: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.sm,
    paddingVertical: ESPACO.lg,
  },
  textoCarregando: {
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
  listaPersonagens: {
    gap: ESPACO.md,
  },
  linhaPersonagem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  infoPersonagem: {
    flex: 1,
    marginRight: ESPACO.sm,
  },
  nomePersonagem: {
    fontSize: FONTE.media,
    fontWeight: '900',
  },
  estiloPersonagem: {
    fontSize: FONTE.pequena,
    marginTop: 2,
  },
  dataPersonagem: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  vidaLinha: {
    marginTop: ESPACO.md,
  },
  vidaTexto: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: ESPACO.xs,
  },
  vidaValor: {
    fontSize: FONTE.pequena,
    fontWeight: '800',
  },
  acoesPersonagem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.sm,
    marginTop: ESPACO.md,
  },
  botaoContinuar: {
    flex: 1,
    minHeight: 42,
    paddingVertical: ESPACO.sm,
  },
  botaoExcluir: {
    paddingHorizontal: ESPACO.md,
    paddingVertical: ESPACO.sm,
  },
  textoExcluir: {
    fontSize: FONTE.pequena,
    fontWeight: '700',
  },
  botaoCriar: {
    marginTop: ESPACO.lg,
  },
  linhaEstilos: {
    gap: ESPACO.md,
    paddingRight: ESPACO.lg,
  },
  cartaoEstilo: {
    width: 230,
    borderWidth: 1,
    borderRadius: RAIO.md,
    padding: ESPACO.lg,
  },
  nomeEstilo: {
    fontSize: FONTE.media,
    fontWeight: '800',
  },
  textoEstilo: {
    fontSize: FONTE.pequena,
    lineHeight: 18,
    marginTop: ESPACO.xs,
  },
  atributoEstilo: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginTop: ESPACO.sm,
    textTransform: 'uppercase',
  },
  listaLocais: {
    gap: ESPACO.sm,
  },
  local: {
    borderWidth: 1,
    borderRadius: RAIO.md,
    padding: ESPACO.md,
  },
  localTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ESPACO.sm,
  },
  nomeLocal: {
    flex: 1,
    fontSize: FONTE.corpo,
    fontWeight: '800',
  },
  textoLocal: {
    fontSize: FONTE.pequena,
    lineHeight: 18,
    marginTop: ESPACO.xs,
  },
});
