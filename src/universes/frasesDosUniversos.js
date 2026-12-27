import { frasesOnepiece } from './onepiece/frases';
import { frasesJujutsu } from './jujutsu/frases';
import { frasesNaruto } from './naruto/frases';
import { frasesDragonball } from './dragonball/frases';
import { frasesHunterxhunter } from './hunterxhunter/frases';

const PACOTES = [
  frasesOnepiece,
  frasesJujutsu,
  frasesNaruto,
  frasesDragonball,
  frasesHunterxhunter,
];

const CACHE = new Map();

/**
 * Junta traduções de conteúdo dos universos registrados. O dicionário
 * genérico do app continua sem termos específicos de nenhum anime.
 * O resultado é memoizado por idioma: `traduzirLivre` é chamado a cada
 * renderização de texto e não deve remontar o dicionário inteiro.
 */
export function frasesDosUniversos(idioma) {
  if (!CACHE.has(idioma)) {
    CACHE.set(
      idioma,
      PACOTES.reduce(
        (saida, pacote) => ({ ...saida, ...(pacote?.[idioma] || {}) }),
        {},
      ),
    );
  }
  return CACHE.get(idioma);
}
