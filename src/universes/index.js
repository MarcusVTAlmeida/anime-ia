import onepieceConfig from './onepiece/config.json';
import onepieceLocais from './onepiece/locais.json';
import jujutsuConfig from './jujutsu/config.json';
import jujutsuLocais from './jujutsu/locais.json';
import narutoConfig from './naruto/config.json';
import narutoLocais from './naruto/locais.json';
import dragonballConfig from './dragonball/config.json';
import dragonballLocais from './dragonball/locais.json';
import hunterxhunterConfig from './hunterxhunter/config.json';
import hunterxhunterLocais from './hunterxhunter/locais.json';
import { capaDoUniverso, iconeDoUniverso } from './capas';

/**
 * Registro central de universos.
 *
 * Para adicionar um novo anime:
 * 1. Crie src/universes/<id>/ com:
 *    - config.json (id, nome, tema, rotulos, atributos, estilosDeLuta, criacao,
 *      combate, limites, poderesIniciais, compartilhamento, textos, cenaInicial,
 *      missoesIniciais e, opcionalmente, "cena": "mar" | "cidade" | "vila" | "esfera");
 *    - npcs.json ({ npcs: [...] }) e locais.json ({ locais: [...] }) originais;
 *    - prompt.js exportando promptDoUniverso;
 *    - capas.js (capaDoDesafio, capaDaAventura, capaDoPersonagem);
 *    - knowledge/index.js + knowledge/start.js + knowledge/worldState.js + JSONs
 *      da base, seguindo o mesmo contrato de src/universes/onepiece/knowledge.
 * 2. Registre a entrada em DESCRITORES abaixo.
 *
 * O contrato de knowledge usado pelo motor, prompt e telas é:
 * getNPC(id), getIsland(id), getFruta(id), getPontoDaTimeline(id),
 * getPersonagens(), getIlhas(), getFrutas(), getTimeline(), getNPCsNoLocal(localId, mundo),
 * versaoBase, niveisDeHaki, criarEstadoInicial(ponto, agora, opcoes),
 * normalizarMundo(mundo), clonarMundo(mundo), criarSegredosIniciais({ personagemId, seed }),
 * criarInicioCampanha({ universo, personagem, agora, seed }).
 * Os termos exibidos vêm de config.rotulos (ver src/universes/termos.js) e as
 * traduções de conteúdo do universo ficam em src/universes/<id>/frases.js,
 * agregadas em src/universes/frasesDosUniversos.js.
 *
 * Otimização: a Home só precisa de metadados (config + contagem de locais).
 * A base pesada (knowledge, npcs, prompt, capas) de cada universo é carregada
 * sob demanda na primeira vez que o universo é aberto e fica em cache.
 */
const DESCRITORES = [
  {
    id: 'onepiece',
    config: onepieceConfig,
    totalLocais: Array.isArray(onepieceLocais.locais)
      ? onepieceLocais.locais.length
      : 0,
    carregar: () => ({
      config: require('./onepiece/config.json'),
      npcs: require('./onepiece/npcs.json').npcs,
      locais: require('./onepiece/locais.json').locais,
      knowledge: require('./onepiece/knowledge'),
      capas: require('./onepiece/capas'),
      prompt: require('./onepiece/prompt').promptDoUniverso,
    }),
  },
  {
    id: 'jujutsu',
    config: jujutsuConfig,
    totalLocais: Array.isArray(jujutsuLocais.locais)
      ? jujutsuLocais.locais.length
      : 0,
    carregar: () => ({
      config: require('./jujutsu/config.json'),
      npcs: require('./jujutsu/npcs.json').npcs,
      locais: require('./jujutsu/locais.json').locais,
      knowledge: require('./jujutsu/knowledge'),
      capas: require('./jujutsu/capas'),
      prompt: require('./jujutsu/prompt').promptDoUniverso,
    }),
  },
  {
    id: 'naruto',
    config: narutoConfig,
    totalLocais: Array.isArray(narutoLocais.locais)
      ? narutoLocais.locais.length
      : 0,
    carregar: () => ({
      config: require('./naruto/config.json'),
      npcs: require('./naruto/npcs.json').npcs,
      locais: require('./naruto/locais.json').locais,
      knowledge: require('./naruto/knowledge'),
      capas: require('./naruto/capas'),
      prompt: require('./naruto/prompt').promptDoUniverso,
    }),
  },
  {
    id: 'dragonball',
    config: dragonballConfig,
    totalLocais: Array.isArray(dragonballLocais.locais)
      ? dragonballLocais.locais.length
      : 0,
    carregar: () => ({
      config: require('./dragonball/config.json'),
      npcs: require('./dragonball/npcs.json').npcs,
      locais: require('./dragonball/locais.json').locais,
      knowledge: require('./dragonball/knowledge'),
      capas: require('./dragonball/capas'),
      prompt: require('./dragonball/prompt').promptDoUniverso,
    }),
  },
  {
    id: 'hunterxhunter',
    config: hunterxhunterConfig,
    totalLocais: Array.isArray(hunterxhunterLocais.locais)
      ? hunterxhunterLocais.locais.length
      : 0,
    carregar: () => ({
      config: require('./hunterxhunter/config.json'),
      npcs: require('./hunterxhunter/npcs.json').npcs,
      locais: require('./hunterxhunter/locais.json').locais,
      knowledge: require('./hunterxhunter/knowledge'),
      capas: require('./hunterxhunter/capas'),
      prompt: require('./hunterxhunter/prompt').promptDoUniverso,
    }),
  },
];

const POR_ID = new Map(DESCRITORES.map(descritor => [descritor.id, descritor]));

export const UNIVERSO_PADRAO = 'onepiece';

export function getUniverso(universoId = UNIVERSO_PADRAO) {
  const descritor = POR_ID.get(universoId);
  if (!descritor) {
    return null;
  }
  if (!descritor.universo) {
    descritor.universo = {
      ...descritor.carregar(),
      capa: capaDoUniverso(descritor.id),
      icone: iconeDoUniverso(descritor.id),
    };
  }
  return descritor.universo;
}

export function universoExiste(universoId) {
  return POR_ID.has(universoId);
}

export function listarUniversos() {
  return DESCRITORES.map(({ config, totalLocais }) => ({
    id: config.id,
    nome: config.nome,
    subtitulo: config.subtitulo,
    descricao: config.descricao,
    emoji: config.emoji,
    cena: config.cena || 'mar',
    capa: capaDoUniverso(config.id),
    icone: iconeDoUniverso(config.id),
    tema: config.tema,
    totalAtributos: config.atributos.length,
    totalEstilos: config.estilosDeLuta.length,
    totalLocais,
  }));
}
