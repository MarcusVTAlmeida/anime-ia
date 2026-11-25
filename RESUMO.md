# RESUMO — One Piece: mundo canônico persistente + divergência procedural

Este arquivo resume o estado do projeto para outra IA continuar o trabalho sem precisar reler toda a conversa.

## Estado atual

- App React Native CLI (sem Expo), JavaScript.
- Modo de IA atual: `funcao` (`src/ai/config.json`), com fallback seguro para mock.
- Firebase ativo no Android (`@react-native-firebase` 27 + `android/app/google-services.json`); iOS pendente do `GoogleService-Info.plist`.
- Base canônica em `src/universes/onepiece/knowledge/`.
- Mundo persistente por personagem/campanha via AsyncStorage.
- A IA propõe mudanças; `src/engine/worldRules.js` é o único ponto que efetiva alterações.
- Nenhum commit ou push foi feito nesta alteração.

## Última alteração implementada

Cada campanha agora tem uma seed procedural persistente e pode divergir do cânone por causa das escolhas do jogador, com eventos estruturados e causalidade registrada.

### Estrutura procedural

Fica em `mundo.procedural` (estado persistente da campanha):

```js
procedural: {
  seed: "seed-...",
  nivelDivergencia: "baixo" | "medio" | "alto",
  contadorEventos: 0
}
```

- Campanha nova: `criarEstadoInicial` gera a seed uma única vez.
- Campanha existente: a seed salva é preservada.
- Save antigo sem seed: recebe seed estável `compat-<hash>` via `normalizarMundo`; o `GameContext` persiste essa migração.
- Nenhuma seed é gerada por turno ou renderização.

### Aleatoriedade determinística

`src/engine/procedural.js` usa:

```text
seed + turno + local + ação + nível de divergência
```

A mesma seed, estado e ação produzem a mesma sugestão. A sugestão não altera o mundo; ela só entra no prompt.

### Níveis

- `baixo`: ~15% de chance; clima/oportunidade; no máximo 1 NPC.
- `medio`: ~32%; clima, oportunidade, encontro e conflito; no máximo 1 NPC.
- `alto`: ~50%; todos os tipos; até 2 NPCs em conflito.

O padrão é `medio`. Não existe tela de configuração ainda.

### Eventos estruturados

Eventos agora ficam em `mundo.eventos` como objetos:

```js
{
  id: "evt-...",
  ordem: 1,
  tipo: "combate",
  resumo: "O jogador atacou Luffy no cais.",
  personagens: ["monkey-d-luffy"],
  causaId: null,
  origem: "jogador",
  local: "foosha-village",
  em: "2026-11-24T12:00:00.000Z"
}
```

Origens:

- `jogador`: ação direta do jogador; `causaId` pode ser `null`.
- `procedural`: sugestão procedural usada; `causaId` aponta para o id da sugestão.
- `consequencia`: evento causado por evento anterior; `causaId` aponta para esse evento.
- `inicial` / `legado`: compatibilidade com eventos antigos.

`normalizarMundo` converte eventos antigos em string para esse formato sem perder o texto.

## Arquivos criados nesta alteração

- `src/engine/procedural.js`
  - RNG determinístico (`hashString`, `criarRng`).
  - Seed, níveis, normalização e sugestão procedural.
  - Sugere apenas clima, oportunidade, encontro ou conflito com dados existentes.
  - Filtra eventos recentes e retorna `null` quando não há dados confiáveis.

- `src/engine/eventLog.js`
  - Formato e normalização dos eventos.
  - Migração de strings antigas para objetos.
  - Deduplicação por id e resumo equivalente.

- `__tests__/procedural.test.js`
  - Seed nova/persistida/migrada, determinismo, não repetição, dados insuficientes e níveis.

- `__tests__/gameContextWorld.test.js`
  - Seed criada e salva pelo `GameContext`.
  - Seed preservada ao carregar.
  - Save antigo migrado sem perder dados.
  - Turno completo no modo simulado gerando e persistindo evento procedural.

