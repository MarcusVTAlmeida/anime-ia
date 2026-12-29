import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Notificações do sistema (fora do app) com Notifee.
 * Agenda lembretes diários às 20h para os próximos 7 dias. Se o módulo
 * nativo não estiver presente no APK, tudo vira no-op silencioso.
 */

const CHAVE = '@anime-ia/notificacoes-sistema';
const IDS = Array.from({ length: 7 }, (_, i) => `lembrete-${i}`);
const CANAL = 'lembretes';

const MENSAGENS = {
  pt: {
    canal: 'Lembretes de aventura',
    titulo: '🏴‍☠️ Sua história está esperando',
    texto: 'O mar está calmo. Continue sua aventura de onde parou.',
  },
  en: {
    canal: 'Adventure reminders',
    titulo: '🏴‍☠️ Your story is waiting',
    texto: 'The sea is calm. Continue your adventure where you left off.',
  },
  es: {
    canal: 'Recordatorios de aventura',
    titulo: '🏴‍☠️ Tu historia te espera',
    texto: 'El mar está tranquilo. Continúa tu aventura donde la dejaste.',
  },
};

let notifee = null;
let AndroidImportance = null;
let TriggerType = null;
try {
  const mod = require('@notifee/react-native');
  notifee = mod.default || mod;
  AndroidImportance = mod.AndroidImportance;
  TriggerType = mod.TriggerType;
} catch {
  // Módulo nativo ausente: segue só com o sino interno.
}

export function sistemaDisponivel() {
  return Boolean(notifee);
}

export async function notificacoesSistemaAtivas() {
  try {
    return (await AsyncStorage.getItem(CHAVE)) !== '0';
  } catch {
    return true;
  }
}

export async function cancelarLembretes() {
  if (!notifee) {
    return;
  }
  try {
    await Promise.all(IDS.map(id => notifee.cancelNotification(id)));
  } catch {
    // Sem permissão/engine: ignora.
  }
}

export async function definirNotificacoesSistemaAtivas(ativo) {
  try {
    await AsyncStorage.setItem(CHAVE, ativo ? '1' : '0');
  } catch {
    // Mantém só em memória.
  }
  if (!ativo) {
    await cancelarLembretes();
  }
  return Boolean(ativo);
}

export async function pedirPermissaoNotificacoes() {
  if (!notifee) {
    return { concedida: false, motivo: 'sem-modulo' };
  }
  try {
    const config = await notifee.requestPermission();
    return {
      concedida: Number(config?.authorizationStatus) >= 1,
      motivo: null,
    };
  } catch {
    return { concedida: false, motivo: 'erro' };
  }
}

export async function agendarLembretesDiarios(idioma = 'pt') {
  if (!notifee) {
    return { ok: false, motivo: 'sem-modulo' };
  }
  if (!(await notificacoesSistemaAtivas())) {
    return { ok: false, motivo: 'desligado' };
  }

  try {
    const textos = MENSAGENS[idioma] || MENSAGENS.pt;
    try {
      await notifee.createChannel({
        id: CANAL,
        name: textos.canal,
        importance: AndroidImportance?.DEFAULT ?? 3,
      });
    } catch {
      // Canal já existe.
    }

    await cancelarLembretes();

    let agendadas = 0;
    const agora = new Date();
    for (let dia = 0; dia < 7; dia += 1) {
      const quando = new Date(
        agora.getFullYear(),
        agora.getMonth(),
        agora.getDate() + dia,
        20,
        0,
        0,
        0,
      );
      if (quando.getTime() <= Date.now()) {
        continue;
      }
      await notifee.createTriggerNotification(
        {
          id: IDS[dia],
          title: textos.titulo,
          body: textos.texto,
          android: {
            channelId: CANAL,
            pressAction: { id: 'default' },
            smallIcon: 'ic_notification',
          },
        },
        {
          type: TriggerType?.TIMESTAMP ?? 90191761,
          timestamp: quando.getTime(),
        },
      );
      agendadas += 1;
    }
    return { ok: true, agendadas };
  } catch {
    return { ok: false, motivo: 'erro' };
  }
}

export async function prepararNotificacoesSistema(idioma = 'pt') {
  if (!notifee || !(await notificacoesSistemaAtivas())) {
    return false;
  }
  const permissao = await pedirPermissaoNotificacoes();
  await agendarLembretesDiarios(idioma);
  return permissao.concedida;
}
