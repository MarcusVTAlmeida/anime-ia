import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  acessoRapidoAtivo,
  ativarAcessoRapido,
  desativarAcessoRapido,
} from '../src/services/acessoRapido';
import { lerTelemetria, registrarEvento } from '../src/services/telemetria';

beforeEach(async () => {
  await AsyncStorage.clear();
});

test('acesso rápido pode ser ativado e desativado', async () => {
  expect(await acessoRapidoAtivo()).toBe(false);
  await ativarAcessoRapido();
  expect(await acessoRapidoAtivo()).toBe(true);
  await desativarAcessoRapido();
  expect(await acessoRapidoAtivo()).toBe(false);
});

test('telemetria conta eventos e guarda os últimos registros', async () => {
  registrarEvento('app_open');
  registrarEvento('turn_completed', { turno: 1 });

  const dados = await lerTelemetria();

  expect(dados.contadores.app_open).toBe(1);
  expect(dados.contadores.turn_completed).toBe(1);
  expect(dados.eventos).toHaveLength(2);
  expect(dados.eventos[1]).toMatchObject({
    nome: 'turn_completed',
    turno: 1,
  });
});
