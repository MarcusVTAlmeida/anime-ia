import AsyncStorage from '@react-native-async-storage/async-storage';
import { obterFirestore, obterUsuarioFirebase } from './firebase';

/**
 * Telemetria local de funil.
 *
 * Não envia nada para a internet: guarda contadores e os últimos eventos no
 * AsyncStorage. Serve para enxergar o caminho
 * app_open → personagem criado → turno → compartilhamento e, depois, plugar um
 * provedor (Firebase Analytics, PostHog etc.) sem mudar os pontos de chamada.
 */

const CHAVE = '@anime-ia/telemetria';
const MAX_EVENTOS = 80;
let fila = Promise.resolve();

function estadoVazio() {
  return { contadores: {}, eventos: [] };
}

async function lerEstado() {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE);
    const dados = bruto ? JSON.parse(bruto) : null;
    if (!dados || typeof dados !== 'object') {
      return estadoVazio();
    }
    return {
      contadores:
        dados.contadores && typeof dados.contadores === 'object'
          ? dados.contadores
          : {},
      eventos: Array.isArray(dados.eventos) ? dados.eventos : [],
    };
  } catch {
    return estadoVazio();
  }
}

export function registrarEvento(nome, dados = {}) {
  const evento = String(nome || '').trim();
  if (!evento) {
    return fila;
  }

  fila = fila
    .then(async () => {
      const estado = await lerEstado();
      const agoras = new Date().toISOString();
      const contadores = {
        ...estado.contadores,
        [evento]: (Number(estado.contadores[evento]) || 0) + 1,
      };

      await AsyncStorage.setItem(
        CHAVE,
        JSON.stringify({
          contadores,
          eventos: [
            ...estado.eventos,
            { nome: evento, em: agoras, ...dados },
          ].slice(-MAX_EVENTOS),
          atualizadoEm: agoras,
        }),
      );

      // Analytics remoto opcional: contas autenticadas espelham os contadores
      // em users/{uid}/telemetria/resumo (regra já permite o próprio usuário).
      try {
        const db = obterFirestore()?.();
        const usuario = obterUsuarioFirebase();
        if (db && usuario?.uid) {
          db.collection('users')
            .doc(usuario.uid)
            .collection('telemetria')
            .doc('resumo')
            .set(
              {
                contadores,
                ultimoEvento: evento,
                atualizadoEm: agoras,
              },
              { merge: true },
            )
            .catch(() => {});
        }
      } catch {
        // Analytics remoto nunca bloqueia o jogo.
      }

      if (__DEV__) {
        console.log('[telemetria]', evento, dados);
      }
    })
    .catch(() => {
      // Telemetria nunca deve atrapalhar o jogo.
    });

  return fila;
}

export async function lerTelemetria() {
  await fila;
  return lerEstado();
}
