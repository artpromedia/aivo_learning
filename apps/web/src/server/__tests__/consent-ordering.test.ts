/**
 * COPPA consent ordering + honest method (marketing pack M06, 2026-09-18).
 *
 *  • Persisting the CHILD's baseline responses is covered child-data
 *    processing: without an active guardian consent the write is refused
 *    (409 COPPA_CONSENT_REQUIRED) — the flow collects consent BEFORE the
 *    child's activities, and the server enforces it whatever the client did.
 *  • The BFF child-data gate addresses the adaptive baseline start path the
 *    same way (the assessment service collects the answers).
 *  • The recorded method is HONEST: an on-screen guardian affirmation is
 *    `in_app_attestation` with its surface as evidence — never a signed form.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

type Envelope<T> = { status: string; data?: T; error?: { code: string; action?: string; retryable?: boolean; learnerId?: string } };
async function json<T>(res: Response) { return (await res.json()) as Envelope<T>; }

const postBaseline = async (learnerId: string, body: unknown) => {
  const { POST } = await import("../../app/api/learners/[learnerId]/baseline/route");
  return POST(
    new Request(`http://localhost/api/learners/${learnerId}/baseline`, { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ learnerId }) },
  );
};
const postConsent = async (body: unknown) => {
  const { POST } = await import("../../app/api/compliance/consent/route");
  return POST(new Request("http://localhost/api/compliance/consent", { method: "POST", body: JSON.stringify(body) }));
};
/** Drive the BFF child-data gate for an adaptive-baseline START on `learnerId`. */
const postBaselineStartBff = async (learnerId: string) => {
  const { POST } = await import("../../app/api/bff/[svc]/[...path]/route");
  return POST(
    new Request(`http://localhost/api/bff/assessment/api/baseline/${learnerId}/start`, { method: "POST", body: "{}" }),
    { params: Promise.resolve({ svc: "assessment", path: ["api", "baseline", learnerId, "start"] }) },
  );
};

let T: string;
beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-consent-ordering-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  const db = await getDb();
  const s = await import("../db/schema");
  await db.insert(s.learners).values([
    { id: "co-kid", tenantId: T, firstName: "Kai", lastName: "Ordering", grade: "Grade 1", guardianIds: ["co-parent"] },
    // A second in-tenant learner that never receives consent — pins the BFF
    // gate's 409 without depending on co-kid's grant state.
    { id: "co-kid-unconsented", tenantId: T, firstName: "Rae", lastName: "Ordering", grade: "Grade 1", guardianIds: ["co-parent"] },
  ]).onConflictDoNothing();
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: "co-parent", role: "parent", tenantId: T });
}, 120_000);

describe("consent BEFORE the child's baseline responses", () => {
  it("refuses to persist baseline responses without an active guardian consent (409)", async () => {
    const res = await postBaseline("co-kid", { score: 3, total: 5, responses: [{ correct: true }] });
    expect(res.status).toBe(409);
    expect((await json(res)).error?.code).toBe("COPPA_CONSENT_REQUIRED");
  });

  it("names the next step on the refusal: record_consent, not retryable, for this learner", async () => {
    // A client that only sees a 409 retries a write that cannot succeed until
    // a guardian records consent; the typed action lets it open that step.
    const res = await postBaseline("co-kid-unconsented", { score: 1, total: 2, responses: [] });
    expect(res.status).toBe(409);
    const error = (await json(res)).error;
    expect(error?.code).toBe("COPPA_CONSENT_REQUIRED");
    expect(error?.action).toBe("record_consent");
    expect(error?.retryable).toBe(false);
    expect(error?.learnerId).toBe("co-kid-unconsented");
  });

  it("records the on-screen grant with its honest method + surface evidence, then the write proceeds", async () => {
    const granted = await postConsent({
      action: "grant",
      learnerId: "co-kid",
      method: "in_app_attestation",
      evidenceRef: "web/onboarding/baseline-adaptive#guardian-consent",
    });
    expect(granted.status).toBe(200);

    const { getDb } = await import("../db/client");
    const { eq, and } = await import("drizzle-orm");
    const s = await import("../db/schema");
    const db = await getDb();
    const rows = await db.select().from(s.consents)
      .where(and(eq(s.consents.tenantId, T), eq(s.consents.learnerId, "co-kid"), eq(s.consents.status, "active")));
    expect(rows.length).toBe(1);
    expect(rows[0].method).toBe("in_app_attestation");
    expect(rows[0].evidenceRef).toBe("web/onboarding/baseline-adaptive#guardian-consent");
    expect(rows[0].guardianId).toBe("co-parent");

    const res = await postBaseline("co-kid", { score: 3, total: 5, responses: [{ correct: true }] });
    expect(res.status).toBe(200);
  });
});

