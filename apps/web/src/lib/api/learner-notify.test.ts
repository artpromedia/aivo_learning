// @vitest-environment jsdom
/**
 * "Get my adult" transport honesty (design handoff D5).
 *
 * The locks, all of them versions of one rule: only a real 2xx with a real
 * notification id may ever be reported as sent.
 *  1. A device that knows it is offline queues WITHOUT a round trip, and the
 *     outcome is "queued", never "sent".
 *  2. A transient failure (unreachable, 5xx, 429) queues; a replay drains it.
 *  3. 409 no_adult_to_notify is its own honest state and is NOT queued: a
 *     replay cannot conjure an adult onto the account.
 *  4. A permanent refusal fails visibly rather than queueing forever.
 *  5. Repeated taps are ONE waiting message, so the count shown is truthful.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  ADULT_NOTIFY_QUEUE_KEY,
  classifyNotifyFailure,
  clearAdultNotifyQueue,
  flushAdultNotifyQueue,
  notifyMyAdult,
  pendingAdultNotifies,
} from "./learner-notify";

function setOnline(online: boolean) {
  Object.defineProperty(window.navigator, "onLine", { value: online, configurable: true });
}

function respond(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  window.localStorage.clear();
  setOnline(true);
  fetchMock = vi.fn(async () => respond(201, { requestId: "req-1", accepted: true }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  clearAdultNotifyQueue();
});

describe("classifyNotifyFailure", () => {
  it("recognises the service's own no-adult code word, not a bare 409", () => {
    expect(classifyNotifyFailure("SVC_409", "no_adult_to_notify")).toBe("no_adult");
    expect(classifyNotifyFailure("SVC_409", "something else")).toBe("fail");
  });

  it("queues only what a replay could fix", () => {
    for (const code of ["NETWORK", "SERVICE_UNREACHABLE", "SVC_503", "SVC_500", "SVC_429", "SVC_408"]) {
      expect(classifyNotifyFailure(code)).toBe("queue");
    }
    for (const code of ["SVC_400", "SVC_401", "SVC_403", "SVC_404"]) {
      expect(classifyNotifyFailure(code)).toBe("fail");
    }
  });
});

describe("notifyMyAdult", () => {
  it("reports sent ONLY on a 2xx that carries a real request id", async () => {
    const out = await notifyMyAdult({ learnerId: "l1", reason: "get_my_adult" });
    expect(out.delivery).toBe("sent");
    expect(out.requestId).toBe("req-1");
    expect(pendingAdultNotifies()).toHaveLength(0);
    expect(String(fetchMock.mock.calls[0][0])).toBe("/api/bff/family/api/family/notify");
  });

  it("does not claim sent when a 2xx carries no request id", async () => {
    fetchMock.mockResolvedValueOnce(respond(200, { accepted: true }));
    const out = await notifyMyAdult({ learnerId: "l1", reason: "get_my_adult" });
    expect(out.delivery).toBe("queued");
    expect(out.requestId).toBeNull();
  });

  it("queues offline without a round trip and never reports sent", async () => {
    setOnline(false);
    const out = await notifyMyAdult({ learnerId: "l1", reason: "get_my_adult" });
    expect(out.delivery).toBe("queued");
    expect(out.offline).toBe(true);
    expect(out.requestId).toBeNull();
    expect(out.pending).toBe(1);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(ADULT_NOTIFY_QUEUE_KEY)).toContain("get_my_adult");
  });

  it("counts repeated taps as one waiting message", async () => {
    setOnline(false);
    await notifyMyAdult({ learnerId: "l1", reason: "get_my_adult" });
    const out = await notifyMyAdult({ learnerId: "l1", reason: "get_my_adult" });
    expect(out.pending).toBe(1);
    expect(pendingAdultNotifies()).toHaveLength(1);
  });

  it("queues a transient service failure", async () => {
    fetchMock.mockResolvedValueOnce(respond(503, { error: "notify_unavailable" }));
    const out = await notifyMyAdult({ learnerId: "l1", reason: "get_my_adult" });
    expect(out.delivery).toBe("queued");
    expect(pendingAdultNotifies()).toHaveLength(1);
  });

  it("surfaces 409 no_adult_to_notify honestly and does NOT queue it", async () => {
    fetchMock.mockResolvedValueOnce(respond(409, { error: "no_adult_to_notify" }));
    const out = await notifyMyAdult({ learnerId: "l1", reason: "get_my_adult" });
    expect(out.delivery).toBe("no_adult");
    expect(out.requestId).toBeNull();
    expect(pendingAdultNotifies()).toHaveLength(0);
  });

  it("fails visibly on a refusal a replay cannot fix", async () => {
    fetchMock.mockResolvedValueOnce(respond(403, { error: "Learner access required" }));
    const out = await notifyMyAdult({ learnerId: "l1", reason: "get_my_adult" });
    expect(out.delivery).toBe("failed");
    expect(pendingAdultNotifies()).toHaveLength(0);
  });

  it("never reports sent for any non-2xx answer", async () => {
    for (const status of [400, 401, 403, 404, 409, 429, 500, 503]) {
      window.localStorage.clear();
      fetchMock.mockResolvedValueOnce(respond(status, { error: "no" }));
      const out = await notifyMyAdult({ learnerId: "l1", reason: "get_my_adult" });
      expect(out.delivery).not.toBe("sent");
      expect(out.requestId).toBeNull();
    }
  });
});

describe("flushAdultNotifyQueue", () => {
  it("drains what is waiting once the device is back", async () => {
    setOnline(false);
    await notifyMyAdult({ learnerId: "l1", reason: "get_my_adult" });
    expect(pendingAdultNotifies()).toHaveLength(1);

    setOnline(true);
    const result = await flushAdultNotifyQueue();
    expect(result.sent).toBe(1);
    expect(pendingAdultNotifies()).toHaveLength(0);
  });

  it("keeps a message queued while the service is still unreachable", async () => {
    setOnline(false);
    await notifyMyAdult({ learnerId: "l1", reason: "get_my_adult" });
    setOnline(true);
    fetchMock.mockResolvedValueOnce(respond(503, { error: "notify_unavailable" }));
    const result = await flushAdultNotifyQueue();
    expect(result.sent).toBe(0);
    expect(result.kept).toBe(1);
    expect(pendingAdultNotifies()).toHaveLength(1);
  });

  it("drops a queued message the service says has no adult to reach", async () => {
    setOnline(false);
    await notifyMyAdult({ learnerId: "l1", reason: "get_my_adult" });
    setOnline(true);
    fetchMock.mockResolvedValueOnce(respond(409, { error: "no_adult_to_notify" }));
    const result = await flushAdultNotifyQueue();
    expect(result.dropped).toBe(1);
    expect(pendingAdultNotifies()).toHaveLength(0);
  });

  it("does nothing while the device reports no connection", async () => {
    setOnline(false);
    await notifyMyAdult({ learnerId: "l1", reason: "get_my_adult" });
    fetchMock.mockClear();
    const result = await flushAdultNotifyQueue();
    expect(result.kept).toBe(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("AG4 deliveredTo honesty and extended AdultAlert reasons", () => {
  it("returns parsed deliveredTo recipients and skips failed recipient entries", async () => {
    fetchMock.mockResolvedValueOnce(
      respond(201, {
        requestId: "req-dv1",
        accepted: true,
        deliveredTo: [
          { role: "teacher", name: "Ms. Alvarez", status: "sent" },
          { role: "parent", name: "Maya", status: "failed" },
          { role: "case_manager", name: "Mr. Okafor" },
        ],
      }),
    );
    const out = await notifyMyAdult({ learnerId: "l1", reason: "too_hard" });
    expect(out.delivery).toBe("sent");
    expect(out.requestId).toBe("req-dv1");
    expect(out.deliveredTo).toEqual([
      { role: "teacher", name: "Ms. Alvarez" },
      { role: "case_manager", name: "Mr. Okafor" },
    ]);
  });

  it("never claims sent when the server explicitly returns an empty deliveredTo list", async () => {
    fetchMock.mockResolvedValueOnce(
      respond(201, {
        requestId: "req-empty",
        accepted: true,
        deliveredTo: [],
      }),
    );
    const out = await notifyMyAdult({ learnerId: "l1", reason: "too_loud" });
    expect(out.delivery).toBe("queued");
    expect(out.requestId).toBeNull();
    expect(out.deliveredTo).toEqual([]);
  });

  it("queues and replays low-urgency Calm and SupportTray reasons", async () => {
    setOnline(false);
    for (const reason of ["break", "quiet", "i_feel_bad", "too_hard", "too_loud"] as const) {
      const out = await notifyMyAdult({ learnerId: "l1", reason });
      expect(out.delivery).toBe("queued");
    }
    expect(pendingAdultNotifies().map((r) => r.reason)).toEqual([
      "break",
      "quiet",
      "i_feel_bad",
      "too_hard",
      "too_loud",
    ]);
    setOnline(true);
    const flushed = await flushAdultNotifyQueue();
    expect(flushed.sent).toBe(5);
    expect(pendingAdultNotifies()).toHaveLength(0);
  });
});