## Arquivos alterados nesta alteração

- `src/universes/onepiece/knowledge/worldState.js`
  - `criarEstadoInicial(pontoDaTimeline, agora, opcoes)` cria `procedural`.
  - `normalizarMundo` adiciona seed de compatibilidade, normaliza eventos e preserva `versaoBase`, memórias e dados antigos.
  - Aceita seed string ou numérica.

- `src/engine/worldRules.js`
  - Cria eventos com ordem, tipo, resumo, personagens, causa, origem, local e data.
  - Valida `causaId` contra eventos existentes ou sugestão procedural.
  - Incrementa `procedural.contadorEventos` apenas quando o evento é aceito.
  - Evita ids duplicados e eventos equivalentes.
  - Mantém validações existentes: fruta, segunda fruta, morte/ressurreição, memória fora da cena, haki, recompensa e limites.
  - Ataque a NPC presente continua gerando hostilidade e memória.

- `src/ai/promptBuilder.js`
  - Inclui seed, nível, contador, sugestão procedural e eventos recentes com causas.
  - Instrui a IA a divergir apenas com causa, de forma local/gradual, sem repetir cenas.
  - Inclui campos novos no JSON de resposta.
  - Marca dados incertos de NPC, local e fruta.
  - Identifica NPCs/locais originais como conteúdo da campanha, não do cânone.

- `src/ai/aiClient.js`
  - Normaliza `eventoTipo`, `eventoCausaId`, `eventoOrigem`, `eventoPersonagens` e `eventoId`.
  - Aceita `mundo.evento` como string ou objeto.
  - Passa a sugestão procedural ao modo simulado.

- `src/mocks/index.js`
  - Resposta simulada inclui evento com tipo, origem, causa, personagens e id.
  - Usa a sugestão procedural quando existe.
  - Mantém combate/social existentes.

- `src/navigation/GameContext.js`
  - Normaliza e salva saves antigos ao carregar.
  - Calcula a sugestão procedural antes do prompt.
  - Passa a sugestão ao `promptBuilder`, `gerarTurno` e `validarMundo`.
  - Persiste seed, nível, contador e eventos com o mundo.

- `src/universes/onepiece/prompt.js`
  - Cânone passou a ser ponto de partida, não roteiro obrigatório.
  - Regras de divergência causal, não repetição, consequências graduais e preservação de memórias/eventos.

- `__tests__/worldRules.test.js`
  - Novos casos de causa, evento procedural, evento causado por evento anterior, persistência de hostilidade/memória e descarte parcial.

- `__tests__/worldIntegration.test.js`
  - Verifica seed/procedural no prompt e sugestão procedural virando evento validado.

## JSON da IA

O formato existente foi mantido e recebeu apenas campos de evento:

```json
{
  "narrativa": "...",
  "escolhas": ["..."],
  "mudancas": { "vida": 0, "itens": [] },
  "mundo": {
    "localAtual": "foosha-village",
    "npcs": [],
    "frutaComida": null,
    "haki": {},
    "recompensa": null,
    "evento": "Resumo curto do fato.",
    "eventoTipo": "combate",
    "eventoCausaId": null,
    "eventoOrigem": "jogador",
    "eventoPersonagens": ["monkey-d-luffy"],
    "eventoId": null
  }
}
```

`eventoId` é opcional; o código gera um id estável se necessário.

## Como testar

Todos os testes:

```bash
npm test -- --runInBand
```

Testes específicos da nova funcionalidade:

```bash
npx jest __tests__/procedural.test.js __tests__/worldRules.test.js __tests__/worldIntegration.test.js __tests__/gameContextWorld.test.js --runInBand
```

Lint:

```bash
npx eslint src --ext .js
```

### Modo simulado

O projeto já está em `src/ai/config.json` com:

```json
{ "modo": "mock" }
```

Basta rodar o app normalmente. Os testes `worldIntegration` e `gameContextWorld` exercitam o fluxo simulado, incluindo a sugestão procedural e a persistência do evento.

