import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useGame } from '../navigation/GameContext';
import { removerPersonagem } from '../services/gameStorage';
import { removerEpilogoPendente } from '../services/firebaseSync';
import { removerMundo } from '../services/worldStorage';
import {
  BarraVida,
  Botao,
  Cartao,
  Etiqueta,
  Rotulo,
  TituloSecao,
} from '../ui/components';
import { ESPACO, FONTE, RAIO, comAlfa } from '../ui/tema';

function TelaStatus({ tema, children }) {
  return (
    <SafeAreaView
      style={[estilos.tela, { backgroundColor: tema.fundo }]}
      edges={['left', 'right']}
    >
      <View style={estilos.centro}>{children}</View>
    </SafeAreaView>
  );
}

export default function HistoriaScreen({ navigation }) {
  const {
    universoId,
    universo,
    tema,
    carregando,
    erroCarga,
    personagem,
    campanha,
    mundo,
    pensando,
    erroTurno,
    preparandoAbertura,
    modeloAtual,
    modeloResposta,
    executarTurno,
    limparErro,
  } = useGame();

  const [entrada, setEntrada] = useState('');
  const [campoAcaoAberto, setCampoAcaoAberto] = useState(false);
  const [reiniciando, setReiniciando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [itensModalAberto, setItensModalAberto] = useState(false);
  const scrollRef = useRef(null);
  const respostaEmAndamento = pensando || preparandoAbertura;

  useEffect(() => {
    if (!respostaEmAndamento) {
      setSegundos(0);
      return undefined;
    }

    const inicio = Date.now();
    setSegundos(0);
    const id = setInterval(() => {
      setSegundos(Math.floor((Date.now() - inicio) / 1000));
    }, 250);

    return () => clearInterval(id);
  }, [respostaEmAndamento]);

  const localId = mundo?.jogador?.localAtual || campanha?.localAtual;
  const local = universo?.locais?.find(item => item.id === localId);
  const ilha = universo?.knowledge?.getIsland?.(localId);
  const nomeLocal = ilha?.nome || local?.nome || 'Em alto-mar';
  const turnoAtual = campanha?.memoria?.totalTurnos || 0;
  const escolhasSugeridas = (campanha?.escolhasAtuais || []).slice(0, 3);
  const frutaId = mundo?.jogador?.fruta;
  const fruta = frutaId ? universo?.knowledge?.getFruta?.(frutaId) : null;
  const inventario = Array.isArray(personagem?.inventario)
    ? personagem.inventario
    : [];
  const itensResumo = inventario.length
    ? `${inventario.slice(0, 4).join(' · ')}${
        inventario.length > 4
          ? ` · +${inventario.length - 4}`
          : ''
      }`
    : 'Nenhum item';

  useEffect(() => {
    const id = setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 120);
    return () => clearTimeout(id);
  }, [campanha?.narrativaAtual, pensando]);

  async function enviar(acao) {
    const texto = String(acao || '').trim();
    if (!texto || pensando) {
      return;
    }

    const resultado = await executarTurno(texto);
    if (resultado?.ok) {
      setEntrada('');
      setCampoAcaoAberto(false);
    }
  }

  async function comecarNovaHistoria() {
    if (!personagem?.id || reiniciando) {
      return;
    }

    setReiniciando(true);

    try {
      await removerPersonagem(personagem.id);
      await removerMundo(universoId, personagem.id);
      await removerEpilogoPendente(universoId);
      const pai = navigation.getParent?.();
      if (pai?.replace) {
        pai.replace('Criacao', { universoId });
      } else {
        navigation.navigate('Criacao', { universoId });
      }
    } catch {
      setReiniciando(false);
      Alert.alert(
        'Não foi possível começar outra história',
        'Os dados da aventura anterior não puderam ser removidos. Tente novamente.',
      );
    }
  }

  if (carregando) {
    return (
      <TelaStatus tema={tema}>
        <ActivityIndicator size="large" color={tema.primaria} />
        <Text style={[estilos.statusTitulo, { color: tema.texto }]}>
          {preparandoAbertura
            ? 'Tecendo o prólogo'
            : 'Abrindo o diário de bordo'}
        </Text>
        <Text style={[estilos.statusTexto, { color: tema.textoSecundario }]}>
          {preparandoAbertura
            ? 'Lendo a base do mundo, os personagens e o ponto da história para abrir a primeira cena...'
            : 'Carregando personagem e campanha...'}
        </Text>
        {preparandoAbertura ? (
          <>
            <Text
              style={[estilos.statusTexto, { color: tema.textoSecundario }]}
            >
              A primeira cena usa a base completa. Isso pode levar alguns
              segundos.
            </Text>
            <Text style={[estilos.statusTempo, { color: tema.primaria }]}>
              {segundos}s · Modelo: {modeloAtual || 'consultando...'}
            </Text>
          </>
        ) : null}
      </TelaStatus>
    );
  }

  if (erroCarga || !personagem || !campanha) {
    return (
      <TelaStatus tema={tema}>
        <Text style={estilos.statusEmoji}>🧭</Text>
        <Text style={[estilos.statusTitulo, { color: tema.texto }]}>
          Não foi possível abrir a história
        </Text>
        <Text style={[estilos.statusTexto, { color: tema.textoSecundario }]}>
          {erroCarga || 'A campanha ainda não está pronta.'}
        </Text>
        <Botao
          titulo="Voltar ao universo"
          tema={tema}
          onPress={() => navigation.goBack()}
          style={estilos.botaoStatus}
        />
      </TelaStatus>
    );
  }

  if (campanha.epilogo) {
    return (
      <SafeAreaView
        style={[estilos.tela, { backgroundColor: tema.fundo }]}
        edges={['left', 'right']}
      >
        <ScrollView
          contentContainerStyle={estilos.conteudo}
          showsVerticalScrollIndicator={false}
        >
          <View style={estilos.cabecalho}>
            <View style={estilos.cabecalhoInfo}>
              <Rotulo tema={tema}>FIM DA JORNADA</Rotulo>
              <Text style={[estilos.local, { color: tema.texto }]}>
                {personagem.nome}
              </Text>
            </View>
            <Etiqueta
              texto="EPÍLOGO"
              cor={tema.primaria}
              fundo={comAlfa(tema.primaria, 0.1)}
            />
          </View>

          <Cartao tema={tema} style={estilos.narrativa}>
            <Text style={[estilos.textoNarrativa, { color: tema.texto }]}>
              {campanha.epilogo}
            </Text>
            <View style={[estilos.assinatura, { borderTopColor: tema.borda }]}>
              <Text
                style={[
                  estilos.assinaturaTexto,
                  { color: tema.textoSecundario },
                ]}
              >
                A jornada deste personagem terminou. O mar de One Piece continua.
              </Text>
            </View>
          </Cartao>

          <Botao
            titulo={
              reiniciando ? 'Preparando nova história...' : 'Começar nova história'
            }
            tema={tema}
            tipo="destaque"
            onPress={comecarNovaHistoria}
            desabilitado={reiniciando}
            style={estilos.botaoStatus}
          />
        </ScrollView>
      </SafeAreaView>
    );
  }

  const config = universo.config;
  const textos = config.textos || {};

  return (
    <SafeAreaView
      style={[estilos.tela, { backgroundColor: tema.fundo }]}
      edges={['left', 'right']}
    >
      <KeyboardAvoidingView
        style={estilos.tela}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scrollRef}
          style={estilos.rolagem}
          contentContainerStyle={estilos.conteudo}
          stickyHeaderIndices={[1]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={estilos.cabecalho}>
            <View style={estilos.cabecalhoInfo}>
              <Rotulo tema={tema}>
                {turnoAtual === 0
                  ? textos.narrativaInicialTitulo || 'Prólogo'
                  : `TURNO ${turnoAtual}`}
              </Rotulo>
              <Text style={[estilos.local, { color: tema.texto }]}>
                {nomeLocal}
              </Text>
            </View>
            <Etiqueta
              texto={personagem.nome}
              cor={tema.primaria}
              fundo={comAlfa(tema.primaria, 0.1)}
            />
          </View>

          <View
            style={[
              estilos.statusPersonagem,
              {
                backgroundColor: tema.superficie,
                borderColor: tema.borda,
              },
            ]}
          >
            <View style={estilos.statusVidaLinha}>
              <View style={estilos.statusVidaInfo}>
                <Rotulo tema={tema}>VIDA</Rotulo>
                <Text
                  style={[estilos.statusVidaValor, { color: tema.texto }]}
                >
                  {personagem.vida}
                  <Text
                    style={[
                      estilos.statusVidaMaxima,
                      { color: tema.textoSecundario },
                    ]}
                  >
                    {' '}
                    / {personagem.vidaMaxima}
                  </Text>
                </Text>
              </View>
              <View style={estilos.statusFruta}>
                <Rotulo tema={tema}>AKUMA NO MI</Rotulo>
                <Text
                  numberOfLines={1}
                  style={[estilos.statusFrutaNome, { color: tema.texto }]}
                >
                  {fruta?.nome || 'Nenhuma'}
                </Text>
              </View>
            </View>

            <BarraVida
              vida={personagem.vida}
              vidaMaxima={personagem.vidaMaxima}
              tema={tema}
              altura={8}
            />

            <View style={estilos.statusItens}>
              <View style={estilos.statusItensCabecalho}>
                <Text
                  style={[
                    estilos.statusItensRotulo,
                    { color: tema.textoSecundario },
                  ]}
                >
                  ITENS ({inventario.length})
                </Text>
                {inventario.length > 3 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Ver inventário completo"
                    onPress={() => setItensModalAberto(true)}
                    hitSlop={8}
                  >
                    <Text
                      style={[
                        estilos.statusItensAbrir,
                        { color: tema.primaria },
                      ]}
                    >
                      Ver todos
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              <Pressable
                accessibilityRole={inventario.length ? 'button' : undefined}
                accessibilityLabel={
                  inventario.length
                    ? 'Abrir inventário completo'
                    : undefined
                }
                disabled={!inventario.length}
                onPress={() => {
                  if (inventario.length) {
                    setItensModalAberto(true);
                  }
                }}
              >
                <Text
                  numberOfLines={2}
                  style={[estilos.statusItensLista, { color: tema.texto }]}
                >
                  {itensResumo}
                </Text>
              </Pressable>
            </View>
          </View>

          <Cartao tema={tema} style={estilos.narrativa}>
            <Text style={[estilos.textoNarrativa, { color: tema.texto }]}>
              {campanha.narrativaAtual}
            </Text>
            <View style={[estilos.assinatura, { borderTopColor: tema.borda }]}>
              <Text
                style={[
                  estilos.assinaturaTexto,
                  { color: tema.textoSecundario },
                ]}
              >
                Narrado pela IA · {config.nome}
                {modeloResposta ? ` · ${modeloResposta}` : ''}
              </Text>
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

          {pensando ? (
            <View
              style={[
                estilos.pensando,
                {
                  backgroundColor: comAlfa(tema.primaria, 0.06),
                  borderColor: comAlfa(tema.primaria, 0.18),
                },
              ]}
            >
              <ActivityIndicator color={tema.primaria} />
              <View style={estilos.pensandoInfo}>
                <Text
                  style={[estilos.pensandoTexto, { color: tema.primaria }]}
                >
                  O narrador está tecendo a próxima cena...
                </Text>
                <Text
                  style={[
                    estilos.pensandoDetalhe,
                    { color: tema.textoSecundario },
                  ]}
                >
                  {segundos}s · Modelo: {modeloAtual || 'consultando...'}
                </Text>
              </View>
            </View>
          ) : null}

          <View style={estilos.escolhas}>
            <TituloSecao tema={tema}>
              {textos.escolhasTitulo || 'O que você faz?'}
            </TituloSecao>
            {escolhasSugeridas.map((escolha, indice) => (
              <Botao
                key={`${indice}-${escolha}`}
                titulo={escolha}
                tema={tema}
                tipo="secundario"
                onPress={() => enviar(escolha)}
                desabilitado={pensando}
                style={estilos.botaoEscolha}
                textoStyle={estilos.textoEscolha}
              />
            ))}
            <Botao
              titulo="Fazer outra coisa…"
              tema={tema}
              tipo="fantasma"
              onPress={() => setCampoAcaoAberto(true)}
              desabilitado={pensando}
              style={estilos.botaoEscolha}
              textoStyle={estilos.textoEscolha}
            />
          </View>
        </ScrollView>

        {campoAcaoAberto ? (
          <View
            style={[
              estilos.areaAcao,
              {
                backgroundColor: tema.superficie,
                borderTopColor: tema.borda,
              },
            ]}
          >
            <View style={estilos.tituloAcao}>
              <TituloSecao tema={tema}>
                {textos.acaoLivreTitulo || 'Ação livre'}
              </TituloSecao>
              <Text style={[estilos.contador, { color: tema.textoSecundario }]}>
                {entrada.length}/300
              </Text>
            </View>
            <View style={estilos.linhaEntrada}>
              <TextInput
                value={entrada}
                onChangeText={valor => {
                  setEntrada(valor);
                  if (erroTurno) {
                    limparErro();
                  }
                }}
                placeholder={textos.placeholderAcao || 'Descreva sua ação...'}
                placeholderTextColor={tema.textoSecundario}
                multiline
                maxLength={300}
                autoFocus
                style={[
                  estilos.entrada,
                  {
                    color: tema.texto,
                    borderColor: tema.borda,
                    backgroundColor: comAlfa(tema.primaria, 0.03),
                  },
                ]}
              />
              <Botao
                titulo={pensando ? '...' : 'Enviar'}
                tema={tema}
                onPress={() => enviar(entrada)}
                desabilitado={pensando || entrada.trim().length === 0}
                style={estilos.botaoEnviar}
                textoStyle={estilos.textoEnviar}
              />
            </View>
            <Text style={[estilos.dica, { color: tema.textoSecundario }]}>
              {textos.dica || 'Suas escolhas mudam a maré.'}
            </Text>
          </View>
        ) : null}
      </KeyboardAvoidingView>

      <Modal
        visible={itensModalAberto}
        transparent
        animationType="slide"
        onRequestClose={() => setItensModalAberto(false)}
      >
        <View style={estilos.modalFundo}>
          <View
            style={[
              estilos.modalCartao,
              { backgroundColor: tema.superficie },
            ]}
          >
            <View style={estilos.modalCabecalho}>
              <View style={estilos.modalCabecalhoInfo}>
                <Rotulo tema={tema}>INVENTÁRIO</Rotulo>
                <Text style={[estilos.modalTitulo, { color: tema.texto }]}>
                  Itens de {personagem.nome}
                </Text>
                <Text
                  style={[
                    estilos.modalContagem,
                    { color: tema.textoSecundario },
                  ]}
                >
                  {inventario.length} itens
                  {fruta ? ' · 1 Akuma no Mi' : ''}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Fechar inventário"
                onPress={() => setItensModalAberto(false)}
                hitSlop={10}
              >
                <Text
                  style={[estilos.modalFechar, { color: tema.primaria }]}
                >
                  Fechar
                </Text>
              </Pressable>
            </View>

            <ScrollView
              style={estilos.modalLista}
              showsVerticalScrollIndicator={false}
            >
              {fruta ? (
                <View
                  style={[
                    estilos.modalItem,
                    {
                      borderColor: tema.borda,
                      backgroundColor: comAlfa(tema.primaria, 0.06),
                    },
                  ]}
                >
                  <Text style={estilos.modalItemEmoji}>🍎</Text>
                  <View style={estilos.modalItemInfo}>
                    <Text
                      style={[estilos.modalItemNome, { color: tema.primaria }]}
                    >
                      Akuma no Mi
                    </Text>
                    <Text
                      style={[estilos.modalItemDetalhe, { color: tema.texto }]}
                    >
                      {fruta.nome}
                    </Text>
                  </View>
                </View>
              ) : null}

              {inventario.length ? (
                inventario.map((item, indice) => (
                  <View
                    key={`${item}-${indice}`}
                    style={[estilos.modalItem, { borderColor: tema.borda }]}
                  >
                    <Text
                      style={[
                        estilos.modalItemIndice,
                        { color: tema.textoSecundario },
                      ]}
                    >
                      {indice + 1}
                    </Text>
                    <Text
                      style={[estilos.modalItemDetalhe, { color: tema.texto }]}
                    >
                      {item}
                    </Text>
                  </View>
                ))
              ) : !fruta ? (
                <Text
                  style={[estilos.modalVazio, { color: tema.textoSecundario }]}
                >
                  Nenhum item no inventário.
                </Text>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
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
  statusEmoji: {
    fontSize: 36,
    marginBottom: ESPACO.sm,
  },
  statusTitulo: {
    fontSize: FONTE.titulo,
    fontWeight: '900',
    textAlign: 'center',
    marginTop: ESPACO.md,
  },
  statusTexto: {
    fontSize: FONTE.corpo,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: ESPACO.sm,
    maxWidth: 320,
  },
  statusTempo: {
    fontSize: FONTE.pequena,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: ESPACO.md,
  },
  botaoStatus: {
    marginTop: ESPACO.xl,
    minWidth: 220,
  },
  rolagem: {
    flex: 1,
  },
  conteudo: {
    padding: ESPACO.lg,
    paddingBottom: ESPACO.xl,
  },
  cabecalho: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ESPACO.md,
    marginBottom: ESPACO.md,
  },
  statusPersonagem: {
    borderWidth: 1,
    borderRadius: RAIO.md,
    padding: ESPACO.md,
    marginBottom: ESPACO.md,
    gap: ESPACO.sm,
  },
  statusVidaLinha: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: ESPACO.md,
  },
  statusVidaInfo: {
    flex: 1,
  },
  statusVidaValor: {
    fontSize: FONTE.media,
    fontWeight: '900',
    marginTop: 2,
  },
  statusVidaMaxima: {
    fontSize: FONTE.pequena,
    fontWeight: '600',
  },
  statusFruta: {
    flex: 1,
    alignItems: 'flex-end',
  },
  statusFrutaNome: {
    fontSize: FONTE.pequena,
    fontWeight: '700',
    marginTop: 2,
    textAlign: 'right',
  },
  statusItens: {
    marginTop: ESPACO.xs,
  },
  statusItensCabecalho: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ESPACO.sm,
  },
  statusItensRotulo: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  statusItensAbrir: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  statusItensLista: {
    fontSize: FONTE.pequena,
    lineHeight: 18,
    marginTop: 2,
  },
  modalFundo: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    padding: ESPACO.lg,
  },
  modalCartao: {
    borderRadius: RAIO.md,
    padding: ESPACO.lg,
    maxHeight: '80%',
  },
  modalCabecalho: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: ESPACO.md,
  },
  modalCabecalhoInfo: {
    flex: 1,
  },
  modalTitulo: {
    fontSize: FONTE.media,
    fontWeight: '900',
    marginTop: 2,
  },
  modalContagem: {
    fontSize: FONTE.pequena,
    marginTop: 2,
  },
  modalFechar: {
    fontSize: FONTE.pequena,
    fontWeight: '800',
  },
  modalLista: {
    marginTop: ESPACO.md,
  },
  modalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.sm,
    paddingVertical: ESPACO.sm,
    borderBottomWidth: 1,
  },
  modalItemEmoji: {
    width: 26,
    fontSize: 18,
    textAlign: 'center',
  },
  modalItemIndice: {
    width: 26,
    fontSize: FONTE.pequena,
    fontWeight: '800',
    textAlign: 'center',
  },
  modalItemInfo: {
    flex: 1,
  },
  modalItemNome: {
    fontSize: FONTE.pequena,
    fontWeight: '800',
  },
  modalItemDetalhe: {
    flex: 1,
    fontSize: FONTE.corpo,
    lineHeight: 20,
  },
  modalVazio: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: ESPACO.lg,
  },
  cabecalhoInfo: {
    flex: 1,
  },
  local: {
    fontSize: FONTE.media,
    fontWeight: '900',
    marginTop: 2,
  },
  narrativa: {
    padding: ESPACO.xl,
  },
  textoNarrativa: {
    fontSize: FONTE.corpo + 1,
    lineHeight: 25,
  },
  assinatura: {
    borderTopWidth: 1,
    marginTop: ESPACO.lg,
    paddingTop: ESPACO.sm,
  },
  assinaturaTexto: {
    fontSize: 10,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  erro: {
    borderWidth: 1,
    borderRadius: RAIO.md,
    padding: ESPACO.md,
    marginTop: ESPACO.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.sm,
  },
  erroTexto: {
    flex: 1,
    fontSize: FONTE.pequena,
    lineHeight: 18,
    fontWeight: '600',
  },
  erroFechar: {
    fontSize: FONTE.pequena,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  pensando: {
    borderWidth: 1,
    borderRadius: RAIO.md,
    padding: ESPACO.md,
    marginTop: ESPACO.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.sm,
  },
  pensandoInfo: {
    flex: 1,
  },
  pensandoTexto: {
    fontSize: FONTE.pequena,
    fontWeight: '700',
  },
  pensandoDetalhe: {
    fontSize: 11,
    marginTop: 3,
  },
  escolhas: {
    marginTop: ESPACO.xl,
    gap: ESPACO.sm,
  },
  botaoEscolha: {
    alignItems: 'flex-start',
    borderRadius: RAIO.md,
    minHeight: 50,
    paddingHorizontal: ESPACO.lg,
  },
  textoEscolha: {
    textAlign: 'left',
    fontWeight: '600',
    fontSize: FONTE.corpo,
    lineHeight: 20,
  },
  areaAcao: {
    borderTopWidth: 1,
    paddingHorizontal: ESPACO.lg,
    paddingTop: ESPACO.md,
    paddingBottom: ESPACO.md,
  },
  tituloAcao: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  contador: {
    fontSize: 10,
  },
  linhaEntrada: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: ESPACO.sm,
    marginTop: ESPACO.sm,
  },
  entrada: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RAIO.md,
    minHeight: 48,
    maxHeight: 100,
    paddingHorizontal: ESPACO.md,
    paddingTop: ESPACO.sm + 2,
    paddingBottom: ESPACO.sm + 2,
    fontSize: FONTE.corpo,
    textAlignVertical: 'top',
  },
  botaoEnviar: {
    minHeight: 48,
    paddingHorizontal: ESPACO.lg,
    paddingVertical: ESPACO.sm,
  },
  textoEnviar: {
    fontSize: FONTE.corpo,
  },
  dica: {
    fontSize: 10,
    lineHeight: 14,
    marginTop: ESPACO.sm,
    fontStyle: 'italic',
  },
});
