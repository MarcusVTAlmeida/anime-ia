import {
  OBJETIVO_MIN_TURNOS_POR_ETAPA,
  OBJETIVO_TURNOS_ATE_OPORTUNIDADE,
  avaliarProgressoObjetivo,
  normalizarEtapasObjetivo,
  normalizarProgressoObjetivo,
} from '../src/engine/objetivoCentral';
import { validarMundo } from '../src/engine/worldRules';
import {
  atualizarCampanha,
  criarCampanha,
  criarPersonagem,
  validarCampanha,
} from '../src/engine/estado';
import { montarPrompt } from '../src/ai/promptBuilder';
import { criarEstadoInicial } from '../src/universes/onepiece/knowledge';
import { getUniverso } from '../src/universes';

const UNIVERSO = getUniverso('onepiece');
const AGORA = new Date(Date.UTC(2026, 11, 26, 12, 0, 0));
const ETAPAS = normalizarEtapasObjetivo(UNIVERSO);

function personagemBase() {
  return criarPersonagem(
    {
      nome: 'Rina Maré-Baixa',
      estiloLutaId: 'passo-da-nevoa',
      atributos: {
        forca: 4,
        agilidade: 6,
        resistencia: 4,
        percepcao: 6,
        carisma: 5,
      },
    },
    UNIVERSO,
  );
}

function mundoInicial() {
  return criarEstadoInicial('romance-dawn', AGORA);
}