## Resultado dos testes

Última execução:

```bash
npm test -- --runInBand
```

- **11 suites passaram**
- **59 testes passaram**
- **0 falhas**
- Tempo aproximado: 3s

Também foi executado:

```bash
npx eslint src --ext .js
```

Sem erros.

## Dados ainda marcados como incertos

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
- `monkey-d-dragon` — local, haki, epíteto

Frutas:

- `gomu-gomu-no-mi` — tipo

Esses dados não devem ser afirmados como fatos confirmados pela IA.

## Limitações conhecidas

- Não há tela para escolher o nível de divergência; padrão `medio`.
- A seed fica em `mundo.procedural`, o estado persistente da campanha por personagem, e não duplicada em `campanha`.
- O gerador procedural trabalha com clima, oportunidade, encontro e conflito usando local, perigo e NPCs presentes.
- Facções e política global ainda não têm modelo próprio.
- A causalidade de uma ação do jogador é registrada como `origem: "jogador"`; não existe um evento separado para cada ação.
- NPCs/locais originais do app continuam existindo, mas são identificados no prompt como conteúdo original da campanha, não cânone.
- Os JSONs de `knowledge` estão com alterações geradas pelo último `importWiki.js`; não foram reescritos por esta alteração.

---

# ANÁLISE DA INTERFACE ATUAL

Inspeção feita diretamente nos arquivos de telas, navegação e contexto. Nenhum código foi alterado; apenas este resumo foi atualizado.

## 1. Telas existentes e ordem de navegação

Arquivos principais:

- `App.js`
- `src/navigation/RootNavigator.js`
- `src/navigation/JogoTabs.js`

Stack principal:

```text
Login
  → Home
    → Universo
      → Criacao ──(replace)──→ Jogo
      → Jogo (botão “Continuar”)
```

Detalhes:

- `Login` é a rota inicial e não mostra header.
- `Home` tem título “Universos”.
- `Universo` tem título/tema dinâmicos conforme o universo.
- `Criacao` tem título “Criar personagem”.
- `Jogo` não mostra o header do stack e contém abas internas.
- `CriacaoScreen` usa `navigation.replace('Jogo')`; portanto, voltar de `Jogo` retorna para `Universo`, não para `Criacao`.

Abas internas de `Jogo` (`src/navigation/JogoTabs.js`):

- `História`
- `Ficha`
- `Missões`

Todas as abas têm o botão “Sair” no header direito, que executa `navigation.goBack()`. Não é logout real; é apenas navegação.

## 2. O que acontece ao abrir o app pela primeira vez

- `App.js` monta `SafeAreaProvider`, `NavigationContainer` e `RootNavigator`.
- O app **sempre abre em `Login`**. Não há verificação de sessão salva, login automático ou atalho para a última campanha.
- A tela usa um usuário fictício: `USUARIO_DEMO` com apelido “Navegante”, definido em `src/mocks/index.js`.
- Não há campos de e-mail/senha, cadastro, autenticação ou backend.
- Ações da tela:
  - botão “Entrar e escolher universo”;
  - link “Dados salvos apenas neste dispositivo”, que executa a mesma navegação.
- Ao entrar, o app vai para `Home`.
- Com o armazenamento vazio, `Universo` mostra “Nenhum personagem ainda” e o botão “+ Criar novo personagem”.
- O primeiro dado persistente só nasce em `CriacaoScreen`: personagem e campanha são salvos via `src/services/gameStorage.js`.
- O estado do mundo é criado depois, quando `Jogo` monta o `GameProvider` em `src/navigation/GameContext.js`.

## 3. Escolha do universo

- `HomeScreen.js` usa `listarUniversos()` de `src/universes/index.js`.
- O registro atual contém apenas `onepiece`.
- Portanto, **One Piece é a única opção disponível**.
- O card mostra “DISPONÍVEL”, número de atributos, estilos e o botão “Entrar no universo”.
- Existe um card não interativo “Novos mundos no horizonte”, indicando que a arquitetura aceita outros animes, mas não há outro universo implementado.
- `UNIVERSO_PADRAO = 'onepiece'` é usado como fallback em várias telas.

