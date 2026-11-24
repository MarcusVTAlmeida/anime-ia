import { gerarTurno } from '../src/ai/aiClient';
import { registrarTurno } from '../src/ai/memory';
import { montarPrompt } from '../src/ai/promptBuilder';
import {
  aplicarMudancas,
  atualizarCampanha,
  criarCampanha,
  criarPersonagem,
} from '../src/engine/estado';
import {
  carregarCampanha,
  carregarPersonagem,
  salvarCampanha,
  salvarPersonagem,
} from '../src/services/gameStorage';
import { getUniverso } from '../src/universes';

const universo = getUniverso('onepiece');

test('fluxo completo de um turno: ação, IA, validação e persistência', async () => {
  const personagem = criarPersonagem(
    {
      nome: 'Tomas Vento-Oco',
      estiloLutaId: 'couraca-de-coral',
      atributos: {
        forca: 4,
        agilidade: 4,
        resistencia: 6,
        percepcao: 5,
        carisma: 6,
      },
    },
    universo,
  );
  const campanha = criarCampanha({ universo, personagem });
  const acao = 'Examinar o sino do porto e ouvir a melodia de Bento.';

  await salvarPersonagem(personagem);
  await salvarCampanha(campanha);

  const prompt = montarPrompt({
    universo,
    personagem,
    memoria: campanha.memoria,
    acao,
    localAtual: campanha.localAtual,
    missoes: campanha.missoes,
  });

  const resposta = await gerarTurno({
    prompt,
    universoId: 'onepiece',
    limites: universo.config.limites,
    contexto: {
      universo,
      personagem,
      memoria: campanha.memoria,
      acao,
      localAtual: campanha.localAtual,
    },
  });

  const aplicado = aplicarMudancas(personagem, resposta.mudancas, universo);
  const memoria = registrarTurno(campanha.memoria, {
    acao,
    narrativa: resposta.narrativa,
  });
  const atualizada = atualizarCampanha(
    campanha,
    {
      narrativaAtual: resposta.narrativa,
      escolhasAtuais: resposta.escolhas,
      memoria,
    },
    universo,
  );

  expect(aplicado.valido).toBe(true);
  expect(atualizada.valido).toBe(true);

  await salvarPersonagem(aplicado.personagem);
  await salvarCampanha(atualizada.campanha);

  const personagemSalvo = await carregarPersonagem(personagem.id);
  const campanhaSalva = await carregarCampanha(personagem.id);

  expect(personagemSalvo.vida).toBe(aplicado.personagem.vida);
  expect(campanhaSalva.narrativaAtual).toBe(resposta.narrativa);
  expect(campanhaSalva.memoria.totalTurnos).toBe(1);
  expect(campanhaSalva.memoria.turnos).toHaveLength(1);
  expect(campanhaSalva.escolhasAtuais.length).toBeGreaterThan(0);
});
