import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import { reconcileOfflineOperations } from "./api";
import { newIdempotencyKey } from "./transport";
import { offlineOperationStore } from "./persistence";
import { reconcileOfflineOperationQueue } from "./offlineOperations";

const DEVICE_ID_KEY = "lx:offline-device-id";

async function deviceId(): Promise<string> {
  const existing = await AsyncStorage.getItem(DEVICE_ID_KEY);
  if (existing) return existing;
  const created = Crypto.randomUUID();
  await AsyncStorage.setItem(DEVICE_ID_KEY, created);
  return created;
}

export async function flushLearningExperienceOfflineOperations(accountId: string | null): Promise<void> {
  if (!accountId) return;
  const operations = await offlineOperationStore.list(accountId).catch(() => []);
  const batches = new Map<string, { learnerId: string; packageId: string; packageVersion: string }>();
  for (const operation of operations) {
    batches.set(`${operation.learnerId}:${operation.packageId}:${operation.packageVersion}`, {
      learnerId: operation.learnerId,
      packageId: operation.packageId,
      packageVersion: operation.packageVersion,
    });
  }
  const id = await deviceId();
  for (const batch of batches.values()) {
    await reconcileOfflineOperationQueue(accountId, { ...batch, deviceId: id }, offlineOperationStore, async (input) => {
      const result = await reconcileOfflineOperations(input, { idempotencyKey: newIdempotencyKey() });
      return result.ok ? { ok: true as const, data: result.data } : { ok: false as const };
    }).catch(() => undefined);
  }
}