## 4. Como criar ou selecionar personagem/campanha

### Selecionar/continuar

Em `src/screens/UniversoScreen.js`:

- Lê os personagens com `listarPersonagens(universoId)`.
- Ordena por `atualizadoEm` decrescente.
- Cada card mostra nome, estilo, nível, vida atual/máxima e data.
- Ações:
  - “Continuar”: navega para `Jogo` com `universoId` e `personagemId`;
  - “Excluir”: abre `Alert` de confirmação e remove personagem/campanha.
- Não existe lista separada de campanhas. **Cada personagem tem uma única campanha.**
- Não há renomear, duplicar, exportar ou trocar campanha.

### Criar personagem

Em `src/screens/CriacaoScreen.js`:

- Nome obrigatório, de 2 a 30 caracteres.
- Escolha de estilo de luta.
- Distribuição de atributos com botões `+`/`−`, respeitando mínimo, máximo e pontos disponíveis.
- Mostra previsão de vida baseada em Resistência.
- O botão “Criar personagem” fica desabilitado com nome curto ou enquanto salva.
- Ao criar:
  1. `criarPersonagem()`;
  2. `criarCampanha()`;
  3. salva os dois no AsyncStorage;
  4. abre `Jogo` substituindo `Criacao`.

A campanha inicial usa `cenaInicial` de `src/universes/onepiece/config.json`, com o local **Porto de Brisa Cadente** e três missões iniciais.

## 5. Abas e ações dentro do jogo

### História — `src/screens/HistoriaScreen.js`

Mostra:

- “Prólogo” no turno 0 ou “TURNO N” depois;
- local atual da campanha;
- nome do personagem;
- narrativa atual;
- assinatura “Narrado pela IA · One Piece”;
- indicador de carregamento/pensamento;
- erros de turno com botão “Fechar”.

Ações:

- tocar em uma escolha gerada pela IA;
- escrever uma ação livre de até 300 caracteres e tocar em “Enviar”.

Não existe botão de salvar. O `GameContext` salva automaticamente personagem, campanha e mundo a cada turno.

### Ficha — `src/screens/FichaScreen.js`

Tela somente leitura. Mostra:

- nome, estilo e nível;
- vida atual/máxima e barra de vida;
- atributos;
- inventário;
- moedas;
- turnos narrados;
- missões concluídas/total.

Não há ações de editar ficha, usar item, trocar equipamento ou visualizar fruta/haki/recompensa do mundo.

### Missões — `src/screens/MissoesScreen.js`

Mostra:

- progresso total e percentual;
- lista de missões com status “PENDENTE” ou “CONCLUÍDA”;
- recompensa textual.

Ações:

- “Marcar como concluída”;
- “Reabrir missão”.

A alteração é persistida com a campanha. As missões iniciais vêm do `config.json`; a IA não cria novas missões nesta interface e concluir uma missão não concede recompensa, XP ou item automaticamente.

### Header do jogo

- “Sair” apenas volta para a tela anterior. Não apaga a campanha.

## 6. O que ainda está planejado ou não conectado

