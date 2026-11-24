import { aplicarMudancas } from './estado';
import {
  calcularDefesa,
  calcularModificador,
  gerarId,
  limitar,
  rolarD20,
  rolarDado,
  rolarTeste,
} from './regras';

/**
 * Combate simples por turnos.
 *
 * O ataque do jogador usa d20 + modificador do atributo principal do estilo.
 * A defesa do inimigo é comparada ao total. Se o jogador acertar, rola dano.
 * Depois o inimigo ataca; dano no jogador passa por aplicarMudancas.
 */

const ACOES_VALIDAS = ['atacar', 'defender', 'fugir'];

export function criarInimigo(inimigo = {}, universo) {
  const config = universo?.config?.combate || {};
  const vidaMaxima = Math.max(
    1,
    Math.round(Number(inimigo.vida ?? config.vidaInimigoPadrao ?? 24)),
  );

  return {
    id: inimigo.id || gerarId('ini'),
    nome: String(inimigo.nome || 'Corsário sem nome').slice(0, 60),
    vida: limitar(
      Math.round(Number(inimigo.vida ?? vidaMaxima)),
      0,
      vidaMaxima,
    ),
    vidaMaxima,
    defesa: Math.max(
      1,
      Math.round(Number(inimigo.defesa ?? config.defesaInimigoPadrao ?? 11)),
    ),
    ataque: Math.round(
      Number(inimigo.ataque ?? config.ataqueInimigoPadrao ?? 2),
    ),
    dano: Math.max(
      1,
      Math.round(Number(inimigo.dano ?? config.danoInimigoPadrao ?? 4)),
    ),
    descricao: String(inimigo.descricao || '').slice(0, 200),
  };
}

export function iniciarCombate({ personagem, inimigo } = {}, universo) {
  const inimigoNormalizado = criarInimigo(inimigo, universo);

  return {
    ativo: true,
    turno: 1,
    inimigo: inimigoNormalizado,
    defesaJogador: calcularDefesa(personagem, universo),
    resultado: null,
    log: [`${inimigoNormalizado.nome} bloqueia o caminho. O combate começou.`],
  };
}

function clonarCombate(combate) {
  return {
    ...combate,
    inimigo: { ...combate.inimigo },
    log: Array.isArray(combate.log) ? [...combate.log] : [],
  };
}

function atributoPrincipalDoEstilo(personagem, universo) {
  const estilos = universo?.config?.estilosDeLuta || [];
  const estilo = estilos.find(item => item.id === personagem.estiloLutaId);
  return estilo?.atributoPrincipal || 'forca';
}

function ataqueDoInimigo({ combate, personagem, universo, rng, defesaExtra }) {
  const defesa = combate.defesaJogador + defesaExtra;
  const teste = rolarTeste({
    valorAtributo: combate.inimigo.ataque,
    dificuldade: defesa,
    rng,
  });

  if (!teste.sucesso) {
    return {
      personagem,
      evento: `${combate.inimigo.nome} ataca e erra por pouco (${teste.total} contra ${defesa}).`,
      dano: 0,
    };
  }

  const dano = Math.max(1, combate.inimigo.dano + rolarDado(3, rng) - 1);
  const aplicado = aplicarMudancas(personagem, { vida: -dano }, universo);

  return {
    personagem: aplicado.personagem,
    evento: `${combate.inimigo.nome} acerta um golpe de ${dano} de dano.`,
    dano,
  };
}

export function resolverTurnoCombate({
  combate,
  personagem,
  acao = 'atacar',
  universo,
  rng = Math.random,
} = {}) {
  if (!combate || !combate.ativo || combate.resultado) {
    return {
      combate,
      personagem,
      eventos: ['O combate já terminou.'],
      resultado: combate?.resultado || null,
    };
  }

  const acaoSegura = ACOES_VALIDAS.includes(acao) ? acao : 'atacar';
  const novoCombate = clonarCombate(combate);
  const eventos = [];
  let personagemAtual = personagem;
  let resultado = null;

  if (acaoSegura === 'fugir') {
    const fuga = rolarTeste({
      valorAtributo: personagem.atributos?.agilidade,
      dificuldade:
        10 + Math.max(0, calcularModificador(combate.inimigo.ataque)),
      rng,
    });

    if (fuga.sucesso) {
      novoCombate.ativo = false;
      novoCombate.resultado = 'fuga';
      novoCombate.turno += 1;
      novoCombate.log.push(
        `Você encontra uma abertura e escapa (${fuga.total} contra ${fuga.dificuldade}).`,
      );
      return {
        combate: novoCombate,
        personagem: personagemAtual,
        eventos: ['Você conseguiu fugir do combate.'],
        resultado: 'fuga',
      };
    }

    eventos.push(
      `A fuga falha (${fuga.total} contra ${fuga.dificuldade}) e o inimigo avança.`,
    );
  } else {
    const atributo = atributoPrincipalDoEstilo(personagem, universo);
    const modificador = calcularModificador(personagem.atributos?.[atributo]);
    const rolagem = rolarD20(rng);
    const total = rolagem + modificador;
    const acertou = total >= novoCombate.inimigo.defesa;

    if (acertou) {
      const base = Number(universo?.config?.combate?.danoBase ?? 4);
      const dano = Math.max(
        1,
        base + Math.max(0, modificador) + rolarDado(4, rng),
      );
      novoCombate.inimigo.vida = limitar(
        novoCombate.inimigo.vida - dano,
        0,
        novoCombate.inimigo.vidaMaxima,
      );
      eventos.push(
        `Seu ataque acerta (${total} contra ${novoCombate.inimigo.defesa}) e causa ${dano} de dano.`,
      );
    } else {
      eventos.push(
        `Seu ataque passa de raspão (${total} contra ${novoCombate.inimigo.defesa}).`,
      );
    }
  }

  if (novoCombate.inimigo.vida <= 0) {
    novoCombate.ativo = false;
    novoCombate.resultado = 'vitoria';
    eventos.push(`${novoCombate.inimigo.nome} cai. A vitória é sua.`);
    novoCombate.log.push(...eventos);
    return {
      combate: novoCombate,
      personagem: personagemAtual,
      eventos,
      resultado: 'vitoria',
    };
  }

  const contraAtaque = ataqueDoInimigo({
    combate: novoCombate,
    personagem: personagemAtual,
    universo,
    rng,
    defesaExtra: acaoSegura === 'defender' ? 2 : 0,
  });

  personagemAtual = contraAtaque.personagem;
  eventos.push(contraAtaque.evento);

  if (personagemAtual.vida <= 0) {
    resultado = 'derrota';
    novoCombate.ativo = false;
    novoCombate.resultado = 'derrota';
    eventos.push('A maré escurece. Você perdeu o combate.');
  }

  novoCombate.turno += 1;
  novoCombate.log.push(...eventos);

  if (novoCombate.log.length > 30) {
    novoCombate.log = novoCombate.log.slice(-30);
  }

  return {
    combate: novoCombate,
    personagem: personagemAtual,
    eventos,
    resultado,
  };
}
