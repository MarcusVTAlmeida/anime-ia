import {
  criarEstadoInicial,
  getNPC,
  getNPCsNoLocal,
  normalizarMundo,
} from '../src/universes/onepiece/knowledge';
import { validarMundo } from '../src/engine/worldRules';
import { getUniverso } from '../src/universes';

const UNIVERSO = getUniverso('onepiece');

const AGORA = new Date(Date.UTC(2026, 10, 23, 12, 0, 0));

function mundoInicial() {
  return criarEstadoInicial('romance-dawn', AGORA);
}

function temViolacaoGrave(resultado) {
  return Boolean(
    resultado.grave ||
      (Array.isArray(resultado.violacoesGraves) &&
        resultado.violacoesGraves.length > 0),
  );
}

function descrever(resultado) {
  return [
    ...(resultado.avisos || []),
    ...(resultado.violacoesGraves || []),
    ...(resultado.violacoes || []).map(item => item.regra || item.motivo),
  ].join(' ');
}

describe('validarMundo — regras do cânone', () => {
  test('só aceita objetivoConcluido com objetivo criativo e evento', () => {
    const mundo = mundoInicial();

    const semObjetivo = validarMundo(
      mundo,
      {
        objetivoConcluido: true,
        evento: 'O jogador cumpriu o objetivo.',
      },
      { agora: AGORA, acao: 'Conversar com Luffy.' },
    );
    expect(semObjetivo.alteracoes.objetivoConcluido).toBe(false);

    const semEvento = validarMundo(
      mundo,
      { objetivoConcluido: true },
      {
        agora: AGORA,
        acao: 'Conversar com Luffy.',
        objetivoCriativo: 'Conhecer Monkey D. Luffy',
      },
    );
    expect(semEvento.alteracoes.objetivoConcluido).toBe(false);

    const valido = validarMundo(
      mundo,
      {
        objetivoConcluido: true,
        evento: 'O jogador conheceu Monkey D. Luffy no cais.',
      },
      {
        agora: AGORA,
        acao: 'Conversar com Luffy.',
        objetivoCriativo: 'Conhecer Monkey D. Luffy',
      },
    );
    expect(valido.alteracoes.objetivoConcluido).toBe(true);
  });

  test('rejeita fruta indisponível (Mera Mera com Ace vivo)', () => {
    const mundo = mundoInicial();
    const resultado = validarMundo(
      mundo,
      { frutaComida: 'mera-mera-no-mi' },
      { agora: AGORA, acao: 'Comer a fruta.' },
    );

    expect(temViolacaoGrave(resultado)).toBe(true);
    expect(resultado.mundo.jogador.fruta).toBeNull();
    expect(resultado.mundo.frutas['mera-mera-no-mi']).toMatchObject({
      disponivel: false,
      dono: 'portgas-d-ace',
    });
  });

  test('rejeita id de personagem inexistente na base', () => {
    const mundo = mundoInicial();
    const resultado = validarMundo(
      mundo,
      { npcs: [{ id: 'pirata-inventado', hostil: true }] },
      { agora: AGORA, acao: 'Atacar o pirata inventado.' },
    );

    expect(temViolacaoGrave(resultado)).toBe(true);
    expect(resultado.mundo.personagens['pirata-inventado']).toBeUndefined();
    expect(descrever(resultado)).toMatch(/não existe na base/i);
  });

  test('rejeita memória em NPC ausente da cena e mantém o resto do turno', () => {
    const mundo = mundoInicial();
    // Zoro começa em Shimotsuki Village; o jogador está em Foosha Village.
    const resultado = validarMundo(
      mundo,
      {
        npcs: [
          {
            id: 'roronoa-zoro',
            memoria: 'O jogador jurou que o encontraria em Shimotsuki.',
          },
        ],
      },
      { agora: AGORA, acao: 'Falar sobre Zoro.' },
    );

    expect(temViolacaoGrave(resultado)).toBe(false);
    expect(resultado.mundo.personagens['roronoa-zoro'].memorias).toHaveLength(
      0,
    );
    expect(descrever(resultado)).toMatch(/não está na cena/i);
  });

  test('ataque a NPC presente gera hostil=true, motivo e memória', () => {
    const mundo = mundoInicial();
    const resultado = validarMundo(
      mundo,
      {
        npcs: [
          {
            id: 'monkey-d-luffy',
            memoria: 'O jogador tentou acertá-lo com um soco no cais.',
          },
        ],
      },
      {
        agora: AGORA,
        acao: 'Atacar Luffy com um soco.',
      },
    );

    const luffy = resultado.mundo.personagens['monkey-d-luffy'];
    expect(luffy.hostil).toBe(true);
    expect(String(luffy.hostilMotivo).length).toBeGreaterThan(0);
    expect(luffy.memorias.length).toBe(1);
  });

  test('aceita a Mera Mera depois da morte de Ace e mantém a fruta com o jogador', () => {
    const mundo = criarEstadoInicial('marineford', AGORA);
    mundo.jogador.localAtual = 'marineford';

    const resultado = validarMundo(
      mundo,
      { frutaComida: 'mera-mera-no-mi' },
      { agora: AGORA, acao: 'Comer a fruta encontrada.' },
    );

    expect(temViolacaoGrave(resultado)).toBe(false);
    expect(resultado.mundo.jogador.fruta).toBe('mera-mera-no-mi');
    expect(resultado.mundo.frutas['mera-mera-no-mi']).toMatchObject({
      disponivel: false,
      dono: 'jogador',
    });
  });

  test('não permite comer uma segunda fruta', () => {
    const mundo = criarEstadoInicial('marineford', AGORA);
    mundo.jogador.localAtual = 'marineford';
    mundo.jogador.fruta = 'mera-mera-no-mi';
    mundo.frutas['mera-mera-no-mi'] = { disponivel: false, dono: 'jogador' };

    const resultado = validarMundo(
      mundo,
      { frutaComida: 'gomu-gomu-no-mi' },
      { agora: AGORA },
    );

    expect(temViolacaoGrave(resultado)).toBe(true);
    expect(resultado.mundo.jogador.fruta).toBe('mera-mera-no-mi');
  });

  test('rejeita morte sem justificativa no evento', () => {
    const mundo = mundoInicial();
    const resultado = validarMundo(
      mundo,
      { npcs: [{ id: 'monkey-d-luffy', vivo: false }] },
      { agora: AGORA, acao: 'Desejar que Luffy desapareça.' },
    );

    expect(temViolacaoGrave(resultado)).toBe(true);
    expect(resultado.mundo.personagens['monkey-d-luffy'].vivo).toBe(true);
  });

  test('aceita morte com justificativa no evento', () => {
    const mundo = mundoInicial();
    const resultado = validarMundo(
      mundo,
      {
        npcs: [{ id: 'monkey-d-luffy', vivo: false }],
        evento: 'Luffy morreu no confronto depois de proteger a vila.',
      },
      {
        agora: AGORA,
        acao: 'Enfrentar Luffy.',
      },
    );

    expect(temViolacaoGrave(resultado)).toBe(false);
    expect(resultado.mundo.personagens['monkey-d-luffy'].vivo).toBe(false);
  });

  test('haki evolui no máximo um passo por tipo e nunca regride', () => {
    const mundo = mundoInicial();
    mundo.jogador.haki.armamento = 1;

    const resultado = validarMundo(
      mundo,
      { haki: { observacao: 1, armamento: 0, rei: 3 } },
      { agora: AGORA, acao: 'Treinar sob a cachoeira.' },
    );

    expect(resultado.mundo.jogador.haki.observacao).toBe(1);
    expect(resultado.mundo.jogador.haki.armamento).toBe(1);
    expect(resultado.mundo.jogador.haki.rei).toBe(1);
    expect(descrever(resultado)).toMatch(/um passo por turno/i);
  });

  test('limita memórias a 20 e resume as mais antigas', () => {
    const mundo = mundoInicial();
    mundo.personagens['monkey-d-luffy'].memorias = Array.from(
      { length: 20 },
      (_, indice) => `Memória antiga ${indice + 1}`,
    );

    const resultado = validarMundo(
      mundo,
      { npcs: [{ id: 'monkey-d-luffy', memoria: 'Nova memória.' }] },
      { agora: AGORA, acao: 'Conversar com Luffy.' },
    );

    const memorias = resultado.mundo.personagens['monkey-d-luffy'].memorias;
    expect(memorias).toHaveLength(20);
    expect(memorias[0]).toMatch(/Resumo/);
    expect(memorias[memorias.length - 1]).toBe('Nova memória.');
  });

  test('valida objetivoAtual e proximoPasso propostos pela IA', () => {
    const mundo = mundoInicial();
    const resultado = validarMundo(
      mundo,
      {
        objetivoAtual: '  Encontrar o sino sem vigia.  ',
        proximoPasso: 'Falar com a Capitã Mara.',
      },
      { agora: AGORA, acao: 'Perguntar sobre o sino.' },
    );

    expect(resultado.alteracoes.objetivoAtual).toBe(
      'Encontrar o sino sem vigia.',
    );
    expect(resultado.alteracoes.proximoPasso).toBe('Falar com a Capitã Mara.');
  });

  test('trunca objetivoAtual longo e ignora valor inválido', () => {
    const mundo = mundoInicial();
    const resultado = validarMundo(
      mundo,
      { objetivoAtual: 'a'.repeat(400), proximoPasso: 123 },
      { agora: AGORA, acao: 'Observar o mar.' },
    );

    expect(resultado.alteracoes.objetivoAtual).toHaveLength(300);
    expect(resultado.alteracoes.proximoPasso).toBeNull();
    expect(descrever(resultado)).toMatch(/proximoPasso/i);
  });

  test('valida pistas e revelação de segredo da campanha', () => {
    const mundo = mundoInicial();
    const segredos = [
      {
        id: 'one-piece-campanha',
        titulo: 'O arquivo vivo',
        conteudo: 'Uma interpretação original.',
        revelado: false,
        origem: 'campanha',
      },
    ];

    const resultado = validarMundo(
      mundo,
      {
        pistas: ['Uma marca de sal no cais.', 'Uma marca de sal no cais.'],
        segredoRevelado: 'one-piece-campanha',
      },
      { agora: AGORA, acao: 'Examinar o cais.', pistas: [], segredos },
    );

    expect(resultado.alteracoes.pistas).toEqual([
      'Uma marca de sal no cais.',
    ]);
    expect(resultado.alteracoes.segredoRevelado).toBe('one-piece-campanha');
  });

  test('ignora segredo desconhecido ou já revelado', () => {
    const mundo = mundoInicial();
    const segredos = [
      {
        id: 'one-piece-campanha',
        titulo: 'O arquivo vivo',
        conteudo: 'Uma interpretação original.',
        revelado: true,
        origem: 'campanha',
      },
    ];

    const desconhecido = validarMundo(
      mundo,
      { segredoRevelado: 'segredo-inexistente' },
      { agora: AGORA, acao: 'Observar.', pistas: [], segredos },
    );
    const jaRevelado = validarMundo(
      mundo,
      { segredoRevelado: 'one-piece-campanha' },
      { agora: AGORA, acao: 'Observar.', pistas: [], segredos },
    );

    expect(desconhecido.alteracoes.segredoRevelado).toBeNull();
    expect(descrever(desconhecido)).toMatch(/não existe nesta campanha/i);
    expect(jaRevelado.alteracoes.segredoRevelado).toBeNull();
    expect(descrever(jaRevelado)).toMatch(/já foi revelado/i);
  });

  test('limita variação de recompensa por turno', () => {
    const mundo = mundoInicial();
    const resultado = validarMundo(
      mundo,
      { recompensa: 999999999 },
      { agora: AGORA },
    );

    expect(resultado.mundo.jogador.recompensa).toBe(30000000);
    expect(descrever(resultado)).toMatch(/recompensa/i);
  });

  test('a base carrega os personagens do ponto inicial', () => {
    const mundo = mundoInicial();
    expect(getNPC('monkey-d-luffy')?.nome).toBe('Monkey D. Luffy');
    expect(mundo.personagens['monkey-d-luffy'].local).toBe('foosha-village');
    expect(mundo.personagens['portgas-d-ace'].vivo).toBe(true);
    expect(mundo.frutas['mera-mera-no-mi'].disponivel).toBe(false);
  });

  test('aceita NPC e local originais do universo como base da campanha', () => {
    const mundo = mundoInicial();
    mundo.jogador.localAtual = 'porto-brisa-cadente';

    const contexto = {
      agora: AGORA,
      acao: 'Conversar com a Capitã Mara.',
      locais: UNIVERSO.locais,
      locaisValidos: UNIVERSO.locais.map(local => local.id),
      npcs: UNIVERSO.npcs,
    };

    const resultado = validarMundo(
      mundo,
      {
        npcs: [
          {
            id: 'capita-mara',
            memoria: 'O jogador perguntou sobre o sino que tocou sozinho.',
          },
        ],
      },
      contexto,
    );

    expect(temViolacaoGrave(resultado)).toBe(false);
    expect(
      resultado.mundo.personagens['capita-mara'].memorias,
    ).toHaveLength(1);

    const viagem = validarMundo(
      resultado.mundo,
      { localAtual: 'mercado-naufragio' },
      contexto,
    );

    expect(temViolacaoGrave(viagem)).toBe(false);
    expect(viagem.mundo.jogador.localAtual).toBe('mercado-naufragio');
  });

  test('cria NPC procedural apenas no estado da campanha e o lista no local', () => {
    const mundo = mundoInicial();

    const resultado = validarMundo(
      mundo,
      {
        npcs: [
          {
            id: 'marinheiro-generico',
            nome: 'Marinheiro genérico',
            procedural: true,
            papel: 'marinheiro',
            essencia:
              'Curioso e desconfiado; fala baixo e observa antes de agir. Nunca entrega um companheiro.',
            memoria: 'O jogador perguntou sobre o cais.',
          },
        ],
      },
      { agora: AGORA, acao: 'Conversar com o marinheiro.', pistas: [] },
    );

    expect(temViolacaoGrave(resultado)).toBe(false);
    expect(resultado.mundo.personagens['marinheiro-generico']).toMatchObject({
      procedural: true,
      origem: 'procedural',
      nome: 'Marinheiro genérico',
      papel: 'marinheiro',
      local: 'foosha-village',
      vivo: true,
    });
    expect(
      resultado.mundo.personagens['marinheiro-generico'].memorias,
    ).toContain('O jogador perguntou sobre o cais.');

    const segundo = validarMundo(
      resultado.mundo,
      {
        npcs: [
          {
            id: 'marinheiro-generico',
            memoria: 'O jogador voltou a falar com ele.',
          },
        ],
      },
      {
        agora: AGORA,
        acao: 'Voltar a falar com o marinheiro.',
        pistas: [],
        npcs: [
          {
            id: 'marinheiro-generico',
            nome: 'Marinheiro genérico',
            papel: 'marinheiro',
            essencia:
              'Curioso e desconfiado; fala baixo e observa antes de agir. Nunca entrega um companheiro.',
            procedural: true,
            local: 'foosha-village',
          },
        ],
      },
    );

    expect(segundo.mundo.personagens['marinheiro-generico']).toMatchObject({
      nome: 'Marinheiro genérico',
      papel: 'marinheiro',
    });
    expect(
      segundo.mundo.personagens['marinheiro-generico'].essencia,
    ).toContain('Nunca entrega um companheiro');

    const normalizado = normalizarMundo(resultado.mundo);
    const npcs = getNPCsNoLocal('foosha-village', normalizado).map(
      npc => npc.id,
    );

    expect(npcs).toContain('marinheiro-generico');
    expect(normalizado.personagens['marinheiro-generico']).toMatchObject({
      procedural: true,
      nome: 'Marinheiro genérico',
    });
  });

  test('ação do jogador registra divergência com causa e ordem', () => {
    const mundo = mundoInicial();
    const resultado = validarMundo(
      mundo,
      {
        npcs: [
          {
            id: 'monkey-d-luffy',
            hostil: true,
            memoria: 'O jogador o atacou perto do cais.',
          },
        ],
        evento: 'O jogador atacou Luffy no cais de Foosha.',
        eventoTipo: 'combate',
        eventoOrigem: 'jogador',
        eventoPersonagens: ['monkey-d-luffy'],
      },
      { agora: AGORA, acao: 'Atacar Luffy no cais.' },
    );

    expect(temViolacaoGrave(resultado)).toBe(false);
    const evento = resultado.mundo.eventos[resultado.mundo.eventos.length - 1];

    expect(evento).toMatchObject({
      tipo: 'combate',
      origem: 'jogador',
      resumo: 'O jogador atacou Luffy no cais de Foosha.',
      local: 'foosha-village',
    });
    expect(evento.personagens).toContain('monkey-d-luffy');
    expect(evento.ordem).toBe(1);
    expect(resultado.mundo.procedural.contadorEventos).toBe(1);
  });

  test('ataque e memória persistem para o turno seguinte', () => {
    const primeiro = validarMundo(
      mundoInicial(),
      {
        npcs: [
          {
            id: 'monkey-d-luffy',
            hostil: true,
            memoria: 'O jogador o atacou no cais.',
          },
        ],
        evento: 'O jogador atacou Luffy no cais.',
        eventoTipo: 'combate',
      },
      { agora: AGORA, acao: 'Atacar Luffy.' },
    );

    const segundo = validarMundo(
      primeiro.mundo,
      {
        npcs: [
          {
            id: 'monkey-d-luffy',
            memoria: 'O jogador voltou e tentou conversar depois do ataque.',
          },
        ],
      },
      {
        agora: new Date(AGORA.getTime() + 60000),
        acao: 'Conversar com Luffy.',
      },
    );

    const luffy = segundo.mundo.personagens['monkey-d-luffy'];
    expect(luffy.hostil).toBe(true);
    expect(luffy.memorias).toHaveLength(2);
    expect(luffy.memorias[0]).toMatch(/atacou/);
  });

  test('evento procedural aceita causa da sugestão', () => {
    const sugestao = {
      id: 'proc-1-teste',
      tipo: 'encontro',
      resumo: 'Luffy cruza seu caminho em Foosha.',
      personagens: ['monkey-d-luffy'],
      local: 'foosha-village',
      origem: 'procedural',
    };

    const resultado = validarMundo(
      mundoInicial(),
      {
        evento: 'Luffy cruza seu caminho e observa você.',
        eventoTipo: 'encontro',
        eventoOrigem: 'procedural',
        eventoCausaId: sugestao.id,
        eventoPersonagens: sugestao.personagens,
      },
      {
        agora: AGORA,
        acao: 'Observar o porto.',
        sugestaoProcedural: sugestao,
      },
    );

    const evento = resultado.mundo.eventos[resultado.mundo.eventos.length - 1];
    expect(evento.causaId).toBe(sugestao.id);
    expect(evento.origem).toBe('procedural');
    expect(evento.personagens).toEqual(['monkey-d-luffy']);
  });

  test('evento causado por evento anterior é registrado como consequência', () => {
    const primeiro = validarMundo(
      mundoInicial(),
      {
        evento: 'O jogador atacou Luffy no cais de Foosha.',
        eventoTipo: 'combate',
        eventoPersonagens: ['monkey-d-luffy'],
      },
      { agora: AGORA, acao: 'Atacar Luffy.' },
    );
    const eventoAnterior =
      primeiro.mundo.eventos[primeiro.mundo.eventos.length - 1];

    const segundo = validarMundo(
      primeiro.mundo,
      {
        evento: 'Luffy passa a evitar o cais depois do ataque.',
        eventoTipo: 'consequencia',
        eventoCausaId: eventoAnterior.id,
        eventoPersonagens: ['monkey-d-luffy'],
      },
      {
        agora: new Date(AGORA.getTime() + 60000),
        acao: 'Observar o cais.',
      },
    );

    const evento = segundo.mundo.eventos[segundo.mundo.eventos.length - 1];
    expect(evento.causaId).toBe(eventoAnterior.id);
    expect(evento.origem).toBe('consequencia');
  });

  test('mudança inválida é descartada sem cancelar as partes válidas', () => {
    const resultado = validarMundo(
      mundoInicial(),
      {
        localAtual: 'loguetown',
        recompensa: 1000000,
        npcs: [{ id: 'pirata-inventado', hostil: true }],
      },
      { agora: AGORA, acao: 'Zarpar para Loguetown.' },
    );

    expect(temViolacaoGrave(resultado)).toBe(true);
    expect(resultado.mundo.jogador.localAtual).toBe('loguetown');
    expect(resultado.mundo.jogador.recompensa).toBe(1000000);
    expect(resultado.mundo.personagens['pirata-inventado']).toBeUndefined();
  });
});
