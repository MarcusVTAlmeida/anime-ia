import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useGame } from '../navigation/GameContext';
import { Botao, Cartao, Etiqueta, Rotulo, TituloSecao } from '../ui/components';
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
    universo,
    tema,
    carregando,
    erroCarga,
    personagem,
    campanha,
    pensando,
    erroTurno,
    executarTurno,
    limparErro,
  } = useGame();

  const [entrada, setEntrada] = useState('');
  const scrollRef = useRef(null);

  const local = universo?.locais?.find(
    item => item.id === campanha?.localAtual,
  );
  const turnoAtual = campanha?.memoria?.totalTurnos || 0;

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
    }
  }

  if (carregando) {
    return (
      <TelaStatus tema={tema}>
        <ActivityIndicator size="large" color={tema.primaria} />
        <Text style={[estilos.statusTitulo, { color: tema.texto }]}>
          Abrindo o diário de bordo
        </Text>
        <Text style={[estilos.statusTexto, { color: tema.textoSecundario }]}>
          Carregando personagem e campanha...
        </Text>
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
                {local?.nome || 'Em alto-mar'}
              </Text>
            </View>
            <Etiqueta
              texto={personagem.nome}
              cor={tema.primaria}
              fundo={comAlfa(tema.primaria, 0.1)}
            />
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
              <Text style={[estilos.pensandoTexto, { color: tema.primaria }]}>
                O narrador está tecendo a próxima cena...
              </Text>
            </View>
          ) : null}

          {campanha.escolhasAtuais?.length > 0 ? (
            <View style={estilos.escolhas}>
              <TituloSecao tema={tema}>
                {textos.escolhasTitulo || 'O que você faz?'}
              </TituloSecao>
              {campanha.escolhasAtuais.map((escolha, indice) => (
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
            </View>
          ) : null}
        </ScrollView>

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
  pensandoTexto: {
    flex: 1,
    fontSize: FONTE.pequena,
    fontWeight: '700',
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
