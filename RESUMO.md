# RESUMO — Mundo canônico persistente de One Piece

## Arquivos criados

- `scripts/importWiki.js`
  - Importador Node com `fetch` nativo da MediaWiki API (`https://onepiece.fandom.com/api.php`).
  - Lê a infobox das páginas de `scripts/lista.json`, extrai apenas os campos usados pelo jogo, complementa com `fontes/onepiece.json`, pausa entre requisições e trata erro por página.
  - Gera `characters.json`, `islands.json` e `fruits.json` com `fonte`, `verificadoEm`, `statusCanonico`, `verificar` e crédito CC-BY-SA.

- `scripts/lista.json`
  - Lista inicial de personagens, ilhas e frutas do East Blue.
  - Fácil de expandir adicionando nomes de páginas da wiki.

- `fontes/onepiece.json`
  - Complemento manual do importador.
  - Contém textos curtos reescritos, personalidade, aliados, inimigos, haki, locais, tipos de fruta e descrições.

- `src/universes/onepiece/knowledge/characters.json`
- `src/universes/onepiece/knowledge/islands.json`
- `src/universes/onepiece/knowledge/fruits.json`
- `src/universes/onepiece/knowledge/haki.json`
- `src/universes/onepiece/knowledge/timeline.json`
  - Base estável da enciclopédia.
  - A timeline define pontos de partida, quem está vivo, onde está e quem possui cada fruta.

- `src/universes/onepiece/knowledge/index.js`
  - Exporta `versaoBase`, `getNPC(id)`, `getIsland(id)`, `getFruta(id)` e `getNPCsNoLocal(localId, mundo)`.
  - Também lista personagens/ilhas/frutas/timeline e reexporta as funções de estado do mundo.

- `src/universes/onepiece/knowledge/worldState.js`
  - `criarEstadoInicial(pontoDaTimeline, agora)` gera o estado a partir da timeline e das frutas.
  - Grava `versaoBase`, `frutas`, `personagens`, `jogador` e `eventos`.
  - Inclui `clonarMundo` e `normalizarMundo` para carregar estados antigos sem importar dados novos da base.

- `src/services/worldStorage.js`
  - `salvarMundo(universoId, personagemId, mundo)`
  - `carregarMundo(universoId, personagemId)`
  - `removerMundo(universoId, personagemId)`
  - Chave separada por universo/personagem: `@anime-ia/mundos/<universo>/<personagem>`.

- `src/engine/worldRules.js`
  - `validarMundo(mundoAtual, mudancasMundo, contexto)` — único ponto que altera o mundo.
  - Rejeita ids inexistentes, fruta indisponível, segunda fruta, morte/ressurreição sem justificativa, memória fora da cena, haki fora de passo e recompensa acima do limite.
  - Aceita NPCs e locais originais do universo quando passados pelo contexto, mantendo compatibilidade com a campanha existente.
  - Registra hostilidade automática quando a ação é um ataque a NPC presente.

- `__tests__/worldRules.test.js`
  - Testa fruta indisponível, id inexistente, memória em NPC ausente, ataque gerando `hostil=true`, morte com/sem justificativa, segunda fruta, haki gradual, limite de memórias, recompensa e NPC/local original.

- `__tests__/worldStorage.test.js`
  - Testa persistência separada por personagem e remoção.

- `__tests__/worldIntegration.test.js`
  - Testa prompt com estado do mundo, NPCs originais, frutas indisponíveis, resposta simulada com `mundo` e validação final.

## Arquivos existentes alterados

- `src/universes/index.js`
  - Passa a importar e expor `knowledge` do universo One Piece.

- `src/universes/onepiece/prompt.js`
  - Regras fixas de cânone: não inventar personagens, ilhas, frutas ou poderes.
  - Registros incertos não podem ser afirmados como fato.
  - NPCs agem conforme personalidade, poder e memórias.
  - Respeito ao estado do mundo e resposta apenas em JSON.

