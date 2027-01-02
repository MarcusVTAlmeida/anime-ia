import {
  LIMITE_DECISOES_PROMPT,
  LIMITE_FATOS_PROMPT,
  obterContextoMemoria,
} from './memory';
import { sugerirEventoProcedural } from '../engine/procedural';
import { normalizarEvento, normalizarEventos } from '../engine/eventLog';
import {
  OBJETIVO_MIN_TURNOS_POR_ETAPA,
  OBJETIVO_TURNOS_ATE_OPORTUNIDADE,
  OBJETIVO_TURNOS_CRITICOS,
  infoLocalDoUniverso,
  localAtendeCondicaoLocal,
  normalizarEtapasObjetivo,
  normalizarProgressoObjetivo,
} from '../engine/objetivoCentral';
import { obterIdiomaGlobal } from '../i18n';
import { obterTermosUniverso } from '../universes/termos';

function regraIdiomaNarrativa() {
  const idioma = obterIdiomaGlobal();
  if (idioma === 'en') {
    return '- IDIOMA DA NARRATIVA: escreva "narrativa", "escolhas", "mundo.evento" e a "memoria" dos NPCs em inglês. Mantenha as chaves do JSON e os valores de enumeração (ex.: eventoTipo) exatamente como especificados.';
  }
  if (idioma === 'es') {
    return '- IDIOMA DA NARRATIVA: escreva "narrativa", "escolhas", "mundo.evento" y la "memoria" de los NPCs en español. Mantén las claves del JSON y los valores de enumeración (p. ej. eventoTipo) exactamente como se especifican.';
  }
  return '- IDIOMA DA NARRATIVA: escreva "narrativa", "escolhas", "mundo.evento" e a "memoria" dos NPCs em português do Brasil.';
}

/**
 * Monta o prompt enviado à IA. O construtor é genérico: todo o conteúdo
 * específico do anime vem de universo.config, universo.prompt e dos JSONs.
 *
 * Quando o mundo persistente está disponível (universo.knowledge + mundo),
 * entra apenas o recorte relevante ao turno: ilha atual, NPCs presentes,
 * memórias, poderes do jogador e regras de consistência.
 */

const LIMITE_NPCS_PROMPT = 8;
const LIMITE_MEMORIAS_PROMPT = 5;
const LIMITE_MORTOS_PROMPT = 12;
const LIMITE_DIARIO_PROMPT = 6;
const LIMITE_ACOES_PROMPT = 6;
const LIMITE_RELACOES_PROMPT = 12;
// Margem de segurança abaixo do limite padrão do Worker (32.000 caracteres).
const LIMITE_PROMPT_CHARS = 30000;
// Perfil de qualidade máxima (desafio semanal): base completa e mais memória.
const LIMITE_PROMPT_CHARS_MAXIMO = 200000;
// Alvo mais enxuto para turnos: acima disso a base completa dá lugar ao índice
// de nomes, mantendo todas as regras e o bloco de mundo atuais. O caminho
// oculto do objetivo acrescenta algumas linhas fixas ao prompt.
const LIMITE_PROMPT_ALVO = 22000;
const LIMITE_NARRATIVA_TURNO_PROMPT = 800;
const FORMATO_RESPOSTA_JSON =
  '{"narrativa": string, "escolhas": string[], "mudancas": {"vida": number, "itens": string[]}, "mundo": {"localAtual": string|null, "npcs": [{"id": string, "nome": string|null, "procedural": boolean|null, "papel": string|null, "essencia": string|null, "hostil": boolean, "hostilMotivo": string, "aliado": boolean, "vivo": boolean, "memoria": string}], "frutaComida": string|null, "haki": {"observacao": number|string, "armamento": number|string, "rei": number|string}, "recompensa": number|null, "objetivoAtual": string|null, "proximoPasso": string|null, "pistas": string[], "segredoRevelado": string|null, "objetivoMarco": string|null, "objetivoRetrocesso": boolean, "objetivoConcluido": boolean, "evento": string|null, "eventoTipo": string|null, "eventoCausaId": string|null, "eventoOrigem": string|null, "eventoPersonagens": string[], "eventoId": string|null, "combate": {"iniciar": boolean, "npcId": string|null}|null, "missoesConcluidas": string[]}}';

function selecionarComPrioridade(itens, limite, iniciais = 4) {
  const lista = Array.isArray(itens) ? itens : [];
  if (lista.length <= limite) {
    return lista;
  }

  const quantidadeInicial = Math.min(iniciais, Math.max(1, limite - 1));
  const espacoCauda = Math.max(0, limite - quantidadeInicial - 1);
  const cabeca = lista.slice(0, quantidadeInicial);
  const cauda = espacoCauda ? lista.slice(-espacoCauda) : [];
  const omitidos = lista.length - cabeca.length - cauda.length;

  return [
    ...cabeca,
    `[${omitidos} registro(s) intermediário(s) preservado(s) no histórico completo da campanha]`,
    ...cauda,
  ];
}

function formatarAtributos(personagem, universo) {
  const definicoes = universo?.config?.atributos || [];
  const atributos = personagem?.atributos || {};

  return definicoes
    .map(({ chave, nome }) => `${nome || chave}: ${atributos[chave] ?? '?'}`)
    .join(' | ');
}

function formatarEstilo(personagem, universo) {
  const estilos = universo?.config?.estilosDeLuta || [];
  const estilo = estilos.find(item => item.id === personagem?.estiloLutaId);
  if (!estilo) {
    return 'Estilo desconhecido';
  }
  return `${estilo.nome} (${estilo.descricao || 'sem descrição'})`;
}

function formatarTurnos(turnos, maxNarrativa = LIMITE_NARRATIVA_TURNO_PROMPT) {
  if (!turnos.length) {
    return 'Nenhum turno anterior nesta campanha.';
  }

  return turnos
    .map(turno => {
      const narrativa = String(turno.narrativa || '').slice(0, maxNarrativa);
      return `Turno ${turno.numero}\nJogador: ${turno.acao}\nNarrador: ${narrativa}`;
    })
    .join('\n\n');
}

