import 'react-native-url-polyfill/auto';
import { registerRootComponent } from 'expo';
import * as Crypto from 'expo-crypto';
import App from './src/App';

if (!globalThis.crypto?.randomUUID)
  Object.defineProperty(globalThis, 'crypto', {
    value: { randomUUID: Crypto.randomUUID, getRandomValues: Crypto.getRandomValues },
    configurable: true,
  });
registerRootComponent(App);
