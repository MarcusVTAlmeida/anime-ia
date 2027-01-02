import { NativeModules } from 'react-native';

test('inicia e encerra o serviço de progresso com os textos do idioma', () => {
  const nativo = { iniciar: jest.fn(), parar: jest.fn() };
  NativeModules.ProgressoStory = nativo;
  try {
    jest.isolateModules(() => {
      const {
        iniciarProgressoHistoria,
        pararProgressoHistoria,
      } = require('../src/services/progressoHistoria');
      iniciarProgressoHistoria({ tipo: 'abertura', idioma: 'pt' });
      expect(nativo.iniciar).toHaveBeenCalledWith(
        'Preparando o prólogo',
        'A primeira cena está sendo tecida.',
      );
      iniciarProgressoHistoria({ tipo: 'turno', idioma: 'en' });
      expect(nativo.iniciar).toHaveBeenLastCalledWith(
        'Weaving the next scene',
        'The story continues in a moment.',
      );
      pararProgressoHistoria();
      expect(nativo.parar).toHaveBeenCalledTimes(1);
    });
  } finally {
    delete NativeModules.ProgressoStory;
  }
});

test('vira no-op quando o módulo nativo não existe', () => {
  delete NativeModules.ProgressoStory;
  jest.isolateModules(() => {
    const {
      iniciarProgressoHistoria,
      pararProgressoHistoria,
    } = require('../src/services/progressoHistoria');
    expect(() => {
      iniciarProgressoHistoria();
      pararProgressoHistoria();
    }).not.toThrow();
  });
});