- **Somente One Piece** está registrado em `src/universes/index.js`; novos universos são apenas uma promessa visual na Home.
- **Login não é real**: não há autenticação, backend, conta ou sessão persistida.
- **IA em modo simulado**: `src/ai/config.json` está com `"modo": "mock"`. O modo remoto existe no código, mas não há tela para configurar URL, modelo ou chave.
- **Seed e nível de divergência não aparecem na interface**. O estado procedural existe em `mundo.procedural`, mas nenhuma tela permite configurar `baixo`/`medio`/`alto` nem mostra a seed.
- **Eventos, causalidade, memórias de NPCs, frutas, haki, recompensa, aliados/inimigos e tripulação** existem no estado/prompt, mas não têm tela própria.
- **Não há tela de mapa, viagem, combate ou histórico de eventos**. O engine de combate (`src/engine/combate.js`) existe e tem testes, mas não é usado por nenhuma tela.
- **Missões não são geradas pela IA** e não pagam recompensas ao serem concluídas.
- **Exclusão de personagem não remove o mundo persistente**. `removerPersonagem` apaga personagem e campanha, mas `worldStorage` usa a chave `@anime-ia/mundos/<universo>/<personagem>` e não é limpo nessa ação.
- **Possível inconsistência de local**: `HistoriaScreen` mostra `campanha.localAtual` (Porto de Brisa Cadente), enquanto o `GameContext` cria o mundo novo a partir da timeline em `foosha-village`. Não há sincronização inicial entre o local exibido na tela e o local usado no bloco de mundo do prompt.
- **Não há configurações gerais** (tema, conta, idioma, dificuldade, reset de campanha).
- **Não há tela de perfil** nem botão de logout real; “Sair” é só navegação.
- **Home e Universo não mostram o estado do mundo** — apenas personagens/campanhas salvos localmente.

## Arquivos consultados nesta análise

- `App.js`
- `src/navigation/RootNavigator.js`
- `src/navigation/JogoTabs.js`
- `src/navigation/GameContext.js`
- `src/screens/LoginScreen.js`
- `src/screens/HomeScreen.js`
- `src/screens/UniversoScreen.js`
- `src/screens/CriacaoScreen.js`
- `src/screens/HistoriaScreen.js`
- `src/screens/FichaScreen.js`
- `src/screens/MissoesScreen.js`
- `src/services/gameStorage.js`
- `src/universes/index.js`
- `src/universes/onepiece/config.json`

---

# TESTE REAL — OPENCODE GO (MODELO FREE)

Data: 2026-11-24.

A chave está em `src/ai/config.local.js`, é ignorada pelo Git e não foi exibida nem registrada em log.

## Modelo escolhido

Para testes por enquanto, o app está usando:

```text
modelo: hy4-flash-free
baseUrl: https://opencode.ai/inference/go/openai/v1
```

O modelo `hy4-flash-free` apareceu na lista de modelos do Go e respondeu normalmente.

## Resultado do teste

- endpoint: `https://opencode.ai/inference/go/openai/v1/chat/completions`;
- header `x-opencode-session: ses_...`;
- `response_format: { type: "json_object" }`;
- HTTP **200**;
- retorno em JSON válido com `narrativa`, `escolhas` e `mudancas`.

Exemplo reduzido do retorno:

```json
{
  "narrativa": "O navio atraca lentamente no cais, trazendo o cheiro de sal e mistério.",
  "escolhas": [
    "Descer a passarela e explorar o mercado do porto.",
    "Permanecer a bordo e observar os marinheiros."
  ],
  "mudancas": { "vida": 0, "itens": [] }
}
```

## Configuração atual

`src/ai/config.json` está com:

```json
{
  "modo": "remoto",
  "baseUrl": "https://opencode.ai/inference/go/openai/v1",
  "modelo": "hy4-flash-free",
  "timeoutMs": 30000
}
```

A chave válida fica apenas em:

```js
// src/ai/config.local.js
export const apiKey = 'sua-chave-aqui';
```

Não coloque a chave no `config.json`.

## Testes automatizados

Como o app está em modo remoto, o `jest.setup.js` força o modo mock durante os testes. Assim nenhum teste chama a IA real.

- `npm test -- --runInBand`: **11 suites / 63 testes passando**.
- `npx eslint src --ext .js`: sem erros.
- Nenhum commit ou push foi feito.

## Observações

- O app envia `x-opencode-session` para manter a sessão estável no OpenCode Go.
- O retry, o parser de JSON e a narrativa segura continuam funcionando.
- Modelos free podem ter limite de uso, indisponibilidade temporária ou mudança de disponibilidade. Nesses casos, o app cai na narrativa segura sem alterar o mundo.
- Para voltar ao mock, troque `"modo": "remoto"` por `"modo": "mock"` em `src/ai/config.json`.

