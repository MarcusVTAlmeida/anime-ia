import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  obterFirestore,
  obterUsuarioFirebase,
} from './firebase';

/**
 * Espelho opcional das saves locais no Firestore.
 *
 * Regra de sincronização:
 * - o AsyncStorage continua sendo a fonte local/cache imediata;
 * - com Firebase ativo, cada save é espelhado em users/{uid}/...;
 * - na primeira sincronização, dados que já existem na nuvem não são
 *   sobrescritos; dados só locais são enviados; dados só remotos são baixados;
 * - falhas de rede entram numa fila local e são repetidas depois;
 * - após morte/exclusão, um tombstone impede que o save antigo volte.
 */

const PREFIXO = '@anime-ia/firebase';
const EPILOGOS = '@anime-ia/epilogos-pendentes';

const CHAVES = {
  pendencias: usuarioId => `${PREFIXO}/pendencias/${usuarioId}`,
  tombstones: usuarioId => `${PREFIXO}/tombstones/${usuarioId}`,
  epilogo: universoId => `${EPILOGOS}/${universoId}`,
  epilogoRemovido: universoId =>
    `${PREFIXO}/epilogo-removido/${universoId}`,
};

function uid() {
  return obterUsuarioFirebase()?.uid || null;
}

function banco() {
  try {
    const firestore = obterFirestore();
    const usuarioId = uid();
    return firestore && usuarioId ? firestore() : null;
  } catch (erro) {
    // Firebase indisponível/offline: segue com o cache local.
    return null;
  }
}

async function lerJSON(chave, padrao = null) {
  try {
    const bruto = await AsyncStorage.getItem(chave);
    return bruto ? JSON.parse(bruto) : padrao;
  } catch (erro) {
    return padrao;
  }
}

async function gravarJSON(chave, valor) {
  await AsyncStorage.setItem(chave, JSON.stringify(valor));
}

function referencia(colecao, id) {
  return banco().collection('users').doc(uid()).collection(colecao).doc(id);
}

async function lerDocumento(colecao, id) {
  const snapshot = await referencia(colecao, id).get();
  const existe =
    typeof snapshot.exists === 'function'
      ? snapshot.exists()
      : snapshot.exists;
  return {
    existe: Boolean(existe),
    dados:
      existe && typeof snapshot.data === 'function'
        ? snapshot.data()
        : existe
          ? snapshot.data
          : null,
  };
}

async function listarColecao(colecao) {
  const snapshot = await banco()
    .collection('users')
    .doc(uid())
    .collection(colecao)
    .get();
  const documentos = snapshot.docs || snapshot || [];
  return documentos.map(documento => ({
    id: documento.id,
    ...(typeof documento.data === 'function'
      ? documento.data()
      : documento.data),
  }));
}

async function obterTombstones() {
  return lerJSON(CHAVES.tombstones(uid()), {});
}

async function marcarTombstone(personagemId) {
  if (!uid()) {
    return;
  }
  const tombstones = await obterTombstones();
  tombstones[personagemId] = true;
  await gravarJSON(CHAVES.tombstones(uid()), tombstones);
}

async function limparTombstone(personagemId) {
  if (!uid()) {
    return;
  }
  const tombstones = await obterTombstones();
  delete tombstones[personagemId];
  await gravarJSON(CHAVES.tombstones(uid()), tombstones);
}

function ehOperacaoDeExclusao(operacao) {
  return (
    operacao.tipo === 'deleteAventura' ||
    operacao.tipo === 'deleteEpilogue'
  );
}

async function enfileirar(operacao) {
  if (!uid()) {
    return;
  }
  const pendencias = await lerJSON(CHAVES.pendencias(uid()), []);
  const lista = Array.isArray(pendencias) ? pendencias : [];
  const chave = JSON.stringify([
    operacao.tipo,
    operacao.colecao || operacao.epilogoId || operacao.personagemId || '',
  ]);
  const existe = lista.findIndex(
    item =>
      JSON.stringify([
        item.tipo,
        item.colecao || item.epilogoId || item.personagemId || '',
      ]) === chave,
  );

  if (existe === -1) {
    lista.push(operacao);
  } else if (operacao.tipo === 'set') {
    lista[existe] = operacao;
  }

  await gravarJSON(CHAVES.pendencias(uid()), lista.slice(-200));
}

async function removerPendenciasDoPersonagem(personagemId) {
  if (!uid()) {
    return;
  }
  const pendencias = await lerJSON(CHAVES.pendencias(uid()), []);
  const restantes = (Array.isArray(pendencias) ? pendencias : []).filter(
    operacao =>
      operacao.personagemId !== personagemId &&
      operacao.dados?.id !== personagemId &&
      operacao.dados?.personagemId !== personagemId,
  );
  await gravarJSON(CHAVES.pendencias(uid()), restantes);
}

