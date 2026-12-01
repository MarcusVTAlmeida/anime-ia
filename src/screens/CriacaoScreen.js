import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ErroValidacao,
  criarCampanha,
  criarPersonagem,
} from '../engine/estado';
import { salvarCampanha, salvarPersonagem } from '../services/gameStorage';
import { getUniverso, UNIVERSO_PADRAO } from '../universes';
import { Botao, Cartao, Rotulo, TituloSecao } from '../ui/components';
import { ESPACO, FONTE, RAIO, comAlfa, obterTema } from '../ui/tema';

function atributosIniciais(config) {
  if (!config) {
    return {};
  }
  const min = config.criacao.atributoMin;
  return config.atributos.reduce((acc, atributo) => {
    acc[atributo.chave] = min;
    return acc;
  }, {});
}

export default function CriacaoScreen({ navigation, route }) {
  const universoId = route.params?.universoId || UNIVERSO_PADRAO;
  const universo = getUniverso(universoId);
  const config = universo?.config;
  const tema = obterTema(universo);

  const inicioCompartilhado = route.params?.inicioCompartilhado || null;
  const [nome, setNome] = useState('');
  const [erro, setErro] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [modoCriativo, setModoCriativo] = useState(
    Boolean(inicioCompartilhado?.modoCriativo),
  );
  const [objetivoCriativo, setObjetivoCriativo] = useState(
    inicioCompartilhado?.objetivoCriativo || '',
  );
  const [sugestoesAbertas, setSugestoesAbertas] = useState(false);

  if (!config) {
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

  async function criar() {
    if (salvando) {
      return;
    }

    setErro(null);

    const modoFinal = inicioCompartilhado
      ? Boolean(inicioCompartilhado.modoCriativo)
      : modoCriativo;
    const objetivoFinal = (
      inicioCompartilhado
        ? inicioCompartilhado.objetivoCriativo || ''
        : objetivoCriativo
    ).trim();

    if (modoFinal && objetivoFinal.length < 3) {
      setErro(['Escreva ou escolha um objetivo para a história criativa.']);
      return;
    }

    setSalvando(true);

    try {
      const personagem = criarPersonagem(
        {
          nome,
          estiloLutaId: config.estilosDeLuta[0]?.id,
          atributos: atributosIniciais(config),
        },
        universo,
      );
      const campanha = criarCampanha({
        universo,
        personagem,
        inicio: inicioCompartilhado?.inicio || null,
        modoCriativo: modoFinal,
        objetivoCriativo: modoFinal ? objetivoFinal : '',
      });

      await Promise.all([
        salvarPersonagem(personagem),
        salvarCampanha(campanha),
      ]);

      navigation.replace('Jogo', {
        universoId,
        personagemId: personagem.id,
      });
    } catch (falha) {
      if (falha instanceof ErroValidacao) {
        setErro(falha.detalhes?.length ? falha.detalhes : [falha.message]);
      } else {
        setErro(['Não foi possível salvar o personagem neste dispositivo.']);
      }
    } finally {
      setSalvando(false);
    }
  }

  return (
    <SafeAreaView
      style={[estilos.tela, { backgroundColor: tema.fundo }]}
      edges={['left', 'right', 'bottom']}
    >
      <KeyboardAvoidingView
        style={estilos.tela}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={estilos.conteudo}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Rotulo tema={tema}>NOVO NAVEGANTE</Rotulo>
          <Text style={[estilos.titulo, { color: tema.texto }]}>
            Quem vai zarpar?
          </Text>
          <Text style={[estilos.subtitulo, { color: tema.textoSecundario }]}>
            Você é alguém que acaba de entrar no mundo de One Piece. A história
            parte do cânone e muda conforme suas ações e escolhas.
          </Text>

          <Cartao tema={tema} style={estilos.bloco}>
            <TituloSecao tema={tema}>Nome do personagem</TituloSecao>
            <TextInput
              value={nome}
              onChangeText={valor => {
                setNome(valor);
                setErro(null);
              }}
              placeholder="Ex.: Rina Maré-Baixa"
              placeholderTextColor={tema.textoSecundario}
              maxLength={30}
              autoCapitalize="words"
              returnKeyType="done"
              style={[
                estilos.entrada,
                {
                  color: tema.texto,
                  borderColor: tema.borda,
                  backgroundColor: comAlfa(tema.primaria, 0.03),
                },
              ]}
            />
            <Text style={[estilos.contador, { color: tema.textoSecundario }]}>
              {nome.trim().length}/30 caracteres
            </Text>
          </Cartao>

          {inicioCompartilhado ? (
            <Cartao tema={tema} style={estilos.bloco}>
              <Rotulo tema={tema}>INÍCIO COMPARTILHADO</Rotulo>
              <Text style={[estilos.inicioTitulo, { color: tema.texto }]}>
                {inicioCompartilhado.titulo}
              </Text>
              <Text
                style={[estilos.inicioTexto, { color: tema.textoSecundario }]}
              >
                {inicioCompartilhado.contexto}
              </Text>
              {inicioCompartilhado.modoCriativo ? (
                <Text style={[estilos.inicioObjetivo, { color: tema.primaria }]}>
                  Objetivo: {inicioCompartilhado.objetivoCriativo}
                </Text>
              ) : null}
              <Text style={[estilos.ajuda, { color: tema.textoSecundario }]}>
                Você começa do mesmo ponto que outra pessoa; apenas o seu
                personagem é novo.
              </Text>
            </Cartao>
          ) : (
            <Cartao tema={tema} style={estilos.bloco}>
              <TituloSecao tema={tema}>Modo da história</TituloSecao>
              <View style={estilos.modos}>
                <Botao
                  titulo="História normal"
                  tema={tema}
                  tipo={modoCriativo ? 'secundario' : 'destaque'}
                  onPress={() => {
                    setModoCriativo(false);
                    setErro(null);
                  }}
                  style={estilos.modoBotao}
                  textoStyle={estilos.textoModo}
                />
                <Botao
                  titulo="Objetivo personalizado"
                  tema={tema}
                  tipo={modoCriativo ? 'destaque' : 'secundario'}
                  onPress={() => {
                    setModoCriativo(true);
                    setErro(null);
                  }}
                  style={estilos.modoBotao}
                  textoStyle={estilos.textoModo}
                />
              </View>

              {modoCriativo ? (
                <>
                  <TextInput
                    value={objetivoCriativo}
                    onChangeText={valor => {
                      setObjetivoCriativo(valor);
                      setErro(null);
                    }}
                    placeholder="Ex.: Conhecer Monkey D. Luffy"
                    placeholderTextColor={tema.textoSecundario}
                    maxLength={300}
                    multiline
                    onFocus={() => setSugestoesAbertas(true)}
                    onBlur={() => {
                      setTimeout(() => setSugestoesAbertas(false), 250);
                    }}
                    style={[
                      estilos.entrada,
                      estilos.entradaObjetivo,
                      {
                        color: tema.texto,
                        borderColor: tema.borda,
                        backgroundColor: comAlfa(tema.primaria, 0.03),
                      },
                    ]}
                  />
                  <Text
                    style={[estilos.contador, { color: tema.textoSecundario }]}
                  >
                    {objetivoCriativo.trim().length}/300 caracteres
                  </Text>
                  <Text style={[estilos.ajuda, { color: tema.textoSecundario }]}>
                    A história termina quando esse objetivo for realmente
                    cumprido.
                  </Text>
                  {sugestoesAbertas ? (
                    <>
                      <Text
                        style={[
                          estilos.ajuda,
                          { color: tema.textoSecundario },
                        ]}
                      >
                        Sugestões:
                      </Text>
                      <View style={estilos.sugestoes}>
                        {(config.objetivosCriativos || []).map(sugestao => (
                          <Botao
                            key={sugestao}
                            titulo={sugestao}
                            tema={tema}
                            tipo="fantasma"
                            onPress={() => {
                              setObjetivoCriativo(sugestao);
                              setErro(null);
                              setSugestoesAbertas(false);
                            }}
                            style={estilos.sugestao}
                            textoStyle={estilos.textoSugestao}
                          />
                        ))}
                      </View>
                    </>
                  ) : (
                    <Text
                      style={[
                        estilos.ajuda,
                        { color: tema.textoSecundario },
                      ]}
                    >
                      Toque no campo acima para ver sugestões de objetivo.
                    </Text>
                  )}
                </>
              ) : null}
            </Cartao>
          )}

          {erro ? (
            <View
              style={[
                estilos.erro,
                {
                  borderColor: comAlfa(tema.vida, 0.4),
                  backgroundColor: comAlfa(tema.vida, 0.07),
                },
              ]}
            >
              <Text style={[estilos.erroTitulo, { color: tema.vida }]}>
                Ajuste antes de zarpar:
              </Text>
              {erro.map((mensagem, indice) => (
                <Text
                  key={`${mensagem}-${indice}`}
                  style={[estilos.erroMensagem, { color: tema.vida }]}
                >
                  • {mensagem}
                </Text>
              ))}
            </View>
          ) : null}

          <Botao
            titulo={salvando ? 'Salvando personagem...' : 'Criar personagem'}
            tema={tema}
            tipo="destaque"
            onPress={criar}
            desabilitado={
              salvando ||
              nome.trim().length < 2 ||
              (!inicioCompartilhado &&
                modoCriativo &&
                objetivoCriativo.trim().length < 3)
            }
            style={estilos.botaoCriar}
          />
          <Text style={[estilos.rodape, { color: tema.textoSecundario }]}>
            Personagem e campanha ficam salvos apenas neste dispositivo.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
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
  botaoVoltar: {
    marginTop: ESPACO.lg,
    minWidth: 180,
  },
  conteudo: {
    padding: ESPACO.lg,
    paddingBottom: ESPACO.xxl,
  },
  bloco: {
    marginTop: ESPACO.md,
  },
  inicioTitulo: {
    fontSize: FONTE.media,
    fontWeight: '900',
    marginTop: ESPACO.xs,
  },
  inicioTexto: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
    marginTop: ESPACO.sm,
  },
  inicioObjetivo: {
    fontSize: FONTE.pequena,
    fontWeight: '800',
    lineHeight: 19,
    marginTop: ESPACO.sm,
  },
  modos: {
    flexDirection: 'row',
    gap: ESPACO.sm,
    marginTop: ESPACO.md,
  },
  modoBotao: {
    flex: 1,
  },
  textoModo: {
    fontSize: 11,
  },
  entradaObjetivo: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
  sugestoes: {
    gap: ESPACO.xs,
    marginTop: ESPACO.xs,
  },
  sugestao: {
    alignItems: 'flex-start',
    paddingHorizontal: 0,
  },
  textoSugestao: {
    fontSize: FONTE.pequena,
    textAlign: 'left',
  },
  entrada: {
    borderWidth: 1,
    borderRadius: RAIO.md,
    fontSize: FONTE.media,
    paddingHorizontal: ESPACO.md,
    paddingVertical: ESPACO.md,
    marginTop: ESPACO.md,
    minHeight: 52,
  },
  contador: {
    fontSize: 10,
    textAlign: 'right',
    marginTop: ESPACO.xs,
  },
  ajuda: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
    marginTop: ESPACO.xs,
  },
  listaEstilos: {
    gap: ESPACO.sm,
    marginTop: ESPACO.md,
  },
  estilo: {
    borderWidth: 1.5,
    borderRadius: RAIO.md,
    padding: ESPACO.md,
  },
  estiloTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ESPACO.sm,
  },
  nomeEstilo: {
    flex: 1,
    fontSize: FONTE.corpo,
    fontWeight: '800',
  },
  descricaoEstilo: {
    fontSize: FONTE.pequena,
    lineHeight: 18,
    marginTop: ESPACO.xs,
  },
  baseEstilo: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginTop: ESPACO.sm,
    textTransform: 'uppercase',
  },
  arma: {
    fontSize: FONTE.pequena,
    fontStyle: 'italic',
    marginTop: ESPACO.md,
  },
  linhaTituloAtributos: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ESPACO.sm,
  },
  pontos: {
    borderRadius: RAIO.pilula,
    paddingHorizontal: ESPACO.sm + 2,
    paddingVertical: 4,
  },
  textoPontos: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  listaAtributos: {
    marginTop: ESPACO.md,
    gap: ESPACO.sm,
  },
  atributo: {
    borderWidth: 1,
    borderRadius: RAIO.md,
    padding: ESPACO.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.sm,
  },
  infoAtributo: {
    flex: 1,
  },
  nomeAtributo: {
    fontSize: FONTE.corpo,
    fontWeight: '800',
  },
  descricaoAtributo: {
    fontSize: 11,
    lineHeight: 15,
    marginTop: 2,
  },
  controleAtributo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.xs,
  },
  botaoPasso: {
    width: 34,
    height: 34,
    borderWidth: 1,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoPasso: {
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 22,
  },
  passoDesativado: {
    opacity: 0.4,
  },
  valorAtributo: {
    width: 26,
    textAlign: 'center',
    fontSize: FONTE.media,
    fontWeight: '900',
  },
  resumoLinha: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: ESPACO.lg,
  },
  vidaValor: {
    fontSize: FONTE.grande,
    fontWeight: '900',
    marginTop: 2,
  },
  resumoEstilo: {
    flex: 1,
    alignItems: 'flex-end',
  },
  resumoEstiloTexto: {
    fontSize: FONTE.corpo,
    fontWeight: '800',
    marginTop: 2,
    textAlign: 'right',
  },
  erro: {
    borderWidth: 1,
    borderRadius: RAIO.md,
    padding: ESPACO.md,
    marginTop: ESPACO.md,
  },
  erroTitulo: {
    fontSize: FONTE.pequena,
    fontWeight: '800',
    marginBottom: ESPACO.xs,
  },
  erroMensagem: {
    fontSize: FONTE.pequena,
    lineHeight: 18,
  },
  botaoCriar: {
    marginTop: ESPACO.lg,
  },
  rodape: {
    fontSize: FONTE.pequena,
    textAlign: 'center',
    marginTop: ESPACO.md,
    lineHeight: 18,
  },
});
