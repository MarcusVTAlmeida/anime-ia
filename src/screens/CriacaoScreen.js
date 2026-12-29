import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import Text from '../ui/Texto';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ErroValidacao,
  criarCampanha,
  criarPersonagem,
} from '../engine/estado';
import { calcularPontosDisponiveis, calcularVidaMaxima } from '../engine/regras';
import { gerarSeed } from '../engine/procedural';
import { salvarCampanha, salvarPersonagem } from '../services/gameStorage';
import { registrarEvento } from '../services/telemetria';
import { getUniverso, UNIVERSO_PADRAO } from '../universes';
import { useIdioma } from '../i18n';
import { obterTermosUniverso } from '../universes/termos';
import { descreverHaki } from '../ui/poderes';
import { Botao, Cartao, Rotulo, TituloSecao } from '../ui/components';
import { ESPACO, FONTE, RAIO, comAlfa, obterTema } from '../ui/tema';
import useAlturaCabecalho from '../ui/useAlturaCabecalho';

const NOME_PREVIA = 'Navegante';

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

function sortearAtributos(config) {
  const atributos = atributosIniciais(config);
  const chaves = Object.keys(atributos);
  let restantes = Number(config.criacao.pontosAtributos) || 0;

  while (restantes > 0) {
    const elegiveis = chaves.filter(
      chave => atributos[chave] < config.criacao.atributoMax,
    );
    if (!elegiveis.length) {
      break;
    }
    const chave = elegiveis[Math.floor(Math.random() * elegiveis.length)];
    atributos[chave] += 1;
    restantes -= 1;
  }

  return atributos;
}

function criarPreviaPoderes(universo, config, estiloLutaId, atributos) {
  if (
    !config?.estilosDeLuta?.length ||
    !universo?.knowledge?.criarInicioCampanha
  ) {
    return null;
  }

  try {
    const personagem = criarPersonagem(
      { nome: NOME_PREVIA, estiloLutaId, atributos },
      universo,
    );
    const inicio = universo.knowledge.criarInicioCampanha({
      universo,
      personagem,
      seed: gerarSeed(),
    });
    return inicio ? { inicio, personagem } : null;
  } catch {
    return null;
  }
}

