# Checklist técnico de publicação

Passo a passo para gerar o **Android App Bundle (AAB)** assinado e publicar na
Google Play. O build de release precisa de uma cópia do projeto em caminho sem
acento (ex.: `C:\dev\anime-ia`); o Gradle/React Native pode falhar no caminho
com acento.

## 0. Antes de encostar no build (bloqueios)

- [ ] **Direitos de uso (IP):** decidir a questão de `docs/LOJA.md` (projeto de
      fã, licença ou universos originais). As artes oficiais dos 5 animes e os
      nomes/personagens canônicos estão no app e no repositório público. A Play
      exige que você tenha direito de usar o conteúdo; risco de remoção/DMCA.
- [ ] **Keystore de loja** criada e configurada (seção 2). Sem ela o release
      usa a chave de debug e o script de loja recusa gerar o pacote.
- [ ] **Política de privacidade em URL pública** (ex.: GitHub Pages a partir de
      `docs/PRIVACIDADE.md`). A Play exige link acessível sem login.
- [ ] **URL pública de exclusão de conta** (pode ser a mesma página, com a
      seção de exclusão). A Play exige um caminho web além da exclusão no app.
- [ ] **AdMob:** app e blocos reais criados, pagamento configurado, mensagem de
      privacidade (UMP) ativada no console, IDs reais em `admob.local.json`
      (ignorado pelo Git) e confirmar o formato do bloco de banner.
- [ ] **Data safety** preenchido conforme `docs/LOJA.md`, incluindo Google
      AdMob (ID de publicidade/dispositivo) e perfil (nome/foto).
- [ ] **App access** na Play Console: como o jogo pode ser testado. O modo
      convidado usa narração local de emergência; o ideal é fornecer uma
      **conta de teste** com e-mail/senha funcionando (o Worker de IA precisa
      estar de pé durante toda a revisão).
- [ ] **Notas para revisão:** explicar que o app é um RPG de texto com
      conteúdo gerado por IA + UGC moderado (denúncia de cena e de início
      compartilhado, bloqueio de autor, aceite de termos antes de publicar).
- [ ] **Materiais da ficha:** ícone 512×512, feature graphic 1024×500,
      screenshots reais do app (6–8, mínimo 1080×1920), textos revisados de
      `docs/LOJA.md`.
- [ ] **Classificação IARC** e questionário de conteúdo (violência fantasia,
      linguagem, UGC, anúncios).
- [ ] **Teste fechado:** conta pessoal nova geralmente exige 12 testadores por
      14 dias antes de Produção.

## 1. Ambiente

JDK 17 e Android SDK já foram usados neste projeto. Para rebuildar em outra
máquina:

```powershell
winget install --id Microsoft.OpenJDK.17 -e
winget install --id Google.AndroidStudio -e
sdkmanager "platform-tools" "platforms;android-36" "build-tools;36.0.0" "ndk;27.1.12297006"
```

Copie o projeto para um caminho simples (sem acento):

```powershell
robocopy "C:\caminho\anime-ia" "C:\dev\anime-ia" /E /XD .git backups .gradle node_modules build
cd C:\dev\anime-ia
npm install
```

## 2. Criar e configurar a keystore de loja

```powershell
keytool -genkeypair -v -storetype PKCS12 `
  -keystore animeia-release.keystore `
  -alias animeia -keyalg RSA -keysize 2048 -validity 10000
```

Crie/edite `%USERPROFILE%\.gradle\gradle.properties` (fora do Git):

```properties
ANIMEIA_STORE_FILE=C:\\dev\\animeia-release.keystore
ANIMEIA_STORE_PASSWORD=SUA_SENHA
ANIMEIA_KEY_ALIAS=animeia
ANIMEIA_KEY_PASSWORD=SUA_SENHA
```

Guarde a keystore e as senhas em backup seguro: sem ela não é possível enviar
atualizações do app.

## 3. Gerar o AAB da Play Store (IDs reais do AdMob)

Crie `admob.local.json` na raiz (ignorado pelo Git):

```json
{
  "appId": "ca-app-pub-SEU_APP_ID",
  "banner": "ca-app-pub-SEU_BANNER",
  "rewardedInterstitial": "ca-app-pub-SEU_PREMIADO"
}
```

Rode a partir da cópia sem acento:

```powershell
cd C:\dev\anime-ia
node scripts\buildPlayStore.js
```

O script troca `app.json` e `src/ads/adIds.js` pelos IDs reais só durante o
build, gera **AAB + APK** e restaura os arquivos de teste no final. Saídas:

- `android/app/build/outputs/bundle/release/app-release.aab` (enviar à Play)
- `android/app/build/outputs/apk/release/app-release.apk` (teste local)

Para um teste local com assinatura de debug (nunca enviar à Play):

```powershell
node scripts\buildPlayStore.js --permitir-assinatura-debug
```

Builds normais (sem o script) usam os IDs oficiais de teste do Google.

## 4. Publicar no Firebase

```powershell
npx firebase-tools deploy --only firestore:rules
```

As regras cobrem `users/{uid}`, `sharedStarts`, `rankingDesafios`,
`denunciasInicios` e `denunciasConteudo`. O Worker da Cloudflare precisa estar
publicado e com os secrets (`FIREBASE_API_KEY`, `OPENCODE_API_KEY`) ativos.

## 5. Play Console

1. Crie o app com o pacote `com.animeia` e envie o AAB em **Teste interno**.
2. Preencha a ficha (`docs/LOJA.md`), ícone, feature graphic e screenshots.
3. **Anúncios:** marcar que o app contém anúncios.
4. **Data safety:** declarar e-mail, nome, foto de perfil, conteúdo do jogo,
   IDs de dispositivo/publicidade do AdMob e denúncias; exclusão disponível no
   app e na URL pública; tráfego criptografado.
5. **Classificação indicativa:** questionário IARC (violência fantasia leve,
   conteúdo gerado por IA, UGC, anúncios, sem compras).
6. **Política de privacidade** e **exclusão de conta:** colar as URLs públicas.
7. **App access:** fornecer conta de teste ou instruções claras (o modo
   convidado é offline).
8. Valide no teste interno: login, convidado, criação, turno, desafio,
   compartilhamento, denúncia de cena/início, bloqueio de autor, anúncio
   premiado ao morrer, perfil (foto/nome/e-mail/senha) e exclusão de conta.
9. Promova para **Teste fechado** (12 testadores por 14 dias, se exigido) e
   depois **Produção**.

## 6. Versionamento

- `package.json`: `1.0.0`
- `android/app/build.gradle`: `versionName "1.0.0"`, `versionCode 1`
- Cada envio à loja precisa de `versionCode` novo (2, 3, ...).
- Nunca reutilize um `versionCode` já enviado.

## 7. Pendências conhecidas antes da produção

- [ ] Assinatura real de loja configurada.
- [ ] URLs públicas da política de privacidade e da exclusão de conta.
- [ ] Revisão de direitos de uso (IP) das artes e universos.
- [ ] Teste ao vivo do anúncio premiado e da tela de conta logada no APK final.
- [ ] Teste do AAB/APK final em aparelho real (não só Metro/debug).
- [ ] Definir prazo/canal de resposta para denúncias e revisar
      `denunciasInicios` / `denunciasConteudo` no console do Firebase.
- [ ] Conferir no Play Console a declaração de alarmes exatos, se solicitada
      (permissão `SCHEDULE_EXACT_ALARM` vem do Notifee para lembretes diários).
