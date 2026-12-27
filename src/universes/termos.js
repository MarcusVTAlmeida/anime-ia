/**
 * Termos de exibição de um universo.
 *
 * O app é multi-anime: telas e prompts genéricos usam estes termos com
 * fallbacks neutros. Cada universo pode sobrescrever os rótulos em
 * config.rotulos para manter o próprio vocabulário.
 */

const TERMOS_PADRAO = {
  fruta: 'Poder',
  frutaLongo: 'Poder',
  haki: 'Habilidade',
  arma: 'Arma',
  moeda: 'moedas',
  unidadeRecompensa: 'moedas',
  grupo: 'grupo',
  inimigoPadrao: 'Inimigo sem nome',
  navegante: 'Protagonista',
  semPoder: 'Sem poder',
  semEnergia: 'Sem energia',
  maestria: 'Domínio',
};

const HAKI_TIPOS_PADRAO = {
  observacao: 'Percepção',
  armamento: 'Ofensiva',
  rei: 'Suprema',
};

export function obterTermosUniverso(universo) {
  const config = universo?.config || {};
  const rotulos = config.rotulos || {};
  const moeda =
    rotulos.moeda || config.criacao?.nomeMoeda || TERMOS_PADRAO.moeda;
  const hakiTipos = rotulos.hakiTipos || {};

  return {
    fruta: rotulos.fruta || TERMOS_PADRAO.fruta,
    frutaLongo: rotulos.frutaLongo || rotulos.fruta || TERMOS_PADRAO.frutaLongo,
    haki: rotulos.haki || TERMOS_PADRAO.haki,
    hakiTipos: {
      observacao: hakiTipos.observacao || HAKI_TIPOS_PADRAO.observacao,
      armamento: hakiTipos.armamento || HAKI_TIPOS_PADRAO.armamento,
      rei: hakiTipos.rei || HAKI_TIPOS_PADRAO.rei,
    },
    arma: rotulos.arma || TERMOS_PADRAO.arma,
    moeda,
    unidadeRecompensa:
      rotulos.unidadeRecompensa || moeda || TERMOS_PADRAO.unidadeRecompensa,
    grupo: rotulos.grupo || TERMOS_PADRAO.grupo,
    inimigoPadrao: rotulos.inimigoPadrao || TERMOS_PADRAO.inimigoPadrao,
    navegante: rotulos.navegante || TERMOS_PADRAO.navegante,
    semPoder: rotulos.semPoder || TERMOS_PADRAO.semPoder,
    semEnergia: rotulos.semEnergia || TERMOS_PADRAO.semEnergia,
    maestria: rotulos.maestria || TERMOS_PADRAO.maestria,
  };
}
