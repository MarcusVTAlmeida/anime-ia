/**
 * Bootstrap do Firebase para React Native CLI.
 *
 * Importado uma única vez em `index.js`. A configuração nativa vem do
 * `android/app/google-services.json` (Android) e do
 * `ios/AnimeIA/GoogleService-Info.plist` (iOS), nunca deste arquivo.
 *
 * O app continua usando o adaptador injetável de `src/services/firebase.js`,
 * então o restante do código não importa `@react-native-firebase/*` diretamente.
 * Sem esses arquivos nativos, o app permanece em modo local/mock.
 */

import { getAuth } from '@react-native-firebase/auth';
import { getFirestore } from '@react-native-firebase/firestore';
import { getFunctions } from '@react-native-firebase/functions';
import { configurarFirebase } from '../services/firebase';

configurarFirebase({
  auth: () => getAuth(),
  firestore: () => getFirestore(),
  functions: () => getFunctions(),
});
