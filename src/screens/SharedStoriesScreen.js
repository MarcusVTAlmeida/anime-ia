import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import Text from '../ui/Texto';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useGame } from '../navigation/GameContext';
import { useIdioma } from '../i18n';
import {
  aceitarTermosUgc,
  bloquearAutor,
  criarRegistroInicio,
  denunciarInicio,
  idsDenunciados,
  listarIniciosCompartilhados,
  publicarInicioCompartilhado,
  termosUgcAceitos,
} from '../services/sharedStarts';
import { obterUsuarioFirebase } from '../services/firebase';
import { Botao, Cartao, Etiqueta, Rotulo, TituloSecao } from '../ui/components';
import { ESPACO, FONTE, RAIO, comAlfa } from '../ui/tema';

const MOTIVOS_DENUNCIA = [
  'Conteúdo impróprio',
  'Discurso de ódio',
  'Spam ou golpe',
  'Dados pessoais expostos',
  'Outro',
];

function dataCurta(valor) {
  try {
    return new Date(valor).toLocaleDateString('pt-BR');
  } catch {
    return '';
  }
}

function chaveInicio(item) {
  return item.id;
}

export default function SharedStoriesScreen({ navigation }) {
  const { universo, tema, campanha, personagem } = useGame();
  const { traduzir: tr } = useIdioma();
  const [inicios, setInicios] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [publicando, setPublicando] = useState(false);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState(false);
  const [denunciaItem, setDenunciaItem] = useState(null);
  const [motivo, setMotivo] = useState('');
  const [detalheDenuncia, setDetalheDenuncia] = useState('');
  const [denunciando, setDenunciando] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const [lista, ocultos] = await Promise.all([
        listarIniciosCompartilhados(universo?.config?.id),
        idsDenunciados(),
      ]);
      setInicios(lista.filter(item => !ocultos.has(item.id)));
    } finally {
      setCarregando(false);
    }
  }, [universo]);

  useFocusEffect(
    useCallback(() => {
      carregar();
    }, [carregar]),
  );

  async function publicar() {
    if (publicando) {
      return;
    }

    if (!(await termosUgcAceitos())) {
      Alert.alert(
        'Termos de publicação',
        'Ao publicar, você concorda em não enviar conteúdo ofensivo, ilegal, sexual, de ódio, spam ou dados pessoais de terceiros. A moderação pode remover conteúdos e bloquear contas.',
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Aceito e publicar',
            onPress: async () => {
              await aceitarTermosUgc();
              publicar();
            },
          },
        ],
      );
      return;
    }

    const registro = criarRegistroInicio({
      universo,
      personagem,
      campanha,
    });

    if (!registro) {
      setErro(true);
      setMensagem('Abra uma campanha para publicar o início dela.');
      return;
    }

    setPublicando(true);
    setErro(false);

    try {
      const resultado = await publicarInicioCompartilhado(registro);
      setMensagem(
        resultado.remoto
          ? 'Início publicado para todos os jogadores.'
          : 'Início salvo neste dispositivo. Para compartilhar com todos, entre na conta e habilite o Firestore.',
      );
      await carregar();
    } catch {
      setErro(true);
      setMensagem('Não foi possível publicar este início agora.');
    } finally {
      setPublicando(false);
    }
  }

  function comecar(item) {
    const params = {
      universoId: universo?.config?.id,
      inicioCompartilhado: item,
    };
    const pai = navigation?.getParent?.();
    if (pai?.navigate) {
      pai.navigate('Criacao', params);
      return;
    }
    navigation?.navigate?.('Criacao', params);
  }

  async function bloquearAutorDoInicio(item) {
    if (!item?.ownerId) {
      return;
    }
    await bloquearAutor(item.ownerId);
    setInicios(atual => atual.filter(outro => outro.ownerId !== item.ownerId));
    setErro(false);
    setMensagem('Autor bloqueado. Os inícios dele ficam ocultos neste aparelho.');
  }

  function abrirDenuncia(item) {
    setDenunciaItem(item);
    setMotivo('');
    setDetalheDenuncia('');
  }

  function fecharDenuncia() {
    if (denunciando) {
      return;
    }
    setDenunciaItem(null);
    setMotivo('');
    setDetalheDenuncia('');
  }

  async function confirmarDenuncia() {
    if (!denunciaItem || !motivo || denunciando) {
      return;
    }

    setDenunciando(true);

    try {
      const resultado = await denunciarInicio({
        registro: denunciaItem,
        motivo,
        detalhe: detalheDenuncia,
      });

      setInicios(atual =>
        atual.filter(item => item.id !== denunciaItem.id),
      );
      setErro(false);
      setMensagem(
        resultado.remoto
          ? resultado.jaDenunciado
            ? 'Você já havia denunciado este início. Ele foi ocultado para você.'
            : resultado.excluido
              ? 'Denúncia registrada. O início atingiu 5 denúncias e foi removido automaticamente.'
              : 'Denúncia enviada para revisão. O início foi ocultado para você.'
          : 'Denúncia registrada neste dispositivo. O início foi ocultado para você. Entre na conta para denúncias remotas (5 contas diferentes removem o início para todos).',
      );
      setDenunciaItem(null);
      setMotivo('');
      setDetalheDenuncia('');
    } catch {
      setErro(true);
      setMensagem('Não foi possível registrar a denúncia agora.');
    } finally {
      setDenunciando(false);
    }
  }

  return (
    <SafeAreaView
      style={[estilos.tela, { backgroundColor: tema.fundo }]}
      edges={['left', 'right']}
    >
      <FlatList
        data={carregando ? [] : inicios}
        keyExtractor={chaveInicio}
        contentContainerStyle={estilos.conteudo}
        showsVerticalScrollIndicator={false}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={5}
        removeClippedSubviews
        ListHeaderComponent={
          <>
            <Rotulo tema={tema}>COMUNIDADE</Rotulo>
            <Text style={[estilos.titulo, { color: tema.texto }]}>
              Inícios compartilhados
            </Text>
            <Text
              style={[estilos.subtitulo, { color: tema.textoSecundario }]}
            >
              Comece do mesmo ponto que outra pessoa. O início, o local, o
              vínculo e o problema são iguais; o personagem é seu.
            </Text>

            <Botao
              titulo={
                publicando
                  ? 'Publicando início...'
                  : 'Publicar o início da minha história'
              }
              tema={tema}
              tipo="destaque"
              onPress={publicar}
              desabilitado={publicando || !campanha}
              style={estilos.botaoPublicar}
            />

            {mensagem ? (
              <Text
                style={[
                  estilos.mensagem,
                  { color: erro ? tema.vida : tema.sucesso },
                ]}
              >
                {mensagem}
              </Text>
            ) : null}

            <TituloSecao tema={tema}>Inícios disponíveis</TituloSecao>
          </>
        }
        ListEmptyComponent={
          carregando ? (
            <View style={estilos.centro}>
              <ActivityIndicator color={tema.acento || tema.primaria} />
              <Text
                style={[estilos.vazioTexto, { color: tema.textoSecundario }]}
              >
                Carregando inícios...
              </Text>
            </View>
          ) : (
            <Cartao tema={tema} style={estilos.vazio}>
              <Text
                style={[estilos.vazioTexto, { color: tema.textoSecundario }]}
              >
                Nenhum início publicado ainda. Publique o seu para abrir o
                caminho.
              </Text>
            </Cartao>
          )
        }
        renderItem={({ item }) => (
          <Cartao tema={tema} style={estilos.cartaoInicio}>
            <View style={estilos.linhaTopo}>
              <View style={estilos.tituloInfo}>
                <Text style={[estilos.tituloCard, { color: tema.texto }]}>
                  {item.titulo}
                </Text>
                <Text
                  style={[estilos.autor, { color: tema.textoSecundario }]}
                >
                  {`${tr('por')} ${item.autorNome || tr('Navegante')}`}
                  {item.criadoEm ? ` · ${dataCurta(item.criadoEm)}` : ''}
                </Text>
              </View>
              {item.modoCriativo ? (
                <Etiqueta
                  texto="OBJETIVO"
                  cor={tema.acento || tema.primaria}
                  fundo={comAlfa(tema.acento || tema.primaria, 0.1)}
                />
              ) : null}
            </View>

            {item.contexto ? (
              <Text style={[estilos.contexto, { color: tema.textoSecundario }]}>
                {item.contexto}
              </Text>
            ) : null}

            {item.modoCriativo && item.objetivoCriativo ? (
              <Text style={[estilos.objetivo, { color: tema.acento || tema.primaria }]}>
                Objetivo: {item.objetivoCriativo}
              </Text>
            ) : null}

            <Botao
              titulo="Começar deste início"
              tema={tema}
              tipo="secundario"
              onPress={() => comecar(item)}
              style={estilos.botaoComecar}
            />

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Denunciar ${item.titulo}`}
              onPress={() => abrirDenuncia(item)}
              hitSlop={8}
              style={estilos.botaoDenunciar}
            >
              <Text
                style={[
                  estilos.textoDenunciar,
                  { color: tema.textoSecundario },
                ]}
              >
                Denunciar conteúdo
              </Text>
            </Pressable>
            {item.ownerId &&
            item.ownerId !== obterUsuarioFirebase()?.uid ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Bloquear autor de ${item.titulo}`}
                onPress={() => bloquearAutorDoInicio(item)}
                hitSlop={8}
                style={estilos.botaoDenunciar}
              >
                <Text
                  style={[
                    estilos.textoDenunciar,
                    { color: tema.textoSecundario },
                  ]}
                >
                  Bloquear autor
                </Text>
              </Pressable>
            ) : null}
          </Cartao>
        )}
      />

      <Modal
        visible={Boolean(denunciaItem)}
        transparent
        animationType="fade"
        onRequestClose={fecharDenuncia}
      >
        <KeyboardAvoidingView style={estilos.modalFundo} behavior="padding">
          <ScrollView
            contentContainerStyle={estilos.modalCentro}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
          <View
            style={[
              estilos.modalCartao,
              { backgroundColor: tema.superficie, borderColor: tema.borda },
            ]}
          >
            <Rotulo tema={tema}>MODERAÇÃO</Rotulo>
            <Text style={[estilos.modalTitulo, { color: tema.texto }]}>
              Denunciar início
            </Text>
            <Text style={[estilos.modalTexto, { color: tema.textoSecundario }]}>
              {denunciaItem?.titulo || 'Conteúdo compartilhado'}
            </Text>
            <Text style={[estilos.modalTexto, { color: tema.textoSecundario }]}>
              Escolha o motivo. O início some da sua lista e a denúncia é
              registrada para revisão.
            </Text>

            <View style={estilos.listaMotivos}>
              {MOTIVOS_DENUNCIA.map(opcao => {
                const selecionado = motivo === opcao;
                return (
                  <Pressable
                    key={opcao}
                    accessibilityRole="button"
                    accessibilityState={{ selected: selecionado }}
                    onPress={() => setMotivo(opcao)}
                    style={[
                      estilos.motivo,
                      {
                        borderColor: selecionado
                          ? (tema.acento || tema.primaria)
                          : tema.borda,
                      },
                      selecionado && estilos.motivoSelecionado,
                    ]}
                  >
                    <Text
                      style={[estilos.textoMotivo, { color: tema.texto }]}
                    >
                      {opcao}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              value={detalheDenuncia}
              onChangeText={setDetalheDenuncia}
              placeholder={tr('Detalhe (opcional)')}
              placeholderTextColor={tema.textoSecundario}
              maxLength={300}
              multiline
              style={[
                estilos.entradaDenuncia,
                {
                  color: tema.texto,
                  borderColor: tema.borda,
                  backgroundColor: comAlfa(tema.acento || tema.primaria, 0.03),
                },
              ]}
            />

            <Botao
              titulo={denunciando ? 'Enviando denúncia...' : 'Enviar denúncia'}
              tema={tema}
              tipo="destaque"
              onPress={confirmarDenuncia}
              desabilitado={!motivo || denunciando}
              style={estilos.enviarDenuncia}
            />
            <Botao
              titulo="Cancelar"
              tema={tema}
              tipo="fantasma"
              onPress={fecharDenuncia}
              desabilitado={denunciando}
              style={estilos.cancelarDenuncia}
            />
          </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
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
  titulo: {
    fontSize: FONTE.grande,
    fontWeight: '900',
    marginTop: ESPACO.xs,
  },
  subtitulo: {
    fontSize: FONTE.corpo,
    lineHeight: 21,
    marginTop: ESPACO.sm,
  },
  botaoPublicar: {
    marginTop: ESPACO.lg,
  },
  mensagem: {
    fontSize: FONTE.pequena,
    lineHeight: 18,
    marginTop: ESPACO.sm,
  },
  centro: {
    alignItems: 'center',
    padding: ESPACO.xl,
    gap: ESPACO.sm,
  },
  vazio: {
    marginTop: ESPACO.sm,
  },
  vazioTexto: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
    textAlign: 'center',
  },
  lista: {
    gap: ESPACO.md,
    marginTop: ESPACO.sm,
  },
  cartaoInicio: {
    marginTop: ESPACO.md,
  },
  linhaTopo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: ESPACO.sm,
  },
  tituloInfo: {
    flex: 1,
  },
  tituloCard: {
    fontSize: FONTE.media,
    fontWeight: '900',
  },
  autor: {
    fontSize: FONTE.pequena,
    marginTop: 3,
  },
  contexto: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
    marginTop: ESPACO.sm,
  },
  objetivo: {
    fontSize: FONTE.pequena,
    fontWeight: '800',
    lineHeight: 19,
    marginTop: ESPACO.sm,
  },
  botaoComecar: {
    marginTop: ESPACO.md,
  },
  botaoDenunciar: {
    alignSelf: 'center',
    marginTop: ESPACO.sm,
    paddingVertical: ESPACO.xs,
  },
  textoDenunciar: {
    fontSize: 11,
    fontWeight: '600',
  },
  modalFundo: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
  },
  modalCentro: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: ESPACO.lg,
  },
  modalCartao: {
    borderWidth: 1,
    borderRadius: RAIO.lg,
    padding: ESPACO.lg,
  },
  modalTitulo: {
    fontSize: FONTE.titulo,
    fontWeight: '900',
    marginTop: ESPACO.xs,
  },
  modalTexto: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
    marginTop: ESPACO.xs,
  },
  listaMotivos: {
    marginTop: ESPACO.md,
    gap: ESPACO.xs,
  },
  motivo: {
    borderWidth: 1,
    borderRadius: RAIO.md,
    paddingVertical: ESPACO.sm,
    paddingHorizontal: ESPACO.md,
  },
  motivoSelecionado: {
    backgroundColor: 'rgba(11, 79, 108, 0.07)',
  },
  textoMotivo: {
    fontSize: FONTE.corpo,
    fontWeight: '600',
  },
  entradaDenuncia: {
    borderWidth: 1,
    borderRadius: RAIO.md,
    minHeight: 72,
    textAlignVertical: 'top',
    paddingHorizontal: ESPACO.md,
    paddingVertical: ESPACO.sm,
    marginTop: ESPACO.md,
    fontSize: FONTE.pequena,
  },
  enviarDenuncia: {
    marginTop: ESPACO.lg,
  },
  cancelarDenuncia: {
    marginTop: ESPACO.xs,
  },
});
