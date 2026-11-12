/**
 * Consent ledger + complete DSAR cascade: every grant/revoke is recorded in an append-only ledger
 * (surfaced in the FERPA export), and right-to-erasure now cascades across ALL learner-scoped tables
 * (including the surfaces added this session).
 */
import { beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { recordConsent, revokeConsent, getConsentLedger } from "../services/compliance/consent";
import { exportLearnerData, eraseLearnerData } from "../services/compliance/dataRights";

let db: Db;
const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

describe("consent ledger", () => {
  it("appends a granted then a revoked event (immutable history)", async () => {
    // A learner with no consent on file: one grant, one withdrawal.
    await db.insert(s.learners).values({ id: "ledger-kid", tenantId: T, firstName: "Led", lastName: "Ger", grade: "3", guardianIds: ["g1"] });
    await recordConsent(db, admin, { learnerId: "ledger-kid", guardianId: "g1", method: "gov_id" });
    await revokeConsent(db, admin, "ledger-kid");
    const ledger = await getConsentLedger(db, T, "ledger-kid");
    expect(ledger.map((e) => e.event)).toEqual(["granted", "revoked"]);
    expect(ledger[0].method).toBe("gov_id");
    // Each event names the decision it is about, its authority and the policy.
    expect(ledger[0].consentId).toBe(ledger[1].consentId);
    expect(ledger.map((e) => e.decisionAuthority)).toEqual(["guardian", "guardian"]);
    expect(ledger[0].policyVersion).not.toBe("");
  });

  it("a new decision SUPERSEDES the learner's earlier active one — recorded, never a second active row", async () => {
    // The seed has an active guardian consent for maya. Granting again used
    // to leave two active rows (and a withdrawal then closed only one).
    await recordConsent(db, admin, { learnerId: "maya", guardianId: "g1", method: "gov_id" });
    const active = await db.select().from(s.consents)
      .where(and(eq(s.consents.tenantId, T), eq(s.consents.learnerId, "maya"), eq(s.consents.status, "active")));
    expect(active.length).toBe(1);
    await revokeConsent(db, admin, "maya");
    const ledger = await getConsentLedger(db, T, "maya");
    expect(ledger.map((e) => e.event).slice(-3)).toEqual(["superseded", "granted", "revoked"]);
    const after = await db.select().from(s.consents)
      .where(and(eq(s.consents.tenantId, T), eq(s.consents.learnerId, "maya"), eq(s.consents.status, "active")));
    expect(after.length).toBe(0);
  });

  it("surfaces the ledger in the FERPA export", async () => {
    await recordConsent(db, admin, { learnerId: "liam", guardianId: "g1", method: "signed_form" });
    const bundle = await exportLearnerData(db, admin, "liam");
    expect(bundle).toBeTruthy();
    expect((bundle as { consent: { ledger: unknown[] } }).consent.ledger.length).toBeGreaterThan(0);
    expect((bundle as { learn: unknown }).learn).toBeTruthy();
    expect((bundle as { transition: unknown }).transition).toBeTruthy();
  });
});

describe("right-to-erasure full cascade", () => {
  it("removes learner data from the new surfaces too", async () => {
    await db.insert(s.learners).values({ id: "erase-me", tenantId: T, firstName: "Temp", lastName: "Gone", grade: "10", guardianIds: [] });
    await db.insert(s.slpTrials).values({ tenantId: T, learnerId: "erase-me", target: "/r/", word: "rabbit", score: 70 });
    await db.insert(s.transitionPlans).values({ tenantId: T, learnerId: "erase-me", studentAge: 16 });
    await db.insert(s.modelPredictions).values({ tenantId: T, learnerId: "erase-me", subject: "math", predicted: 0.8, actual: 1 });
    await db.insert(s.safetyNotifications).values({ tenantId: T, learnerId: "erase-me", recipientId: "g", recipientRole: "guardian" });
    await recordConsent(db, admin, { learnerId: "erase-me", guardianId: "g", method: "gov_id" });

    const r = await eraseLearnerData(db, admin, "erase-me");
    expect(r.erased).toBe(true);

    for (const rows of [
      await db.select().from(s.slpTrials).where(eq(s.slpTrials.learnerId, "erase-me")),
      await db.select().from(s.transitionPlans).where(eq(s.transitionPlans.learnerId, "erase-me")),
      await db.select().from(s.modelPredictions).where(eq(s.modelPredictions.learnerId, "erase-me")),
      await db.select().from(s.safetyNotifications).where(eq(s.safetyNotifications.learnerId, "erase-me")),
      await db.select().from(s.consentEvents).where(eq(s.consentEvents.learnerId, "erase-me")),
      await db.select().from(s.learners).where(eq(s.learners.id, "erase-me")),
    ]) {
      expect(rows.length).toBe(0);
    }
    // the erasure is still recorded in the retained audit chain
    const audit = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "ferpa_erasure")));
    expect(audit.length).toBe(1);
  });
});
