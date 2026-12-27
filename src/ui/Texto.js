import React from 'react';
import { StyleSheet, Text as RNText } from 'react-native';
import { escalaFonteAtual } from './tema';
import { traduzirLivre, useIdioma } from '../i18n';

function traduzirNo(idioma, no) {
  if (typeof no === 'string') {
    return traduzirLivre(idioma, no);
  }
  if (Array.isArray(no)) {
    return no.map(item => traduzirNo(idioma, item));
  }
  return no;
}

/**
 * Texto padrão do app: aplica escala de fonte das configurações e traduz
 * frases conhecidas das telas internas quando o idioma não é português.
 */
export default function Texto({ children, style, ...props }) {
  const { idioma } = useIdioma();
  const escala = escalaFonteAtual();
  const plano = StyleSheet.flatten(style) || {};
  const ajuste =
    escala !== 1 && typeof plano.fontSize === 'number'
      ? { fontSize: plano.fontSize * escala }
      : null;

  const conteudo =
    idioma === 'pt'
      ? children
      : React.Children.map(children, filho => traduzirNo(idioma, filho));

  return (
    <RNText {...props} style={ajuste ? [style, ajuste] : style}>
      {conteudo}
    </RNText>
  );
}
