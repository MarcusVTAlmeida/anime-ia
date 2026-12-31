import React, { useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import Text from '../ui/Texto';
import { SafeAreaView } from 'react-native-safe-area-context';
import { version as APP_VERSION } from '../../package.json';
import { getUniverso, UNIVERSO_PADRAO } from '../universes';
import { IDIOMAS, useIdioma } from '../i18n';
import {
  Botao,
  Cartao,
  Etiqueta,
  TituloSecao,
} from '../ui/components';
import { ESPACO, FONTE, comAlfa, obterTema } from '../ui/tema';
import { abrirOpcoesPrivacidadeAnuncios } from '../ads/ads';
import IconeApp from '../ui/IconeApp';
import { listarCreditosMusica } from '../services/audio';

const EMAIL_CONTATO = 'marcusvta1134@gmail.com';

const PONTOS_PRIVACIDADE = [
  'sobre.p1',
  'sobre.p2',
  'sobre.p3',
  'sobre.p4',
  'sobre.p5',
  'sobre.p6',
];

export default function SobreScreen({ route }) {
  const universoId = route.params?.universoId || UNIVERSO_PADRAO;
  const tema = obterTema(getUniverso(universoId));
  const { t, idioma, definirIdioma } = useIdioma();
  const [creditosMusica, setCreditosMusica] = useState([]);

  useEffect(() => {
    let ativo = true;
    listarCreditosMusica()
      .then(lista => {
        if (ativo) {
          setCreditosMusica(lista);
        }
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, []);

  async function abrirPrivacidadeAnuncios() {
    const aberto = await abrirOpcoesPrivacidadeAnuncios();
    if (!aberto) {
      Alert.alert(t('sobre.adPrivacy'), t('sobre.adPrivacyUnavailable'));
    }
  }

  async function falarSobrePrivacidade() {
    const url = `mailto:${EMAIL_CONTATO}?subject=${encodeURIComponent(
      'Privacidade — AnimeIA',
    )}`;
    try {
      await Linking.openURL(url);
    } catch {
      // Se não houver app de e-mail, o endereço continua visível na tela.
    }
  }

  return (
    <SafeAreaView
      style={[estilos.tela, { backgroundColor: tema.fundo }]}
      edges={['left', 'right', 'bottom']}
    >
      <ScrollView
        contentContainerStyle={estilos.conteudo}
        showsVerticalScrollIndicator={false}
      >
        <View style={[estilos.hero, { backgroundColor: tema.primaria }]}>
          <IconeApp tamanho={60} raio={18} style={estilos.emblema} />
          <Text style={estilos.titulo}>AnimeIA</Text>
          <Text style={estilos.subtitulo}>{t('login.tagline')}</Text>
          <View style={estilos.tags}>
            <Etiqueta
              texto={t('sobre.version', { version: APP_VERSION })}
              cor="#FFFFFF"
              fundo={comAlfa('#FFFFFF', 0.18)}
            />
            <Etiqueta
              texto={t('sobre.fanTag')}
              cor="#FFFFFF"
              fundo={comAlfa('#FFFFFF', 0.18)}
            />
          </View>
          <Text style={estilos.creditos}>{t('sobre.artCredits')}</Text>
        </View>

        <Text style={[estilos.texto, { color: tema.textoSecundario }]}>
          {t('sobre.desc')}
        </Text>

        <View style={estilos.secao}>
          <TituloSecao tema={tema}>{t('sobre.language')}</TituloSecao>
          <View style={estilos.idiomas}>
            {IDIOMAS.map(item => {
              const ativo = item.id === idioma;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: ativo }}
                  onPress={() => definirIdioma(item.id)}
                  style={[
                    estilos.idioma,
                    {
                      borderColor: ativo ? (tema.acento || tema.primaria) : tema.borda,
                      backgroundColor: ativo
                        ? comAlfa(tema.acento || tema.primaria, 0.08)
                        : tema.superficie,
                    },
                  ]}
                >
                  <Text
                    style={[
                      estilos.idiomaTexto,
                      { color: ativo ? (tema.acento || tema.primaria) : tema.texto },
                    ]}
                  >
                    {item.nome}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[estilos.ajuda, { color: tema.textoSecundario }]}>
            {t('sobre.langHint')}
          </Text>
        </View>

        <View style={estilos.secao}>
          <TituloSecao tema={tema}>{t('sobre.privacyTitle')}</TituloSecao>
          <Cartao tema={tema}>
            {PONTOS_PRIVACIDADE.map((chave, indice) => (
              <View key={chave}>
                {indice > 0 ? <View style={estilos.divisor} /> : null}
                <View style={estilos.linhaPonto}>
                  <View
                    style={[
                      estilos.marcador,
                      { backgroundColor: tema.secundaria },
                    ]}
                  />
                  <Text style={[estilos.ponto, { color: tema.texto }]}>
                    {t(chave)}
                  </Text>
                </View>
              </View>
            ))}
          </Cartao>
          <Text style={[estilos.ajuda, { color: tema.textoSecundario }]}>
            {t('sobre.deletePrefix')} {'\n'}
            <Text style={[estilos.email, { color: tema.acento || tema.primaria }]}>
              {EMAIL_CONTATO}
            </Text>
            . {t('sobre.deleteSuffix')}
          </Text>
          <Botao
            titulo={t('sobre.contact')}
            tema={tema}
            tipo="secundario"
            onPress={falarSobrePrivacidade}
            style={estilos.botao}
          />
          <Botao
            titulo={t('sobre.adPrivacy')}
            tema={tema}
            tipo="fantasma"
            onPress={abrirPrivacidadeAnuncios}
            style={estilos.botao}
          />
        </View>

        {creditosMusica.length > 0 ? (
          <View style={estilos.secao}>
            <TituloSecao tema={tema}>{t('sobre.musicCredits')}</TituloSecao>
            <Cartao tema={tema}>
              {creditosMusica.map((item, indice) => (
                <View key={item.id}>
                  {indice > 0 ? <View style={estilos.divisor} /> : null}
                  <Text style={[estilos.ponto, { color: tema.texto }]}>
                    {item.attribution ||
                      `${item.titulo} — ${item.autor} (${item.licenca})`}
                  </Text>
                </View>
              ))}
            </Cartao>
          </View>
        ) : null}

        <View style={estilos.secao}>
          <TituloSecao tema={tema}>{t('sobre.fanTitle')}</TituloSecao>
          <Cartao tema={tema}>
            <Text style={[estilos.aviso, { color: tema.texto }]}>
              {t('sobre.fanText')}
            </Text>
          </Cartao>
        </View>

        <Text style={[estilos.rodape, { color: tema.textoSecundario }]}>
          {t('sobre.rodape', { version: APP_VERSION })}
        </Text>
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
    borderRadius: 20,
    padding: ESPACO.xl,
    overflow: 'hidden',
  },
  emblema: {
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.26)',
  },
  creditos: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 10,
    lineHeight: 14,
    marginTop: ESPACO.sm,
  },
  titulo: {
    color: '#FFFFFF',
    fontSize: FONTE.grande,
    fontWeight: '900',
    marginTop: ESPACO.sm,
  },
  subtitulo: {
    color: 'rgba(255,255,255,0.84)',
    fontSize: FONTE.corpo,
    fontWeight: '600',
    marginTop: 2,
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: ESPACO.sm,
    marginTop: ESPACO.md,
  },
  texto: {
    fontSize: FONTE.corpo,
    lineHeight: 22,
    marginTop: ESPACO.lg,
  },
  secao: {
    marginTop: ESPACO.xl,
  },
  idiomas: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: ESPACO.sm,
    marginTop: ESPACO.md,
  },
  idioma: {
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: ESPACO.lg,
    paddingVertical: ESPACO.sm,
    minWidth: 96,
    alignItems: 'center',
  },
  idiomaTexto: {
    fontSize: FONTE.pequena,
    fontWeight: '800',
  },
  linhaPonto: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: ESPACO.sm,
    paddingVertical: ESPACO.sm,
  },
  divisor: {
    height: 1,
    backgroundColor: '#E2D9C8',
  },
  marcador: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 7,
  },
  ponto: {
    flex: 1,
    fontSize: FONTE.pequena,
    lineHeight: 19,
  },
  ajuda: {
    fontSize: FONTE.pequena,
    lineHeight: 19,
    marginTop: ESPACO.sm,
  },
  email: {
    fontWeight: '700',
  },
  botao: {
    marginTop: ESPACO.md,
  },
  aviso: {
    fontSize: FONTE.pequena,
    lineHeight: 20,
  },
  rodape: {
    fontSize: 10,
    textAlign: 'center',
    marginTop: ESPACO.xxl,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
});
