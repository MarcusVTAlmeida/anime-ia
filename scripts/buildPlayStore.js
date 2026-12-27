/* eslint-env node */
/**
 * Gera o APK da Play Store com os IDs reais do AdMob guardados em
 * admob.local.json (arquivo ignorado pelo Git). Durante o build, o app.json e
 * src/ads/adIds.js são trocados pelos IDs reais e restaurados no final; se o
 * build falhar, os arquivos originais também são restaurados.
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

const local = validar();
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
      'assembleRelease',
      '-PreactNativeArchitectures=arm64-v8a',
      ...process.argv.slice(2),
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
      'APK da Play Store gerado em android/app/build/outputs/apk/release/app-release.apk',
    );
  }
} finally {
  fs.writeFileSync(appJsonPath, appOriginal);
  fs.writeFileSync(adIdsPath, idsOriginais);
}

process.exit(codigo);
