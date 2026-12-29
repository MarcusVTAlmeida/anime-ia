import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import Text from '../ui/Texto';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useGame } from '../navigation/GameContext';
import { useIdioma } from '../i18n';
import { XP_POR_NIVEL, ehItemConsumivel } from '../engine/estado';
import { calcularPontosDisponiveis } from '../engine/regras';
import {
  BarraVida,
  Botao,
  Cartao,
  Etiqueta,
  Rotulo,
  TituloSecao,
} from '../ui/components';
import {
  armasDoInventario,
  classificarArma,
  formatarNumero,
  nomeDoNivelHaki,
  rotulosDeHaki,
} from '../ui/poderes';
import { obterTermosUniverso } from '../universes/termos';
import { ESPACO, FONTE, RAIO, comAlfa } from '../ui/tema';

export default function FichaScreen({ navigation }) {
  const {
    universo,
    tema,
    carregando,
    erroCarga,
    personagem,
    campanha,
    mundo,
    usarItem,
    editarPersonagem,
  } = useGame();
  const { t, idioma, traduzir: tr } = useIdioma();
  const termos = obterTermosUniverso(universo);
  const rotulosHaki = rotulosDeHaki(termos);
  const [editarAberto, setEditarAberto] = useState(false);
  const [rascunho, setRascunho] = useState(null);
  const [salvandoEdicao, setSalvandoEdicao] = useState(false);

  if (carregando) {
    return (
      <SafeAreaView
        style={[estilos.tela, { backgroundColor: tema.fundo }]}
        edges={['left', 'right']}
      >
        <View style={estilos.centro}>
          <ActivityIndicator size="large" color={tema.acento || tema.primaria} />
          <Text style={[estilos.statusTexto, { color: tema.textoSecundario }]}>
            Consultando a ficha...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (erroCarga || !personagem) {
    return (
      <SafeAreaView
        style={[estilos.tela, { backgroundColor: tema.fundo }]}
        edges={['left', 'right']}
      >
        <View style={estilos.centro}>
          <Text style={[estilos.statusTitulo, { color: tema.texto }]}>
            Ficha indisponível
          </Text>
          <Text style={[estilos.statusTexto, { color: tema.textoSecundario }]}>
            {erroCarga || 'Personagem não carregado.'}
          </Text>
          <Botao
            titulo="Voltar"
            tema={tema}
            onPress={() => navigation.goBack()}
            style={estilos.botaoStatus}
          />
        </View>
      </SafeAreaView>
    );
  }

  const config = universo.config;
  const estilo = config.estilosDeLuta.find(
    item => item.id === personagem.estiloLutaId,
  );
  const atributoPrincipal = estilo?.atributoPrincipal;
  const jogador = mundo?.jogador || {};
  const frutaId = jogador.fruta;
  const fruta = frutaId ? universo.knowledge?.getFruta?.(frutaId) : null;
  const origemNome = jogador.origemNome || null;
  const origemDescricao = jogador.origemDescricao || '';
  const tracosJogador = Array.isArray(jogador.tracos) ? jogador.tracos : [];
  const podeUsarEnergia = jogador.podeUsarEnergia !== false;
  const haki = jogador.haki || {};
  const armas = armasDoInventario(personagem.inventario);
  const recompensa = Number(jogador.recompensa) || 0;
  const xpAtual = Math.max(0, Number(personagem.xp) || 0);
  const nivelAtual = Math.max(1, Number(personagem.nivel) || 1);
  const progressoXp = xpAtual % XP_POR_NIVEL;
  const xpRestante = XP_POR_NIVEL - progressoXp;
  const turnosCampanha = Number(campanha?.memoria?.totalTurnos) || 0;
  const dominioFruta = Math.min(100, turnosCampanha * 4);
  const capa =
    universo.capas?.capaDaAventura?.(personagem.id || personagem.nome) || null;
  const concluidas =
    campanha?.missoes?.filter(missao => missao.status === 'concluida').length ||
    0;
  const totalMissoes = campanha?.missoes?.length || 0;
  const atributosDefinicoes = config.atributos || [];
  const estilosDefinicoes = config.estilosDeLuta || [];
  const pontosEdicao = rascunho
    ? calcularPontosDisponiveis(rascunho.atributos, universo)
    : 0;

  function abrirEdicao() {
    setRascunho({
      nome: personagem.nome,
      estiloLutaId: personagem.estiloLutaId,
      atributos: { ...(personagem.atributos || {}) },
    });
    setEditarAberto(true);
  }

  function ajustarAtributoEdicao(chave, delta) {
    setRascunho(atual => {
      if (!atual) {
        return atual;
      }
      const valor = Number(atual.atributos?.[chave]) || config.criacao.atributoMin;
      const proximo = valor + delta;
      if (
        proximo < config.criacao.atributoMin ||
        proximo > config.criacao.atributoMax
      ) {
        return atual;
      }
      const restantes = calcularPontosDisponiveis(
        atual.atributos,
        universo,
      );
      if (delta > 0 && restantes <= 0) {
        return atual;
      }
      return {
        ...atual,
        atributos: { ...atual.atributos, [chave]: proximo },
      };
    });
  }

  async function salvarEdicao() {
    if (!rascunho || salvandoEdicao) {
      return;
    }
    setSalvandoEdicao(true);
    const resultado = await editarPersonagem(rascunho);
    setSalvandoEdicao(false);
    if (resultado?.ok) {
      setEditarAberto(false);
      Alert.alert(
        tr('Personagem atualizado'),
        tr('As alterações foram salvas.'),
      );
      return;
    }
    Alert.alert(
      tr('Não foi possível salvar'),
      (resultado?.erros || []).join('\n') || tr('Revise os dados e tente novamente.'),
    );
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
        <View style={[estilos.cabecalho, { backgroundColor: tema.primaria }]}>
          {capa ? (
            <>
              <Image source={capa} style={estilos.cabecalhoImagem} />
              <View style={estilos.cabecalhoScrim} />
            </>
          ) : (
            <View
              style={[
                estilos.cabecalhoCirculo,
                { backgroundColor: comAlfa('#FFFFFF', 0.09) },
              ]}
            />
          )}

          <View
            style={[
              estilos.avatar,
              { backgroundColor: comAlfa('#FFFFFF', 0.16) },
            ]}
          >
            <Text style={estilos.avatarTexto}>
              {personagem.nome.slice(0, 1).toUpperCase()}
            </Text>
          </View>
          <View style={estilos.cabecalhoInfo}>
            <Text style={estilos.nome}>{personagem.nome}</Text>
            <Text style={estilos.estilo}>
              {estilo?.nome || 'Estilo desconhecido'}
            </Text>
            <View style={estilos.cabecalhoTags}>
              <Etiqueta
                texto={`NÍVEL ${personagem.nivel || 1}`}
                cor="#FFFFFF"
                fundo={comAlfa('#FFFFFF', 0.18)}
              />
              <Etiqueta
                texto={`${totalMissoes} MISSÕES`}
                cor="#FFFFFF"
                fundo={comAlfa('#FFFFFF', 0.18)}
              />
            </View>
          </View>
        </View>

        <Botao
          titulo={`✏️ ${tr('Editar personagem')}`}
          tema={tema}
          tipo="secundario"
          onPress={abrirEdicao}
          style={estilos.botaoEditar}
        />

        {campanha?.modoCriativo || campanha?.objetivoCentral ? (
          <Cartao tema={tema} style={estilos.bloco}>
            <View style={estilos.linhaObjetivo}>
              <Rotulo tema={tema}>
                {tr('Objetivo da jornada').toUpperCase()}
              </Rotulo>
              {campanha?.objetivoConcluido ? (
                <Etiqueta
                  texto={tr('Concluído')}
                  cor={tema.sucesso}
                  fundo={comAlfa(tema.sucesso, 0.12)}
                />
              ) : null}
            </View>
            <Text style={[estilos.textoObjetivo, { color: tema.texto }]}>
              {campanha?.modoCriativo
                ? campanha.objetivoCriativo
                : campanha?.objetivoCentral}
            </Text>
            {campanha?.objetivoUltimoMarco ? (
              <Text
                style={[
                  estilos.marcoObjetivo,
                  { color: tema.textoSecundario },
                ]}
              >
                {`${tr('Último marco')}: ${campanha.objetivoUltimoMarco}`}
              </Text>
            ) : null}
          </Cartao>
        ) : null}

        <Cartao tema={tema} style={estilos.bloco}>
          <View style={estilos.linhaVida}>
            <View>
              <Rotulo tema={tema}>PONTOS DE VIDA</Rotulo>
              <Text style={[estilos.vidaValor, { color: tema.texto }]}>
                {personagem.vida}
                <Text
                  style={[estilos.vidaMaxima, { color: tema.textoSecundario }]}
                >
                  {' '}
                  / {personagem.vidaMaxima}
                </Text>
              </Text>
            </View>
            <Text style={[estilos.percentual, { color: tema.textoSecundario }]}>
              {Math.round(
                (personagem.vida / Math.max(1, personagem.vidaMaxima)) * 100,
              )}
              %
            </Text>
          </View>
          <BarraVida
            vida={personagem.vida}
            vidaMaxima={personagem.vidaMaxima}
            tema={tema}
            altura={14}
          />
        </Cartao>

        <View style={estilos.secao}>
          <TituloSecao tema={tema}>Poderes</TituloSecao>
          <Cartao tema={tema} style={estilos.poderes}>
            {origemNome ? (
              <>
                <View
                  style={[
                    estilos.blocoPoder,
                    {
                      backgroundColor: comAlfa(tema.dourado, 0.08),
                      borderColor: comAlfa(tema.dourado, 0.28),
                    },
                  ]}
                >
                  <Text
                    style={[estilos.rotuloPoder, { color: tema.textoSecundario }]}
                  >
                    {tr('Origem').toUpperCase()}
                  </Text>
                  <Text style={[estilos.valorPoder, { color: tema.texto }]}>
                    {tr(origemNome)}
                  </Text>
                  {origemDescricao ? (
                    <Text
                      style={[
                        estilos.detalhePoder,
                        { color: tema.textoSecundario },
                      ]}
                    >
                      {tr(origemDescricao)}
                    </Text>
                  ) : null}
                </View>
                <View
                  style={[estilos.divisor, { backgroundColor: tema.borda }]}
                />
              </>
            ) : null}

            {tracosJogador.length ? (
              <>
                <View
                  style={[
                    estilos.blocoPoder,
                    {
                      backgroundColor: comAlfa(tema.secundaria, 0.07),
                      borderColor: comAlfa(tema.secundaria, 0.24),
                    },
                  ]}
                >
                  <Text
                    style={[estilos.rotuloPoder, { color: tema.textoSecundario }]}
                  >
                    {tr('Traços raros').toUpperCase()}
                  </Text>
                  {tracosJogador.map(traco => (
                    <View key={traco.id} style={estilos.tracoItem}>
                      <Text
                        style={[estilos.valorPoder, { color: tema.texto }]}
                      >
                        {tr(traco.nome)}
                      </Text>
                      {traco.descricao ? (
                        <Text
                          style={[
                            estilos.detalhePoder,
                            { color: tema.textoSecundario },
                          ]}
                        >
                          {tr(traco.descricao)}
                        </Text>
                      ) : null}
                    </View>
                  ))}
                </View>
                <View
                  style={[estilos.divisor, { backgroundColor: tema.borda }]}
                />
              </>
            ) : null}

            <View
              style={[
                estilos.blocoPoder,
                {
                  backgroundColor: comAlfa(tema.acento || tema.primaria, 0.05),
                  borderColor: comAlfa(tema.acento || tema.primaria, 0.16),
                },
              ]}
            >
              <Text
                style={[estilos.rotuloPoder, { color: tema.textoSecundario }]}
              >
                {tr(termos.frutaLongo).toUpperCase()}
              </Text>
              <Text style={[estilos.valorPoder, { color: tema.texto }]}>
                {fruta?.nome ||
                  (podeUsarEnergia
                    ? 'Nenhuma'
                    : tr(termos.semEnergia))}
              </Text>
              {fruta?.tipo ? (
                <Text
                  style={[estilos.detalhePoder, { color: tema.textoSecundario }]}
                >
                  {fruta.tipo}
                </Text>
              ) : null}
              {fruta?.poder ? (
                <Text
                  style={[estilos.detalhePoder, { color: tema.textoSecundario }]}
                >
                  {fruta.poder}
                </Text>
              ) : null}
              {fruta ? (
                <Text style={[estilos.detalhePoder, { color: tema.secundaria }]}>
                  {t('ficha.belongsTo', { nome: personagem.nome })}
                </Text>
              ) : null}
              {fruta ? (
                <Text
                  style={[estilos.detalhePoder, { color: tema.textoSecundario }]}
                >
                  {t('ficha.mastery', {
                    label: idioma === 'pt' ? termos.maestria : '',
                    percent: dominioFruta,
                  })}
                </Text>
              ) : null}
            </View>

            <View style={[estilos.divisor, { backgroundColor: tema.borda }]} />

            <View
              style={[
                estilos.blocoPoder,
                {
                  backgroundColor: comAlfa(tema.secundaria, 0.06),
                  borderColor: comAlfa(tema.secundaria, 0.2),
                },
              ]}
            >
              <Text
                style={[estilos.rotuloPoder, { color: tema.textoSecundario }]}
              >
                {tr(termos.haki).toUpperCase()}
              </Text>
              {podeUsarEnergia ? rotulosHaki.map(tipo => {
                const nivel = Math.max(0, Number(haki[tipo.chave]) || 0);
                return (
                  <View key={tipo.chave} style={estilos.linhaHaki}>
                    <Text style={[estilos.nomeHaki, { color: tema.texto }]}>
                      {tipo.nome}
                    </Text>
                    <View style={estilos.niveisHaki}>
                      {[1, 2, 3, 4, 5].map(numero => (
                        <View
                          key={numero}
                          style={[
                            estilos.marcadorNivel,
                            {
                              backgroundColor:
                                numero <= nivel
                                  ? (tema.acento || tema.primaria)
                                  : comAlfa(tema.acento || tema.primaria, 0.14),
                            },
                          ]}
                        />
                      ))}
                    </View>
                    <Text
                      style={[estilos.valorHaki, { color: tema.textoSecundario }]}
                    >
                      {nomeDoNivelHaki(nivel, universo.knowledge)}
                    </Text>
                  </View>
                );
              }) : (
                <Text
                  style={[estilos.valorHaki, { color: tema.textoSecundario }]}
                >
                  {tr(termos.semEnergia)}
                </Text>
              )}
            </View>

            <View style={[estilos.divisor, { backgroundColor: tema.borda }]} />

            <View
              style={[
                estilos.blocoPoder,
                {
                  backgroundColor: comAlfa(tema.dourado || '#C9A227', 0.07),
                  borderColor: comAlfa(tema.dourado || '#C9A227', 0.28),
                },
              ]}
            >
              <Text
                style={[estilos.rotuloPoder, { color: tema.textoSecundario }]}
              >
                {tr(`${termos.arma}s`).toUpperCase()}
              </Text>
              {armas.length ? (
                armas.map((item, indice) => {
                  const classe = classificarArma(item);
                  return (
                    <View
                      key={`${item}-${indice}`}
                      style={estilos.armaLinha}
                    >
                      <Text
                        style={[estilos.textoArma, { color: tema.texto }]}
                      >
                        • {item}
                      </Text>
                      <Etiqueta
                        texto={classe.rotulo}
                        cor={
                          classe.nivel >= 3
                            ? tema.dourado || tema.primaria
                            : tema.textoSecundario
                        }
                        fundo={comAlfa(
                          classe.nivel >= 3
                            ? tema.dourado || tema.primaria
                            : tema.texto,
                          0.1,
                        )}
                      />
                    </View>
                  );
                })
              ) : (
                <Text
                  style={[estilos.detalhePoder, { color: tema.textoSecundario }]}
                >
                  Nenhuma arma equipada.
                </Text>
              )}
            </View>

            <View style={[estilos.divisor, { backgroundColor: tema.borda }]} />

            <View style={estilos.linhaInfo}>
              <Text
                style={[estilos.rotuloInfo, { color: tema.textoSecundario }]}
              >
                Recompensa
              </Text>
              <Text
                style={[
                  estilos.valorInfo,
                  { color: tema.dourado || tema.texto },
                ]}
              >
                {formatarNumero(recompensa)}{' '}
                {tr(termos.unidadeRecompensa)}
              </Text>
            </View>
          </Cartao>
        </View>

        <View style={estilos.secao}>
          <TituloSecao tema={tema}>Atributos</TituloSecao>
          <View style={estilos.gradeAtributos}>
            {config.atributos.map(atributo => {
              const principal = atributo.chave === atributoPrincipal;
              const minimo = Number(config.criacao?.atributoMin) || 3;
              const maximo = Number(config.criacao?.atributoMax) || 8;
              const valor =
                Number(personagem.atributos[atributo.chave]) || minimo;
              return (
                <View
                  key={atributo.chave}
                  style={[
                    estilos.cartaoAtributo,
                    {
                      backgroundColor: principal
                        ? comAlfa(tema.acento || tema.primaria, 0.07)
                        : tema.superficie,
                      borderColor: principal
                        ? comAlfa(tema.acento || tema.primaria, 0.35)
                        : tema.borda,
                    },
                  ]}
                >
                  <View style={estilos.atributoTopo}>
                    <Text
                      style={[estilos.valorAtributo, { color: tema.acento || tema.primaria }]}
                    >
                      {valor}
                    </Text>
                    {principal ? (
                      <Text style={[estilos.marcador, { color: tema.dourado }]}>
                        BASE
                      </Text>
                    ) : null}
                  </View>
                  <Text style={[estilos.nomeAtributo, { color: tema.texto }]}>
                    {atributo.nome}
                  </Text>
                  <View style={estilos.miniBarra}>
                    {Array.from(
                      { length: maximo - minimo + 1 },
                      (_, indice) => minimo + indice,
                    ).map(nivel => (
                      <View
                        key={nivel}
                        style={[
                          estilos.miniSegmento,
                          {
                            backgroundColor:
                              nivel <= valor
                                ? principal
                                  ? tema.dourado || tema.primaria
                                  : tema.primaria
                                : comAlfa(tema.texto, 0.1),
                          },
                        ]}
                      />
                    ))}
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        <View style={estilos.secao}>
          <View style={estilos.linhaTituloSecao}>
            <TituloSecao tema={tema}>Inventário</TituloSecao>
            <Text style={[estilos.contador, { color: tema.textoSecundario }]}>
              {personagem.inventario.length}{' '}
              {personagem.inventario.length === 1 ? 'item' : 'itens'}
            </Text>
          </View>
          <Cartao tema={tema} style={estilos.inventario}>
            {personagem.inventario.length === 0 ? (
              <Text
                style={[estilos.vazioTexto, { color: tema.textoSecundario }]}
              >
                Mochila vazia. Toda aventura começa assim.
              </Text>
            ) : (
              personagem.inventario.map((item, indice) => (
                <View
                  key={`${item}-${indice}`}
                  style={[
                    estilos.item,
                    { borderBottomColor: tema.borda },
                    indice === personagem.inventario.length - 1 &&
                      estilos.ultimoItem,
                  ]}
                >
                  <View
                    style={[
                      estilos.marcadorItem,
                      { backgroundColor: tema.secundaria },
                    ]}
                  />
                  <Text style={[estilos.textoItem, { color: tema.texto }]}>
                    {item}
                  </Text>
                  {ehItemConsumivel(item) &&
                  personagem.vida < personagem.vidaMaxima ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={tr(`Usar ${item}`)}
                      onPress={async () => {
                        const resultado = await usarItem(item);
                        if (resultado.ok) {
                          Alert.alert(
                            tr('Item usado'),
                            tr(`Você recuperou ${resultado.cura} de vida.`),
                          );
                        } else if (resultado.aviso) {
                          Alert.alert(tr('Item'), tr(resultado.aviso));
                        }
                      }}
                      style={[
                        estilos.usarItem,
                        { borderColor: comAlfa(tema.acento || tema.primaria, 0.35) },
                      ]}
                    >
                      <Text
                        style={[estilos.usarItemTexto, { color: tema.acento || tema.primaria }]}
                      >
                        Usar
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ))
            )}
          </Cartao>
        </View>

        <View style={estilos.secao}>
          <TituloSecao tema={tema}>Diário de bordo</TituloSecao>
          <Cartao tema={tema}>
            <View style={estilos.linhaInfo}>
              <Text
                style={[estilos.rotuloInfo, { color: tema.textoSecundario }]}
              >
                Moedas
              </Text>
              <Text style={[estilos.valorInfo, { color: tema.texto }]}>
                {personagem.moeda} {personagem.nomeMoeda}
              </Text>
            </View>
            <View style={[estilos.divisor, { backgroundColor: tema.borda }]} />
            <View style={estilos.linhaInfo}>
              <Text
                style={[estilos.rotuloInfo, { color: tema.textoSecundario }]}
              >
                Experiência
              </Text>
              <Text style={[estilos.valorInfo, { color: tema.texto }]}>
                {xpAtual} XP
              </Text>
            </View>
            <View
              style={[
                estilos.xpTrilho,
                { backgroundColor: comAlfa(tema.texto, 0.1) },
              ]}
            >
              <View
                style={[
                  estilos.xpPreenchimento,
                  {
                    width: `${Math.max(
                      0,
                      Math.min(100, (progressoXp / XP_POR_NIVEL) * 100),
                    )}%`,
                    backgroundColor: tema.dourado || tema.primaria,
                  },
                ]}
              />
            </View>
            <Text
              style={[estilos.xpDetalhe, { color: tema.textoSecundario }]}
            >
              {`Nível ${nivelAtual} · faltam ${xpRestante} XP para o próximo nível`}
            </Text>
            <View style={[estilos.divisor, { backgroundColor: tema.borda }]} />
            <View style={estilos.linhaInfo}>
              <Text
                style={[estilos.rotuloInfo, { color: tema.textoSecundario }]}
              >
                Turnos narrados
              </Text>
              <Text style={[estilos.valorInfo, { color: tema.texto }]}>
                {campanha?.memoria?.totalTurnos || 0}
              </Text>
            </View>
            <View style={[estilos.divisor, { backgroundColor: tema.borda }]} />
            <View style={estilos.linhaInfo}>
              <Text
                style={[estilos.rotuloInfo, { color: tema.textoSecundario }]}
              >
                Missões concluídas
              </Text>
              <Text style={[estilos.valorInfo, { color: tema.texto }]}>
                {concluidas}/{totalMissoes}
              </Text>
            </View>
          </Cartao>
        </View>

        <Text style={[estilos.rodape, { color: tema.textoSecundario }]}>
          {config.nome} · personagem salvo localmente
        </Text>
      </ScrollView>

      <Modal
        visible={editarAberto}
        transparent
        animationType="slide"
        onRequestClose={() => setEditarAberto(false)}
      >
        <KeyboardAvoidingView style={estilos.modalFundo} behavior="padding">
          <View
            style={[
              estilos.modalCartao,
              { backgroundColor: tema.superficie, borderColor: tema.borda },
            ]}
          >
            <View style={estilos.modalCabecalho}>
              <Text style={[estilos.modalTitulo, { color: tema.texto }]}>
                ✏️ {tr('Editar personagem')}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setEditarAberto(false)}
                hitSlop={10}
              >
                <Text style={[estilos.modalFechar, { color: tema.acento || tema.primaria }]}>
                  {tr('Fechar')}
                </Text>
              </Pressable>
            </View>
            {rascunho ? (
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                <Text
                  style={[estilos.rotuloInfo, { color: tema.textoSecundario }]}
                >
                  {tr('Nome do personagem')}
                </Text>
                <TextInput
                  value={rascunho.nome}
                  onChangeText={valor =>
                    setRascunho(atual =>
                      atual ? { ...atual, nome: valor } : atual,
                    )
                  }
                  maxLength={30}
                  placeholder={tr('Nome do personagem')}
                  placeholderTextColor={tema.textoSecundario}
                  style={[
                    estilos.modalEntrada,
                    {
                      color: tema.texto,
                      borderColor: tema.borda,
                      backgroundColor: comAlfa(tema.acento || tema.primaria, 0.03),
                    },
                  ]}
                />

                <Text
                  style={[
                    estilos.rotuloInfo,
                    { color: tema.textoSecundario, marginTop: ESPACO.md },
                  ]}
                >
                  {tr('Estilo de luta')}
                </Text>
                <View style={estilos.modalChips}>
                  {estilosDefinicoes.map(item => {
                    const ativo = rascunho.estiloLutaId === item.id;
                    return (
                      <Pressable
                        key={item.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected: ativo }}
                        onPress={() =>
                          setRascunho(atual =>
                            atual
                              ? { ...atual, estiloLutaId: item.id }
                              : atual,
                          )
                        }
                        style={[
                          estilos.modalChip,
                          {
                            borderColor: ativo ? (tema.acento || tema.primaria) : tema.borda,
                            backgroundColor: ativo
                              ? comAlfa(tema.acento || tema.primaria, 0.1)
                              : tema.superficie,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            estilos.modalChipTexto,
                            { color: ativo ? (tema.acento || tema.primaria) : tema.texto },
                          ]}
                        >
                          {tr(item.nome)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={estilos.modalLinhaTitulo}>
                  <Text
                    style={[estilos.rotuloInfo, { color: tema.textoSecundario }]}
                  >
                    {tr('Atributos')}
                  </Text>
                  <Text style={[estilos.rotuloInfo, { color: tema.acento || tema.primaria }]}>
                    {`${tr('Pontos disponíveis')}: ${pontosEdicao}`}
                  </Text>
                </View>
                {atributosDefinicoes.map(atributo => {
                  const valor =
                    Number(rascunho.atributos?.[atributo.chave]) ||
                    config.criacao.atributoMin;
                  return (
                    <View key={atributo.chave} style={estilos.modalAtributo}>
                      <Text
                        style={[estilos.modalAtributoNome, { color: tema.texto }]}
                      >
                        {tr(atributo.nome)}
                      </Text>
                      <View style={estilos.modalPassos}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={tr(`Diminuir ${atributo.nome}`)}
                          disabled={valor <= config.criacao.atributoMin}
                          onPress={() =>
                            ajustarAtributoEdicao(atributo.chave, -1)
                          }
                          style={[
                            estilos.modalPasso,
                            { borderColor: tema.borda },
                            valor <= config.criacao.atributoMin
                              ? estilos.desabilitado
                              : null,
                          ]}
                        >
                          <Text
                            style={[estilos.modalPassoTexto, { color: tema.acento || tema.primaria }]}
                          >
                            −
                          </Text>
                        </Pressable>
                        <Text
                          style={[estilos.modalAtributoValor, { color: tema.texto }]}
                        >
                          {valor}
                        </Text>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={tr(`Aumentar ${atributo.nome}`)}
                          disabled={
                            valor >= config.criacao.atributoMax ||
                            pontosEdicao <= 0
                          }
                          onPress={() =>
                            ajustarAtributoEdicao(atributo.chave, 1)
                          }
                          style={[
                            estilos.modalPasso,
                            { borderColor: tema.borda },
                            valor >= config.criacao.atributoMax ||
                            pontosEdicao <= 0
                              ? estilos.desabilitado
                              : null,
                          ]}
                        >
                          <Text
                            style={[estilos.modalPassoTexto, { color: tema.acento || tema.primaria }]}
                          >
                            +
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
                <Text style={[estilos.modalDica, { color: tema.textoSecundario }]}>
                  {tr(
                    'Mudar o estilo de luta não troca os itens do inventário. A vida máxima é recalculada pelos atributos.',
                  )}
                </Text>
                <View style={estilos.modalAcoes}>
                  <Botao
                    titulo={tr('Cancelar')}
                    tema={tema}
                    tipo="secundario"
                    onPress={() => setEditarAberto(false)}
                    desabilitado={salvandoEdicao}
                    style={estilos.modalBotao}
                  />
                  <Botao
                    titulo={
                      salvandoEdicao
                        ? tr('Salvando...')
                        : tr('Salvar alterações')
                    }
                    tema={tema}
                    onPress={salvarEdicao}
                    desabilitado={salvandoEdicao || pontosEdicao < 0 || !rascunho.nome.trim()}
                    style={estilos.modalBotao}
                  />
                </View>
              </ScrollView>
            ) : null}
          </View>
        </KeyboardAvoidingView>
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
  botaoStatus: {
    marginTop: ESPACO.lg,
    minWidth: 180,
  },
  conteudo: {
    padding: ESPACO.lg,
    paddingBottom: ESPACO.xxl,
  },
  cabecalho: {
    borderRadius: RAIO.lg,
    padding: ESPACO.xl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.md,
    overflow: 'hidden',
    position: 'relative',
    minHeight: 132,
    shadowColor: '#0A2A3A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 18,
    elevation: 5,
  },
  cabecalhoImagem: {
    ...StyleSheet.absoluteFillObject,
  },
  cabecalhoScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4, 22, 32, 0.5)',
  },
  cabecalhoCirculo: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
    top: -85,
    right: -50,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarTexto: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '900',
  },
  cabecalhoInfo: {
    flex: 1,
  },
  nome: {
    color: '#FFFFFF',
    fontSize: FONTE.titulo,
    fontWeight: '900',
  },
  estilo: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: FONTE.corpo,
    fontWeight: '600',
    marginTop: 2,
  },
  cabecalhoTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: ESPACO.sm,
    marginTop: ESPACO.sm,
  },
  bloco: {
    marginTop: ESPACO.md,
  },
  linhaObjetivo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: ESPACO.sm,
    marginBottom: ESPACO.xs,
  },
  textoObjetivo: {
    fontSize: FONTE.pequena,
    lineHeight: 20,
  },
  marcoObjetivo: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
    fontStyle: 'italic',
    marginTop: ESPACO.sm,
  },
  linhaVida: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: ESPACO.sm,
  },
  vidaValor: {
    fontSize: FONTE.grande,
    fontWeight: '900',
    marginTop: 2,
  },
  vidaMaxima: {
    fontSize: FONTE.corpo,
    fontWeight: '600',
  },
  percentual: {
    fontSize: FONTE.corpo,
    fontWeight: '800',
  },
  secao: {
    marginTop: ESPACO.xl,
  },
  poderes: {
    marginTop: ESPACO.md,
    paddingVertical: ESPACO.xs,
  },
  blocoPoder: {
    paddingVertical: ESPACO.md,
    paddingHorizontal: ESPACO.md,
    borderWidth: 1,
    borderRadius: 14,
  },
  rotuloPoder: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  valorPoder: {
    fontSize: FONTE.media,
    fontWeight: '900',
    marginTop: 2,
  },
  detalhePoder: {
    fontSize: FONTE.pequena,
    lineHeight: 18,
    marginTop: 2,
  },
  tracoItem: {
    marginTop: ESPACO.xs,
  },
  linhaHaki: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.sm,
    marginTop: ESPACO.xs,
  },
  nomeHaki: {
    flex: 1,
    fontSize: FONTE.pequena,
    fontWeight: '700',
  },
  niveisHaki: {
    flexDirection: 'row',
    gap: 3,
  },
  marcadorNivel: {
    width: 12,
    height: 12,
    borderRadius: 3,
  },
  valorHaki: {
    minWidth: 82,
    textAlign: 'right',
    fontSize: 11,
    fontWeight: '700',
  },
  armaLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ESPACO.sm,
    marginTop: ESPACO.xs,
  },
  textoArma: {
    flex: 1,
    fontSize: FONTE.corpo,
    lineHeight: 22,
    fontWeight: '600',
  },
  gradeAtributos: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: ESPACO.sm,
    marginTop: ESPACO.md,
  },
  cartaoAtributo: {
    width: '48%',
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: RAIO.md,
    padding: ESPACO.md,
  },
  atributoTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  valorAtributo: {
    fontSize: FONTE.grande,
    fontWeight: '900',
  },
  nomeAtributo: {
    fontSize: FONTE.corpo,
    fontWeight: '800',
    marginTop: 2,
  },
  miniBarra: {
    flexDirection: 'row',
    gap: 3,
    marginTop: ESPACO.sm,
  },
  miniSegmento: {
    flex: 1,
    height: 5,
    borderRadius: 3,
  },
  marcador: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  linhaTituloSecao: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  contador: {
    fontSize: FONTE.pequena,
    fontWeight: '600',
  },
  inventario: {
    marginTop: ESPACO.md,
    paddingVertical: ESPACO.xs,
  },
  vazioTexto: {
    fontSize: FONTE.corpo,
    lineHeight: 20,
    paddingVertical: ESPACO.md,
    fontStyle: 'italic',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.md,
    paddingVertical: ESPACO.md,
    borderBottomWidth: 1,
  },
  ultimoItem: {
    borderBottomWidth: 0,
  },
  marcadorItem: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  textoItem: {
    flex: 1,
    fontSize: FONTE.corpo,
    fontWeight: '600',
  },
  usarItem: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: ESPACO.md,
    paddingVertical: 4,
  },
  usarItemTexto: {
    fontSize: 11,
    fontWeight: '800',
  },
  xpTrilho: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: ESPACO.xs,
  },
  xpPreenchimento: {
    height: 8,
    borderRadius: 4,
  },
  xpDetalhe: {
    fontSize: 11,
    marginTop: ESPACO.xs,
  },
  linhaInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: ESPACO.md,
  },
  rotuloInfo: {
    fontSize: FONTE.pequena,
    fontWeight: '600',
  },
  valorInfo: {
    fontSize: FONTE.corpo,
    fontWeight: '800',
  },
  divisor: {
    height: 1,
    marginVertical: ESPACO.md,
  },
  rodape: {
    fontSize: 10,
    textAlign: 'center',
    marginTop: ESPACO.xl,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  botaoEditar: {
    marginTop: ESPACO.md,
    minHeight: 42,
  },
  modalFundo: {
    flex: 1,
    backgroundColor: 'rgba(2,20,31,0.55)',
    justifyContent: 'flex-end',
  },
  modalCartao: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    padding: ESPACO.lg,
    maxHeight: '88%',
  },
  modalCabecalho: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: ESPACO.md,
  },
  modalTitulo: {
    fontSize: FONTE.media,
    fontWeight: '900',
  },
  modalFechar: {
    fontSize: FONTE.pequena,
    fontWeight: '800',
  },
  modalEntrada: {
    borderWidth: 1,
    borderRadius: RAIO.md,
    minHeight: 44,
    paddingHorizontal: ESPACO.md,
    fontSize: FONTE.corpo,
    marginTop: ESPACO.xs,
  },
  modalChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: ESPACO.xs,
    marginTop: ESPACO.xs,
  },
  modalChip: {
    borderWidth: 1.5,
    borderRadius: RAIO.pilula,
    paddingHorizontal: ESPACO.md,
    paddingVertical: 6,
  },
  modalChipTexto: {
    fontSize: 12,
    fontWeight: '800',
  },
  modalLinhaTitulo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: ESPACO.lg,
    marginBottom: ESPACO.xs,
    gap: ESPACO.sm,
  },
  modalAtributo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  modalAtributoNome: {
    fontSize: FONTE.corpo,
    fontWeight: '700',
    flex: 1,
  },
  modalAtributoValor: {
    minWidth: 28,
    textAlign: 'center',
    fontSize: FONTE.corpo,
    fontWeight: '900',
  },
  modalPassos: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.sm,
  },
  modalPasso: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalPassoTexto: {
    fontSize: FONTE.media,
    fontWeight: '900',
  },
  modalDica: {
    fontSize: 11,
    lineHeight: 16,
    marginTop: ESPACO.sm,
  },
  modalAcoes: {
    flexDirection: 'row',
    gap: ESPACO.sm,
    marginTop: ESPACO.lg,
  },
  modalBotao: {
    flex: 1,
  },
  desabilitado: {
    opacity: 0.4,
  },
});