- `src/ai/promptBuilder.js`
  - Inclui bloco do mundo com ilha atual, NPCs presentes, fichas, estado, memórias, poderes/limites do jogador, mortos, frutas indisponíveis, ilhas permitidas, resumo e turnos recentes.
  - Mantém NPCs originais do universo quando o local da campanha é um local original.
  - Formato de resposta inclui o campo `mundo`.

- `src/ai/aiClient.js`
  - `validarRespostaIA` normaliza e devolve `mundo`.
  - Aceita haki booleano, numérico ou por nome de nível.
  - A resposta simulada também devolve `mundo`.

- `src/mocks/index.js`
  - A resposta simulada monta `mundo` com local, NPCs, fruta, haki, recompensa e evento.

- `src/navigation/GameContext.js`
  - Carrega o mundo ao iniciar; se não existir, cria com `criarEstadoInicial`.
  - Mantém o mundo no estado do contexto e salva junto com personagem/campanha a cada turno.
  - Valida `resposta.mundo` com `validarMundo` após `validarRespostaIA`.
  - Em violação grave, repete a chamada uma vez informando a regra violada.
  - Se a segunda tentativa falhar, exibe narrativa segura e mantém o mundo anterior.

## Como rodar o importador

```bash
node scripts/importWiki.js
```

Com pausa maior entre páginas:

```bash
node scripts/importWiki.js --pausa=900
```

Requisitos: Node 22+ com `fetch` nativo e acesso à internet. O importador lê `scripts/lista.json` e complementa com `fontes/onepiece.json`. Nenhuma chave de API é usada.

## Como testar

Todos os testes:

```bash
npm test -- --runInBand
```

Somente o núcleo do mundo:

```bash
npx jest __tests__/worldRules.test.js __tests__/worldStorage.test.js __tests__/worldIntegration.test.js --runInBand
```

## Dados marcados com `verificar`

Personagens:

- `portgas-d-ace` — local
- `sabo` — local
- `shanks` — local
- `alvida` — local, recompensa
- `koby` — local, epíteto
- `tashigi` — epíteto
- `dracule-mihawk` — local
- `marshall-d-teach` — local
- `edward-newgate` — local
- `trafalgar-law` — local
- `nico-robin` — local
- `monkey-d-dragon` — local, haki

Ilhas e frutas: nenhum campo marcado como `verificar` no estado atual. Campos ausentes ou duvidosos são marcados automaticamente pelo importador.

## Erros encontrados e correções

- Importador concatenava várias recompensas da infobox em um único número.
  - Corrigido para extrair apenas o primeiro valor numérico agrupado.

- Reexportação de `criarEstadoInicial` pelo `knowledge/index.js` estava ausente.
  - Adicionada a reexportação para o `GameContext` e os testes usarem a API pública.

- `worldRules` e `worldState` evoluíram para haki numérico (0–5), enquanto o prompt/validador inicial usavam booleanos.
  - Ajustado `validarMundo`, `promptBuilder` e `aiClient` para aceitar ambos.

- Teste de morte com justificativa falhava porque o evento citava apenas “Luffy”, não o nome completo.
  - `eventoJustifica` passou a aceitar partes do nome com três ou mais letras.

- NPCs e locais originais do universo eram rejeitados como “inexistentes na base”.
  - `validarMundo` passou a aceitar `universo.npcs` e `universo.locais` via contexto, mantendo a campanha existente funcional.

- Prompt com mundo ativo escondia os NPCs originais do porto inicial.
  - `promptBuilder` passou a incluir os NPCs originais quando o local atual não é uma ilha canônica.

- O mundo era criado com o local da timeline (Foosha), mas a campanha existente começava em Porto de Brisa Cadente.
  - `GameContext` passou a alinhar `mundo.jogador.localAtual` ao `campanha.localAtual` ao criar o estado inicial.

- ESLint apontou dependência ausente `universoId` no `useEffect` do `GameContext`.
  - Dependência incluída.
