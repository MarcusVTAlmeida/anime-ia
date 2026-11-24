import React from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { normalizarEventos } from '../engine/eventLog';
import { useGame } from '../navigation/GameContext';
import { Cartao, Etiqueta, Rotulo, TituloSecao } from '../ui/components';
import { ESPACO, FONTE, comAlfa } from '../ui/tema';

function nomeDoPersonagem(universo, id) {
  const canonico = universo?.knowledge?.getNPC?.(id);
  const original = (universo?.npcs || []).find(npc => npc.id === id);
  return canonico?.nome || original?.nome || id;
}

export default function HistoricoScreen() {
  const { universo, tema, carregando, erroCarga, mundo } = useGame();

  if (carregando) {
    return (
      <SafeAreaView
        style={[estilos.tela, { backgroundColor: tema.fundo }]}
        edges={['left', 'right']}
      >
        <View style={estilos.centro}>
          <ActivityIndicator size="large" color={tema.primaria} />
          <Text style={[estilos.statusTexto, { color: tema.textoSecundario }]}>
            Abrindo o histórico da aventura...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (erroCarga) {
    return (
      <SafeAreaView
        style={[estilos.tela, { backgroundColor: tema.fundo }]}
        edges={['left', 'right']}
      >
        <View style={estilos.centro}>
          <Text style={[estilos.statusTitulo, { color: tema.texto }]}>
            Histórico indisponível
          </Text>
          <Text style={[estilos.statusTexto, { color: tema.textoSecundario }]}>
            {erroCarga}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const eventos = normalizarEventos(mundo?.eventos).sort(
    (a, b) => a.ordem - b.ordem,
  );
  const memorias = Object.entries(mundo?.personagens || {})
    .map(([id, estado]) => ({
      id,
      nome: nomeDoPersonagem(universo, id),
      relacao: estado?.hostil
        ? 'hostil'
        : estado?.aliado
          ? 'aliado'
          : 'neutro',
      memorias: Array.isArray(estado?.memorias)
        ? estado.memorias
            .map(memoria =>
              typeof memoria === 'string' ? memoria : memoria?.texto,
            )
            .filter(Boolean)
            .slice(-5)
        : [],
    }))
    .filter(item => item.memorias.length > 0)
    .sort((a, b) => a.nome.localeCompare(b.nome));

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
        <Text style={[estilos.titulo, { color: tema.texto }]}>Histórico</Text>
        <Text style={[estilos.subtitulo, { color: tema.textoSecundario }]}>
          Eventos e memórias somente desta aventura. Tela apenas para leitura.
        </Text>

        <TituloSecao tema={tema}>Eventos do mundo</TituloSecao>
        {eventos.length === 0 ? (
          <Cartao tema={tema} style={estilos.vazio}>
            <Text style={[estilos.vazioTexto, { color: tema.textoSecundario }]}>
              Nenhum evento registrado ainda.
            </Text>
          </Cartao>
        ) : (
          <View style={estilos.lista}>
            {eventos.map(evento => (
              <Cartao key={evento.id} tema={tema}>
                <View style={estilos.linhaEvento}>
                  <Etiqueta
                    texto={`#${evento.ordem}`}
                    cor={tema.primaria}
                    fundo={comAlfa(tema.primaria, 0.1)}
                  />
                  <Etiqueta
                    texto={evento.tipo}
                    cor={tema.textoSecundario}
                    fundo={comAlfa(tema.texto, 0.07)}
                  />
                </View>
                <Text style={[estilos.resumo, { color: tema.texto }]}>
                  {evento.resumo}
                </Text>
                {evento.local ? (
                  <Text
                    style={[estilos.detalhe, { color: tema.textoSecundario }]}
                  >
                    Local: {evento.local}
                  </Text>
                ) : null}
              </Cartao>
            ))}
          </View>
        )}

        <TituloSecao tema={tema}>Memórias dos personagens</TituloSecao>
        {memorias.length === 0 ? (
          <Cartao tema={tema} style={estilos.vazio}>
            <Text style={[estilos.vazioTexto, { color: tema.textoSecundario }]}>
              Nenhuma memória registrada sobre o jogador.
            </Text>
          </Cartao>
        ) : (
          <View style={estilos.lista}>
            {memorias.map(item => (
              <Cartao key={item.id} tema={tema}>
                <View style={estilos.linhaEvento}>
                  <Text style={[estilos.nome, { color: tema.texto }]}>
                    {item.nome}
                  </Text>
                  <Etiqueta
                    texto={item.relacao}
                    cor={tema.primaria}
                    fundo={comAlfa(tema.primaria, 0.1)}
                  />
                </View>
                {item.memorias.map((memoria, indice) => (
                  <Text
                    key={`${item.id}-${indice}`}
                    style={[estilos.memoria, { color: tema.textoSecundario }]}
                  >
                    • {memoria}
                  </Text>
                ))}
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
  lista: {
    gap: ESPACO.md,
  },
  vazio: {
    paddingVertical: ESPACO.lg,
  },
  vazioTexto: {
    fontSize: FONTE.corpo,
    lineHeight: 20,
    fontStyle: 'italic',
  },
  linhaEvento: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ESPACO.sm,
  },
  resumo: {
    fontSize: FONTE.corpo,
    lineHeight: 21,
    marginTop: ESPACO.sm,
  },
  detalhe: {
    fontSize: FONTE.pequena,
    marginTop: ESPACO.xs,
  },
  nome: {
    flex: 1,
    fontSize: FONTE.media,
    fontWeight: '800',
  },
  memoria: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
    marginTop: ESPACO.xs,
  },
});
