/* eslint-env node */
/**
 * Gera o AAB (Play Store) e o APK de teste com os IDs reais do AdMob guardados
 * em admob.local.json (arquivo ignorado pelo Git). Durante o build, o app.json
 * e src/ads/adIds.js são trocados pelos IDs reais e restaurados no final; se o
 * build falhar, os arquivos originais também são restaurados.
 *
 * Rode a partir de uma cópia em caminho sem acento (ex.: C:\dev\anime-ia).
 * Sem a keystore de loja configurada (ANIMEIA_STORE_FILE no
 * ~/.gradle/gradle.properties), o script recusa gerar o pacote; use
 * --permitir-assinatura-debug apenas para testes locais.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const raiz = path.resolve(__dirname, '..');
const localPath = path.join(raiz, 'admob.local.json');
const appJsonPath = path.join(raiz, 'app.json');
const adIdsPath = path.join(raiz, 'src', 'ads', 'adIds.js');
const androidDir = path.join(raiz, 'android');
const gradlew = path.join(
  androidDir,
  process.platform === 'win32' ? 'gradlew.bat' : 'gradlew',
);

function validar() {
  if (!fs.existsSync(localPath)) {
    throw new Error(
      'Crie admob.local.json com appId, banner e rewardedInterstitial.',
    );
  }
  const local = JSON.parse(fs.readFileSync(localPath, 'utf8'));
  if (!/^ca-app-pub-\d+~\d+$/.test(String(local.appId || ''))) {
    throw new Error('admob.local.json: appId inválido.');
  }
  for (const chave of ['banner', 'rewardedInterstitial']) {
    if (!/^ca-app-pub-\d+\/\d+$/.test(String(local[chave] || ''))) {
      throw new Error(`admob.local.json: ${chave} inválido.`);
    }
  }
  return local;
}

function lerArquivo(caminho) {
  try {
    return fs.readFileSync(caminho, 'utf8');
  } catch {
    return '';
  }
}

function temAssinaturaDeLoja() {
  const props = [
    path.join(androidDir, 'gradle.properties'),
    path.join(
      process.env.USERPROFILE || process.env.HOME || '',
      '.gradle',
      'gradle.properties',
    ),
  ]
    .map(lerArquivo)
    .join('\n');
  return (
    /^\s*ANIMEIA_STORE_FILE\s*=/m.test(props) ||
    Boolean(process.env.ORG_GRADLE_PROJECT_ANIMEIA_STORE_FILE)
  );
}

const permitirDebug = process.argv.includes('--permitir-assinatura-debug');
const argumentosExtras = process.argv
  .slice(2)
  .filter(arg => arg !== '--permitir-assinatura-debug');

const local = validar();

if (!temAssinaturaDeLoja() && !permitirDebug) {
  console.error(
    'Keystore de loja não configurada: defina ANIMEIA_STORE_FILE (e as demais propriedades ANIMEIA_*) em ~/.gradle/gradle.properties. Para testar localmente com assinatura de debug, use --permitir-assinatura-debug.',
  );
  process.exit(1);
}

const appOriginal = fs.readFileSync(appJsonPath, 'utf8');
const idsOriginais = fs.readFileSync(adIdsPath, 'utf8');
let codigo = 1;

try {
  const app = JSON.parse(appOriginal);
  app['react-native-google-mobile-ads'] = {
    ...(app['react-native-google-mobile-ads'] || {}),
    android_app_id: local.appId,
  };
  fs.writeFileSync(appJsonPath, `${JSON.stringify(app, null, 2)}\n`);
  fs.writeFileSync(
    adIdsPath,
    [
      '// Gerado temporariamente por scripts/buildPlayStore.js; não commitar.',
      `export const BANNER_AD_UNIT_ID = '${local.banner}';`,
      `export const REWARDED_INTERSTITIAL_AD_UNIT_ID = '${local.rewardedInterstitial}';`,
      '',
    ].join('\n'),
  );

  const resultado = spawnSync(
    gradlew,
    [
      'bundleRelease',
      'assembleRelease',
      '-PreactNativeArchitectures=arm64-v8a',
      ...argumentosExtras,
    ],
    {
      cwd: androidDir,
      stdio: 'inherit',
      shell: process.platform === 'win32',
      env: process.env,
    },
  );
  codigo = resultado.status ?? 1;
  if (codigo === 0) {
    console.log(
      'AAB: android/app/build/outputs/bundle/release/app-release.aab',
    );
    console.log(
      'APK de teste: android/app/build/outputs/apk/release/app-release.apk',
    );
    if (!temAssinaturaDeLoja()) {
      console.warn(
        'Aviso: pacote assinado com a chave de debug (use --permitir-assinatura-debug só para testes).',
      );
    }
  }
} finally {
  fs.writeFileSync(appJsonPath, appOriginal);
  fs.writeFileSync(adIdsPath, idsOriginais);
}

process.exit(codigo);
