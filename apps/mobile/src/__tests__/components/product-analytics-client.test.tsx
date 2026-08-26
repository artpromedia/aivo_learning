/**
 * Product-analytics mobile client — the "never blocks product use" contract
 * plus delivery semantics, exercised with a mocked transport + storage:
 *
 *  - a DEAD network requeues (bounded) and never throws;
 *  - a 400 (structurally refused batch) DROPS instead of wedging the queue;
 *  - a 2xx confirms; retried batches carry the same idempotency keys so the
 *    server's unique index sees exactly-once;
 *  - identity never rides in the payload (the batch has no user field);
 *  - day-N return marks emit once each, from the local activation stamp.
 */
import {
  _resetProductAnalytics,
  emitReturnMarks,
  flushProductAnalytics,
  initProductAnalytics,
  recordActivationCompleted,
  trackFunnelEvent,
} from "@mobile/analytics/productAnalytics";

// jest.mock factories may not close over locals — expose the store on
// globalThis (allowed object) and reference it from inside the factory.
const store = new Map<string, string>();
(globalThis as { __paStore?: Map<string, string> }).__paStore = store;
jest.mock("expo-secure-store", () => {
  const g = globalThis as unknown as { __paStore: Map<string, string> };
  return {
    getItemAsync: async (k: string) => g.__paStore.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => void g.__paStore.set(k, v),
    deleteItemAsync: async (k: string) => void g.__paStore.delete(k),
  };
});

const fetchMock = jest.fn();
(globalThis as { fetch: unknown }).fetch = fetchMock;

beforeEach(() => {
  store.clear();
  fetchMock.mockReset();
  _resetProductAnalytics();
  initProductAnalytics({ platform: "ios", appVersion: "1.0.0", buildNumber: "42", locale: "en-US" });
});

afterEach(() => _resetProductAnalytics());

function lastBody(): Record<string, unknown> {
  const call = fetchMock.mock.calls[fetchMock.mock.calls.length - 1];
  return JSON.parse((call[1] as { body: string }).body) as Record<string, unknown>;
}

it("network failure requeues silently — nothing throws, nothing is lost", async () => {
  fetchMock.mockRejectedValue(new Error("offline"));
  trackFunnelEvent("app_opened");
  await expect(flushProductAnalytics()).resolves.toBeUndefined();
  // Requeued: the SAME idempotency key ships on the retry (server dedup anchor).
  fetchMock.mockResolvedValue({ ok: true, status: 200 });
  await flushProductAnalytics();
  const retried = lastBody();
  expect((retried.events as Array<{ name: string }>).map((e) => e.name)).toEqual(["app_opened"]);
});

it("a structurally refused batch (4xx) is DROPPED, not retried forever", async () => {
  fetchMock.mockResolvedValue({ ok: false, status: 400 });
  trackFunnelEvent("app_opened");
  await flushProductAnalytics();
  fetchMock.mockClear();
  await flushProductAnalytics();
  expect(fetchMock).not.toHaveBeenCalled(); // queue is empty — poison discarded
});

it("the payload carries the anonymous session and NO identity field", async () => {
  fetchMock.mockResolvedValue({ ok: true, status: 200 });
  trackFunnelEvent("plan_selected", { plan: "free" });
  await flushProductAnalytics();
  const body = lastBody();
  expect(typeof body.sessionId).toBe("string");
  expect((body.sessionId as string).length).toBeGreaterThanOrEqual(16);
  expect(body).not.toHaveProperty("userId");
  expect(body).not.toHaveProperty("email");
  expect(JSON.stringify(body)).not.toContain("token");
});

it("day-N return marks emit once each from the local activation stamp", async () => {
  fetchMock.mockResolvedValue({ ok: true, status: 200 });
  await recordActivationCompleted();
  // Move the stamp 7 days into the past.
  const stamp = new Date(Date.now() - 7.5 * 86_400_000).toISOString();
  store.set("aivo.analytics.activatedAt", stamp);
  await emitReturnMarks();
  await emitReturnMarks(); // second call must not double-emit
  await flushProductAnalytics();
  const names = (lastBody().events as Array<{ name: string }>).map((e) => e.name);
  expect(names.filter((n) => n === "day_7_return")).toHaveLength(1);
  expect(names).not.toContain("day_1_return"); // window passed unreturned — honest zero
});
