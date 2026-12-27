import { hashString } from '../../engine/procedural';

/**
 * Capas de Hunter x Hunter. Sem arte externa, o app desenha a capa procedural
 * com as cores do universo; coloque arquivos em assets/capas/ e registre com
 * require() para usar arte própria.
 */
export const CAPAS_DESAFIO = {};

export const CAPAS_AVENTURA = [];

export const CAPAS_PERSONAGEM = {};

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
