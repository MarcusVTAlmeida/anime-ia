# Modelos de imagem do OpenCode e lógica de uso

## Modelos disponíveis (OpenCode API)

| Prioridade | Modelo | ID | Quando usar |
|---|---|---|---|
| 1 | **Seedream 5.5** | `opencode/seedream-5.5` | Trabalho principal de anime/ilustração; custo 0 no catálogo |
| 2 | **Nano Banana 3** | `opencode/gemini-nano-banana-3` | Capa principal quando precisar de composição/consistência; variantes minimal/medium/high |
| 3 | **GPT Image 2.5 Sunburst** | `opencode/gpt-image-2.5-sunburst` | Key art premium, texto/composição precisa; mais caro |
| 4 | **Grok Imagine 2.0** | `opencode/grok-imagine-image-2.0` | Rascunhos rápidos e exploração de ideias |
| — | Nano Banana 2.1 | `opencode/gemini-nano-banana-2.1` | Fallback da geração 2.x |

> **Importante:** todos são do **OpenCode API** e cobram do **saldo**, não da
> assinatura Go. Sem saldo, a geração falha com “Your balance is empty”.
> Não existe modelo de imagem na assinatura Go hoje.

## Lógica recomendada (mesma ideia da fila de texto)

1. **Nunca gerar por turno.** Uma capa por desafio semanal e, no máximo, uma
   por personagem na criação.
2. **Cache por hash** da combinação `semana|personagem|fruta|local|estilo`.
   Se o hash já existe, reutiliza a URL/arquivo.
3. **Fila com fallback:**
   - tenta Seedream (principal, barato);
   - se falhar/timeout em ~20s, tenta Nano Banana 3 `medium`;
   - se ainda falhar, cai para o desenho de código (`CapaDesafio`), sem erro
     para o jogador.
4. **Hedge** (opcional, como no texto): dispara o fallback após 12s sem
   resposta, mas mantém a primeira imagem que chegar.
5. **Limite por usuário/semana:** 1 capa de desafio + 1 capa de personagem;
   “gerar outra” com cooldown de 24h.
6. **Guarde o prompt + seed** junto da imagem para reproduzir ou auditar.
7. **Moderação:** prompts só com arte original; nada de personagens/logos de
   One Piece, fotos de pessoas reais ou conteúdo sensível.

## Custo

Imagem é cobrada **por imagem**, não por token de texto. No catálogo, Seedream
e Grok aparecem com custo 0; Nano Banana e GPT têm custo por token de
input/output. Na prática, o custo dominante é o modelo premium e o volume:

- 1 capa/semana para todos os jogadores: custo desprezível;
- 1 capa por personagem: aceitável com cache/limite;
- 1 imagem por turno: **não vale** (latência + custo + rate limit).

## Como integrar no app

Hoje o app aceita arte local/hospedada:

```js
// src/universes/onepiece/capas.js
export const CAPAS_DESAFIO = {
  '2026-W50': require('../../../assets/capas/desafio-2026-W50.png'),
};

export const CAPAS_AVENTURA = [
  require('../../../assets/capas/aventura-ilha.png'),
  require('../../../assets/capas/aventura-tempestade.png'),
];
```

- `CapaDesafio` usa a arte no desafio semanal, com scrim para o texto;
- `CapaAventura` usa a arte na lista de personagens e no cabeçalho da ficha;
- sem arte registrada, o app usa a capa desenhada em código.

### Próximo passo (Worker)

Criar `POST /imagem` no Worker com:

```json
{
  "semana": "2026-W50",
  "personagemId": "per-...",
  "fruta": "mera-mera-no-mi",
  "haki": { "observacao": 1 },
  "arma": "Katana sem bainha",
  "local": "porto-brisa-cadente",
  "estilo": "lamina-de-mare",
  "seed": 123
}
```

O Worker monta o prompt, consulta o cache (KV/Firestore), chama o provedor e
devolve `{ url }` ou erro. O app só troca a arte quando receber URL.
