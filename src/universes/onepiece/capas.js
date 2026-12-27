import { hashString } from '../../engine/procedural';

/**
 * Registro de capas geradas fora do app.
 *
 * Os valores podem ser:
 * - require('../../../assets/capas/arquivo.jpg') para arte local;
 * - { uri: 'https://...' } para arte hospedada.
 *
 * Sem entrada, o app usa a capa desenhada em código.
 */

export const CAPAS_DESAFIO = {
  // '2026-W50': require('../../../assets/capas/desafio-2026-W50.png'),
};

export const CAPAS_AVENTURA = [
  // require('../../../assets/capas/aventura-ilha.png'),
  // require('../../../assets/capas/aventura-tempestade.png'),
];

export const CAPAS_PERSONAGEM = {
  // 'gomu-gomu-no-mi': require('../../../assets/capas/personagem-gomu.jpg'),
};

export function capaDoDesafio(semana) {
  return CAPAS_DESAFIO[semana] || null;
}

export function capaDaAventura(chave) {
  if (!CAPAS_AVENTURA.length) {
    return null;
  }
  const indice =
    hashString(`${chave || 'aventura'}|capa`) % CAPAS_AVENTURA.length;
  return CAPAS_AVENTURA[indice] || null;
}

export function capaDoPersonagem(chave) {
  return CAPAS_PERSONAGEM[`${chave || ''}`] || null;
}
