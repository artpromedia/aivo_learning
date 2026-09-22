/**
 * C01 verify round 7 probe — does a family-svc REVOCATION reach the web-local
 * teacher scope guard on a PER-LEARNER read?
 *
 * The teacher relationship on the web is a mirror: `teacher-scope-sync.ts`
 * copies family-svc's canonical `GET /api/teacher/roster` (tombstone-aware
 * since C01 fix round 2) into the web-local `learner_teachers` table, and
 * `server/core/scope.ts` gates every web-local learner read (the IEP module,
 * brain-summary, …) on an ACCEPTED local row. The sync module's header
 * promises "a revoke in family-svc propagates on the teacher's next scoped
 * read". This probe checks that promise on the reads a revoked teacher would
 * actually make: the per-learner guards `assertCanReadLearner` /
 * `teacherCanAccessLearner`, after the mirror already holds an ACCEPTED link
 * from an earlier visit.
 *
 * Sequence: (1) the teacher visited before → the mirror holds an ACCEPTED
 * local link; (2) the parent revokes the teacher in family-svc → the
 * canonical roster no longer lists the learner; (3) the teacher opens the
 * learner's IEP page → the per-learner guard must consult the canonical
 * roster (TTL elapsed) and deny.
 *
 * Refutation succeeded when this suite is red: the guard answers `true`
 * without a single roster fetch, because the sync only runs on a local MISS.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";

vi.mock("@/lib/auth/session", () => ({
  getSession: vi.fn(async () => ({
    userId: "tch-revoked",
    role: "teacher",
    tenantId: "tenant-default",
    accessToken: "session-token",
  })),
}));
vi.mock("@/lib/services/auth", () => ({
  mintServiceToken: vi.fn(async () => "minted-token"),
}));

import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { assertCanReadLearner, readableLearnerIds, teacherCanAccessLearner } from "../core/scope";
import { applyTeacherRoster, resetTeacherScopeSyncTtl } from "../services/family/teacher-scope-sync";
import { learnerTeachers } from "../db/schema";

const ENV_KEY = "FAMILY_SVC_URL";
const originalEnv = process.env[ENV_KEY];

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
  await seed(db);
});

afterEach(() => {
  if (originalEnv === undefined) delete process.env[ENV_KEY];
  else process.env[ENV_KEY] = originalEnv;
  vi.unstubAllGlobals();
  resetTeacherScopeSyncTtl();
});

const LEARNER = "probe-revoked-l1";
const actor: Actor = { id: "tch-revoked", role: "teacher", tenantId: T };

async function localLinkStatus(): Promise<string | undefined> {
  const [row] = await db
    .select({ status: learnerTeachers.status })
    .from(learnerTeachers)
    .where(and(eq(learnerTeachers.teacherId, actor.id), eq(learnerTeachers.learnerId, LEARNER)));
  return row?.status;
}

describe("C01 verify-7 probe: family-svc teacher revocation vs the web-local per-learner scope guard", () => {
  it("(1) a canonical revocation is NOT consulted by the per-learner guard once the mirror holds an ACCEPTED link", async () => {
    process.env[ENV_KEY] = "http://family.internal:3010";

    // Step 1 — an earlier visit mirrored the live relationship.
    await applyTeacherRoster(db, actor, [
      { learnerId: LEARNER, learnerName: "Probe Learner", gradeLevel: "4", source: "parent_invite", classroomId: null },
    ]);
    expect(await localLinkStatus()).toBe("ACCEPTED");
    resetTeacherScopeSyncTtl(); // the TTL has elapsed since that visit

    // Step 2 — the parent revoked the teacher in family-svc: the canonical
    // roster (tombstone-aware, C01 fix round 2) no longer lists the learner.
    const fetchSpy = vi.fn(async () => new Response("[]", { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);

    // Step 3 — the revoked teacher opens the learner's IEP surface.
    const perLearner = await assertCanReadLearner(db, actor, LEARNER);
    const teacherInitiated = await teacherCanAccessLearner(db, actor, LEARNER);

    // Expected (the sync module's own contract): the guard consults the
    // canonical roster and the revocation propagates.
    expect(fetchSpy, "the per-learner guard never re-consulted the canonical roster").toHaveBeenCalled();
    expect(perLearner, "assertCanReadLearner still allows a teacher family-svc revoked").toBe(false);
    expect(teacherInitiated, "teacherCanAccessLearner still allows a teacher family-svc revoked").toBe(false);
    expect(await localLinkStatus()).toBe("REVOKED");
  });

  it("(2) the LIST guard does sync first, so the same revoked teacher is closed on list surfaces but not on per-learner reads", async () => {
    process.env[ENV_KEY] = "http://family.internal:3010";
    await applyTeacherRoster(db, actor, [
      { learnerId: LEARNER, learnerName: "Probe Learner", gradeLevel: "4", source: "parent_invite", classroomId: null },
    ]);
    resetTeacherScopeSyncTtl();
    const fetchSpy = vi.fn(async () => new Response("[]", { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);

    // readableLearnerIds syncs before it reads (list surfaces).
    const ids = await readableLearnerIds(db, actor);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(ids?.has(LEARNER)).toBe(false);
    expect(await localLinkStatus()).toBe("REVOKED");
  });
});
