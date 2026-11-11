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
export async function writeTeachingStudioState(key: string, value: unknown): Promise<boolean> {
  try {
    const raw = JSON.stringify(value);
    if (raw.length > MAX_BYTES) return false;
    await AsyncStorage.setItem(prefix(account) + key, raw);
    return true;
  } catch {
    return false;
  }
}

export async function purgeTeachingStudioState(accountId: string | null): Promise<void> {
  const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(prefix(accountId)));
  if (keys.length) await AsyncStorage.multiRemove(keys);
}
