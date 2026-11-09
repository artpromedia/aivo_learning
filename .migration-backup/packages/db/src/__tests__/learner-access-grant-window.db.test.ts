/**
 * resolveLearnerAccess honours the learner_access_grants time window against
 * REAL Postgres: an ACCEPTED grant whose expires_at has passed, or whose
 * effective_at is still in the future, confers no relationship.
 *
 * Needs a migrated database (AIVO_TEST_DATABASE_URL, then DATABASE_URL);
 * skips without one, fails under AIVO_REQUIRE_DB_CERTIFICATION=1.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inArray } from "drizzle-orm";
import { createDb } from "../index.js";
import { resolveLearnerAccess } from "../learner-access.js";
import { learnerAccessGrants, learners, tenants, users } from "../schema/index.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set — the grant-window suite must execute, not skip",
  );
}

describe.runIf(!!url)("resolveLearnerAccess grant time window (live Postgres)", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let db: any;
  let tenantId: string;
  let parentId: string;
  let learnerId: string;
  const userIds: string[] = [];
  const HOUR = 60 * 60 * 1000;

  async function teacherWithGrant(window: { effectiveAt?: Date; expiresAt?: Date | null }) {
    const [teacher] = await db
      .insert(users)
      .values({ tenantId, email: `t-${randomUUID()}@example.test`, name: "Teacher", role: "TEACHER" })
      .returning();
    userIds.push(teacher.id);
    await db.insert(learnerAccessGrants).values({
      tenantId,
      learnerId,
      grantedBy: parentId,
      userId: teacher.id,
      relationship: "parent_invited_teacher",
      invitationSource: "parent_invited",
      status: "ACCEPTED",
      ...(window.effectiveAt ? { effectiveAt: window.effectiveAt } : {}),
      expiresAt: window.expiresAt ?? null,
    });
    return teacher.id as string;
  }

  function decide(actorId: string) {
    return resolveLearnerAccess(db, { actorId, actorRole: "teacher", actorTenantId: tenantId, learnerId });
  }

  beforeAll(async () => {
    db = createDb(url!);
    const [tenant] = await db.insert(tenants).values({ name: `grant-window-${randomUUID()}`, type: "B2C_FAMILY" }).returning();
    tenantId = tenant.id;
    const [parent] = await db
      .insert(users)
      .values({ tenantId, email: `p-${randomUUID()}@example.test`, name: "Parent", role: "PARENT" })
      .returning();
    const [learnerUser] = await db
      .insert(users)
      .values({ tenantId, email: `l-${randomUUID()}@example.test`, name: "Learner", role: "LEARNER" })
      .returning();
    parentId = parent.id;
    userIds.push(parent.id, learnerUser.id);
    const [learner] = await db
      .insert(learners)
      .values({ tenantId, userId: learnerUser.id, parentId, name: "Learner" })
      .returning();
    learnerId = learner.id;
  });

  afterAll(async () => {
    if (!db) return;
    await db.delete(learnerAccessGrants).where(inArray(learnerAccessGrants.learnerId, [learnerId]));
    await db.delete(learners).where(inArray(learners.id, [learnerId]));
    await db.delete(users).where(inArray(users.id, userIds));
    await db.delete(tenants).where(inArray(tenants.id, [tenantId]));
  });

  it("grants teacher access for an open-ended ACCEPTED grant", async () => {
    const teacherId = await teacherWithGrant({});
    const decision = await decide(teacherId);
    expect(decision.relationships).toContain("teacher");
  });

  it("grants teacher access before expires_at", async () => {
    const teacherId = await teacherWithGrant({ expiresAt: new Date(Date.now() + HOUR) });
    const decision = await decide(teacherId);
    expect(decision.relationships).toContain("teacher");
  });

  it("confers nothing once expires_at has passed, even though status is still ACCEPTED", async () => {
    const teacherId = await teacherWithGrant({ expiresAt: new Date(Date.now() - HOUR) });
    const decision = await decide(teacherId);
    expect(decision.relationships).not.toContain("teacher");
    expect(decision.allow).toBe(false);
  });

  it("confers nothing before effective_at", async () => {
    const teacherId = await teacherWithGrant({ effectiveAt: new Date(Date.now() + HOUR) });
    const decision = await decide(teacherId);
    expect(decision.relationships).not.toContain("teacher");
    expect(decision.allow).toBe(false);
  });
});
