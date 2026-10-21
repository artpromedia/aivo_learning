import { describe, expect, it } from "vitest";
import { SHELL_OUTBOX_KEY } from "@/lib/api/lesson-shell";
import { PENDING_ATTEMPT_STORAGE_KEY } from "../pendingAttemptStore";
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

  it("purges legacy unscoped stores on first activation and all stores on sign-out", () => {
    const storage = memoryStorage({
      [SHELL_OUTBOX_KEY]: "[legacy]",
      [PENDING_ATTEMPT_STORAGE_KEY]: "{\"session\":{}}",
      "aivo.lesson-shell.active-account.v1": "learner-a",
      [`${SHELL_OUTBOX_KEY}.learner-a`]: "[1]",
      [`${PENDING_ATTEMPT_STORAGE_KEY}.learner-a`]: "{\"session-a\":{}}",
    });

    purgeLessonShellClientStores(undefined, storage);

    expect(storage.values.size).toBe(0);
  });
});
