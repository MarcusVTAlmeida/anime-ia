import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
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
import {
  calcularPontosDisponiveis,
  calcularVidaMaxima,
} from '../engine/regras';
import { salvarCampanha, salvarPersonagem } from '../services/gameStorage';
import { getUniverso, UNIVERSO_PADRAO } from '../universes';
import { Botao, Cartao, Etiqueta, Rotulo, TituloSecao } from '../ui/components';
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

  const [nome, setNome] = useState('');
  const [estiloId, setEstiloId] = useState(
    config?.estilosDeLuta?.[0]?.id || '',
  );
  const [atributos, setAtributos] = useState(() => atributosIniciais(config));
  const [erro, setErro] = useState(null);
  const [salvando, setSalvando] = useState(false);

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

  const { atributoMin, atributoMax, pontosAtributos } = config.criacao;
  const pontosRestantes = calcularPontosDisponiveis(atributos, universo);
  const vidaPrevista = calcularVidaMaxima(atributos, universo);
  const estiloSelecionado = config.estilosDeLuta.find(
    item => item.id === estiloId,
  );

  function alterarAtributo(chave, delta) {
    setErro(null);
    setAtributos(atuais => {
      const valorAtual = atuais[chave];
      const proximo = valorAtual + delta;

      if (proximo < atributoMin || proximo > atributoMax) {
        return atuais;
      }
      if (delta > 0 && calcularPontosDisponiveis(atuais, universo) <= 0) {
        return atuais;
      }

      return { ...atuais, [chave]: proximo };
    });
  }

  async function criar() {
    if (salvando) {
      return;
    }

    setErro(null);
    setSalvando(true);

    try {
      const personagem = criarPersonagem(
        {
          nome,
          estiloLutaId: estiloId,
          atributos,
        },
        universo,
      );
      const campanha = criarCampanha({ universo, personagem });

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
            Defina nome, estilo de luta e atributos. A história começa com uma
            mochila leve e uma dívida no porto.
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

          <Cartao tema={tema} style={estilos.bloco}>
            <TituloSecao tema={tema}>Estilo de luta</TituloSecao>
            <Text style={[estilos.ajuda, { color: tema.textoSecundario }]}>
              O estilo define seu atributo principal em combate.
            </Text>
            <View style={estilos.listaEstilos}>
              {config.estilosDeLuta.map(estilo => {
                const selecionado = estilo.id === estiloId;
                const atributo = config.atributos.find(
                  item => item.chave === estilo.atributoPrincipal,
                );
                return (
                  <Pressable
                    key={estilo.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: selecionado }}
                    onPress={() => {
                      setEstiloId(estilo.id);
                      setErro(null);
                    }}
                    style={({ pressed }) => [
                      estilos.estilo,
                      {
                        borderColor: selecionado ? tema.primaria : tema.borda,
                        backgroundColor: selecionado
                          ? comAlfa(tema.primaria, 0.07)
                          : tema.superficie,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    <View style={estilos.estiloTopo}>
                      <Text style={[estilos.nomeEstilo, { color: tema.texto }]}>
                        {estilo.nome}
                      </Text>
                      {selecionado ? (
                        <Etiqueta
                          texto="ESCOLHIDO"
                          cor={tema.primaria}
                          fundo={comAlfa(tema.primaria, 0.12)}
                        />
                      ) : null}
                    </View>
                    <Text
                      style={[
                        estilos.descricaoEstilo,
                        { color: tema.textoSecundario },
                      ]}
                    >
                      {estilo.descricao}
                    </Text>
                    <Text
                      style={[estilos.baseEstilo, { color: tema.primaria }]}
                    >
                      Atributo-base:{' '}
                      {atributo?.nome || estilo.atributoPrincipal}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {estiloSelecionado?.armaInicial ? (
              <Text style={[estilos.arma, { color: tema.textoSecundario }]}>
                Equipamento inicial: {estiloSelecionado.armaInicial}
              </Text>
            ) : null}
          </Cartao>

          <Cartao tema={tema} style={estilos.bloco}>
            <View style={estilos.linhaTituloAtributos}>
              <TituloSecao tema={tema}>Atributos</TituloSecao>
              <View
                style={[
                  estilos.pontos,
                  {
                    backgroundColor:
                      pontosRestantes === 0
                        ? comAlfa(tema.sucesso, 0.12)
                        : comAlfa(tema.primaria, 0.1),
                  },
                ]}
              >
                <Text
                  style={[
                    estilos.textoPontos,
                    {
                      color:
                        pontosRestantes === 0 ? tema.sucesso : tema.primaria,
                    },
                  ]}
                >
                  {pontosRestantes} PONTOS
                </Text>
              </View>
            </View>
            <Text style={[estilos.ajuda, { color: tema.textoSecundario }]}>
              Cada atributo começa em {atributoMin} e vai até {atributoMax}.
              Você tem {pontosAtributos} pontos para distribuir.
            </Text>

            <View style={estilos.listaAtributos}>
              {config.atributos.map(atributo => {
                const valor = atributos[atributo.chave];
                const podeAumentar = pontosRestantes > 0 && valor < atributoMax;
                const podeDiminuir = valor > atributoMin;
                return (
                  <View
                    key={atributo.chave}
                    style={[estilos.atributo, { borderColor: tema.borda }]}
                  >
                    <View style={estilos.infoAtributo}>
                      <Text
                        style={[estilos.nomeAtributo, { color: tema.texto }]}
                      >
                        {atributo.nome}
                      </Text>
                      <Text
                        style={[
                          estilos.descricaoAtributo,
                          { color: tema.textoSecundario },
                        ]}
                      >
                        {atributo.descricao}
                      </Text>
                    </View>
                    <View style={estilos.controleAtributo}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Diminuir ${atributo.nome}`}
                        disabled={!podeDiminuir}
                        onPress={() => alterarAtributo(atributo.chave, -1)}
                        style={[
                          estilos.botaoPasso,
                          { borderColor: tema.borda },
                          !podeDiminuir && estilos.passoDesativado,
                        ]}
                      >
                        <Text
                          style={[estilos.textoPasso, { color: tema.primaria }]}
                        >
                          −
                        </Text>
                      </Pressable>
                      <Text
                        style={[estilos.valorAtributo, { color: tema.texto }]}
                      >
                        {valor}
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Aumentar ${atributo.nome}`}
                        disabled={!podeAumentar}
                        onPress={() => alterarAtributo(atributo.chave, 1)}
                        style={[
                          estilos.botaoPasso,
                          { borderColor: tema.borda },
                          !podeAumentar && estilos.passoDesativado,
                        ]}
                      >
                        <Text
                          style={[estilos.textoPasso, { color: tema.primaria }]}
                        >
                          +
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          </Cartao>

          <Cartao tema={tema} destaque style={estilos.bloco}>
            <View style={estilos.resumoLinha}>
              <View>
                <Rotulo tema={tema}>PREVISÃO DE VIDA</Rotulo>
                <Text style={[estilos.vidaValor, { color: tema.texto }]}>
                  {vidaPrevista}
                </Text>
              </View>
              <View style={estilos.resumoEstilo}>
                <Rotulo tema={tema}>ESTILO</Rotulo>
                <Text
                  style={[estilos.resumoEstiloTexto, { color: tema.texto }]}
                >
                  {estiloSelecionado?.nome || '—'}
                </Text>
              </View>
            </View>
            <Text style={[estilos.ajuda, { color: tema.textoSecundario }]}>
              A vida vem da Resistência. Você pode ajustar os atributos antes de
              partir; depois, só a história muda sua ficha.
            </Text>
          </Cartao>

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
            desabilitado={salvando || nome.trim().length < 2}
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
