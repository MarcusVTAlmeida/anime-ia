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
- Tenta primeiro todos os modelos pagos do Go, na ordem de custo-benefício.
- Se nenhum pago responder, tenta os gratuitos do melhor para o pior.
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

Opcionalmente, configure a URL base e o limite de prompt:

```bash
wrangler secret put OPENCODE_BASE_URL --name anime-ia-ai-proxy
wrangler secret put MAX_PROMPT_CHARS --name anime-ia-ai-proxy
```

## Fila adaptativa global (recomendado)

Sem binding de KV, o Worker aprende a saúde dos modelos apenas dentro de cada
isolate. Para a fila ser compartilhada entre todos os usuários, crie um
namespace KV e adicione o binding `MODEL_HEALTH`:

```bash
wrangler kv namespace create MODEL_HEALTH
```

Copie o `id` retornado e adicione ao `wrangler.toml` do Worker:

```toml
[[kv_namespaces]]
binding = "MODEL_HEALTH"
id = "ID_DO_NAMESPACE"
```

Depois faça o deploy com o mesmo nome do seu Worker (no seu caso,
`anime-ia-proxy`):

```bash
wrangler deploy worker/index.js --name anime-ia-proxy --compatibility-date 2026-11-26
```

A fila guarda ordem, falhas, lentidões e rebaixamento. Um modelo que falha 2
vezes seguidas ou fica lento 3 vezes vai para o fim da fila; ele só volta a ser
tentado quando todos os modelos à frente falharem. Quando volta a responder,
sobe uma posição por sucesso. Se o pago principal demorar 15s, um free começa
em paralelo, mas só assume a resposta aos 20s se o pago ainda não tiver
respondido. Se o free falhar, os próximos frees são tentados antes de voltar ao
segundo pago.

O app consulta `GET /status` para mostrar o modelo principal e o cronômetro
local. A resposta final inclui os headers `X-Anime-IA-Model` e
`X-Anime-IA-Origem`, usados para mostrar qual modelo realmente respondeu.

A ordem inicial é definida no código e passa a ser ajustada pela fila
adaptativa. O Worker percorre a lista dentro de um orçamento total de 28
segundos, com até 24 segundos para o modelo principal e hedge de free. Cada falha de modelo é registrada no log do
Worker com modelo, status, motivo e duração (sem expor prompt ou token).
Não é seguro usar 30 segundos por modelo: validação, fallback e resposta
podem ultrapassar o limite de execução da Cloudflare.

### Ordem dos pagos

1. `deepseek-v4.1-flash`
2. `mimo-v2.6-flash`
3. `glm-5.3-flash`
4. `qwen3.8-flash`
5. `gpt-6-luna`
6. `claude-haiku-5-5`
7. `minimax-m3.1-flash`
8. `hy3`
9. `minimax-m3`
10. `glm-5.3`
11. `qwen3.7-plus`
12. `hy4`
13. `gpt-5.6-luna`
14. `mimo-v2.6-pro`
15. `deepseek-v4-pro`
16. `kimi-k2.7-code`
17. `hy4-preview`
18. `qwen3.8-max`
19. `gemini-4-argon`
20. `qwen4-max`
21. `grok-4.7`
22. `step-5-preview`
23. `kimi-k3.1-pro`
24. `kimi-k3`
25. `longcat-2.5`
26. `muse-spark-1.3-contributor`
27. `muse-spark-1.2-contributor`

### Ordem dos gratuitos

1. `hungerg-free`
2. `hy4-flash-free`
3. `beam-free`
4. `iceman-contributor-free`

Outros valores:

- `OPENCODE_BASE_URL`: `https://opencode.ai/inference/go/openai/v1`
- `MAX_PROMPT_CHARS`: `32000`

## Diagnóstico de tempo do modelo

O Worker registra `modeloMs` em cada sucesso e `ms` em cada falha. Para medir o
tempo real do provedor sem passar pelo Worker nem pela Cloudflare, use o script
na raiz do projeto:

```powershell
$env:OPENCODE_API_KEY="sua-chave"
node scripts/testarModeloIA.js deepseek-v4.1-flash --chars=22000
```

Ele mostra status HTTP, segundos, tamanho do prompt e tamanho da resposta. Use
`--arquivo=prompt.txt` para testar um prompt real. Não coloque a chave no
repositório.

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