describe('objetivo central — regras de progresso', () => {
  test('todos os universos têm etapas próprias e o progresso começa do zero', () => {
    for (const id of [
      'onepiece',
      'naruto',
      'jujutsu',
      'dragonball',
      'hunterxhunter',
    ]) {
      const etapas = normalizarEtapasObjetivo(getUniverso(id));
      expect(etapas.length).toBeGreaterThanOrEqual(4);
      expect(etapas.every(etapa => etapa.titulo && etapa.descricao)).toBe(
        true,
      );
    }
    expect(ETAPAS).toHaveLength(4);
  });

  test('não avança antes do mínimo de preparação e exige marco e evento', () => {
    const cedo = avaliarProgressoObjetivo({
      progressoAtual: { etapa: 0, turnosSemAvanco: 0 },
      etapas: ETAPAS,
      mudancasMundo: {
        objetivoMarco: 'ACHEI UM MAPA',
        evento: 'O jogador encontrou um mapa antigo.',
      },
    });
    expect(cedo.avancou).toBe(false);
    expect(cedo.progresso.etapa).toBe(0);
    expect(cedo.progresso.turnosSemAvanco).toBe(1);
    expect(cedo.avisos.join(' ')).toMatch(/preparação/);

    const semEvento = avaliarProgressoObjetivo({
      progressoAtual: {
        etapa: 0,
        turnosSemAvanco: OBJETIVO_MIN_TURNOS_POR_ETAPA - 1,
      },
      etapas: ETAPAS,
      mudancasMundo: { objetivoMarco: 'ACHEI UM MAPA' },
    });
    expect(semEvento.avancou).toBe(false);
    expect(semEvento.avisos.join(' ')).toMatch(/evento concreto/);

    const semMarco = avaliarProgressoObjetivo({
      progressoAtual: {
        etapa: 0,
        turnosSemAvanco: OBJETIVO_MIN_TURNOS_POR_ETAPA - 1,
      },
      etapas: ETAPAS,
      mudancasMundo: { evento: 'O jogador encontrou um mapa antigo.' },
    });
    expect(semMarco.avancou).toBe(false);
    expect(semMarco.progresso.etapa).toBe(0);
  });

  test('avança uma etapa por vez quando a preparação mínima foi cumprida', () => {
    const r1 = avaliarProgressoObjetivo({
      progressoAtual: {
        etapa: 0,
        turnosSemAvanco: OBJETIVO_MIN_TURNOS_POR_ETAPA - 1,
      },
      etapas: ETAPAS,
      mudancasMundo: {
        objetivoMarco: 'Pista concreta sobre Laugh Tale.',
        evento: 'O jogador obteve a primeira pista.',
        objetivoConcluido: true,
      },
    });
    expect(r1.avancou).toBe(true);
    expect(r1.concluiu).toBe(false);
    expect(r1.progresso.etapa).toBe(1);
    expect(r1.progresso.turnosSemAvanco).toBe(0);
    expect(r1.progresso.ultimoMarco).toBe('Pista concreta sobre Laugh Tale.');
    expect(r1.avisos.join(' ')).toMatch(/avanço de etapa/);
  });

  test('a última etapa só conclui com objetivoConcluido verdadeiro e evento', () => {
    const ultimoIndice = ETAPAS.length - 1;
    const preparo = {
      etapa: ultimoIndice,
      turnosSemAvanco: OBJETIVO_MIN_TURNOS_POR_ETAPA - 1,
      ultimoMarco: 'Etapa anterior.',
    };
    const semMarcarConclusao = avaliarProgressoObjetivo({
      progressoAtual: preparo,
      etapas: ETAPAS,
      mudancasMundo: {
        objetivoMarco: 'Chegou a Laugh Tale.',
        evento: 'O jogador chegou a Laugh Tale.',
      },
    });
    expect(semMarcarConclusao.avancou).toBe(false);
    expect(semMarcarConclusao.concluiu).toBe(false);
    expect(semMarcarConclusao.progresso.etapa).toBe(ultimoIndice);

    const conclusao = avaliarProgressoObjetivo({
      progressoAtual: preparo,
      etapas: ETAPAS,
      mudancasMundo: {
        objetivoMarco: 'Encontrou o One Piece em Laugh Tale.',
        evento: 'O jogador chegou a Laugh Tale e encontrou o One Piece.',
        objetivoConcluido: true,
      },
    });
    expect(conclusao.avancou).toBe(true);
    expect(conclusao.concluiu).toBe(true);
    expect(conclusao.progresso.etapa).toBe(ETAPAS.length);
    expect(conclusao.progresso.turnosSemAvanco).toBe(0);

    const tentativaAntecipada = avaliarProgressoObjetivo({
      progressoAtual: {
        etapa: 1,
        turnosSemAvanco: OBJETIVO_MIN_TURNOS_POR_ETAPA - 1,
      },
      etapas: ETAPAS,
      mudancasMundo: {
        objetivoConcluido: true,
        evento: 'O jogador disse que encontrou o One Piece.',
      },
    });
    expect(tentativaAntecipada.concluiu).toBe(false);
    expect(tentativaAntecipada.progresso.etapa).toBe(1);
  });

  test('erros podem gerar retrocesso de no máximo uma etapa, nunca abaixo do início', () => {
    const retrocesso = avaliarProgressoObjetivo({
      progressoAtual: { etapa: 2, turnosSemAvanco: 4, ultimoMarco: 'Marco.' },
      etapas: ETAPAS,
      mudancasMundo: {
        objetivoRetrocesso: true,
        evento: 'O aliado foi entregue ao inimigo e o plano vazou.',
      },
    });
    expect(retrocesso.retrocedeu).toBe(true);
    expect(retrocesso.avancou).toBe(false);
    expect(retrocesso.progresso.etapa).toBe(1);
    expect(retrocesso.progresso.turnosSemAvanco).toBe(0);
    expect(retrocesso.progresso.ultimoMarco).toBe('Marco.');

    const semEvento = avaliarProgressoObjetivo({
      progressoAtual: { etapa: 2, turnosSemAvanco: 4 },
      etapas: ETAPAS,
      mudancasMundo: { objetivoRetrocesso: true },
    });
    expect(semEvento.retrocedeu).toBe(false);
    expect(semEvento.progresso.etapa).toBe(2);

    const noInicio = avaliarProgressoObjetivo({
      progressoAtual: { etapa: 0, turnosSemAvanco: 4 },
      etapas: ETAPAS,
      mudancasMundo: {
        objetivoRetrocesso: true,
        evento: 'O plano inicial falhou.',
      },
    });
    expect(noInicio.retrocedeu).toBe(false);
    expect(noInicio.progresso.etapa).toBe(0);

    const avancaEVence = avaliarProgressoObjetivo({
      progressoAtual: {
        etapa: 1,
        turnosSemAvanco: OBJETIVO_MIN_TURNOS_POR_ETAPA - 1,
      },
      etapas: ETAPAS,
      mudancasMundo: {
        objetivoMarco: 'Marco real.',
        objetivoRetrocesso: true,
        evento: 'O jogador concluiu a etapa apesar do custo.',
      },
    });
    expect(avancaEVence.avancou).toBe(true);
    expect(avancaEVence.retrocedeu).toBe(false);
    expect(avancaEVence.progresso.etapa).toBe(2);
  });

  test('modo criativo e universos sem etapas mantêm as regras anteriores', () => {
    const criativo = avaliarProgressoObjetivo({
      progressoAtual: { etapa: 0, turnosSemAvanco: 0 },
      etapas: ETAPAS,
      mudancasMundo: { objetivoConcluido: true },
      evento: '',
      modoCriativo: true,
      objetivoCriativo: 'Derrotar um Almirante',
    });
    expect(criativo.concluiu).toBe(false);

    const criativoOk = avaliarProgressoObjetivo({
      progressoAtual: { etapa: 0, turnosSemAvanco: 0 },
      etapas: ETAPAS,
      mudancasMundo: { objetivoConcluido: true },
      resumoEvento: 'O jogador derrotou o Almirante no cais.',
      modoCriativo: true,
      objetivoCriativo: 'Derrotar um Almirante',
    });
    expect(criativoOk.concluiu).toBe(true);

    const semEtapas = avaliarProgressoObjetivo({
      progressoAtual: { etapa: 0, turnosSemAvanco: 10 },
      etapas: [],
      mudancasMundo: { objetivoConcluido: true },
      resumoEvento: 'Evento.',
    });
    expect(semEtapas.concluiu).toBe(false);
    expect(semEtapas.avisos.join(' ')).toMatch(/objetivo criativo/);
  });

  test('todos os universos têm finais próprios e a mesma lógica de conclusão', () => {
    const ids = [
      'onepiece',
      'naruto',
      'jujutsu',
      'dragonball',
      'hunterxhunter',
    ];
    const evidenciasFinais = {
      onepiece: 'Chegou a Laugh Tale e encontrou o One Piece.',
      naruto: 'Foi proclamado Kage diante da vila.',
      jujutsu: 'Derrotou Sukuna e impediu que ele recuperasse o poder total.',
      dragonball: 'Invocou Shenlong e realizou o desejo.',
      hunterxhunter: 'Chegou ao Continente Escuro como Hunter lendário.',
    };
    const finais = new Set();

    for (const id of ids) {
      const universo = getUniverso(id);
      const etapas = normalizarEtapasObjetivo(universo);
      expect(etapas.length).toBeGreaterThanOrEqual(4);
      const final = etapas[etapas.length - 1];
      finais.add(final.descricao);
      const posicaoClimax = final.descricao.indexOf('No clímax');
      expect(posicaoClimax).toBeGreaterThanOrEqual(0);
      expect(posicaoClimax).toBeLessThan(120);
      expect(final.requisitoConclusao?.grupos?.length).toBeGreaterThan(0);

      const personagem = criarPersonagem(
        {
          nome: 'Teste Final',
          estiloLutaId: universo.config.estilosDeLuta[0].id,
          atributos: {
            forca: 5,
            agilidade: 5,
            resistencia: 5,
            percepcao: 5,
            carisma: 5,
          },
        },
        universo,
      );
      const campanha = criarCampanha({ universo, personagem });
      const ponto =
        campanha.inicio?.pontoDaTimeline ||
        universo.knowledge?.getTimeline?.()[0]?.id;
      const mundo = universo.knowledge?.criarEstadoInicial
        ? universo.knowledge.criarEstadoInicial(ponto, AGORA, {
            seed: campanha.seed,
            poderesIniciais: campanha.inicio?.poderesIniciais,
          })
        : null;
      if (mundo) {
        mundo.jogador.localAtual = campanha.localAtual;
      }
      const prompt = montarPrompt({
        universo,
        personagem,
        memoria: campanha.memoria,
        acao: 'Seguir para o desfecho.',
        localAtual: campanha.localAtual,
        missoes: campanha.missoes,
        mundo,
        campanha: {
          ...campanha,
          objetivoEtapa: etapas.length - 1,
          objetivoTurnosSemAvanco: 11,
          objetivoUltimoMarco: 'Preparação concluída.',
        },
      });
      expect(prompt).toMatch(/CRÍTICO \(parado há 11 turnos\)/);
      expect(prompt).toContain(final.titulo);
      expect(prompt.length).toBeLessThanOrEqual(30000);

      let progresso = { etapa: 0, turnosSemAvanco: 0, ultimoMarco: '' };
      for (let i = 0; i < etapas.length; i += 1) {
        for (let t = 0; t < OBJETIVO_MIN_TURNOS_POR_ETAPA - 1; t += 1) {
          const r = avaliarProgressoObjetivo({
            progressoAtual: progresso,
            etapas,
            mudancasMundo: {
              objetivoMarco: `Marco cedo ${t}`,
              evento: 'O jogador se prepara.',
            },
          });
          expect(r.avancou).toBe(false);
          progresso = r.progresso;
        }
        const ultima = i === etapas.length - 1;
        const evidencia = evidenciasFinais[id];
        const r = avaliarProgressoObjetivo({
          progressoAtual: progresso,
          etapas,
          mudancasMundo: {
            objetivoMarco: ultima ? evidencia : `Marco da etapa ${i + 1}`,
            evento: ultima
              ? evidencia
              : `Evento concreto que cumpre a etapa ${i + 1}.`,
            ...(ultima ? { objetivoConcluido: true } : {}),
          },
        });
        expect(r.avancou).toBe(true);
        expect(r.concluiu).toBe(ultima);
        progresso = r.progresso;
      }
      expect(progresso.etapa).toBe(etapas.length);
    }

    expect(finais.size).toBe(ids.length);
  });

  test('conclusão final exige o clímax do universo em cena, não uma promessa', () => {
    const evidencias = {
      onepiece: 'Chegou a Laugh Tale e encontrou o One Piece.',
      naruto: 'Foi proclamado Kage diante da vila.',
      jujutsu: 'Derrotou Sukuna e impediu que ele recuperasse o poder total.',
      dragonball: 'Invocou Shenlong e realizou o desejo.',
      hunterxhunter: 'Chegou ao Continente Escuro como Hunter lendário.',
    };
    const promessas = {
      onepiece: 'Definiu o rumo de Laugh Tale para encontrar o One Piece.',
      naruto: 'Prometeu que um dia se tornaria Kage.',
      jujutsu: 'Prometeu derrotar Sukuna e salvar o mundo jujutsu.',
      dragonball: 'Sonha em invocar Shenlong e fazer um desejo.',
      hunterxhunter: 'Sonha em chegar ao Continente Escuro.',
    };

    for (const id of Object.keys(evidencias)) {
      const universo = getUniverso(id);
      const etapas = normalizarEtapasObjetivo(universo);
      const ultimo = etapas.length - 1;
      const preparo = {
        etapa: ultimo,
        turnosSemAvanco: OBJETIVO_MIN_TURNOS_POR_ETAPA - 1,
        ultimoMarco: 'Etapa anterior.',
      };

      const bloqueada = avaliarProgressoObjetivo({
        progressoAtual: preparo,
        etapas,
        mudancasMundo: {
          objetivoMarco: promessas[id],
          evento: promessas[id],
          objetivoConcluido: true,
        },
      });
      expect(`${id}:${bloqueada.concluiu}`).toBe(`${id}:false`);
      expect(bloqueada.progresso.etapa).toBe(ultimo);
      expect(bloqueada.avisos.join(' ')).toMatch(/clímax final/i);

      const aceita = avaliarProgressoObjetivo({
        progressoAtual: preparo,
        etapas,
        mudancasMundo: {
          objetivoMarco: evidencias[id],
          evento: evidencias[id],
          objetivoConcluido: true,
        },
      });
      expect(`${id}:${aceita.concluiu}`).toBe(`${id}:true`);
      expect(aceita.progresso.etapa).toBe(etapas.length);
    }
  });

  test('requisito de conclusão aceita o clímax em inglês e espanhol', () => {
    const etapas = normalizarEtapasObjetivo(getUniverso('onepiece'));
    const preparo = {
      etapa: etapas.length - 1,
      turnosSemAvanco: OBJETIVO_MIN_TURNOS_POR_ETAPA - 1,
      ultimoMarco: 'Etapa anterior.',
    };
    for (const texto of [
      'Reached Laugh Tale and found the One Piece.',
      'Llegó a Laugh Tale y encontró el One Piece.',
    ]) {
      const r = avaliarProgressoObjetivo({
        progressoAtual: preparo,
        etapas,
        mudancasMundo: {
          objetivoMarco: texto,
          evento: texto,
          objetivoConcluido: true,
        },
      });
      expect(r.concluiu).toBe(true);
    }
  });

  test('normalização limita etapa e turnos', () => {
    expect(
      normalizarProgressoObjetivo(
        { etapa: 99, turnosSemAvanco: -5, ultimoMarco: '  marco   ' },
        4,
      ),
    ).toEqual({ etapa: 4, turnosSemAvanco: 0, ultimoMarco: 'marco' });
    expect(
      normalizarProgressoObjetivo({ etapa: -3, turnosSemAvanco: 99999 }, 4),
    ).toEqual({ etapa: 0, turnosSemAvanco: 9999, ultimoMarco: '' });
  });
});

