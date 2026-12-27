/**
 * Utilidades de exibição dos poderes do jogador.
 * Ficam fora das telas para manter ficha e compartilhamento consistentes.
 */

const PADRAO_ARMA =
  /(sabre|katana|espada|florete|cutelo|rapieira|lâmina|lamina|lança|lanca|maça|maca|martelo|machado|bastão|bastao|chicote|manoplas|tridente|pistola|foice|arma)/i;

export const ROTULOS_HAKI = [
  { chave: 'observacao', nome: 'Observação' },
  { chave: 'armamento', nome: 'Armamento' },
  { chave: 'rei', nome: 'Rei' },
];

export function ehArma(item) {
  return PADRAO_ARMA.test(String(item || ''));
}

export function armasDoInventario(inventario) {
  return (Array.isArray(inventario) ? inventario : []).filter(ehArma);
}

export function nomeDoNivelHaki(nivel, knowledge) {
  const numero = Math.max(0, Number(nivel) || 0);
  if (numero <= 0) {
    return 'Nenhum';
  }
  const niveis = knowledge?.niveisDeHaki || [];
  return niveis.find(item => item.nivel === numero)?.nome || `Nível ${numero}`;
}

export function descreverHaki(haki, knowledge, rotulos = null) {
  const mapa = rotulos || {};
  const partes = ROTULOS_HAKI.filter(
    tipo => Number(haki?.[tipo.chave]) > 0,
  ).map(
    tipo =>
      `${mapa[tipo.chave] || tipo.nome}: ${nomeDoNivelHaki(
        haki[tipo.chave],
        knowledge,
      )}`,
  );

  return partes.length ? partes.join(' · ') : 'Nenhum';
}

export function rotulosDeHaki(termos) {
  if (!termos?.hakiTipos) {
    return ROTULOS_HAKI;
  }
  return ROTULOS_HAKI.map(tipo => ({
    ...tipo,
    nome: termos.hakiTipos[tipo.chave] || tipo.nome,
  }));
}

export function classificarArma(item) {
  const texto = String(item || '');
  if (/de nome/i.test(texto)) {
    return { rotulo: 'Lendária', nivel: 3 };
  }
  if (
    /(aço|a[çc]o|ferro|oficial|abordagem|convés|conves|caça|caca|rapieira|katana)/i.test(
      texto,
    )
  ) {
    return { rotulo: 'Reforçada', nivel: 2 };
  }
  return { rotulo: 'Simples', nivel: 1 };
}

export function formatarNumero(valor) {
  const numero = Math.round(Number(valor) || 0);
  return String(numero).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export const formatarBerries = formatarNumero;
