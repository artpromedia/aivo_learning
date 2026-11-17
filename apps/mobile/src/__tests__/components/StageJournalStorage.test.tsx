import { createNativeStageJournalStorage, purgeNativeStageJournals } from "@mobile/lib/stageJournalStorage";

jest.mock("expo-crypto", () => ({ CryptoDigestAlgorithm: { SHA256: "sha256" }, digestStringAsync: async (_algorithm: string, text: string) => require("node:crypto").createHash("sha256").update(text).digest("hex") }));
jest.mock("@mobile/lib/chunkedSecureKeyValueStore", () => {
  const values = new Map<string, string>();
  return { chunkedSecureKeyValueStore: { getItem: async (key: string) => values.get(key) ?? null, setItem: async (key: string, value: string) => { values.set(key, value); }, removeItem: async (key: string) => { values.delete(key); } } };
});
afterEach(async () => { await purgeNativeStageJournals(); });
test("secure records survive reopen, isolate scoped owners and selectively purge old accounts", async () => {
  const a = createNativeStageJournalStorage(JSON.stringify(["account-a", "tenant-a", "learner-a"]));
  const b = createNativeStageJournalStorage(JSON.stringify(["account-b", "tenant-b", "learner-b"]));
  await a.setItem("session-command", "private-draft"); await b.setItem("session-command", "other-draft");
  const reopened = createNativeStageJournalStorage(JSON.stringify(["account-a", "tenant-a", "learner-a"]));
  expect(await reopened.getItem("session-command")).toBe("private-draft");
  expect(await a.getItem("empty")).toBeNull();
  await purgeNativeStageJournals("account-a");
  await expect(a.getItem("session-command")).rejects.toThrow("account_changed");
  expect(await b.getItem("session-command")).toBe("other-draft");
  expect(await createNativeStageJournalStorage(JSON.stringify(["account-a", "tenant-a", "learner-a"])).getItem("session-command")).toBeNull();
});
