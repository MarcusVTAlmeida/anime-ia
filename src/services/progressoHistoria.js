import { NativeModules } from 'react-native';

/**
 * Serviço de primeiro plano nativo (Android) que mantém a geração da cena
 * viva enquanto o app está minimizado. Em fabricantes que congelam apps em
 * segundo plano, sem isso a requisição é cancelada e o aviso de história
 * pronta não chega. Em plataformas sem o módulo, vira no-op.
 */

const nativo = NativeModules.ProgressoStory || null;

const TEXTOS = {
  pt: {
    abertura: {
      titulo: 'Preparando o prólogo',
      texto: 'A primeira cena está sendo tecida.',
    },
    turno: {
      titulo: 'Tecendo a próxima cena',
      texto: 'A história continua em instantes.',
    },
  },
  en: {
    abertura: {
      titulo: 'Preparing the prologue',
      texto: 'The first scene is being woven.',
    },
    turno: {
      titulo: 'Weaving the next scene',
      texto: 'The story continues in a moment.',
    },
  },
  es: {
    abertura: {
      titulo: 'Preparando el prólogo',
      texto: 'La primera escena se está tejiendo.',
    },
    turno: {
      titulo: 'Tejiendo la próxima escena',
      texto: 'La historia continúa en instantes.',
    },
  },
};

export function iniciarProgressoHistoria({
  tipo = 'turno',
  idioma = 'pt',
} = {}) {
  if (!nativo || typeof nativo.iniciar !== 'function') {
    return;
  }
  try {
    const textos = TEXTOS[idioma] || TEXTOS.pt;
    const modelo = tipo === 'abertura' ? textos.abertura : textos.turno;
    nativo.iniciar(modelo.titulo, modelo.texto);
  } catch {
    // Sem módulo nativo: segue sem a proteção de segundo plano.
  }
}

export function pararProgressoHistoria() {
  if (!nativo || typeof nativo.parar !== 'function') {
    return;
  }
  try {
    nativo.parar();
  } catch {
    // Serviço já encerrado.
  }
}
