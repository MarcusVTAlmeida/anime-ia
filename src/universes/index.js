import onepieceConfig from './onepiece/config.json';
import onepieceNpcs from './onepiece/npcs.json';
import onepieceLocais from './onepiece/locais.json';
import * as onepieceKnowledge from './onepiece/knowledge';
import { promptDoUniverso as onepiecePrompt } from './onepiece/prompt';

/**
 * Registro central de universos.
 *
 * Para adicionar um novo anime basta criar a pasta em src/universes/<id>/ com
 * config.json, npcs.json, locais.json e prompt.js, e registrar a entrada aqui.
 * As telas e os motores leem tudo por universoId, sem código específico de One Piece.
 */
const REGISTRO = {
  onepiece: {
    config: onepieceConfig,
    npcs: onepieceNpcs.npcs,
    locais: onepieceLocais.locais,
    knowledge: onepieceKnowledge,
    prompt: onepiecePrompt,
  },
};

export const UNIVERSO_PADRAO = 'onepiece';

export function getUniverso(universoId = UNIVERSO_PADRAO) {
  return REGISTRO[universoId] || null;
}

export function universoExiste(universoId) {
  return Boolean(getUniverso(universoId));
}

export function listarUniversos() {
  return Object.values(REGISTRO).map(({ config }) => ({
    id: config.id,
    nome: config.nome,
    subtitulo: config.subtitulo,
    descricao: config.descricao,
    emoji: config.emoji,
    tema: config.tema,
    totalAtributos: config.atributos.length,
    totalEstilos: config.estilosDeLuta.length,
  }));
}