---

# AUDITORIA DA BASE DE CONHECIMENTO

Levantamento feito diretamente nos JSONs de `src/universes/onepiece/knowledge/` e em `scripts/lista.json`, sem alterar dados.

## 1. Quantidade de registros

| Tipo | Quantidade |
| --- | ---: |
| Personagens | 21 |
| Ilhas | 21 |
| Frutas | 10 |
| **Total** | **52** |

## 2. Preenchimento por tipo

Definições usadas:

- Personagens: `personalidade` como descrição/história curta.
- Ilhas: `descricao`; “local” considera `mar` e `localizacao`.
- Frutas: `poder`/`significado` como descrição.

| Tipo | Descrição/história | Aliados | Inimigos | Local | Recompensa | Haki |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Personagens (21) | 21 (`personalidade`) | 19 | 13 | 10 | 16 | 18 |
| Ilhas (21) | 21 (`descricao`) | N/A | N/A | 21 (`mar` + `localizacao`) | N/A | N/A |
| Frutas (10) | 10 (`poder`) e 10 (`significado`) | N/A | N/A | N/A | N/A | N/A |

Observações:

- 11 personagens não têm `local` definido.
- 5 personagens não têm `recompensa` numérica.
- 3 personagens têm `haki` vazio.
- Ilhas e frutas não possuem os campos aliados, inimigos, recompensa e haki.

## 3. Registros com `verificar: true`

Total: **13 registros**.

- Personagens: **12**
- Ilhas: **0**
- Frutas: **1**

### Personagens

| ID | Campos a verificar |
| --- | --- |
| `portgas-d-ace` | `local` |
| `sabo` | `local` |
| `shanks` | `local` |
| `alvida` | `local`, `recompensa` |
| `koby` | `local`, `epiteto` |
| `tashigi` | `epiteto` |
| `dracule-mihawk` | `local` |
| `marshall-d-teach` | `local` |
| `edward-newgate` | `local` |
| `trafalgar-law` | `local` |
| `nico-robin` | `local` |
| `monkey-d-dragon` | `local`, `haki`, `epiteto` |

### Frutas

| ID | Campo a verificar |
| --- | --- |
| `gomu-gomu-no-mi` | `tipo` |

## 4. Datas de verificação

Todos os **52 registros principais** têm:

```text
verificadoEm: 2026-11-24
```

Portanto:

- Data mais antiga: **2026-11-24**
- Data mais recente: **2026-11-24**

`haki.json` e `timeline.json` não possuem o campo `verificadoEm` por registro.

## 5. Relações órfãs

Foi encontrado **1 item citado sem registro próprio**:

| Origem | Relação | Item citado | Existe? |
| --- | --- | --- | --- |
| `gomu-gomu-no-mi` | `usuarioAnteriorId` | `joy-boy` | Não há personagem `joy-boy` na base |

Não foram encontrados órfãos em:

- `aliados` de personagens;
- `inimigos` de personagens;
- `local` de personagens;
- `frutaId` de personagens;
- `usuarioAtualId` de frutas.

A `timeline.json` também não possui referências ausentes de personagens, ilhas ou frutas.

## 6. Falhas no último import

Não houve falhas.

- `importacao.erros` está vazio em `characters.json`, `islands.json` e `fruits.json`.
- Todos os personagens e ilhas de `scripts/lista.json` têm registro correspondente.
- Também todas as frutas listadas foram geradas.

Resultado: **0 ilhas e 0 personagens falharam no último import**.

## Resumo curto no terminal

```text
personagens=21 ilhas=21 frutas=10
personagens: descrição=21 aliados=19 inimigos=13 local=10 recompensa=16 haki=18
ilhas: descrição=21 local=21
frutas: descrição=10 significado=10
verificar=true: 13 (12 personagens, 1 fruta)
verificadoEm: 2026-11-24 em todos os 52 registros
órfão: joy-boy (usuarioAnteriorId de gomu-gomu-no-mi)
falhas no import: 0
```

