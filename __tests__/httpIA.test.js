import { NativeModules } from 'react-native';
import { requisicaoRede } from '../src/ai/httpIA';

class XhrFalso {
  constructor() {
    this.headers = {};
    this.status = 0;
    this.responseText = '';
    XhrFalso.ultimo = this;
  }
  open(metodo, url, assincrono) {
    this.metodo = metodo;
    this.url = url;
    this.assincrono = assincrono;
  }
  setRequestHeader(nome, valor) {
    this.headers[nome] = valor;
  }
  send(corpo) {
    this.corpo = corpo;
    XhrFalso.enviado = true;
  }
  abort() {
    this.abortado = true;
    if (typeof this.onabort === 'function') {
      this.onabort();
    }
  }
  getAllResponseHeaders() {
    return 'content-type: application/json\r\nX-Anime-IA-Model: modelo-teste\r\n';
  }
  responder(status, corpo) {
    this.status = status;
    this.responseText = corpo;
    if (typeof this.onload === 'function') {
      this.onload();
    }
  }
  falharRede() {
    if (typeof this.onerror === 'function') {
      this.onerror();
    }
  }
}

beforeEach(() => {
  NativeModules.ProgressoStory = {};
  global.XMLHttpRequest = XhrFalso;
  global.fetch = jest.fn();
});

afterEach(() => {
  delete NativeModules.ProgressoStory;
  delete global.XMLHttpRequest;
  jest.restoreAllMocks();
});

test('usa XMLHttpRequest sem timers e resolve a resposta no onload', async () => {
  const promessa = requisicaoRede('https://proxy.exemplo/', {
    method: 'POST',
    headers: { Authorization: 'Bearer token' },
    body: '{"ok":true}',
  });
  const xhr = XhrFalso.ultimo;
  expect(xhr.metodo).toBe('POST');
  expect(xhr.url).toBe('https://proxy.exemplo/');
  expect(xhr.assincrono).toBe(true);
  expect(xhr.headers.Authorization).toBe('Bearer token');
  expect(xhr.corpo).toBe('{"ok":true}');
  expect(global.fetch).not.toHaveBeenCalled();

  xhr.responder(200, '{"choices":[{"message":{"content":"oi"}}]}');
  const resposta = await promessa;
  expect(resposta.ok).toBe(true);
  expect(resposta.status).toBe(200);
  expect(resposta.headers.get('x-anime-ia-model')).toBe('modelo-teste');
  await expect(resposta.json()).resolves.toEqual({
    choices: [{ message: { content: 'oi' } }],
  });
});

test('propaga erro de rede e status de erro', async () => {
  const erro = requisicaoRede('https://proxy.exemplo/', { method: 'POST' });
  XhrFalso.ultimo.falharRede();
  await expect(erro).rejects.toThrow('Network request failed');

  const http = requisicaoRede('https://proxy.exemplo/', { method: 'POST' });
  XhrFalso.ultimo.responder(503, '{"error":"indisponivel"}');
  const resposta = await http;
  expect(resposta.ok).toBe(false);
  expect(resposta.status).toBe(503);
});

test('aborta o XHR quando o sinal é abortado', async () => {
  const controller = new AbortController();
  const promessa = requisicaoRede('https://proxy.exemplo/', {
    method: 'POST',
    signal: controller.signal,
  });
  controller.abort();
  await expect(promessa).rejects.toMatchObject({ name: 'AbortError' });
  expect(XhrFalso.ultimo.abortado).toBe(true);
});

test('sem o serviço nativo usa fetch normalmente', async () => {
  delete NativeModules.ProgressoStory;
  global.fetch.mockResolvedValue({ ok: true, status: 200 });
  const resposta = await requisicaoRede('https://proxy.exemplo/', {
    method: 'POST',
  });
  expect(global.fetch).toHaveBeenCalledWith(
    'https://proxy.exemplo/',
    expect.objectContaining({ method: 'POST' }),
  );
  expect(resposta.ok).toBe(true);
});
