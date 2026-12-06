import { describe, it, expect, beforeEach } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../db/client";
import { seed } from "../../db/seed";
import * as s from "../../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../../core/rbac";
import { publish, _resetSubscribers } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { getSpecialNeeds, recordSpecialNeeds } from "./service";
import {
  backfillSpecialNeedsMasteryRechecks,
  clearReadingMasteryRecheckOnMeasuredEvidence,
  getReadingMasteryRecheck,
  registerReadingMasteryRecheckListener,
  _resetReadingMasteryRecheckListenerForTests,
} from "./recheck";

const liamSelf: Actor = { id: "liam", role: "learner", tenantId: T };
const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };

let db: Db;
beforeEach(async () => {
  _resetSubscribers();
  _resetReadingMasteryRecheckListenerForTests();
  db = await createTestDb();
  await seed(db);
});

async function seedLegacySpecialNeedsEvents(learnerId = "liam") {
  await db.insert(s.eventLog).values([
    {
      tenantId: T,
      type: EVENTS.MASTERY_UPDATED,
      source: "special-needs",
      subjectId: learnerId,
      payload: { learnerId, subject: "reading", skill: "og-blend-sh", before: 0.4, after: 0.44 },
      occurredAt: new Date("2026-11-10T10:00:00.000Z"),
    },
    {
      tenantId: T,
      type: EVENTS.MASTERY_UPDATED,
      source: "special-needs",
      subjectId: learnerId,
      payload: { learnerId, subject: "reading", skill: "og-blend-sh", before: 0.44, after: 0.48 },
      occurredAt: new Date("2026-11-12T10:00:00.000Z"),
    },
    // Non-special-needs event must be ignored by the backfill.
    {
      tenantId: T,
      type: EVENTS.MASTERY_UPDATED,
      source: "lesson-shell",
      subjectId: learnerId,
      payload: { learnerId, subject: "reading", skill: "ela-1", before: 0.48, after: 0.55 },
      occurredAt: new Date("2026-11-13T10:00:00.000Z"),
    },
  ]);
}

describe("AG1 / WEB-DB-02: special-needs reading mastery re-check", () => {
  it("backfills pending re-checks with summed delta from legacy special-needs events without subtracting from brain_states", async () => {
    const [brainBefore] = await db
      .select()
      .from(s.brainStates)
      .where(and(eq(s.brainStates.tenantId, T), eq(s.brainStates.learnerId, "liam")));
    const masteryBefore = { ...(brainBefore.masteryLevels as Record<string, number>) };

    await seedLegacySpecialNeedsEvents("liam");
    await backfillSpecialNeedsMasteryRechecks(db);
    // Re-running backfill is idempotent.
    await backfillSpecialNeedsMasteryRechecks(db);

    const rows = await db
      .select()
      .from(s.specialNeedsMasteryRechecks)
      .where(and(eq(s.specialNeedsMasteryRechecks.tenantId, T), eq(s.specialNeedsMasteryRechecks.learnerId, "liam")));
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("pending");
    expect(rows[0].subject).toBe("reading");
    expect(rows[0].eventCount).toBe(2);
    expect(rows[0].summedDelta).toBeCloseTo(0.08, 6);

    // Nothing was subtracted from brain_states.
    const [brainAfter] = await db
      .select()
      .from(s.brainStates)
      .where(and(eq(s.brainStates.tenantId, T), eq(s.brainStates.learnerId, "liam")));
    expect(brainAfter.masteryLevels).toEqual(masteryBefore);
  });

  it("exposes readingMasteryRecheck to parents and teachers, never to the learner", async () => {
    await seedLegacySpecialNeedsEvents("liam");
    await backfillSpecialNeedsMasteryRechecks(db);

    const teacherView = await getSpecialNeeds(db, teacher, "liam");
    expect(teacherView?.readingMasteryRecheck).toMatchObject({
      subject: "reading",
      status: "pending",
      eventCount: 2,
      summedDeltaPct: 8,
    });

    const [liamRow] = await db
      .select({ guardianIds: s.learners.guardianIds })
      .from(s.learners)
      .where(and(eq(s.learners.tenantId, T), eq(s.learners.id, "liam")));
    const guardianId = liamRow.guardianIds?.[0];
    expect(guardianId).toBeTruthy();
    const parentActor: Actor = { id: guardianId!, role: "parent", tenantId: T };
    const parentView = await getSpecialNeeds(db, parentActor, "liam");
    expect(parentView?.readingMasteryRecheck?.status).toBe("pending");

    const learnerView = await getSpecialNeeds(db, liamSelf, "liam");
    expect(learnerView?.readingMasteryRecheck).toBeUndefined();
  });

  it("does not clear on self-report practice or non-reading evidence, and clears on measured reading evidence", async () => {
    await seedLegacySpecialNeedsEvents("liam");
    await backfillSpecialNeedsMasteryRechecks(db);
    registerReadingMasteryRecheckListener();

    // Another self-report practice tap does not clear the re-check.
    await recordSpecialNeeds(db, liamSelf, "liam", { mode: "dyslexia", correct: true });
    expect((await getReadingMasteryRecheck(db, T, "liam"))?.status).toBe("pending");

    // Direct call with source special-needs is ignored.
    const clearedBySn = await clearReadingMasteryRecheckOnMeasuredEvidence(db, {
      tenantId: T,
      learnerId: "liam",
      subject: "reading",
      source: "special-needs",
      eventId: "ev-sn",
    });
    expect(clearedBySn).toBe(false);
    expect((await getReadingMasteryRecheck(db, T, "liam"))?.status).toBe("pending");

    // Measured math mastery does not clear a reading re-check.
    await publish(db, {
      type: EVENTS.MASTERY_UPDATED,
      tenantId: T,
      subjectId: "liam",
      source: "lesson-shell",
      payload: { learnerId: "liam", subject: "math", skill: "math-1", before: 0.5, after: 0.6 },
    });
    expect((await getReadingMasteryRecheck(db, T, "liam"))?.status).toBe("pending");

    // Next measured reading evidence clears the re-check automatically.
    await publish(db, {
      type: EVENTS.MASTERY_UPDATED,
      tenantId: T,
      subjectId: "liam",
      source: "lesson-shell",
      payload: {
        learnerId: "liam",
        subject: "ela",
        skill: "ela-decode-1",
        before: 0.5,
        after: 0.62,
        sourceEventId: "sess-reading-1",
      },
    });
    const afterClear = await getReadingMasteryRecheck(db, T, "liam");
    expect(afterClear?.status).toBe("cleared");
    expect(afterClear?.clearedBySource).toBe("lesson-shell");
    expect(afterClear?.clearedAt).toBeTruthy();

    // Idempotent backfill never re-opens a cleared re-check.
    await backfillSpecialNeedsMasteryRechecks(db);
    expect((await getReadingMasteryRecheck(db, T, "liam"))?.status).toBe("cleared");
  });
});
