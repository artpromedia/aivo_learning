/**
 * Staging #1260 — web lesson-shell prepare client cold-path recovery:
 *   - sends Idempotency-Key + acceptsStatuses: ["preparing"] when keyed;
 *   - reconciles HTTP 202 `preparing` via authorized GET without replaying POST;
 *   - reconciles ambiguous POST loss (timeout / network / 504) via authorized GET;
 *   - surfaces typed refusal (`lesson_gate_failed`) without falling back to mirror;
 *   - surfaces `prepare_operation_expired` as retryable error;
 *   - stops polling immediately on AbortSignal cancellation.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { prepareLessonShell } from "../lesson-shell";

const BFF_PREPARE = "/api/bff/learning/api/learning/lesson-shell/prepare";
const LOCAL_PREPARE = "/api/lesson-shell/prepare";

interface RecordedCall {
  method: string;
  path: string;
  headers: Record<string, string>;
  body: unknown;
}

let calls: RecordedCall[] = [];
let responder: (call: RecordedCall, index: number) => Promise<Response>;

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  calls = [];
  responder = async () => jsonRes({ status: "ready", sessionId: "s-default" }, 200);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const path = url.replace(/^https?:\/\/[^/]+/, "");
      const headers: Record<string, string> = {};
      new Headers(init?.headers).forEach((v, k) => {
        headers[k.toLowerCase()] = v;
      });
      const call: RecordedCall = {
        method: (init?.method ?? "GET").toUpperCase(),
        path,
        headers,
        body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
      };
      const idx = calls.length;
      calls.push(call);
      if (init?.signal?.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }
      return responder(call, idx);
    }),
  );
});

afterEach(() => vi.unstubAllGlobals());

describe("prepareLessonShell cold-path 202 and lost-response reconciliation", () => {
  it("handles HTTP 202 preparing by polling GET /prepare with the same Idempotency-Key until ready (one POST only)", async () => {
    let onPreparingCount = 0;
    let polls = 0;
    responder = async (call) => {
      if (call.method === "POST" && call.path === BFF_PREPARE) {
        return jsonRes({ status: "preparing", operationState: "pending", operationKey: "op-cold-1", retryAfterMs: 50 }, 202);
      }
      if (call.method === "GET" && call.path.startsWith(`${BFF_PREPARE}?`)) {
        polls += 1;
        if (polls === 1) {
          return jsonRes({ status: "preparing", operationState: "pending", operationKey: "op-cold-1", retryAfterMs: 50 }, 202);
        }
        return jsonRes({ status: "ready", operationState: "ready", sessionId: "sess-cold-1", replayed: true }, 200);
      }
      throw new Error(`unexpected ${call.method} ${call.path}`);
    };

    const res = await prepareLessonShell(
      { learnerId: "l-1", tutorSlug: "nova", startFresh: true, acceptsStatuses: ["preparing"] },
      "op-cold-1",
      { onPreparing: () => { onPreparingCount += 1; }, pollIntervalMs: 50, reconcileBudgetMs: 5_000 },
    );

    expect(res.status).toBe("success");
    expect(res.status === "success" && res.data?.sessionId).toBe("sess-cold-1");
    expect(onPreparingCount).toBe(1);
    const posts = calls.filter((c) => c.method === "POST");
    const gets = calls.filter((c) => c.method === "GET");
    expect(posts).toHaveLength(1);
    expect(posts[0].headers["idempotency-key"]).toBe("op-cold-1");
    expect((posts[0].body as { acceptsStatuses?: string[] }).acceptsStatuses).toContain("preparing");
    expect(gets).toHaveLength(2);
    expect(gets.every((g) => g.headers["idempotency-key"] === "op-cold-1")).toBe(true);
    expect(calls.some((c) => c.path === LOCAL_PREPARE)).toBe(false);
  });

  it("reconciles an ambiguous POST network failure via GET /prepare and recovers the committed session without replaying POST", async () => {
    responder = async (call) => {
      if (call.method === "POST" && call.path === BFF_PREPARE) {
        throw new TypeError("connection reset after commit");
      }
      if (call.method === "GET" && call.path.startsWith(`${BFF_PREPARE}?`)) {
        return jsonRes({ status: "ready", operationState: "ready", sessionId: "sess-recovered-1", replayed: true }, 200);
      }
      throw new Error(`unexpected ${call.method} ${call.path}`);
    };

    const res = await prepareLessonShell(
      { learnerId: "l-1", tutorSlug: "nova", startFresh: true } as never,
      "op-lost-1",
      { pollIntervalMs: 50, reconcileBudgetMs: 5_000 },
    );

    expect(res.status).toBe("success");
    expect(res.status === "success" && res.data?.sessionId).toBe("sess-recovered-1");
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(1);
    expect(calls.filter((c) => c.method === "GET")).toHaveLength(1);
  });

  it("surfaces a refused operation (503 lesson_gate_failed) on GET reconcile without falling back to the local mirror", async () => {
    responder = async (call) => {
      if (call.method === "POST") {
        return jsonRes({ status: "preparing", operationState: "pending", retryAfterMs: 50 }, 202);
      }
      return jsonRes(
        { error: "lesson_gate_failed", code: "lesson_gate_failed", operationState: "refused", failedGates: ["redteam-review"], retryable: true },
        503,
      );
    };

    const res = await prepareLessonShell(
      { learnerId: "l-1", tutorSlug: "nova", startFresh: true } as never,
      "op-refused-1",
      { pollIntervalMs: 50, reconcileBudgetMs: 5_000 },
    );

    expect(res.status).toBe("error");
    expect(res.status === "error" && (res.error?.details as { code?: string })?.code).toBe("lesson_gate_failed");
    expect(calls.some((c) => c.path === LOCAL_PREPARE)).toBe(false);
  });

  it("surfaces an expired pending operation cleanly as prepare_operation_expired", async () => {
    responder = async (call) => {
      if (call.method === "POST") {
        return jsonRes({ status: "preparing", operationState: "pending", retryAfterMs: 50 }, 202);
      }
      return jsonRes({ status: "expired", operationState: "expired", code: "prepare_operation_expired", retryable: true }, 200);
    };

    const res = await prepareLessonShell(
      { learnerId: "l-1", tutorSlug: "nova", startFresh: true } as never,
      "op-expired-1",
      { pollIntervalMs: 50, reconcileBudgetMs: 5_000 },
    );

    expect(res.status).toBe("error");
    expect(res.status === "error" && res.error?.code).toBe("prepare_operation_expired");
  });

  it("reclaims an explicitly expired prepare once on the same key and reconciles the next result", async () => {
    const key = "op-reclaim";
    responder = async (call, index) => {
      if (call.method === "POST") return jsonRes({ status: "preparing", retryAfterMs: 50 }, 202);
      return index === 1
        ? jsonRes({ status: "expired", operationState: "expired", operationKey: key, code: "prepare_operation_expired", retryable: true })
        : jsonRes({ status: "ready", sessionId: "recovered" });
    };
    const result = await prepareLessonShell(
      { learnerId: "l-1", tutorSlug: "nova", startFresh: true }, key, { acceptPreparing: true },
    );
    expect(result).toMatchObject({ status: "success", data: { sessionId: "recovered" } });
    expect(calls.map(c => c.method)).toEqual(["POST", "GET", "POST", "GET"]);
    expect(calls.every(c => c.headers["idempotency-key"] === key)).toBe(true);
    expect(calls[2].body).toEqual(calls[0].body);
  });

  it.each([
    ["op-expired", true, 2], ["different-key", true, 1], ["op-expired", false, 1],
  ] as const)("bounds expiry recovery for key %s with retryable %s", async (operationKey, retryable, posts) => {
    responder = async (call) => call.method === "POST"
      ? jsonRes({ status: "preparing", retryAfterMs: 50 }, 202)
      : jsonRes({ status: "expired", operationState: "expired", operationKey, code: "prepare_operation_expired", retryable });
    const result = await prepareLessonShell(
      { learnerId: "l-1", tutorSlug: "nova", startFresh: true }, "op-expired", { acceptPreparing: true },
    );
    expect(result).toMatchObject({ status: "error", error: { code: "prepare_operation_expired" } });
    expect(calls.filter(c => c.method === "POST")).toHaveLength(posts);
  });

  it("stops polling immediately when AbortSignal cancels reconciliation", async () => {
    const ctrl = new AbortController();
    responder = async (call) => {
      if (call.method === "POST") {
        setTimeout(() => ctrl.abort(), 15);
        return jsonRes({ status: "preparing", operationState: "pending", retryAfterMs: 500 }, 202);
      }
      throw new Error("should not poll after abort");
    };

    const res = await prepareLessonShell(
      { learnerId: "l-1", tutorSlug: "nova", startFresh: true } as never,
      "op-abort-1",
      { signal: ctrl.signal, pollIntervalMs: 500, reconcileBudgetMs: 5_000 },
    );

    expect(res.status).toBe("error");
    expect(res.status === "error" && res.error?.code).toBe("ABORTED");
    expect(calls.filter((c) => c.method === "GET")).toHaveLength(0);
  });
});

/**
 * A refused operation is a refusal whatever status line carried it.
 * learning-svc answers one with 503/409; these cases cover an intermediary
 * that rewrote the status to 200, which would otherwise reach the hook as a
 * "success" with no session and no lesson.
 */
