/**
 * GL-A3-3 — three-store consent reconciliation.
 *
 * Pure classification: the canonical ledger's LATEST state per
 * (subject, type) vs each store row — agreement counted, divergences
 * classified (missing_canonical / state_conflict / orphaned), never
 * guessed. DB-gated loader test seeds all three stores for real.
 */
import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import {
  CONSENT_RECONCILIATION_VERSION,
  classifyConsentDivergence,
  reconcileConsentStores,
  type StoreConsentState,
} from "../services/consent-reconciliation.js";

function state(over: Partial<StoreConsentState> = {}): StoreConsentState {
  return {
    store: "consent_records",
    rowId: "r1",
    subjectId: "learner-1",
    consentType: "child_data_collection",
    granted: true,
    ...over,
  };
}

describe("classifyConsentDivergence", () => {
  it("counts agreement and classifies each divergence kind", () => {
    const report = classifyConsentDivergence(
      [
        { subjectId: "learner-1", consentType: "child_data_collection", granted: true },
        { subjectId: "learner-2", consentType: "ai_personalization", granted: false },
      ],
      [
        state(), // agreement
        state({
          rowId: "r2",
          subjectId: "learner-2",
          consentType: "ai_personalization",
          granted: true, // conflict: canonical says revoked
        }),
        state({ rowId: "r3", subjectId: "learner-9", consentType: "model_training" }), // no canonical row
        state({ rowId: "r4", subjectId: null }), // unresolvable child user
      ],
    );
    expect(report.reconciliationVersion).toBe(CONSENT_RECONCILIATION_VERSION);
    expect(report.canonicalStore).toBe("consents");
    expect(report.counts).toEqual({
      canonicalStates: 2,
      storeStates: 4,
      agreement: 1,
      missing_canonical: 1,
      state_conflict: 1,
      orphaned: 1,
    });
    const conflict = report.divergences.find((d) => d.kind === "state_conflict")!;
    expect(conflict.storeGranted).toBe(true);
    expect(conflict.canonicalGranted).toBe(false);
  });

  it("agreement includes matching revocations", () => {
    const report = classifyConsentDivergence(
      [{ subjectId: "learner-1", consentType: "child_data_collection", granted: false }],
      [state({ granted: false })],
    );
    expect(report.counts.agreement).toBe(1);
    expect(report.divergences).toHaveLength(0);
  });
});

const DB_URL = process.env.DATABASE_URL ?? "";

describe.skipIf(!DB_URL)("reconcileConsentStores (real schema)", () => {
  it("resolves user-keyed records to learners and reconciles all three stores", async () => {
    const { createDb, tenants, users, learners, consents, consentRecords, speechBuddyConsents } =
      await import("@aivo/db");
    const db = createDb(DB_URL);

    const tenantId = randomUUID();
    const parentId = randomUUID();
    const childUserId = randomUUID();
    const learnerId = randomUUID();
    await db.insert(tenants).values({ id: tenantId, name: "Reconcile T", type: "B2B_DISTRICT" });
    await db.insert(users).values([
      { id: parentId, tenantId, name: "P", role: "PARENT" },
      { id: childUserId, tenantId, name: "C", role: "LEARNER" },
    ]);
    await db.insert(learners).values({
      id: learnerId,
      tenantId,
      userId: childUserId,
      parentId,
      name: "L",
    });

    // Canonical ledger: granted then revoked → latest = revoked.
    await db.insert(consents).values([
      {
        tenantId,
        subjectId: learnerId,
        consentType: "child_data_collection",
        granted: true,
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
      {
        tenantId,
        subjectId: learnerId,
        consentType: "child_data_collection",
        granted: false,
        createdAt: new Date("2026-02-01T00:00:00Z"),
      },
    ]);
    // Legacy user-keyed record still says granted → state_conflict.
    const [rec] = await db
      .insert(consentRecords)
      .values({
        parentId,
        childId: childUserId,
        consentType: "child_data_collection",
        version: "v1",
      })
      .returning();
    // Speech-buddy grant with no canonical row → missing_canonical.
    await db.insert(speechBuddyConsents).values({
      tenantId,
      learnerId,
      parentUserId: parentId,
      ageBand: "6-9",
    });

    try {
      const report = await reconcileConsentStores(db, tenantId);
      expect(report.counts.state_conflict).toBe(1);
      expect(report.counts.missing_canonical).toBe(1);
      const conflict = report.divergences.find((d) => d.kind === "state_conflict")!;
      expect(conflict.rowId).toBe(rec!.id);
      expect(conflict.subjectId).toBe(learnerId);
      expect(conflict.canonicalGranted).toBe(false);
      const missing = report.divergences.find((d) => d.kind === "missing_canonical")!;
      expect(missing.store).toBe("speech_buddy_consents");
      expect(missing.consentType).toBe("speech_buddy");
    } finally {
      const { eq } = await import("drizzle-orm");
      await db.delete(speechBuddyConsents).where(eq(speechBuddyConsents.tenantId, tenantId));
      await db.delete(consentRecords).where(eq(consentRecords.parentId, parentId));
      await db.delete(consents).where(eq(consents.tenantId, tenantId));
      await db.delete(learners).where(eq(learners.id, learnerId));
      await db.delete(users).where(eq(users.tenantId, tenantId));
      await db.delete(tenants).where(eq(tenants.id, tenantId));
    }
  });
});