async function removerPendenciasDoEpilogo(universoId, tipos) {
  if (!uid()) {
    return;
  }
  const pendencias = await lerJSON(CHAVES.pendencias(uid()), []);
  const restantes = (Array.isArray(pendencias) ? pendencias : []).filter(
    operacao =>
      !(
        tipos.includes(operacao.tipo) &&
        operacao.epilogoId === universoId
      ),
  );
  await gravarJSON(CHAVES.pendencias(uid()), restantes);
}

async function marcarEpilogoRemovido(universoId) {
  await AsyncStorage.setItem(CHAVES.epilogoRemovido(universoId), '1');
}

async function epilogoFoiRemovido(universoId) {
  const marcador = await AsyncStorage.getItem(
    CHAVES.epilogoRemovido(universoId),
  );
  return marcador === '1';
}

async function limparEpilogoRemovido(universoId) {
  await AsyncStorage.removeItem(CHAVES.epilogoRemovido(universoId));
}

async function sincronizarDocumento(colecao, id, dados) {
  if (!banco() || !id) {
    return false;
  }
  if ((await obterTombstones())[id]) {
    return false;
  }

  try {
    await referencia(colecao, id).set(dados);
    return true;
  } catch (erro) {
    await enfileirar({ tipo: 'set', colecao, id, dados });
    return false;
  }
}

export async function sincronizarPersonagem(personagem) {
  return sincronizarDocumento('characters', personagem?.id, personagem);
}

export async function sincronizarCampanha(campanha) {
  return sincronizarDocumento(
    'campaigns',
    campanha?.personagemId,
    campanha,
  );
}

export async function sincronizarMundo(universoId, personagemId, mundo) {
  return sincronizarDocumento('worlds', personagemId, {
    ...mundo,
    universoId,
    personagemId,
  });
}

export async function registrarExclusaoAventura(personagemId) {
  if (!banco() || !personagemId) {
    return false;
  }

  await marcarTombstone(personagemId);
  await removerPendenciasDoPersonagem(personagemId);

  try {
    await Promise.all([
      referencia('characters', personagemId).delete(),
      referencia('campaigns', personagemId).delete(),
      referencia('worlds', personagemId).delete(),
    ]);
    return true;
  } catch (erro) {
    await enfileirar({ tipo: 'deleteAventura', personagemId });
    return false;
  }
}

/**
 * O save ativo é apagado quando o personagem morre. Só permanece este
 * registro mínimo, suficiente para exibir o epílogo na próxima abertura.
 */
function epilogoMinimo(epilogo) {
  return {
    universoId: epilogo.universoId,
    texto: typeof epilogo.texto === 'string' ? epilogo.texto : '',
    criadoEm: epilogo.criadoEm || new Date().toISOString(),
  };
}

export async function salvarEpilogoPendente(epilogo) {
  if (!epilogo?.universoId) {
    return null;
  }

  const dados = epilogoMinimo(epilogo);

  await limparEpilogoRemovido(dados.universoId);
  await removerPendenciasDoEpilogo(dados.universoId, ['deleteEpilogue']);
  await gravarJSON(CHAVES.epilogo(dados.universoId), dados);

  if (banco()) {
    try {
      await referencia('epilogues', dados.universoId).set(dados);
    } catch (erro) {
      await enfileirar({
        tipo: 'setEpilogue',
        epilogoId: dados.universoId,
        dados,
      });
    }
  }

  return dados;
}

export async function carregarEpilogoPendente(universoId) {
  if (!universoId) {
    return null;
  }

  const local = await lerJSON(CHAVES.epilogo(universoId), null);
  if (local) {
    return local;
  }

  if (await epilogoFoiRemovido(universoId)) {
    return null;
  }

  if (banco()) {
    try {
      const remoto = await lerDocumento('epilogues', universoId);
      if (remoto.existe && remoto.dados) {
        if (await epilogoFoiRemovido(universoId)) {
          return null;
        }
        await gravarJSON(CHAVES.epilogo(universoId), remoto.dados);
        return remoto.dados;
      }
    } catch (erro) {
      // Offline: segue sem epílogo remoto.
    }
  }

  return null;
}

export async function removerEpilogoPendente(universoId) {
  if (!universoId) {
    return false;
  }

  await AsyncStorage.removeItem(CHAVES.epilogo(universoId));
  await marcarEpilogoRemovido(universoId);
  await removerPendenciasDoEpilogo(universoId, ['setEpilogue']);

  if (banco()) {
    try {
      await referencia('epilogues', universoId).delete();
    } catch (erro) {
      await enfileirar({ tipo: 'deleteEpilogue', epilogoId: universoId });
    }
  }

  return true;
}

