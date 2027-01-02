import { NativeModules } from 'react-native';

/**
 * No Android com o serviço de progresso nativo, a chamada remota usa
 * XMLHttpRequest direto: o `fetch` do React Native conclui via setTimeout(0)
 * dentro do onload, e os timers do RN ficam pausados quando o app vai para
 * segundo plano. O XHR resolve no próprio callback nativo, sem depender de
 * timer, então a cena conclui e a notificação de história pronta é disparada
 * mesmo com o app minimizado. Em testes/outras plataformas usa `fetch`.
 */

function cabecalho(xhr, nome) {
  const alvo = String(nome || '').toLowerCase();
  const bruto = String(xhr.getAllResponseHeaders?.() || '');
  for (const linha of bruto.split(/\r?\n/)) {
    const separador = linha.indexOf(':');
    if (
      separador > 0 &&
      linha.slice(0, separador).trim().toLowerCase() === alvo
    ) {
      return linha.slice(separador + 1).trim();
    }
  }
  return null;
}

function respostaDoXhr(xhr, url) {
  const texto = typeof xhr.responseText === 'string' ? xhr.responseText : '';
  const status = Number(xhr.status) || 0;
  return {
    ok: status >= 200 && status < 300,
    status,
    url,
    headers: {
      get: nome => cabecalho(xhr, nome),
    },
    text: async () => texto,
    json: async () => JSON.parse(texto),
  };
}

function requisicaoXhr(
  url,
  { method = 'GET', headers = {}, body, signal } = {},
) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let encerrada = false;
    const falhar = erro => {
      if (encerrada) {
        return;
      }
      encerrada = true;
      reject(erro);
    };
    const abortar = () => {
      const erro = new Error('Aborted');
      erro.name = 'AbortError';
      try {
        xhr.abort();
      } catch {
        // Ignora.
      }
      falhar(erro);
    };

    xhr.open(method, url, true);
    Object.entries(headers).forEach(([nome, valor]) => {
      try {
        xhr.setRequestHeader(nome, valor);
      } catch {
        // Cabeçalho recusado pelo XHR.
      }
    });
    xhr.onload = () => {
      if (encerrada) {
        return;
      }
      encerrada = true;
      resolve(respostaDoXhr(xhr, url));
    };
    xhr.onerror = () => falhar(new TypeError('Network request failed'));
    xhr.ontimeout = () => falhar(new TypeError('Network request timed out'));
    xhr.onabort = () => {
      const erro = new Error('Aborted');
      erro.name = 'AbortError';
      falhar(erro);
    };
    if (signal) {
      if (signal.aborted) {
        abortar();
        return;
      }
      if (typeof signal.addEventListener === 'function') {
        signal.addEventListener('abort', abortar);
      }
    }
    try {
      xhr.send(body ?? null);
    } catch (erro) {
      falhar(erro);
    }
  });
}

export function requisicaoRede(url, opcoes = {}) {
  if (NativeModules.ProgressoStory && typeof XMLHttpRequest === 'function') {
    return requisicaoXhr(url, opcoes);
  }
  return fetch(url, opcoes);
}
