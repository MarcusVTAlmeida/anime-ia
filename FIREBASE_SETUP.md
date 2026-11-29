# Firebase — integração Android ativa

O app inicia sempre com o Firebase injetado (Android configurado). Se as credenciais
nativas não existirem, o login mostra o aviso e o app continua no modo local/mock.

## Estado atual do projeto

- React Native CLI **0.88.1** (New Architecture ativa), npm (`package-lock.json`).
- Android `applicationId` e `namespace`: **`com.animeia`**.
- `android/app/google-services.json` **presente** (ignorado pelo Git), projeto **`anime-ia-875a7`**, pacote `com.animeia`.
- Plugin `com.google.gms.google-services` **4.5.0** aplicado no Gradle.
- `@react-native-firebase/*` **27.1.1** instalado (app, auth, firestore, functions). Essa versão usa somente a API **modular**; o bootstrap em `src/firebase/index.js` já adapta para o formato que o app espera.
- iOS: `GoogleService-Info.plist` **ausente** e bundle identifier ainda `org.reactjs.native.example.$(PRODUCT_NAME:rfc1034identifier)`. O iOS só deve ser buildado depois de criar o app no Console e adicionar o plist.
- IA em `modo: "funcao"` (`src/ai/config.json`); sem Function/secret ela cai em mock/narrativa segura.

## O que está no repositório

- `src/firebase/index.js`: bootstrap importado em `index.js`; injeta auth, Firestore e Functions.
- `src/services/firebase.js`: adaptador injetável; o resto do app não importa Firebase diretamente.
- `src/services/authService.js`: login/criação de conta por e-mail e senha.
- `src/services/firebaseSync.js`: espelho local→Firestore, fila offline, tombstones e epílogo pendente.
- `firestore.rules`: acesso somente ao próprio `users/{uid}`; nega o restante.
- `firebase.json` + `.firebaserc`: apontam para as rules, `functions/` e o projeto `anime-ia-875a7`.
- `functions/index.js`: Cloud Function `gerarTurnoIA`, autenticada, com validação de payload, rate limit básico e chave via secret.

## Firebase Console — o que falta configurar

1. Projeto `anime-ia-875a7` ✅
2. App Android com applicationId **`com.animeia`** ✅
3. `google-services.json` em `android/app/` ✅
4. Em **Authentication**, habilite o provedor **E-mail/senha**.
5. Crie o banco **Firestore** (produção) na região desejada.
6. Implante as rules: `firebase deploy --only firestore:rules`.
7. Adicione um app **iOS** com o bundle identifier do Xcode e baixe o `GoogleService-Info.plist`.
8. Ative o Cloud Functions e faça o deploy de `gerarTurnoIA`.
9. Cadastre o secret `IA_API_KEY` com a chave do provedor de IA. Ela nunca deve ir para o app.

O `google-services.json` e o `GoogleService-Info.plist` não são versionados (`.gitignore`).
Nenhuma chave de IA é criada, versionada ou embutida no app.

## Inícios compartilhados

A aba **Inícios** publica apenas a abertura da campanha na coleção pública
`sharedStarts` (leitura pública, escrita/remoção pelo autor autenticado). As
escolhas feitas durante a história não são publicadas.

Depois de alterar `firestore.rules`, implante:

```bash
firebase deploy --only firestore:rules
```

Sem Firestore, o app mantém os inícios apenas no `AsyncStorage` local.

## Dependências nativas (já instaladas)

```bash
npm install @react-native-firebase/app @react-native-firebase/auth @react-native-firebase/firestore @react-native-firebase/functions
```

Android:

- classpath `com.google.gms:google-services:4.5.0` em `android/build.gradle`;
- plugin aplicado em `android/app/build.gradle`;
- `google-services.json` em `android/app/`;
- `minSdkVersion` 24 (o RNFB 27 exige 23+);
- rode `npx react-native run-android` para o Gradle processar o JSON. Se o `applicationId` não bater com o pacote do JSON, o build falha com `No matching client found for package name`.

iOS (quando for configurar):

```bash
cd ios
bundle exec pod install
```

- crie o app iOS no Console com o mesmo bundle identifier do Xcode (recomendado trocar para `com.animeia`);
- arraste `GoogleService-Info.plist` para o target **AnimeIA** no Xcode;
- o RNFB 27 exige iOS 15+; sem o plist o app iOS encerra na inicialização.

## Ativar o Firebase no app

Nada a fazer: `index.js` já importa `./src/firebase` e o bootstrap roda uma vez.

```js
// index.js
import './src/firebase';
```

Para usar outra região nas Functions, ajuste `src/firebase/index.js`:

```js
functions: () => getFunctions(undefined, 'southamerica-east1'),
```

## Ativar a Cloud Function de IA

No diretório do projeto:

```bash
firebase login
```

O `.firebaserc` já aponta para `anime-ia-875a7`, então `firebase use --add` não é necessário.

Instale as dependências da Function (pasta separada do app):

```bash
cd functions
npm install
```

Cadastre a chave do provedor somente como secret:

```bash
firebase functions:secrets:set IA_API_KEY
```

A Function usa apenas modelos gratuitos do OpenCode Go, nesta ordem de fallback:

```text
1. hy4-flash-free
2. hungerg-free
3. beam-free
4. iceman-contributor-free
```

Se um modelo falhar por limite, timeout, erro do provedor ou resposta vazia, o próximo é tentado. `IA_PROVEDOR_MODELO` pode escolher um desses modelos gratuitos para começar a fila; modelos pagos são ignorados de propósito.

O `opencode/big-pickle` também é gratuito, mas pertence a outro provedor (`opencode`, não `opencode-go`) e não entra nesse fallback.

Se quiser alterar a URL do provedor, use `IA_PROVEDOR_URL`. Não coloque chave no app.

Deploy:

```bash
firebase deploy --only firestore:rules,functions
```

Depois, confirme em `src/ai/config.json`:

```json
{
  "modo": "funcao",
  "funcaoNome": "gerarTurnoIA",
  "timeoutMs": 30000
}
```

## Modo local/mock

Sem Firebase configurado (ou sem login):

- o login mostra o aviso e o botão **Continuar no modo local**;
- os saves continuam no AsyncStorage;
- a IA continua usando o modo mock.

Com Firebase configurado, mas sem Function implantada/secret, a IA remota falha de forma segura e cai no mock/narrativa segura, sem alterar o mundo.

## Segurança

- Nenhuma chave de provedor de IA no app, no bundle, no `config.json` ou em logs.
- A chave fica no secret `IA_API_KEY` da Cloud Function.
- As Firestore rules permitem apenas `users/{uid}` para o próprio usuário autenticado.
- O modo remoto direto legado só é usado em testes com `configurarIA` em memória; o app não possui chave local nem o importa.
