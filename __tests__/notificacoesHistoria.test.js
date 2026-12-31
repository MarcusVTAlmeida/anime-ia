import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee from '@notifee/react-native';
import {
  appEmSegundoPlano,
  cancelarNotificacaoHistoria,
  notificarHistoriaPronta,
} from '../src/services/notificacoesHistoria';
import { definirNotificacoesSistemaAtivas } from '../src/services/notificacoesSistema';

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  notifee.getNotificationSettings.mockResolvedValue({ authorizationStatus: 1 });
});

test('appEmSegundoPlano só é verdadeiro fora do estado ativo', () => {
  expect(appEmSegundoPlano('active')).toBe(false);
  expect(appEmSegundoPlano('background')).toBe(true);
  expect(appEmSegundoPlano('inactive')).toBe(true);
  expect(appEmSegundoPlano(undefined)).toBe(false);
});

test('notifica com nome e mensagens sempre diferentes entre avisos seguidos', async () => {
  const titulos = [];
  for (let i = 0; i < 3; i += 1) {
    const ok = await notificarHistoriaPronta({
      tipo: 'turno',
      nome: 'Rina',
      idioma: 'pt',
    });
    expect(ok).toBe(true);
  }
  expect(notifee.createChannel).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'historia', importance: 4 }),
  );
  expect(notifee.displayNotification).toHaveBeenCalledTimes(3);
  notifee.displayNotification.mock.calls.forEach(([aviso]) => {
    expect(aviso.id).toBe('historia-pronta');
    expect(aviso.body).toContain('Rina');
    expect(aviso.android.channelId).toBe('historia');
    expect(aviso.android.pressAction).toEqual({ id: 'default' });
    titulos.push(aviso.title);
  });
  expect(new Set(titulos).size).toBe(3);
});

test('respeita o interruptor de notificações do sistema desligado', async () => {
  await definirNotificacoesSistemaAtivas(false);
  const ok = await notificarHistoriaPronta({ tipo: 'abertura', nome: 'Rina' });
  expect(ok).toBe(false);
  expect(notifee.displayNotification).not.toHaveBeenCalled();
});

test('não notifica sem permissão do sistema', async () => {
  notifee.getNotificationSettings.mockResolvedValueOnce({
    authorizationStatus: 0,
  });
  const ok = await notificarHistoriaPronta({ tipo: 'turno', nome: 'Rina' });
  expect(ok).toBe(false);
  expect(notifee.displayNotification).not.toHaveBeenCalled();
});

test('cancelar remove o aviso de história pronta', async () => {
  await cancelarNotificacaoHistoria();
  expect(notifee.cancelNotification).toHaveBeenCalledWith('historia-pronta');
});