export async function baixarDadosUsuario() {
  if (!banco()) {
    return { personagens: [], campanhas: [], mundos: [] };
  }

  const [personagens, campanhas, mundos] = await Promise.all([
    listarColecao('characters'),
    listarColecao('campaigns'),
    listarColecao('worlds'),
  ]);

  return { personagens, campanhas, mundos };
}

async function executarPendencia(operacao) {
  if (operacao.tipo === 'set') {
    if ((await obterTombstones())[operacao.id]) {
      return true;
    }
    await referencia(operacao.colecao, operacao.id).set(operacao.dados);
    return true;
  }

  if (operacao.tipo === 'deleteAventura') {
    await Promise.all([
      referencia('characters', operacao.personagemId).delete(),
      referencia('campaigns', operacao.personagemId).delete(),
      referencia('worlds', operacao.personagemId).delete(),
    ]);
    return true;
  }

  if (operacao.tipo === 'setEpilogue') {
    await referencia('epilogues', operacao.epilogoId).set(operacao.dados);
    return true;
  }

  if (operacao.tipo === 'deleteEpilogue') {
    await referencia('epilogues', operacao.epilogoId).delete();
    return true;
  }

  return true;
}

export async function processarPendencias() {
  if (!banco()) {
    return;
  }

  const pendencias = await lerJSON(CHAVES.pendencias(uid()), []);
  const lista = Array.isArray(pendencias) ? pendencias : [];
  const restantes = [];

  const ordenadas = [
    ...lista.filter(ehOperacaoDeExclusao),
    ...lista.filter(item => !ehOperacaoDeExclusao(item)),
  ];

  for (const operacao of ordenadas) {
    try {
      await executarPendencia(operacao);
    } catch (erro) {
      restantes.push(operacao);
    }
  }

  await gravarJSON(CHAVES.pendencias(uid()), restantes);
}

/**
 * Sincronização inicial explícita:
 * - processa exclusões pendentes;
 * - envia apenas saves locais que ainda não existem na nuvem;
 * - devolve dados remotos que ainda não existem localmente.
 *
 * Conflito local+remoto: o local é preservado e o remoto não é sobrescrito
 * automaticamente. Assim a primeira sincronização não apaga saves.
 */
export async function sincronizarAposLogin(local = {}) {
  if (!banco()) {
    return { personagens: [], campanhas: [], mundos: [] };
  }

  await processarPendencias();
  const remotosBrutos = await baixarDadosUsuario();
  const tombstones = await obterTombstones();
  const remotos = {
    personagens: remotosBrutos.personagens.filter(
      item => !tombstones[item.id],
    ),
    campanhas: remotosBrutos.campanhas.filter(
      item => !tombstones[item.personagemId],
    ),
    mundos: remotosBrutos.mundos.filter(
      item => !tombstones[item.personagemId],
    ),
  };
  const personagensLocais = Array.isArray(local.personagens)
    ? local.personagens
    : [];
  const campanhasLocais = Array.isArray(local.campanhas)
    ? local.campanhas
    : [];
  const mundosLocais = Array.isArray(local.mundos) ? local.mundos : [];

  const idsPersonagensRemotos = new Set(
    remotos.personagens.map(item => item.id),
  );
  const idsCampanhasRemotas = new Set(
    remotos.campanhas.map(item => item.personagemId),
  );
  const idsMundosRemotos = new Set(
    remotos.mundos.map(item => item.personagemId),
  );
  const idsPersonagensLocais = new Set(
    personagensLocais.map(item => item.id),
  );
  const idsCampanhasLocais = new Set(
    campanhasLocais.map(item => item.personagemId),
  );
  const idsMundosLocais = new Set(
    mundosLocais.map(item => item.personagemId),
  );

  await Promise.all([
    ...personagensLocais
      .filter(item => !idsPersonagensRemotos.has(item.id))
      .map(item => sincronizarPersonagem(item)),
    ...campanhasLocais
      .filter(item => !idsCampanhasRemotas.has(item.personagemId))
      .map(item => sincronizarCampanha(item)),
    ...mundosLocais
      .filter(item => !idsMundosRemotos.has(item.personagemId))
      .map(item => sincronizarMundo(item.universoId, item.personagemId, item)),
  ]);

  return {
    personagens: remotos.personagens.filter(
      item => !idsPersonagensLocais.has(item.id),
    ),
    campanhas: remotos.campanhas.filter(
      item => !idsCampanhasLocais.has(item.personagemId),
    ),
    mundos: remotos.mundos.filter(
      item => !idsMundosLocais.has(item.personagemId),
    ),
  };
}

export async function limparTombstoneAposNovaAventura(personagemId) {
  await limparTombstone(personagemId);
}

export { CHAVES };
