import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useGame } from '../navigation/GameContext';
import { useIdioma } from '../i18n';
import {
  Cartao,
  Etiqueta,
  TituloSecao,
} from '../ui/components';
import { obterTermosUniverso } from '../universes/termos';
import Text from '../ui/Texto';
import { ESPACO, FONTE, comAlfa } from '../ui/tema';

function nomeDe(universo, id) {
  if (!id) {
    return '';
  }
  if (typeof id === 'object') {
    return id.nome || id.id || '';
  }
  return (
    universo?.knowledge?.getNPC?.(id)?.nome ||
    (universo?.npcs || []).find(npc => npc.id === id)?.nome ||
    String(id)
  );
}

export default function RelacoesScreen() {
  const { universo, tema, campanha, mundo, alterarRelacao } = useGame();
  const { t } = useIdioma();
  const termos = obterTermosUniverso(universo);
  const [alterando, setAlterando] = useState(null);

  async function mudarRelacao(npcId, acao) {
    if (alterando) {
      return;
    }
    setAlterando(`${npcId}:${acao}`);
    const resultado = await alterarRelacao(npcId, acao);
    setAlterando(null);
    if (!resultado?.ok) {
      Alert.alert(t('relacoes.title'), t('relacoes.relationError'));
      return;
    }
    Alert.alert(t('relacoes.title'), t('relacoes.relationSaved'));
  }
  const jogador = mundo?.jogador || {};
  const base = campanha?.inicio || {};

  const tripulacao = [
    ...(Array.isArray(jogador.tripulacao) ? jogador.tripulacao : []),
  ].map(id => nomeDe(universo, id)).filter(Boolean);
  if (!tripulacao.length && base.tripulacao) {
    tripulacao.push(base.tripulacao);
  }

  const aliados = (Array.isArray(jogador.aliados) ? jogador.aliados : [])
    .map(id => nomeDe(universo, id))
    .filter(Boolean);
  const inimigos = (Array.isArray(jogador.inimigos) ? jogador.inimigos : [])
    .map(id => nomeDe(universo, id))
    .filter(Boolean);

  const conhecidos = Object.entries(mundo?.personagens || {})
    .map(([id, estado]) => {
      const memorias = Array.isArray(estado?.memorias)
        ? estado.memorias
            .map(item => (typeof item === 'string' ? item : item?.texto))
            .filter(Boolean)
            .slice(-2)
        : [];
      return {
        id,
        nome: nomeDe(universo, id),
        papel: universo?.knowledge?.getNPC?.(id)?.papel || null,
        hostil: Boolean(estado?.hostil),
        aliado: Boolean(estado?.aliado),
        vivo: estado?.vivo !== false,
        memorias,
      };
    })
    .filter(
      item => item.hostil || item.aliado || item.memorias.length > 0,
    )
    .sort((a, b) => {
      const peso = x => (x.hostil ? 2 : x.aliado ? 1 : 0);
      return peso(b) - peso(a) || a.nome.localeCompare(b.nome);
    });

  const local = universo?.knowledge?.getIsland?.(jogador.localAtual);

  function etiquetaRelacao(item) {
    if (!item.vivo) {
      return { texto: '✝', cor: tema.textoSecundario };
    }
    if (item.hostil) {
      return { texto: t('relacoes.hostile'), cor: tema.vida };
    }
    if (item.aliado) {
      return { texto: t('relacoes.ally'), cor: tema.sucesso };
    }
    return { texto: t('relacoes.neutral'), cor: tema.textoSecundario };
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
        <View style={[estilos.hero, { backgroundColor: tema.primaria }]}>
          <View
            style={[
              estilos.heroCirculo,
              { backgroundColor: comAlfa(tema.secundaria, 0.65) },
            ]}
          />
          <Ionicons name="people" size={28} color="#FFFFFF" style={estilos.heroEmoji} />
          <Text style={estilos.heroTitulo}>{t('relacoes.title')}</Text>
          <Text style={estilos.heroSubtitulo}>{t('relacoes.subtitle')}</Text>
        </View>

        <View style={estilos.secao}>
          <TituloSecao tema={tema}>{t('relacoes.crew')}</TituloSecao>
          <Cartao tema={tema} style={estilos.cartao}>
            {tripulacao.length ? (
              <View style={estilos.tags}>
                {tripulacao.map(nome => (
                  <Etiqueta
                    key={nome}
                    texto={nome}
                    cor={tema.acento || tema.primaria}
                    fundo={comAlfa(tema.acento || tema.primaria, 0.1)}
                  />
                ))}
              </View>
            ) : (
              <Text style={[estilos.vazio, { color: tema.textoSecundario }]}>
                {t('relacoes.crewEmpty')}
              </Text>
            )}
            <View style={estilos.linhasInfo}>
              <View style={estilos.linhaInfo}>
                <Text style={[estilos.rotulo, { color: tema.textoSecundario }]}>
                  {t('relacoes.island')}
                </Text>
                <Text style={[estilos.valor, { color: tema.texto }]}>
                  {local?.nome || base.localNome || '—'}
                </Text>
              </View>
              <View style={estilos.linhaInfo}>
                <Text style={[estilos.rotulo, { color: tema.textoSecundario }]}>
                  {t('relacoes.bounty')}
                </Text>
                <Text style={[estilos.valor, { color: tema.dourado }]}>
                  {Math.round(Number(jogador.recompensa) || 0).toLocaleString(
                    'pt-BR',
                  )}{' '}
                  {termos.unidadeRecompensa}
                </Text>
              </View>
            </View>
          </Cartao>
        </View>

        {aliados.length ? (
          <View style={estilos.secao}>
            <TituloSecao tema={tema}>{t('relacoes.allies')}</TituloSecao>
            <View style={estilos.tags}>
              {aliados.map(nome => (
                <Etiqueta
                  key={`aliado-${nome}`}
                  texto={nome}
                  cor={tema.sucesso}
                  fundo={comAlfa(tema.sucesso, 0.12)}
                />
              ))}
            </View>
          </View>
        ) : null}

        {inimigos.length ? (
          <View style={estilos.secao}>
            <TituloSecao tema={tema}>{t('relacoes.enemies')}</TituloSecao>
            <View style={estilos.tags}>
              {inimigos.map(nome => (
                <Etiqueta
                  key={`inimigo-${nome}`}
                  texto={nome}
                  cor={tema.vida}
                  fundo={comAlfa(tema.vida, 0.12)}
                />
              ))}
            </View>
          </View>
        ) : null}

        <View style={estilos.secao}>
          <TituloSecao tema={tema}>{t('relacoes.npcs')}</TituloSecao>
          {conhecidos.length === 0 ? (
            <Cartao tema={tema} style={estilos.cartao}>
              <Text style={[estilos.vazio, { color: tema.textoSecundario }]}>
                {t('relacoes.empty')}
              </Text>
            </Cartao>
          ) : (
            <View style={estilos.lista}>
              {conhecidos.map(item => {
                const relacao = etiquetaRelacao(item);
                return (
                  <Cartao key={item.id} tema={tema}>
                    <View style={estilos.linhaTopo}>
                      <View style={estilos.infoNome}>
                        <Text style={[estilos.nome, { color: tema.texto }]}>
                          {item.nome}
                        </Text>
                        {item.papel ? (
                          <Text
                            style={[
                              estilos.papel,
                              { color: tema.textoSecundario },
                            ]}
                          >
                            {item.papel}
                          </Text>
                        ) : null}
                      </View>
                      <Etiqueta
                        texto={relacao.texto}
                        cor={relacao.cor}
                        fundo={comAlfa(relacao.cor, 0.12)}
                      />
                    </View>
                    {item.memorias.map((memoria, indice) => (
                      <Text
                        key={`${item.id}-${indice}`}
                        style={[
                          estilos.memoria,
                          { color: tema.textoSecundario },
                        ]}
                      >
                        • {memoria}
                      </Text>
                    ))}
                    {item.vivo ? (
                      <View style={estilos.acoesRelacao}>
                        {[
                          ['recrutar', 'relacoes.recruit'],
                          ['aliado', 'relacoes.makeAlly'],
                          ['inimigo', 'relacoes.makeEnemy'],
                          ['neutro', 'relacoes.neutralize'],
                        ].map(([acao, chave]) => {
                          const ativo =
                            (acao === 'recrutar' &&
                              (jogador.tripulacao || []).includes(item.id)) ||
                            (acao === 'aliado' &&
                              item.aliado &&
                              !(jogador.tripulacao || []).includes(item.id)) ||
                            (acao === 'inimigo' && item.hostil) ||
                            (acao === 'neutro' &&
                              !item.aliado &&
                              !item.hostil);
                          const ocupado = alterando === `${item.id}:${acao}`;
                          return (
                            <Pressable
                              key={acao}
                              accessibilityRole="button"
                              accessibilityState={{ selected: ativo }}
                              disabled={Boolean(alterando)}
                              onPress={() => mudarRelacao(item.id, acao)}
                              style={[
                                estilos.botaoRelacao,
                                {
                                  borderColor: ativo
                                    ? (tema.acento || tema.primaria)
                                    : tema.borda,
                                  backgroundColor: ativo
                                    ? comAlfa(tema.acento || tema.primaria, 0.12)
                                    : tema.superficie,
                                },
                                alterando ? estilos.botaoRelacaoOcupado : null,
                              ]}
                            >
                              <Text
                                style={[
                                  estilos.botaoRelacaoTexto,
                                  {
                                    color: ativo
                                      ? (tema.acento || tema.primaria)
                                      : tema.textoSecundario,
                                  },
                                ]}
                              >
                                {ocupado ? '…' : t(chave)}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    ) : null}
                  </Cartao>
                );
              })}
            </View>
          )}
        </View>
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
    borderRadius: 24,
    padding: ESPACO.xl,
    overflow: 'hidden',
  },
  heroCirculo: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    top: -80,
    right: -50,
  },
  heroEmoji: {
    fontSize: 32,
  },
  heroTitulo: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '900',
    marginTop: ESPACO.xs,
  },
  heroSubtitulo: {
    color: 'rgba(255,255,255,0.84)',
    fontSize: FONTE.pequena,
    lineHeight: 19,
    marginTop: 4,
  },
  secao: {
    marginTop: ESPACO.xl,
  },
  cartao: {
    marginTop: ESPACO.md,
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: ESPACO.xs,
    marginTop: ESPACO.md,
  },
  vazio: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
  },
  linhasInfo: {
    marginTop: ESPACO.md,
    gap: ESPACO.sm,
  },
  linhaInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: ESPACO.md,
  },
  rotulo: {
    fontSize: FONTE.pequena,
    fontWeight: '700',
  },
  valor: {
    fontSize: FONTE.pequena,
    fontWeight: '800',
  },
  lista: {
    gap: ESPACO.sm,
    marginTop: ESPACO.md,
  },
  linhaTopo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: ESPACO.sm,
  },
  infoNome: {
    flex: 1,
  },
  nome: {
    fontSize: FONTE.corpo,
    fontWeight: '800',
  },
  papel: {
    fontSize: 11,
    marginTop: 2,
  },
  memoria: {
    fontSize: FONTE.pequena,
    lineHeight: 18,
    marginTop: ESPACO.xs,
  },
  acoesRelacao: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: ESPACO.xs,
    marginTop: ESPACO.md,
  },
  botaoRelacao: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: ESPACO.sm + 2,
    paddingVertical: 5,
  },
  botaoRelacaoTexto: {
    fontSize: 10,
    fontWeight: '800',
  },
  botaoRelacaoOcupado: {
    opacity: 0.55,
  },
});