describe('objetivo central — integração com validarMundo', () => {
  function opcoes(progressoAtual) {
    return { agora: AGORA, universo: UNIVERSO, acao: 'Seguir em frente.', progressoObjetivo: progressoAtual };
  }

  test('campanha normal percorre as quatro etapas e só conclui na última', () => {
    const mundo = mundoInicial();
    let progresso = { etapa: 0, turnosSemAvanco: 0, ultimoMarco: '' };
    for (let etapa = 0; etapa < ETAPAS.length; etapa += 1) {
      for (let t = 0; t < OBJETIVO_MIN_TURNOS_POR_ETAPA - 1; t += 1) {
        const resultado = validarMundo(
          mundo,
          {
            objetivoMarco: `Marco cedo ${etapa}`,
            evento: 'O jogador apenas se prepara.',
          },
          opcoes(progresso),
        );
        expect(resultado.alteracoes.objetivoConcluido).toBe(false);
        expect(resultado.alteracoes.progressoObjetivo.etapa).toBe(etapa);
        progresso = {
          etapa: resultado.alteracoes.progressoObjetivo.etapa,
          turnosSemAvanco:
            resultado.alteracoes.progressoObjetivo.turnosSemAvanco,
          ultimoMarco: resultado.alteracoes.progressoObjetivo.ultimoMarco,
        };
      }
      const ultima = etapa === ETAPAS.length - 1;
      const conclusaoFinal =
        'Chegou a Laugh Tale e encontrou o One Piece.';
      const resultado = validarMundo(
        mundo,
        {
          objetivoMarco: ultima
            ? conclusaoFinal
            : `Marco da etapa ${etapa + 1}`,
          evento: ultima
            ? conclusaoFinal
            : `Evento concreto que cumpre a etapa ${etapa + 1}.`,
          ...(ultima ? { objetivoConcluido: true } : {}),
        },
        opcoes(progresso),
      );
      expect(resultado.alteracoes.progressoObjetivo.etapa).toBe(etapa + 1);
      expect(resultado.alteracoes.objetivoConcluido).toBe(ultima);
      expect(resultado.alteracoes.progressoObjetivo.turnosSemAvanco).toBe(0);
      progresso = {
        etapa: resultado.alteracoes.progressoObjetivo.etapa,
        turnosSemAvanco: resultado.alteracoes.progressoObjetivo.turnosSemAvanco,
        ultimoMarco: resultado.alteracoes.progressoObjetivo.ultimoMarco,
      };
    }
    expect(progresso.etapa).toBe(ETAPAS.length);
  });

  test('objetivoConcluido sem marco ou cedo demais é ignorado com aviso', () => {
    const mundo = mundoInicial();
    const cedo = validarMundo(
      mundo,
      {
        objetivoConcluido: true,
        evento: 'O jogador afirmou ter vencido.',
      },
      opcoes({ etapa: 0, turnosSemAvanco: 0 }),
    );
    expect(cedo.alteracoes.objetivoConcluido).toBe(false);
    expect(cedo.avisos.join(' ')).toMatch(/objetivo ignorada/i);

    const ultimaCedo = validarMundo(
      mundo,
      {
        objetivoConcluido: true,
        objetivoMarco: 'Atalho.',
        evento: 'O jogador tentou um atalho.',
      },
      opcoes({ etapa: ETAPAS.length - 1, turnosSemAvanco: 0 }),
    );
    expect(ultimaCedo.alteracoes.objetivoConcluido).toBe(false);
    expect(ultimaCedo.alteracoes.progressoObjetivo.etapa).toBe(
      ETAPAS.length - 1,
    );
  });

  test('retrocesso reduz uma etapa e nunca passa abaixo de zero', () => {
    const mundo = mundoInicial();
    const r1 = validarMundo(
      mundo,
      {
        objetivoRetrocesso: true,
        evento: 'O plano foi exposto e o aliado desertou.',
      },
      opcoes({ etapa: 2, turnosSemAvanco: 4, ultimoMarco: 'Marco dois.' }),
    );
    expect(r1.alteracoes.progressoObjetivo.etapa).toBe(1);
    expect(r1.alteracoes.progressoObjetivo.retrocedeu).toBe(true);
    expect(r1.alteracoes.progressoObjetivo.turnosSemAvanco).toBe(0);

    const r2 = validarMundo(
      mundo,
      {
        objetivoRetrocesso: true,
        evento: 'Outro erro.',
      },
      opcoes({ etapa: 0, turnosSemAvanco: 2 }),
    );
    expect(r2.alteracoes.progressoObjetivo.etapa).toBe(0);
    expect(r2.alteracoes.progressoObjetivo.retrocedeu).toBe(false);
  });
});

