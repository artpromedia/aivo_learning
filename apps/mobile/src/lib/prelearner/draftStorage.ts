import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { createSecureDraftStorage } from "./secureDraftChunks";

// Only random generations, hashed record addresses and chunk counts go in AsyncStorage.
// Questionnaire answers, evidence, names and cursor are held entirely in OS secure storage.
export const nativeDraftStorage = createSecureDraftStorage({
  metadata: AsyncStorage,
  secret: {
    get: (key) => SecureStore.getItemAsync(key),
    put: (key, value) =>
      SecureStore.setItemAsync(key, value, {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      }),
    erase: (key) => SecureStore.deleteItemAsync(key),
  },
  digest: (text) =>
    Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text),
  random: () => Crypto.randomUUID(),
});