describe("prepareLessonShell treats operationState 'refused' on a 2xx as a refusal", () => {
  const refusedBody = {
    error: "lesson_gate_failed",
    code: "lesson_gate_failed",
    operationState: "refused",
    failedGates: ["redteam-review"],
    retryable: false,
    readyTutors: [{ tutorSlug: "sage", subject: "Reading", nextLessonTitle: null }],
  };

  it("on the keyed POST answer", async () => {
    responder = async (call) => {
      if (call.method === "POST" && call.path === BFF_PREPARE) return jsonRes(refusedBody, 200);
      throw new Error(`unexpected ${call.method} ${call.path}`);
    };

    const res = await prepareLessonShell(
      { learnerId: "l-1", tutorSlug: "nova", startFresh: true } as never,
      "op-refused-200",
      { pollIntervalMs: 50, reconcileBudgetMs: 5_000 },
    );

    expect(res.status).toBe("error");
    expect(res.status === "error" && res.error?.code).toBe("lesson_gate_failed");
    expect(res.status === "error" && res.error?.details).toMatchObject({ code: "lesson_gate_failed", retryable: false });
    expect(calls).toHaveLength(1);
    expect(calls.some((c) => c.path === LOCAL_PREPARE)).toBe(false);
  });

  it("on the GET reconcile answer, without replaying the POST", async () => {
    responder = async (call) => {
      if (call.method === "POST") return jsonRes({ status: "preparing", operationState: "pending", retryAfterMs: 50 }, 202);
      return jsonRes(refusedBody, 200);
    };

    const res = await prepareLessonShell(
      { learnerId: "l-1", tutorSlug: "nova", startFresh: true } as never,
      "op-refused-200-poll",
      { pollIntervalMs: 50, reconcileBudgetMs: 5_000 },
    );

    expect(res.status).toBe("error");
    expect(res.status === "error" && res.error?.code).toBe("lesson_gate_failed");
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(1);
    expect(calls.some((c) => c.path === LOCAL_PREPARE)).toBe(false);
  });

  it("on the unkeyed POST answer, and names the refusal when the body carries no code", async () => {
    responder = async (call) => {
      if (call.method === "POST" && call.path === BFF_PREPARE) return jsonRes({ operationState: "refused" }, 200);
      throw new Error(`unexpected ${call.method} ${call.path}`);
    };

    const res = await prepareLessonShell({ learnerId: "l-1", tutorSlug: "nova", startFresh: true } as never);

    expect(res.status).toBe("error");
    expect(res.status === "error" && res.error?.code).toBe("prepare_operation_refused");
    expect(calls.some((c) => c.path === LOCAL_PREPARE)).toBe(false);
  });

  it("leaves a served lesson untouched", async () => {
    responder = async () => jsonRes({ status: "ready", operationState: "ready", sessionId: "sess-ok-1" }, 200);

    const res = await prepareLessonShell(
      { learnerId: "l-1", tutorSlug: "nova", startFresh: true } as never,
      "op-ok-1",
      { pollIntervalMs: 50, reconcileBudgetMs: 5_000 },
    );

    expect(res.status).toBe("success");
    expect(res.status === "success" && res.data?.sessionId).toBe("sess-ok-1");
  });
});
