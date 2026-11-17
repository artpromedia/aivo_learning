// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { createBrowserStageJournalStorage, purgeBrowserStageJournals } from "../stageJournalStorage";

afterEach(() => vi.unstubAllGlobals());
it("invalidates the previous owner without invalidating a replacement mounted before purge", async () => {
  vi.stubGlobal("indexedDB", undefined);
  vi.stubGlobal("navigator", { locks: { request: async (_key: string, work: () => Promise<unknown>) => work() } });
  const old = createBrowserStageJournalStorage(JSON.stringify(["old-account", "tenant", "learner"]));
  const replacement = createBrowserStageJournalStorage(JSON.stringify(["new-account", "tenant", "learner"]));
  await purgeBrowserStageJournals("old-account");
  await expect(old.withLock("scope", async () => true)).rejects.toThrow("account_changed");
  await expect(replacement.withLock("scope", async () => true)).resolves.toBe(true);
  await purgeBrowserStageJournals();
  await expect(replacement.withLock("scope", async () => true)).rejects.toThrow("account_changed");
});
it("fails closed without an exclusive storage lock", async () => {
  vi.stubGlobal("navigator", {});
  const store = createBrowserStageJournalStorage(JSON.stringify(["account", "tenant", "learner"]));
  await expect(store.withLock("scope", async () => true)).rejects.toThrow("exclusive_storage_unavailable");
});
