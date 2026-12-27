# Checklist técnico de publicação

Passo a passo para gerar o **Android App Bundle (AAB)** assinado e publicar na
Google Play. Hoje o projeto **ainda não tem Android SDK/JDK instalados** nesta
máquina; por isso o card em imagem e o build de loja ficam para quando isso for
feito.

## 0. Antes de encostar no build

- [ ] Decidir a questão de IP em `docs/LOJA.md` (fã, licença ou universos
      originais).
- [ ] Fazer backup dos saves locais (veja abaixo) — reinstalar o app pode
      apagar o AsyncStorage.
- [ ] Publicar a política de privacidade em URL pública
      (`docs/PRIVACIDADE.md` → GitHub Pages) e guardar o link.
- [ ] Preparar ícone, feature graphic e screenshots (`docs/LOJA.md`).
- [ ] Implementar “Denunciar” nos inícios compartilhados (UGC).

### Backup dos saves locais (build de desenvolvimento)

```powershell
adb exec-out run-as com.animeia tar -cf - databases files > animeia-backup.tar
```

Restaurar depois de reinstalar:

```powershell
adb push animeia-backup.tar /data/local/tmp/
adb shell run-as com.animeia tar -xf /data/local/tmp/animeia-backup.tar
```

## 1. Instalar JDK e Android SDK

```powershell
winget install --id Microsoft.OpenJDK.17 -e
winget install --id Google.AndroidStudio -e
```

Depois de instalar, defina:

```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:Path = "$env:ANDROID_HOME\platform-tools;$env:ANDROID_HOME\cmdline-tools\latest\bin;$env:Path"
```

Instale as plataformas exigidas (confira `android/build.gradle`):

```powershell
sdkmanager "platform-tools" "platforms;android-36" "build-tools;36.0.0" "ndk;27.1.12297006"
```

> **Caminho com acento:** o projeto está em `...\Projeto Padrão\...`. Builds
> Android podem falhar com caminhos não-ASCII. Para o build de loja, copie o
> repositório para um caminho simples (ex.: `C:\dev\anime-ia`) e rode o Gradle
> de lá.

## 2. Criar e configurar a keystore de loja

```powershell
keytool -genkeypair -v -storetype PKCS12 `
  -keystore animeia-release.keystore `
  -alias animeia -keyalg RSA -keysize 2048 -validity 10000
```

Crie/edite `%USERPROFILE%\.gradle\gradle.properties`:

```properties
ANIMEIA_STORE_FILE=C:\\dev\\animeia-release.keystore
ANIMEIA_STORE_PASSWORD=SUA_SENHA
ANIMEIA_KEY_ALIAS=animeia
ANIMEIA_KEY_PASSWORD=SUA_SENHA
```

O `android/app/build.gradle` já lê essas propriedades e usa a assinatura de
release quando `ANIMEIA_STORE_FILE` existe. Sem ela, o release continua usando
a assinatura de debug — **não publique esse APK**.

## 3. Gerar o AAB

```powershell
cd C:\dev\anime-ia\android
.\gradlew.bat clean bundleRelease
```

Saída: `android/app/build/outputs/bundle/release/app-release.aab`

Teste local antes de subir:

```powershell
.\gradlew.bat assembleRelease
adb install -r app\build\outputs\apk\release\app-release.apk
```

## 4. Play Console

1. Publique as regras do Firestore (denúncias e inícios):

   ```powershell
   firebase deploy --only firestore:rules
   ```

2. Crie o app com o pacote `com.animeia`.
3. Preencha ficha (textos em `docs/LOJA.md`), ícone, feature graphic e
   screenshots.
4. **Data safety**: use a seção de segurança de dados de `docs/LOJA.md`.
5. **Classificação indicativa**: questionário IARC (violência fantasia,
   conteúdo gerado por usuário, sem compras).
6. **Política de privacidade**: cole a URL pública.
7. **Público-alvo**: 12+; não direcionado a crianças.
8. Envie o AAB em **Teste interno**; valide login, convidado, criação, turno,
   desafio, compartilhamento e exclusão.
9. Promova para **Teste fechado** (contas pessoais novas geralmente exigem 12
   testadores por 14 dias) e depois **Produção**.

## 5. Versionamento

- `package.json`: `1.0.0`
- `android/app/build.gradle`: `versionName "1.0.0"`, `versionCode 1`
- Cada envio à loja precisa de `versionCode` novo (2, 3, ...).
- Nunca reutilize um `versionCode` já enviado.

## 6. Pendências conhecidas antes da produção

- [ ] Assinatura real de loja configurada.
- [ ] Ícone/splash definitivos.
- [x] Botão de denúncia nos inícios compartilhados.
- [ ] Link público da política de privacidade.
- [ ] Revisão de IP (One Piece).
- [ ] Teste em aparelho real do AAB (não só Metro/debug).
- [ ] Remover logs de desenvolvimento se necessário (`__DEV__` já limita).
- [ ] Definir prazo/canal de resposta para denúncias e revisar
      `denunciasInicios` no console do Firebase.
