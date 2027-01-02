# Objetivo por local — design curto

Data: 2026-01-02

## Intenção e porquê

Hoje o motor decide o avanço do objetivo só pelo texto (`objetivoMarco`, evento e
requisito da etapa final). A IA pode proclamar Kage em qualquer lugar ou dizer que
chegou a Laugh Tale sem estar em Laugh Tale. O próximo nível é o motor conhecer o
local exigido por cada etapa, usando regras declaradas na configuração de cada
universo, sem tornar nenhuma etapa impossível.

## Objetivos

- Cada etapa pode declarar onde pode ser cumprida (`condicaoLocal`).
- O motor recusa `objetivoMarco`/`objetivoConcluido` quando o local efetivo não
  atende a condição, sem avançar nem concluir a etapa.
- O prompt avisa a IA onde a etapa pode ser cumprida e, quando o local atual não
  permite, manda mostrar a necessidade de viajar e não concluir ali.
- Se a IA insistir, o turno é reescrito uma vez com a correção; o motor continua
  sendo a autoridade.
- Se o jogador escolher ficar, a história local continua e a etapa espera.

## Não-objetivos

- Não validar no motor se a narrativa descreveu a viagem (trava contra
  teletransporte continua sendo regra de prompt).
- Não criar rotas, mapa de viagem nem custo de deslocamento.
- Não mudar UI, idiomas, saves existentes nem o modo criativo.

## Abordagens consideradas

- **A. Condição de local por etapa na configuração, validada pelo motor**
  (escolhida): elimina a conclusão no lugar errado com uma regra de dados por
  etapa, um helper puro e um retry guiado.
- **B. Só reforçar no prompt**: barato, mas a IA continua podendo errar.
- **C. Mapa de viagem com rotas e custos**: mais completo, porém exige mapear
  rotas de cinco universos e escolha de destino na interface; fica para depois.

## Como funciona

### Dados: `condicaoLocal` na etapa (`config.json` de cada universo)

```json
"condicaoLocal": {
  "descricao": "Em uma das cinco vilas com Kage (Konohagakure, Sunagakure, Kirigakure, Kumogakure ou Iwagakure)",
  "locais": ["konohagakure", "sunagakure", "kirigakure", "kumogakure", "iwagakure"]
}
```

Campos aceitos: `descricao` (obrigatória para exibir no prompt), `locais` (ids),
`tipos` (valor exato de `tipo`), `termos` (substring em id/nome/tipo/regiao/mar/
localizacao), `foraDoInicio: true`. Entre `locais`/`tipos`/`termos`, basta um
critério; `foraDoInicio` é exigência adicional (id do local atual diferente de
`inicio.localId`). Sem condição, a etapa vale em qualquer lugar.

Regras por universo:

| Universo | Etapa | `condicaoLocal` |
|---|---|---|
| One Piece | 2 rota-proibida | `foraDoInicio: true` |
| One Piece | 4 laugh-tale | `locais: ["laugh-tale"]` |
| Naruto | 2 sombras-e-aliancas | `foraDoInicio: true` |
| Naruto | 3 crise-na-vila | `tipos: ["Vila Ninja"]` |
| Naruto | 4 kage | `locais: ["konohagakure", "sunagakure", "kirigakure", "kumogakure", "iwagakure"]` |
| Dragon Ball | 2 cacada-pelo-universo | `foraDoInicio: true` |
| Jujutsu | 2 veu-e-traidores | `termos: ["tokyo", "toquio", "kyoto"]` |
| Hunter x Hunter | 2 nen-e-travessia | `foraDoInicio: true` |
| Hunter x Hunter | 4 continente-escuro | `termos: ["continente escuro"]` |

Etapas sem condição: One Piece 1/3; Naruto 1; Dragon Ball 1/3/4 (Shenlong pode
ser invocado em qualquer lugar); Jujutsu 1/3/4; HxH 1/3.

### Motor

- `src/engine/objetivoCentral.js`:
  - `normalizarEtapasObjetivo` normaliza `condicaoLocal`.
  - `localAtendeCondicaoLocal(condicao, local, localInicial)` (puro, sem acento).
  - `infoLocalDoUniverso(universo, localId)` resolve o objeto do local (knowledge
    `getIsland`, depois `universo.locais`, depois `{ id, nome }`).
  - `avaliarProgressoObjetivo` recebe `localAtual` (objeto ou id) e `localInicial`.
    A checagem de local entra no ramo de avanço, depois das checagens existentes
    de evento, mínimo de turnos e antes de `objetivoConcluido`/requisito final.
    Falha → aviso explicando onde a etapa pode ser cumprida, sem avanço, e o
    retorno traz `bloqueioLocal: { descricao, localNome, etapa }`.
  - Sem informação de local (`localAtual` ausente), condição restritiva não é
    atendida (falha fechada). `foraDoInicio` sem `localInicial` conhecido passa
    (saves legados não ficam presos).
