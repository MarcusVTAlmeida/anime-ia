import AsyncStorage from '@react-native-async-storage/async-storage';
import { notificacoesSistemaAtivas } from './notificacoesSistema';

/**
 * Avisa fora do app quando uma abertura ou um turno fica pronto enquanto o
 * jogador está com o app minimizado. Usa o mesmo interruptor das notificações
 * do sistema (Ajustes) e sorteia mensagens diferentes a cada aviso.
 */

const CANAL = 'historia';
const ID_HISTORIA = 'historia-pronta';
const CHAVE_ULTIMAS = '@anime-ia/notificacoes-historia';

const MENSAGENS = {
  pt: {
    canal: 'Novidades da história',
    nomePadrao: 'o protagonista',
    abertura: [
      {
        titulo: 'Sua história está pronta',
        texto:
          'A nova aventura de {nome} já começou. Volte para dar o primeiro passo.',
      },
      {
        titulo: 'O novo mundo abriu as portas',
        texto: '{nome}, a primeira cena da sua história acabou de chegar.',
      },
      {
        titulo: 'A primeira cena chegou',
        texto: 'A jornada de {nome} espera por você. Toque para começar a ler.',
      },
      {
        titulo: 'Seu começo está esperando',
        texto:
          'A abertura de {nome} ficou pronta. Entre e veja como tudo começa.',
      },
      {
        titulo: 'Uma nova aventura acordou',
        texto: 'O primeiro capítulo de {nome} está pronto para ser lido.',
      },
      {
        titulo: 'A história começou',
        texto:
          '{nome} está a um toque do primeiro passo. Volte quando quiser.',
      },
    ],
    turno: [
      {
        titulo: 'Um novo passo na sua história',
        texto:
          '{nome}, a próxima cena está pronta. Volte para continuar de onde parou.',
      },
      {
        titulo: 'A história avançou',
        texto: 'Há uma nova cena esperando por você, {nome}.',
      },
      {
        titulo: 'O próximo capítulo chegou',
        texto:
          'Sua escolha teve consequência. {nome}, a nova cena já está no app.',
      },
      {
        titulo: 'Seu turno foi resolvido',
        texto:
          'A aventura de {nome} seguiu em frente. Toque para ver o que aconteceu.',
      },
      {
        titulo: 'Algo novo aconteceu',
        texto: 'Uma nova cena de {nome} está pronta para leitura.',
      },
      {
        titulo: 'A aventura continuou',
        texto:
          '{nome}, o mundo não parou enquanto você estava fora. Veja o novo passo.',
      },
    ],
  },
  en: {
    canal: 'Story updates',
    nomePadrao: 'the protagonist',
    abertura: [
      {
        titulo: 'Your story is ready',
        texto:
          "The new adventure of {nome} has begun. Come back to take the first step.",
      },
      {
        titulo: 'A new world opened its doors',
        texto: '{nome}, the first scene of your story has just arrived.',
      },
      {
        titulo: 'The first scene is here',
        texto: '{nome}\u2019s journey is waiting for you. Tap to start reading.',
      },
      {
        titulo: 'Your beginning is waiting',
        texto:
          'The opening of {nome}\u2019s story is ready. Come in and see how it begins.',
      },
      {
        titulo: 'A new adventure woke up',
        texto: 'The first chapter of {nome} is ready to read.',
      },
      {
        titulo: 'The story has begun',
        texto:
          '{nome} is one tap away from the first step. Come back whenever you like.',
      },
    ],
    turno: [
      {
        titulo: 'A new step in your story',
        texto:
          '{nome}, the next scene is ready. Come back and continue where you left off.',
      },
      {
        titulo: 'The story moved forward',
        texto: 'There is a new scene waiting for you, {nome}.',
      },
      {
        titulo: 'The next chapter has arrived',
        texto:
          'Your choice had consequences. {nome}, the new scene is in the app.',
      },
      {
        titulo: 'Your turn is resolved',
        texto: '{nome}\u2019s adventure moved on. Tap to see what happened.',
      },
      {
        titulo: 'Something new happened',
        texto: 'A new scene for {nome} is ready to read.',
      },
      {
        titulo: 'The adventure continued',
        texto:
          '{nome}, the world kept moving while you were away. See the new step.',
      },
    ],
  },
  es: {
    canal: 'Novedades de la historia',
    nomePadrao: 'el protagonista',
    abertura: [
      {
        titulo: 'Tu historia está lista',
        texto:
          'La nueva aventura de {nome} ya comenzó. Vuelve para dar el primer paso.',
      },
      {
        titulo: 'El nuevo mundo abrió sus puertas',
        texto: '{nome}, la primera escena de tu historia acaba de llegar.',
      },
      {
        titulo: 'La primera escena llegó',
        texto: 'La travesía de {nome} te espera. Toca para empezar a leer.',
      },
      {
        titulo: 'Tu comienzo te espera',
        texto:
          'La apertura de {nome} está lista. Entra y mira cómo empieza todo.',
      },
      {
        titulo: 'Una nueva aventura despertó',
        texto: 'El primer capítulo de {nome} está listo para leer.',
      },
      {
        titulo: 'La historia comenzó',
        texto:
          '{nome} está a un toque del primer paso. Vuelve cuando quieras.',
      },
    ],
    turno: [
      {
        titulo: 'Un nuevo paso en tu historia',
        texto:
          '{nome}, la próxima escena está lista. Vuelve para continuar donde lo dejaste.',
      },
      {
        titulo: 'La historia avanzó',
        texto: 'Hay una nueva escena esperándote, {nome}.',
      },
      {
        titulo: 'Llegó el próximo capítulo',
        texto:
          'Tu elección tuvo consecuencias. {nome}, la nueva escena ya está en la app.',
      },
      {
        titulo: 'Tu turno está resuelto',
        texto:
          'La aventura de {nome} siguió adelante. Toca para ver qué pasó.',
      },
      {
        titulo: 'Algo nuevo pasó',
        texto: 'Una nueva escena de {nome} está lista para leer.',
      },
      {
        titulo: 'La aventura continuó',
        texto:
          '{nome}, el mundo siguió mientras estabas fuera. Mira el nuevo paso.',
      },
    ],
  },
};

