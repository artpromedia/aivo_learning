import { SHELL_OUTBOX_KEY } from "@/lib/api/lesson-shell";
import { PENDING_ATTEMPT_STORAGE_KEY } from "./pendingAttemptStore";
import { ENGAGEMENT_OUTBOX_KEY } from "./redteamD03/engagementLifecycle";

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

export function purgeLessonShellClientStores(
  accountId?: string,
  storage: StorageLike | null = browserStorage(),
): void {
  if (!storage) return;
  try {
    removeStoreKeys(storage, SHELL_OUTBOX_KEY, accountId);
    removeStoreKeys(storage, PENDING_ATTEMPT_STORAGE_KEY, accountId);
    removeStoreKeys(storage, ENGAGEMENT_OUTBOX_KEY, accountId);
    if (!accountId || storage.getItem(ACTIVE_ACCOUNT_KEY) === accountId) {
      storage.removeItem(ACTIVE_ACCOUNT_KEY);
    }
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
    const previousAccount = storage.getItem(ACTIVE_ACCOUNT_KEY);
    if (previousAccount && previousAccount !== accountId) {
      purgeLessonShellClientStores(previousAccount, storage);
    } else if (!previousAccount) {
      removeStoreKeys(storage, SHELL_OUTBOX_KEY);
      removeStoreKeys(storage, PENDING_ATTEMPT_STORAGE_KEY);
      removeStoreKeys(storage, ENGAGEMENT_OUTBOX_KEY);
    }
    storage.setItem(ACTIVE_ACCOUNT_KEY, accountId);
  } catch {
    // Storage is only a recovery aid; an unavailable store stays inert.
  }
}
