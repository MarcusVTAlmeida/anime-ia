# Objetivo por local — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o motor só avança/conclui uma etapa do objetivo quando o local efetivo do turno permite cumpri-la pelas regras do universo, com prompt e retry guiados.

**Architecture:** regra de dados `condicaoLocal` em `objetivoEtapas`; helper puro de matching em `objetivoCentral.js`; `worldRules.js` resolve o local efetivo e expõe `alteracoes.objetivoBloqueioLocal`; prompt mostra condição/bloqueio; `GameContext.js` reescreve uma vez o turno bloqueado.

**Tech Stack:** React Native 0.88 (JS), Jest, ESLint.

**Spec:** `docs/superpowers/specs/2026-01-02-objetivo-por-local-design.md`

## Global Constraints

- Não mudar UI, idiomas, saves existentes nem modo criativo.
- Textos de prompt em PT; descrições de etapa em PT nos configs.
- `npx eslint .` limpo; Jest sem novas falhas; APK final em `backups/anime-ia-release.apk` instalado.
- Sem dependências novas.

## Review Focus

- Local original do universo (`universo.locais`, ex.: `estande-ichiraku`) deve manter `tipo`/`nome` ao ser resolvido (ordem em `resolverIlha`).
- Saves legados sem `inicio.localId`: `foraDoInicio` não pode prender o jogador.
- Viagem válida no mesmo turno da conclusão: local efetivo é o proposto se resolver.
- Resposta reescrita que ainda insiste em concluir no lugar errado não substitui o turno aceito.
- `promptClimax` (etapa final com 12+ turnos) não pode mandar concluir no local errado.

---

### Task 1: `condicaoLocal` no motor de objetivo

**Files:**
- Modify: `src/engine/objetivoCentral.js`
- Test: `__tests__/objetivoCentral.test.js`

**Interfaces:**
- Produces:
  - `normalizarEtapasObjetivo(universo)` → etapa com `condicaoLocal: { descricao, locais, tipos, termos, foraDoInicio } | null`.
  - `localAtendeCondicaoLocal(condicao, local, localInicial = null) -> boolean`
  - `infoLocalDoUniverso(universo, localId) -> { id, nome, ... } | null`
  - `avaliarProgressoObjetivo({ ..., localAtual = null, localInicial = null })` → inclui `bloqueioLocal: { descricao, localNome, etapa } | null`.

- [ ] **Step 1: testes que falham** em `__tests__/objetivoCentral.test.js` (novo describe `objetivo central - condicao de local`):
  - `localAtendeCondicaoLocal` para Naruto: `konohagakure` passa na etapa Kage e `amegakure` não; etapa `crise-na-vila` passa em `{ tipo: 'Vila Ninja' }` e não em `{ tipo: 'Floresta' }`; `foraDoInicio` falha no mesmo id do início e passa em outro; `localAtual` ausente em condição restritiva → `false`; `foraDoInicio` sem `localInicial` → `true`.
  - `infoLocalDoUniverso(getUniverso('onepiece'), 'laugh-tale')` retorna nome `Laugh Tale`; `'cantina-da-escola'` (jujutsu original) retorna `tipo`.
  - `avaliarProgressoObjetivo` no último estágio One Piece com evidência completa: em `foosha-village` → `avancou:false`, `concluiu:false`, `bloqueioLocal.descricao` definido e aviso citando a descrição; em `laugh-tale` → `concluiu:true`, `bloqueioLocal:null`.
  - Naruto etapa 2 (`sombras-e-aliancas`) com `localInicial:'konohagakure'`: `localAtual:'konohagakure'` bloqueia, `localAtual:'sunagakure'` avança.

- [ ] **Step 2: rodar** `npx.cmd jest __tests__/objetivoCentral.test.js --runInBand` e confirmar falha.

- [ ] **Step 3: implementar** em `src/engine/objetivoCentral.js`:
  - `normalizarCondicaoLocal(bruto)`: `descricao` (texto 240), `locais`/`tipos`/`termos` normalizados por `normalizarParaBusca` (termos como substring; `locais`/`tipos` também normalizados), `foraDoInicio === true`; retorna `null` se nada útil.
  - `localAtendeCondicaoLocal`: sem condição → `true`; `local` string vira `{ id }`; se houver `locais`/`tipos`/`termos`, exige ao menos um match (id em locais; tipo em tipos; termo substring de id/nome/tipo/regiao/mar/localizacao); se `local` faltar → `false`; depois, se `foraDoInicio` e `localInicial` conhecido, exige id diferente.
  - `infoLocalDoUniverso`: `knowledge.getIsland(localId)` → `(universo.locais||[]).find(id)` → `{ id, nome: id }`; sem id → `null`.
  - `avaliarProgressoObjetivo`: aceitar `localAtual`/`localInicial`, normalizar `local` com `infoLocalDoUniverso` quando não passar objeto; no ramo `if (marco)` checar `localAtendeCondicaoLocal(lista[etapa]?.condicaoLocal, local, localInicial)` após as checagens de evento/mínimo e antes de `ehUltima`; se falhar, push aviso `Avanço do objetivo ignorado: a etapa "..." só pode ser cumprida em <descricao>; o protagonista está em <local>. Mostre que é preciso viajar até lá antes de concluir.` e `bloqueioLocal = { descricao, localNome, etapa }`; retornar `bloqueioLocal` (null nos outros retornos).

