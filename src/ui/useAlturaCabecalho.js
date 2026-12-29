import { useContext } from 'react';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HeaderHeightContext } from '@react-navigation/elements';

/**
 * Altura do cabeçalho acima da tela (inclui a barra de status), usada como
 * keyboardVerticalOffset. Em navegadores com cabeçalho nativo (native-stack)
 * o contexto não é fornecido; nesse caso usa a altura padrão + área segura.
 */
export default function useAlturaCabecalho() {
  const altura = useContext(HeaderHeightContext);
  const insets = useSafeAreaInsets();
  if (typeof altura === 'number' && Number.isFinite(altura) && altura > 0) {
    return altura;
  }
  const topo = Number(insets?.top) || 0;
  return topo + (Platform.OS === 'ios' ? 44 : 64);
}
