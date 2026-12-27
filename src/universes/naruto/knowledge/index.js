import charactersData from './characters.json';
import islandsData from './islands.json';
import fruitsData from './frutas.json';
import hakiData from './haki.json';
import timelineData from './timeline.json';
import bijuusData from './bijuus.json';

/**
 * Base de conhecimento de Naruto.
 *
 * Os JSONs são gerados por scripts/importNarutoApi.js a partir do snapshot
 * local da Dattebayo API (backups/naruto-api/). A campanha guarda a versão
 * usada ao iniciar para que uma atualização da base não mude o passado.
 *
 * Os nomes de funções seguem o contrato multi-universo (getFruta, getIsland,
 * getHaki etc.), mas o conteúdo é sempre do universo Naruto: kekkei genkai,
 * vilas ocultas, chakra e bestas de cauda.
 */

export const versaoBase = charactersData.versaoBase || '1.0.0';

export const personagens = Array.isArray(charactersData.personagens)
  ? charactersData.personagens
  : [];
export const ilhas = Array.isArray(islandsData.ilhas) ? islandsData.ilhas : [];
export const frutas = Array.isArray(fruitsData.frutas) ? fruitsData.frutas : [];
export const bijus = Array.isArray(bijuusData.bijus) ? bijuusData.bijus : [];
export const tiposDeHaki = Array.isArray(hakiData.tipos) ? hakiData.tipos : [];
export const niveisDeHaki = Array.isArray(hakiData.niveis)
  ? hakiData.niveis
  : [];
export const pontosDaTimeline = Array.isArray(timelineData.pontos)
  ? timelineData.pontos
  : [];

const mapaPersonagens = new Map(personagens.map(item => [item.id, item]));
const mapaIlhas = new Map(ilhas.map(item => [item.id, item]));
const mapaFrutas = new Map(frutas.map(item => [item.id, item]));
const mapaBijus = new Map(bijus.map(item => [item.id, item]));
const mapaTimeline = new Map(pontosDaTimeline.map(item => [item.id, item]));

export function getNPC(id) {
  return mapaPersonagens.get(id) || null;
}

export function getIsland(id) {
  return mapaIlhas.get(id) || null;
}

export function getFruta(id) {
  return mapaFrutas.get(id) || null;
}

export function getBiju(id) {
  return mapaBijus.get(id) || null;
}

export function getPontoDaTimeline(id) {
  return mapaTimeline.get(id) || null;
}

export function getPersonagens() {
  return personagens;
}

export function getIlhas() {
  return ilhas;
}

export function getFrutas() {
  return frutas;
}

export function getBijus() {
  return bijus;
}

export function getTimeline() {
  return pontosDaTimeline;
}

export function getTiposDeHaki() {
  return tiposDeHaki;
}

export function getNivelDeHaki(nivel) {
  const numero = Number(nivel);
  return (
    niveisDeHaki.find(item => item.nivel === numero) ||
    niveisDeHaki[0] ||
    null
  );
}

export function getTipoDeHaki(id) {
  return tiposDeHaki.find(item => item.id === id) || null;
}

export function idPersonagemExiste(id) {
  return mapaPersonagens.has(id);
}

export function idIlhaExiste(id) {
  return mapaIlhas.has(id);
}

export function idFrutaExiste(id) {
  return mapaFrutas.has(id);
}

/**
 * NPCs presentes em um local segundo o estado da campanha. Inclui os
 * personagens da base e os procedurais criados durante a história.
 */
export function getNPCsNoLocal(localId, mundo) {
  if (!localId) {
    return [];
  }

  const canonicos = personagens
    .filter(personagem => {
      const estado = mundo?.personagens?.[personagem.id];
      const vivo = estado
        ? estado.vivo !== false
        : personagem.status !== 'morto';
      const local = estado ? estado.local : personagem.local;
      return vivo && local === localId;
    })
    .map(personagem => ({
      ...personagem,
      estado: mundo?.personagens?.[personagem.id] || null,
    }));

  const procedurais = Object.entries(mundo?.personagens || {})
    .filter(([, estado]) => {
      return (
        estado &&
        (estado.procedural === true || estado.origem === 'procedural') &&
        estado.vivo !== false &&
        estado.local === localId
      );
    })
    .map(([id, estado]) => ({
      id,
      nome: estado.nome || id,
      papel: estado.papel || 'personagem procedural',
      essencia: estado.essencia || '',
      procedural: true,
      origem: 'procedural',
      local: estado.local,
      status: 'vivo',
      estado,
    }));

  return [...canonicos, ...procedurais];
}

export function getNomeFruta(id) {
  return getFruta(id)?.nome || null;
}

export function getNomeIlha(id) {
  return getIsland(id)?.nome || null;
}

// Aliases usados pelo promptBuilder e pelos validadores do jogo.
export const listarIlhas = getIlhas;
export const getHaki = getTipoDeHaki;

export {
  criarEstadoInicial,
  criarSegredosIniciais,
  clonarMundo,
  normalizarMundo,
  PONTO_PADRAO,
} from './worldState';

export { criarInicioCampanha } from './start';

export default {
  versaoBase,
  personagens,
  ilhas,
  frutas,
  bijus,
  tiposDeHaki,
  niveisDeHaki,
  pontosDaTimeline,
};
