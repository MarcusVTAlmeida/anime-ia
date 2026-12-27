import { aplicarPoderesIniciais, criarPersonagem } from '../src/engine/estado';
import { obterTermosUniverso } from '../src/universes/termos';
import { getUniverso } from '../src/universes';
import { traduzir } from '../src/i18n';

const onepiece = getUniverso('onepiece');

const ATRIBUTOS = {
  forca: 5,
  agilidade: 5,
  resistencia: 5,
  percepcao: 5,
  carisma: 5,
};

function criar(estiloLutaId) {
  return criarPersonagem(
    { nome: 'Rina', estiloLutaId, atributos: ATRIBUTOS },
    onepiece,
  );
}

test('termos do universo One Piece continuam temáticos dentro do escopo', () => {
  const termos = obterTermosUniverso(onepiece);
  expect(termos).toMatchObject({
    fruta: 'Fruta',
    frutaLongo: 'Akuma no Mi',
    haki: 'Haki',
    moeda: 'Belly',
    unidadeRecompensa: 'Berries',
    grupo: 'tripulação',
  });
});

test('universo genérico usa termos neutros de anime', () => {
  const termos = obterTermosUniverso({ config: {} });
  expect(termos).toMatchObject({
    fruta: 'Poder',
    frutaLongo: 'Poder',
    haki: 'Habilidade',
    moeda: 'moedas',
    unidadeRecompensa: 'moedas',
    grupo: 'grupo',
    inimigoPadrao: 'Inimigo sem nome',
  });
  const valores = [
    termos.fruta,
    termos.frutaLongo,
    termos.haki,
    termos.moeda,
    termos.unidadeRecompensa,
    termos.grupo,
    termos.inimigoPadrao,
    ...Object.values(termos.hakiTipos),
  ].join(' ');
  expect(valores).not.toMatch(/One Piece|Akuma|Haki|Belly/i);
});

test('textos genéricos do app não citam termos exclusivos de One Piece', () => {
  const chaves = [
    'home.title',
    'home.brandSub',
    'home.step1t',
    'home.step1s',
    'onboarding.1t',
    'onboarding.1x',
    'config.helpText',
    'sobre.desc',
    'sobre.fanText',
    'relacoes.title',
    'relacoes.crew',
  ];
  const proibidos = /One Piece|Akuma|Haki|Belly|Berries|Luffy|Corsário|pirata/i;

  for (const idioma of ['pt', 'en', 'es']) {
    for (const chave of chaves) {
      const texto = traduzir(idioma, chave);
      expect(`${idioma}:${chave}:${texto}`).not.toMatch(proibidos);
    }
  }
});

test('cada estilo começa com um kit próprio, sem trios fixos repetidos', () => {
  const estilos = onepiece.config.estilosDeLuta.map(item => item.id);
  const personagens = estilos.map(criar);

  personagens.forEach((personagem, indice) => {
    const estilo = onepiece.config.estilosDeLuta[indice];
    expect(personagem.inventario).toContain(estilo.armaInicial);
    // arma do estilo + 3 itens do kit
    expect(personagem.inventario).toHaveLength(4);
  });

  const kits = personagens.map(personagem =>
    [...personagem.inventario].sort().join('|'),
  );
  expect(new Set(kits).size).toBe(estilos.length);

  // nenhum item aparece em todos os estilos (antes o trio era sempre o mesmo)
  const contagem = new Map();
  personagens.forEach(personagem => {
    new Set(personagem.inventario).forEach(item => {
      if (!estilos.some(e => e === item)) {
        contagem.set(item, (contagem.get(item) || 0) + 1);
      }
    });
  });
  for (const total of contagem.values()) {
    expect(total).toBeLessThan(estilos.length);
  }
});

test('arma de nascimento não duplica item do kit e é adicionada quando diferente', () => {
  const lamina = criar('lamina-de-mare');
  const mesmaArma = aplicarPoderesIniciais(
    lamina,
    { arma: 'Sabre de treino' },
    onepiece,
  );
  expect(mesmaArma.alterado).toBe(false);
  expect(
    mesmaArma.personagem.inventario.filter(
      item => item.toLowerCase() === 'sabre de treino',
    ),
  ).toHaveLength(1);

  const outraArma = aplicarPoderesIniciais(
    lamina,
    { arma: 'Katana sem bainha' },
    onepiece,
  );
  expect(outraArma.alterado).toBe(true);
  expect(outraArma.personagem.inventario).toContain('Katana sem bainha');
});

test('universo sem inventarioPorEstilo usa o inventarioInicial genérico', () => {
  const universoGenerico = {
    config: {
      ...onepiece.config,
      id: 'generico',
      nome: 'Genérico',
      criacao: {
        ...onepiece.config.criacao,
        inventarioInicial: ['Cantil de água'],
        inventarioPorEstilo: undefined,
      },
    },
  };
  const personagem = criarPersonagem(
    { nome: 'Rina', estiloLutaId: 'lamina-de-mare', atributos: ATRIBUTOS },
    universoGenerico,
  );
  expect(personagem.inventario).toEqual(['Sabre de treino', 'Cantil de água']);
});