let notifee = null;
let AndroidImportance = null;
try {
  const mod = require('@notifee/react-native');
  notifee = mod.default || mod;
  AndroidImportance = mod.AndroidImportance;
} catch {
  // Módulo nativo ausente: segue sem notificação do sistema.
}

let ultimasMemoria = null;

function textosDoIdioma(idioma) {
  return MENSAGENS[idioma] || MENSAGENS.pt;
}

export function appEmSegundoPlano(estado) {
  return typeof estado === 'string' && estado !== 'active';
}

async function lerUltimas() {
  if (ultimasMemoria) {
    return ultimasMemoria;
  }
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_ULTIMAS);
    const dados = bruto ? JSON.parse(bruto) : {};
    ultimasMemoria =
      dados && typeof dados === 'object' && !Array.isArray(dados) ? dados : {};
  } catch {
    ultimasMemoria = {};
  }
  return ultimasMemoria;
}

async function salvarUltimas(mapa) {
  ultimasMemoria = mapa;
  try {
    await AsyncStorage.setItem(CHAVE_ULTIMAS, JSON.stringify(mapa));
  } catch {
    // Mantém só em memória.
  }
}

async function escolherMensagem(tipo, idioma) {
  const textos = textosDoIdioma(idioma);
  const lista =
    tipo === 'abertura'
      ? textos.abertura
      : textos.turno;
  const chave = `${tipo}:${idioma}`;
  const mapa = await lerUltimas();
  const anteriores = Array.isArray(mapa[chave]) ? mapa[chave] : [];
  const bloqueadas = new Set(anteriores.slice(-2));
  let opcoes = lista.map((_, indice) => indice).filter(i => !bloqueadas.has(i));
  if (!opcoes.length) {
    opcoes = lista.map((_, indice) => indice);
  }
  const indice = opcoes[Math.floor(Math.random() * opcoes.length)];
  mapa[chave] = [...anteriores, indice].slice(-2);
  await salvarUltimas(mapa);
  return lista[indice];
}

/**
 * Mostra a notificação de história pronta/turno concluído. O chamador decide
 * quando o app está minimizado (use `appEmSegundoPlano`).
 */
export async function notificarHistoriaPronta({
  tipo = 'turno',
  nome = '',
  idioma = 'pt',
} = {}) {
  if (!notifee) {
    return false;
  }
  if (!(await notificacoesSistemaAtivas())) {
    return false;
  }
  try {
    if (typeof notifee.getNotificationSettings === 'function') {
      const config = await notifee.getNotificationSettings();
      const status = Number(config?.authorizationStatus);
      if (Number.isFinite(status) && status < 1) {
        return false;
      }
    }
  } catch {
    // Sem leitura de permissão: tenta exibir e deixa o Notifee decidir.
  }

  const textos = textosDoIdioma(idioma);
  try {
    await notifee.createChannel({
      id: CANAL,
      name: textos.canal,
      importance: AndroidImportance?.HIGH ?? 4,
    });
  } catch {
    // Canal já existe.
  }

  try {
    const modelo = await escolherMensagem(tipo, idioma);
    const nomeLimpo =
      String(nome || '').trim().slice(0, 40) || textos.nomePadrao;
    await notifee.displayNotification({
      id: ID_HISTORIA,
      title: modelo.titulo,
      body: modelo.texto.replace(/\{nome\}/g, nomeLimpo),
      android: {
        channelId: CANAL,
        pressAction: { id: 'default' },
        smallIcon: 'ic_notification',
        autoCancel: true,
      },
    });
    return true;
  } catch {
    return false;
  }
}

export async function cancelarNotificacaoHistoria() {
  if (!notifee) {
    return;
  }
  try {
    await notifee.cancelNotification(ID_HISTORIA);
  } catch {
    // Sem permissão/engine: ignora.
  }
}
