import { TestIds } from 'react-native-google-mobile-ads';

// IDs de teste oficiais do Google. O build da Play Store usa
// scripts/buildPlayStore.js, que troca este arquivo temporariamente pelos IDs
// reais guardados em admob.local.json (fora do Git).
export const BANNER_AD_UNIT_ID = TestIds.ADAPTIVE_BANNER;
export const REWARDED_INTERSTITIAL_AD_UNIT_ID =
  TestIds.REWARDED_INTERSTITIAL;
