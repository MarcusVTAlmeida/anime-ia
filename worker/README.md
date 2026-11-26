# Proxy de IA — Cloudflare Worker

Este Worker mantém a chave do provedor de IA fora do APK. O app envia o ID
token do Firebase no header `Authorization` e o Worker valida esse token antes
de chamar o OpenCode Go.

## O que ele faz

- Aceita apenas `POST`.
- Valida `Authorization: Bearer <idToken do Firebase>` em
  `accounts:lookup` usando `FIREBASE_API_KEY`.
- Rejeita token ausente/inválido com `401`.
- Limita o corpo a 128 KB e o prompt a 32.000 caracteres (ajustável com
  `MAX_PROMPT_CHARS`).
- Chama `${OPENCODE_BASE_URL}/chat/completions`.
- Usa `OPENCODE_MODEL` como modelo.
- Devolve o JSON recebido do provedor.
- Responde CORS básico para o app.

## Pré-requisitos

- Conta Cloudflare.
- Projeto Firebase com Authentication habilitado.
- Chave de API do provedor OpenCode Go.
- Node.js 18+ para instalar o Wrangler.

## Deploy

No diretório raiz do projeto:

```bash
npm install -g wrangler
wrangler login
wrangler deploy worker/index.js \
  --name anime-ia-ai-proxy \
  --compatibility-date 2026-11-26
```

O comando acima publica o Worker e mostra a URL pública. Copie essa URL para
`src/ai/config.json`:

```json
{
  "modo": "remoto",
  "proxyUrl": "https://anime-ia-ai-proxy.SEU-SUBDOMINIO.workers.dev",
  "timeoutMs": 30000
}
```

Não coloque a chave do provedor no `config.json` nem no app.

## Secrets necessários

Cadastre os secrets no Worker (nunca no repositório):

```bash
wrangler secret put FIREBASE_API_KEY --name anime-ia-ai-proxy
wrangler secret put OPENCODE_API_KEY --name anime-ia-ai-proxy
```

- `FIREBASE_API_KEY`: Web API key do projeto Firebase, usada somente para
  validar o ID token via `accounts:lookup`.
- `OPENCODE_API_KEY`: chave do provedor OpenCode Go.

Opcionalmente, configure o modelo e a URL base:

```bash
wrangler secret put OPENCODE_MODEL --name anime-ia-ai-proxy
wrangler secret put OPENCODE_BASE_URL --name anime-ia-ai-proxy
wrangler secret put MAX_PROMPT_CHARS --name anime-ia-ai-proxy
```

Valores padrão:

- `OPENCODE_MODEL`: `hy4-flash-free`
- `OPENCODE_BASE_URL`: `https://opencode.ai/inference/go/openai/v1`
- `MAX_PROMPT_CHARS`: `32000`

## Teste rápido

Com um ID token válido do Firebase e a URL do Worker:

```bash
curl -X POST "$PROXY_URL" \
  -H "Authorization: Bearer $FIREBASE_ID_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "messages": [
      {
        "role": "system",
        "content": "Responda somente com um objeto JSON válido."
      },
      {
        "role": "user",
        "content": "Responda com {\"narrativa\":\"teste\"}."
      }
    ]
  }'
```

Se o token estiver errado, a resposta deve ser `401`. Se estiver correto, o
Worker devolve o JSON do provedor.

## Segurança

- A chave do OpenCode Go fica somente no secret do Worker.
- O app não embute chave de IA.
- O Worker valida o ID token do Firebase antes de gastar chamadas.
- O corpo e o prompt têm limite de tamanho.
- Para produção, considere restringir o CORS para o domínio do app, adicionar
  rate limit por UID e ativar Firebase App Check.
