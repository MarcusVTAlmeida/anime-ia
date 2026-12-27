import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import Text from '../ui/Texto';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {
  LIMITE_RANKING,
  listarRankingDesafio,
  obterMinhaPontuacao,
  obterMinhaPosicao,
  uidAtual,
} from '../services/rankingDesafio';
import { chaveDaSemana } from '../services/desafioSemanal';
import { obterResumoSequencia } from '../services/sequencia';
import { getUniverso, UNIVERSO_PADRAO } from '../universes';
import { useIdioma } from '../i18n';
import {
  Botao,
  Cartao,
  Etiqueta,
  Rotulo,
  TituloSecao,
} from '../ui/components';
import { ESPACO, FONTE, RAIO, comAlfa, elevacao, obterTema } from '../ui/tema';

const CORES_MEDALHA = ['#C9A227', '#8C98A4', '#B4763B'];
const CHAMA_PADRAO = {
  sequencia: 0,
  melhor: 0,
  diasNaSemana: 0,
  bonus: 0,
  jogouHoje: false,
};

function formatarNumero(valor) {
  const n = Math.round(Number(valor) || 0);
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function bonusDoJogador(jogador) {
  return Math.min(5, Number(jogador?.diasAtivos) || 0) * 10;
}

function detalheDoJogador(t, jogador) {
  const chave =
    Number(jogador?.turnos) === 1 ? 'ranking.detailOne' : 'ranking.detail';
  return t(chave, {
    nivel: jogador.nivel,
    turnos: jogador.turnos,
    bonus: bonusDoJogador(jogador),
  });
}

export default function RankingScreen({ navigation, route }) {
  const semana = route.params?.semana || chaveDaSemana();
  const universoId = route.params?.universoId || UNIVERSO_PADRAO;
  const universo = getUniverso(universoId);
  const tema = obterTema(universo);
  const { t } = useIdioma();

  const [lista, setLista] = useState([]);
  const [minhaPontuacao, setMinhaPontuacao] = useState(null);
  const [minhaPosicao, setMinhaPosicao] = useState(null);
  const [chama, setChama] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [meuUid, setMeuUid] = useState(null);

  const carregar = useCallback(async () => {
    setMeuUid(uidAtual());
    const [ranking, minha, resumo] = await Promise.all([
      listarRankingDesafio(semana, LIMITE_RANKING),
      obterMinhaPontuacao(semana),
      obterResumoSequencia(),
    ]);
    const posicao = minha
      ? await obterMinhaPosicao(semana, minha.pontos)
      : null;
    setLista(Array.isArray(ranking) ? ranking : []);
    setMinhaPontuacao(minha || null);
    setMinhaPosicao(posicao);
    setChama(resumo || CHAMA_PADRAO);
    setCarregando(false);
  }, [semana]);

  useFocusEffect(
    useCallback(() => {
      carregar();
    }, [carregar]),
  );

  async function atualizar() {
    setAtualizando(true);
    await carregar();
    setAtualizando(false);
  }

  const resumo = chama || CHAMA_PADRAO;
  const temChama = resumo.sequencia > 0;
  const bonusAtivos = Math.min(5, resumo.diasNaSemana || 0);
  const tituloChama = temChama
    ? t(resumo.sequencia === 1 ? 'ranking.streakTitleOne' : 'ranking.streakTitle', {
        dias: resumo.sequencia,
      })
    : t('ranking.streakEmptyTitle');
  const textoChama = resumo.jogouHoje
    ? t('ranking.streakToday')
    : temChama
      ? t('ranking.streakPending')
      : t('ranking.streakEmptyText');
  const textoRecorde = t(
    resumo.melhor === 1 ? 'ranking.streakBestOne' : 'ranking.streakBest',
    { dias: resumo.melhor || 0 },
  );

  const meuIndice =
    minhaPontuacao && meuUid
      ? lista.findIndex(jogador => jogador.uid === meuUid)
      : -1;
  const posicao =
    minhaPosicao || (meuIndice >= 0 ? meuIndice + 1 : null);

  let faltaTexto = '';
  if (minhaPontuacao) {
    if (posicao === 1) {
      faltaTexto = t('ranking.leading');
    } else if (meuIndice > 0) {
      const alvo = lista[meuIndice - 1];
      faltaTexto = t('ranking.gapNext', {
        pontos: Math.max(1, alvo.pontos - minhaPontuacao.pontos + 1),
        posicao: Math.max(1, (posicao || meuIndice + 1) - 1),
      });
    } else if (lista.length >= LIMITE_RANKING) {
      const alvo = lista[LIMITE_RANKING - 1];
      faltaTexto = t('ranking.gapTop', {
        pontos: Math.max(1, alvo.pontos - minhaPontuacao.pontos + 1),
      });
    } else {
      faltaTexto = t('ranking.keepPlaying');
    }
  }

  return (
    <SafeAreaView
      style={[estilos.tela, { backgroundColor: tema.fundo }]}
      edges={['left', 'right']}
    >
      <ScrollView
        contentContainerStyle={estilos.conteudo}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={atualizando}
            onRefresh={atualizar}
            tintcolor={tema.acento || tema.primaria}
            colors={[tema.primaria]}
          />
        }
      >
        <View
          style={[
            estilos.hero,
            { backgroundColor: tema.primaria },
            elevacao(tema, 'alto'),
          ]}
        >
          <View
            style={[
              estilos.heroCirculo,
              { backgroundColor: comAlfa(tema.secundaria, 0.6) },
            ]}
          />
          <View style={estilos.heroIcone}>
            <Ionicons name="trophy" size={24} color={tema.dourado} />
          </View>
          <Rotulo tema={tema} style={estilos.heroRotulo}>
            {t('ranking.kicker')}
          </Rotulo>
          <Text style={estilos.heroTitulo}>{t('ranking.title')}</Text>
          <Text style={estilos.heroSubtitulo}>
            {t('ranking.subtitle', { semana })}
          </Text>
        </View>

        <Cartao tema={tema} style={estilos.chamaCartao}>
          <View style={estilos.chamaTopo}>
            <View
              style={[
                estilos.chamaIcone,
                {
                  backgroundColor: comAlfa(
                    temChama ? tema.destaque : tema.acento || tema.primaria,
                    0.12,
                  ),
                },
              ]}
            >
              <Ionicons
                name={temChama ? 'flame' : 'flame-outline'}
                size={22}
                color={temChama ? tema.destaque : tema.acento || tema.primaria}
              />
            </View>
            <View style={estilos.chamaInfo}>
              <Text style={[estilos.chamaTitulo, { color: tema.texto }]}>
                {tituloChama}
              </Text>
              <Text
                style={[estilos.chamaTexto, { color: tema.textoSecundario }]}
              >
                {textoChama}
              </Text>
            </View>
          </View>

          <View style={estilos.chamaBonusLinha}>
            <View style={estilos.chamaPontos}>
              {[1, 2, 3, 4, 5].map(numero => (
                <View
                  key={numero}
                  style={[
                    estilos.chamaPonto,
                    {
                      backgroundColor:
                        numero <= bonusAtivos
                          ? (tema.acento || tema.primaria)
                          : comAlfa(tema.texto, 0.12),
                    },
                  ]}
                />
              ))}
            </View>
            <Text style={[estilos.chamaBonus, { color: tema.acento || tema.primaria }]}>
              {t('ranking.bonusWeek', { bonus: resumo.bonus || 0 })}
            </Text>
          </View>

          <Text style={[estilos.chamaRecorde, { color: tema.textoSecundario }]}>
            {textoRecorde}
          </Text>
        </Cartao>

        {minhaPontuacao ? (
          <Cartao tema={tema} style={estilos.situacaoCartao}>
            <Rotulo tema={tema}>{t('ranking.yourStanding')}</Rotulo>
            {posicao ? (
              <Text style={[estilos.situacaoTitulo, { color: tema.texto }]}>
                {t('ranking.positionLine', { posicao })}
              </Text>
            ) : null}
            {faltaTexto ? (
              <Text
                style={[
                  estilos.situacaoTexto,
                  { color: tema.textoSecundario },
                ]}
              >
                {faltaTexto}
              </Text>
            ) : null}
          </Cartao>
        ) : !carregando && meuUid ? (
          <Cartao tema={tema} style={estilos.situacaoCartao}>
            <Text
              style={[estilos.situacaoTexto, { color: tema.textoSecundario }]}
            >
              {t('ranking.noScore')}
            </Text>
          </Cartao>
        ) : null}

        <TituloSecao tema={tema} style={estilos.secaoTitulo}>
          {t('ranking.classification')}
        </TituloSecao>

        {carregando ? (
          <View style={estilos.centro}>
            <ActivityIndicator color={tema.acento || tema.primaria} />
            <Text style={[estilos.textoApoio, { color: tema.textoSecundario }]}>
              {t('ranking.loading')}
            </Text>
          </View>
        ) : lista.length === 0 ? (
          <Cartao tema={tema} style={estilos.vazio}>
            <Ionicons
              name="podium-outline"
              size={34}
              color={tema.acento || tema.primaria}
              style={estilos.vazioIcone}
            />
            <Text style={[estilos.vazioTitulo, { color: tema.texto }]}>
              {t('ranking.emptyTitle')}
            </Text>
            <Text style={[estilos.textoApoio, { color: tema.textoSecundario }]}>
              {t('ranking.emptyText')}
            </Text>
          </Cartao>
        ) : (
          <View style={estilos.lista}>
            {lista.map((jogador, indice) => {
              const eu = Boolean(meuUid && jogador.uid === meuUid);
              const medalha = indice < 3;
              return (
                <Cartao
                  key={jogador.id || jogador.uid}
                  tema={tema}
                  style={[
                    estilos.linha,
                    eu && {
                      borderColor: tema.acento || tema.primaria,
                      backgroundColor: comAlfa(tema.acento || tema.primaria, 0.05),
                    },
                  ]}
                >
                  <View
                    style={[
                      estilos.posicao,
                      {
                        backgroundColor: eu
                          ? comAlfa(tema.acento || tema.primaria, 0.12)
                          : comAlfa(tema.texto, 0.05),
                      },
                    ]}
                  >
                    {medalha ? (
                      <Ionicons
                        name="medal"
                        size={22}
                        color={CORES_MEDALHA[indice]}
                      />
                    ) : (
                      <Text
                        style={[
                          estilos.posicaoTexto,
                          { color: tema.acento || tema.primaria },
                        ]}
                      >
                        {indice + 1}º
                      </Text>
                    )}
                  </View>
                  <View style={estilos.info}>
                    <View style={estilos.nomeLinha}>
                      <Text
                        numberOfLines={1}
                        style={[estilos.nome, { color: tema.texto }]}
                      >
                        {jogador.nome}
                      </Text>
                      {eu ? (
                        <Etiqueta
                          texto={t('ranking.you')}
                          cor={tema.acento || tema.primaria}
                          fundo={comAlfa(tema.acento || tema.primaria, 0.12)}
                        />
                      ) : null}
                    </View>
                    <Text
                      style={[
                        estilos.detalhe,
                        { color: tema.textoSecundario },
                      ]}
                    >
                      {detalheDoJogador(t, jogador)}
                    </Text>
                  </View>
                  <View style={estilos.pontos}>
                    <Text style={[estilos.pontosNumero, { color: tema.texto }]}>
                      {formatarNumero(jogador.pontos)}
                    </Text>
                    <Text
                      style={[
                        estilos.pontosRotulo,
                        { color: tema.textoSecundario },
                      ]}
                    >
                      {t('ranking.points')}
                    </Text>
                  </View>
                </Cartao>
              );
            })}
          </View>
        )}

        {meuUid &&
        minhaPontuacao &&
        !lista.some(jogador => jogador.uid === meuUid) ? (
          <Cartao
            tema={tema}
            style={[
              estilos.linha,
              estilos.minhaLinha,
              {
                borderColor: tema.acento || tema.primaria,
                backgroundColor: comAlfa(tema.acento || tema.primaria, 0.05),
              },
            ]}
          >
            <View style={estilos.info}>
              <Text style={[estilos.nome, { color: tema.texto }]}>
                {t('ranking.yours')} · {minhaPontuacao.nome}
              </Text>
              <Text style={[estilos.detalhe, { color: tema.textoSecundario }]}>
                {detalheDoJogador(t, minhaPontuacao)}
              </Text>
            </View>
            <View style={estilos.pontos}>
              <Text style={[estilos.pontosNumero, { color: tema.texto }]}>
                {formatarNumero(minhaPontuacao.pontos)}
              </Text>
              <Text
                style={[estilos.pontosRotulo, { color: tema.textoSecundario }]}
              >
                {t('ranking.points')}
              </Text>
            </View>
          </Cartao>
        ) : null}

        {!meuUid && !carregando ? (
          <Botao
            titulo={t('ranking.enter')}
            tema={tema}
            tipo="secundario"
            onPress={() => navigation.navigate('Login', { universoId })}
            style={estilos.botao}
          />
        ) : null}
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
  hero: {
    borderRadius: RAIO.xl,
    padding: ESPACO.xl,
    overflow: 'hidden',
  },
  heroCirculo: {
    position: 'absolute',
    width: 210,
    height: 210,
    borderRadius: 105,
    top: -90,
    right: -60,
  },
  heroIcone: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  heroRotulo: {
    color: 'rgba(255,255,255,0.78)',
    marginTop: ESPACO.md,
  },
  heroTitulo: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: -0.6,
    marginTop: 2,
  },
  heroSubtitulo: {
    color: 'rgba(255,255,255,0.86)',
    fontSize: FONTE.pequena,
    marginTop: 4,
  },
  chamaCartao: {
    marginTop: ESPACO.lg,
  },
  chamaTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.md,
  },
  chamaIcone: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chamaInfo: {
    flex: 1,
  },
  chamaTitulo: {
    fontSize: FONTE.media,
    fontWeight: '900',
  },
  chamaTexto: {
    fontSize: FONTE.pequena,
    lineHeight: 18,
    marginTop: 2,
  },
  chamaBonusLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ESPACO.sm,
    marginTop: ESPACO.md,
  },
  chamaPontos: {
    flexDirection: 'row',
    gap: 5,
    flexShrink: 1,
  },
  chamaPonto: {
    width: 22,
    height: 6,
    borderRadius: 3,
  },
  chamaBonus: {
    fontSize: FONTE.pequena,
    fontWeight: '900',
  },
  chamaRecorde: {
    fontSize: FONTE.pequena,
    marginTop: ESPACO.sm,
  },
  situacaoCartao: {
    marginTop: ESPACO.md,
  },
  situacaoTitulo: {
    fontSize: FONTE.titulo,
    fontWeight: '900',
    letterSpacing: -0.3,
    marginTop: 4,
  },
  situacaoTexto: {
    fontSize: FONTE.corpo,
    lineHeight: 21,
    marginTop: 4,
  },
  secaoTitulo: {
    marginTop: ESPACO.xl,
    marginBottom: ESPACO.md,
  },
  centro: {
    alignItems: 'center',
    padding: ESPACO.xl,
    gap: ESPACO.sm,
  },
  textoApoio: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: ESPACO.xs,
  },
  vazio: {
    alignItems: 'center',
    paddingVertical: ESPACO.xl,
  },
  vazioIcone: {
    marginBottom: ESPACO.sm,
  },
  vazioTitulo: {
    fontSize: FONTE.media,
    fontWeight: '900',
  },
  lista: {
    gap: ESPACO.sm,
  },
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.md,
    paddingVertical: ESPACO.md,
  },
  minhaLinha: {
    marginTop: ESPACO.md,
  },
  posicao: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  posicaoTexto: {
    fontSize: 15,
    fontWeight: '900',
  },
  info: {
    flex: 1,
  },
  nomeLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.xs,
  },
  nome: {
    fontSize: FONTE.corpo,
    fontWeight: '800',
    flexShrink: 1,
  },
  detalhe: {
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
  pontos: {
    alignItems: 'flex-end',
  },
  pontosNumero: {
    fontSize: FONTE.grande,
    fontWeight: '900',
    lineHeight: 32,
  },
  pontosRotulo: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  botao: {
    marginTop: ESPACO.lg,
  },
});