describe("BFF child-data gate addresses the adaptive baseline start", () => {
  it("names the learner on EVERY discovery write path and on nothing else", async () => {
    const { childDataGateLearnerId } = await import("../../lib/services/childDataGates");
    expect(childDataGateLearnerId("assessment", ["api", "baseline", "co-kid", "start"])).toBe("co-kid");
    expect(childDataGateLearnerId("assessment", ["api", "baseline", "co%2Dkid", "start"])).toBe("co-kid");
    // The child's answers, the run's state and the profile derived from them:
    // only `start` used to be gated, so a withdrawal mid-run stopped nothing.
    for (const write of ["respond", "pause", "finalize"]) {
      expect(childDataGateLearnerId("assessment", ["api", "baseline", "co-kid", write]), write).toBe("co-kid");
    }
    // Reads and other services are never gated here.
    for (const read of ["discovery", "placements", "finalization", "waiting", "adaptive-profile"]) {
      expect(childDataGateLearnerId("assessment", ["api", "baseline", "co-kid", read]), read).toBeNull();
    }
    expect(childDataGateLearnerId("family", ["api", "baseline", "co-kid", "start"])).toBeNull();
    expect(childDataGateLearnerId("assessment", ["api", "health"])).toBeNull();
  });

  // The gate only runs once a service URL is configured (an unconfigured
  // service short-circuits to 503 before the gate — exactly what happens in a
  // plain unit env, and NOT what happens on staging where the service is
  // configured). Point at a dead port so the gate runs but any proxied request
  // fails fast at connect.
  const priorUrl = process.env.ASSESSMENT_SVC_URL;
  beforeAll(() => { process.env.ASSESSMENT_SVC_URL = "http://127.0.0.1:9"; });
  afterAll(() => {
    if (priorUrl === undefined) delete process.env.ASSESSMENT_SVC_URL;
    else process.env.ASSESSMENT_SVC_URL = priorUrl;
  });

  it("returns 409 COPPA_CONSENT_REQUIRED for an IN-TENANT learner without consent", async () => {
    const res = await postBaselineStartBff("co-kid-unconsented");
    expect(res.status).toBe(409);
    expect((await json(res)).error?.code).toBe("COPPA_CONSENT_REQUIRED");
  });

  it("the BFF gate's refusal carries action record_consent and retryable false", async () => {
    const res = await postBaselineStartBff("co-kid-unconsented");
    expect(res.status).toBe(409);
    const error = (await json(res)).error;
    expect(error?.action).toBe("record_consent");
    expect(error?.retryable).toBe(false);
    expect(error?.learnerId).toBe("co-kid-unconsented");
  });

  it("does NOT answer a consent prompt for a FOREIGN learner — authorization precedes consent", async () => {
    // A learner in another tenant is not "unconsented", just not theirs: the
    // gate falls through to the upstream service (which fails closed on
    // authorization), never a 409 that implies consent would grant access.
    // Here the dead upstream yields 502, proving the gate did NOT short-circuit.
    const res = await postBaselineStartBff("foreign-tenant-kid");
    expect(res.status).not.toBe(409);
    expect((await json(res)).error?.code).not.toBe("COPPA_CONSENT_REQUIRED");
  });
});
