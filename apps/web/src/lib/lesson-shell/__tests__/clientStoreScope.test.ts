// @vitest-environment jsdom

import { describe, expect, it } from "vitest";
import { SHELL_OUTBOX_KEY } from "@/lib/api/lesson-shell";
import { PENDING_ATTEMPT_STORAGE_KEY } from "../pendingAttemptStore";
import {
  ENGAGEMENT_OUTBOX_KEY,
  EngagementLifecycleOutbox,
  engagementOutboxStorageKey,
} from "../redteamD03/engagementLifecycle";
import { browserStore } from "../redteamD03/useLessonEngagementLifecycle";
import { activateLessonShellAccount, purgeLessonShellClientStores } from "../clientStoreScope";

function memoryStorage(seed: Record<string, string> = {}) {
  const values = new Map(Object.entries(seed));
  return {
    get length() { return values.size; },
    key(index: number) { return [...values.keys()][index] ?? null; },
    getItem(key: string) { return values.get(key) ?? null; },
    setItem(key: string, value: string) { values.set(key, value); },
    removeItem(key: string) { values.delete(key); },
    values,
  };
}

describe("lesson-shell browser store scope", () => {
  it("purges the previous account's outbox and pending attempts on account switch", () => {
    const storage = memoryStorage({
      [`${SHELL_OUTBOX_KEY}.learner-a`]: "[1]",
      [`${PENDING_ATTEMPT_STORAGE_KEY}.learner-a`]: "{\"session-a\":{}}",
      [`${SHELL_OUTBOX_KEY}.learner-b`]: "[2]",
      [`${PENDING_ATTEMPT_STORAGE_KEY}.learner-b`]: "{\"session-b\":{}}",
      "aivo.lesson-shell.active-account.v1": "learner-a",
    });

    activateLessonShellAccount("learner-b", storage);

    expect(storage.values.has(`${SHELL_OUTBOX_KEY}.learner-a`)).toBe(false);
    expect(storage.values.has(`${PENDING_ATTEMPT_STORAGE_KEY}.learner-a`)).toBe(false);
    expect(storage.values.get(`${SHELL_OUTBOX_KEY}.learner-b`)).toBe("[2]");
    expect(storage.values.get(`${PENDING_ATTEMPT_STORAGE_KEY}.learner-b`)).toBe("{\"session-b\":{}}");
    expect(storage.values.get("aivo.lesson-shell.active-account.v1")).toBe("learner-b");
  });

  it("purges legacy unscoped stores on first activation and all stores on sign-out", async () => {
    const storage = memoryStorage({
      [SHELL_OUTBOX_KEY]: "[legacy]",
      [PENDING_ATTEMPT_STORAGE_KEY]: "{\"session\":{}}",
      "aivo.lesson-shell.active-account.v1": "learner-a",
      [`${SHELL_OUTBOX_KEY}.learner-a`]: "[1]",
      [`${PENDING_ATTEMPT_STORAGE_KEY}.learner-a`]: "{\"session-a\":{}}",
    });

    await purgeLessonShellClientStores(undefined, storage);

    expect(storage.values.size).toBe(0);
  });

  it("purges the D03 key through the engagement store path", async () => {
    const storage = memoryStorage({
      [`${ENGAGEMENT_OUTBOX_KEY}.learner-a`]: "{\"runs\":[],\"droppedCount\":0}",
      "aivo.lesson-shell.active-account.v1": "learner-a",
    });

    await purgeLessonShellClientStores("learner-a", storage);

    expect(storage.values.has(`${ENGAGEMENT_OUTBOX_KEY}.learner-a`)).toBe(false);
  });

  it("shares the hook's browser store lock and reactivates the same account", async () => {
    window.localStorage.clear();
    const accountId = "learner-browser";
    const key = engagementOutboxStorageKey(accountId);
    const outbox = new EngagementLifecycleOutbox(browserStore);
    await browserStore.setItem(key, "{\"runs\":[],\"droppedCount\":0}");

    await purgeLessonShellClientStores(accountId, window.localStorage);
    expect(await browserStore.getItem(key)).toBeNull();
    expect((await outbox.enqueue({
      accountId,
      learnerId: "learner-browser",
      sessionId: "session-browser",
    }, { type: "app_backgrounded" }))?.snapshot).toMatchObject({ status: "failed", error: "account" });

    activateLessonShellAccount(accountId, window.localStorage);
    expect((await outbox.enqueue({
      accountId,
      learnerId: "learner-browser",
      sessionId: "session-browser",
    }, { type: "app_foregrounded" }))?.clientEventId).not.toBeNull();
    window.localStorage.clear();
  });
});
