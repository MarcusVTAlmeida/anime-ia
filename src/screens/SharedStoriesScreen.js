import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useGame } from '../navigation/GameContext';
import {
  criarRegistroInicio,
  listarIniciosCompartilhados,
  publicarInicioCompartilhado,
} from '../services/sharedStarts';
import { Botao, Cartao, Etiqueta, Rotulo, TituloSecao } from '../ui/components';
import { ESPACO, FONTE, comAlfa } from '../ui/tema';

function dataCurta(valor) {
  try {
    return new Date(valor).toLocaleDateString('pt-BR');
  } catch {
    return '';
  }
}

export default function SharedStoriesScreen({ navigation }) {
  const { universo, tema, campanha, personagem } = useGame();
  const [inicios, setInicios] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [publicando, setPublicando] = useState(false);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const lista = await listarIniciosCompartilhados(
        universo?.config?.id,
      );
      setInicios(lista);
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

  return (
    <SafeAreaView
      style={[estilos.tela, { backgroundColor: tema.fundo }]}
      edges={['left', 'right']}
    >
      <ScrollView
        contentContainerStyle={estilos.conteudo}
        showsVerticalScrollIndicator={false}
      >
        <Rotulo tema={tema}>COMUNIDADE</Rotulo>
        <Text style={[estilos.titulo, { color: tema.texto }]}>
          Inícios compartilhados
        </Text>
        <Text style={[estilos.subtitulo, { color: tema.textoSecundario }]}>
          Comece do mesmo ponto que outra pessoa. O início, o local, o vínculo e
          o problema são iguais; o personagem é seu.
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

        {carregando ? (
          <View style={estilos.centro}>
            <ActivityIndicator color={tema.primaria} />
            <Text style={[estilos.vazioTexto, { color: tema.textoSecundario }]}>
              Carregando inícios...
            </Text>
          </View>
        ) : inicios.length === 0 ? (
          <Cartao tema={tema} style={estilos.vazio}>
            <Text style={[estilos.vazioTexto, { color: tema.textoSecundario }]}>
              Nenhum início publicado ainda. Publique o seu para abrir o caminho.
            </Text>
          </Cartao>
        ) : (
          <View style={estilos.lista}>
            {inicios.map(item => (
              <Cartao key={item.id} tema={tema}>
                <View style={estilos.linhaTopo}>
                  <View style={estilos.tituloInfo}>
                    <Text style={[estilos.tituloCard, { color: tema.texto }]}>
                      {item.titulo}
                    </Text>
                    <Text
                      style={[
                        estilos.autor,
                        { color: tema.textoSecundario },
                      ]}
                    >
                      por {item.autorNome || 'Navegante'}
                      {item.criadoEm ? ` · ${dataCurta(item.criadoEm)}` : ''}
                    </Text>
                  </View>
                  {item.modoCriativo ? (
                    <Etiqueta
                      texto="OBJETIVO"
                      cor={tema.primaria}
                      fundo={comAlfa(tema.primaria, 0.1)}
                    />
                  ) : null}
                </View>

                {item.contexto ? (
                  <Text
                    style={[estilos.contexto, { color: tema.textoSecundario }]}
                  >
                    {item.contexto}
                  </Text>
                ) : null}

                {item.modoCriativo && item.objetivoCriativo ? (
                  <Text style={[estilos.objetivo, { color: tema.primaria }]}>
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
              </Cartao>
            ))}
          </View>
        )}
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
});
