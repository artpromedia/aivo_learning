import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";
import * as SecureStore from "expo-secure-store";
import { newIdempotencyKey } from "./transport";
import type { OfflineOperationStore, QueuedOfflineOperation } from "./offlineOperations";
import type { OfflineManifestKeySet, OfflinePackageRecord, OfflinePackageStore } from "./offlinePackages";

const rootKey = (accountId: string) => encodeURIComponent(accountId || "anonymous");
const packagePrefix = (accountId: string) => `lx:packages:${rootKey(accountId)}:`;
const secureKeyPart = (value: string) => /^[A-Za-z0-9._-]+$/.test(value)
  ? value
  : Array.from(value, (character) => character.codePointAt(0)?.toString(16).padStart(4, "0") ?? "").join("");
const manifestKey = (accountId: string, packageId: string) =>
  `lx_manifest_${secureKeyPart(accountId)}_${secureKeyPart(packageId)}`;
const manifestKeysKey = (accountId: string) => `lx_manifest_keys_${secureKeyPart(accountId)}`;
const operationKey = (accountId: string) => `lx:operations:${rootKey(accountId)}`;
const offlineDeviceIdKey = "lx_offline_device_id_v1";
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
          manifest ? {
            ...record,
            manifest: JSON.parse(manifest) as OfflinePackageRecord["manifest"],
          } : null,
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
    return manifest ? {
      ...record,
      manifest: JSON.parse(manifest) as OfflinePackageRecord["manifest"],
    } : null;
    } catch { return null; }
  },
  async put(record) {
    const { manifest, ...metadata } = record;
    await AsyncStorage.setItem(packagePrefix(record.accountId) + encodeURIComponent(record.packageId), JSON.stringify(metadata));
    await SecureStore.setItemAsync(manifestKey(record.accountId, record.packageId), JSON.stringify(manifest));
  },
  async remove(accountId, packageId) {
    await SecureStore.deleteItemAsync(manifestKey(accountId, packageId));
    await AsyncStorage.removeItem(packagePrefix(accountId) + encodeURIComponent(packageId));
  },
  async getManifestKeys(accountId) {
    const value = await SecureStore.getItemAsync(manifestKeysKey(accountId));
    if (!value) return null;
    try { return JSON.parse(value) as OfflineManifestKeySet; } catch { return null; }
  },
  async putManifestKeys(accountId, keys) {
    await SecureStore.setItemAsync(manifestKeysKey(accountId), JSON.stringify(keys));
  },
  async removeManifestKeys(accountId) {
    await SecureStore.deleteItemAsync(manifestKeysKey(accountId));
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

export async function getOrCreateOfflineDeviceId(): Promise<string> {
  const existing = await SecureStore.getItemAsync(offlineDeviceIdKey);
  if (existing) return existing;
  const deviceId = newIdempotencyKey();
  await SecureStore.setItemAsync(offlineDeviceIdKey, deviceId);
  return deviceId;
}

export async function purgeLearningExperienceDurableStores(accountId: string | null): Promise<void> {
  const scopedAccount = accountId ?? "anonymous";
  const prefix = packagePrefix(scopedAccount);
  const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(prefix) || key === operationKey(scopedAccount));
  const packageIds = keys.filter((key) => key.startsWith(prefix)).map((key) => decodeURIComponent(key.slice(prefix.length)));
  await Promise.all([
    ...packageIds.flatMap((packageId) => [
      SecureStore.deleteItemAsync(manifestKey(scopedAccount, packageId)),
    ]),
    SecureStore.deleteItemAsync(manifestKeysKey(scopedAccount)),
  ]);
  await AsyncStorage.multiRemove(keys);
  const directory = rootDirectory(scopedAccount);
  if (directory && FileSystem.documentDirectory) {
    await FileSystem.deleteAsync(directory, { idempotent: true }).catch(() => undefined);
  }
}