describe('objetivo central — campanha e prompt', () => {
  test('campanha guarda e valida o progresso do objetivo', () => {
    const personagem = personagemBase();
    const campanha = criarCampanha({ universo: UNIVERSO, personagem });
    expect(campanha.objetivoEtapa).toBe(0);
    expect(campanha.objetivoTurnosSemAvanco).toBe(0);
    expect(campanha.objetivoUltimoMarco).toBe('');
    expect(campanha.objetivoConcluido).toBe(false);

    const atualizada = atualizarCampanha(
      campanha,
      {
        objetivoEtapa: 2,
        objetivoTurnosSemAvanco: 1,
        objetivoUltimoMarco: 'Achou o primeiro Poneglyph.',
      },
      UNIVERSO,
    );
    expect(atualizada.valido).toBe(true);
    expect(atualizada.campanha.objetivoEtapa).toBe(2);
    expect(atualizada.campanha.objetivoUltimoMarco).toBe(
      'Achou o primeiro Poneglyph.',
    );

    const exagerada = atualizarCampanha(
      atualizada.campanha,
      { objetivoEtapa: 99 },
      UNIVERSO,
    );
    expect(exagerada.campanha.objetivoEtapa).toBe(ETAPAS.length);

    const antiga = { ...campanha };
    delete antiga.objetivoEtapa;
    delete antiga.objetivoTurnosSemAvanco;
    delete antiga.objetivoUltimoMarco;
    const validada = validarCampanha(antiga, UNIVERSO);
    expect(validada.valido).toBe(true);
    expect(validada.campanha.objetivoEtapa).toBe(0);
    expect(validada.campanha.objetivoTurnosSemAvanco).toBe(0);
    expect(validada.campanha.objetivoUltimoMarco).toBe('');
  });

  test('prompt normal mostra caminho oculto, etapa atual e regras sem resposta óbvia', () => {
    const personagem = personagemBase();
    const campanha = criarCampanha({ universo: UNIVERSO, personagem });
    const mundo = mundoInicial();
    mundo.jogador.localAtual = campanha.localAtual;
    const comProgresso = {
      ...campanha,
      objetivoEtapa: 1,
      objetivoTurnosSemAvanco: 5,
      objetivoUltimoMarco: 'Encontrou um Poneglyph.',
    };
    const prompt = montarPrompt({
      universo: UNIVERSO,
      personagem,
      memoria: comProgresso.memoria,
      acao: 'Seguir viagem.',
      localAtual: comProgresso.localAtual,
      missoes: comProgresso.missoes,
      mundo,
      campanha: comProgresso,
    });
    expect(prompt).toMatch(/CAMINHO OCULTO DO OBJETIVO|OBJETIVO OCULTO/);
    expect(prompt).toContain(ETAPAS[1].titulo);
    expect(prompt).toContain('OPORTUNIDADE OBRIGATÓRIA');
    expect(prompt).toContain('"mundo.objetivoMarco"');
    expect(prompt).toContain('"mundo.objetivoRetrocesso"');
    expect(prompt).toContain('ESCOLHAS SEM RESPOSTA ÓBVIA');
    expect(prompt).toMatch(/nunca mostre ao jogador/i);
    expect(prompt.length).toBeLessThanOrEqual(30000);

    const critico = montarPrompt({
      universo: UNIVERSO,
      personagem,
      memoria: comProgresso.memoria,
      acao: 'Seguir viagem.',
      localAtual: comProgresso.localAtual,
      missoes: comProgresso.missoes,
      mundo,
      campanha: {
        ...comProgresso,
        objetivoTurnosSemAvanco: 11,
      },
    });
    expect(critico).toMatch(/CRÍTICO \(parado há 11 turnos\)/);
    expect(critico).toContain(ETAPAS[1].titulo);
    expect(critico.length).toBeLessThanOrEqual(30000);
  });

  test('modo criativo não recebe o caminho oculto do objetivo central', () => {
    const personagem = personagemBase();
    const campanha = criarCampanha({
      universo: UNIVERSO,
      personagem,
      modoCriativo: true,
      objetivoCriativo: 'Derrotar um Almirante da Marinha',
    });
    const mundo = mundoInicial();
    mundo.jogador.localAtual = campanha.localAtual;
    const prompt = montarPrompt({
      universo: UNIVERSO,
      personagem,
      memoria: campanha.memoria,
      acao: 'Treinar.',
      localAtual: campanha.localAtual,
      missoes: campanha.missoes,
      mundo,
      campanha,
    });
    expect(prompt).toContain('MODO CRIATIVO — OBJETIVO DA CAMPANHA');
    expect(prompt).not.toContain('CAMINHO OCULTO DO OBJETIVO');
    expect(prompt.length).toBeLessThanOrEqual(30000);
  });

  test('abertura não marca marco nem conclusão do objetivo', () => {
    expect(OBJETIVO_TURNOS_ATE_OPORTUNIDADE).toBeGreaterThan(
      OBJETIVO_MIN_TURNOS_POR_ETAPA,
    );
  });
});