---

# EVOLUÇÃO DO IMPORTADOR DA WIKI

Alterei somente `scripts/importWiki.js`. Nenhum arquivo de app, engine, `worldRules`, `timeline.json` ou teste existente foi modificado.

## O que foi implementado

### 1. Descoberta por categoria

Novas opções:

```bash
node scripts/importWiki.js --categoria=frutas --limite=50
node scripts/importWiki.js --categoria=Category:East_Blue_Islands --limite=50
```

- Usa `list=categorymembers`.
- Pagina com `cmcontinue`.
- `--limite` padrão: **50**.
- Atalhos:
  - `personagens` → `Category:Straw Hat Pirates`
  - `ilhas` → `Category:East Blue Islands`
  - `frutas` → `Category:Devil Fruits`
- Também aceita uma categoria real, como `Category:East_Blue_Islands`.
- O lote é mesclado com os registros existentes; importar uma categoria não apaga as outras entradas.

### 2. Campo `historia`

Cada novo registro gerado passa a ter:

```json
"historia": {
  "biografia": "resumo curto",
  "habilidades": "resumo curto"
}
```

- A biografia vem do lead da página.
- Habilidades vêm da seção de abilities/strengths ou da subpágina de habilidades.
- Resumos limitados a 360 caracteres por seção.
- Sentenças com arc, saga, chapter, episode, timeline, chronology, timeskip, manga, anime, volume ou anos são descartadas.
- Não são criados campos de arcos, sagas, cronologia ou datas.
- Ilhas podem ficar com `habilidades: null`, pois a página normalmente não tem essa seção.

### 3. `revisaoWiki` e modo incremental

Cada registro passa a guardar:

```json
{
  "revisaoWiki": "2026-11-16T22:37:09Z",
  "verificadoEm": "2026-11-24"
}
```

Modo incremental:

```bash
node scripts/importWiki.js --categoria=frutas --limite=50 --incremental
```

- Consulta primeiro o timestamp da revisão.
- Se o registro existe e `revisaoWiki` não mudou, não baixa nem reprocessa a página.
- Mudanças manuais em `fontes/` continuam sendo aplicadas.
- A primeira execução com a base atual vai buscar tudo, porque os registros antigos ainda não têm `revisaoWiki`.

### 4. Proteção dos dados manuais e itens novos

- `fontes/onepiece.json` continua tendo prioridade sobre a wiki.
- Registros existentes não são apagados.
- Registros novos entram com `verificar: true`.
- Registros antigos mantêm seus `camposVerificar`.

### 5. `IMPORT_DIFF.md` e versão

O script gera `IMPORT_DIFF.md` na raiz com:

- novos;
- alterados;
- falhas;
- ignorados sem alteração;
- versão anterior e nova.

A versão é incrementada apenas quando há mudança real. Exemplo: `1.0.0 -> 1.0.1`.

## Validação feita

Testei o importador em uma **cópia temporária** do projeto, sem alterar os JSONs reais do app:

- descoberta por categoria: OK;
- paginação/limite: OK;
- novo registro com `historia` e `revisaoWiki`: OK;
- `verificar: true` para item novo: OK;
- `IMPORT_DIFF.md`: OK;
- incremento de versão: OK;
- segunda execução incremental ignorando página não alterada: OK.

Para gerar o `IMPORT_DIFF.md` real, basta rodar o importador no projeto. Ele não foi executado contra a base real para não modificar os JSONs do app nesta tarefa.

## Testes e lint

```bash
npm test -- --runInBand
```

- **11 suites passaram**
- **67 testes passaram**
- **0 falhas**

```bash
npx eslint src --ext .js
```

Sem erros.

Também validei:

```bash
node --check scripts/importWiki.js
npx eslint scripts/importWiki.js
```

Sem erros.

Nenhum commit ou push foi feito.