function formatarNumero(valor) {
  const numero = Number(valor);
  if (!Number.isFinite(numero)) {
    return '?';
  }
  return String(Math.round(numero)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function formatarHaki(haki, knowledge, rotulos = null) {
  const definicoes = knowledge?.niveisDeHaki || [];
  const mapa = rotulos || {
    observacao: 'Percepção',
    armamento: 'Ofensiva',
    rei: 'Suprema',
  };
  return ['observacao', 'armamento', 'rei']
    .map(chave => {
      const nivel = Math.max(0, Number(haki?.[chave]) || 0);
      const definicao = definicoes.find(item => item.nivel === nivel);
      return `${mapa[chave] || chave}: ${definicao?.nome || nivel}`;
    })
    .join(' | ');
}

function nascimentoDoJogador(jogador, termos) {
  if (!jogador || typeof jogador !== 'object') {
    return '';
  }
  const origem =
    typeof jogador.origemNome === 'string' ? jogador.origemNome.trim() : '';
  const tracos = Array.isArray(jogador.tracos)
    ? jogador.tracos
        .map(traco => (typeof traco === 'string' ? traco : traco?.nome))
        .filter(Boolean)
    : [];
  const semEnergia = jogador.podeUsarEnergia === false;
  if (!origem && !tracos.length && !semEnergia) {
    return '';
  }
  const partes = [];
  if (origem) {
    partes.push(
      `Origem: ${origem}${
        jogador.origemDescricao
          ? ` — ${textoCurto(jogador.origemDescricao, 280)}`
          : ''
      }`,
    );
  }
  if (tracos.length) {
    partes.push(`Traços raros: ${tracos.join('; ')}`);
  }
  if (semEnergia) {
    partes.push(
      `NÃO pode usar ${termos.haki.toLowerCase()} nem ${termos.fruta.toLowerCase()}s; compensa com corpo, perícia e ferramentas`,
    );
  }
  return partes.join(' | ');
}

function formatarAtitude(estado) {
  if (!estado) {
    return 'neutro';
  }
  if (estado.hostil) {
    return `hostil${estado.hostilMotivo ? ` (${estado.hostilMotivo})` : ''}`;
  }
  if (estado.aliado) {
    return 'aliado';
  }
  return 'neutro';
}

function nomeDoPersonagem(universo, id) {
  if (!id) {
    return '';
  }

  const canonico = universo?.knowledge?.getNPC?.(id);
  const original = (universo?.npcs || []).find(npc => npc.id === id);
  return canonico?.nome || original?.nome || id;
}

function formatarRelacoes(universo, ids) {
  return [...new Set(Array.isArray(ids) ? ids : [])]
    .map(id => nomeDoPersonagem(universo, id))
    .filter(Boolean)
    .slice(0, 6)
    .join(', ');
}

function formatarNpc(npc, universo, { compacto = false, completo = false } = {}) {
  const estado = npc.estado || {};
  const knowledge = universo?.knowledge;
  const termos = obterTermosUniverso(universo);
  const fruta =
    (npc.frutaId && knowledge?.getFruta
      ? knowledge.getFruta(npc.frutaId)
      : null) ||
    npc.fruta ||
    null;
  const frutaNome = typeof fruta === 'string' ? fruta : fruta?.nome || null;
  const haki = Array.isArray(npc.haki) && npc.haki.length
    ? npc.haki.join(', ')
    : 'nenhum registrado';
  const memorias = Array.isArray(estado.memorias)
    ? estado.memorias
        .map(memoria =>
          typeof memoria === 'string' ? memoria : memoria?.texto || '',
        )
        .filter(Boolean)
        .slice(-(compacto ? 2 : completo ? 12 : LIMITE_MEMORIAS_PROMPT))
    : [];
  const alcunha = npc.epiteto || npc.apelido || null;
  const camposIncerto = new Set(
    Array.isArray(npc.camposVerificar) ? npc.camposVerificar : [],
  );
  const marcaIncerto = chave => (camposIncerto.has(chave) ? ' (INCERTO)' : '');
  const aliados = formatarRelacoes(universo, npc.aliados);
  const inimigos = formatarRelacoes(universo, npc.inimigos);
  const origem = npc.procedural
    ? 'PROCEDURAL DA CAMPANHA'
    : npc.original
      ? 'ORIGINAL DA CAMPANHA'
      : 'CÂNONE';
  const confiabilidade = npc.procedural
    ? 'personagem procedural; não é cânone'
    : npc.original
      ? 'conteúdo original; não é cânone'
      : npc.verificar
        ? `INCERTO — não trate como fato confirmado${
            camposIncerto.size
              ? ` (campos: ${[...camposIncerto].join(', ')})`
              : ''
          }`
        : 'verificado';
  const fonte = npc.procedural
    ? 'criação procedural desta campanha'
    : npc.original
      ? 'criação desta campanha'
      : `base local importada da wiki${
          npc.revisaoWiki ? `, revisão ${npc.revisaoWiki}` : ''
        }${npc.verificadoEm ? `, verificado em ${npc.verificadoEm}` : ''}`;
  const objetivos =
    npc.objetivos ||
    npc.objetivo ||
    'não registrados na base; não afirme um objetivo canônico específico';
  const limitacoes =
    npc.limitacoes ||
    'não detalhadas na base; não invente limitações canônicas';
  const localDoNpc = estado.local ?? npc.local;
  const habilidades = [
    frutaNome
      ? `${termos.fruta}: ${frutaNome}${
          fruta?.tipo && !fruta?.verificar ? ` (${fruta.tipo})` : ''
        }${
          fruta?.verificar
            ? ' (registro incerto; não revele detalhes posteriores à timeline)'
            : ''
        }${fruta?.poder ? ` — ${fruta.poder}` : ''}`
      : `${termos.fruta}: nenhuma registrada`,
    `${termos.haki} (referência da base): ${haki}${marcaIncerto('haki')}`,
  ].join(' | ');

  const linhas = [
    `- ${npc.nome}${alcunha ? ` ("${alcunha}")` : ''} [id: ${
      npc.id
    }] | Origem: ${origem}`,
    `  Papel: ${npc.papel || 'não registrado'}${
      npc.descricao ? ` | Aparência/resumo: ${npc.descricao}` : ''
    }`,
    `  ${termos.grupo}: ${npc.tripulacao || 'desconhecida'} | Status: ${
      estado.vivo === false ? 'morto' : 'vivo'
    } | Atitude: ${formatarAtitude(estado)}`,
    `  Confiabilidade: ${confiabilidade} | Fonte: ${fonte}`,
    `  Personalidade: ${
      npc.personalidade || 'não registrada (não afirme em detalhes)'
    }${marcaIncerto('personalidade')}`,
    `  Essência: ${
      npc.essencia || 'não registrada (siga apenas a personalidade acima)'
    }${marcaIncerto('essencia')}`,
    `  Objetivos: ${objetivos}`,
    `  Relações: Aliados: ${
      aliados || 'nenhum registrado'
    } | Inimigos: ${inimigos || 'nenhum registrado'}`,
    `  Habilidades: ${habilidades}`,
    `  Limitações: ${limitacoes}`,
    `  Local: ${localDoNpc || 'desconhecido'}${marcaIncerto('local')}`,
  ];

  if (
    !compacto &&
    !npc.procedural &&
    !npc.original &&
    npc.historia?.biografia
  ) {
    linhas.push(
      `  História canônica (trecho da base; pode conter informação posterior ao ponto atual): ${npc.historia.biografia}`,
    );
  }

  if (npc.procedural) {
    linhas.push(
      compacto
        ? '  Origem narrativa: procedural desta campanha; não é cânone.'
        : '  Origem narrativa: personagem procedural desta campanha; não apresente como fato do cânone.',
    );
  } else if (npc.original) {
    linhas.push(
      compacto
        ? '  Origem narrativa: original desta campanha; não é cânone.'
        : '  Origem narrativa: conteúdo original desta campanha; não apresente como fato do cânone.',
    );
  }

  if (memorias.length) {
    linhas.push(`  Memórias sobre o jogador: ${memorias.join(' / ')}`);
  }

  return linhas.join('\n');
}

function formatarEvento(evento, causas = null) {
  const normalizado = normalizarEvento(evento);
  if (!normalizado) {
    return '';
  }

  const personagens = normalizado.personagens.length
    ? ` | personagens: ${normalizado.personagens.join(', ')}`
    : '';
  const causaResumo = normalizado.causaId
    ? causas?.get(normalizado.causaId)
    : null;
  const causa = normalizado.causaId
    ? ` | causa: ${normalizado.causaId}${
        causaResumo ? ` (${causaResumo})` : ''
      }`
    : '';
  const local = normalizado.local ? ` | local: ${normalizado.local}` : '';

  return `- #${normalizado.ordem} [${normalizado.tipo}/${normalizado.origem}] ${
    normalizado.resumo
  }${personagens}${causa}${local}`;
}

function formatarBlocoProcedural(
  mundo,
  sugestaoProcedural,
  { compacto = false, essencial = false } = {},
) {
  const procedural = mundo?.procedural || {};
  const linhas = [
    'PROCEDIMENTO DA CAMPANHA:',
    `- Semente persistente: ${procedural.seed || 'não registrada'}`,
    `- Nível de divergência: ${procedural.nivelDivergencia || 'medio'}`,
    `- Eventos registrados: ${Number(procedural.contadorEventos) || 0}`,
  ];

  const nivel = procedural.nivelDivergencia || 'medio';
  if (nivel === 'baixo') {
    linhas.push(
      '- Diretriz: prefira referências canônicas ainda compatíveis com as escolhas; divergências devem ser pequenas e raras.',
    );
  } else if (nivel === 'alto') {
    linhas.push(
      '- Diretriz: aceite ramificações maiores, mas sempre causais, coerentes com o histórico e limitadas pela base.',
    );
  } else {
    linhas.push(
      '- Diretriz: equilibre referências canônicas e consequências próprias da campanha.',
    );
  }

  linhas.push(
    '- A divergência procedural muda apenas clima, oportunidades, encontros e conflitos. Ela nunca altera personalidade, sonhos, valores ou memória dos personagens.',
  );

  if (sugestaoProcedural) {
    linhas.push(
      `SUGESTÃO PROCEDURAL DESTE TURNO (opcional): [${sugestaoProcedural.id}] ${sugestaoProcedural.tipo} — ${sugestaoProcedural.resumo}`,
    );
    if (sugestaoProcedural.personagens?.length) {
      linhas.push(
        `- Personagens já existentes na sugestão: ${sugestaoProcedural.personagens.join(
          ', ',
        )}`,
      );
    }
    linhas.push(
      '- Use a sugestão apenas se ela fizer sentido para a ação do jogador. Se usar, registre eventoOrigem "procedural" e eventoCausaId com o id acima.',
    );
  } else {
    linhas.push(
      '- Nenhuma sugestão procedural confiável neste turno. Siga a ação do jogador e os eventos recentes.',
    );
  }

  const eventosNormalizados = Array.isArray(mundo?.eventos)
    ? mundo.eventos.map(normalizarEvento).filter(Boolean)
    : [];
  const causas = new Map(
    eventosNormalizados.map(evento => [evento.id, evento.resumo]),
  );
  const eventos = eventosNormalizados
    .slice(-(essencial ? 1 : compacto ? 2 : 5))
    .map(evento => formatarEvento(evento, causas));

  linhas.push(
    `EVENTOS RECENTES E CAUSAS:\n${
      eventos.length
        ? eventos.join('\n')
        : 'Nenhum evento relevante registrado ainda.'
    }`,
  );

  return linhas.join('\n');
}

export function contarTurnosNoMesmoLocal(diario, localId) {
  if (!localId) {
    return 0;
  }
  const eventos = normalizarEventos(Array.isArray(diario) ? diario : []);
  let total = 0;
  for (let indice = eventos.length - 1; indice >= 0; indice -= 1) {
    const localEvento = eventos[indice]?.local;
    if (!localEvento || String(localEvento) !== String(localId)) {
      break;
    }
    total += 1;
  }
  return total;
}

function formatarDiario(diario, limite = LIMITE_DIARIO_PROMPT) {
  const eventos = normalizarEventos(
    Array.isArray(diario) ? diario : [],
  ).slice(-limite);

  if (!eventos.length) {
    return 'Nenhum evento importante registrado ainda.';
  }

  return eventos
    .map(
      evento =>
        `- #${evento.ordem} [${evento.tipo}] ${evento.resumo}${
          evento.local ? ` (${evento.local})` : ''
        }`,
    )
    .join('\n');
}

function formatarHistoricoAcoes(historico, limite = LIMITE_ACOES_PROMPT) {
  const acoes = (Array.isArray(historico) ? historico : [])
    .map(acao => (typeof acao === 'string' ? acao.trim() : ''))
    .filter(Boolean)
    .slice(-limite);

  return acoes.length
    ? acoes.map((acao, indice) => `- ${indice + 1}. ${acao}`).join('\n')
    : 'Nenhuma ação anterior registrada.';
}

function formatarPistas(pistas, limite = 15) {
  const lista = (Array.isArray(pistas) ? pistas : [])
    .map(pista => (typeof pista === 'string' ? pista.trim() : ''))
    .filter(Boolean)
    .slice(-limite);

  return lista.length
    ? lista.map((pista, indice) => `- ${indice + 1}. ${pista}`).join('\n')
    : 'Nenhuma pista descoberta ainda.';
}

function formatarSegredos(segredos, limite = 6) {
  const lista = (Array.isArray(segredos) ? segredos : [])
    .filter(segredo => segredo && segredo.id && segredo.conteudo)
    .slice(0, limite);

  if (!lista.length) {
    return 'Nenhum segredo interno registrado nesta campanha.';
  }

  return lista
    .map(
      segredo =>
        `- [${segredo.id}] ${segredo.revelado ? 'REVELADO' : 'NÃO REVELADO'} — ${
          segredo.titulo
        }: ${segredo.conteudo}`,
    )
    .join('\n');
}

function formatarInicio(
  inicio,
  aberturaEmJogo = '',
  termos = null,
  limiteAbertura = 1800,
) {
  if (!inicio || typeof inicio !== 'object') {
    return '';
  }
  const rotuloGrupo = termos?.grupo || 'Grupo';

  const npcs = (Array.isArray(inicio.npcs) ? inicio.npcs : [])
    .map(npc =>
      `${npc.nome}${npc.relacao ? ` — ${npc.relacao}` : ''}`,
    )
    .filter(Boolean)
    .join('; ') || 'nenhum NPC importante definido';
  const relacoes = (Array.isArray(inicio.relacoes) ? inicio.relacoes : [])
    .map(relacao => `${relacao.nome}: ${relacao.relacao}`)
    .filter(Boolean)
    .join(' | ');
  const divergencias = (Array.isArray(inicio.divergencias)
    ? inicio.divergencias
    : []
  )
    .slice(0, 6)
    .map(divergencia => `- ${divergencia}`)
    .join('\n');
  const abertura = String(aberturaEmJogo || inicio.abertura || '')
    .trim()
    .slice(0, limiteAbertura);

  return `INÍCIO OBRIGATÓRIO DESTA CAMPANHA (não substitua, não reinicie, não mude local/vínculo/época sem causa):
- Situação: ${inicio.situacaoTitulo || inicio.situacao || 'não definida'}
- Contexto temporal: ${inicio.contexto || 'não definido'}
- Local: ${inicio.localNome || inicio.localId || 'não definido'}
- Vínculo do protagonista: ${inicio.vinculoTitulo || inicio.vinculo || 'não definido'}
- Motivo do vínculo: ${inicio.motivoVinculo || 'não detalhado'}
- ${rotuloGrupo}: ${inicio.tripulacao || 'nenhum grupo definido'}
- NPCs confirmados: ${npcs}
- Relações prévias: ${relacoes || 'nenhuma relação detalhada'}
- Objetivo imediato: ${inicio.objetivoImediato || 'não definido'}
- Problema inicial: ${inicio.problemaInicial || 'não definido'}
- Primeiro passo: ${inicio.primeiroPasso || 'não definido'}
- Divergências registradas:
${divergencias || '- nenhuma divergência adicional'}
- Abertura já registrada: ${abertura || 'não registrada'}`;
}

function formatarRelacoesConhecidas({
  universo,
  mundo,
  compacto = false,
  essencial = false,
  completo = false,
}) {
  const knowledge = universo?.knowledge;
  if (!knowledge || !mundo) {
    return '';
  }

  const registros = [];

  Object.entries(mundo.personagens || {}).forEach(([id, estado]) => {
    if (!estado || estado.vivo === false) {
      return;
    }

    const memorias = Array.isArray(estado.memorias)
      ? estado.memorias
          .map(memoria =>
            typeof memoria === 'string' ? memoria : memoria?.texto || '',
          )
          .filter(Boolean)
          .slice(-(essencial ? 1 : compacto ? 2 : completo ? 12 : LIMITE_MEMORIAS_PROMPT))
      : [];

    if (!memorias.length && !estado.hostil && !estado.aliado) {
      return;
    }

    const canonico = knowledge.getNPC ? knowledge.getNPC(id) : null;
    const original = (universo.npcs || []).find(npc => npc.id === id);
    const nome = canonico?.nome || original?.nome || estado.nome || id;
    const relacao = estado.hostil
      ? `hostil${estado.hostilMotivo ? `: ${estado.hostilMotivo}` : ''}`
      : estado.aliado
        ? 'aliado'
        : 'neutro';

    registros.push({
      texto: `- ${nome} [${id}] (${relacao}): ${
        memorias.length ? memorias.join(' / ') : 'sem memória recente'
      }`,
      prioridade:
        (estado.hostil || estado.aliado ? 100 : 0) + memorias.length,
    });
  });

  return registros
    .sort((a, b) => b.prioridade - a.prioridade)
    .slice(0, essencial ? 4 : compacto ? 6 : completo ? 40 : LIMITE_RELACOES_PROMPT)
    .map(registro => registro.texto)
    .join('\n');
}

function montarBlocoMundo({
  universo,
  mundo,
  sugestaoProcedural = null,
  compacto = false,
  ultraCompacto = false,
  essencial = false,
  completo = false,
}) {
  const knowledge = universo?.knowledge;
  if (!knowledge || !mundo) {
    return '';
  }

  const termos = obterTermosUniverso(universo);
  const jogador = mundo.jogador || {};
  const local = knowledge.getIsland
    ? knowledge.getIsland(jogador.localAtual)
    : null;
  const localUniverso = (universo.locais || []).find(
    item => item.id === jogador.localAtual,
  );
  const ponto = knowledge.getPontoDaTimeline
    ? knowledge.getPontoDaTimeline(mundo.pontoDaTimeline)
    : null;
  const fruta = jogador.fruta && knowledge.getFruta
    ? knowledge.getFruta(jogador.fruta)
    : null;
  const npcsCanonicos = knowledge.getNPCsNoLocal
    ? knowledge.getNPCsNoLocal(jogador.localAtual, mundo)
    : [];

  // Quando a campanha está em um local original do universo (fora da base
  // canônica), os NPCs originais continuam válidos para a cena.
  const npcsOriginais = local
    ? []
    : (universo.npcs || [])
        .filter(npc => npc.localId === jogador.localAtual)
        .map(npc => ({
          ...npc,
          original: true,
          local: jogador.localAtual,
          estado: mundo.personagens?.[npc.id] || null,
        }));

  const idsPresentes = new Set();
  const npcs = [...npcsCanonicos, ...npcsOriginais]
    .filter(npc => {
      if (!npc || !npc.id || idsPresentes.has(npc.id)) {
        return false;
      }
      idsPresentes.add(npc.id);
      return true;
    })
    .slice(
      0,
      completo
        ? 24
        : essencial
          ? 1
          : ultraCompacto
            ? 2
            : compacto
              ? 4
              : LIMITE_NPCS_PROMPT,
    );

  const nomeDoLocal =
    local?.nome || localUniverso?.nome || jogador.localAtual || 'desconhecida';
  const descricaoDoLocal = local?.descricao || localUniverso?.descricao || '';

  const frutasIndisponiveis = Object.entries(mundo.frutas || {})
    .filter(([, estado]) => estado && estado.disponivel === false)
    .slice(0, completo ? 40 : 12)
    .map(([id, estado]) => {
      const ficha = knowledge.getFruta ? knowledge.getFruta(id) : null;
      const dono = estado.dono || 'desconhecido';
      return `${ficha?.nome || id} (dono: ${dono})`;
    });

  const mortos = Object.entries(mundo.personagens || {})
    .filter(([, estado]) => estado && estado.vivo === false)
    .slice(0, completo ? 40 : LIMITE_MORTOS_PROMPT)
    .map(([id]) => {
      const ficha = knowledge.getNPC ? knowledge.getNPC(id) : null;
      return ficha?.nome || id;
    });

  const relacoesConhecidas = formatarRelacoesConhecidas({
    universo,
    mundo,
    compacto,
    essencial,
    completo,
  });
  const detalhesDoLocal = [
    local?.localizacao ? `Localização: ${local.localizacao}` : '',
    local?.perigo ? `Perigo: ${local.perigo}` : '',
    local?.verificar
      ? 'Registro INCERTO: não afirme detalhes como fato'
      : 'Registro verificado',
    local?.revisaoWiki ? `revisão ${local.revisaoWiki}` : '',
    local?.verificadoEm ? `verificado em ${local.verificadoEm}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  const nascimentoJogador = nascimentoDoJogador(jogador, termos);
  const jogadorSemEnergia = jogador.podeUsarEnergia === false;
  const poderesJogador = [
    'PODERES DO JOGADOR:',
    ...(nascimentoJogador ? [`- ${nascimentoJogador}`] : []),
    `- ${termos.fruta}: ${fruta?.nome || 'nenhuma'}${
      fruta?.tipo && !fruta?.verificar ? ` (${fruta.tipo})` : ''
    }${
      fruta?.verificar
        ? ' (registro incerto; não revele detalhes posteriores à timeline)'
        : ''
    }${fruta?.poder ? ` — ${fruta.poder}` : ''}`,
    `- ${termos.haki}: ${
      jogadorSemEnergia
        ? `não pode usar ${termos.haki.toLowerCase()}`
        : formatarHaki(jogador.haki, knowledge, termos.hakiTipos)
    }`,
    `- Recompensa: ${formatarNumero(jogador.recompensa)} ${termos.unidadeRecompensa}`,
    `- Limites: limite de 1 ${termos.fruta.toLowerCase()}; ${termos.haki} sobe no máximo um nível por turno; recompensa varia no máximo 30.000.000 por turno.`,
  ].join('\n');
  const regrasPoderJogador = jogadorSemEnergia
    ? [
        `- O jogador não pode usar ${termos.haki.toLowerCase()} nem ${termos.fruta.toLowerCase()}s; não ofereça, conceda ou evolua esses poderes.`,
        '- O jogador compensa com corpo, perícia, atributos e ferramentas físicas.',
      ]
    : [
        `- O jogador ${
          jogador.fruta
            ? `já possui ${fruta?.nome || jogador.fruta} e não pode acumular outro`
            : `ainda não possui ${termos.fruta.toLowerCase()}`
        }.`,
        `- ${termos.fruta}, ${termos.haki} e armas do jogador são dele desde o início e podem ser usados livremente; novos poderes e evolução exigem causa narrativa e evoluem no máximo um passo de ${termos.haki} por turno.`,
      ];

  const linhas = [
    `ESTADO DO MUNDO (canônico, base ${mundo.versaoBase || knowledge.versaoBase || '?'}):`,
    ponto
      ? `Ponto da timeline: ${ponto.nome}${
          ponto.contexto ? ` — ${ponto.contexto}` : ''
        }`
      : 'Ponto da timeline não informado.',
    `Local atual: ${nomeDoLocal}${
      descricaoDoLocal ? ` — ${descricaoDoLocal}` : ''
    }${local?.regiao || local?.mar ? ` (${local.regiao || local.mar})` : ''}${
      !local && localUniverso
        ? ' [local original da campanha, não cânone]'
        : ''
    }${detalhesDoLocal ? `\n  ${detalhesDoLocal}` : ''}`,
    poderesJogador,
    formatarBlocoProcedural(mundo, sugestaoProcedural, {
      compacto,
      essencial,
    }),
    `NPCS DISPONÍVEIS NESTE LOCAL (CANDIDATOS; escolha somente quem realmente aparece nesta cena):\n${
      npcs.length
        ? npcs
            .map(npc => formatarNpc(npc, universo, { compacto, completo }))
            .join('\n')
        : 'Nenhum NPC disponível na base local neste local.'
    }`,
    `NPCS CONHECIDOS E RELAÇÕES:\n${
      relacoesConhecidas || 'Nenhuma relação ou memória registrada ainda.'
    }`,
    mundo.combate
      ? `COMBATE ${mundo.combate.ativo ? 'ATIVO' : 'ENCERRADO'}: ${
          mundo.combate.inimigo?.nome || 'inimigo'
        } (vida ${mundo.combate.inimigo?.vida ?? '?'}/${
          mundo.combate.inimigo?.vidaMaxima ?? '?'
        }), turno ${mundo.combate.turno ?? 1}${
          mundo.combate.resultado
            ? `, resultado ${mundo.combate.resultado}`
            : ''
        }. O motor resolve o combate; não invente dano, morte ou fuga.`
      : '',
    `REGRAS DE CONSISTÊNCIA DERIVADAS DO ESTADO:
- Mortos (não aparecem vivos): ${mortos.length ? mortos.join(', ') : 'nenhum'}.
- ${termos.fruta}s indisponíveis (não podem ser usados): ${
      frutasIndisponiveis.length ? frutasIndisponiveis.join('; ') : 'nenhum'
    }.
${regrasPoderJogador.join('\n')}
- NPCs hostis mantêm o motivo registrado e agem de acordo, mesmo que o jogador tente conversar.
- Só registre memória em NPC que esteja presente neste local.
- Não mate nem ressuscite ninguém sem explicar o fato em mundo.evento citando o NPC.`,
  ];

  return linhas.join('\n');
}

function formatarMemoriaPersistente({
  contexto,
  resumoAcumulado = '',
  compacto = false,
  ultraCompacto = false,
  essencial = false,
  maximoConhecimento = false,
}) {
  const completo =
    maximoConhecimento && !compacto && !ultraCompacto && !essencial;
  const limiteFatos = completo
    ? 60
    : essencial
      ? 5
      : ultraCompacto
        ? 16
        : LIMITE_FATOS_PROMPT;
  const limiteDecisoes = completo
    ? 30
    : essencial
      ? 6
      : ultraCompacto
        ? 8
        : LIMITE_DECISOES_PROMPT;
  const preparar = (itens, maxChars) =>
    (Array.isArray(itens) ? itens : []).map(item => {
      const texto = String(item);
      return texto.length > maxChars
        ? `${texto.slice(0, Math.max(0, maxChars - 1))}…`
        : texto;
    });
  const fatos = selecionarComPrioridade(
    preparar(contexto.fatos, completo ? 420 : essencial ? 150 : 280),
    limiteFatos,
    4,
  );
  const decisoes = selecionarComPrioridade(
    preparar(contexto.decisoes, completo ? 480 : essencial ? 180 : 320),
    limiteDecisoes,
    2,
  );
  const resumo = String(resumoAcumulado || '').slice(
    0,
    completo ? 3200 : essencial ? 350 : ultraCompacto ? 600 : 1400,
  );

  if (!fatos.length && !decisoes.length && !resumo) {
    return '';
  }

  const partes = [
    'MEMÓRIA PERSISTENTE DA CAMPANHA (fatos e escolhas já validados; use como continuidade, sem contradizer e sem tratá-los como cânone externo):',
  ];

  if (resumo) {
    partes.push(`RESUMO ACUMULADO DE TURNOS ANTERIORES:\n${resumo}`);
  }
  if (fatos.length) {
    partes.push(
      `FATOS PERMANENTES:\n${fatos.map(fato => `- ${fato}`).join('\n')}`,
    );
  }
  if (decisoes.length) {
    partes.push(
      `ESCOLHAS E CONSEQUÊNCIAS IMPORTANTES:\n${decisoes
        .map(decisao => `- ${decisao}`)
        .join('\n')}`,
    );
  }

  return partes.join('\n');
}

function montarBlocoObjetivoCentralOculto({
  universo,
  campanha,
  compacto = false,
  local = null,
  localInicial = null,
} = {}) {
  if (!campanha || campanha.modoCriativo) {
    return '';
  }
  const etapas = normalizarEtapasObjetivo(universo);
  if (!etapas.length) {
    return '';
  }
  const progresso = normalizarProgressoObjetivo(
    {
      etapa: campanha.objetivoEtapa,
      turnosSemAvanco: campanha.objetivoTurnosSemAvanco,
      ultimoMarco: campanha.objetivoUltimoMarco,
    },
    etapas.length,
  );
  if (progresso.etapa >= etapas.length) {
    return [
      'CAMINHO OCULTO DO OBJETIVO (uso interno; NUNCA mostre esta lista, marcadores ou etapas ao jogador):',
      '- Todas as etapas foram cumpridas; o objetivo já foi concluído.',
    ].join('\n');
  }

  const turnoAtual = progresso.turnosSemAvanco + 1;
  const atual = etapas[progresso.etapa];
  const condicaoLocal = atual.condicaoLocal || null;
  const descricaoLocal = condicaoLocal?.descricao || '';
  const localPermitido = localAtendeCondicaoLocal(
    condicaoLocal,
    local,
    localInicial,
  );
  const localBloqueia = Boolean(condicaoLocal) && !localPermitido;
  const nomeLocal = local?.nome || local?.id || 'local atual';
  const linhaCondicao = descricaoLocal
    ? `Onde cumprir a etapa: ${descricaoLocal}.`
    : '';
  const linhaBloqueio = localBloqueia
    ? `LOCAL ATUAL NÃO PERMITE ESTA ETAPA (${nomeLocal}): a cena e as escolhas devem mostrar que é preciso viajar para ${descricaoLocal}; não marque "objetivoMarco" nem "objetivoConcluido" enquanto o protagonista ficar aqui; se ele escolher ficar, siga a trama local sem concluir a etapa.`
    : '';
  let orientacao = '';
  if (localBloqueia && turnoAtual >= OBJETIVO_TURNOS_CRITICOS) {
    orientacao = `CRÍTICO (parado há ${progresso.turnosSemAvanco} turnos): a etapa atual "${atual.titulo}" exige outro local (${descricaoLocal}), e o protagonista está em ${nomeLocal}. NÃO conclua a etapa aqui: resuma a preparação (dias/semanas/meses) e faça a ficção convergir para a viagem — mostre o caminho ou o destino e ofereça uma escolha explícita de viajar; se a ação do jogador já for viajar, narre a chegada em cena.`;
  } else if (
    localBloqueia &&
    turnoAtual >= OBJETIVO_TURNOS_ATE_OPORTUNIDADE
  ) {
    orientacao = `OPORTUNIDADE OBRIGATÓRIA (parado há ${progresso.turnosSemAvanco} turnos): crie nesta cena uma chance concreta de seguir viagem para cumprir a etapa atual ("${atual.titulo}") — mapa, navio, aliado, pista ou escolha explícita de partir — sem concluir a etapa neste local; pode resumir dias/semanas.`;
  } else if (turnoAtual >= OBJETIVO_TURNOS_CRITICOS) {
    orientacao = `CRÍTICO (parado há ${progresso.turnosSemAvanco} turnos): NÃO abra nova subtrama nem persiga objetivo menor. Resuma tempo (dias/semanas/meses) e viagem se precisar e faça a ficção convergir para a etapa atual "${atual.titulo}": coloque o antagonista/obstáculo diante do jogador e apresente uma escolha decisiva que, se tomada, cumpre a etapa (se for a última, entrega o objetivo em cena). Se a ação do jogador neste turno já for razoável e compatível, considere a etapa cumprida com um evento concreto e marque "objetivoMarco" (e "objetivoConcluido": true se for a última): mostre o momento decisivo em cena, com antagonista, diálogo e consequência; resuma só a preparação em uma frase. Não entregue de graça nem adie.`;
  } else if (turnoAtual >= OBJETIVO_TURNOS_ATE_OPORTUNIDADE) {
    orientacao = `OPORTUNIDADE OBRIGATÓRIA (parado há ${progresso.turnosSemAvanco} turnos): crie nesta cena uma chance concreta e não óbvia ligada DIRETAMENTE à etapa atual ("${atual.titulo}"), não a um objetivo menor; pode resumir dias/semanas; não entregue de graça.`;
  } else if (!localBloqueia && turnoAtual >= OBJETIVO_MIN_TURNOS_POR_ETAPA) {
    orientacao =
      'Preparação mínima cumprida: se a ação e o evento concreto cumprirem a etapa atual, marque "objetivoMarco" (e "objetivoConcluido": true se for a última).';
  }

  if (compacto) {
    const descricaoAtual = atual.descricao
      ? `: ${atual.descricao.slice(0, 120)}`
      : '';
    const linhasCompactas = [
      'OBJETIVO OCULTO (interno; nunca mostre ao jogador):',
      `Etapa ${progresso.etapa + 1}/${etapas.length}: ${atual.titulo}${descricaoAtual}`,
      `Turnos sem avanço: ${progresso.turnosSemAvanco} (este=${turnoAtual}, mínimo ${OBJETIVO_MIN_TURNOS_POR_ETAPA}). Cada etapa é um ato de arco de anime: viagem, aliados/tripulação e antagonista ativo; avance ≤1 etapa/turno só com evento concreto após o mínimo; escolhas variadas com trade-offs, sem indicar a certa; erros podem gerar "objetivoRetrocesso": true (máx. 1 etapa, nunca abaixo do início, com rota alternativa); nunca impossível. Na etapa final, clímax jogável: antagonista frente a frente e escolha decisiva que o enfrente ou engane; só conclua após a ação do jogador e mostre o desfecho em cena, sem resumir.`,
    ];
    if (linhaCondicao) {
      linhasCompactas.push(linhaCondicao);
    }
    if (linhaBloqueio) {
      linhasCompactas.push(linhaBloqueio);
    }
    if (atual.requisitoConclusao?.descricao) {
      linhasCompactas.push(
        `Conclusão da etapa final (evento + objetivoMarco devem mostrar em cena): ${atual.requisitoConclusao.descricao}.`,
      );
    }
    if (orientacao) {
      linhasCompactas.push(orientacao);
    }
    return linhasCompactas.join('\n');
  }

  const linhasEtapas = etapas
    .map((etapa, indice) => {
      const marcador =
        indice < progresso.etapa
          ? '[ok]'
          : indice === progresso.etapa
            ? '→ [ATUAL]'
            : '[ ]';
      const descricao =
        indice === progresso.etapa && etapa.descricao
          ? ` — ${etapa.descricao}`
          : '';
      return `${indice + 1}) ${marcador} ${etapa.titulo}${descricao}`;
    })
    .join('; ');

  const linhas = [
    'CAMINHO OCULTO DO OBJETIVO (uso interno; nunca mostre ao jogador):',
    `Etapas: ${linhasEtapas}`,
    `Turnos sem avanço: ${progresso.turnosSemAvanco} (este turno = ${turnoAtual}; mínimo de ${OBJETIVO_MIN_TURNOS_POR_ETAPA} turnos entre etapas).`,
    '- Avance no máximo 1 etapa por turno, só com evento concreto e após o mínimo; o avanço nasce da ficção, sem checklist visível.',
    '- Cada etapa é um ato de arco de anime: faça a trama viajar, apresente aliados/tripulação com agenda e mantenha o antagonista ativo agindo entre os turnos; escolhas com métodos diferentes e trade-offs reais, sem indicar a certa ou a errada.',
    '- CLÍMAX JOGÁVEL: na etapa final, o antagonista/obstáculo final fica frente a frente e age; coloque uma escolha decisiva que o enfrente, engane ou pactue com custo, e só no turno seguinte, depois da ação do jogador, mostre o desfecho em cena e marque "objetivoConcluido": true. Não resuma o clímax nem deixe que o epílogo o substitua.',
    '- Erros podem atrasar o caminho; com retrocesso concreto, use "objetivoRetrocesso": true (máx. 1 etapa, nunca abaixo do início) e ofereça uma rota alternativa. Nunca torne o objetivo impossível.',
  ];

  if (linhaCondicao) {
    linhas.push(`- ${linhaCondicao}`);
  }
  if (linhaBloqueio) {
    linhas.push(`- ${linhaBloqueio}`);
  }
  if (atual.requisitoConclusao?.descricao) {
    linhas.push(
      `- CONCLUSÃO DA ETAPA FINAL: só marque "objetivoConcluido": true quando o "evento" e o "objetivoMarco" mostrarem em cena: ${atual.requisitoConclusao.descricao}.`,
    );
  }

  if (orientacao) {
    linhas.push(`- ${orientacao}`);
  }

  return linhas.join('\n');
}

export function montarPrompt({
  universo,
  personagem,
  memoria,
  acao,
  localAtual,
  missoes = [],
  mundo = null,
  campanha = null,
  sugestaoProcedural = null,
  maximoConhecimento = false,
} = {}) {
  if (!universo || !universo.config) {
    throw new Error('Não é possível montar o prompt sem um universo.');
  }
  if (!personagem) {
    throw new Error('Não é possível montar o prompt sem um personagem.');
  }

  const config = universo.config;
  const promptUniverso = universo.prompt || {};
  const termos = obterTermosUniverso(universo);
  const contexto = obterContextoMemoria(memoria);
  const knowledge = universo.knowledge || null;
  const mundoAtivo = Boolean(knowledge && mundo);
  const local = mundoAtivo
    ? knowledge.getIsland(mundo.jogador?.localAtual)
    : (universo.locais || []).find(item => item.id === localAtual);
  const localObjetivo = infoLocalDoUniverso(
    universo,
    mundoAtivo ? mundo?.jogador?.localAtual : localAtual,
  );
  const npcsRelevantes = (universo.npcs || [])
    .filter(npc => !localAtual || npc.localId === localAtual)
    .slice(0, 4);
  const locaisConhecidos = (universo.locais || []).slice(0, 5);
  const limiteVida = Number(config.limites?.variacaoVidaPorTurno ?? 10);
  const limiteItens = Number(config.limites?.itensPorTurno ?? 3);
  const ferimentoLeve = Math.max(1, Math.round(limiteVida * 0.2));
  const ferimentoSerio = Math.max(
    ferimentoLeve + 1,
    Math.round(limiteVida * 0.5),
  );
  const missoesPendentes = (missoes || [])
    .filter(missao => missao.status !== 'concluida')
    .slice(0, 4);
  const sugestaoDoTurno =
    sugestaoProcedural ||
    (mundoAtivo
      ? sugerirEventoProcedural({
          universo,
          mundo,
          acao,
          turno: contexto.totalTurnos + 1,
        })
      : null);
  const diario = campanha?.diario?.length
    ? campanha.diario
    : mundo?.eventos || [];
  const resumoDaHistoria =
    campanha?.resumoDaHistoria || contexto.resumo || '';
  const inicio = campanha?.inicio || null;
  const objetivoAtual = campanha?.objetivoAtual || '';
  const objetivoCentral = campanha?.objetivoCentral || '';
  const proximoPasso = campanha?.proximoPasso || '';
  const pistas = campanha?.pistas || [];
  const segredos = campanha?.segredos || [];
  const historicoAcoes = campanha?.historicoAcoes || [];

  const construir = ({
    compacto = false,
    ultraCompacto = false,
    essencial = false,
    usarIndice = false,
  } = {}) => {
    const modoEnxuto = compacto || ultraCompacto || essencial;
    const completo = maximoConhecimento && !modoEnxuto;
    const blocoObjetivoOculto = montarBlocoObjetivoCentralOculto({
      universo,
      campanha,
      compacto: modoEnxuto,
      local: localObjetivo,
      localInicial: campanha?.inicio?.localId || null,
    });
    const regraEscolhas =
      '- ESCOLHAS SEM RESPOSTA ÓBVIA: opções com métodos e trade-offs diferentes (risco, custo, aliança, moral), sem uma opção obviamente certa ou errada e sem rotular ou destacar a que ajuda o objetivo.';
    const regraCampanha = campanha?.modoCriativo
      ? '- No modo criativo, siga o objetivo personalizado como critério de vitória e conduza a história em etapas próprias, sem revelar o final de antemão.'
      : '- Na campanha normal, mantenha o horizonte do objetivo central, avance um passo concreto por turno e siga o CAMINHO OCULTO DO OBJETIVO sem exibi-lo ao jogador: resuma preparações longas e não gaste turnos em burocracia, conversa fiada ou deslocamento sem conflito.';
    const regrasObjetivo =
      '- Objetivo: "mundo.objetivoMarco" string|null = marco concreto da etapa atual neste turno (exige evento concreto e mínimo de turnos; nunca revele etapas); "mundo.objetivoRetrocesso": true só para retrocesso real (máx. 1 etapa, nunca abaixo do início, com rota alternativa); "mundo.objetivoConcluido": true só ao cumprir o objetivo (normal: última etapa com marco e evento, após clímax jogado; criativo: ao alcançá-lo).';
    const blocoMundo = montarBlocoMundo({
      universo,
      mundo,
      sugestaoProcedural: sugestaoDoTurno,
      compacto,
      ultraCompacto,
      essencial,
      completo,
    });
    const limiteDiario = essencial
      ? 2
      : ultraCompacto
        ? 3
        : compacto
          ? 5
          : completo
            ? 60
            : LIMITE_DIARIO_PROMPT;
    const limiteAcoes = essencial
      ? 2
      : ultraCompacto
        ? 3
        : compacto
          ? 5
          : completo
            ? 40
            : LIMITE_ACOES_PROMPT;
    const limitePistas = essencial
      ? 4
      : ultraCompacto
        ? 6
        : compacto
          ? 8
          : completo
            ? 40
            : 15;
    const limiteSegredos = essencial
      ? 1
      : ultraCompacto
        ? 2
        : compacto
          ? 3
          : completo
            ? 20
            : 6;
    const turnosRecentes = essencial
      ? contexto.turnos.slice(-1)
      : ultraCompacto
        ? contexto.turnos.slice(-2)
        : compacto
          ? contexto.turnos.slice(-3)
          : contexto.turnos;
    const memoriaPersistente = formatarMemoriaPersistente({
      contexto,
      resumoAcumulado:
        contexto.resumo && contexto.resumo !== resumoDaHistoria
          ? contexto.resumo
          : '',
      compacto,
      ultraCompacto,
      essencial,
      maximoConhecimento,
    });
    const baseParaPrompt = essencial
      ? ''
      : completo
        ? formatarBaseAbertura({
            universo,
            mundo,
            localId: mundo?.jogador?.localAtual,
            completo: true,
          })
        : ultraCompacto || usarIndice
          ? formatarIndiceBase({ universo, compacto })
          : formatarBaseCompletaCompacta({
              universo,
              mundo,
              localId: mundo?.jogador?.localAtual,
              compacto: true,
            });

    const recorteRegras = lista =>
      Array.isArray(lista) ? (essencial ? lista.slice(0, 8) : lista) : [];

    const linhas = [
    promptUniverso.sistema ||
      'Você é o narrador de um RPG narrativo. Conduza a história do jogador.',
    `TOM E ESTILO:\n${promptUniverso.tom || 'Aventura clara e envolvente.'}`,
    `REGRAS NARRATIVAS:\n${recorteRegras(promptUniverso.regrasNarrativas)
      .map(regra => `- ${regra}`)
      .join('\n')}`,
    promptUniverso.regrasCanon?.length
      ? `REGRAS DE CÂNONE:\n${recorteRegras(promptUniverso.regrasCanon)
          .map(regra => `- ${regra}`)
          .join('\n')}`
      : '',
    promptUniverso.regrasProcedurais?.length
      ? `REGRAS DE DIVERGÊNCIA DESTA CAMPANHA:\n${recorteRegras(
          promptUniverso.regrasProcedurais,
        )
          .map(regra => `- ${regra}`)
          .join('\n')}`
      : '',
    'REGRA DE ESSÊNCIA: A divergência procedural muda os EVENTOS, nunca a personalidade, os sonhos e os valores dos personagens. Eles reagem de acordo com sua essência.',
    `REGRAS DE CANONICIDADE E CONFIANÇA:
- A base local e o estado validado são a autoridade; não invente fatos canônicos. "verificar"/"INCERTO" é dúvida, não fato.
- NPCs só sabem o que presenciaram, lembram ou está nas memórias; conteúdo procedural/original pertence só a esta campanha. Respeite a timeline e não revele fatos posteriores.
- NPCs disponíveis são candidatos: use 1-3 relevantes ou crie um procedural (procedural: true, id curto, nome, papel, essência). Se o INÍCIO tiver detalhe incompatível com o local validado, priorize o local e ajuste a cena.
- Aliados que acompanham o protagonista ficam com ele até uma separação narrada; não os devolva a navios/prisões nem mude quem está em cena sem explicação.`,
    `REGRAS DE HISTÓRIA E AVANÇO:
- ARCO DE ANIME: conte em atos — incidente incitante pessoal, chamado à aventura, viagem, aliados/tripulação, antagonista ativo com plano, reviravolta, clímax jogável e consequência. Cada etapa oculta é um ato; personagens, técnicas, facções e locais icônicos agem como personagens, não figurantes.
- VIAGEM E RITMO (CONTEXTO): mude de cenário apenas quando a história pedir — objetivo, missão, pista, ameaça, viagem escolhida pelo jogador ou acontecimento que force a saída. Não há prazo nem contagem de turnos para sair: se o local atual é o palco certo para o objetivo (ex.: treinar ou competir na própria vila para se tornar Kage, investigar a mesma cidade, acompanhar a tripulação), fique nele e faça a trama avançar com eventos, aliados, antagonista e desafios locais. Se a cena pedir viagem, avise antes: deixe claro na narrativa e/ou ofereça uma escolha explícita de viajar ("Viajar para ..."). Só mude "mundo.localAtual" quando a ação do jogador for de viagem/deslocamento ou quando uma viagem narrada em cena (fuga, captura, salto de tempo) levar o protagonista a outro local; se o jogador escolher ficar, respeite a escolha e traga o próximo evento até ele. Nunca teletransporte o protagonista. Resuma deslocamentos em 1 frase e corte para a próxima decisão ou conflito; não gaste cenas em burocracia, espera ou investigação repetitiva. Local x objetivo: só avance ou conclua ("objetivoMarco"/"objetivoConcluido") se o local atual permitir cumprir a etapa pelas regras do universo. Se não permitir, a cena e as escolhas devem mostrar que é preciso viajar e o objetivo não avança enquanto o jogador ficar; se permitir, ele pode concluir sem sair.
- INVESTIGAÇÃO CURTA: o mistério local é só o gatilho. Resolva-o em 1-2 turnos, transforme a pista em ameaça maior ou chamado para viajar e mostre o antagonista agindo (emboscada, roubo, ultimato, cerco ou oferta). Sem burocracia (selos, cera, listas, registros, papéis ou cargos menores).
- TRIPULAÇÃO E ALIADOS: traga cedo 1-2 aliados ou rivais com nome, desejo e agenda própria; eles viajam, cobram, discordam e podem mudar de lado. A equipe cresce a cada ato e tem voz nas decisões.
- ANTAGONISTA ATIVO: o antagonista/força maior tem rosto, plano e iniciativa desde o primeiro ato; age entre turnos (ataca, rouba, chantageia, fecha rotas, manda capangas), reage às escolhas e chega ao clímax como ameaça concreta.
- CONSEQUÊNCIAS REAIS: violência dói, erros custam caro, aliados cobram, inimigos retaliam; sem soluções mágicas ou promoções absurdas.
- CLÍMAX JOGÁVEL: o último ato é confronto em cena, não resumo. O antagonista/obstáculo final fica frente a frente com o jogador e age — não apenas observa ou recua. A escolha decisiva deve enfrentá-lo, enganá-lo ou pactuar com custo; só no turno seguinte, após a ação do jogador, mostre o desfecho em cena e marque "objetivoConcluido": true. Não resuma o clímax nem o deixe para o epílogo; resuma só a preparação.
- ROTAÇÃO DE CENAS: alterne os tipos de cena e nunca repita o mesmo em turnos seguidos: viagem/novo local (quando a história pedir), aliado ou NPC novo, confronto social (negociação, traição, ameaça), descoberta curta, ação/combate e consequência do antagonista. Se os últimos turnos foram de investigação ou negociação no mesmo lugar, traga uma reviravolta, ação ou uma escolha explícita de viajar — mas só troque de local se a história pedir e a ação do jogador ou a narrativa mostrarem a viagem e a chegada.
- ESCOLHAS VARIADAS: 1-3 opções com métodos realmente diferentes (ação direta/movimento, confronto, astúcia/risco, custo social, proteção/fuga), com trade-offs reais, sem indicar a certa ou a errada e sem repetir as opções ou verbos do turno anterior (não ofereça de novo "negociar", "investigar" ou "recuar" logo em seguida). No máximo 1 opção de examinar/negociar; pelo menos 1 de ação direta, viagem ou confronto. O protagonista decide e age, não pede permissão a cada passo.
- Conflitos sociais e capangas menores se resolvem em cena com custo/efeito, sem abrir combate por turnos; reserve o combate do motor para duelos relevantes.
${regraCampanha}
${regraEscolhas}
- Poderes do jogador: ${termos.fruta.toLowerCase()}, ${termos.haki.toLowerCase()} e armas registrados pertencem a ele e podem ser usados livremente; novos poderes ou evolução exigem causa narrativa (treino, encontro, conquista), e ${termos.haki} sobe no máximo um passo por turno.
- Deixe espaço para evoluir: mostre treino, novos usos de ${termos.fruta.toLowerCase()}, técnicas de arma e evolução de ${termos.haki.toLowerCase()} como recompensas graduais, sem entregar maestria de imediato. Armas podem evoluir de comuns a lendárias (armas de nome), sempre com custo narrativo.
- Facções e grupos do universo têm agendas próprias e podem ajudar ou atrapalhar. Use pistas graduais e não revele segredos internos diretamente; não contradiga pistas ou segredos persistidos. Respeite objetivos pessoais do jogador.
- O INÍCIO OBRIGATÓRIO desta campanha já aconteceu. Não o substitua, não recomece a história e não troque local, vínculo, grupo ou época sem causa narrativa (saltos de tempo são permitidos quando o caminho oculto do objetivo pedir a reta final).
- Não encerre a campanha sem clímax, consequências e epílogo.`,
    `UNIVERSO: ${config.nome} — ${config.subtitulo || ''}\n${
      config.descricao || ''
    }`,
    mundoAtivo
      ? blocoMundo
      : `LOCAL ATUAL: ${local?.nome || 'Local desconhecido'}${
          local ? ` — ${local.descricao}` : ''
        }`,
    formatarInicio(
      inicio,
      campanha?.aberturaIA?.narrativa,
      termos,
      essencial ? 700 : ultraCompacto ? 850 : completo ? 2600 : 1800,
    ),
    memoriaPersistente,
    baseParaPrompt,
    `FICHA DO JOGADOR:\nNome: ${personagem.nome}\nEstilo: ${formatarEstilo(
      personagem,
      universo,
    )}\nVida: ${personagem.vida}/${
      personagem.vidaMaxima
    }\nAtributos: ${formatarAtributos(personagem, universo)}\nInventário: ${
      personagem.inventario?.length ? personagem.inventario.join(', ') : 'vazio'
    }`,
    mundoAtivo
      ? ''
      : `PERSONAGENS PRÓXIMOS:\n${
          npcsRelevantes.length
            ? npcsRelevantes
                .map(
                  npc =>
                    `- ${npc.nome}${
                      npc.apelido ? ` ("${npc.apelido}")` : ''
                    }: ${npc.papel}. ${npc.descricao} [conteúdo original da campanha, não cânone]`,
                )
                .join('\n')
            : 'Ninguém em destaque neste local.'
        }\nLOCAIS CONHECIDOS:\n${locaisConhecidos
          .map(item => `- ${item.nome} (${item.tipo})`)
          .join('\n')}`,
    `MISSÕES EM ABERTO:\n${
      missoesPendentes.length
        ? missoesPendentes
            .map(missao =>
              essencial
                ? `- ${missao.titulo}`
                : `- ${missao.titulo}: ${missao.descricao}`,
            )
            .join('\n')
        : 'Nenhuma missão registrada.'
    }`,
    `RESUMO DA HISTÓRIA ATÉ AGORA (turno ${contexto.totalTurnos}):\n${
      String(resumoDaHistoria || 'A história está começando.').slice(
        0,
        essencial ? 900 : completo ? 4000 : 2400,
      )
    }`,
    `DIÁRIO DA AVENTURA (eventos importantes já ocorridos):\n${formatarDiario(
      diario,
      limiteDiario,
    )}`,
    (() => {
      const oferecidas = (campanha?.historicoNarrativo || [])
        .slice(-2)
        .flatMap(item => (Array.isArray(item.escolhas) ? item.escolhas : []))
        .filter(Boolean)
        .slice(-6);
      return oferecidas.length
        ? `ÚLTIMAS ESCOLHAS OFERECIDAS (não repita estes métodos/verbos; proponha caminhos diferentes):\n${oferecidas
            .map(escolha => `- ${String(escolha).slice(0, 120)}`)
            .join('\n')}`
        : '';
    })(),
    `ÚLTIMAS AÇÕES DO JOGADOR:\n${formatarHistoricoAcoes(
      historicoAcoes,
      limiteAcoes,
    )}`,
    campanha?.modoCriativo
      ? `MODO CRIATIVO — OBJETIVO DA CAMPANHA: ${campanha.objetivoCriativo}
- Este objetivo é o critério de vitória e substitui o roteiro padrão do universo. Organize a campanha em etapas próprias para cumpri-lo, usando o cenário e os elementos do universo escolhido.
- A história termina quando esse objetivo for realmente cumprido.
- A jornada deve ser difícil, com custos, riscos, preparação e consequências, mas nunca impossível. Sempre mantenha um caminho plausível: aliados, recursos, informações, treino, negociação ou uma rota alternativa.
- Se o jogador falhar ou perder uma oportunidade, avance com um custo e abra outra possibilidade. Não crie bloqueios definitivos nem declare o objetivo impossível.
- Objetivos extremos exigem preparação e várias etapas; não os resolva em um turno, mas também não os negue para sempre.
- O objetivo pode ser moralmente difícil ou exigir sacrifícios, mas deve ser alcançável dentro da campanha.
- Use "proximoPasso" e "pistas" para acumular o progresso concreto do objetivo.
- No JSON, use "mundo.objetivoConcluido": true apenas no turno em que o objetivo for realmente alcançado; caso contrário, false.`
      : '',
    `OBJETIVO CENTRAL DA CAMPANHA: ${
      objetivoCentral || 'Não definido; trate o destino final como mistério.'
    }`,
    `OBJETIVO ATUAL (pessoal/imediato): ${
      objetivoAtual || 'Seguir a aventura e descobrir o próximo passo.'
    }`,
    `PRÓXIMO PASSO: ${
      proximoPasso || 'Não definido ainda; proponha uma consequência concreta.'
    }`,
    blocoObjetivoOculto,
    `PISTAS DESCOBERTAS NA CAMPANHA:\n${formatarPistas(
      pistas,
      limitePistas,
    )}`,
    `SEGREDOS INTERNOS DA CAMPANHA (não revele diretamente; use para gerar pistas):\n${formatarSegredos(
      segredos,
      limiteSegredos,
    )}`,
    `ÚLTIMOS TURNOS:\n${formatarTurnos(
      turnosRecentes,
      essencial ? 400 : compacto ? 600 : LIMITE_NARRATIVA_TURNO_PROMPT,
    )}`,
    `AÇÃO DO JOGADOR NESTE TURNO:\n${String(acao || '')
      .trim()
      .slice(0, 300)}`,
    `REGRAS DE RESPOSTA:
- Responda APENAS um objeto JSON válido, sem markdown e sem texto fora do JSON.
- Formato exato: ${FORMATO_RESPOSTA_JSON}
${regraIdiomaNarrativa()}
- "narrativa": segunda pessoa, com ritmo de cena de anime: comece com ação, fala ou imagem concreta (evite clima genérico); frases curtas, verbos fortes, 1 detalhe sensorial por parágrafo, diálogos com voz própria e corte seco no fim, sem resumo ou moral. Ações/conversas comuns: 1-2 parágrafos curtos (até ~400 caracteres); até 800 só em acontecimento decisivo. Nada de burocracia, listas ou explicações longas; não repita resumo, diário, ambiente ou contexto.
- "escolhas": 1 a 3 opções curtas, distintas, coerentes e com métodos diferentes; não defina classe, poderes ou habilidades nelas.
- "mudancas.vida": 0 seguro; -1 a -${ferimentoLeve} leve; -${ferimentoLeve + 1} a -${ferimentoSerio} sério; -${ferimentoSerio + 1} a -${limiteVida} letal (positivo só para cura real). "mudancas.itens": só obtidos de fato, até ${limiteItens}. Nunca altere atributos ou vida/inventário máximos; a morte só vale pelo estado validado.
- "mundo.localAtual": id de ilha do contexto só se a cena narrar a viagem e a chegada; null se ficou no mesmo local.
- "mundo.npcs": só presentes/agindo. Canônico: "id" exato da lista; figurante: "procedural": true, "id" curto, "nome", "papel", "essencia"; "memoria" em 1 linha.
- "mundo.frutaComida": só se consumiu/obteve ${termos.fruta.toLowerCase()} disponível; senão null. "mundo.haki": máx. 1 passo de ${termos.haki.toLowerCase()} por tipo; null/omita sem mudança. Poderes conquistados: registre no evento, respeite exclusividade, máx. 1 passo/turno.
- "mundo.recompensa": novo valor absoluto (variação máx. 30.000.000), null se igual. "mundo.objetivoAtual"/"mundo.proximoPasso": curtos ou null se iguais.
- "mundo.pistas": até 3 pistas novas concretas; [] se nenhuma; não repita. "mundo.segredoRevelado": id exato só se revelado claramente; senão null.
${regrasObjetivo}
- "mundo.evento": fato relevante do turno, curto; obrigatório se mudar hostil/aliado/vivo ou houver consequência importante. "eventoTipo": combate, social, investigacao, viagem, poder, morte, encontro, conflito, consequencia ou outro. "eventoCausaId": id anterior/sugestão ou null. "eventoOrigem": jogador, procedural ou consequencia. "eventoPersonagens": ids presentes. "eventoId": opcional.
- "mundo.combate": {"iniciar": true, "npcId": "<NPC presente e vivo>"} só ao iniciar luta física; use "mudancas.vida": 0, "eventoTipo": "combate" (o motor resolve depois); senão null. Não inicie contra NPC ausente, morto ou aliado sem traição. Após o combate, continue pelo estado/diário.
- "mundo.missoesConcluidas": ids exatos de missões em aberto cumpridas neste turno; [] se nenhuma.
- Cada resposta avança a trama. Nunca repita cenas, locais ou eventos já ocorridos no diário. O cânone é ponto de partida; divergências nascem das escolhas/eventos, e mortes importantes, poderes raros e eventos globais exigem causa explícita. Não contradiga memórias, fatos ou consequências; "INCERTO"/"verificar" é rumor, não fato.`,
    ];
    return linhas.filter(Boolean).join('\n\n');
  };

  let prompt = construir();
  const limitePrompt = maximoConhecimento
    ? LIMITE_PROMPT_CHARS_MAXIMO
    : LIMITE_PROMPT_CHARS;

  // No perfil normal, troca a base completa pelo índice de nomes para reduzir
  // tokens. No desafio semanal (perfil máximo), mantém a base completa até o
  // limite maior.
  if (!maximoConhecimento && prompt.length > LIMITE_PROMPT_ALVO) {
    const comIndice = construir({ compacto: true, ultraCompacto: true });
    if (comIndice.length < prompt.length) {
      prompt = comIndice;
    }
  }

  if (prompt.length > limitePrompt) {
    prompt = construir({ compacto: true, ultraCompacto: true });
  }

  if (prompt.length > limitePrompt) {
    prompt = construir({
      compacto: true,
      ultraCompacto: true,
      essencial: true,
    });
  }

  return prompt;
}

function formatarIndiceBase({
  universo,
  compacto = false,
  limitePersonagens = null,
}) {
  const knowledge = universo?.knowledge;
  if (!knowledge) {
    return '';
  }
  const termos = obterTermosUniverso(universo);

  const personagens = [
    ...(knowledge.getPersonagens?.() || []).map(item => item.nome || item.id),
    ...(universo.npcs || []).map(item => item.nome || item.id),
  ]
    .filter(Boolean)
    .filter((item, indice, lista) => lista.indexOf(item) === indice);

  const ilhas = [
    ...(knowledge.getIlhas?.() || []).map(item => item.nome || item.id),
    ...(universo.locais || []).map(item => item.nome || item.id),
  ]
    .filter(Boolean)
    .filter((item, indice, lista) => lista.indexOf(item) === indice);

  const frutas = (knowledge.getFrutas?.() || [])
    .map(item => item.nome || item.id)
    .filter(Boolean);

  const limiteNomes = limitePersonagens ?? (compacto ? 12 : 100);
  const limiteIlhas = compacto ? 8 : 80;
  const limiteFrutas = compacto ? 7 : 80;

  return `ÍNDICE DA BASE (nomes disponíveis; não são presenças nem fatos novos):\n- Personagens: ${personagens
    .slice(0, limiteNomes)
    .join(', ')}${
    personagens.length > limiteNomes
      ? ` (+${personagens.length - limiteNomes} na base)`
      : ''
  }\n- Ilhas e locais: ${ilhas.slice(0, limiteIlhas).join(', ')}${
    ilhas.length > limiteIlhas
      ? ` (+${ilhas.length - limiteIlhas} na base)`
      : ''
  }\n- ${termos.fruta}s: ${frutas.slice(0, limiteFrutas).join(', ')}${
    frutas.length > limiteFrutas
      ? ` (+${frutas.length - limiteFrutas} na base)`
      : ''
  }`;
}

function formatarBaseCompletaCompacta({
  universo,
  mundo,
  localId,
  compacto = false,
}) {
  const knowledge = universo?.knowledge;
  if (!knowledge) {
    return '';
  }

  const termos = obterTermosUniverso(universo);
  const personagens = knowledge.getPersonagens?.() || [];
  const ilhas = knowledge.getIlhas?.() || [];
  const frutas = knowledge.getFrutas?.() || [];
  const pontos = knowledge.getTimeline?.() || [];
  const pontoAtual = knowledge.getPontoDaTimeline?.(
    mundo?.pontoDaTimeline,
  );
  const ordemAtual = Number(pontoAtual?.ordem) || 0;
  const linhas = [
    'BASE COMPLETA COMPACTA DA CAMPANHA (todos os registros; nomes não são presenças):',
    'PERSONAGENS:',
  ];

  personagens.forEach(personagem => {
    const estado = mundo?.personagens?.[personagem.id];
    const local = estado?.local ?? personagem.local ?? null;
    const vivo = estado
      ? estado.vivo !== false
      : personagem.status !== 'morto';
    const presente = Boolean(localId && local === localId);
    const partes = [
      `${personagem.nome} [${personagem.id}]`,
      textoCurto(personagem.papel || 'papel não registrado', 70),
      local || 'local não definido',
      vivo ? 'vivo' : 'morto',
    ];
    if (presente) {
      partes.push('PRESENTE');
    }
    if (!compacto) {
      const essencia = textoCurto(
        personagem.essencia || personagem.personalidade || '',
        90,
      );
      if (essencia) {
        partes.push(essencia);
      }
    }
    linhas.push(`- ${partes.join(' | ')}`);
  });

  const originais = universo?.npcs || [];
  if (originais.length) {
    linhas.push('NPCs ORIGINAIS:');
    originais.forEach(npc => {
      const presente = Boolean(localId && npc.localId === localId);
      const partes = [
        `${npc.nome || npc.id} [${npc.id}]`,
        textoCurto(npc.papel || 'personagem local', 70),
        npc.localId || 'local não definido',
      ];
      if (presente) {
        partes.push('PRESENTE');
      }
      if (!compacto) {
        const essencia = textoCurto(
          npc.essencia || npc.descricao || '',
          90,
        );
        if (essencia) {
          partes.push(essencia);
        }
      }
      linhas.push(`- ${partes.join(' | ')}`);
    });
  }

  linhas.push('ILHAS E LOCAIS:');
  const locaisOriginais = (universo?.locais || []).map(local => ({
    ...local,
    original: true,
  }));
  [...ilhas, ...locaisOriginais].forEach(ilha => {
    const partes = [
      `${ilha.nome} [${ilha.id}]`,
      ilha.regiao || ilha.mar || 'região não definida',
      ilha.tipo || 'tipo não definido',
    ];
    if (localId && ilha.id === localId) {
      partes.push('LOCAL ATUAL');
    }
    if (!compacto) {
      const descricao = textoCurto(ilha.descricao || '', 100);
      if (descricao) {
        partes.push(descricao);
      }
    }
    linhas.push(`- ${partes.join(' | ')}`);
  });

  linhas.push(`${termos.fruta}s`.toUpperCase() + ':');
  frutas.forEach(fruta => {
    const estado = mundo?.frutas?.[fruta.id];
    const dono = estado?.dono || fruta.usuarioAtualId || null;
    const donoNome =
      dono === 'jogador'
        ? 'o jogador'
        : dono
          ? nomeDoPersonagem(universo, dono)
          : 'ninguém';
    const partes = [
      `${fruta.nome} [${fruta.id}]`,
      fruta.tipo || 'tipo não definido',
      `dono: ${donoNome}`,
    ];
    if (!compacto) {
      const poder = textoCurto(fruta.poder || '', 90);
      if (poder) {
        partes.push(poder);
      }
    }
    linhas.push(`- ${partes.join(' | ')}`);
  });

  const pontosAteAgora = ordemAtual
    ? pontos.filter(ponto => (Number(ponto.ordem) || 0) <= ordemAtual)
    : pontos.slice(0, 1);
  if (pontosAteAgora.length) {
    linhas.push('PONTOS DA TIMELINE ATÉ AGORA:');
    pontosAteAgora.forEach(ponto => {
      linhas.push(
        `- ${ponto.nome} [${ponto.id}]: ${textoCurto(
          ponto.contexto || 'sem contexto',
          compacto ? 120 : 200,
        )}`,
      );
    });
  }

  return linhas.join('\n');
}

function textoCurto(valor, maximo) {
  return typeof valor === 'string'
    ? valor.trim().replace(/\s+/g, ' ').slice(0, maximo)
    : '';
}

function formatarBaseAbertura({
  universo,
  mundo,
  localId,
  compacto = false,
  essencial = false,
  indice = false,
  completo = false,
}) {
  const knowledge = universo?.knowledge;
  if (!knowledge) {
    return 'Base de conhecimento indisponível.';
  }
  const termos = obterTermosUniverso(universo);

  const personagens = knowledge.getPersonagens?.() || [];
  const ilhas = knowledge.getIlhas?.() || [];
  const frutas = knowledge.getFrutas?.() || [];
  const pontos = knowledge.getTimeline?.() || [];
  const pontoAtual = knowledge.getPontoDaTimeline?.(
    mundo?.pontoDaTimeline,
  ) || null;
  const ordemAtual = Number(pontoAtual?.ordem) || 0;
  const secoes = [];

  const pontosAteAgora = ordemAtual
    ? pontos.filter(ponto => (Number(ponto.ordem) || 0) <= ordemAtual)
    : pontos.slice(0, 1);

  if (indice) {
    // Universos grandes (ex.: Jujutsu Kaisen) não cabem no limite do prompt
    // com todas as fichas detalhadas. O índice mantém todos os nomes e a
    // timeline, e os NPCs da cena continuam detalhados na seção própria.
    const indiceBase = formatarIndiceBase({
      universo,
      compacto: true,
      limitePersonagens: 400,
    });
    secoes.push(indiceBase);
    if (pontosAteAgora.length) {
      const linhas = pontosAteAgora.map(ponto => {
        const atual = ponto.id === mundo?.pontoDaTimeline;
        return `- ${ponto.nome} [${ponto.id}]${
          atual ? ' (PONTO ATUAL)' : ''
        }: ${textoCurto(ponto.contexto || 'sem contexto', 150)}`;
      });
      secoes.push(
        `PONTOS DA TIMELINE ATÉ O MOMENTO ATUAL (não revele fatos posteriores):\n${linhas.join(
          '\n',
        )}`,
      );
    }
    return secoes.join('\n\n');
  }

  const linhasPersonagens = personagens.map(personagem => {
    const estado = mundo?.personagens?.[personagem.id];
    const local = estado?.local ?? personagem.local ?? null;
    const vivo = estado
      ? estado.vivo !== false
      : personagem.status !== 'morto';
    const presente = Boolean(localId && local === localId);

    if (essencial) {
      return `- ${personagem.nome} [${personagem.id}] | ${
        personagem.papel || 'papel não registrado'
      } | ${local || 'local não definido'} | ${
        vivo ? 'vivo' : 'morto'
      }${presente ? ' | PRESENTE' : ''}`;
    }

    const partes = [
      `${personagem.nome}${
        personagem.epiteto ? ` ("${personagem.epiteto}")` : ''
      } [${personagem.id}]`,
      `Papel: ${personagem.papel || 'não registrado'}`,
      `${termos.grupo}: ${personagem.tripulacao || 'desconhecida'}`,
      `Local: ${local || 'não definido'}${presente ? ' (PRESENTE)' : ''}`,
      `Status: ${vivo ? 'vivo' : 'morto'}`,
      `Essência: ${textoCurto(
        personagem.essencia ||
          personagem.personalidade ||
          'não registrada',
        compacto ? 120 : completo ? 360 : 220,
      )}`,
    ];

    if (!compacto) {
      const aliados = formatarRelacoes(universo, personagem.aliados);
      const inimigos = formatarRelacoes(universo, personagem.inimigos);
      if (aliados) {
        partes.push(`Aliados: ${aliados}`);
      }
      if (inimigos) {
        partes.push(`Inimigos: ${inimigos}`);
      }
      const fruta = personagem.frutaId
        ? knowledge.getFruta?.(personagem.frutaId)
        : null;
      if (fruta?.nome) {
        partes.push(`${termos.fruta}: ${fruta.nome}`);
      }
      if (Array.isArray(personagem.haki) && personagem.haki.length) {
        partes.push(
          `${termos.haki} (referência da base, não necessariamente atual): ${personagem.haki.join(
            ', ',
          )}`,
        );
      }
    }

    if (
      personagem.verificar === true ||
      (Array.isArray(personagem.camposVerificar) &&
        personagem.camposVerificar.length)
    ) {
      partes.push('INCERTO — não afirme como fato');
    }

    return `- ${partes.join(' | ')}`;
  });
  secoes.push(`PERSONAGENS CANÔNICOS:\n${linhasPersonagens.join('\n')}`);

  const originais = universo?.npcs || [];
  if (originais.length) {
    const linhas = originais.map(npc => {
      const presente = Boolean(localId && npc.localId === localId);
      if (essencial) {
        return `- ${npc.nome || npc.id} [${npc.id}] | ${
          npc.papel || 'personagem local'
        } | ${npc.localId || 'local não definido'}${
          presente ? ' | PRESENTE' : ''
        }`;
      }
      return `- ${npc.nome || npc.id} [${npc.id}] | Papel: ${
        npc.papel || 'não registrado'
      } | Local: ${npc.localId || 'não definido'}${
        presente ? ' (PRESENTE)' : ''
      } | Essência: ${textoCurto(
        npc.essencia || npc.descricao || 'não registrada',
        compacto ? 90 : completo ? 240 : 150,
      )} [conteúdo original desta campanha, não cânone]`;
    });
    secoes.push(`NPCs ORIGINAIS DA CAMPANHA:\n${linhas.join('\n')}`);
  }

  const locaisOriginais = (universo?.locais || []).map(local => ({
    ...local,
    original: true,
  }));
  const linhasIlhas = [...ilhas, ...locaisOriginais].map(ilha => {
    const atual = Boolean(localId && ilha.id === localId);
    if (essencial) {
      return `- ${ilha.nome} [${ilha.id}] | ${
        ilha.regiao || ilha.mar || 'região não definida'
      } | ${ilha.tipo || 'tipo não definido'}${
        atual ? ' | LOCAL ATUAL' : ''
      }`;
    }
    const partes = [
      `${ilha.nome} [${ilha.id}]${
        ilha.original ? ' (ORIGINAL DA CAMPANHA)' : ''
      }`,
      `Região: ${ilha.regiao || ilha.mar || 'não definido'}`,
      `Tipo: ${ilha.tipo || 'não definido'}`,
      `Perigo: ${ilha.perigo || 'não definido'}`,
      `Descrição: ${textoCurto(
        ilha.descricao || 'não registrada',
        compacto ? 120 : completo ? 320 : 220,
      )}`,
    ];
    if (atual) {
      partes.push('LOCAL ATUAL');
    }
    if (ilha.verificar) {
      partes.push('INCERTO — não afirme como fato');
    }
    return `- ${partes.join(' | ')}`;
  });
  secoes.push(`ILHAS E LOCAIS:\n${linhasIlhas.join('\n')}`);

  const linhasFrutas = frutas.map(fruta => {
    const estado = mundo?.frutas?.[fruta.id];
    const dono = estado?.dono || fruta.usuarioAtualId || null;
    const disponivel = estado ? estado.disponivel !== false : !dono;
    const donoNome =
      dono === 'jogador'
        ? 'o jogador'
        : dono
          ? nomeDoPersonagem(universo, dono)
          : 'ninguém';

    if (essencial) {
      return `- ${fruta.nome} [${fruta.id}] | ${
        fruta.tipo || 'tipo não definido'
      } | Dono: ${donoNome} | Disponível: ${disponivel ? 'sim' : 'não'}`;
    }

    const partes = [
      `${fruta.nome} [${fruta.id}]`,
      `Tipo: ${fruta.tipo || 'não definido'}`,
      `Poder: ${textoCurto(
        fruta.poder || 'não registrado',
        compacto ? 110 : completo ? 260 : 180,
      )}`,
      `Dono atual: ${donoNome}`,
      `Disponível: ${disponivel ? 'sim' : 'não'}`,
    ];
    if (fruta.verificar) {
      partes.push('INCERTO — não afirme como fato');
    }
    return `- ${partes.join(' | ')}`;
  });
  secoes.push(`${`${termos.fruta}s`.toUpperCase()}:\n${linhasFrutas.join('\n')}`);

  if (pontosAteAgora.length) {
    const linhas = pontosAteAgora.map(ponto => {
      const atual = ponto.id === mundo?.pontoDaTimeline;
      return `- ${ponto.nome} [${ponto.id}]${
        atual ? ' (PONTO ATUAL)' : ''
      }: ${textoCurto(
        ponto.contexto || 'sem contexto',
        compacto ? 150 : completo ? 360 : 260,
      )}`;
    });
    secoes.push(
      `PONTOS DA TIMELINE ATÉ O MOMENTO ATUAL (não revele fatos posteriores):\n${linhas.join(
        '\n',
      )}`,
    );
  }

  return secoes.join('\n\n');
}

function montarNpcsDaAbertura({
  universo,
  mundo,
  localId,
  inicio,
  compacto = false,
  essencial = false,
}) {
  const knowledge = universo?.knowledge;
  const ids = [];
  const adicionar = id => {
    if (id && !ids.includes(id)) {
      ids.push(id);
    }
  };

  (inicio?.npcs || []).forEach(npc => adicionar(npc.id));
  (knowledge?.getNPCsNoLocal?.(localId, mundo) || []).forEach(npc =>
    adicionar(npc.id),
  );
  (universo?.npcs || [])
    .filter(npc => npc.localId === localId)
    .forEach(npc => adicionar(npc.id));

  const limite = essencial ? 2 : compacto ? 3 : 4;
  const blocos = ids.slice(0, limite).map(id => {
    const estado = mundo?.personagens?.[id] || null;
    const canonico = knowledge?.getNPC?.(id);
    if (canonico) {
      return formatarNpc({ ...canonico, estado }, universo, {
        compacto: true,
      });
    }

    const original = (universo?.npcs || []).find(npc => npc.id === id);
    if (original) {
      return formatarNpc(
        { ...original, original: true, estado },
        universo,
        { compacto: true },
      );
    }

    if (estado) {
      return formatarNpc(
        {
          id,
          nome: estado.nome || id,
          papel: estado.papel || 'personagem procedural',
          essencia: estado.essencia || '',
          procedural: true,
          estado,
        },
        universo,
        { compacto: true },
      );
    }

    return `- ${id}: NPC sem ficha detalhada; use apenas o que estiver na base.`;
  });

  return blocos.length
    ? blocos.join('\n\n')
    : 'Nenhum NPC confirmado na cena; use no máximo um figurante procedural coerente.';
}

function montarEstadoAbertura({ universo, mundo, localId }) {
  const knowledge = universo?.knowledge;
  const termos = obterTermosUniverso(universo);
  const local =
    knowledge?.getIsland?.(localId) ||
    (universo?.locais || []).find(item => item.id === localId) ||
    null;
  const ponto = knowledge?.getPontoDaTimeline?.(mundo?.pontoDaTimeline);
  const jogador = mundo?.jogador || {};
  const fruta = jogador.fruta
    ? knowledge?.getFruta?.(jogador.fruta)
    : null;
  const npcsPresentes = knowledge?.getNPCsNoLocal?.(localId, mundo) || [];
  const npcsOriginais = (universo?.npcs || []).filter(
    npc => npc.localId === localId,
  );
  const nomesPresentes = [...npcsPresentes, ...npcsOriginais]
    .map(npc => npc.nome)
    .filter(Boolean);

  return [
    `PONTO DA TIMELINE: ${ponto?.nome || 'não definido'}${
      ponto?.contexto ? ` — ${ponto.contexto}` : ''
    }`,
    `LOCAL ATUAL: ${local?.nome || localId || 'não definido'}${
      local?.descricao ? ` — ${local.descricao}` : ''
    }`,
    `PODERES DO JOGADOR: ${
      nascimentoDoJogador(jogador, termos)
        ? `${nascimentoDoJogador(jogador, termos)}; `
        : ''
    }${termos.fruta.toLowerCase()}: ${
      fruta?.nome || 'nenhum'
    }; ${termos.haki}: ${
      jogador.podeUsarEnergia === false
        ? `não pode usar ${termos.haki.toLowerCase()}`
        : formatarHaki(jogador.haki, knowledge, termos.hakiTipos)
    }; recompensa: ${formatarNumero(jogador.recompensa)} ${
      termos.unidadeRecompensa
    }.`,
    `NPCS CANONICAMENTE PRESENTES NESTE LOCAL: ${
      nomesPresentes.length ? nomesPresentes.join(', ') : 'nenhum confirmado'
    }.`,
    `REGRAS: não mova o jogador e não conceda NOVA ${termos.fruta.toLowerCase()}, ${termos.haki.toLowerCase()}, arma, recompensa ou item nesta abertura. Os poderes já listados em PODERES DO JOGADOR existem desde o início: podem ser mencionados naturalmente, mas não evoluem nesta cena. Não revele segredos ou fatos posteriores ao ponto atual.`,
  ].join('\n');
}

/**
 * Prompt específico da abertura. Usa a base completa em forma compacta para
 * gerar a primeira cena; depois disso a campanha passa a usar a memória
 * resumida dos turnos normais.
 */
export function montarPromptAbertura({
  universo,
  personagem,
  campanha,
  mundo,
  maximoConhecimento = false,
} = {}) {
  if (!universo?.config) {
    throw new Error('Não é possível montar a abertura sem um universo.');
  }
  if (!personagem) {
    throw new Error('Não é possível montar a abertura sem um personagem.');
  }

  const promptUniverso = universo.prompt || {};
  const termos = obterTermosUniverso(universo);
  const objetivoCentral = universo.config.objetivoCentral || '';
  const inicio = campanha?.inicio || null;
  const localId =
    mundo?.jogador?.localAtual ||
    campanha?.localAtual ||
    inicio?.localId ||
    null;

  const construir = ({
    compacto = false,
    essencial = false,
    indice = false,
  } = {}) => {
    // Aberturas normais mantêm todas as regras; só o modo índice (bases muito
    // grandes, como Jujutsu Kaisen) recorta regras para caber no limite.
    const recorteRegras = lista =>
      Array.isArray(lista) ? (indice ? lista.slice(0, 8) : lista) : [];

    const base = formatarBaseAbertura({
      universo,
      mundo,
      localId,
      compacto,
      essencial,
      indice,
      completo: maximoConhecimento,
    });
    const estado = montarEstadoAbertura({ universo, mundo, localId });
    const regrasCanon = promptUniverso.regrasCanon?.length
      ? `REGRAS DE CÂNONE:\n${recorteRegras(promptUniverso.regrasCanon)
          .map(regra => `- ${regra}`)
          .join('\n')}`
      : '';
    const regrasProcedurais = promptUniverso.regrasProcedurais?.length
      ? `REGRAS DE DIVERGÊNCIA DESTA CAMPANHA:\n${recorteRegras(
          promptUniverso.regrasProcedurais,
        )
          .map(regra => `- ${regra}`)
          .join('\n')}`
      : '';

    const linhas = [
      promptUniverso.sistema ||
        'Você é o narrador de um RPG narrativo. Conduza a história do jogador.',
      `TOM E ESTILO:\n${promptUniverso.tom || 'Aventura clara e envolvente.'}`,
      `REGRAS NARRATIVAS:\n${recorteRegras(promptUniverso.regrasNarrativas)
        .map(regra => `- ${regra}`)
        .join('\n')}`,
      regrasCanon,
      regrasProcedurais,
      `${
        indice
          ? 'BASE DE CONHECIMENTO DA CAMPANHA (índice compacto; todos os nomes estão disponíveis, mas não são presenças):'
          : 'BASE DE CONHECIMENTO COMPLETA DA CAMPANHA (todos os registros; use como referência, não como lista de presenças):'
      }\n${base}`,
      `ESTADO ATUAL DA CAMPANHA:\n${estado}`,
      formatarInicio(inicio, '', termos, essencial ? 700 : 1800),
      `NPCS CONFIRMADOS NA CENA (aprofunde somente estes; não faça todos aparecerem):\n${montarNpcsDaAbertura(
        {
          universo,
          mundo,
          localId,
          inicio,
          compacto,
          essencial,
        },
      )}`,
      `FICHA DO JOGADOR:\nNome: ${personagem.nome}\nEstilo: ${formatarEstilo(
        personagem,
        universo,
      )}\nVida: ${personagem.vida}/${personagem.vidaMaxima}\nAtributos: ${formatarAtributos(
        personagem,
        universo,
      )}\nInventário: ${
        personagem.inventario?.length
          ? personagem.inventario.join(', ')
          : 'vazio'
      }`,
      `INSTRUÇÃO DE ABERTURA (primeiro capítulo de um arco de anime):
- Gere a primeira cena em 3 ou 4 parágrafos curtos, até 1200 caracteres, em segunda pessoa, com ritmo de estreia de anime: comece com ação, fala ou imagem concreta; frases curtas, verbos fortes, 1 detalhe sensorial por parágrafo, diálogos com voz própria e corte seco no fim.
- Trate o INÍCIO OBRIGATÓRIO como fato: preserve situação, local, vínculo, grupo, NPCs confirmados, relações, problema e objetivo; não recomece em outro lugar.
- Abra como o primeiro capítulo de um arco de anime: incidente incitante ligado ao objetivo central (não uma subtrama local isolada), antagonista/força ativa ou rival fazendo a primeira jogada, aliado ou tripulação em potencial e chamado concreto para viajar, lutar ou decidir. Se houver mistério local, ele é só a faísca da aventura maior.
- Enriqueça com detalhes coerentes do local e no máximo 3 NPCs realmente presentes; mostre o problema em ação, com detalhe concreto e reação de NPC, sem resumir a base. O protagonista precisa ter algo a perder ou a ganhar já nesta cena.
- Nada de burocracia ou trivia: sem papéis, selos, registros ou investigação longa. O gancho deve ter peso de anime e deixar claro o que está em jogo.
- Termine com decisão imediata, com opções de métodos diferentes (confrontar, negociar/aliar, arriscar/enganar), sem indicar a certa.
- Horizonte da campanha: ${
        objetivoCentral || 'o objetivo central definido pelo universo'
      }. Não revele o final nem antecipe o clímax; ${campanha?.modoCriativo ? 'não conclua o objetivo criativo' : 'não conclua o objetivo central'} e não marque marco, retrocesso ou conclusão.
- Não decida a ação do jogador, não revele fatos posteriores e não transforme INCERTOS em fatos.
- "mundo.npcs": só os que aparecem/agem, com memória curta. "mundo.evento": resumo factual, eventoTipo "inicial", eventoOrigem "inicial". "mundo.proximoPasso": gancho concreto; "mundo.objetivoAtual" pode repetir o objetivo imediato.
- Não conceda NOVA ${termos.fruta.toLowerCase()}, ${termos.haki.toLowerCase()}, arma, recompensa ou item, e não aplique dano; se a ficha já registra poderes iniciais, cite-os naturalmente. Use mudancas {"vida": 0, "itens": []}.`,
      `REGRAS DE RESPOSTA:
- Responda APENAS um objeto JSON válido, sem markdown e sem texto fora do JSON.
- Formato exato: ${FORMATO_RESPOSTA_JSON}
${regraIdiomaNarrativa()}
- "narrativa": a cena de abertura, até 1200 caracteres, em 3 ou 4 parágrafos curtos.
- "escolhas": de 1 a 3 opções curtas, distintas, plausíveis e coerentes com a cena, com métodos diferentes (confrontar, negociar/aliar, arriscar/enganar) e trade-offs diferentes, sem uma opção obviamente certa ou errada.
- "mudancas.vida": 0. "mudancas.itens": [].
- "mundo.localAtual": null; não viaje nesta cena.
- "mundo.frutaComida": null; "mundo.haki": {}; "mundo.recompensa": null; "mundo.segredoRevelado": null; "mundo.objetivoMarco": null; "mundo.objetivoRetrocesso": false; "mundo.objetivoConcluido": false.
- "mundo.pistas": no máximo 1 pista realmente apresentada na cena; [] se nenhuma.
- "mundo.evento": obrigatório; "eventoTipo": "inicial"; "eventoOrigem": "inicial"; "eventoPersonagens" com os ids dos NPCs presentes.
- Use apenas ids existentes na base ou NPCs procedurais com "procedural": true, id curto, nome, papel e essência.
- Não apague nem contradiga o início salvo.`,
    ];

    return linhas.filter(Boolean).join('\n\n');
  };

  let prompt = construir();
  const limitePrompt = maximoConhecimento
    ? LIMITE_PROMPT_CHARS_MAXIMO
    : LIMITE_PROMPT_CHARS;

  if (prompt.length > limitePrompt) {
    prompt = construir({ compacto: true });
  }

  if (prompt.length > limitePrompt) {
    prompt = construir({ compacto: true, essencial: true });
  }

  if (prompt.length > limitePrompt) {
    prompt = construir({ compacto: true, essencial: true, indice: true });
  }

  return prompt;
}

/**
 * Prompt específico para o epílogo de morte do jogador.
 * Reutiliza o mesmo ponto remoto de gerarTurno: a resposta segue em JSON,
 * mas apenas "narrativa" é usada.
 */
export function montarPromptEpilogo({
  universo,
  personagem,
  campanha,
  mundo,
  causa,
  maximoConhecimento = false,
} = {}) {
  const config = universo?.config || {};
  const promptUniverso = universo?.prompt || {};
  const eventos = normalizarEventos(
    campanha?.diario?.length ? campanha.diario : mundo?.eventos || [],
  ).slice(-(maximoConhecimento ? 60 : 10));
  const resumoMemoria =
    campanha?.resumoDaHistoria || campanha?.memoria?.resumo || '';
  const fatosMemoria = selecionarComPrioridade(
    campanha?.memoria?.fatos,
    maximoConhecimento ? 60 : 24,
    6,
  );
  const decisoesMemoria = selecionarComPrioridade(
    campanha?.memoria?.decisoes,
    maximoConhecimento ? 30 : 12,
    3,
  );
  const turnosRecentes = (campanha?.memoria?.turnos || [])
    .slice(-(maximoConhecimento ? 30 : 5))
    .map(turno => `- ${turno.acao}`)
    .join('\n');

  const vinculos = [];
  Object.entries(mundo?.personagens || {}).forEach(([id, estado]) => {
    const memorias = Array.isArray(estado?.memorias)
      ? estado.memorias
          .filter(Boolean)
          .slice(-(maximoConhecimento ? 8 : 3))
      : [];
    if (!memorias.length && !estado?.hostil && !estado?.aliado) {
      return;
    }
    const canonico = universo?.knowledge?.getNPC?.(id);
    const original = (universo?.npcs || []).find(npc => npc.id === id);
    const nome = canonico?.nome || original?.nome || id;
    const relacao = estado?.hostil
      ? 'hostil'
      : estado?.aliado
        ? 'aliado'
        : 'neutro';
    vinculos.push(
      `- ${nome} (${relacao}): ${
        memorias.length ? memorias.join(' / ') : 'sem memória registrada'
      }`,
    );
  });

  const eventosTexto = eventos.length
    ? eventos
        .map(
          evento =>
            `- #${evento.ordem} [${evento.tipo}] ${evento.resumo}${
              evento.local ? ` (${evento.local})` : ''
            }`,
        )
        .join('\n')
    : 'Nenhum evento de mundo registrado.';
  const encerramentoPorObjetivo = /^Objetivo concluído/i.test(
    String(causa || ''),
  );

  return [
    promptUniverso.sistema ||
      `Você é o narrador de um RPG narrativo ambientado em ${
        config.nome || 'um universo de anime'
      }.`,
    promptUniverso.regrasCanon?.length
      ? `REGRAS DE CÂNONE:\n${promptUniverso.regrasCanon
          .map(regra => `- ${regra}`)
          .join('\n')}`
      : '',
    `UNIVERSO: ${config.nome || 'universo de anime'}`,
    maximoConhecimento
      ? `BASE DE CONHECIMENTO DA CAMPANHA (referência; não invente):\n${formatarBaseAbertura(
          {
            universo,
            mundo,
            localId: mundo?.jogador?.localAtual,
            completo: true,
          },
        )}`
      : '',
    `PERSONAGEM: ${personagem?.nome || 'o protagonista'}`,
    campanha?.modoCriativo
      ? `OBJETIVO CRIATIVO DA CAMPANHA: ${campanha.objetivoCriativo}`
      : `OBJETIVO DA CAMPANHA: ${
          campanha?.objetivoCentral || config.objetivoCentral || ''
        }`,
    `CAUSA DO ENCERRAMENTO: ${causa || 'a jornada chegou ao fim'}`,
    `EVENTOS DA AVENTURA:\n${eventosTexto}`,
    `RESUMO DA MEMÓRIA:\n${resumoMemoria || 'Sem resumo registrado.'}`,
    fatosMemoria.length
      ? `FATOS PERMANENTES DA CAMPANHA:\n${fatosMemoria
          .map(fato => `- ${fato}`)
          .join('\n')}`
      : '',
    decisoesMemoria.length
      ? `ESCOLHAS E CONSEQUÊNCIAS IMPORTANTES:\n${decisoesMemoria
          .map(decisao => `- ${decisao}`)
          .join('\n')}`
      : '',
    `ÚLTIMAS AÇÕES:\n${
      turnosRecentes || 'Nenhuma ação recente registrada.'
    }`,
    `VÍNCULOS E MEMÓRIAS DE NPCS:\n${
      vinculos.length ? vinculos.join('\n') : 'Nenhum vínculo registrado.'
    }`,
    `ESCREVA UM EPÍLOGO:
- De 3 a 5 parágrafos curtos, em segunda pessoa ou como crônica da jornada.
- Use os eventos, vínculos, feitos e a causa do encerramento acima.
- Deixe claro que a jornada deste personagem terminou, mas que a história continua.
- ${
      encerramentoPorObjetivo
        ? 'Este encerramento é uma VITÓRIA: o objetivo da campanha foi concluído em cena. Não descreva a morte do protagonista e não substitua o clímax por um resumo; mostre as consequências duradouras da conquista, o preço pago, o que muda para aliados e inimigos e o que muda no mundo.'
        : 'Este encerramento não é uma vitória por objetivo: respeite a causa acima sem transformá-la em conquista.'
    }
- Não invente um final para o cânone, não crie personagens, locais ou poderes novos.
- Não proponha novas ações para o personagem.
- Responda APENAS um objeto JSON no formato: {"narrativa": "epílogo", "escolhas": [], "mudancas": {"vida": 0, "itens": []}}
${regraIdiomaNarrativa()}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}
