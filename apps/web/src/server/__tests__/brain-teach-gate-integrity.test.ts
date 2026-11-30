/**
 * REGRESSION (P0 — AIVO-P0-04): the Brain Clone teach gate must rest on real
 * evidence, not on the existence of a row.
 *
 * Two defects, one root cause — brain_states row existence was treated as proof
 * of everything upstream of it:
 *
 *  1. approveBrainClone INVENTED a clone. With no brain_states row it inserted
 *     one with approvalStatus "approved" and an empty profile ("filled in
 *     later"), opening the teach gate without any valid clone revision ever
 *     having been generated — no functioning level, no mastery, no
 *     accommodations, no source baseline, no profile revision.
 *
 *  2. getBrainCloneReadiness INFERRED every prerequisite from that same row:
 *     no row → parent assessment / baseline / consent all reported missing;
 *     any row → all three reported satisfied. So the invented clone from (1)
 *     also told the parent their assessment, their child's baseline and a
 *     consent record all existed when none did — and, in the other direction,
 *     a learner who had genuinely completed all three was told none were done
 *     until a build happened to run.
 *
 * These tests use a learner with NO clone and assert both gates fail closed,
 * then add each piece of evidence and assert the report tracks the stores.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";
import { approveBrainClone } from "../services/brain/clone";
import { getBrainCloneReadiness } from "../services/brain/readiness";
import { makeParentBrainDecision } from "@/lib/brain-clone/parent-decision";

// A learner created BY THIS SUITE rather than a seeded one: every seeded
// learner already carries a brain clone, a baseline and a consent, which is the
// opposite of the pre-build state these defects live in. Creating our own also
// keeps the assertions from silently rotting if the demo seed changes.
const LEARNER = "test-prebuild-learner";
const parent = { id: "sarah", role: "parent" as const, tenantId: T };

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
  await seed(db);
  await db.insert(s.learners).values({
    id: LEARNER,
    tenantId: T,
    firstName: "Pre",
    lastName: "Build",
    grade: "Grade 3",
    functioningLevel: "STANDARD",
    guardianIds: ["sarah"], // Sarah may read them; a stranger may not.
  });
});

async function cloneRowCount(learnerId: string) {
  const rows = await db
    .select({ id: s.brainStates.id })
    .from(s.brainStates)
    .where(and(eq(s.brainStates.tenantId, T), eq(s.brainStates.learnerId, learnerId)));
  return rows.length;
}

describe("approval cannot conjure a clone", () => {
  it("refuses to approve a learner with no built clone", async () => {
    expect(await cloneRowCount(LEARNER)).toBe(0);

    const decision = makeParentBrainDecision({
      brainId: "missing-brain", brainVersion: 1, profileRevisionId: null, profileVersion: null,
    }, "approved", true, true);
    await expect(approveBrainClone(db, parent, LEARNER, decision)).rejects.toThrow(/brain_clone_not_built/);

    // THE regression: the refusal must not leave an approved shell behind.
    expect(await cloneRowCount(LEARNER)).toBe(0);
  });

  it("records the refusal in the audit trail", async () => {
    const rows = await db
      .select()
      .from(s.auditEvents)
      .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.subjectId, LEARNER)));
    expect(rows.some((r) => r.action === "approve_brain_clone_refused")).toBe(true);
  });
});

describe("readiness reads the evidence stores, not the clone row", () => {
  it("reports every prerequisite missing when nothing has been recorded", async () => {
    const r = await getBrainCloneReadiness(db, parent, LEARNER);
    expect(r).not.toBeNull();
    expect(r!.eligible).toBe(false);
    expect(r!.status).toBe("awaiting_required_inputs");
    expect(r!.blockers.length).toBeGreaterThan(0);
  });

  it("tracks each store independently as evidence lands", async () => {
    // 1. Parent assessment submitted — still blocked on baseline + consent.
    await db.insert(s.learnerAssessments).values({
      tenantId: T,
      learnerId: LEARNER,
      respondentId: "sarah",
      respondentRole: "parent",
      submitted: true,
    });
    let r = (await getBrainCloneReadiness(db, parent, LEARNER))!;
    expect(r.eligible).toBe(false);
    expect(r.blockers.join(" ")).toMatch(/baseline/i);

    // 2. Baseline complete — still blocked on consent.
    await db.insert(s.learnerBaselines).values({
      tenantId: T,
      learnerId: LEARNER,
      score: 8,
      total: 10,
    });
    r = (await getBrainCloneReadiness(db, parent, LEARNER))!;
    expect(r.eligible).toBe(false);
    expect(r.blockers.join(" ")).toMatch(/consent/i);

    // 3. Active consent — all three prerequisites now genuinely satisfied.
    await db.insert(s.consents).values({
      tenantId: T,
      learnerId: LEARNER,
      guardianId: "sarah",
      status: "active",
    });
    r = (await getBrainCloneReadiness(db, parent, LEARNER))!;
    expect(r.eligible).toBe(true);
    expect(r.requiredComplete).toBe(true);
    expect(r.blockers).toEqual([]);

    // And all of that WITHOUT a clone row — readiness never needed one.
    expect(await cloneRowCount(LEARNER)).toBe(0);
  });

  it("a revoked consent stops counting as consent", async () => {
    await db
      .update(s.consents)
      .set({ status: "revoked" })
      .where(and(eq(s.consents.tenantId, T), eq(s.consents.learnerId, LEARNER)));

    const r = (await getBrainCloneReadiness(db, parent, LEARNER))!;
    expect(r.eligible).toBe(false);
    expect(r.blockers.join(" ")).toMatch(/consent/i);
  });

  it("does not leak readiness to a guardian who does not guard the learner", async () => {
    const stranger = { id: "stranger", role: "parent" as const, tenantId: T };
    expect(await getBrainCloneReadiness(db, stranger, LEARNER)).toBeNull();
  });
});
