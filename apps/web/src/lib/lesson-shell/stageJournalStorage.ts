import type { ProtectedJournalStorage } from "@aivo/stage-runtime/learner";

const DATABASE = "aivo-stage-private-v1";
let generation = 0;
const accountGenerations = new Map<string, number>();
function record<T>(mode: IDBTransactionMode, request: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") { reject(new Error("protected_storage_unavailable")); return; }
    const open = indexedDB.open(DATABASE, 1);
    open.onupgradeneeded = () => open.result.createObjectStore("records");
    open.onerror = () => reject(new Error("protected_storage_unavailable"));
    open.onsuccess = () => {
      const db = open.result;
      try {
        const transaction = db.transaction("records", mode);
        const result = request(transaction.objectStore("records"));
        transaction.oncomplete = () => { db.close(); resolve(result.result); };
        transaction.onerror = transaction.onabort = () => { db.close(); reject(new Error("protected_storage_unavailable")); };
      } catch { db.close(); reject(new Error("protected_storage_unavailable")); }
    };
  });
}
export function createBrowserStageJournalStorage(owner: string): ProtectedJournalStorage {
  const epoch = generation;
  const accountId = (JSON.parse(owner) as [string])[0];
  const accountEpoch = accountGenerations.get(accountId) ?? 0;
  const assertActive = () => { if (epoch !== generation || accountEpoch !== (accountGenerations.get(accountId) ?? 0)) throw new Error("account_changed"); };
  const lock = async <T,>(key: string, work: () => Promise<T>): Promise<T> => {
    assertActive();
    if (typeof navigator === "undefined" || !navigator.locks) throw new Error("exclusive_storage_unavailable");
    return navigator.locks.request(`aivo.stage.${owner}.${key}`, async () => { assertActive(); return work(); });
  };
  const encryptionKey = () => lock("encryption-key", async () => {
    const keyId = `key:${owner}`;
    const existing = await record<CryptoKey | undefined>("readonly", (store) => store.get(keyId));
    if (existing) return existing;
    const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    assertActive();
    await record("readwrite", (store) => { assertActive(); return store.put(key, keyId); });
    return key;
  });
  return {
    encrypted: true,
    withLock: lock,
    async getItem(key) {
      assertActive();
      const value = await record<{ iv: Uint8Array; ciphertext: ArrayBuffer } | undefined>("readonly", (store) => store.get(`data:${owner}:${key}`));
      if (!value) return null;
      const secret = await encryptionKey();
      assertActive();
      const bytes = await crypto.subtle.decrypt({ name: "AES-GCM", iv: new Uint8Array(value.iv), additionalData: new TextEncoder().encode(`${owner}:${key}`) }, secret, value.ciphertext);
      assertActive();
      return new TextDecoder().decode(bytes);
    },
    async setItem(key, value) {
      const secret = await encryptionKey();
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(`${owner}:${key}`) }, secret, new TextEncoder().encode(value));
      assertActive();
      await record("readwrite", (store) => { assertActive(); return store.put({ iv, ciphertext }, `data:${owner}:${key}`); });
    },
    async removeItem(key) { assertActive(); await record("readwrite", (store) => { assertActive(); return store.delete(`data:${owner}:${key}`); }); },
  };
}
export async function purgeBrowserStageJournals(accountId?: string): Promise<void> {
  if (accountId) accountGenerations.set(accountId, (accountGenerations.get(accountId) ?? 0) + 1);
  else generation += 1;
  if (typeof indexedDB === "undefined") return;
  if (!accountId) { await record("readwrite", (store) => store.clear()).catch(() => {}); return; }
  const prefix = `[${JSON.stringify(accountId)},`;
  const keys = await record("readonly", (store) => store.getAllKeys()).catch(() => []);
  await Promise.all(keys.filter((key) => typeof key === "string" && (key.startsWith(`key:${prefix}`) || key.startsWith(`data:${prefix}`))).map((key) => record("readwrite", (store) => store.delete(key))));
}
