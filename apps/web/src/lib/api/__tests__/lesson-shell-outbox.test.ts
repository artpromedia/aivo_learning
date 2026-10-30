import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  SHELL_OUTBOX_KEY,
  pendingLessonShellEventCount,
  queueLessonShellEvent,
} from "../lesson-shell";
import { purgeLessonShellClientStores } from "@/lib/lesson-shell/clientStoreScope";

const originalWindow = globalThis.window;
function memoryStorage() {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    key(index: number) { return [...values.keys()][index] ?? null; },
    getItem(key: string) { return values.get(key) ?? null; },
    setItem(key: string, value: string) { values.set(key, value); },
    removeItem(key: string) { values.delete(key); },
  };
}

beforeEach(() => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage: memoryStorage() },
  });
});

afterEach(async () => {
  await purgeLessonShellClientStores();
  if (originalWindow === undefined) delete (globalThis as { window?: Window }).window;
  else Object.defineProperty(globalThis, "window", { configurable: true, value: originalWindow });
});

describe("lesson-shell event outbox account scope", () => {
  it("stores each account's queued events separately and purges the selected account", async () => {
    queueLessonShellEvent("session-a", { eventType: "break_started", clientEventId: "event-a" }, "learner-a");
    queueLessonShellEvent("session-b", { eventType: "break_started", clientEventId: "event-b" }, "learner-b");

    expect(pendingLessonShellEventCount("learner-a")).toBe(1);
    expect(pendingLessonShellEventCount("learner-b")).toBe(1);
    expect(window.localStorage.getItem(`${SHELL_OUTBOX_KEY}.learner-a`)).not.toBeNull();
    expect(window.localStorage.getItem(`${SHELL_OUTBOX_KEY}.learner-b`)).not.toBeNull();

    await purgeLessonShellClientStores("learner-a");

    expect(pendingLessonShellEventCount("learner-a")).toBe(0);
    expect(pendingLessonShellEventCount("learner-b")).toBe(1);
  });
});
