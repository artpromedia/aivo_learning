/**
 * SecureStore-backed KeyValueStore for on-device persistence.
 *
 * Isolated in the mobile app (it imports expo-secure-store, a native module).
 * The pure offline logic lives in the shared web lib — apps/web/src/lib/offline
 * — and depends only on the KeyValueStore interface, so it is typechecked +
 * unit-tested in CI without ever loading this native adapter. The mobile app
 * injects this adapter into the OfflineOutbox / LessonCache at runtime.
 *
 * NOTE: expo-secure-store caps each value at ~2KB. The outbox + lesson cache
 * store small JSON envelopes (operation metadata, lesson summaries) which fit
 * comfortably; do NOT cache full media blobs here.
 */
import * as SecureStore from "expo-secure-store";
import type { KeyValueStore } from "@/lib/offline/storage";

export const secureKeyValueStore: KeyValueStore = {
  async getItem(key) {
    return SecureStore.getItemAsync(key);
  },
  async setItem(key, value) {
    await SecureStore.setItemAsync(key, value);
  },
  async removeItem(key) {
    await SecureStore.deleteItemAsync(key);
  },
};
