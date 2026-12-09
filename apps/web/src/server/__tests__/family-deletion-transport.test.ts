import { afterEach, expect, it, vi } from "vitest";
import { governanceDeletion } from "../services/compliance/governanceDeletion";

const env = vi.hoisted(() => {
  const local = process.env.LOCAL_PRIVACY_TARGET;
  if (local && !/^http:\/\/127\.0\.0\.1:\d+$/.test(local)) throw new Error("Use an isolated local service");
  return { local, child: process.env.LOCAL_PRIVACY_LEARNER ?? "test-child" };
});
vi.mock("@/server/core/http", () => ({
  authorize: async () => ({ actor: { role: "parent" } }),
  ok: (data: unknown) => Response.json({ status: "success", data }),
  fail: (code: string, message: string, status: number) => Response.json({ status: "error", error: { code, message } }, { status }),
}));
vi.mock("@/lib/services/auth", () => ({ getServiceSession: async () => ({ accessToken: "local-parent-test" }) }));
vi.mock("@/lib/services/registry", () => ({ serviceBaseUrl: () => env.local ?? "https://governance.invalid" }));
afterEach(() => vi.unstubAllGlobals());

for (const child of [undefined, env.child]) {
  it("submits and withdraws a request without sending an empty JSON document for " + (child ? "a learner" : "an account"), async () => {
    const sample = {
      id: "r1", scope: child ? "learner" : "account", learnerId: child ?? null, status: "pending", reason: null,
      requestedAt: "2026-01-01T00:00:00Z", eligibleAt: "2026-01-31T00:00:00Z", cancelledAt: null, receipt: null,
    };
    const request = vi.fn(async (_url: string, init: RequestInit) => {
      if (init.body === undefined && new Headers(init.headers).has("content-type")) return Response.json({ error: "empty_json" }, { status: 400 });
      return Response.json(init.method === "DELETE" ? { ...sample, status: "cancelled", cancelledAt: "2026-01-02T00:00:00Z" } : sample);
    });
    if (!env.local) vi.stubGlobal("fetch", request);
    const created = await governanceDeletion("POST", child, child ? { confirmation: "DELETE" } : { reason: "test" });
    expect(created.status).toBe(200);
    const pending = (await created.json()).data;
    expect(pending.status).toBe("pending");
    const current = await governanceDeletion("GET", child);
    expect(current.status).toBe(200);
    expect((await current.json()).data.id).toBe(pending.id);
    const withdrawn = await governanceDeletion("DELETE", child);
    expect(withdrawn.status).toBe(200);
    expect((await withdrawn.json()).data).toMatchObject({ id: pending.id, status: "cancelled" });
    if (!env.local) {
      expect(new Headers(request.mock.calls[0][1].headers).get("content-type")).toBe("application/json");
    }
  });
}
it.each([{}, { status: "completed" }, { scope: "learner", status: "pending" }])("refuses malformed account submissions before downstream cleanup: %j", async row => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(row)));
  expect((await governanceDeletion("POST", undefined, {})).status).toBe(502);
});

it("rejects receipts for another learner and invalid completion or withdrawal claims", async () => {
  const { validLearnerDeletion, canWithdrawLearnerRequest } = await import("@/lib/api/learner-deletion");
  const row = {
    id: "request", learnerId: "a", scope: "learner", status: "pending", receipt: null,
    requestedAt: "2026-02-01T00:00:00Z", eligibleAt: "2026-03-03T00:00:00Z", cancelledAt: null,
  };
  expect(validLearnerDeletion(row, "POST", "b")).toBe(false);
  expect(validLearnerDeletion({ ...row, status: "completed" }, "GET", "a")).toBe(false);
  expect(validLearnerDeletion({ ...row, status: "cancelled" }, "DELETE", "a")).toBe(false);
  expect(validLearnerDeletion([row, { ...row, scope: "account" }], "GET", "learners")).toBe(false);
  expect(validLearnerDeletion({ ...row, alreadyRequested: true, status: "held" }, "POST", "a")).toBe(true);
  const cutoff = Date.parse(row.eligibleAt);
  expect(canWithdrawLearnerRequest(row, cutoff - 1)).toBe(true);
  expect(canWithdrawLearnerRequest(row, cutoff)).toBe(false);
  expect(canWithdrawLearnerRequest({ ...row, status: "held" }, cutoff - 1)).toBe(false);
});
