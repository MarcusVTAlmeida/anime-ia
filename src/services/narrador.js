import AsyncStorage from '@react-native-async-storage/async-storage';
import { definirDuckingTrilha } from './audio';

/**
 * Narrador de voz.
 *
 * A preferência (ligado/desligado) é 100% JS e persiste no aparelho.
 * A fala em si depende de um motor nativo de TTS (ex.: react-native-tts),
 * que precisa ser instalado e o APK reconstruído. Quando o motor for
 * registrado com `configurarMotorNarrador`, a História passa a narrar.
 */

const CHAVE = '@anime-ia/narrador';
const CHAVE_VOZES = '@anime-ia/narrador-vozes';
const CHAVE_VELOCIDADE = '@anime-ia/narrador-velocidade';
const VELOCIDADES = [0.4, 0.5, 0.65, 0.8];
const VELOCIDADE_PADRAO = 0.5;
const LOCALES = { pt: 'pt-BR', en: 'en-US', es: 'es-ES' };
const EXEMPLOS = {
  pt: 'Olá, navegante. Eu sou o narrador da sua história.',
  en: 'Hello, navigator. I am the narrator of your story.',
  es: 'Hola, navegante. Soy el narrador de tu historia.',
};

let motor = null;

export function configurarMotorNarrador(novoMotor) {
  motor = novoMotor || null;
}

export function narradorDisponivel() {
  return Boolean(motor);
}

export function localeDaNarracao(idioma) {
  return LOCALES[idioma] || LOCALES.pt;
}

export async function narradorAtivo() {
  try {
    return (await AsyncStorage.getItem(CHAVE)) !== '0';
  } catch {
    return true;
  }
}

export async function definirNarradorAtivo(ativo) {
  try {
    await AsyncStorage.setItem(CHAVE, ativo ? '1' : '0');
  } catch {
    // Mantém só em memória nesta sessão.
  }
  if (!ativo) {
    pararNarracao();
  }
  return Boolean(ativo);
}

async function lerMapaVozes() {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_VOZES);
    const dados = bruto ? JSON.parse(bruto) : {};
    return dados && typeof dados === 'object' && !Array.isArray(dados)
      ? dados
      : {};
  } catch {
    return {};
  }
}

export async function obterVozSelecionada(idioma = 'pt') {
  const mapa = await lerMapaVozes();
  return typeof mapa[idioma] === 'string' && mapa[idioma]
    ? mapa[idioma]
    : null;
}

export async function definirVozSelecionada(idioma = 'pt', vozId = null) {
  const mapa = await lerMapaVozes();
  if (vozId) {
    mapa[idioma] = String(vozId);
  } else {
    delete mapa[idioma];
  }
  try {
    await AsyncStorage.setItem(CHAVE_VOZES, JSON.stringify(mapa));
  } catch {
    // Mantém só em memória nesta sessão.
  }
  return vozId || null;
}

function idiomaNormalizado(valor) {
  return String(valor || '')
    .toLowerCase()
    .replace(/_/g, '-');
}

function vozCombinaComIdioma(voz, idioma) {
  const lang = idiomaNormalizado(voz?.language);
  if (!lang) {
    return false;
  }
  const curto = String(idioma || 'pt').toLowerCase();
  const alvo = idiomaNormalizado(LOCALES[curto] || LOCALES.pt);
  return lang === alvo || lang.startsWith(`${curto}-`);
}

export async function listarVozesDisponiveis(idioma = 'pt') {
  if (!motor || typeof motor.voices !== 'function') {
    return [];
  }

  try {
    const vozes = await motor.voices();
    return (Array.isArray(vozes) ? vozes : [])
      .filter(
        voz =>
          voz &&
          voz.id &&
          voz.notInstalled !== true &&
          vozCombinaComIdioma(voz, idioma),
      )
      .map(voz => ({
        id: String(voz.id),
        nome: String(voz.name || voz.id),
        idioma: String(voz.language || ''),
        rede: Boolean(voz.networkConnectionRequired),
        qualidade: Number(voz.quality) || 0,
        latencia: Number(voz.latency) || 0,
      }))
      .sort(
        (a, b) =>
          Number(a.rede) - Number(b.rede) ||
          b.qualidade - a.qualidade ||
          a.nome.localeCompare(b.nome),
      );
  } catch {
    return [];
  }
}

async function aplicarConfiguracaoVoz(idioma) {
  const locale = localeDaNarracao(idioma);
  if (typeof motor?.setDefaultLanguage === 'function') {
    try {
      await motor.setDefaultLanguage(locale);
    } catch {
      // Idioma sem voz instalada: segue a voz padrão do aparelho.
    }
  }
  const vozId = await obterVozSelecionada(idioma);
  if (vozId && typeof motor?.setDefaultVoice === 'function') {
    try {
      await motor.setDefaultVoice(vozId);
    } catch {
      // Voz removida/indisponível: cai na voz padrão do idioma.
    }
  }
  if (typeof motor?.setDefaultRate === 'function') {
    try {
      await motor.setDefaultRate(await obterVelocidadeNarracao());
    } catch {
      // Velocidade não suportada: segue o padrão do motor.
    }
  }
}

export async function obterVelocidadeNarracao() {
  try {
    const valor = Number(await AsyncStorage.getItem(CHAVE_VELOCIDADE));
    if (VELOCIDADES.includes(valor)) {
      return valor;
    }
  } catch {
    // Usa o padrão.
  }
  return VELOCIDADE_PADRAO;
}

export async function definirVelocidadeNarracao(rate) {
  const valor = VELOCIDADES.includes(Number(rate))
    ? Number(rate)
    : VELOCIDADE_PADRAO;
  try {
    await AsyncStorage.setItem(CHAVE_VELOCIDADE, String(valor));
  } catch {
    // Mantém só em memória nesta sessão.
  }
  return valor;
}

export async function narrarTexto(texto, idioma = 'pt') {
  const conteudo = String(texto || '').trim();
  if (!motor || !conteudo) {
    return false;
  }

  if (!(await narradorAtivo())) {
    return false;
  }

  try {
    await aplicarConfiguracaoVoz(idioma);
    if (typeof motor.stop === 'function') {
      await motor.stop();
    }
    if (typeof motor.speak === 'function') {
      await motor.speak(conteudo.slice(0, 4000));
      return true;
    }
  } catch {
    return false;
  }

  return false;
}

/**
 * Fala uma frase curta para o jogador ouvir a voz escolhida,
 * mesmo com o narrador automático desligado.
 */
export async function testarVoz(idioma = 'pt') {
  if (!motor) {
    return false;
  }
  try {
    await aplicarConfiguracaoVoz(idioma);
    if (typeof motor.stop === 'function') {
      await motor.stop();
    }
    if (typeof motor.speak === 'function') {
      await motor.speak(EXEMPLOS[idioma] || EXEMPLOS.pt);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function pararNarracao() {
  try {
    if (motor && typeof motor.stop === 'function') {
      motor.stop();
    }
  } catch {
    // Sem motor: nada a parar.
  }
  definirDuckingTrilha(false);
}
