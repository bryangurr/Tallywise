import 'react-native-url-polyfill/auto';
import * as Crypto from 'expo-crypto';

if (!globalThis.crypto?.randomUUID)
  Object.defineProperty(globalThis, 'crypto', {
    value: { randomUUID: Crypto.randomUUID, getRandomValues: Crypto.getRandomValues },
    configurable: true,
  });
