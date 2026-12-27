export const TEMA_BASE = {
  primaria: '#0B3C56',
  secundaria: '#1D8FA8',
  destaque: '#D24A3B',
  fundo: '#F6F1E6',
  superficie: '#FFFDF8',
  superficieAlt: '#EFE7D8',
  texto: '#14242D',
  textoSecundario: '#4F6069',
  borda: '#E4D9C6',
  vida: '#C8453C',
  sucesso: '#2F8A62',
  aviso: '#B8791A',
  dourado: '#C9A227',
  sombra: '#0A2A3A',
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
  sm: 10,
  md: 14,
  lg: 20,
  xl: 26,
  pilula: 999,
};

export const FONTE = {
  micro: 10,
  pequena: 12,
  corpo: 15,
  media: 17,
  titulo: 22,
  grande: 30,
  heroi: 40,
};

/** Sombra suave e consistente; usa a cor de sombra do tema (claro/escuro/leitura). */
export function elevacao(tema, nivel = 'cartao') {
  const cor = tema?.sombra || '#0A2A3A';
  if (nivel === 'alto') {
    return {
      shadowColor: cor,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.18,
      shadowRadius: 20,
      elevation: 8,
    };
  }
  return {
    shadowColor: cor,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  };
}

let aparenciaAtual = { modo: 'claro', escalaFonte: 1 };
const ouvintesAparencia = new Set();

export function obterAparenciaAtual() {
  return { ...aparenciaAtual };
}

export function definirAparenciaLocal(preferencias = {}) {
  aparenciaAtual = { ...aparenciaAtual, ...preferencias };
  ouvintesAparencia.forEach(ouvinte => {
    try {
      ouvinte(aparenciaAtual);
    } catch {
      // Ouvinte inválido não bloqueia o tema.
    }
  });
}

export function assinarAparencia(ouvinte) {
  ouvintesAparencia.add(ouvinte);
  return () => ouvintesAparencia.delete(ouvinte);
}

export function escalaFonteAtual() {
  return Number(aparenciaAtual.escalaFonte) || 1;
}

const TEMAS_APARENCIA = {
  escuro: {
    fundo: '#08131B',
    superficie: '#12222E',
    superficieAlt: '#1A2E3C',
    texto: '#F2F6F8',
    textoSecundario: '#A7B7C2',
    borda: '#243847',
    primaria: '#14607F',
    secundaria: '#2AA3BD',
    destaque: '#E0604F',
    dourado: '#E3B341',
    vida: '#E05A50',
    sucesso: '#49B07F',
    aviso: '#E0A23A',
    sombra: '#000000',
    acento: '#5DB8D6',
  },
  leitura: {
    fundo: '#EFE4CC',
    superficie: '#FBF3DF',
    superficieAlt: '#F3E7CF',
    texto: '#2B2419',
    textoSecundario: '#5F5240',
    borda: '#D9C7A5',
    primaria: '#3E5C6B',
    secundaria: '#6C8C8F',
    destaque: '#B65A3C',
    dourado: '#A67C1A',
    vida: '#B34A3D',
    sucesso: '#4C7A57',
    aviso: '#A86A1F',
    sombra: '#3B2F1F',
    acento: '#33566B',
  },
};

/**
 * `primaria` é a cor de superfícies sólidas (heróis e botões cheios);
 * `acento` é a cor de textos, ícones e contornos interativos sobre o fundo —
 * no tema escuro ele é mais claro para manter contraste de leitura.
 */
export function obterTema(universo) {
  const base = { ...TEMA_BASE, ...(universo?.config?.tema || {}) };
  const modo = aparenciaAtual.modo;
  if (modo === 'escuro' || modo === 'leitura') {
    const temaModo = { ...base, ...TEMAS_APARENCIA[modo] };
    return { ...temaModo, acento: temaModo.acento || temaModo.primaria };
  }
  return { ...base, acento: base.primaria };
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
