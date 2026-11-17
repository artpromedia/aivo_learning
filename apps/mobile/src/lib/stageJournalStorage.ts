import * as Crypto from "expo-crypto";
import type { ProtectedJournalStorage } from "@aivo/stage-runtime/learner";
import { chunkedSecureKeyValueStore as storage } from "./chunkedSecureKeyValueStore";

const REGISTRY = "aivo.stage.private.registry.v1";
const locks = new Map<string, Promise<unknown>>();
let generation = 0;
const accountGenerations = new Map<string, number>();
function locked<T>(key: string, work: () => Promise<T>): Promise<T> {
  const next = (locks.get(key) ?? Promise.resolve()).catch(() => {}).then(work);
  locks.set(key, next);
  return next.finally(() => { if (locks.get(key) === next) locks.delete(key); });
}
async function registered(): Promise<string[]> {
  const raw = await storage.getItem(REGISTRY);
  if (!raw) return [];
  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value) || value.length > 128 || value.some((item) => typeof item !== "string" || !/^aivo\.stage\.private\.[a-f0-9]{64}(?:\.[a-f0-9]{64})?$/.test(item))) throw new Error("protected_registry_invalid");
  return value;
}
export function createNativeStageJournalStorage(owner: string): ProtectedJournalStorage {
  const epoch = generation;
  const accountId = (JSON.parse(owner) as [string])[0];
  const accountEpoch = accountGenerations.get(accountId) ?? 0;
  const assertActive = () => { if (epoch !== generation || accountEpoch !== (accountGenerations.get(accountId) ?? 0)) throw new Error("account_changed"); };
  const keyFor = async (key: string) => `aivo.stage.private.${await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, accountId)}.${await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${owner}:${key}`)}`;
  return {
    encrypted: true,
    withLock: (key, work) => locked(`${owner}:${key}`, async () => { assertActive(); return work(); }),
    async getItem(key) { assertActive(); const value = await storage.getItem(await keyFor(key)); assertActive(); return value; },
    async setItem(key, value) {
      const id = await keyFor(key);
      await locked(REGISTRY, async () => {
        assertActive();
        const entries = await registered();
        if (!entries.includes(id)) {
          if (entries.length >= 128) throw new Error("protected_storage_full");
          await storage.setItem(REGISTRY, JSON.stringify([...entries, id]));
        }
        assertActive(); await storage.setItem(id, value);
      });
    },
    async removeItem(key) {
      const id = await keyFor(key);
      await locked(REGISTRY, async () => {
        assertActive(); await storage.removeItem(id);
        await storage.setItem(REGISTRY, JSON.stringify((await registered()).filter((entry) => entry !== id)));
      });
    },
  };
}
export async function purgeNativeStageJournals(accountId?: string): Promise<void> {
  if (accountId) accountGenerations.set(accountId, (accountGenerations.get(accountId) ?? 0) + 1);
  else generation += 1;
  const prefix = accountId ? `aivo.stage.private.${await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, accountId)}.` : null;
  await locked(REGISTRY, async () => {
    const entries = await registered();
    const remove = entries.filter((id) => !prefix || id.startsWith(prefix) || id.split(".").length === 4);
    for (const id of remove) await storage.removeItem(id);
    const keep = entries.filter((id) => !remove.includes(id));
    if (keep.length) await storage.setItem(REGISTRY, JSON.stringify(keep));
    else await storage.removeItem(REGISTRY);
  });
}
