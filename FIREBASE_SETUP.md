# Firebase — integração preparada

O app continua funcionando em modo local/mock por padrão. A integração Firebase está desativada até que os arquivos nativos, dependências e serviços sejam configurados.

## Estado atual do projeto

- React Native CLI **0.88.1**
- npm (`package-lock.json`)
- Android `applicationId` exato: **`com.animeia`**
- Android `namespace`: **`com.animeia`**
- iOS bundle identifier atual: `org.reactjs.native.example.$(PRODUCT_NAME:rfc1034identifier)`
- Não existe `android/app/google-services.json`
- Não existe `ios/AnimeIA/GoogleService-Info.plist`
- Não há dependências `@react-native-firebase/*` instaladas
- O app começa em `modo: "mock"` em `src/ai/config.json`

## O que já está no repositório

- `src/services/firebase.js`: adaptador injetável para auth, Firestore e Functions.
- `src/services/authService.js`: login/criação de conta por e-mail e senha via Firebase injetado.
- `src/services/firebaseSync.js`: espelho local→Firestore, fila offline, tombstones e epílogo pendente.
- `firestore.rules`: acesso somente ao próprio `users/{uid}`; nega o restante.
- `firebase.json`: aponta para as rules e para `functions/`.
- `functions/index.js`: Cloud Function `gerarTurnoIA`, autenticada, com validação de payload, rate limit básico e chave via secret.
- `src/firebase/firebase.local.example.js`: bootstrap de exemplo para injetar Firebase no app.

## Firebase Console — o que falta configurar

1. Crie ou selecione um projeto no Firebase Console.
2. Adicione um app Android com applicationId **`com.animeia`**.
3. Baixe o `google-services.json` e coloque em:
   - `android/app/google-services.json`
4. Adicione um app iOS com o bundle identifier configurado no Xcode.
5. Baixe o `GoogleService-Info.plist` e adicione ao projeto iOS em:
   - `ios/AnimeIA/GoogleService-Info.plist`
6. Em **Authentication**, habilite o provedor **E-mail/senha**.
7. Crie o banco **Firestore**.
8. Implante as rules deste repositório.
9. Ative o Cloud Functions e faça o deploy de `gerarTurnoIA`.
10. Cadastre o secret `IA_API_KEY` com a chave do provedor de IA. Ela nunca deve ir para o app.

Não criei `.firebaserc`, project ID, `google-services.json`, plist, secrets ou chaves fictícias.

## Dependências nativas

Instale (compatível com React Native CLI; não use Expo):

```bash
npm install @react-native-firebase/app @react-native-firebase/auth @react-native-firebase/firestore @react-native-firebase/functions
```

Android:

- adicione o plugin `com.google.gms.google-services` ao Gradle;
- mantenha `google-services.json` em `android/app/`;
- o `.gitignore` já protege esse arquivo.

iOS:

```bash
cd ios
bundle exec pod install
```

- adicione `GoogleService-Info.plist` ao target no Xcode.

Consulte a documentação da versão instalada de `@react-native-firebase` para os ajustes nativos exatos. Eles não foram ativados agora para não quebrar o build sem configuração.

## Ativar o Firebase no app

1. Copie o bootstrap:

```bash
cp src/firebase/firebase.local.example.js src/firebase/firebase.local.js
```

2. No topo de `index.js`, importe:

```js
import './src/firebase/firebase.local';
```

3. Rode novamente o app.

O arquivo `src/firebase/firebase.local.js` está no `.gitignore`.

## Ativar a Cloud Function de IA

No diretório do projeto:

```bash
firebase login
firebase use --add
```

O `firebase use --add` cria o `.firebaserc` com o project ID escolhido. Não versione IDs/secrets sem revisar a política do projeto.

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

Depois, no app:

```json
{
  "modo": "funcao",
  "funcaoNome": "gerarTurnoIA",
  "timeoutMs": 30000
}
```

em `src/ai/config.json`.

## Modo local/mock

Sem Firebase configurado:

- o login mostra o aviso e o botão **Continuar no modo local**;
- os saves continuam no AsyncStorage;
- a IA continua usando o modo mock.

Com Firebase configurado, mas sem Function implantada/secret, a IA remota falha de forma segura e cai no mock/narrativa segura, sem alterar o mundo.

## Segurança

- Nenhuma chave de provedor de IA no app, no bundle, no `config.json` ou em logs.
- A chave fica no secret `IA_API_KEY` da Cloud Function.
- As Firestore rules permitem apenas `users/{uid}` para o próprio usuário autenticado.
- O modo remoto direto legado só é usado em testes com `configurarIA` em memória; o app não possui chave local nem o importa.
