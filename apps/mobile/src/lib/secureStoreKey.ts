/**
 * SecureStore key contract for the durable KeyValueStore adapter (P04).
 *
 * WHY: expo-secure-store (15.0.8, pinned in package-lock.json) rejects every
 * key outside /^[\w.-]+$/ — `ensureValidKey` throws "Invalid key provided to
 * SecureStore. Keys must not be empty and contain only alphanumeric
 * characters, ".", "-", and "_"." before the native call. The offline
 * primitives persist under keys like "@aivo/outbox", "@aivo/lesson_cache",
 * "@aivo/assessment-submit-outbox", "@aivo/iep-canonical-cache" and the
 * Focus / lesson-lock stores' "@aivo/…" keys, so on a device every read,
 * write and size() of those stores threw and every caller's `.catch(() =>
 * {})` swallowed it: nothing was ever durable. Nightly 35815707186 shows it
 * — the lesson-completion card promised "your work is saved on this device"
 * while 136 s of 0.5 s-sampled view hierarchies never once showed the
 * offline banner the queued completion must raise (the queue could not be
 * written, so its depth stayed 0). The jest setup mocks SecureStore with a
 * permissive fake, which is why no suite noticed.
 *
 * THE MAPPING: a key SecureStore already accepts passes through UNCHANGED
 * (everything persisted today keeps its key — no migration). Any other key
 * is encoded under a reserved prefix, character by character: [A-Za-z0-9.-]
 * stay, every other code point becomes `_<hex>_`. Because `_` itself is
 * always escaped inside the encoding and the prefix is never passed through,
 * the mapping is injective: two different logical keys can never share a
 * SecureStore slot. Keys that could not be written before hold no data, so
 * nothing needs to be carried over.
 *
 * Pure and dependency-free (the node test battery imports it directly).
 */

/** expo-secure-store 15.0.8 `isValidKey` (src/SecureStore.ts). */
export const SECURE_STORE_KEY_RE = /^[\w.-]+$/;

/** Reserved namespace for encoded keys; a raw key with this prefix is encoded too. */
export const ENCODED_KEY_PREFIX = "aivo.enc.";

const KEEP = /[A-Za-z0-9.-]/;

/** The SecureStore slot for a logical store key (identity for keys SecureStore accepts). */
export function secureStoreKey(key: string): string {
  if (SECURE_STORE_KEY_RE.test(key) && !key.startsWith(ENCODED_KEY_PREFIX)) return key;
  let out = ENCODED_KEY_PREFIX;
  for (const ch of key) {
    out += KEEP.test(ch) ? ch : `_${(ch.codePointAt(0) as number).toString(16)}_`;
  }
  return out;
}

/** The subset of expo-secure-store this adapter uses. */
export interface SecureStoreLike {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

/** Structural twin of apps/web/src/lib/offline/storage.ts KeyValueStore. */
export interface SecureKeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** KeyValueStore over SecureStore that can hold ANY logical key. */
export function createSecureKeyValueStore(store: SecureStoreLike): SecureKeyValueStore {
  return {
    getItem: (key) => store.getItemAsync(secureStoreKey(key)),
    setItem: async (key, value) => {
      await store.setItemAsync(secureStoreKey(key), value);
    },
    removeItem: async (key) => {
      await store.deleteItemAsync(secureStoreKey(key));
    },
  };
}
