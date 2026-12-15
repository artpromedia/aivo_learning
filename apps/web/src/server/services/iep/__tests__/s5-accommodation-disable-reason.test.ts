import { describe, it, expect, beforeEach } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import { seed } from "../../../db/seed";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../../../core/rbac";
import { _resetSubscribers } from "../../../events/bus";
import { addAccommodation, toggleAccommodation } from "../service";

/**
 * D15 Phase 0 S5 (IA-2):
 * Switching off an accommodation in the plan in force requires a reason, and
 * records who and when (plus the reason) in the plan's existing history
 * (`iep_revisions`) and audit record (`audit_log`) — no schema migration.
 */

const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  _resetSubscribers();
});

describe("D15 Phase 0 S5 — accommodation switch-off requires reason and records who/when", () => {
  it("rejects switching off an accommodation without a reason and leaves it enabled", async () => {
    const added = await addAccommodation(db, teacher, "liam", {
      name: "Extended time (1.5x)",
      detail: "On quizzes and tests",
    });

    await expect(
      toggleAccommodation(db, teacher, "liam", added.accommodation.id, false),
    ).rejects.toThrow("accommodation_disable_reason_required");

    await expect(
      toggleAccommodation(db, teacher, "liam", added.accommodation.id, false, "   "),
    ).rejects.toThrow("accommodation_disable_reason_required");

    const [row] = await db
      .select()
      .from(s.iepAccommodations)
      .where(eq(s.iepAccommodations.id, added.accommodation.id));
    expect(row.enabled).toBe(true);
  });

  it("disables an accommodation when a reason is supplied and records reason, actor, and timestamp in iep_revisions and audit_log", async () => {
    const added = await addAccommodation(db, teacher, "liam", {
      name: "Read-aloud directions",
      detail: "Math assessments",
    });
    const reason = "IEP team agreed to trial independent reading of directions";

    const res = await toggleAccommodation(db, teacher, "liam", added.accommodation.id, false, reason);
    expect(res.accommodation.enabled).toBe(false);

    const revs = await db
      .select()
      .from(s.iepRevisions)
      .where(and(eq(s.iepRevisions.profileId, "iep-liam"), eq(s.iepRevisions.section, "accommodation")));
    const disableRev = revs.find(
      (r) => (r.diff as Record<string, unknown> | null)?.id === added.accommodation.id &&
        (r.diff as Record<string, unknown> | null)?.enabled === false,
    );
    expect(disableRev).toBeDefined();
    expect(disableRev!.authorId).toBe(teacher.id);
    expect(disableRev!.summary).toContain(reason);
    const revDiff = disableRev!.diff as Record<string, unknown>;
    expect(revDiff.reason).toBe(reason);
    expect(revDiff.actorId).toBe(teacher.id);
    expect(typeof revDiff.changedAt).toBe("string");

    const audits = await db
      .select()
      .from(s.auditEvents)
      .where(
        and(
          eq(s.auditEvents.action, "toggle_accommodation"),
          eq(s.auditEvents.resource, `iep/accommodation/${added.accommodation.id}`),
        ),
      );
    expect(audits.length).toBe(1);
    expect(audits[0].actorId).toBe(teacher.id);
    const details = audits[0].details as Record<string, unknown>;
    expect(details.enabled).toBe(false);
    expect(details.reason).toBe(reason);
    expect(details.changedBy).toBe(teacher.id);
    expect(typeof details.changedAt).toBe("string");
  });

  it("allows re-enabling an accommodation without requiring a reason", async () => {
    const added = await addAccommodation(db, teacher, "liam", {
      name: "Visual schedule",
      detail: "Transitions",
    });
    await toggleAccommodation(db, teacher, "liam", added.accommodation.id, false, "Temporary pause");
    const reenabled = await toggleAccommodation(db, teacher, "liam", added.accommodation.id, true);
    expect(reenabled.accommodation.enabled).toBe(true);
  });
});
