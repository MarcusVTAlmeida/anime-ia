# Anime IA

RPG narrativo em React Native puro (CLI, sem Expo) no qual uma IA conduz a história e o jogador controla seu personagem. O primeiro universo é **One Piece**, com personagens e locais **originais** nas Ilhas Partidas dos Mares de Aurora. A arquitetura separa conteúdo de universo, motor de regras e motor de IA, então novos animes podem ser adicionados sem reescrever as telas.

## Rodando o app

Pré-requisitos: Node.js >= 22.11, JDK 17/21, Android SDK (Android) ou macOS + Xcode + CocoaPods (iOS).

```bash
npm install

# iOS (somente macOS)
cd ios && bundle install && bundle exec pod install && cd ..

# Terminal 1
npm start

# Terminal 2
npm run android
# ou
npm run ios
```

Qualidade:

```bash
npm test
npm run lint
```

## Celular por Wi-Fi

Com a **Depuração sem fio** ativa no Android, este script reaproveita/inicia o
Metro, encontra o aparelho via mDNS, configura o `adb reverse` e reabre o app:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\dev.ps1
```

Se o app abrir com código antigo, o motivo é o bundle embutido no APK de debug:
sem Metro conectado ele usa o JS da última instalação. Com o script acima, o
bundle atual é carregado.

## Fluxo do app

1. **Login** — sessão local de demonstração.
2. **Home** — lista os universos registrados em `src/universes/index.js`.
3. **Universo** — apresenta o universo, locais, estilos e personagens salvos; permite criar ou excluir personagens.
4. **Jogo** — abas:
   - **História**: narrativa, escolhas e ação livre;
   - **Ficha**: vida, atributos, inventário e diário de bordo;
   - **Missões**: missões persistidas com a campanha.

Todas as telas recebem `universoId` pela rota.

## Estrutura

```text
src/
  universes/
    index.js                 # registro de universos por id
    onepiece/
      config.json            # tema, atributos, estilos, cena e missões iniciais
      npcs.json              # personagens originais
      locais.json            # locais originais
      prompt.js              # personalidade/tom do narrador do universo
  engine/
    estado.js                # criação e validação de personagem/campanha
    regras.js                # d20, modificadores, vida, testes
    combate.js               # combate simples por turnos
  ai/
    aiClient.js              # ÚNICO ponto de chamada de IA
    promptBuilder.js         # universo + ficha + resumo + ação
    memory.js                # últimos turnos + resumo a cada 10
    config.json              # url/chave/modelo/modo (fora do código)
  services/gameStorage.js    # AsyncStorage com interface para trocar por Firestore
  screens/
  navigation/                # stack, tabs e sessão de jogo
  mocks/                     # respostas simuladas da IA e sessão demo
  ui/                        # tema e componentes visuais
```

## Motor de regras

- Personagem criado com nome, estilo de luta e distribuição de pontos.
- d20 + modificador de atributo para testes e ataques.
- Combate por turnos (`iniciarCombate` / `resolverTurnoCombate`), com dano no jogador aplicado pelo motor.
- **Toda mudança de estado** passa por `aplicarMudancas` (personagem) ou `atualizarCampanha` (campanha). Os validadores:
  - limitam vida entre 0 e a vida máxima;
  - limitam variação de vida por turno;
  - validam e limitam itens (quantidade por turno, tamanho, duplicidade, inventário máximo);
  - ignoram atributos e campos desconhecidos vindos da IA;
  - normalizam memória, escolhas, missões e local.

## Motor de IA

`src/ai/aiClient.js` é o único arquivo que chama IA. Hoje `src/ai/config.json` está em modo `mock` e retorna respostas simuladas de `src/mocks/`. Para usar um endpoint remoto compatível com chat completions:

```json
{
  "modo": "remoto",
  "url": "https://seu-endpoint/v1/chat/completions",
  "chave": "SUA_CHAVE",
  "modelo": "seu-modelo",
  "timeoutMs": 20000
}
```

Também é possível configurar em tempo de execução com `configurarIA({ modo, url, chave, modelo, timeoutMs })`. Nenhuma URL ou chave fica fixa no código. Em produção, não embuta segredos no app: use um backend/proxy.

Fluxo de um turno:

```text
ação do jogador
  -> promptBuilder (universo + ficha + resumo + ação)
  -> aiClient.gerarTurno (mock ou remoto)
  -> validarRespostaIA (JSON, tamanhos e limites)
  -> aplicarMudancas / atualizarCampanha (validadores do engine)
  -> salvar personagem + campanha no AsyncStorage
  -> atualizar a tela História
