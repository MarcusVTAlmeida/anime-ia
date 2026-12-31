/**
 * Climas da trilha adaptativa. O Worker usa as mesmas chaves para buscar
 * faixas CC0/CC-BY da Openverse; aqui ficam só as regras de cena.
 */
export const HUMORES_TRILHA = [
  'leitura',
  'tensao',
  'terror',
  'combate',
  'vitoria',
  'epilogo',
];

const RE_TERROR =
  /\b(terror|aterroriz\w*|pavor|assombr\w*|maldic\w*|monstro\w*|criatura\w*|pesadelo\w*|fantasma\w*|espirito\w*|demonio\w*|abismo\w*|horror|creepy|haunted|nightmare|curse|demon|ghost|monster|miedo|pesadilla)\b/;
const RE_TENSAO =
  /\b(tensao|perigo\w*|ameaca\w*|armadilha\w*|persegui\w*|emboscada\w*|ultimato\w*|confronto\w*|suspeita\w*|segredo\w*|revelacao|climax|urgente\w*|alerta\w*|ferido\w*|sangue|sangrando|danger\w*|threat\w*|trap\w*|chase\w*|warning|peligro\w*|amenaza\w*|trampa\w*)\b/;

function semAcento(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function normalizarHumorTrilha(valor) {
  const chave = String(valor || '')
    .trim()
    .toLowerCase();
  return HUMORES_TRILHA.includes(chave) ? chave : 'leitura';
}

/**
 * Escolhe o clima da trilha a partir do estado real da cena:
 * epílogo/morte > combate > terror > tensão (vida baixa ou palavras de
 * perigo) > leitura.
 */
export function humorDaCena({
  campanha,
  mundo,
  personagem,
  mortePendente = false,
} = {}) {
  if (campanha?.epilogo || mortePendente) {
    return 'epilogo';
  }
  if (mundo?.combate?.ativo) {
    return 'combate';
  }

  const narrativa = String(campanha?.narrativaAtual || '');
  const eventos = Array.isArray(mundo?.eventos) ? mundo.eventos : [];
  const ultimo = eventos.length ? eventos[eventos.length - 1] : null;
  const texto = semAcento(
    `${narrativa} ${ultimo?.resumo || ''} ${ultimo?.tipo || ''}`,
  );

  if (RE_TERROR.test(texto)) {
    return 'terror';
  }

  const vida = Number(personagem?.vida);
  const vidaMaxima = Number(personagem?.vidaMaxima);
  const vidaBaixa =
    Number.isFinite(vida) &&
    Number.isFinite(vidaMaxima) &&
    vidaMaxima > 0 &&
    vida <= Math.ceil(vidaMaxima * 0.35);

  if (vidaBaixa || RE_TENSAO.test(texto)) {
    return 'tensao';
  }
  return 'leitura';
}
