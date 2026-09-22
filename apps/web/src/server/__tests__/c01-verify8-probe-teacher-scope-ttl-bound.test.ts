/**
 * C01 verify round 8 probe — what is the EXACT propagation bound of a
 * family-svc teacher revocation on the web-local scope guards after fix
 * round 5?
 *
 * Fix round 5 made `assertCanReadLearner` / `teacherCanAccessLearner` /
 * `readableLearnerIds` revalidate the mirrored `learner_teachers` row against
 * family-svc's canonical roster BEFORE trusting it, and its report says a
 * revocation "takes effect on the teacher's very next scoped read".
 * `revalidateTeacherLinks` answers `skipped` for SYNC_TTL_MS (60 s) after a
 * successful sync, so the true bound is: the next scoped read AFTER the sync
 * TTL — immediately when the TTL has elapsed, up to 60 s otherwise. This probe
 * pins that bound so the ledger states it exactly (it is the documented design
 * the verify-4 round proposed, not a defect): (1) inside the TTL after a
 * successful sync the stale ACCEPTED row is still served and no roster fetch
 * happens; (2) once the TTL is over the very next read consults the roster and
 * denies; (3) a FAILED revalidation never opens a TTL window — the next read
 * after the 5 s backoff re-probes (a stale row is never served across an
 * outage).
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";

vi.mock("@/lib/auth/session", () => ({
  getSession: vi.fn(async () => ({
    userId: "tch-ttl-bound",
    role: "teacher",
    tenantId: "tenant-default",
    accessToken: "session-token",
  })),
}));
vi.mock("@/lib/services/auth", () => ({
  mintServiceToken: vi.fn(async () => "minted-token"),
  verifyServiceToken: vi.fn(async () => null),
}));

import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { assertCanReadLearner, readableLearnerIds, teacherCanAccessLearner } from "../core/scope";
import { applyTeacherRoster, resetTeacherScopeSyncTtl, revalidateTeacherLinks } from "../services/family/teacher-scope-sync";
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
  vi.useRealTimers();
  resetTeacherScopeSyncTtl();
});

const LEARNER = "probe-ttl-bound-l1";
const actor: Actor = { id: "tch-ttl-bound", role: "teacher", tenantId: T };
const item = { learnerId: LEARNER, learnerName: "Bound Learner", gradeLevel: "4", source: "parent_invite" as const, classroomId: null };

async function localLinkStatus(): Promise<string | undefined> {
  const [row] = await db
    .select({ status: learnerTeachers.status })
    .from(learnerTeachers)
    .where(and(eq(learnerTeachers.teacherId, actor.id), eq(learnerTeachers.learnerId, LEARNER)));
  return row?.status;
}

function stubRoster(body: unknown, status = 200) {
  const spy = vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", spy);
  return spy;
}

describe("C01 verify-8 probe: exact propagation bound of a teacher revocation on the web-local guards", () => {
  it("(1) inside SYNC_TTL_MS after a SUCCESSFUL sync the stale ACCEPTED row is still served with no roster fetch; (2) the first read after the TTL consults the roster and denies", async () => {
    process.env[ENV_KEY] = "http://family.internal:3010";
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-22T08:00:00Z"));

    // t0 — a live relationship is confirmed by a real sync.
    const live = stubRoster([item]);
    expect(await revalidateTeacherLinks(db, actor)).toBe("synced");
    expect(await localLinkStatus()).toBe("ACCEPTED");
    expect(live).toHaveBeenCalledTimes(1);

    // t0 + 1 s — the parent revokes the teacher in family-svc.
    vi.setSystemTime(new Date("2026-09-22T08:00:01Z"));
    const revoked = stubRoster([]);

    // t0 + 59 s — inside the TTL: the guards answer from the mirror (stale ACCEPTED), no fetch.
    vi.setSystemTime(new Date("2026-09-22T08:00:59Z"));
    expect(await assertCanReadLearner(db, actor, LEARNER)).toBe(true);
    expect(await teacherCanAccessLearner(db, actor, LEARNER)).toBe(true);
    expect((await readableLearnerIds(db, actor))?.has(LEARNER)).toBe(true);
    expect(revoked).not.toHaveBeenCalled();
    expect(await localLinkStatus()).toBe("ACCEPTED");

    // t0 + 60 s — the TTL is over: the very next read consults the roster and denies; row REVOKED.
    vi.setSystemTime(new Date("2026-09-22T08:01:00Z"));
    expect(await assertCanReadLearner(db, actor, LEARNER)).toBe(false);
    expect(revoked).toHaveBeenCalledTimes(1);
    expect(await localLinkStatus()).toBe("REVOKED");
    expect(await teacherCanAccessLearner(db, actor, LEARNER)).toBe(false);
    expect(await readableLearnerIds(db, actor)).toEqual(new Set());
    expect(revoked).toHaveBeenCalledTimes(1); // one fetch served all three guards
  });

  it("(3) a FAILED revalidation opens no TTL window: reads inside the 5 s backoff deny without probing, the first read after it re-probes and applies the revocation", async () => {
    process.env[ENV_KEY] = "http://family.internal:3010";
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-22T09:00:00Z"));

    await applyTeacherRoster(db, actor, [item]); // an earlier visit mirrored the link
    resetTeacherScopeSyncTtl();
    expect(await localLinkStatus()).toBe("ACCEPTED");

    const down = stubRoster({ error: "down" }, 503);
    expect(await assertCanReadLearner(db, actor, LEARNER)).toBe(false);
    expect(down).toHaveBeenCalledTimes(1);

    vi.setSystemTime(new Date("2026-09-22T09:00:04Z")); // inside the backoff
    expect(await teacherCanAccessLearner(db, actor, LEARNER)).toBe(false);
    expect(await readableLearnerIds(db, actor)).toEqual(new Set());
    expect(down).toHaveBeenCalledTimes(1);
    expect(await localLinkStatus()).toBe("ACCEPTED"); // nothing written on a failed lookup

    vi.setSystemTime(new Date("2026-09-22T09:00:05Z")); // backoff elapsed; family-svc is back and the parent has revoked
    const revoked = stubRoster([]);
    expect(await assertCanReadLearner(db, actor, LEARNER)).toBe(false);
    expect(revoked).toHaveBeenCalledTimes(1);
    expect(await localLinkStatus()).toBe("REVOKED");
  });
});