export default function CriacaoScreen({ navigation, route }) {
  const universoId = route.params?.universoId || UNIVERSO_PADRAO;
  const universo = getUniverso(universoId);
  const config = universo?.config;
  const tema = obterTema(universo);
  const { traduzir: tr } = useIdioma();
  const termos = obterTermosUniverso(universo);
  const alturaCabecalho = useAlturaCabecalho();

  const inicioCompartilhado = route.params?.inicioCompartilhado || null;
  const atributosPadrao = atributosIniciais(config);
  const estiloPadrao = config?.estilosDeLuta?.[0]?.id || '';

  const [nome, setNome] = useState('');
  const [erro, setErro] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [estiloId, setEstiloId] = useState(estiloPadrao);
  const [atributos, setAtributos] = useState(atributosPadrao);
  const [previa, setPrevia] = useState(() =>
    inicioCompartilhado
      ? null
      : criarPreviaPoderes(universo, config, estiloPadrao, atributosPadrao),
  );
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

  const pontosRestantes = calcularPontosDisponiveis(atributos, universo);
  const vidaInicial = calcularVidaMaxima(atributos, universo);
  const estiloSelecionado =
    config.estilosDeLuta.find(estilo => estilo.id === estiloId) ||
    config.estilosDeLuta[0];
  const poderesExibidos = inicioCompartilhado
    ? inicioCompartilhado.inicio?.poderesIniciais || null
    : previa?.inicio?.poderesIniciais || null;
  const fruta = poderesExibidos?.fruta
    ? universo?.knowledge?.getFruta?.(poderesExibidos.fruta)
    : null;
  const origemNome = poderesExibidos?.origemNome || null;
  const origemDescricao = poderesExibidos?.origemDescricao || '';
  const tracosExibidos = Array.isArray(poderesExibidos?.tracos)
    ? poderesExibidos.tracos
    : [];
  const podeUsarEnergia = poderesExibidos?.podeUsarEnergia !== false;

  function ajustarAtributo(chave, delta) {
    setAtributos(atual => {
      const valor = Number(atual[chave]) || config.criacao.atributoMin;
      const proximo = valor + delta;

      if (
        proximo < config.criacao.atributoMin ||
        proximo > config.criacao.atributoMax
      ) {
        return atual;
      }

      if (delta > 0 && pontosRestantes <= 0) {
        return atual;
      }

      return { ...atual, [chave]: proximo };
    });
    setErro(null);
  }

  function rolarDestino(novoEstiloId = estiloId, novosAtributos = atributos) {
    if (inicioCompartilhado) {
      return;
    }

    const nova = criarPreviaPoderes(
      universo,
      config,
      novoEstiloId,
      novosAtributos,
    );

    if (nova) {
      setPrevia(nova);
      setErro(null);
    } else {
      setErro(['Ajuste os atributos antes de rolar o destino.']);
    }
  }

  function sortearPersonagem() {
    const estilos = config.estilosDeLuta;
    const estilo = estilos[Math.floor(Math.random() * estilos.length)];
    const novosAtributos = sortearAtributos(config);

    setEstiloId(estilo.id);
    setAtributos(novosAtributos);
    setErro(null);
    rolarDestino(estilo.id, novosAtributos);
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

    if (pontosRestantes < 0) {
      setErro(['Distribua apenas os pontos disponíveis entre os atributos.']);
      return;
    }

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

      let inicioFinal = inicioCompartilhado
        ? inicioCompartilhado.inicio || null
        : previa?.inicio || null;

      if (!inicioFinal) {
        inicioFinal =
          criarPreviaPoderes(universo, config, estiloId, atributos)?.inicio ||
          null;
      }

      const campanha = criarCampanha({
        universo,
        personagem,
        inicio: inicioFinal,
        modoCriativo: modoFinal,
        objetivoCriativo: modoFinal ? objetivoFinal : '',
      });

      await Promise.all([
        salvarPersonagem(personagem),
        salvarCampanha(campanha),
      ]);

      registrarEvento('character_created', {
        universoId,
        desafio: Boolean(inicioCompartilhado?.desafio),
      });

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
        behavior="padding"
        keyboardVerticalOffset={alturaCabecalho}
      >
        <ScrollView
          contentContainerStyle={estilos.conteudo}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Rotulo tema={tema}>NOVO NAVEGANTE</Rotulo>
          <Text style={[estilos.titulo, { color: tema.texto }]}>
            {tr('Quem vai entrar na história?')}
          </Text>
          <Text style={[estilos.subtitulo, { color: tema.textoSecundario }]}>
            {tr(
              config.textos?.criacaoIntroducao ||
                'Você é alguém que acaba de entrar neste mundo. A história parte do universo escolhido e muda conforme suas ações e escolhas.',
            )}
          </Text>

          <Cartao tema={tema} style={estilos.bloco}>
            <Rotulo tema={tema}>PASSO 1 · IDENTIDADE</Rotulo>
            <TituloSecao tema={tema}>Nome do personagem</TituloSecao>
            <TextInput
              value={nome}
              onChangeText={valor => {
                setNome(valor);
                setErro(null);
              }}
              placeholder={tr('Ex.: Rina')}
              placeholderTextColor={tema.textoSecundario}
              maxLength={30}
              autoCapitalize="words"
              returnKeyType="done"
              style={[
                estilos.entrada,
                {
                  color: tema.texto,
                  borderColor: tema.borda,
                  backgroundColor: comAlfa(tema.acento || tema.primaria, 0.03),
                },
              ]}
            />
            <Text style={[estilos.contador, { color: tema.textoSecundario }]}>
              {nome.trim().length}/30 caracteres
            </Text>
          </Cartao>

          {inicioCompartilhado ? (
            <Cartao tema={tema} style={estilos.bloco}>
              <Rotulo tema={tema}>
                {inicioCompartilhado.desafio
                  ? 'DESAFIO DA SEMANA'
                  : 'INÍCIO COMPARTILHADO'}
              </Rotulo>
              <Text style={[estilos.inicioTitulo, { color: tema.texto }]}>
                {inicioCompartilhado.titulo}
              </Text>
              <Text
                style={[estilos.inicioTexto, { color: tema.textoSecundario }]}
              >
                {inicioCompartilhado.contexto}
              </Text>
              {inicioCompartilhado.modoCriativo ? (
                <Text style={[estilos.inicioObjetivo, { color: tema.acento || tema.primaria }]}>
                  Objetivo: {inicioCompartilhado.objetivoCriativo}
                </Text>
              ) : null}
              <Text style={[estilos.ajuda, { color: tema.textoSecundario }]}>
                {inicioCompartilhado.desafio
                  ? 'Todos começam do mesmo ponto nesta semana. O seu personagem e as suas escolhas fazem a diferença.'
                  : 'Você começa do mesmo ponto que outra pessoa; apenas o seu personagem é novo.'}
              </Text>
            </Cartao>
          ) : (
            <Cartao tema={tema} style={estilos.bloco}>
              <Rotulo tema={tema}>PASSO 2 · JORNADA</Rotulo>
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
                    placeholder={tr(
                      config.objetivosCriativos?.[0] ||
                        'Ex.: Conhecer o lendário herói',
                    )}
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
                        backgroundColor: comAlfa(tema.acento || tema.primaria, 0.03),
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

          <Cartao tema={tema} style={estilos.bloco}>
            <Rotulo tema={tema}>PASSO 3 · COMBATE</Rotulo>
            <TituloSecao tema={tema}>Estilo de luta</TituloSecao>
            <View style={estilos.gradeEstilos}>
              {config.estilosDeLuta.map(estilo => {
                const selecionado = estilo.id === estiloId;
                return (
                  <Pressable
                    key={estilo.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: selecionado }}
                    onPress={() => {
                      setEstiloId(estilo.id);
                      setErro(null);
                    }}
                    style={[
                      estilos.estiloCard,
                      {
                        borderColor: selecionado
                          ? (tema.acento || tema.primaria)
                          : tema.borda,
                        backgroundColor: selecionado
                          ? comAlfa(tema.acento || tema.primaria, 0.06)
                          : tema.superficie,
                      },
                    ]}
                  >
                    <View style={estilos.estiloCabecalho}>
                      <Text style={estilos.estiloIcone}>
                        {selecionado ? '✓' : '⚔️'}
                      </Text>
                      <Text
                        style={[
                          estilos.estiloAtributo,
                          {
                            color: selecionado
                              ? (tema.acento || tema.primaria)
                              : tema.textoSecundario,
                          },
                        ]}
                      >
                        {String(estilo.atributoPrincipal || '').toUpperCase()}
                      </Text>
                    </View>
                    <Text style={[estilos.nomeEstilo, { color: tema.texto }]}>
                      {estilo.nome}
                    </Text>
                    <Text
                      style={[estilos.armaCard, { color: tema.textoSecundario }]}
                    >
                      {estilo.armaInicial}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {estiloSelecionado ? (
              <View
                style={[
                  estilos.estiloDescricao,
                  {
                    backgroundColor: comAlfa(tema.acento || tema.primaria, 0.05),
                    borderColor: comAlfa(tema.acento || tema.primaria, 0.14),
                  },
                ]}
              >
                <Text
                  style={[
                    estilos.estiloDescricaoTexto,
                    { color: tema.textoSecundario },
                  ]}
                >
                  {estiloSelecionado.descricao}
                </Text>
              </View>
            ) : null}
          </Cartao>

          <Cartao tema={tema} style={estilos.bloco}>
            <View style={estilos.linhaTituloAtributos}>
              <View style={estilos.cabecalhoSecao}>
                <Rotulo tema={tema}>PASSO 4 · ATRIBUTOS</Rotulo>
                <TituloSecao tema={tema}>Atributos</TituloSecao>
              </View>
              <View
                style={[
                  estilos.pontos,
                  { backgroundColor: comAlfa(tema.acento || tema.primaria, 0.12) },
                ]}
              >
                <Text style={[estilos.textoPontos, { color: tema.acento || tema.primaria }]}>
                  {pontosRestantes} PONTOS
                </Text>
              </View>
            </View>
            <View style={estilos.listaAtributos}>
              {config.atributos.map(atributo => {
                const valor =
                  Number(atributos[atributo.chave]) ||
                  config.criacao.atributoMin;
                const principal =
                  estiloSelecionado?.atributoPrincipal === atributo.chave;
                return (
                  <View
                    key={atributo.chave}
                    style={[
                      estilos.atributo,
                      {
                        borderColor: principal
                          ? comAlfa(tema.acento || tema.primaria, 0.4)
                          : tema.borda,
                      },
                      principal && estilos.atributoPrincipal,
                    ]}
                  >
                    <View style={estilos.infoAtributo}>
                      <View style={estilos.atributoNomeLinha}>
                        <Text
                          style={[estilos.nomeAtributo, { color: tema.texto }]}
                        >
                          {atributo.nome}
                        </Text>
                        {principal ? (
                          <Text
                            style={[
                              estilos.principalTag,
                              { color: tema.dourado },
                            ]}
                          >
                            BASE
                          </Text>
                        ) : null}
                      </View>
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
                        disabled={valor <= config.criacao.atributoMin}
                        onPress={() => ajustarAtributo(atributo.chave, -1)}
                        style={[
                          estilos.botaoPasso,
                          {
                            borderColor: tema.borda,
                            backgroundColor: tema.superficie,
                          },
                          valor <= config.criacao.atributoMin &&
                            estilos.passoDesativado,
                        ]}
                      >
                        <Text
                          style={[estilos.textoPasso, { color: tema.acento || tema.primaria }]}
                        >
                          −
                        </Text>
                      </Pressable>
                      <View
                        style={[
                          estilos.valorCaixa,
                          {
                            borderColor: tema.borda,
                            backgroundColor: tema.superficie,
                          },
                        ]}
                      >
                        <Text
                          style={[estilos.valorAtributo, { color: tema.texto }]}
                        >
                          {valor}
                        </Text>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Aumentar ${atributo.nome}`}
                        disabled={
                          valor >= config.criacao.atributoMax ||
                          pontosRestantes <= 0
                        }
                        onPress={() => ajustarAtributo(atributo.chave, 1)}
                        style={[
                          estilos.botaoPasso,
                          {
                            borderColor: tema.borda,
                            backgroundColor: tema.superficie,
                          },
                          (valor >= config.criacao.atributoMax ||
                            pontosRestantes <= 0) &&
                            estilos.passoDesativado,
                        ]}
                      >
                        <Text
                          style={[estilos.textoPasso, { color: tema.acento || tema.primaria }]}
                        >
                          +
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
            <View
              style={[
                estilos.vidaInicialBox,
                {
                  backgroundColor: comAlfa(tema.dourado, 0.12),
                  borderColor: comAlfa(tema.dourado, 0.38),
                },
              ]}
            >
              <View>
                <Text
                  style={[
                    estilos.vidaInicialRotulo,
                    { color: tema.textoSecundario },
                  ]}
                >
                  VIDA INICIAL
                </Text>
                <Text
                  style={[estilos.vidaInicialTexto, { color: tema.texto }]}
                >
                  Vida inicial: {vidaInicial}
                </Text>
              </View>
              <Text
                style={[estilos.vidaInicialNumero, { color: tema.acento || tema.primaria }]}
              >
                {vidaInicial}
              </Text>
            </View>
            <Text style={[estilos.ajuda, { color: tema.textoSecundario }]}>
              Cada ponto em Resistência aumenta a vida; os demais atributos
              mudam testes e combate.
            </Text>
          </Cartao>

          <Cartao tema={tema} style={estilos.bloco}>
            <View style={estilos.linhaTituloAtributos}>
              <View style={estilos.cabecalhoSecao}>
                <Rotulo tema={tema}>PASSO 5 · DESTINO</Rotulo>
                <TituloSecao tema={tema}>
                  {inicioCompartilhado
                    ? 'Poderes do início'
                    : 'Poderes de nascimento'}
                </TituloSecao>
              </View>
              {!inicioCompartilhado ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={tr('Rolar outro destino')}
                  onPress={() => rolarDestino()}
                  hitSlop={8}
                  style={[
                    estilos.botaoRolar,
                    {
                      borderColor: comAlfa(tema.acento || tema.primaria, 0.25),
                      backgroundColor: comAlfa(tema.acento || tema.primaria, 0.05),
                    },
                  ]}
                >
                  <Text style={[estilos.rolar, { color: tema.acento || tema.primaria }]}>
                    🎲 Rolar outro
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {poderesExibidos ? (
              <View style={estilos.poderesLista}>
                {origemNome ? (
                  <View
                    style={[
                      estilos.poderTile,
                      estilos.poderTileFull,
                      {
                        backgroundColor: comAlfa(tema.dourado, 0.08),
                        borderColor: comAlfa(tema.dourado, 0.3),
                      },
                    ]}
                  >
                    <Text style={estilos.poderEmoji}>🧬</Text>
                    <View style={estilos.poderTileInfo}>
                      <Text
                        style={[
                          estilos.poderRotulo,
                          { color: tema.textoSecundario },
                        ]}
                      >
                        {tr('Origem de nascimento').toUpperCase()}
                      </Text>
                      <Text
                        style={[estilos.poderValor, { color: tema.texto }]}
                      >
                        {tr(origemNome)}
                      </Text>
                      {origemDescricao ? (
                        <Text
                          style={[
                            estilos.poderDetalhe,
                            { color: tema.textoSecundario },
                          ]}
                        >
                          {tr(origemDescricao)}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                ) : null}

                <View
                  style={[
                    estilos.poderTile,
                    estilos.poderTileFull,
                    {
                      backgroundColor: comAlfa(tema.acento || tema.primaria, 0.05),
                      borderColor: comAlfa(tema.acento || tema.primaria, 0.16),
                    },
                  ]}
                >
                  <Text style={estilos.poderEmoji}>🍈</Text>
                  <View style={estilos.poderTileInfo}>
                    <Text
                      style={[
                        estilos.poderRotulo,
                        { color: tema.textoSecundario },
                      ]}
                    >
                      {tr(termos.fruta).toUpperCase()}
                    </Text>
                    <Text style={[estilos.poderValor, { color: tema.texto }]}>
                      {fruta?.nome || 'Nenhuma'}
                    </Text>
                    {fruta?.tipo ? (
                      <Text
                        style={[
                          estilos.poderDetalhe,
                          { color: tema.textoSecundario },
                        ]}
                      >
                        {fruta.tipo}
                      </Text>
                    ) : null}
                  </View>
                </View>

                {tracosExibidos.length ? (
                  <View
                    style={[
                      estilos.poderTile,
                      estilos.poderTileFull,
                      {
                        backgroundColor: comAlfa(tema.secundaria, 0.08),
                        borderColor: comAlfa(tema.secundaria, 0.28),
                      },
                    ]}
                  >
                    <Text style={estilos.poderEmoji}>👁️</Text>
                    <View style={estilos.poderTileInfo}>
                      <Text
                        style={[
                          estilos.poderRotulo,
                          { color: tema.textoSecundario },
                        ]}
                      >
                        {tr('Traços raros').toUpperCase()}
                      </Text>
                      {tracosExibidos.map(traco => (
                        <View key={traco.id}>
                          <Text
                            style={[estilos.poderValor, { color: tema.texto }]}
                          >
                            {tr(traco.nome)}
                          </Text>
                          {traco.descricao ? (
                            <Text
                              style={[
                                estilos.poderDetalhe,
                                { color: tema.textoSecundario },
                              ]}
                            >
                              {tr(traco.descricao)}
                            </Text>
                          ) : null}
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}

                <View style={estilos.poderLinhaTiles}>
                  <View
                    style={[
                      estilos.poderTile,
                      estilos.poderTileMetade,
                      {
                        backgroundColor: comAlfa(tema.secundaria, 0.07),
                        borderColor: comAlfa(tema.secundaria, 0.22),
                      },
                    ]}
                  >
                    <Text style={estilos.poderEmoji}>🥋</Text>
                    <Text
                      style={[
                        estilos.poderRotulo,
                        { color: tema.textoSecundario },
                      ]}
                    >
                      {tr(termos.haki).toUpperCase()}
                    </Text>
                    <Text style={[estilos.poderValor, { color: tema.texto }]}>
                      {podeUsarEnergia
                        ? descreverHaki(
                            poderesExibidos.haki,
                            universo?.knowledge,
                            termos.hakiTipos,
                          )
                        : tr(termos.semEnergia)}
                    </Text>
                  </View>

                  <View
                    style={[
                      estilos.poderTile,
                      estilos.poderTileMetade,
                      {
                        backgroundColor: comAlfa(tema.dourado, 0.08),
                        borderColor: comAlfa(tema.dourado, 0.3),
                      },
                    ]}
                  >
                    <Text style={estilos.poderEmoji}>⚔️</Text>
                    <Text
                      style={[
                        estilos.poderRotulo,
                        { color: tema.textoSecundario },
                      ]}
                    >
                      {tr(termos.arma).toUpperCase()}
                    </Text>
                    <Text style={[estilos.poderValor, { color: tema.texto }]}>
                      {poderesExibidos.arma || 'Nenhuma'}
                    </Text>
                  </View>
                </View>

                <Text style={[estilos.ajuda, { color: tema.textoSecundario }]}>
                  {tr(
                    config.textos?.poderesAjuda ||
                      'Poderes são opcionais: você pode nascer sem nenhum e conquistá-los durante a história. Cada universo tem suas próprias regras de poder.',
                  )}
                </Text>
              </View>
            ) : (
              <Text style={[estilos.ajuda, { color: tema.textoSecundario }]}>
                Ajuste os atributos e role o destino para ver os poderes de
                nascimento.
              </Text>
            )}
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

          {!inicioCompartilhado ? (
            <Botao
              titulo="🎲 Sortear personagem completo"
              tema={tema}
              tipo="secundario"
              onPress={sortearPersonagem}
              desabilitado={salvando}
              style={estilos.botaoSortear}
            />
          ) : null}

          <Botao
            titulo={salvando ? 'Salvando personagem...' : 'Criar personagem'}
            tema={tema}
            tipo="destaque"
            onPress={criar}
            desabilitado={
              salvando ||
              nome.trim().length < 2 ||
              pontosRestantes < 0 ||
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
  gradeEstilos: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: ESPACO.sm,
    marginTop: ESPACO.md,
  },
  estiloCard: {
    width: '48%',
    flexGrow: 1,
    borderWidth: 1.5,
    borderRadius: RAIO.md,
    padding: ESPACO.md,
    minHeight: 104,
  },
  estiloCabecalho: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  estiloIcone: {
    fontSize: 15,
  },
  estiloAtributo: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  nomeEstilo: {
    fontSize: FONTE.corpo,
    fontWeight: '800',
    marginTop: ESPACO.xs,
    lineHeight: 19,
  },
  armaCard: {
    fontSize: 11,
    marginTop: 4,
  },
  estiloDescricao: {
    marginTop: ESPACO.md,
    borderWidth: 1,
    borderRadius: RAIO.md,
    padding: ESPACO.md,
  },
  estiloDescricaoTexto: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
  },
  cabecalhoSecao: {
    flex: 1,
  },
  botaoRolar: {
    borderWidth: 1,
    borderRadius: RAIO.pilula,
    paddingHorizontal: ESPACO.md,
    paddingVertical: 6,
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
  atributoPrincipal: {
    backgroundColor: 'rgba(11, 60, 86, 0.04)',
  },
  atributoNomeLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.xs,
  },
  principalTag: {
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.8,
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
    width: 36,
    height: 36,
    borderWidth: 1,
    borderRadius: 18,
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
  valorCaixa: {
    width: 40,
    height: 36,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  valorAtributo: {
    textAlign: 'center',
    fontSize: FONTE.media,
    fontWeight: '900',
  },
  vidaInicialBox: {
    marginTop: ESPACO.md,
    borderWidth: 1,
    borderRadius: RAIO.md,
    paddingVertical: ESPACO.md,
    paddingHorizontal: ESPACO.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  vidaInicialRotulo: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
  },
  vidaInicialTexto: {
    fontSize: FONTE.pequena,
    fontWeight: '700',
    marginTop: 2,
  },
  vidaInicialNumero: {
    fontSize: 28,
    fontWeight: '900',
  },
  rolar: {
    fontSize: 11,
    fontWeight: '800',
  },
  poderesLista: {
    marginTop: ESPACO.md,
    gap: ESPACO.sm,
  },
  poderTile: {
    borderWidth: 1,
    borderRadius: RAIO.md,
    padding: ESPACO.md,
  },
  poderTileFull: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.md,
  },
  poderLinhaTiles: {
    flexDirection: 'row',
    gap: ESPACO.sm,
  },
  poderTileMetade: {
    flex: 1,
  },
  poderTileInfo: {
    flex: 1,
  },
  poderEmoji: {
    fontSize: 22,
  },
  poderRotulo: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
  poderValor: {
    fontSize: FONTE.corpo,
    fontWeight: '800',
    lineHeight: 20,
    marginTop: 2,
  },
  poderDetalhe: {
    fontSize: FONTE.pequena,
    lineHeight: 18,
    marginTop: 1,
  },
  botaoSortear: {
    marginTop: ESPACO.lg,
  },
  botaoCriar: {
    marginTop: ESPACO.md,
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
  rodape: {
    fontSize: FONTE.pequena,
    textAlign: 'center',
    marginTop: ESPACO.md,
    lineHeight: 18,
  },
});
