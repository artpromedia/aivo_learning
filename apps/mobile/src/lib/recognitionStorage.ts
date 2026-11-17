import AsyncStorage from "@react-native-async-storage/async-storage";

let account: string | null = null;
const pending = new Set<Promise<void>>();
const prefix = (accountId: string) => `aivo.recognition.${encodeURIComponent(accountId)}.`;

export function setRecognitionAccount(accountId: string | null): void {
  const previous = account;
  account = accountId;
  if (previous && previous !== accountId) void purgeRecognitionMarkers(previous).catch(() => undefined);
}

export function recognitionMarkerStore(accountId: string) {
  return {
    async getItem(key: string) {
      if (!accountId || account !== accountId) throw new Error("Recognition account changed");
      return AsyncStorage.getItem(prefix(accountId) + key);
    },
    async setItem(key: string, value: string) {
      if (!accountId || account !== accountId) throw new Error("Recognition account changed");
      const write = AsyncStorage.setItem(prefix(accountId) + key, value);
      pending.add(write);
      try { await write; } finally { pending.delete(write); }
    },
  };
}

export async function purgeRecognitionMarkers(accountId: string | null): Promise<void> {
  if (!accountId) return;
  await Promise.allSettled([...pending]);
  const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(prefix(accountId)));
  if (keys.length) await AsyncStorage.multiRemove(keys);
}
