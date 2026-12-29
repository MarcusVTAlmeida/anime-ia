import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useIdioma } from '../i18n';
import { obterUsuarioFirebase } from '../services/firebase';
import {
  atualizarPerfil,
  escolherFotoDoPerfil,
  limparCachePerfil,
  LIMITE_NOME,
  obterPerfil,
} from '../services/perfil';
import {
  alterarEmail,
  alterarSenha,
  excluirConta,
  sair,
} from '../services/authService';
import { desativarAcessoRapido } from '../services/acessoRapido';
import { getUniverso, UNIVERSO_PADRAO } from '../universes';
import { obterTema } from '../ui/tema';
import Avatar from '../ui/Avatar';
import { Botao, Cartao, Rotulo, TituloSecao } from '../ui/components';
import { ESPACO, FONTE, RAIO, comAlfa } from '../ui/tema';
import useAlturaCabecalho from '../ui/useAlturaCabecalho';

function campoStyle(tema) {
  return [
    estilos.entrada,
    {
      color: tema.texto,
      borderColor: tema.borda,
      backgroundColor: comAlfa(tema.acento || tema.primaria, 0.03),
    },
  ];
}

export default function ContaScreen({ navigation, route }) {
  const universoId = route.params?.universoId || UNIVERSO_PADRAO;
  const tema = obterTema(getUniverso(universoId) || null);
  const { t, traduzir: tr } = useIdioma();
  const alturaCabecalho = useAlturaCabecalho();

  const [usuario, setUsuario] = useState(() => obterUsuarioFirebase());
  const [perfil, setPerfil] = useState(null);
  const [nome, setNome] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState(null);
  const [erro, setErro] = useState(null);
  const [modal, setModal] = useState(null);
  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [novoEmail, setNovoEmail] = useState('');
  const [processando, setProcessando] = useState(false);
  const [erroModal, setErroModal] = useState(null);

  const carregar = useCallback(async () => {
    const atual = obterUsuarioFirebase();
    setUsuario(atual);
    setMensagem(null);
    setErro(null);
    if (!atual?.uid) {
      setPerfil(null);
      setCarregando(false);
      return;
    }
    setCarregando(true);
    const dados = await obterPerfil({ atualizar: true });
    setPerfil(dados);
    setNome(dados?.nome || '');
    setCarregando(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      carregar();
    }, [carregar]),
  );

  function irParaLogin() {
    if (typeof navigation.reset === 'function') {
      navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
      return;
    }
    navigation.navigate('Login', { universoId });
  }

  async function alterarFoto() {
    setMensagem(null);
    setErro(null);
    const escolha = await escolherFotoDoPerfil();
    if (escolha.cancelado) {
      return;
    }
    if (!escolha.ok) {
      setErro(
        escolha.motivo === 'fotoGrande'
          ? t('conta.photoBig')
          : t('conta.photoError'),
      );
      return;
    }
    setSalvando(true);
    const resultado = await atualizarPerfil({ foto: escolha.foto });
    setSalvando(false);
    if (!resultado.ok) {
      setErro(t('conta.photoError'));
      return;
    }
    setPerfil(resultado.perfil);
    setMensagem(t('conta.photoSaved'));
  }

  async function removerFoto() {
    setMensagem(null);
    setErro(null);
    setSalvando(true);
    const resultado = await atualizarPerfil({ foto: '' });
    setSalvando(false);
    if (!resultado.ok) {
      setErro(t('conta.photoError'));
      return;
    }
    setPerfil(resultado.perfil);
    setMensagem(t('conta.photoSaved'));
  }

  async function salvarNome() {
    setMensagem(null);
    setErro(null);
    const limpo = String(nome || '').trim();
    if (limpo.length < 2 || limpo.length > LIMITE_NOME) {
      setErro(t('conta.nameInvalid'));
      return;
    }
    setSalvando(true);
    const resultado = await atualizarPerfil({ nome: limpo });
    setSalvando(false);
    if (!resultado.ok) {
      setErro(t('conta.nameInvalid'));
      return;
    }
    setPerfil(resultado.perfil);
    setNome(resultado.perfil.nome);
    setMensagem(t('conta.nameSaved'));
  }

  function abrirModal(tipo) {
    setModal(tipo);
    setSenhaAtual('');
    setNovaSenha('');
    setConfirmarSenha('');
    setNovoEmail('');
    setErroModal(null);
  }

  function fecharModal() {
    if (processando) {
      return;
    }
    setModal(null);
    setErroModal(null);
  }

  async function confirmarEmail() {
    if (processando) {
      return;
    }
    setErroModal(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(novoEmail).trim())) {
      setErroModal(t('conta.emailInvalid'));
      return;
    }
    if (!String(senhaAtual)) {
      setErroModal(t('conta.passwordRequired'));
      return;
    }
    setProcessando(true);
    const resultado = await alterarEmail(novoEmail, senhaAtual);
    setProcessando(false);
    if (!resultado.ok) {
      setErroModal(tr(resultado.mensagem || t('conta.emailInvalid')));
      return;
    }
    setUsuario(obterUsuarioFirebase());
    setModal(null);
    setMensagem(t('conta.emailChanged'));
  }

  async function confirmarAlteracaoSenha() {
    if (processando) {
      return;
    }
    setErroModal(null);
    if (String(novaSenha).length < 6) {
      setErroModal(tr('A senha precisa ter pelo menos 6 caracteres.'));
      return;
    }
    if (novaSenha !== confirmarSenha) {
      setErroModal(t('conta.passwordsDontMatch'));
      return;
    }
    if (!String(senhaAtual)) {
      setErroModal(t('conta.passwordRequired'));
      return;
    }
    setProcessando(true);
    const resultado = await alterarSenha(senhaAtual, novaSenha);
    setProcessando(false);
    if (!resultado.ok) {
      setErroModal(tr(resultado.mensagem || 'Não foi possível alterar a senha.'));
      return;
    }
    setModal(null);
    setMensagem(t('conta.passwordChanged'));
  }

  function confirmarSaida() {
    Alert.alert(t('conta.signOutTitle'), t('conta.signOutText'), [
      { text: t('conta.cancel'), style: 'cancel' },
      {
        text: t('conta.signOut'),
        style: 'destructive',
        onPress: async () => {
          await sair();
          await desativarAcessoRapido();
          limparCachePerfil();
          irParaLogin();
        },
      },
    ]);
  }

  async function confirmarExclusao() {
    if (processando) {
      return;
    }
    setErroModal(null);
    if (!String(senhaAtual)) {
      setErroModal(t('conta.passwordRequired'));
      return;
    }
    setProcessando(true);
    const resultado = await excluirConta(senhaAtual);
    setProcessando(false);
    if (!resultado.ok) {
      setErroModal(
        tr(resultado.mensagem || 'Não foi possível excluir a conta.'),
      );
      return;
    }
    setModal(null);
    Alert.alert(t('config.account'), t('config.deleteSuccess'));
    irParaLogin();
  }

  if (!usuario?.uid) {
    return (
      <SafeAreaView
        style={[estilos.tela, { backgroundColor: tema.fundo }]}
        edges={['left', 'right']}
      >
        <ScrollView contentContainerStyle={estilos.conteudo}>
          <Cartao tema={tema} style={estilos.cartao}>
            <View
              style={[
                estilos.iconeTopo,
                { backgroundColor: comAlfa(tema.acento || tema.primaria, 0.12) },
              ]}
            >
              <Ionicons
                name="person-circle-outline"
                size={34}
                color={tema.acento || tema.primaria}
              />
            </View>
            <Text style={[estilos.titulo, { color: tema.texto }]}>
              {t('conta.guestTitle')}
            </Text>
            <Text style={[estilos.texto, { color: tema.textoSecundario }]}>
              {t('conta.guestText')}
            </Text>
            <Botao
              titulo={t('conta.signIn')}
              tema={tema}
              onPress={() => navigation.navigate('Login', { universoId })}
              style={estilos.botao}
            />
          </Cartao>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[estilos.tela, { backgroundColor: tema.fundo }]}
      edges={['left', 'right']}
    >
      <KeyboardAvoidingView
        style={estilos.tela}
        behavior="padding"
        keyboardVerticalOffset={alturaCabecalho}
      >
        <ScrollView
          contentContainerStyle={estilos.conteudo}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
        <Cartao tema={tema} style={estilos.cartao}>
          {carregando ? (
            <ActivityIndicator color={tema.acento || tema.primaria} />
          ) : (
            <>
              <View style={estilos.cabecalhoPerfil}>
                <Avatar
                  nome={perfil?.nome || usuario.email}
                  foto={perfil?.foto}
                  tamanho={84}
                  tema={tema}
                />
                <View style={estilos.cabecalhoInfo}>
                  <Text style={[estilos.nomeAtual, { color: tema.texto }]}>
                    {perfil?.nome || 'Navegante'}
                  </Text>
                  <Text
                    style={[estilos.emailAtual, { color: tema.textoSecundario }]}
                  >
                    {usuario.email || ''}
                  </Text>
                </View>
              </View>

              <View style={estilos.acoesFoto}>
                <Botao
                  titulo={t('conta.changePhoto')}
                  tema={tema}
                  tipo="secundario"
                  onPress={alterarFoto}
                  desabilitado={salvando}
                  style={estilos.acaoFoto}
                />
                {perfil?.foto ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={removerFoto}
                    disabled={salvando}
                    style={estilos.removerFoto}
                  >
                    <Text
                      style={[estilos.removerFotoTexto, { color: tema.vida }]}
                    >
                      {t('conta.removePhoto')}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </>
          )}
        </Cartao>

        {mensagem ? (
          <Text style={[estilos.sucesso, { color: tema.sucesso }]}>
            {mensagem}
          </Text>
        ) : null}
        {erro ? (
          <Text style={[estilos.sucesso, { color: tema.vida }]}>{erro}</Text>
        ) : null}

        <TituloSecao tema={tema} style={estilos.secaoTitulo}>
          {t('conta.profile')}
        </TituloSecao>
        <Cartao tema={tema} style={estilos.cartao}>
          <Rotulo tema={tema}>{t('conta.name')}</Rotulo>
          <TextInput
            value={nome}
            onChangeText={valor => {
              setNome(valor);
              setMensagem(null);
              setErro(null);
            }}
            placeholder={t('conta.namePlaceholder')}
            placeholderTextColor={tema.textoSecundario}
            maxLength={LIMITE_NOME}
            editable={!salvando}
            style={[campoStyle(tema), estilos.campoNome]}
          />
          <Botao
            titulo={t('conta.saveName')}
            tema={tema}
            onPress={salvarNome}
            desabilitado={salvando}
            style={estilos.botao}
          />
        </Cartao>

        <TituloSecao tema={tema} style={estilos.secaoTitulo}>
          {t('config.account')}
        </TituloSecao>
        <Cartao tema={tema} style={estilos.cartao}>
          <View style={estilos.linhaDado}>
            <Ionicons
              name="mail-outline"
              size={20}
              color={tema.acento || tema.primaria}
            />
            <View style={estilos.dadoInfo}>
              <Text style={[estilos.dadoRotulo, { color: tema.textoSecundario }]}>
                {t('conta.email')}
              </Text>
              <Text style={[estilos.dadoValor, { color: tema.texto }]}>
                {usuario.email || ''}
              </Text>
            </View>
          </View>
          <Botao
            titulo={t('conta.changeEmail')}
            tema={tema}
            tipo="secundario"
            onPress={() => abrirModal('email')}
            style={estilos.botao}
          />
          <Botao
            titulo={t('conta.changePassword')}
            tema={tema}
            tipo="secundario"
            onPress={() => abrirModal('senha')}
            style={estilos.botao}
          />
          <Botao
            titulo={t('conta.signOut')}
            tema={tema}
            tipo="fantasma"
            onPress={confirmarSaida}
            style={estilos.botao}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => abrirModal('excluir')}
            style={estilos.excluirConta}
          >
            <Ionicons name="trash-outline" size={18} color={tema.vida} />
            <Text style={[estilos.excluirContaTexto, { color: tema.vida }]}>
              {t('conta.deleteAccount')}
            </Text>
          </Pressable>
        </Cartao>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={Boolean(modal)}
        transparent
        animationType="fade"
        onRequestClose={fecharModal}
      >
        <KeyboardAvoidingView style={estilos.modalFundo} behavior="padding">
          <ScrollView
            contentContainerStyle={estilos.modalCentro}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
          <View
            style={[
              estilos.modalCaixa,
              {
                backgroundColor: tema.superficie,
                borderColor: tema.borda,
              },
            ]}
          >
            <Text style={[estilos.modalTitulo, { color: tema.texto }]}>
              {modal === 'email'
                ? t('conta.changeEmail')
                : modal === 'senha'
                  ? t('conta.changePassword')
                  : t('conta.deleteTitle')}
            </Text>
            {modal === 'excluir' ? (
              <Text
                style={[estilos.texto, { color: tema.textoSecundario }]}
              >
                {t('conta.deleteText')}
              </Text>
            ) : null}

            {modal === 'email' ? (
              <TextInput
                value={novoEmail}
                onChangeText={valor => {
                  setNovoEmail(valor);
                  setErroModal(null);
                }}
                placeholder={t('conta.newEmail')}
                placeholderTextColor={tema.textoSecundario}
                autoCapitalize="none"
                keyboardType="email-address"
                editable={!processando}
                style={campoStyle(tema)}
              />
            ) : null}

            {modal === 'senha' ? (
              <TextInput
                value={novaSenha}
                onChangeText={valor => {
                  setNovaSenha(valor);
                  setErroModal(null);
                }}
                placeholder={t('conta.newPassword')}
                placeholderTextColor={tema.textoSecundario}
                secureTextEntry
                editable={!processando}
                style={campoStyle(tema)}
              />
            ) : null}

            {modal === 'senha' ? (
              <TextInput
                value={confirmarSenha}
                onChangeText={valor => {
                  setConfirmarSenha(valor);
                  setErroModal(null);
                }}
                placeholder={t('conta.confirmPassword')}
                placeholderTextColor={tema.textoSecundario}
                secureTextEntry
                editable={!processando}
                style={campoStyle(tema)}
              />
            ) : null}

            <TextInput
              value={senhaAtual}
              onChangeText={valor => {
                setSenhaAtual(valor);
                setErroModal(null);
              }}
              placeholder={
                modal === 'excluir'
                  ? t('conta.deletePassword')
                  : t('conta.currentPassword')
              }
              placeholderTextColor={tema.textoSecundario}
              secureTextEntry
              editable={!processando}
              style={campoStyle(tema)}
            />

            {erroModal ? (
              <Text style={[estilos.erroModal, { color: tema.vida }]}>
                {erroModal}
              </Text>
            ) : null}

            <View style={estilos.modalAcoes}>
              <Botao
                titulo={processando ? t('conta.processing') : t('conta.cancel')}
                tema={tema}
                tipo="secundario"
                onPress={fecharModal}
                desabilitado={processando}
                style={estilos.modalBotao}
              />
              <Botao
                titulo={
                  processando
                    ? t('conta.processing')
                    : modal === 'excluir'
                      ? t('conta.confirmDelete')
                      : t('conta.save')
                }
                tema={tema}
                tipo={modal === 'excluir' ? 'destaque' : 'primario'}
                onPress={
                  modal === 'email'
                    ? confirmarEmail
                    : modal === 'senha'
                      ? confirmarAlteracaoSenha
                      : confirmarExclusao
                }
                desabilitado={processando}
                style={estilos.modalBotao}
              />
            </View>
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
  cartao: {
    marginBottom: ESPACO.sm,
  },
  iconeTopo: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: ESPACO.md,
  },
  titulo: {
    fontSize: FONTE.titulo,
    fontWeight: '900',
    textAlign: 'center',
  },
  texto: {
    fontSize: FONTE.corpo,
    lineHeight: 23,
    textAlign: 'center',
    marginTop: ESPACO.sm,
  },
  botao: {
    marginTop: ESPACO.md,
  },
  cabecalhoPerfil: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.lg,
  },
  cabecalhoInfo: {
    flex: 1,
  },
  nomeAtual: {
    fontSize: FONTE.titulo,
    fontWeight: '900',
  },
  emailAtual: {
    fontSize: FONTE.pequena,
    marginTop: 2,
  },
  acoesFoto: {
    marginTop: ESPACO.lg,
  },
  acaoFoto: {
    minHeight: 44,
  },
  removerFoto: {
    alignSelf: 'center',
    paddingVertical: ESPACO.sm,
    paddingHorizontal: ESPACO.md,
  },
  removerFotoTexto: {
    fontSize: FONTE.pequena,
    fontWeight: '800',
  },
  sucesso: {
    fontSize: FONTE.pequena,
    fontWeight: '700',
    marginTop: ESPACO.sm,
    textAlign: 'center',
  },
  secaoTitulo: {
    marginTop: ESPACO.lg,
    marginBottom: ESPACO.sm,
  },
  campoNome: {
    marginTop: ESPACO.sm,
  },
  entrada: {
    borderWidth: 1,
    borderRadius: RAIO.md,
    fontSize: FONTE.corpo,
    paddingHorizontal: ESPACO.md,
    paddingVertical: ESPACO.sm,
    marginTop: ESPACO.md,
    minHeight: 48,
  },
  linhaDado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.md,
  },
  dadoInfo: {
    flex: 1,
  },
  dadoRotulo: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  dadoValor: {
    fontSize: FONTE.corpo,
    fontWeight: '700',
    marginTop: 2,
  },
  excluirConta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: ESPACO.sm,
    marginTop: ESPACO.lg,
    paddingVertical: ESPACO.sm,
  },
  excluirContaTexto: {
    fontSize: FONTE.corpo,
    fontWeight: '800',
  },
  modalFundo: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
  },
  modalCaixa: {
    borderRadius: RAIO.lg,
    borderWidth: 1,
    padding: ESPACO.xl,
  },
  modalCentro: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: ESPACO.lg,
  },
  modalTitulo: {
    fontSize: FONTE.media,
    fontWeight: '900',
    marginBottom: ESPACO.xs,
  },
  erroModal: {
    fontSize: FONTE.pequena,
    lineHeight: 18,
    fontWeight: '700',
    marginTop: ESPACO.md,
  },
  modalAcoes: {
    flexDirection: 'row',
    gap: ESPACO.sm,
    marginTop: ESPACO.lg,
  },
  modalBotao: {
    flex: 1,
    minHeight: 44,
  },
});
