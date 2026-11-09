/**
 * Tiny key-value storage abstraction for the offline learner layer (consumed by
 * the Expo mobile app via the shared `@/lib/*` alias — see apps/mobile/src/shared.ts).
 *
 * The offline outbox and lesson cache persist through this interface, NOT
 * through a concrete native module, so their logic is unit-testable under plain
 * Node (vitest) with the in-memory store below, and runs on-device against the
 * SecureStore-backed adapter in apps/mobile/src/lib/secureStorage.ts (kept in
 * the mobile app so importing the pure logic never pulls in expo-secure-store).
 */
export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** In-memory store for tests + a non-persistent fallback. */
export function createMemoryStore(seed: Record<string, string> = {}): KeyValueStore {
  const map = new Map<string, string>(Object.entries(seed));
  return {
    async getItem(key) {
      return map.has(key) ? (map.get(key) as string) : null;
    },
    async setItem(key, value) {
      map.set(key, value);
    },
    async removeItem(key) {
      map.delete(key);
    },
  };
}

/**
 * Read JSON of type T from the store, returning `fallback` when the key is
 * absent or the stored value is corrupt (never throws — corrupt offline state
 * must degrade, not crash the app).
 */
export async function readJson<T>(store: KeyValueStore, key: string, fallback: T): Promise<T> {
  const raw = await store.getItem(key);
  if (raw == null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Write JSON of type T to the store. */
export async function writeJson<T>(store: KeyValueStore, key: string, value: T): Promise<void> {
  await store.setItem(key, JSON.stringify(value));
}
