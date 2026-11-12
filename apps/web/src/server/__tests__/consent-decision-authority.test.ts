/**
 * Consent decision authority, validated scope/method, a stable receipt, and an
 * EFFECTIVE withdrawal (migration 0073) — through the real route handlers and
 * the BFF proxy gate, on the app's own database.
 *
 * Before this, POST /api/compliance/consent was gated on READ scope
 * (`iep:read` + "can read this learner"): a teacher, therapist, caregiver or
 * any admin role could grant consent — naming any `guardianId` — or withdraw a
 * guardian's; the scope was free text (any caller could write `speech_capture`
 * onto a learner's consent); every grant inserted another active row; and a
 * withdrawal closed only the newest one, so a learner granted twice stayed
 * consented after the guardian withdrew.
 *
 * Pinned guarantees:
 *   - only a guardian of the learner, or the organisation (district / school
 *     admin of the learner's tenant, method district_authority only), decides.
 *     Every other role is refused on grant, withdrawal and the AI opt-in, and
 *     nothing is written;
 *   - a guardian decides as themself: a `guardianId` naming someone else is
 *     refused; the organisation may name only a real guardian of the learner;
 *   - scope and method are validated against what the authority may decide;
 *   - a grant returns a stable receipt; an identical retry writes nothing and
 *     returns the same decision; a changed grant SUPERSEDES the earlier one
 *     (recorded in the ledger) and never narrows the scope;
 *   - a guardian's withdrawal ends EVERY active decision — the organisation's
 *     included — and every later discovery write is refused at the BFF gate;
 *     the organisation withdraws only its own permission and the response
 *     says consent is still active;
 *   - the third-party-AI opt-in is a guardian's alone;
 *   - migration 0073 retires pre-existing duplicate active rows without
 *     widening or narrowing the learner's effective scope, and records it.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

type Envelope<T> = { status: string; data?: T; error?: { code: string; message?: string } };
const json = async <T,>(res: Response) => (await res.json()) as Envelope<T>;

type Receipt = {
  id: string;
  status: string;
  learnerId: string;
  decisionAuthority: string;
  guardianId: string;
  method: string;
  scope: string;
  policyVersion: string;
  grantedAt: string;
  supersededIds: string[];
  alreadyRecorded: boolean;
};

let T: string;
const as = async (userId: string, role: string) => {
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId, role, tenantId: T });
};
const post = async (body: unknown) => {
  const { POST } = await import("../../app/api/compliance/consent/route");
  return POST(new Request("http://localhost/api/compliance/consent", { method: "POST", body: JSON.stringify(body) }));
};
const bffWrite = async (learnerId: string, write: string) => {
  const { POST } = await import("../../app/api/bff/[svc]/[...path]/route");
  return POST(
    new Request(`http://localhost/api/bff/assessment/api/baseline/${learnerId}/${write}`, { method: "POST", body: "{}" }),
    { params: Promise.resolve({ svc: "assessment", path: ["api", "baseline", learnerId, write] }) },
  );
};
const rowsFor = async (learnerId: string) => {
  const { getDb } = await import("../db/client");
  const { and, eq, asc } = await import("drizzle-orm");
  const s = await import("../db/schema");
  const db = await getDb();
  return db.select().from(s.consents).where(and(eq(s.consents.tenantId, T), eq(s.consents.learnerId, learnerId))).orderBy(asc(s.consents.grantedAt));
};
const ledgerFor = async (learnerId: string) => {
  const { getDb } = await import("../db/client");
  const { getConsentLedger } = await import("../services/compliance/consent");
  return getConsentLedger(await getDb(), T, learnerId);
};
const activeScope = (rows: Array<{ status: string; scope: string }>) =>
  [...new Set(rows.filter((r) => r.status === "active").flatMap((r) => r.scope.split(",").map((t) => t.trim()).filter(Boolean)))].sort();

const KIDS = ["cda-roles", "cda-receipt", "cda-withdraw", "cda-district", "cda-ai", "cda-legacy"] as const;

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-consent-authority-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  // The proxy gate only runs once a service URL is configured; a dead port
  // makes a request that passes the gate fail fast at connect.
  process.env.ASSESSMENT_SVC_URL = "http://127.0.0.1:9";
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  const db = await getDb();
  const s = await import("../db/schema");
  await db
    .insert(s.learners)
    .values(KIDS.map((id) => ({ id, tenantId: T, firstName: "Kid", lastName: id, grade: "Grade 2", guardianIds: ["cda-parent", "cda-coparent"] })))
    .onConflictDoNothing();
}, 120_000);

describe("who may decide a learner's consent", () => {
  it("refuses every role that only READS the learner — grant, withdrawal and the AI opt-in — and writes nothing", async () => {
    for (const [userId, role] of [
      ["cda-teacher", "teacher"],
      ["cda-therapist", "therapist"],
      ["cda-caregiver", "caregiver"],
      ["cda-sped", "sped_lead"],
      ["cda-platform", "platform_admin"],
      ["cda-stranger", "parent"], // a parent, but not this learner's
    ] as const) {
      await as(userId, role);
      for (const body of [
        { action: "grant", learnerId: "cda-roles", guardianId: "cda-parent", method: "in_app_attestation" },
        { action: "grant", learnerId: "cda-roles", guardianId: "anyone-at-all", method: "district_authority" },
        { action: "revoke", learnerId: "cda-roles" },
        { action: "set_ai_processing", learnerId: "cda-roles", allowed: true },
      ]) {
        const res = await post(body);
        expect(res.status, `${role} ${body.action}`).toBe(403);
        expect((await json(res)).error?.code, `${role} ${body.action}`).toBe("CONSENT_AUTHORITY_REQUIRED");
      }
    }
    // A learner session never reaches the decision at all.
    await as("cda-roles", "learner");
    expect((await post({ action: "grant", learnerId: "cda-roles" })).status).toBe(403);
    expect(await rowsFor("cda-roles")).toEqual([]);
    expect(await ledgerFor("cda-roles")).toEqual([]);
  });

  it("a guardian decides as themself; scope and method are validated", async () => {
    await as("cda-parent", "parent");
    // Naming another person as the guardian of record is refused.
    const mismatch = await post({ action: "grant", learnerId: "cda-roles", guardianId: "cda-coparent", method: "in_app_attestation" });
    expect(mismatch.status).toBe(403);
    expect((await json(mismatch)).error?.code).toBe("GUARDIAN_MISMATCH");
    // A scope with no consent flow (it gates real microphone capture), and
    // free text, are refused: the scope is not the caller's to invent.
    for (const scope of ["ai_tutoring,data_processing,speech_capture", "everything"]) {
      const res = await post({ action: "grant", learnerId: "cda-roles", method: "in_app_attestation", scope });
      expect(res.status, scope).toBe(422);
      expect((await json(res)).error?.code, scope).toBe("UNSUPPORTED_CONSENT_SCOPE");
    }
    // A guardian's decision is never recorded as the organisation's.
    const method = await post({ action: "grant", learnerId: "cda-roles", method: "district_authority" });
    expect(method.status).toBe(422);
    expect((await json(method)).error?.code).toBe("UNSUPPORTED_CONSENT_METHOD");
    expect(await rowsFor("cda-roles")).toEqual([]);

    // Their own id, or none, is the same decision. A second guardian of the
    // learner holds the same authority.
    const own = await post({ action: "grant", learnerId: "cda-roles", guardianId: "cda-parent", method: "in_app_attestation" });
    expect(own.status).toBe(200);
    expect((await json<Receipt>(own)).data?.guardianId).toBe("cda-parent");
    await as("cda-coparent", "parent");
    const co = await post({ action: "revoke", learnerId: "cda-roles" });
    expect(co.status).toBe(200);
    expect((await json<{ revoked: boolean; active: boolean }>(co)).data).toMatchObject({ revoked: true, active: false });
  });
});

describe("a stable receipt and one active decision", () => {
  it("returns the decision's id, authority, method, scope and policy; a retry writes nothing; a changed grant supersedes", async () => {
    await as("cda-parent", "parent");
    const first = await post({ action: "grant", learnerId: "cda-receipt", method: "in_app_attestation", evidenceRef: "web/test#consent" });
    expect(first.status).toBe(200);
    const receipt = (await json<Receipt>(first)).data!;
    expect(receipt).toMatchObject({
      status: "active",
      learnerId: "cda-receipt",
      decisionAuthority: "guardian",
      guardianId: "cda-parent",
      method: "in_app_attestation",
      scope: "ai_tutoring,data_processing",
      supersededIds: [],
      alreadyRecorded: false,
    });
    expect(receipt.policyVersion).toMatch(/^aivo-consent-policy\//);
    expect(Number.isNaN(Date.parse(receipt.grantedAt))).toBe(false);

    // The response is lost; the client retries. Same decision, nothing written.
    const retry = (await json<Receipt>(await post({ action: "grant", learnerId: "cda-receipt", method: "in_app_attestation" }))).data!;
    expect(retry.id).toBe(receipt.id);
    expect(retry.alreadyRecorded).toBe(true);
    expect((await rowsFor("cda-receipt")).length).toBe(1);
    expect((await ledgerFor("cda-receipt")).map((e) => e.event)).toEqual(["granted"]);

    // A changed grant (the AI opt-in) replaces it — recorded, one active row.
    const extended = (await json<Receipt>(
      await post({ action: "grant", learnerId: "cda-receipt", method: "in_app_attestation", scope: "third_party_ai" }),
    )).data!;
    expect(extended.id).not.toBe(receipt.id);
    expect(extended.supersededIds).toEqual([receipt.id]);
    expect(extended.scope).toBe("ai_tutoring,data_processing,third_party_ai");
    const rows = await rowsFor("cda-receipt");
    expect(rows.map((r) => [r.status, r.supersededBy])).toEqual([
      ["superseded", extended.id],
      ["active", null],
    ]);
    // Re-granting the base scope never silently narrows the opt-in.
    const regrant = (await json<Receipt>(await post({ action: "grant", learnerId: "cda-receipt", method: "in_app_attestation" }))).data!;
    expect(regrant.id).toBe(extended.id);
    expect(regrant.scope).toContain("third_party_ai");
    const ledger = await ledgerFor("cda-receipt");
    expect(ledger.map((e) => e.event)).toEqual(["granted", "superseded", "granted"]);
    expect(ledger.every((e) => e.decisionAuthority === "guardian" && e.consentId !== "")).toBe(true);
  });
});

describe("an effective withdrawal", () => {
  it("a guardian's withdrawal ends EVERY active decision, and every later discovery write is refused at the gate", async () => {
    await as("cda-district-admin", "district_admin");
    const org = (await json<Receipt>(await post({ action: "grant", learnerId: "cda-withdraw" }))).data!;
    expect(org).toMatchObject({ decisionAuthority: "district", method: "district_authority", guardianId: "cda-district-admin" });
    await as("cda-parent", "parent");
    const own = (await json<Receipt>(await post({ action: "grant", learnerId: "cda-withdraw", method: "in_app_attestation" }))).data!;
    // Two different facts, both active: the organisation's permission and the guardian's consent.
    expect((await rowsFor("cda-withdraw")).filter((r) => r.status === "active").map((r) => r.decisionAuthority).sort()).toEqual(["district", "guardian"]);
    // While consent is active the gate lets the write through to the (dead) upstream.
    expect((await bffWrite("cda-withdraw", "respond")).status).not.toBe(409);

    const res = await post({ action: "revoke", learnerId: "cda-withdraw" });
    expect(res.status).toBe(200);
    const withdrawal = (await json<{ revoked: boolean; revokedIds: string[]; active: boolean }>(res)).data!;
    expect(withdrawal.revoked).toBe(true);
    expect(withdrawal.active).toBe(false);
    expect([...withdrawal.revokedIds].sort()).toEqual([org.id, own.id].sort());
    expect((await rowsFor("cda-withdraw")).every((r) => r.status === "revoked" && r.revokedAt != null)).toBe(true);

    // No later discovery write is proxied: not an answer, a pause, a finalize or a resume.
    for (const write of ["start", "respond", "pause", "finalize"]) {
      const gated = await bffWrite("cda-withdraw", write);
      expect(gated.status, write).toBe(409);
      expect((await json(gated)).error?.code, write).toBe("COPPA_CONSENT_REQUIRED");
    }
    // A second withdrawal has nothing to end and says so.
    expect((await json<{ revoked: boolean; active: boolean }>(await post({ action: "revoke", learnerId: "cda-withdraw" }))).data).toMatchObject({
      revoked: false,
      active: false,
    });
  });

  it("the organisation withdraws only its own permission; a guardian's consent stands and the response says so", async () => {
    await as("cda-parent", "parent");
    const own = (await json<Receipt>(await post({ action: "grant", learnerId: "cda-district", method: "in_app_attestation" }))).data!;
    await as("cda-school-admin", "school_admin");
    // The organisation may name a guardian only when they really are one.
    const bogus = await post({ action: "grant", learnerId: "cda-district", guardianId: "not-a-guardian" });
    expect(bogus.status).toBe(422);
    expect((await json(bogus)).error?.code).toBe("GUARDIAN_MISMATCH");
    // …and its permission is never recorded by a parental method.
    const parental = await post({ action: "grant", learnerId: "cda-district", method: "signed_form" });
    expect(parental.status).toBe(422);
    const org = (await json<Receipt>(await post({ action: "grant", learnerId: "cda-district", guardianId: "cda-coparent" }))).data!;
    expect(org).toMatchObject({ decisionAuthority: "district", guardianId: "cda-coparent", scope: "ai_tutoring,data_processing" });
    // The organisation's permission cannot carry the third-party-AI opt-in.
    const ai = await post({ action: "grant", learnerId: "cda-district", scope: "third_party_ai" });
    expect(ai.status).toBe(422);
    const aiToggle = await post({ action: "set_ai_processing", learnerId: "cda-district", allowed: true });
    expect(aiToggle.status).toBe(403);

    const res = await post({ action: "revoke", learnerId: "cda-district" });
    const withdrawal = (await json<{ revoked: boolean; revokedIds: string[]; active: boolean }>(res)).data!;
    expect(withdrawal).toEqual({ revoked: true, revokedIds: [org.id], active: true });
    const rows = await rowsFor("cda-district");
    expect(rows.find((r) => r.id === own.id)?.status).toBe("active");
    // The child's consent was not withdrawn, so the canonical ledger is not told it was.
    const { getDb } = await import("../db/client");
    const { and, eq } = await import("drizzle-orm");
    const s = await import("../db/schema");
    const db = await getDb();
    const events = await db.select().from(s.eventLog).where(and(eq(s.eventLog.tenantId, T), eq(s.eventLog.subjectId, "cda-district")));
    expect(events.filter((e) => e.type.includes("revoked")).length).toBe(0);
    expect(events.filter((e) => e.type.includes("recorded")).length).toBe(2);
  });

  it("the third-party-AI opt-in is the guardian's: on, then off everywhere, with the base consent never lapsing", async () => {
    await as("cda-parent", "parent");
    // Nothing to extend before a guardian decision exists.
    expect((await json<{ updated: boolean }>(await post({ action: "set_ai_processing", learnerId: "cda-ai", allowed: true }))).data).toEqual({ updated: false });
    await post({ action: "grant", learnerId: "cda-ai", method: "in_app_attestation" });
    const on = (await json<{ updated: boolean; allowed: boolean }>(await post({ action: "set_ai_processing", learnerId: "cda-ai", allowed: true }))).data!;
    expect(on).toMatchObject({ updated: true, allowed: true });
    expect(activeScope(await rowsFor("cda-ai"))).toEqual(["ai_tutoring", "data_processing", "third_party_ai"]);
    const off = (await json<{ updated: boolean; allowed: boolean }>(await post({ action: "set_ai_processing", learnerId: "cda-ai", allowed: false }))).data!;
    expect(off).toMatchObject({ updated: true, allowed: false });
    const rows = await rowsFor("cda-ai");
    expect(activeScope(rows)).toEqual(["ai_tutoring", "data_processing"]);
    expect(rows.filter((r) => r.status === "active").length).toBe(1);
  });
});

describe("migration 0073 retires pre-existing duplicate active decisions", () => {
  it("keeps the newest of each authority, preserves the effective scope exactly, and records every retirement", async () => {
    const { getDb } = await import("../db/client");
    const { sql } = await import("drizzle-orm");
    const db = await getDb();
    // The pre-0073 state for this learner: no uniqueness, and three active
    // rows as the old grant path left them — two guardian grants (one carries
    // the AI opt-in) and a district_authority row still labelled 'guardian'.
    await db.execute(sql`DROP INDEX IF EXISTS "consent_one_active_per_authority_uq"`);
    await db.execute(sql`
      INSERT INTO consents (id, tenant_id, learner_id, guardian_id, scope, method, status, granted_at)
      VALUES
        ('legacy-a', ${T}, 'cda-legacy', 'cda-parent', 'ai_tutoring,data_processing', 'in_app_attestation', 'active', '2026-01-01T00:00:00Z'),
        ('legacy-b', ${T}, 'cda-legacy', 'cda-parent', 'ai_tutoring, third_party_ai', 'in_app_attestation', 'active', '2026-02-01T00:00:00Z'),
        ('legacy-c', ${T}, 'cda-legacy', 'cda-admin', 'ai_tutoring,data_processing', 'district_authority', 'active', '2026-03-01T00:00:00Z')`);
    const before = activeScope(await rowsFor("cda-legacy"));

    const here = path.dirname(new URL(import.meta.url).pathname);
    const migration = readFileSync(path.join(here, "..", "db", "migrations", "0073_consent_decision_authority.sql"), "utf8");
    for (const statement of migration.split("--> statement-breakpoint")) {
      if (statement.trim()) await db.execute(sql.raw(statement));
    }

    const rows = await rowsFor("cda-legacy");
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect([byId["legacy-a"].status, byId["legacy-a"].supersededBy]).toEqual(["superseded", "legacy-b"]);
    expect([byId["legacy-b"].status, byId["legacy-b"].decisionAuthority]).toEqual(["active", "guardian"]);
    expect([byId["legacy-c"].status, byId["legacy-c"].decisionAuthority]).toEqual(["active", "district"]);
    expect(byId["legacy-b"].scope).toBe("ai_tutoring,data_processing,third_party_ai");
    // No permission widened or narrowed.
    expect(activeScope(rows)).toEqual(before);
    const ledger = await ledgerFor("cda-legacy");
    expect(ledger.map((e) => [e.event, e.consentId, e.actorId, e.decisionAuthority])).toEqual([
      ["superseded", "legacy-a", "migration:0073", "guardian"],
    ]);
    // The rule is the database's from here on.
    await expect(
      db.execute(sql`
        INSERT INTO consents (id, tenant_id, learner_id, guardian_id, scope, method, status, decision_authority)
        VALUES ('legacy-d', ${T}, 'cda-legacy', 'cda-parent', 'ai_tutoring', 'in_app_attestation', 'active', 'guardian')`),
    ).rejects.toThrow();

    // And a guardian's withdrawal now ends every one of them.
    await as("cda-parent", "parent");
    const withdrawal = (await json<{ revoked: boolean; revokedIds: string[]; active: boolean }>(await post({ action: "revoke", learnerId: "cda-legacy" }))).data!;
    expect(withdrawal.active).toBe(false);
    expect([...withdrawal.revokedIds].sort()).toEqual(["legacy-b", "legacy-c"]);
  });
});
