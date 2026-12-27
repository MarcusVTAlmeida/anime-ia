import React, { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from 'react-native';
import Text from '../ui/Texto';
import { SafeAreaView } from 'react-native-safe-area-context';
import { normalizarEventos } from '../engine/eventLog';
import { useGame } from '../navigation/GameContext';
import { tituloDoInicio } from '../services/sharedStarts';
import { registrarEvento } from '../services/telemetria';
import { montarCapitulos } from '../ui/capitulos';
import {
  Botao,
  Cartao,
  Etiqueta,
  Rotulo,
  TituloSecao,
} from '../ui/components';
import { ESPACO, FONTE, comAlfa } from '../ui/tema';

function nomeDoPersonagem(universo, id) {
  const canonico = universo?.knowledge?.getNPC?.(id);
  const original = (universo?.npcs || []).find(npc => npc.id === id);
  return canonico?.nome || original?.nome || id;
}

function montarTextoCompartilhamento({
  universo,
  personagem,
  campanha,
  titulo,
  abertura,
  historico,
  epilogo,
}) {
  const config = universo?.config?.compartilhamento || {};
  const link = String(config.downloadUrl || '').trim();
  const amostra = [
    historico[0],
    ...historico.slice(-5),
  ].filter((item, indice, lista) => {
    if (!item) {
      return false;
    }
    return lista.findIndex(outro => outro?.numero === item.numero) === indice;
  });
  const linhas = [
    `🏴‍☠️ ${titulo}`,
    `Uma história de ${personagem?.nome || 'um protagonista'} em ${
      universo?.config?.nome || 'um universo de anime'
    }.`,
    abertura ? `ABERTURA\n${String(abertura).slice(0, 900)}` : '',
    epilogo ? `FIM\n${String(epilogo).slice(0, 700)}` : '',
    amostra.length
      ? `ESCOLHAS\n${amostra
          .map(turno => `• ${turno.acao}`)
          .join('\n')}`
      : '',
    link
      ? `${config.textoConvite || 'Baixe o app e jogue também.'}\n${link}`
      : config.textoConvite ||
        'Baixe o AnimeIA e comece sua própria história.',
  ];

  return linhas.filter(Boolean).join('\n\n').slice(0, 12000);
}

export default function HistoricoScreen() {
  const {
    universo,
    tema,
    carregando,
    erroCarga,
    mundo,
    campanha,
    personagem,
  } = useGame();
  const [limiteTurnos, setLimiteTurnos] = useState(30);

  if (carregando) {
    return (
      <SafeAreaView
        style={[estilos.tela, { backgroundColor: tema.fundo }]}
        edges={['left', 'right']}
      >
        <View style={estilos.centro}>
          <ActivityIndicator size="large" color={tema.acento || tema.primaria} />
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

  const inicio = campanha?.inicio || {};
  const abertura =
    campanha?.aberturaIA?.narrativa ||
    inicio.abertura ||
    campanha?.narrativaAtual ||
    '';
  const historico = campanha?.historicoNarrativo?.length
    ? campanha.historicoNarrativo
    : (campanha?.memoria?.turnos || []).map(turno => ({
        numero: turno.numero,
        acao: turno.acao,
        narrativa: turno.narrativa,
        escolhas: [],
      }));
  const epilogo = campanha?.epilogo || '';
  const capitulos = montarCapitulos(historico);
  const turnosVisiveis = historico.slice(0, limiteTurnos);
  const escolhasIniciais =
    campanha?.aberturaIA?.escolhas?.length
      ? campanha.aberturaIA.escolhas
      : inicio.escolhas || [];
  const titulo = tituloDoInicio(inicio);
  const textoCompartilhavel = montarTextoCompartilhamento({
    universo,
    personagem,
    campanha,
    titulo,
    abertura,
    historico,
    epilogo,
  });

  async function compartilharGeral() {
    try {
      await Share.share({
        title: titulo,
        message: textoCompartilhavel,
      });
      registrarEvento('share_clicked', {
        origem: 'historico',
        universoId: universo?.config?.id,
      });
    } catch {
      // O usuário pode cancelar o compartilhamento.
    }
  }

  async function compartilharWhatsApp() {
    const url = `whatsapp://send?text=${encodeURIComponent(
      textoCompartilhavel,
    )}`;

    try {
      if (await Linking.canOpenURL(url)) {
        await Linking.openURL(url);
        registrarEvento('share_clicked', {
          origem: 'historico-whatsapp',
          universoId: universo?.config?.id,
        });
        return;
      }
    } catch {
      // Cai no compartilhamento nativo.
    }

    await compartilharGeral();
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
        <Text style={[estilos.titulo, { color: tema.texto }]}>
          História completa
        </Text>
        <Text style={[estilos.subtitulo, { color: tema.textoSecundario }]}>
          {titulo}
        </Text>

        <View style={estilos.linhaCompartilhar}>
          <Botao
            titulo="Compartilhar"
            tema={tema}
            tipo="secundario"
            onPress={compartilharGeral}
            style={estilos.botaoCompartilhar}
          />
          <Botao
            titulo="WhatsApp"
            tema={tema}
            tipo="destaque"
            onPress={compartilharWhatsApp}
            style={estilos.botaoCompartilhar}
          />
        </View>

        <TituloSecao tema={tema}>Abertura</TituloSecao>
        <Cartao tema={tema} style={estilos.abertura}>
          <Text style={[estilos.textoAbertura, { color: tema.texto }]}>
            {abertura || 'A abertura desta aventura ainda não foi registrada.'}
          </Text>
          {escolhasIniciais.length ? (
            <Text
              style={[
                estilos.escolhasOferecidas,
                { color: tema.textoSecundario },
              ]}
            >
              Primeiras escolhas: {escolhasIniciais.join(' · ')}
            </Text>
          ) : null}
        </Cartao>

        {capitulos.length ? (
          <>
            <TituloSecao tema={tema}>Capítulos</TituloSecao>
            <View style={estilos.lista}>
              {capitulos.map(capitulo => (
                <Cartao key={`capitulo-${capitulo.numero}`} tema={tema}>
                  <View style={estilos.linhaEvento}>
                    <Etiqueta
                      texto={`CAPÍTULO ${capitulo.numero}`}
                      cor={tema.acento || tema.primaria}
                      fundo={comAlfa(tema.acento || tema.primaria, 0.1)}
                    />
                    <Etiqueta
                      texto={`TURNOS ${capitulo.inicio}–${capitulo.fim}`}
                      cor={tema.textoSecundario}
                      fundo={comAlfa(tema.texto, 0.07)}
                    />
                  </View>
                  <Text
                    style={[estilos.tituloCapitulo, { color: tema.texto }]}
                  >
                    {capitulo.titulo}
                  </Text>
                  <Text
                    style={[
                      estilos.resumoCapitulo,
                      { color: tema.textoSecundario },
                    ]}
                  >
                    {capitulo.resumo}
                  </Text>
                </Cartao>
              ))}
            </View>
          </>
        ) : null}

        <TituloSecao tema={tema}>Sua jornada</TituloSecao>
        {historico.length === 0 ? (
          <Cartao tema={tema} style={estilos.vazio}>
            <Text style={[estilos.vazioTexto, { color: tema.textoSecundario }]}>
              Nenhum turno registrado ainda.
            </Text>
          </Cartao>
        ) : (
          <View style={estilos.lista}>
            {turnosVisiveis.map(turno => (
              <Cartao key={`turno-${turno.numero}`} tema={tema}>
                <View style={estilos.linhaEvento}>
                  <Etiqueta
                    texto={`TURNO ${turno.numero}`}
                    cor={tema.acento || tema.primaria}
                    fundo={comAlfa(tema.acento || tema.primaria, 0.1)}
                  />
                </View>
                <Text style={[estilos.rotuloTurno, { color: tema.textoSecundario }]}>
                  VOCÊ
                </Text>
                <Text style={[estilos.acaoTurno, { color: tema.texto }]}>
                  {turno.acao}
                </Text>
                <Text style={[estilos.rotuloTurno, { color: tema.textoSecundario }]}>
                  NARRADOR
                </Text>
                <Text style={[estilos.narrativaTurno, { color: tema.texto }]}>
                  {turno.narrativa}
                </Text>
                {turno.escolhas?.length ? (
                  <Text
                    style={[
                      estilos.escolhasOferecidas,
                      { color: tema.textoSecundario },
                    ]}
                  >
                    Escolhas oferecidas: {turno.escolhas.join(' · ')}
                  </Text>
                ) : null}
              </Cartao>
            ))}
          </View>
        )}

        {historico.length > limiteTurnos ? (
          <View style={estilos.maisTurnos}>
            <Text
              style={[estilos.contadorTurnos, { color: tema.textoSecundario }]}
            >
              {`Mostrando ${turnosVisiveis.length} de ${historico.length} turnos`}
            </Text>
            <Botao
              titulo="Mostrar mais turnos"
              tema={tema}
              tipo="secundario"
              onPress={() => setLimiteTurnos(total => total + 30)}
              style={estilos.botaoMaisTurnos}
            />
          </View>
        ) : null}

        {epilogo ? (
          <>
            <TituloSecao tema={tema}>Fim</TituloSecao>
            <Cartao tema={tema} style={estilos.epilogo}>
              <Text style={[estilos.textoEpilogo, { color: tema.texto }]}>
                {epilogo}
              </Text>
              <Text
                style={[estilos.assinaturaEpilogo, { color: tema.textoSecundario }]}
              >
                {campanha?.causaMorte || 'A jornada chegou ao fim.'}
              </Text>
            </Cartao>
          </>
        ) : null}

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
                    cor={tema.acento || tema.primaria}
                    fundo={comAlfa(tema.acento || tema.primaria, 0.1)}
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
                    cor={tema.acento || tema.primaria}
                    fundo={comAlfa(tema.acento || tema.primaria, 0.1)}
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
  },
  subtitulo: {
    fontSize: FONTE.corpo,
    lineHeight: 21,
    marginTop: ESPACO.sm,
  },
  linhaCompartilhar: {
    flexDirection: 'row',
    gap: ESPACO.sm,
    marginTop: ESPACO.lg,
  },
  botaoCompartilhar: {
    flex: 1,
  },
  abertura: {
    marginTop: ESPACO.sm,
  },
  textoAbertura: {
    fontSize: FONTE.corpo,
    lineHeight: 24,
  },
  lista: {
    gap: ESPACO.md,
    marginTop: ESPACO.sm,
  },
  maisTurnos: {
    marginTop: ESPACO.md,
    alignItems: 'center',
    gap: ESPACO.xs,
  },
  contadorTurnos: {
    fontSize: 11,
    fontWeight: '700',
  },
  botaoMaisTurnos: {
    alignSelf: 'stretch',
  },
  vazio: {
    marginTop: ESPACO.sm,
  },
  vazioTexto: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
    textAlign: 'center',
  },
  linhaEvento: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.xs,
    flexWrap: 'wrap',
  },
  resumo: {
    fontSize: FONTE.corpo,
    lineHeight: 22,
    marginTop: ESPACO.sm,
  },
  tituloCapitulo: {
    fontSize: FONTE.corpo,
    fontWeight: '800',
    lineHeight: 21,
    marginTop: ESPACO.sm,
  },
  resumoCapitulo: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
    marginTop: ESPACO.xs,
  },
  detalhe: {
    fontSize: FONTE.pequena,
    marginTop: ESPACO.xs,
  },
  nome: {
    flex: 1,
    fontSize: FONTE.corpo,
    fontWeight: '800',
  },
  memoria: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
    marginTop: ESPACO.xs,
  },
  rotuloTurno: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
    marginTop: ESPACO.sm,
  },
  acaoTurno: {
    fontSize: FONTE.corpo,
    fontWeight: '800',
    lineHeight: 21,
    marginTop: 2,
  },
  narrativaTurno: {
    fontSize: FONTE.corpo,
    lineHeight: 23,
    marginTop: 2,
  },
  escolhasOferecidas: {
    fontSize: FONTE.pequena,
    lineHeight: 18,
    marginTop: ESPACO.sm,
    fontStyle: 'italic',
  },
  epilogo: {
    marginTop: ESPACO.sm,
  },
  textoEpilogo: {
    fontSize: FONTE.corpo,
    lineHeight: 24,
  },
  assinaturaEpilogo: {
    fontSize: FONTE.pequena,
    lineHeight: 18,
    marginTop: ESPACO.md,
    fontStyle: 'italic',
  },
});
