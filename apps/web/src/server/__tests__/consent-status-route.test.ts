/**
 * WS6 "revocable in Settings" — the web parent control's server half.
 *
 * GET /api/compliance/consent?learnerId= is what the control renders from, so
 * what this pins is the property the control depends on: the response reflects
 * the LEDGER (base grant + `third_party_ai` token), it is scoped to the caller's
 * own learner, and a full set→read→set→read cycle through the real handlers
 * flips only the third-party token while the base consent survives.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

type Envelope<T> = { status: string; data?: T; error?: { code: string } };
async function json<T>(res: Response) { return (await res.json()) as Envelope<T>; }
type StatusData = { learnerId: string; active: boolean; thirdPartyAi: boolean };

const get = async (learnerId: string) => {
  const { GET } = await import("../../app/api/compliance/consent/route");
  return GET(new Request(`http://localhost/api/compliance/consent?learnerId=${encodeURIComponent(learnerId)}`));
};
const getDecision = async (learnerId: string) => {
  const { GET } = await import("../../app/api/compliance/consent/route");
  return GET(new Request(`http://localhost/api/compliance/consent?learnerId=${encodeURIComponent(learnerId)}&include=third_party_ai_decision`));
};
type DecisionData = StatusData & { guardianActive: boolean; thirdPartyAiEverGranted: boolean };
const post = async (body: unknown) => {
  const { POST } = await import("../../app/api/compliance/consent/route");
  return POST(new Request("http://localhost/api/compliance/consent", { method: "POST", body: JSON.stringify(body) }));
};

let T: string;
beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-consent-status-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  const db = await getDb();
  const s = await import("../db/schema");
  await db.insert(s.learners).values([
    { id: "cs-ari", tenantId: T, firstName: "Ari", lastName: "Stone", grade: "Grade 2", guardianIds: ["cs-parent"] },
    { id: "cs-other", tenantId: T, firstName: "Bea", lastName: "Lopez", grade: "Grade 4", guardianIds: ["cs-stranger"] },
    { id: "cs-cal", tenantId: T, firstName: "Cal", lastName: "Stone", grade: "Grade 3", guardianIds: ["cs-parent"] },
    { id: "cs-dee", tenantId: T, firstName: "Dee", lastName: "Stone", grade: "Grade 1", guardianIds: ["cs-parent"] },
  ]).onConflictDoNothing();
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: "cs-parent", role: "parent", tenantId: T });
}, 120_000);

describe("GET /api/compliance/consent?learnerId=", () => {
  it("requires learnerId", async () => {
    const res = await get("");
    expect(res.status).toBe(400);
    expect((await json(res)).error?.code).toBe("VALIDATION");
  });

  it("is scoped: a parent cannot read another family's learner", async () => {
    const res = await get("cs-other");
    expect(res.status).toBe(403);
    expect((await json(res)).error?.code).toBe("FORBIDDEN");
  });

  it("reflects the ledger through a grant → allow → read → revoke → read cycle", async () => {
    // Nothing on file: unchecked, and the control must say so (no base consent).
    let body = await json<StatusData>(await get("cs-ari"));
    expect(body.data).toEqual({ learnerId: "cs-ari", active: false, thirdPartyAi: false });

    // set_ai_processing with NO base consent is a no-op the control must surface.
    const noop = await json<{ updated: boolean }>(await post({ action: "set_ai_processing", learnerId: "cs-ari", allowed: true }));
    expect(noop.data?.updated).toBe(false);
    body = await json<StatusData>(await get("cs-ari"));
    expect(body.data?.thirdPartyAi).toBe(false);

    // Base grant never implies the third-party token.
    expect((await post({ action: "grant", learnerId: "cs-ari", method: "signed_form" })).status).toBe(200);
    body = await json<StatusData>(await get("cs-ari"));
    expect(body.data).toEqual({ learnerId: "cs-ari", active: true, thirdPartyAi: false });

    // Affirmative opt-in from the Settings surface, evidenceRef recorded.
    const on = await json<{ updated: boolean; allowed?: boolean }>(
      await post({ action: "set_ai_processing", learnerId: "cs-ari", allowed: true, evidenceRef: "settings-web:parent-privacy-consent:ai-responsible-use" }),
    );
    expect(on.data).toMatchObject({ updated: true, allowed: true });
    body = await json<StatusData>(await get("cs-ari"));
    expect(body.data).toEqual({ learnerId: "cs-ari", active: true, thirdPartyAi: true });

    // Revoke ONLY the token: base consent stays active.
    const off = await json<{ updated: boolean; allowed?: boolean }>(await post({ action: "set_ai_processing", learnerId: "cs-ari", allowed: false }));
    expect(off.data).toMatchObject({ updated: true, allowed: false });
    body = await json<StatusData>(await get("cs-ari"));
    expect(body.data).toEqual({ learnerId: "cs-ari", active: true, thirdPartyAi: false });

    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { and, eq } = await import("drizzle-orm");
    const rows = await (await getDb()).select().from(s.consents).where(and(eq(s.consents.learnerId, "cs-ari"), eq(s.consents.status, "active")));
    expect(rows).toHaveLength(1);
    expect(rows[0].scope).not.toContain("third_party_ai");
  });

  it("include=third_party_ai_decision reports the facts the one-time question needs; the default shape is unchanged", async () => {
    // Nothing on file: no guardian decision, so nothing to ask about.
    let decision = await json<DecisionData>(await getDecision("cs-cal"));
    expect(decision.data).toEqual({ learnerId: "cs-cal", active: false, thirdPartyAi: false, guardianActive: false, thirdPartyAiEverGranted: false });

    // A consent from before the AI disclosure (base scope only): ask.
    expect((await post({ action: "grant", learnerId: "cs-cal", method: "in_app_attestation" })).status).toBe(200);
    decision = await json<DecisionData>(await getDecision("cs-cal"));
    expect(decision.data).toEqual({ learnerId: "cs-cal", active: true, thirdPartyAi: false, guardianActive: true, thirdPartyAiEverGranted: false });
    // The plain read keeps its exact legacy shape.
    expect((await json<StatusData>(await get("cs-cal"))).data).toEqual({ learnerId: "cs-cal", active: true, thirdPartyAi: false });

    // Agreeing on the question (the existing grant path) records it ...
    const agreed = await json<{ updated: boolean; allowed?: boolean }>(await post({
      action: "set_ai_processing", learnerId: "cs-cal", allowed: true,
      evidenceRef: "web/parent#third-party-ai-prompt;policy-text=enrollment-ai-disclosure/2026-12-04",
    }));
    expect(agreed.data).toMatchObject({ updated: true, allowed: true });
    decision = await json<DecisionData>(await getDecision("cs-cal"));
    expect(decision.data).toEqual({ learnerId: "cs-cal", active: true, thirdPartyAi: true, guardianActive: true, thirdPartyAiEverGranted: true });

    // ... and turning it off later in Privacy settings never brings the question back.
    await post({ action: "set_ai_processing", learnerId: "cs-cal", allowed: false });
    decision = await json<DecisionData>(await getDecision("cs-cal"));
    expect(decision.data).toEqual({ learnerId: "cs-cal", active: true, thirdPartyAi: false, guardianActive: true, thirdPartyAiEverGranted: true });
  });

  it("an enrollment grant records exactly ai_tutoring,data_processing,third_party_ai; nothing is left to ask", async () => {
    const granted = await post({
      action: "grant", learnerId: "cs-dee", method: "in_app_attestation",
      scope: "ai_tutoring,data_processing,third_party_ai",
      evidenceRef: "web/discovery#guardian-consent;policy-text=enrollment-ai-disclosure/2026-12-04",
    });
    expect(granted.status).toBe(200);
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { and, eq } = await import("drizzle-orm");
    const rows = await (await getDb()).select().from(s.consents).where(and(eq(s.consents.learnerId, "cs-dee"), eq(s.consents.status, "active")));
    expect(rows).toHaveLength(1);
    expect(rows[0].scope).toBe("ai_tutoring,data_processing,third_party_ai");
    expect(rows[0].evidenceRef).toBe("web/discovery#guardian-consent;policy-text=enrollment-ai-disclosure/2026-12-04");
    const decision = await json<DecisionData>(await getDecision("cs-dee"));
    expect(decision.data).toEqual({ learnerId: "cs-dee", active: true, thirdPartyAi: true, guardianActive: true, thirdPartyAiEverGranted: true });
  });

  it("refuses anonymous callers", async () => {
    currentCookie = undefined;
    const res = await get("cs-ari");
    expect(res.status).toBeGreaterThanOrEqual(401);
    expect(res.status).toBeLessThan(500);
  });
});
