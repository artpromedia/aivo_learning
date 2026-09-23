/**
 * P05 — the explicit Free answer through the SHARED client the mobile app
 * uses (`api.activateFreePlan` → BFF transport), with fetch stubbed at the
 * wire and the bodies billing-svc actually sends.
 *
 * Scheduled mobile E2E run 35815707186 (job 107041748555): billing-svc's
 * bare 409 `{ error: "Tenant has an active subscription…", plan, status }`
 * reached the plan station as `SVC_409`, which renders "Something changed
 * while you were working", because only the web-only signup helper ever
 * produced `SUBSCRIPTION_ACTIVE`. These locks make both server generations
 * normalize to the one code, keep WHOSE coverage was decided, and send the
 * learner so billing-svc can decide per child.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as api from "@/lib/api";
import { activateFreePlan as signupActivateFreePlan } from "@/lib/api/signupPlan";
import { errorText } from "@/lib/errors/presentation";
import { subscriptionActiveVerdict, SUBSCRIPTION_ACTIVE } from "@/lib/api/wire/free-activation";

const LEARNER = "11111111-1111-4111-8111-111111111111";

function respond(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response;
}

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const sentBody = () => JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body));

describe("api.activateFreePlan (shared web/mobile client)", () => {
  it("names the learner and reports the server's $0 / no-card Free", async () => {
    fetchMock.mockResolvedValue(
      respond(200, { status: "activated", tenantId: "t-1", learnerId: LEARNER, plan: "free", amountCents: 0, requiresPaymentMethod: false, includedTutors: ["sage"], weeklyInstructionMinutes: 60, learnerLimit: null }),
    );
    const res = await api.activateFreePlan("t-1", LEARNER);
    expect(String(fetchMock.mock.calls[0][0])).toContain("/api/bff/billing/api/billing/free/activate");
    expect(sentBody()).toEqual({ tenantId: "t-1", learnerId: LEARNER });
    expect(res.status).toBe("success");
    expect(res.data).toMatchObject({ activated: true, plan: "free", learnerId: LEARNER, amountCents: 0, requiresPaymentMethod: false });
  });

  it("keeps the legacy tenant-only body when no learner is named", async () => {
    fetchMock.mockResolvedValue(respond(200, { status: "activated", tenantId: "t-1", plan: "free" }));
    await api.activateFreePlan("t-1");
    expect(sentBody()).toEqual({ tenantId: "t-1" });
  });

  it("the typed per-learner verdict arrives as SUBSCRIPTION_ACTIVE naming the plan AND the learner", async () => {
    fetchMock.mockResolvedValue(
      respond(409, { error: "Learner is already covered by an active paid plan", code: "SUBSCRIPTION_ACTIVE", plan: "pro", status: "active", source: "assignment", learnerId: LEARNER }),
    );
    const res = await api.activateFreePlan("t-1", LEARNER);
    expect(res.status).toBe("error");
    expect(res.error?.code).toBe(SUBSCRIPTION_ACTIVE);
    expect(subscriptionActiveVerdict(res.error)).toEqual({ plan: "pro", status: "active", source: "assignment", learnerId: LEARNER });
  });

  it("the nightly bare 409 (older billing-svc) is the same code — as a TENANT verdict, not this child's", async () => {
    fetchMock.mockResolvedValue(
      respond(409, { error: "Tenant has an active subscription; cancel it to downgrade to Free", plan: "pro", status: "active" }),
    );
    const res = await api.activateFreePlan("t-1", LEARNER);
    expect(res.error?.code).toBe(SUBSCRIPTION_ACTIVE);
    expect(subscriptionActiveVerdict(res.error)?.learnerId).toBeNull();
    // …and it is never presented as the generic conflict copy.
    expect(errorText(res.error, (k) => `errors.${k}`, "fallback")).toBe("fallback");
  });

  it("an unrelated 409 stays what it is", async () => {
    fetchMock.mockResolvedValue(respond(409, { error: "state_changed" }));
    const res = await api.activateFreePlan("t-1", LEARNER);
    expect(res.error?.code).toBe("STATE_CHANGED");
    expect(subscriptionActiveVerdict(res.error)).toBeNull();
    fetchMock.mockResolvedValue(respond(409, { error: "something else" }));
    const other = await api.activateFreePlan("t-1", LEARNER);
    expect(other.error?.code).toBe("SVC_409");
  });

  it("a TYPED refusal that is not SUBSCRIPTION_ACTIVE is never relabelled 'already covered', whatever its text (h4)", async () => {
    // billing-svc answers an organization's ENDED sponsorship with 409
    // SPONSORSHIP_ENDED: Free was NOT activated and the learner is not
    // covered. The legacy-shape heuristic (untyped 409 + "active
    // subscription" + plan) must never turn a typed answer into a claim of
    // coverage — "no active subscription" would otherwise read as "covered".
    for (const error of [
      "This learner's sponsored access has ended; the sponsoring organization manages their plan",
      "No active subscription covers this learner: the sponsor's contract has ended",
    ]) {
      fetchMock.mockResolvedValue(
        respond(409, { error, code: "SPONSORSHIP_ENDED", plan: "enterprise", status: "expired", source: "tenant", sponsorshipType: "enterprise", learnerId: LEARNER }),
      );
      const res = await api.activateFreePlan("t-1", LEARNER);
      expect(res.status).toBe("error");
      expect(res.error?.code).not.toBe(SUBSCRIPTION_ACTIVE);
      expect(subscriptionActiveVerdict(res.error)).toBeNull();
    }
  });
});

describe("signupPlan.activateFreePlan (web onboarding)", () => {
  it("names the learner and keeps whose coverage the server decided", async () => {
    fetchMock.mockResolvedValue(
      respond(409, { error: "Learner is already covered by an active paid plan", code: "SUBSCRIPTION_ACTIVE", plan: "premium", status: "trialing", source: "assignment", learnerId: LEARNER }),
    );
    const res = await signupActivateFreePlan("t-1", LEARNER);
    expect(sentBody()).toEqual({ tenantId: "t-1", learnerId: LEARNER });
    expect(res.error?.code).toBe(SUBSCRIPTION_ACTIVE);
    expect(res.error?.details).toMatchObject({ plan: "premium", learnerId: LEARNER, source: "assignment" });
  });

  it("the bare legacy 409 is SUBSCRIPTION_ACTIVE as a TENANT verdict — it names no learner", async () => {
    fetchMock.mockResolvedValue(
      respond(409, { error: "Tenant has an active subscription; cancel it to downgrade to Free", plan: "pro", status: "active" }),
    );
    const res = await signupActivateFreePlan("t-1", LEARNER);
    expect(res.error?.code).toBe(SUBSCRIPTION_ACTIVE);
    expect(subscriptionActiveVerdict(res.error)).toEqual({ plan: "pro", status: "active", source: null, learnerId: null });
  });

  it("an unrelated 409 is NOT relabelled 'already covered' (h4)", async () => {
    // This client used to turn EVERY 409 into SUBSCRIPTION_ACTIVE — a claim
    // of paid coverage the server never made.
    fetchMock.mockResolvedValue(respond(409, { error: "state_changed" }));
    const res = await signupActivateFreePlan("t-1", LEARNER);
    expect(res.status).toBe("error");
    expect(res.error?.code).not.toBe(SUBSCRIPTION_ACTIVE);
    expect(subscriptionActiveVerdict(res.error)).toBeNull();
  });

  it("SPONSORSHIP_ENDED keeps its own code: Free was not saved and nothing is 'covered' (h4)", async () => {
    fetchMock.mockResolvedValue(
      respond(409, {
        error: "No active subscription covers this learner: the sponsor's contract has ended",
        code: "SPONSORSHIP_ENDED",
        plan: "enterprise",
        status: "expired",
        learnerId: LEARNER,
      }),
    );
    const res = await signupActivateFreePlan("t-1", LEARNER);
    expect(res.status).toBe("error");
    expect(res.error?.code).toBe("SPONSORSHIP_ENDED");
    expect(subscriptionActiveVerdict(res.error)).toBeNull();
  });
});
