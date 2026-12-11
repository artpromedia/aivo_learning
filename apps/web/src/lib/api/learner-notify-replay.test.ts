// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  ADULT_NOTIFY_QUEUE_KEY, clearAdultNotifyQueue, flushAdultNotifyQueue, notifyMyAdult, pendingAdultNotifies,
  setAdultNotifyStore,
} from "./learner-notify";
import { createMemoryStore } from "../offline/storage";

const ask = { learnerId: "one", reason: "need_help" } as const;
const response = (data: unknown, status = 201) => ({ ok: status >= 200 && status < 300, status, json: async () => data });
const receipt = () => response({ requestId: "delivered", accepted: true, deliveredTo: [{ role: "parent", status: "sent" }] });
const online = (value: boolean) => Object.defineProperty(navigator, "onLine", { value, configurable: true });
const send = vi.fn();
const key = (i: number) => new Headers(send.mock.calls[i][1].headers).get("idempotency-key");

beforeEach(() => {
  online(true);
  localStorage.clear();
  send.mockReset().mockResolvedValue(receipt());
  vi.stubGlobal("fetch", send);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  clearAdultNotifyQueue();
});

it("reuses one key and only learnerId and reason across initial POST, manual retry and reconnect", async () => {
  send.mockRejectedValueOnce(new Error("lost response")).mockResolvedValueOnce(response({}, 503));
  expect((await notifyMyAdult(ask)).delivery).toBe("queued");
  const [row] = pendingAdultNotifies();
  expect(row.id).toMatch(/^[A-Za-z0-9._:-]{1,96}$/);
  expect((await notifyMyAdult(ask)).delivery).toBe("queued");
  expect((await flushAdultNotifyQueue("one")).sent).toBe(1);
  expect([key(0), key(1), key(2)]).toEqual([row.id, row.id, row.id]);
  for (const [, init] of send.mock.calls) expect(JSON.parse(init.body)).toEqual(ask);
  expect(pendingAdultNotifies()).toHaveLength(0);
  await notifyMyAdult(ask);
  expect(key(3)).not.toBe(row.id);
});

it.each([
  { requestId: "   " },
  { requestId: "refused", accepted: false },
  { requestId: "none", deliveredTo: [] },
  { requestId: "bad", deliveredTo: [{ role: "teacher", status: "failed" }] },
  { requestId: "wait", deliveredTo: [{ role: "teacher", status: "pending" }] },
])("never counts an unconfirmed receipt as delivered on either path, %j", async (bad) => {
  send.mockResolvedValue(response(bad));
  expect((await notifyMyAdult(ask)).delivery).toBe("queued");
  expect(await flushAdultNotifyQueue("one")).toEqual({ sent: 0, kept: 1, dropped: 0 });
  send.mockResolvedValue(receipt());
  expect((await notifyMyAdult(ask)).delivery).toBe("sent");
  expect(pendingAdultNotifies()).toHaveLength(0);
});

it("a non-2xx response with a success-shaped envelope cannot confirm delivery", async () => {
  send.mockResolvedValue(response({ status: "success", data: { requestId: "bad" } }, 503));
  expect((await notifyMyAdult(ask)).delivery).toBe("queued");
});

it("does not promise an offline queue when storage is blocked, full or discards the write", async () => {
  online(false);
  const write = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => { throw new Error("quota"); })
    .mockImplementationOnce(() => {});
  for (let i = 0; i < 2; i++) expect(await notifyMyAdult(ask)).toMatchObject({ delivery: "failed", pending: 0 });
  write.mockRestore();
  for (let i = 0; i < 20; i++) await notifyMyAdult({ ...ask, learnerId: String(i) });
  expect((await notifyMyAdult(ask)).delivery).toBe("failed");
  expect(pendingAdultNotifies().map(row => row.learnerId)).toEqual(Array.from({ length: 20 }, (_, i) => String(i)));
});

it("coalesces overlapping taps and drains without dropping a new row or sending a sibling’s request", async () => {
  online(false);
  await notifyMyAdult(ask);
  await notifyMyAdult({ ...ask, learnerId: "two" });
  online(true);
  let resolve!: (r: ReturnType<typeof response>) => void;
  send.mockReturnValueOnce(new Promise(r => { resolve = r; }));
  const draining = flushAdultNotifyQueue("one");
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  const tap = notifyMyAdult(ask);
  const again = flushAdultNotifyQueue("one");
  online(false);
  await notifyMyAdult({ ...ask, reason: "quiet" });
  resolve(receipt());
  expect((await tap).delivery).toBe("sent");
  await Promise.all([draining, again]);
  expect(send).toHaveBeenCalledTimes(1);
  expect(pendingAdultNotifies("one").map(row => row.reason)).toEqual(["quiet"]);
  expect(pendingAdultNotifies("two")).toHaveLength(1);
});

it("a sign-out cancels an in-flight drain before it can replay or restore any more old rows", async () => {
  online(false);
  await notifyMyAdult(ask);
  await notifyMyAdult({ ...ask, reason: "quiet" });
  online(true);
  let resolve!: (r: ReturnType<typeof response>) => void;
  send.mockReturnValueOnce(new Promise(r => { resolve = r; }));
  const pending = flushAdultNotifyQueue("one");
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  clearAdultNotifyQueue();
  resolve(response({}, 503));
  await pending;
  expect(send).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem(ADULT_NOTIFY_QUEUE_KEY)).toBeNull();
});

it("hydrates the account's secure store without localStorage and clears it on account switch", async () => {
  const secure = createMemoryStore();
  await secure.setItem(ADULT_NOTIFY_QUEUE_KEY + ".one", JSON.stringify([{ ...ask, id: "old-id", queuedAt: 1 }]));
  setAdultNotifyStore(secure, "one");
  try {
    expect((await flushAdultNotifyQueue("one")).sent).toBe(1);
    expect(key(0)).toBe("old-id");
    online(false);
    expect((await notifyMyAdult(ask)).delivery).toBe("queued");
    expect(localStorage.getItem(ADULT_NOTIFY_QUEUE_KEY)).toBeNull();
    setAdultNotifyStore(secure, "two");
    expect((await flushAdultNotifyQueue("two")).kept).toBe(0);
    expect(await secure.getItem(ADULT_NOTIFY_QUEUE_KEY + ".one")).toBeNull();
    expect(pendingAdultNotifies()).toEqual([]);
  } finally {
    setAdultNotifyStore(null, null);
  }
});

it("keeps a single retry key even when a lost response cannot be stored", async () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("denied"); });
  send.mockRejectedValueOnce(new Error("connection reset"));
  expect((await notifyMyAdult(ask)).delivery).toBe("failed");
  expect((await notifyMyAdult(ask)).delivery).toBe("sent");
  expect(key(1)).toBe(key(0));
});

it("sign-out retires pending requests through the normal browser cleanup path", async () => {
  const { purgeLessonShellClientStores } = await import("../lesson-shell/clientStoreScope");
  online(false);
  expect((await notifyMyAdult(ask)).delivery).toBe("queued");
  await purgeLessonShellClientStores();
  expect(pendingAdultNotifies()).toEqual([]);
  online(true);
  await flushAdultNotifyQueue("one");
  expect(send).not.toHaveBeenCalled();
});