- `src/engine/worldRules.js`:
  - Antes de avaliar o objetivo, resolve a localização efetiva do turno: o local
    proposto em `mudancasMundo.localAtual` se válido, senão o local atual do mundo.
    Assim, viajar e chegar no mesmo turno pode concluir a etapa lá; ficar no lugar
    errado não.
  - Passa `localAtual` e `localInicial` (`contexto.localInicial ||
    contexto.inicio?.localId`) para `avaliarProgressoObjetivo`.
  - Se houve `bloqueioLocal`, grava `alteracoes.objetivoBloqueioLocal`.
  - `resolverIlha` passa a consultar `contexto.locais` (locais originais do
    universo, com `tipo`/`nome`) antes do fallback por `locaisValidos`, para o
    objeto do local não perder esses campos.

### Base do One Piece

- Adicionar `laugh-tale` em `src/universes/onepiece/knowledge/islands.json`
  (`nome: "Laugh Tale"`, `mar: "New World"`, perigo alto, `verificar: false`).
- Excluir `laugh-tale` do sorteio de local inicial em
  `src/universes/onepiece/knowledge/start.js` (destino final, não ponto de
  partida; preserva os sorteios existentes).

### Prompt

- `montarBlocoObjetivoCentralOculto` recebe `local` e `localInicial` e mostra
  `Onde cumprir a etapa: <descricao>` (compacto e completo).
- Quando o local atual não atende: acrescenta `LOCAL ATUAL NÃO PERMITE ESTA
  ETAPA (...)` mandando mostrar que é preciso viajar e não marcar
  `objetivoMarco`/`objetivoConcluido` enquanto ficar; CRÍTICO e OPORTUNIDADE
  passam a convergir para a viagem (mantendo os prefixos usados em testes) e a
  preparação mínima não manda marcar marco.
- `montarPrompt` resolve o local do turno (`getIsland`, depois `universo.locais`,
  depois `{ id, nome }`) e repassa `campanha.inicio?.localId` como `localInicial`.

### GameContext

- Incluir `localInicial: campanha.inicio?.localId || null` em `opcoesMundo`.
- Helper `resultadoTemBloqueioLocal(resultado)` olhando
  `alteracoes.objetivoBloqueioLocal`.
- Depois do tratamento de violação grave: se o resultado tem bloqueio local e a
  resposta não veio com aviso, reescrever uma vez com prompt de correção
  (etapa, descrição do local permitido, local atual, sem concluir; mostrar a
  viagem ou oferecer escolha de viajar). Aceitar a reescrita só se não houver
  violação grave nem bloqueio local; senão mantém o turno original.
- Correção do clímax da etapa final (12+ turnos): se o local efetivo não atende a
  condição da etapa final, o prompt de correção vira foco em viagem (destino,
  chegada, sem concluir no local errado); a resposta do clímax só é aceita se não
  houver bloqueio local. Os retries de evento repetido e ritmo também ignoram
  respostas que criem bloqueio local.

## Arquivos tocados

- `src/universes/{onepiece,naruto,dragonball,jujutsu,hunterxhunter}/config.json`
- `src/universes/onepiece/knowledge/islands.json`, `.../knowledge/start.js`
- `src/engine/objetivoCentral.js`, `src/engine/worldRules.js`
- `src/ai/promptBuilder.js`
- `src/navigation/GameContext.js`
- testes em `__tests__/` (objetivoCentral, gameContextWorld, arcoInicial e ajustes
  dos existentes que avançam etapas sem informar local)

## Verificação

- Novos testes: helper de condição (vilas Kage, tipo vila ninja, fora do início,
  termos Tóquio/Kyoto e Continente Escuro, Laugh Tale), bloqueio/liberação no
  `avaliarProgressoObjetivo` e em `validarMundo` (incluindo viagem no mesmo turno),
  prompt com condição e bloqueio, retry do GameContext e existência de Laugh Tale.
- Teste que percorre todas as etapas de todos os universos escolhendo um local
  permitido por etapa (também garante que toda condição tem destino alcançável).
- `npx eslint .` limpo, `npx jest --runInBand` passando, APK release reconstruído
  e instalado.

## Riscos e limites conhecidos

- Continua sendo regra de prompt que a IA só mude `localAtual` com viagem narrada;
  o motor não valida a narrativa da viagem. Fica como próximo passo possível.
- A condição vale só para o modo normal (campanhas com etapas).
