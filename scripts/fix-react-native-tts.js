/**
 * O react-native-tts 4.1.1 ainda usa Gradle antigo (jcenter/AGP 1.x) e
 * manifest com atributo package, incompatível com AGP/Gradle atuais.
 * Este script aplica o build.gradle e o AndroidManifest modernos após o
 * npm install, mantendo a biblioteca compilável no projeto.
 */
const fs = require('fs');
const path = require('path');

const raiz = path.resolve(__dirname, '..');
const modulo = path.join(raiz, 'node_modules', 'react-native-tts');

if (!fs.existsSync(modulo)) {
  process.exit(0);
}

const gradle = `apply plugin: 'com.android.library'

android {
    namespace 'net.no_mad.tts'
    compileSdk rootProject.ext.compileSdkVersion
    buildToolsVersion rootProject.ext.buildToolsVersion

    defaultConfig {
        minSdk rootProject.ext.minSdkVersion
        targetSdk rootProject.ext.targetSdkVersion
    }
}

repositories {
    mavenCentral()
}

dependencies {
    implementation 'com.facebook.react:react-native:+'
}
`;

const manifest = `<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n</manifest>\n`;

fs.writeFileSync(
  path.join(modulo, 'android', 'build.gradle'),
  gradle,
  'utf8',
);
fs.writeFileSync(
  path.join(modulo, 'android', 'src', 'main', 'AndroidManifest.xml'),
  manifest,
  'utf8',
);

console.log('[fix-tts] react-native-tts ajustado para Gradle/AGP atuais.');