- [ ] **Step 4: rodar** o arquivo de teste; ajustar os testes existentes que avançam etapa restritiva sem local (mapa de local permitido por etapa usando `localAtendeCondicaoLocal`).

- [ ] **Step 5: commit** `Permite condicao de local por etapa no motor de objetivo`.

---

### Task 2: regras nos universos + Laugh Tale

**Files:**
- Modify: `src/universes/{onepiece,naruto,dragonball,jujutsu,hunterxhunter}/config.json`
- Modify: `src/universes/onepiece/knowledge/islands.json`, `src/universes/onepiece/knowledge/start.js`
- Test: `__tests__/objetivoCentral.test.js`, `__tests__/onepiece*.test.js` (se preciso)

Regras exatamente como a tabela do spec:
- One Piece 2 `foraDoInicio`, 4 `locais:["laugh-tale"]`;
- Naruto 2 `foraDoInicio`, 3 `tipos:["Vila Ninja"]`, 4 `locais` das 5 vilas Kage;
- Dragon Ball 2 `foraDoInicio`;
- Jujutsu 2 `termos:["tokyo","toquio","kyoto"]`;
- HxH 2 `foraDoInicio`, 4 `termos:["continente escuro"]`.
Cada uma com `descricao` em PT.

- [ ] **Step 1:** teste em `objetivoCentral.test.js`: toda etapa com `condicaoLocal` tem `descricao` e ao menos um local alcançável entre `knowledge.getIlhas()` + `universo.locais` (usando `localInicial:'inicio-campanha'`), e `getUniverso('onepiece').knowledge.getIsland('laugh-tale')?.nome === 'Laugh Tale'`.
- [ ] **Step 2:** rodar e ver falhar.
- [ ] **Step 3:** editar configs; adicionar Laugh Tale em `islands.json` (`id:'laugh-tale'`, `nome:'Laugh Tale'`, `mar:'New World'`, `localizacao:'New World'`, descrição de ilha lendária do One Piece, `perigo:'Alto'`, `verificar:false`); em `onepiece/knowledge/start.js` excluir `ilha.id !== 'laugh-tale'` do filtro de `canonicos` em `escolherLocal`.
- [ ] **Step 4:** rodar `objetivoCentral.test.js` e suítes dos universos.
- [ ] **Step 5:** commit `Declara condicao de local das etapas em cada universo e adiciona Laugh Tale`.

---

### Task 3: `validarMundo` resolve local efetivo e expõe bloqueio

**Files:**
- Modify: `src/engine/worldRules.js`
- Test: `__tests__/objetivoCentral.test.js` (describe integração)

**Interfaces:** consome `avaliarProgressoObjetivo`/`localAtendeCondicaoLocal`; produz `resultado.alteracoes.objetivoBloqueioLocal` (objeto) quando bloqueado.

- [ ] **Step 1:** testes que falham:
  - One Piece última etapa em `foosha-village` (mundo inicial) com evidência e `objetivoConcluido:true` → não conclui, `alteracoes.objetivoBloqueioLocal.descricao` definido, aviso presente.
  - Mesmo turno com `localAtual:'laugh-tale'` + evidência → conclui (`mundo.jogador.localAtual === 'laugh-tale'`).
  - Naruto etapa `kage`: em `amegakure` bloqueia; em `sunagakure` conclui.
  - `foraDoInicio` com `contexto.localInicial` igual ao local atual bloqueia; contexto sem `localInicial` não bloqueia.
  - `resolverIlha` para local original (`localAtual:'estande-ichiraku'`?) mantém `tipo` no local usado pela condição (testar via tipo de condição ou helper exportado; se necessário exportar `resolverIlha` só para teste? não: testar indiretamente com condição `tipos`).
- [ ] **Step 2:** rodar e ver falhar.
- [ ] **Step 3:** implementar em `worldRules.js`:
  - Mover a checagem de `contexto.locais` antes de `locaisValidos` em `resolverIlha`.
  - Antes de chamar `avaliarProgressoObjetivo`, calcular `temPropostaLocal`, `localProposto`, `localAtualId`, `localEfetivo` (proposto válido, senão `resolverIlha(localAtualId, contexto)`, senão `{id,nome}`), `localInicial = contexto?.localInicial || contexto?.inicio?.localId || null`.
  - Passar `localAtual: localEfetivo, localInicial`; se `avaliacaoObjetivo.bloqueioLocal`, `alteracoes.objetivoBloqueioLocal = { ...bloqueioLocal, localId: localEfetivo.id }`.
  - No bloco `mudancasMundo.localAtual`, reaproveitar `localProposto` quando `temPropostaLocal`.
