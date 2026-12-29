import React from 'react';
import { KeyboardAvoidingView } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { HeaderHeightContext } from '@react-navigation/elements';
import useAlturaCabecalho from '../src/ui/useAlturaCabecalho';

function Sonda({ aoMedir }) {
  aoMedir(useAlturaCabecalho());
  return null;
}

test('a altura do cabeçalho usa o contexto do navegador e tem fallback seguro', async () => {
  let medida = null;
  await ReactTestRenderer.act(async () => {
    ReactTestRenderer.create(
      <SafeAreaProvider>
        <HeaderHeightContext.Provider value={92}>
          <Sonda aoMedir={valor => (medida = valor)} />
        </HeaderHeightContext.Provider>
      </SafeAreaProvider>,
    );
  });
  expect(medida).toBe(92);

  await ReactTestRenderer.act(async () => {
    ReactTestRenderer.create(
      <SafeAreaProvider>
        <Sonda aoMedir={valor => (medida = valor)} />
      </SafeAreaProvider>,
    );
  });
  expect(medida).toBeGreaterThan(0);
});
