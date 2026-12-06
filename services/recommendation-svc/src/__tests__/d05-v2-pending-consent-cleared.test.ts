/**
 * D-05 (docs/qa/acceptance-ledger.md): the baseline finalizer holds
 * delivery-policy/2 bands for parent consent with
 * `delivery_level_v2_pending_consent` (global band) and
 * `delivery_levels_v2_pending_consent` (one flag for every held subject).
 * Applying the parent's approval clears the hold:
 *   - the global marker on a global v2 approval;
 *   - the per-subject marker only once every held subject is approved.
 * Real Postgres on DATABASE_URL.
 */
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  adaptiveEventOutbox,
  brainStates,
  createDb,
  learnerAdaptiveProfiles,
  learners,
  tenants,
  users,
  type Database,
} from "@aivo/db";
import { finalizeConfirmedPlacement, persistAppliedRecommendation } from "../services/apply-persistence.js";
import type { ProfileRecommendation } from "../services/types.js";

const log = { info: vi.fn(), warn: vi.fn() };
const DATABASE_URL = process.env.DATABASE_URL;
const describeDb = DATABASE_URL ? describe : describe.skip;

function v2Consent(learnerId: string, tenantId: string, proposed: Record<string, unknown>): ProfileRecommendation {
  const now = new Date().toISOString();
  return {
    id: randomUUID(),
    learnerId,
    tenantId,
    type: "delivery_level_change",
    title: "Placement",
    parentSummary: "s",
    currentValue: null,
    proposedValue: { changeKind: "baseline_placement_v2_consent", policyVersion: "delivery-policy/2", ...proposed },
    confidence: 0.8,
    evidenceSufficiency: "adequate",
    severity: "notice",
    evidence: [],
    safety: { requiresParentApproval: true, affectsIEP: false, affectsInstructionalAccess: true, reversible: true },
    status: "APPROVED",
    requiredRecipients: [{ role: "parent" }],
    policyVersion: "delivery-policy/2",
    createdAt: now,
    updatedAt: now,
  } as ProfileRecommendation;
}

describeDb("D-05: approving a v2 placement clears its consent hold (Postgres)", () => {
  let db: Database;
  const tenantId = randomUUID();
  const parentId = randomUUID();
  const ids: string[] = [];

  async function learnerWith(alignment: Record<string, unknown>): Promise<string> {
    const id = randomUUID();
    ids.push(id);
    await db.insert(learners).values({
      id,
      tenantId,
      userId: parentId,
      parentId,
      name: "D05 Learner",
      gradeLevel: "5",
      curriculumAlignment: alignment,
    });
    await db.insert(brainStates).values({
      tenantId,
      learnerId: id,
      functioningLevelProfile: {},
      curriculumAlignment: alignment,
    });
    return id;
  }

  async function alignmentOf(id: string): Promise<Record<string, unknown>> {
    const [row] = await db.select().from(learners).where(eq(learners.id, id));
    return row.curriculumAlignment as Record<string, unknown>;
  }

  beforeAll(async () => {
    db = createDb(DATABASE_URL!);
    await db.insert(tenants).values({ id: tenantId, name: "d05", type: "B2C_FAMILY" });
    await db.insert(users).values({ id: parentId, tenantId, name: "D05 Parent", role: "PARENT", email: `d05-${tenantId}@test.local` });
  });

  afterAll(async () => {
    for (const id of ids) {
      await db.delete(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.learnerId, id));
      await db.delete(learnerAdaptiveProfiles).where(eq(learnerAdaptiveProfiles.learnerId, id));
      await db.delete(brainStates).where(eq(brainStates.learnerId, id));
      await db.delete(learners).where(eq(learners.id, id));
    }
    await db.delete(users).where(eq(users.id, parentId));
    await db.delete(tenants).where(eq(tenants.id, tenantId));
  });

  it("clears the global marker when the parent approves the global v2 band", async () => {
    const id = await learnerWith({
      grade_band: "5",
      delivery_level: "5",
      delivery_level_shadow: "4",
      delivery_level_v2_pending_consent: true,
    });
    const rec = v2Consent(id, tenantId, { to: "4" });
    const outcome = await persistAppliedRecommendation(db, log, rec, {
      actorId: parentId,
      actorRole: "parent",
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) throw new Error(outcome.reason);
    await db.transaction((tx) => finalizeConfirmedPlacement(tx, rec, outcome.receipt));
    const alignment = await alignmentOf(id);
    expect(alignment.delivery_level).toBe("4");
    expect(alignment.delivery_policy_version).toBe("delivery-policy/2");
    expect(alignment).not.toHaveProperty("delivery_level_v2_pending_consent");
  });

  it("keeps the per-subject marker until every held subject is approved, then clears it", async () => {
    const id = await learnerWith({
      grade_band: "5",
      delivery_level: "5",
      delivery_levels: { math: "5", ela: "5" },
      delivery_levels_shadow: { math: "4", ela: "5" },
      delivery_levels_v2_pending_consent: true,
    });
    const actor = { actorId: parentId, actorRole: "parent" };

    const mathRec = v2Consent(id, tenantId, { to: "4", subjectKey: "math" });
    const math = await persistAppliedRecommendation(db, log, mathRec, actor);
    expect(math.ok).toBe(true);
    if (!math.ok) throw new Error(math.reason);
    await db.transaction((tx) => finalizeConfirmedPlacement(tx, mathRec, math.receipt));
    let alignment = await alignmentOf(id);
    expect((alignment.delivery_levels as Record<string, unknown>).math).toBe("4");
    expect(alignment.delivery_levels_v2_pending_consent, "ela is still held").toBe(true);

    const elaRec = v2Consent(id, tenantId, { to: "5", subjectKey: "ela" });
    const ela = await persistAppliedRecommendation(db, log, elaRec, actor);
    expect(ela.ok).toBe(true);
    if (!ela.ok) throw new Error(ela.reason);
    await db.transaction((tx) => finalizeConfirmedPlacement(tx, elaRec, ela.receipt));
    alignment = await alignmentOf(id);
    expect(alignment).not.toHaveProperty("delivery_levels_v2_pending_consent");
    expect(alignment.delivery_levels_source_by_subject).toMatchObject({
      math: "parent_approved_placement_v2",
      ela: "parent_approved_placement_v2",
    });
  });

  it("does not clear a hold on an ordinary (non-v2) delivery change", async () => {
    const id = await learnerWith({
      grade_band: "5",
      delivery_level: "5",
      delivery_level_v2_pending_consent: true,
    });
    const r = { ...v2Consent(id, tenantId, { to: "4" }), policyVersion: null, proposedValue: { to: "4" } } as ProfileRecommendation;
    const outcome = await persistAppliedRecommendation(db, log, r, { actorId: parentId, actorRole: "parent" });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) throw new Error(outcome.reason);
    await db.transaction((tx) => finalizeConfirmedPlacement(tx, r, outcome.receipt));
    expect((await alignmentOf(id)).delivery_level_v2_pending_consent).toBe(true);
  });
});
