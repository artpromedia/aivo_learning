import { clearAdultNotifyQueue } from "@/lib/api/learner-notify";
import { SHELL_OUTBOX_KEY } from "@/lib/api/lesson-shell";
import { PENDING_ATTEMPT_STORAGE_KEY } from "./pendingAttemptStore";
import {
  ENGAGEMENT_OUTBOX_KEY,
  markEngagementAccountActive,
  purgeEngagementOutbox,
} from "./redteamD03/engagementLifecycle";
import type { KeyValueStore } from "@/lib/offline/storage";
import { browserStore } from "./redteamD03/useLessonEngagementLifecycle";
import { TODAY_CACHE_KEY } from "@/lib/today-cache";
import { purgeBrowserStageJournals } from "./stageJournalStorage";
import { purgeLearnerReserveInWorker } from "@/lib/offline/reserveServiceWorker";

const ACTIVE_ACCOUNT_KEY = "aivo.lesson-shell.active-account.v1";

type StorageLike = Pick<Storage, "length" | "key" | "getItem" | "setItem" | "removeItem">;

function browserStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function removeStoreKeys(storage: StorageLike, baseKey: string, accountId?: string): void {
  if (accountId) {
    storage.removeItem(`${baseKey}.${encodeURIComponent(accountId)}`);
    return;
  }
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key === baseKey || key?.startsWith(`${baseKey}.`)) keys.push(key);
  }
  for (const key of keys) storage.removeItem(key);
}

function engagementStoreFor(storage: StorageLike): KeyValueStore {
  if (storage === browserStorage()) return browserStore;
  return {
    async getItem(key) { return storage.getItem(key); },
    async setItem(key, value) { storage.setItem(key, value); },
    async removeItem(key) { storage.removeItem(key); },
  };
}

function engagementAccounts(storage: StorageLike, accountId?: string): string[] {
  if (accountId) return [accountId];
  const prefix = `${ENGAGEMENT_OUTBOX_KEY}.`;
  const accounts = new Set<string>();
  const activeAccount = storage.getItem(ACTIVE_ACCOUNT_KEY);
  if (activeAccount) accounts.add(activeAccount);
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (!key?.startsWith(prefix)) continue;
    try { accounts.add(decodeURIComponent(key.slice(prefix.length))); } catch { /* ignore malformed keys */ }
  }
  return [...accounts];
}

async function purgeEngagementStores(storage: StorageLike, accountId?: string): Promise<void> {
  const store = engagementStoreFor(storage);
  const owners = engagementAccounts(storage, accountId);
  // Synchronous removal survives an immediate sign-out navigation; the locked purge then removes any in-flight rewrite.
  removeStoreKeys(storage, ENGAGEMENT_OUTBOX_KEY, accountId);
  await Promise.all(owners.map((owner) => purgeEngagementOutbox(store, owner)));
}

function removeHomeworkStoreKeys(storage: StorageLike, accountId?: string): void {
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (!key) continue;
    const isHomeworkKey =
      key.startsWith("aivo.homework-progress.") ||
      key.startsWith("aivo.homework-scratchpad.");
    if (!isHomeworkKey) continue;
    const encodedAccount = accountId ? encodeURIComponent(accountId) : null;
    if (
      !accountId ||
      key.startsWith("aivo.homework-scratchpad.v1.") ||
      key.includes(`.${accountId}.`) ||
      key.includes(`:${accountId}:`) ||
      (encodedAccount
        ? key.includes(`.${encodedAccount}.`) || key.includes(`:${encodedAccount}:`)
        : false)
    ) {
      keys.push(key);
    }
  }
  for (const key of keys) storage.removeItem(key);
}

export async function purgeLessonShellClientStores(
  accountId?: string,
  storage: StorageLike | null = browserStorage(),
): Promise<void> {
  // Cancel any in-flight alert before another account can inherit this tab.
  if (storage === browserStorage()) clearAdultNotifyQueue();
  const stagePurge = purgeBrowserStageJournals(accountId).catch(() => undefined);
  const reservePurge = purgeLearnerReserveInWorker(accountId).catch(() => undefined);
  if (!storage) {
    await Promise.all([stagePurge, reservePurge]);
    return;
  }
  try {
    removeStoreKeys(storage, SHELL_OUTBOX_KEY, accountId);
    removeStoreKeys(storage, PENDING_ATTEMPT_STORAGE_KEY, accountId);
    removeHomeworkStoreKeys(storage, accountId);
    removeStoreKeys(storage, TODAY_CACHE_KEY, accountId);
    const engagementPurge = purgeEngagementStores(storage, accountId);
    if (!accountId || storage.getItem(ACTIVE_ACCOUNT_KEY) === accountId) {
      storage.removeItem(ACTIVE_ACCOUNT_KEY);
    }
    await Promise.all([engagementPurge, stagePurge, reservePurge]);
  } catch {
    // Blocked storage must not prevent sign-out or lesson recovery.
  }
}

export function activateLessonShellAccount(
  accountId: string,
  storage: StorageLike | null = browserStorage(),
): void {
  if (!accountId || !storage) return;
  try {
    const engagementStore = engagementStoreFor(storage);
    const previousAccount = storage.getItem(ACTIVE_ACCOUNT_KEY);
    if (previousAccount && previousAccount !== accountId) {
      void purgeLessonShellClientStores(previousAccount, storage);
    } else if (!previousAccount) {
      removeStoreKeys(storage, SHELL_OUTBOX_KEY);
      removeStoreKeys(storage, PENDING_ATTEMPT_STORAGE_KEY);
      removeHomeworkStoreKeys(storage);
      void purgeEngagementStores(storage).catch(() => undefined);
    }
    storage.setItem(ACTIVE_ACCOUNT_KEY, accountId);
    markEngagementAccountActive(engagementStore, accountId);
  } catch {
    // Storage is only a recovery aid; an unavailable store stays inert.
  }
}
