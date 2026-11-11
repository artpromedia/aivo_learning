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

/** False when the state could not be stored (too large or storage failed). */
// Writes to one key run in call order, so an older draft can't land last.
const pending = new Map<string, Promise<unknown>>();

export function writeTeachingStudioState(key: string, value: unknown): Promise<boolean> {
  const storageKey = prefix(account) + key;
  let raw: string;
  try {
    raw = JSON.stringify(value);
  } catch {
    return Promise.resolve(false);
  }
  if (raw.length > MAX_BYTES) return Promise.resolve(false);
  const write = (pending.get(storageKey) ?? Promise.resolve())
    .then(() => AsyncStorage.setItem(storageKey, raw))
    .then(() => true, () => false);
  pending.set(storageKey, write);
  void write.then(() => { if (pending.get(storageKey) === write) pending.delete(storageKey); });
  return write;
}

export async function purgeTeachingStudioState(accountId: string | null): Promise<void> {
  const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(prefix(accountId)));
  if (keys.length) await AsyncStorage.multiRemove(keys);
}
