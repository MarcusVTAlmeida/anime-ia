import AsyncStorage from '@react-native-async-storage/async-storage';
import { criarCampanha, criarPersonagem } from '../src/engine/estado';
import {
  aceitarTermosUgc,
  bloquearAutor,
  criarRegistroInicio,
  denunciarInicio,
  idsDenunciados,
  listarIniciosCompartilhados,
  publicarInicioCompartilhado,
  termosUgcAceitos,
  tituloDoInicio,
} from '../src/services/sharedStarts';
import { getUniverso } from '../src/universes';

const universo = getUniverso('onepiece');

function sessao() {
  const personagem = criarPersonagem(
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
    universo,
  );
  const campanha = criarCampanha({ universo, personagem });
  return { personagem, campanha };
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('inícios compartilhados', () => {
  test('o título usa o início, não as escolhas do jogador', () => {
    const { personagem, campanha } = sessao();
    campanha.historicoNarrativo = [
      {
        numero: 1,
        acao: 'Escolha secreta do jogador.',
        narrativa: 'Resposta da IA.',
        escolhas: [],
      },
    ];

    const registro = criarRegistroInicio({
      universo,
      personagem,
      campanha,
    });

    expect(registro).toBeTruthy();
    expect(registro.titulo).toContain(campanha.inicio.localNome);
    expect(JSON.stringify(registro)).not.toContain('Escolha secreta');
    expect(registro.inicio.escolhas.length).toBeGreaterThan(0);
    expect(registro.inicio.abertura.length).toBeGreaterThan(0);
    expect(registro.inicio.abertura).toBe(
      campanha.inicio.abertura.replace(/\s+/g, ' ').trim(),
    );
  });

  test('publica e lista o início localmente', async () => {
    const { personagem, campanha } = sessao();
    const registro = criarRegistroInicio({
      universo,
      personagem,
      campanha,
    });

    const publicado = await publicarInicioCompartilhado(registro);
    expect(publicado.ok).toBe(true);

    const lista = await listarIniciosCompartilhados('onepiece');
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({
      id: registro.id,
      titulo: tituloDoInicio(campanha.inicio),
    });
  });

  test('denúncia local marca o início como oculto', async () => {
    const { personagem, campanha } = sessao();
    const registro = criarRegistroInicio({
      universo,
      personagem,
      campanha,
    });

    await publicarInicioCompartilhado(registro);
    const resultado = await denunciarInicio({
      registro,
      motivo: 'Spam ou golpe',
    });

    expect(resultado.ok).toBe(true);
    const ocultos = await idsDenunciados();
    expect(ocultos.has(registro.id)).toBe(true);
  });
});

test('bloquear autor oculta os inícios dele e termos de UGC ficam salvos', async () => {
  await AsyncStorage.setItem(
    '@anime-ia/inicios-compartilhados',
    JSON.stringify([
      {
        id: 'a',
        ownerId: 'autor-1',
        universoId: 'onepiece',
        titulo: 'Início bloqueado',
        inicio: { abertura: 'A' },
        criadoEm: '2026-12-27T10:00:00.000Z',
      },
      {
        id: 'b',
        ownerId: 'autor-2',
        universoId: 'onepiece',
        titulo: 'Início visível',
        inicio: { abertura: 'B' },
        criadoEm: '2026-12-27T11:00:00.000Z',
      },
    ]),
  );

  expect(await bloquearAutor('autor-1')).toBe(true);
  const lista = await listarIniciosCompartilhados('onepiece');
  expect(lista.map(item => item.id)).toEqual(['b']);

  expect(await termosUgcAceitos()).toBe(false);
  await aceitarTermosUgc();
  expect(await termosUgcAceitos()).toBe(true);
});
