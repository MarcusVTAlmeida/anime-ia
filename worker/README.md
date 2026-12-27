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
- Consulta `${OPENCODE_BASE_URL}/models` a cada 10 minutos (com cache em
  memória) e monta a fila só com os modelos que o provedor realmente oferece
  hoje; se a consulta falhar, usa o último catálogo descoberto ou a lista fixa
  de emergência.
- Tenta primeiro os modelos pagos preferidos (qualidade de narrativa), depois
  os modelos novos descobertos do mais barato para o mais caro e, por fim, os
  gratuitos.
- Se um modelo fixo sumir do provedor ou todos falharem, os modelos novos
  descobertos assumem automaticamente, sem precisar editar o código.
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
wrangler deploy
```

O arquivo `wrangler.jsonc` na raiz já aponta para `worker/index.js`, usa o
nome `anime-ia-proxy`, a data de compatibilidade `2026-11-26` e o binding de
KV `MODEL_HEALTH` (namespace criado para a fila adaptativa global). O comando
publica o Worker e mostra a URL pública (a atual é
`https://anime-ia-proxy.marcusfera1857.workers.dev`, já configurada em
`src/ai/config.json`). Se o Worker for publicado em outro endereço, copie a URL
para `src/ai/config.json`:

```json
{
  "modo": "remoto",
  "proxyUrl": "https://anime-ia-proxy.SEU-SUBDOMINIO.workers.dev",
  "timeoutMs": 35000
}
```

Não coloque a chave do provedor no `config.json` nem no app.

## Secrets necessários

Cadastre os secrets no Worker (nunca no repositório):

```bash
wrangler secret put FIREBASE_API_KEY --name anime-ia-proxy
wrangler secret put OPENCODE_API_KEY --name anime-ia-proxy
```

- `FIREBASE_API_KEY`: Web API key do projeto Firebase, usada somente para
  validar o ID token via `accounts:lookup`.
- `OPENCODE_API_KEY`: chave do provedor OpenCode Go.

Cadastre as duas como secrets (como acima), não como variáveis comuns do
dashboard: ao rodar `wrangler deploy` sem elas no `wrangler.jsonc`, variáveis
comuns que não estejam na configuração são removidas; secrets já cadastrados
são preservados entre deploys.

Opcionalmente, configure a URL base e o limite de prompt:

```bash
wrangler secret put OPENCODE_BASE_URL --name anime-ia-proxy
wrangler secret put MAX_PROMPT_CHARS --name anime-ia-proxy
```

## Fila adaptativa global (recomendado)

Sem binding de KV, o Worker aprende a saúde dos modelos apenas dentro de cada
isolate. Para a fila ser compartilhada entre todos os usuários, o namespace
`MODEL_HEALTH` já foi criado e o binding está configurado em `wrangler.jsonc`
na raiz. Se precisar recriar em outra conta:

```bash
wrangler kv namespace create MODEL_HEALTH
```

Copie o `id` retornado e atualize `wrangler.jsonc`:

```jsonc
{
  "name": "anime-ia-proxy",
  "main": "worker/index.js",
  "compatibility_date": "2026-11-26",
  "kv_namespaces": [
    {
      "binding": "MODEL_HEALTH",
      "id": "ID_DO_NAMESPACE"
    }
  ]
}
```

Depois faça o deploy com o mesmo nome do seu Worker (no seu caso,
`anime-ia-proxy`):

```bash
wrangler deploy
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

A ordem vem do catálogo dinâmico do provedor (`GET /models`, cacheado por 10
minutos) e passa a ser ajustada pela fila adaptativa. Os IDs abaixo são apenas
a ordem de preferência conhecida: eles só entram se ainda existirem no
catálogo; modelos novos que apareçam no provedor entram sozinhos, ordenados
pelo custo estimado. Se o catálogo não puder ser consultado, essa lista fixa
serve de fallback. O Worker percorre a lista dentro de um orçamento total de 28
segundos, com até 24 segundos para o modelo principal e hedge de free. Cada
falha de modelo é registrada no log do Worker com modelo, status, motivo e
duração (sem expor prompt ou token). Não é seguro usar 30 segundos por modelo:
validação, fallback e resposta podem ultrapassar o limite de execução da
Cloudflare.

### Ordem de preferência dos pagos

1. `claude-haiku-5-5`
2. `gpt-6-luna`
3. `deepseek-v4.1-flash`
4. `mimo-v2.6-flash`
5. `glm-5.3-flash`
6. `qwen3.8-flash`
7. `hy4-flash`
8. `kimi-k3.2-flash`
9. `minimax-m3.1-flash`
10. `mimo-v2.6-pro`
11. `deepseek-v4.1-flash-fast`
12. `glm-5.4`
13. `minimax-m4`
14. `gpt-5.6-luna`
15. `deepseek-v4-pro`
16. `glm-5.3`
17. `qwen3.7-plus`
18. `qwen3.8-max`
19. `gemini-4-argon`
20. `grok-4.7`
21. `kimi-k3.1-pro`
22. `kimi-k3`
23. `glm-5.3-fast`
24. `kimi-k3.1-pro-fast`
25. `muse-ember-1.1`
26. `subq-savant-1.5`
27. `subq-savant-1.4`

`claude-haiku-5-5` e `gpt-6-luna` custam US$ 0,10/1M de entrada e US$ 0,50/1M
de saída no Go (limite mensal de US$ 15 cada). `deepseek-v4.1-flash` é o
fallback de maior franquia (US$ 100/mês) e `hy4-flash` o mais barato por token
(US$ 0,07/US$ 0,281; franquia de US$ 100/mês). Se um modelo falhar, ficar lento
ou atingir o limite, a fila segue para o próximo automaticamente.

### Ordem de preferência dos gratuitos

1. `iceman-contributor-free`
2. `beam-contributor`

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
