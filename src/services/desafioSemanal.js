import { criarPersonagem } from '../engine/estado';
import { hashString } from '../engine/procedural';

/**
 * Desafio semanal: todo mundo começa do mesmo ponto.
 *
 * A semana é a semente. Enquanto ela não virar, o início (local, situação,
 * NPCs, poderes sorteados) é exatamente o mesmo para qualquer jogador com a
 * mesma versão da base. Nada é salvo no servidor: é puro determinismo local.
 */

export function chaveDaSemana(data = new Date()) {
  const alvo = new Date(
    Date.UTC(data.getFullYear(), data.getMonth(), data.getDate()),
  );
  const diaDaSemana = alvo.getUTCDay() || 7;
  alvo.setUTCDate(alvo.getUTCDate() + 4 - diaDaSemana);

  const ano = alvo.getUTCFullYear();
  const inicioDoAno = new Date(Date.UTC(ano, 0, 1));
  const numero = Math.ceil(
    ((alvo.getTime() - inicioDoAno.getTime()) / 86400000 + 1) / 7,
  );

  return `${ano}-W${String(numero).padStart(2, '0')}`;
}

function atributosMinimos(config) {
  return (config?.atributos || []).reduce((saida, atributo) => {
    saida[atributo.chave] = config.criacao.atributoMin;
    return saida;
  }, {});
}

export function criarDesafioSemanal(universo, semana = chaveDaSemana()) {
  const config = universo?.config;
  const estilos = config?.estilosDeLuta || [];

  if (!estilos.length || !universo?.knowledge?.criarInicioCampanha) {
    return null;
  }

  const indiceEstilo = hashString(`${semana}|${config.id}|estilo`) % estilos.length;
  const estilo = estilos[indiceEstilo];

  try {
    const personagem = criarPersonagem(
      {
        nome: 'Desafiante',
        estiloLutaId: estilo.id,
        atributos: atributosMinimos(config),
      },
      universo,
    );
    const inicio = universo.knowledge.criarInicioCampanha({
      universo,
      personagem,
      seed: `desafio-${config.id}-${semana}`,
    });

    if (!inicio) {
      return null;
    }

    // O personagem é criado pelo jogador; o placeholder só gera a semente.
    inicio.personagemId = null;
    inicio.desafio = true;
    inicio.semana = semana;

    return {
      id: `desafio-${config.id}-${semana}`,
      semana,
      desafio: true,
      titulo: `Desafio da semana · ${semana}`,
      contexto: `${inicio.situacaoTitulo} em ${inicio.localNome}. Todos começam do mesmo ponto nesta semana; o que muda é o seu personagem e as suas escolhas.`,
      inicio,
      modoCriativo: false,
      objetivoCriativo: '',
      autorNome: 'AnimeIA',
    };
  } catch {
    return null;
  }
}
