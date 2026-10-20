import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";
import * as SecureStore from "expo-secure-store";
import type { OfflineOperationStore, QueuedOfflineOperation } from "./offlineOperations";
import type { OfflinePackageRecord, OfflinePackageStore } from "./offlinePackages";

const rootKey = (accountId: string) => encodeURIComponent(accountId || "anonymous");
const packagePrefix = (accountId: string) => `lx:packages:${rootKey(accountId)}:`;
const manifestKey = (accountId: string, packageId: string) => `lx:manifest:${rootKey(accountId)}:${encodeURIComponent(packageId)}`;
const operationKey = (accountId: string) => `lx:operations:${rootKey(accountId)}`;
const rootDirectory = (accountId: string) => `${FileSystem.documentDirectory ?? ""}learning-experience/${rootKey(accountId)}/`;

export const offlinePackageStore: OfflinePackageStore = {
  async list(accountId) {
    const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(packagePrefix(accountId)));
    const values = await AsyncStorage.multiGet(keys);
    const records = await Promise.all(values.flatMap(([, value]) => {
      if (!value) return [];
      try {
        const record = JSON.parse(value) as Omit<OfflinePackageRecord, "manifest">;
        return [SecureStore.getItemAsync(manifestKey(accountId, record.packageId)).then((manifest) =>
          manifest ? { ...record, manifest: JSON.parse(manifest) as OfflinePackageRecord["manifest"] } : null,
        )];
      } catch { return []; }
    }));
    return records.filter((record): record is OfflinePackageRecord => record !== null);
  },
  async get(accountId, packageId) {
    const value = await AsyncStorage.getItem(packagePrefix(accountId) + encodeURIComponent(packageId));
    if (!value) return null;
    try {
      const record = JSON.parse(value) as Omit<OfflinePackageRecord, "manifest">;
      const manifest = await SecureStore.getItemAsync(manifestKey(accountId, packageId));
      return manifest ? { ...record, manifest: JSON.parse(manifest) as OfflinePackageRecord["manifest"] } : null;
    } catch { return null; }
  },
  async put(record) {
    const { manifest, ...metadata } = record;
    await SecureStore.setItemAsync(manifestKey(record.accountId, record.packageId), JSON.stringify(manifest));
    await AsyncStorage.setItem(packagePrefix(record.accountId) + encodeURIComponent(record.packageId), JSON.stringify(metadata));
  },
  async remove(accountId, packageId) {
    await AsyncStorage.removeItem(packagePrefix(accountId) + encodeURIComponent(packageId));
    await SecureStore.deleteItemAsync(manifestKey(accountId, packageId));
  },
};

export const offlineOperationStore: OfflineOperationStore = {
  async list(accountId) {
    const value = await AsyncStorage.getItem(operationKey(accountId));
    if (!value) return [];
    try { return JSON.parse(value) as QueuedOfflineOperation[]; } catch { return []; }
  },
  async put(accountId, operations) {
    await AsyncStorage.setItem(operationKey(accountId), JSON.stringify(operations));
  },
};

export async function purgeLearningExperienceDurableStores(accountId: string | null): Promise<void> {
  const scopedAccount = accountId ?? "anonymous";
  const prefix = packagePrefix(scopedAccount);
  const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(prefix) || key === operationKey(scopedAccount));
  const packageIds = keys.filter((key) => key.startsWith(prefix)).map((key) => decodeURIComponent(key.slice(prefix.length)));
  await Promise.all(packageIds.map((packageId) => SecureStore.deleteItemAsync(manifestKey(scopedAccount, packageId))));
  await AsyncStorage.multiRemove(keys);
  const directory = rootDirectory(scopedAccount);
  if (directory && FileSystem.documentDirectory) {
    await FileSystem.deleteAsync(directory, { idempotent: true }).catch(() => undefined);
  }
}
