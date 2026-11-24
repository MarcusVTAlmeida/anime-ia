export const TEMA_BASE = {
  primaria: '#0B4F6C',
  secundaria: '#1B7F9E',
  destaque: '#D1493F',
  fundo: '#F7F2E7',
  superficie: '#FFFFFF',
  texto: '#1C2B33',
  textoSecundario: '#5B6B73',
  borda: '#E2D9C8',
  vida: '#C4443B',
  sucesso: '#2E7D5B',
  aviso: '#B7791F',
};

export const ESPACO = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const RAIO = {
  sm: 8,
  md: 14,
  lg: 20,
  pilula: 999,
};

export const FONTE = {
  pequena: 12,
  corpo: 15,
  media: 17,
  titulo: 22,
  grande: 30,
  heroi: 40,
};

export function obterTema(universo) {
  return { ...TEMA_BASE, ...(universo?.config?.tema || {}) };
}

export function comAlfa(hex, alfa = 0.12) {
  if (typeof hex !== 'string' || !hex.startsWith('#')) {
    return `rgba(11, 79, 108, ${alfa})`;
  }

  let cor = hex.slice(1);
  if (cor.length === 3) {
    cor = cor
      .split('')
      .map(caractere => caractere + caractere)
      .join('');
  }

  if (cor.length !== 6) {
    return `rgba(11, 79, 108, ${alfa})`;
  }

  const r = parseInt(cor.slice(0, 2), 16);
  const g = parseInt(cor.slice(2, 4), 16);
  const b = parseInt(cor.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alfa})`;
}