- [ ] **Step 4:** rodar testes do arquivo e de mundo.
- [ ] **Step 5:** commit `Valida local efetivo do turno ao avancar objetivo no mundo`.

---

### Task 4: prompt mostra a condição e o bloqueio

**Files:**
- Modify: `src/ai/promptBuilder.js`
- Test: `__tests__/arcoInicial.test.js`

- [ ] **Step 1:** testes que falham em `arcoInicial.test.js`:
  - Prompt One Piece com campanha na etapa final em `foosha-village` contém `Onde cumprir a etapa:`, `NÃO PERMITE ESTA ETAPA` e prefixo `CRÍTICO`/orientação de viagem, e `prompt.length <= 30000`.
  - Em `laugh-tale` contém `Onde cumprir a etapa:` e não contém `NÃO PERMITE ESTA ETAPA`.
  - Naruto prompt segue <= 30000 com condição Kage.
- [ ] **Step 2:** rodar e ver falhar.
- [ ] **Step 3:** implementar:
  - Importar `localAtendeCondicaoLocal`, `infoLocalDoUniverso` em `promptBuilder.js`.
  - `montarBlocoObjetivoCentralOculto({ universo, campanha, compacto = false, local = null, localInicial = null })`; calcular `condicaoLocal`, `localBloqueia`, `linhaCondicao = 'Onde cumprir a etapa: ...'`, `linhaBloqueio` (texto do spec); incluir em compacto e completo; orientações CRÍTICO/OPORTUNIDADE/Min com viagem quando `localBloqueia` (manter prefixos `CRÍTICO (parado há N turnos)` e `OPORTUNIDADE OBRIGATÓRIA (parado há N turnos)`).
  - Em `montarPrompt`, `const localObjetivo = infoLocalDoUniverso(universo, mundoAtivo ? mundo?.jogador?.localAtual : localAtual);` e passar `local: localObjetivo, localInicial: campanha?.inicio?.localId || null` no bloco.
- [ ] **Step 4:** rodar testes de prompt/unidades; ajustar limite se estourar compactando textos.
- [ ] **Step 5:** commit `Mostra condicao de local da etapa e bloqueio no prompt`.

---

### Task 5: GameContext reescreve turno bloqueado e respeita local no clímax

**Files:**
- Modify: `src/navigation/GameContext.js`
- Test: `__tests__/gameContextWorld.test.js`

- [ ] **Step 1:** ajustar teste existente `objetivo central concluído no modo normal` para o novo contrato (mundo/local inicial em Laugh Tale ou resposta com `localAtual:'laugh-tale'` e expectativas de POST coerentes) e adicionar teste: etapa 1 (rota-proibida) com `objetivoTurnosSemAvanco` baixo; POST1 tenta avançar ficando no local inicial (bloqueado); prompt de correção (POST2) retorna resposta com `localAtual` diferente e avanço → `objetivoEtapa === 2` e novo local persistido. Conferir que o prompt do POST2 contém `Onde cumprir` ou `CORREÇÃO OBRIGATÓRIA DO OBJETIVO (local)`.
- [ ] **Step 2:** rodar e ver falhar.
- [ ] **Step 3:** implementar em `GameContext.js`:
  - imports `infoLocalDoUniverso`, `localAtendeCondicaoLocal` de `../engine/objetivoCentral`.
  - helper `resultadoTemBloqueioLocal(resultado)`.
  - `localInicial: campanha.inicio?.localId || null` em `opcoesMundo` (turno e abertura se aplicável).
  - após bloco de violação grave: se `resultadoTemBloqueioLocal(resultadoMundo)` e `!resposta.aviso`, montar `promptLocal` com `CORREÇÃO OBRIGATÓRIA DO OBJETIVO (local): ...` (etapa atual, descrição, local atual, sem concluir; mostrar viagem/escolha); chamar IA uma vez; aceitar se `!respostaLocal.aviso && !resultadoTemViolacaoGrave && !resultadoTemBloqueioLocal`.
  - bloco do clímax: calcular local efetivo e `etapaFinalPermitida`; se não permitida, usar texto de correção focado em viagem; aceitar `resultadoClimax` só se `!resultadoTemBloqueioLocal`.
  - nos retries de evento repetido e ritmo, não aceitar resultado com `resultadoTemBloqueioLocal`; acrescentar em `promptRitmo` uma frase curta para respeitar o local da etapa.
- [ ] **Step 4:** rodar `gameContextWorld.test.js` e demais testes de contexto.
- [ ] **Step 5:** commit `Reescreve turno com objetivo bloqueado por local e orienta viagem`.

---

### Final: verificação e entrega

- [ ] `npx.cmd eslint .` sem erros.
- [ ] `npx.cmd jest --runInBand` (57+ suítes) passando; guardar log em Temp.
- [ ] Rebuild `assembleRelease` em `C:\dev\anime-ia` (robocopy do projeto), copiar para `backups/anime-ia-release.apk`, instalar via adb e conferir `lastUpdateTime`.
- [ ] `git push` e resumo com evidências e riscos.
