import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * On-device teaching-studio state (a Muse artifact, Echo's practice mode and
 * AAC draft) that must outlive a process restart. Keys are scoped to the
 * signed-in account and purged with the learner's other durable stores, so
 * one learner's work never shows up for the next on a shared device.
 */
let account: string | null = null;
const MAX_BYTES = 16_000;
const prefix = (accountId: string | null) => `aivo.teaching-studio.${encodeURIComponent(accountId ?? "anonymous")}.`;

export function setTeachingStudioAccount(accountId: string | null): void {
  account = accountId;
}

export async function readTeachingStudioState(key: string): Promise<unknown> {
  try {
    const raw = await AsyncStorage.getItem(prefix(account) + key);
    return raw ? JSON.parse(raw) as unknown : null;
  } catch {
    return null;
  }
}

// Writes to one key run in call order, so an older draft can't land last.
const pending = new Map<string, Promise<boolean>>();
// Bumped by a purge: a write queued before it never lands after it.
const generations = new Map<string, number>();

/** False when the state could not be stored (too large, purged or storage failed). */
export function writeTeachingStudioState(key: string, value: unknown): Promise<boolean> {
  const scope = prefix(account);
  const generation = generations.get(scope) ?? 0;
  const storageKey = scope + key;
  let raw: string;
  try {
    raw = JSON.stringify(value);
  } catch {
    return Promise.resolve(false);
  }
  if (raw.length > MAX_BYTES) return Promise.resolve(false);
  const write = (pending.get(storageKey) ?? Promise.resolve())
    .then(async () => {
      if ((generations.get(scope) ?? 0) !== generation) return false;
      await AsyncStorage.setItem(storageKey, raw);
      return true;
    })
    .catch(() => false);
  pending.set(storageKey, write);
  void write.then(() => { if (pending.get(storageKey) === write) pending.delete(storageKey); });
  return write;
}

export async function purgeTeachingStudioState(accountId: string | null): Promise<void> {
  const scope = prefix(accountId);
  generations.set(scope, (generations.get(scope) ?? 0) + 1);
  await Promise.all([...pending].filter(([key]) => key.startsWith(scope)).map(([, write]) => write));
  const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(scope));
  if (keys.length) await AsyncStorage.multiRemove(keys);
}