```

Formato exigido da IA:

```json
{
  "narrativa": "string",
  "escolhas": ["string"],
  "mudancas": { "vida": 0, "itens": ["string"] }
}
```

## Persistência

`src/services/gameStorage.js` expõe `salvarPersonagem`, `carregarPersonagem`, `listarPersonagens`, `removerPersonagem`, `salvarCampanha` e `carregarCampanha`, além da fachada `gameStorage`. Para migrar para Firestore, reimplemente essas funções mantendo as assinaturas e o formato dos objetos.

Chaves usadas no AsyncStorage:

```text
@anime-ia/personagens/<personagemId>
@anime-ia/universos/<universoId>/personagens
@anime-ia/campanhas/<personagemId>
```

## Adicionando um universo

1. Crie `src/universes/<id>/` com `config.json`, `npcs.json`, `locais.json` e `prompt.js` seguindo o contrato de `onepiece`.
2. Registre a entrada em `src/universes/index.js`.
3. Opcionalmente, adicione respostas simuladas em `src/mocks/` e registre-as em `PACOTES`.

As telas, o storage, o prompt builder e o engine não contêm referências a One Piece: apenas leem a configuração do `universoId`.

## Publicação

Documentação de loja e privacidade:

- `docs/LOJA.md` — nome, descrições PT/EN, palavras-chave, materiais e Data safety;
- `docs/PRIVACIDADE.md` — política de privacidade bilingue (hospedar em URL pública);
- `docs/CHECKLIST_LOJA.md` — keystore, AAB, Play Console e backup dos saves;
- `docs/VISUAL.md` — direção de arte, paleta, componentes e telas;
- `docs/IMAGENS.md` — modelos de imagem do OpenCode, custos e fila de fallback.

Versão atual: **1.0.0** (versionCode 1). O build de release usa a keystore de
loja quando `ANIMEIA_STORE_FILE` está definido em `~/.gradle/gradle.properties`;
caso contrário, assina com debug apenas para testes locais.

## Anúncios (AdMob)

- Builds comuns (debug e release de teste) usam os IDs oficiais de teste do
  Google definidos em `app.json` e `src/ads/adIds.js`.
- O banner adaptativo fica acima da barra de abas (`src/ads/BannerAnuncio.js`).
- O intersticial premiado aparece como opção na tela de morte
  (`src/ads/ConviteAnuncioPremiado.js`); ao ganhar o prêmio, o personagem volta
  com metade da vida e retoma o combate.
- Para gerar o APK da Play Store com os IDs reais, crie `admob.local.json` na
  raiz (ignorado pelo Git) com `appId`, `banner` e `rewardedInterstitial` e rode
  `node scripts/buildPlayStore.js`. O script troca os IDs apenas durante o
  build e restaura os arquivos de teste ao final.
- Ative a mensagem de privacidade (UMP) no AdMob e mantenha
  `docs/PRIVACIDADE.md` e o Data Safety atualizados antes de publicar.

## Trilha adaptativa (Openverse)

- O Worker expõe `GET /music?humor=leitura|tensao|terror|combate|vitoria|epilogo`
  com faixas CC0/CC-BY da Openverse (previews de áudio, com atribuição).
- Limites da Openverse: anônimo tem 10 buscas/dia (e 1000/dia, 100/min de burst;
  o IP compartilhado do Cloudflare leva 429). Um app OAuth verificado tem
  10.000 buscas/dia e 100/min. O registro recém-criado só passa a contar como
  autenticado depois de clicar no link de verificação enviado por e-mail.
- Segredos do Worker: `OPENVERSE_CLIENT_ID` e `OPENVERSE_CLIENT_SECRET` (criados
  em `api.openverse.org/v1/auth_tokens/register/`). O Worker troca por token
  OAuth e guarda no KV; a chave nunca vai para o APK.
- As playlists ficam no KV sem expirar (até 40 faixas por clima, mescladas a
  cada atualização). Para renovar localmente:
  `node scripts/atualizar-musicas.js --publicar` (usa `openverse.local.json`,
  ignorado pelo Git). O Worker também tenta a Openverse quando a lista tem mais
  de 1 dia e, se falhar, continua servindo a lista salva.
- No app, `audio.js` só toca enquanto a tela de História está em foco e o app
  está aberto. O loop local começa na hora e cobre o carregamento das faixas
  remotas; a próxima faixa é pré-carregada antes do fim; a escolha evita
  repetir as últimas faixas do mesmo clima. Sem rede/faixa, o loop local
  continua. O volume cai para 8% enquanto o narrador fala; créditos em Sobre.
- Com o app minimizado durante a abertura de uma história ou um turno,
  `notificacoesHistoria.js` avisa pelo sistema quando a cena fica pronta, com
  mensagens sorteadas. Usa o mesmo interruptor de notificações de Ajustes e
  depende da permissão de notificações do Android 13+.
