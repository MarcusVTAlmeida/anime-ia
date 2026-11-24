// Exemplo de bootstrap Firebase para React Native CLI (sem Expo).
//
// 1. Instale @react-native-firebase/app, auth, firestore e functions.
// 2. Copie este arquivo para src/firebase/firebase.local.js.
// 3. Importe o arquivo local no topo de index.js:
//      import './src/firebase/firebase.local';
// 4. firebase.local.js é ignorado pelo Git e não deve conter chaves de IA.
//    A chave do provedor de IA fica no secret IA_API_KEY da Cloud Function.

import auth from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';
import functions from '@react-native-firebase/functions';
import { configurarFirebase } from '../services/firebase';

configurarFirebase({
  auth,
  firestore,
  functions,
});
