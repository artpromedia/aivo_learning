import * as SecureStore from "expo-secure-store";
import { ADULT_NOTIFY_QUEUE_KEY, flushAdultNotifyQueue, notifyMyAdult, pendingAdultNotifies } from "@/lib/api/learner-notify";
import { setAuthHeaderProvider } from "@/lib/api/wire/base";
import { setDurableAccount } from "@mobile/lib/offline";
import { chunkedSecureKeyValueStore } from "@mobile/lib/chunkedSecureKeyValueStore";

const device = new Map<string, string>();
const originalFetch = global.fetch;
const ask = { learnerId: "learner-a", reason: "need_help" } as const;
const secureKey = ADULT_NOTIFY_QUEUE_KEY + ".learner-a";
const post = jest.fn();
beforeEach(() => {
  device.clear();
  (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (k: string) => device.get(k) ?? null);
  (SecureStore.setItemAsync as jest.Mock).mockImplementation(async (k: string, v: string) => { device.set(k, v); });
  (SecureStore.deleteItemAsync as jest.Mock).mockImplementation(async (k: string) => { device.delete(k); });
  post.mockReset().mockRejectedValue(new Error("network unavailable"));
  global.fetch = post;
  setAuthHeaderProvider(() => ({ Authorization: "Bearer learner-a" }));
  setDurableAccount("learner-a");
});
afterEach(async () => {
  setDurableAccount(null);
  await flushAdultNotifyQueue("learner-a");
  global.fetch = originalFetch;
  setAuthHeaderProvider(() => ({}));
});

it("round trips the same learner alert id through chunked secure storage, then retires it on receipt", async () => {
  expect((await notifyMyAdult(ask)).delivery).toBe("queued");
  const [row] = JSON.parse((await chunkedSecureKeyValueStore.getItem(secureKey))!);
  expect(row).toMatchObject(ask);
  expect(post.mock.calls[0][1].headers["idempotency-key"]).toBe(row.id);
  post.mockResolvedValueOnce({ ok: true, status: 201, json: async () => ({ requestId: "real", accepted: true }) });
  expect(await flushAdultNotifyQueue("learner-a")).toEqual({ sent: 1, kept: 0, dropped: 0 });
  expect(post.mock.calls[1][1].headers["idempotency-key"]).toBe(row.id);
  expect(await chunkedSecureKeyValueStore.getItem(secureKey)).toBeNull();
});

it("cannot replay an old alert after signing out or switching to a sibling", async () => {
  await notifyMyAdult(ask);
  expect(pendingAdultNotifies("learner-a")).toHaveLength(1);
  setDurableAccount(null);
  expect(pendingAdultNotifies()).toHaveLength(0);
  setDurableAccount("learner-b");
  await flushAdultNotifyQueue("learner-b");
  expect(await chunkedSecureKeyValueStore.getItem(secureKey)).toBeNull();
  expect(post).toHaveBeenCalledTimes(1);
});

it("never says queued if SecureStore refuses the write", async () => {
  (SecureStore.setItemAsync as jest.Mock).mockRejectedValue(new Error("unavailable"));
  expect(await notifyMyAdult(ask)).toMatchObject({ delivery: "failed", pending: 0 });
});
