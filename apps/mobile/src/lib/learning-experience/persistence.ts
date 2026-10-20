import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";
import type { OfflineOperationStore, QueuedOfflineOperation } from "./offlineOperations";
import type { OfflinePackageRecord, OfflinePackageStore } from "./offlinePackages";

const rootKey = (accountId: string) => encodeURIComponent(accountId || "anonymous");
const packagePrefix = (accountId: string) => `lx:packages:${rootKey(accountId)}:`;
const operationKey = (accountId: string) => `lx:operations:${rootKey(accountId)}`;
const rootDirectory = (accountId: string) => `${FileSystem.documentDirectory ?? ""}learning-experience/${rootKey(accountId)}/`;

export const offlinePackageStore: OfflinePackageStore = {
  async list(accountId) {
    const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(packagePrefix(accountId)));
    const values = await AsyncStorage.multiGet(keys);
    return values.flatMap(([, value]) => {
      if (!value) return [];
      try { return [JSON.parse(value) as OfflinePackageRecord]; } catch { return []; }
    });
  },
  async get(accountId, packageId) {
    const value = await AsyncStorage.getItem(packagePrefix(accountId) + encodeURIComponent(packageId));
    if (!value) return null;
    try { return JSON.parse(value) as OfflinePackageRecord; } catch { return null; }
  },
  async put(record) {
    await AsyncStorage.setItem(packagePrefix(record.accountId) + encodeURIComponent(record.packageId), JSON.stringify(record));
  },
  async remove(accountId, packageId) {
    await AsyncStorage.removeItem(packagePrefix(accountId) + encodeURIComponent(packageId));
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
  await AsyncStorage.multiRemove(keys);
  const directory = rootDirectory(scopedAccount);
  if (directory && FileSystem.documentDirectory) {
    await FileSystem.deleteAsync(directory, { idempotent: true }).catch(() => undefined);
  }
}
