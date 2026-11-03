/**
 * Decision 3 (docs/redesign/backend-decisions-2026-11-02.md, workstream G):
 * the classwork feed honours a caregiver's grant.
 *
 * Real Postgres. GET /api/classroom-sync/learner/:learnerId/classwork, the
 * parent view GET /api/classroom-sync/parent/learners/:learnerId/classwork
 * and the item detail used to admit a PARENT / CAREGIVER only when
 * learners.parent_id was the caller, and a TEACHER only through a classroom
 * enrollment. A non-owner is now decided on the canonical learner read
 * policy (@aivo/db authorizeLearnerRead, CAREGIVER_ASSIGNMENTS_READ):
 *   - an accepted grant carrying `caregiver.assignments.view`, an accepted
 *     legacy learner_caregivers link and a live learner_teachers link read;
 *   - a grant without the policy's keys and revoked / suspended / expired
 *     grants keep the typed 403 `learner_access_denied`, now with the policy
 *     reason;
 *   - the learner's practice-state POST (a write) still refuses the granted
 *     caregiver.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
let h: any = null;

beforeAll(async () => {
  if (SKIP) return;
  process.env.AIVO_FEATURE_CLASSROOM_SYNC = "true";
  const Fastify = (await import("fastify")).default;
  const s: any = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerClassroomSyncRoutes } = await import("../routes/classroom-sync.js");
  const { randomUUID } = await import("node:crypto");
  await initKeys();
  const { db, teardown } = await s.provisionTestDatabase();
  const app = Fastify({ logger: false });
  registerClassroomSyncRoutes(app as any, db, null as any);
  await app.ready();

  const tenantId = randomUUID();
  await db.insert(s.tenants).values({ id: tenantId, name: `G ${tenantId.slice(0, 6)}`, slug: `g-cs-${tenantId.slice(0, 8)}` });
  const mkUser = async (role: string) => {
    const [u] = await db.insert(s.users).values({ tenantId, name: `G ${role}`, role, email: `${role.toLowerCase()}-${randomUUID().slice(0, 8)}@test.local` } as any).returning();
    return u.id as string;
  };
  const parentId = await mkUser("PARENT");
  const learnerUserId = await mkUser("LEARNER");
  const [learner] = await db.insert(s.learners).values({ tenantId, userId: learnerUserId, parentId, name: "G Learner" } as any).returning();
  const learnerId = learner.id as string;

  const ids: Record<string, string> = {};
  for (const k of ["granted", "meetingsOnly", "revoked", "suspended", "expired", "legacy", "stranger"]) ids[k] = await mkUser("CAREGIVER");
  ids.linkedTeacher = await mkUser("TEACHER");
  ids.otherTeacher = await mkUser("TEACHER");
  const grant = async (userId: string, keys: string[], over: Record<string, unknown> = {}) => {
    const [g] = await db.insert(s.learnerAccessGrants).values({
      tenantId, learnerId, grantedBy: parentId, userId, relationship: "caregiver",
      invitationSource: "parent_invited", status: "ACCEPTED", acceptedAt: new Date(), ...over,
    }).returning();
    await db.insert(s.accessGrantPermissions).values(keys.map((permissionKey) => ({ grantId: g.id, permissionKey, grantedBy: parentId })));
  };
  await grant(ids.granted, ["caregiver.assignments.view"]);
  await grant(ids.meetingsOnly, ["caregiver.meetings.view"]);
  await grant(ids.revoked, ["caregiver.assignments.view"], { status: "REVOKED", revokedAt: new Date(), revokedBy: parentId });
  await grant(ids.suspended, ["caregiver.assignments.view"], { status: "SUSPENDED", suspendedAt: new Date() });
  await grant(ids.expired, ["caregiver.assignments.view"], { expiresAt: new Date(Date.now() - 60_000) });
  await db.insert(s.learnerCaregivers).values({
    tenantId, learnerId, caregiverUserId: ids.legacy, caregiverEmail: "legacy@test.local", status: "ACCEPTED", acceptedAt: new Date(), invitedBy: parentId,
  } as any);
  await db.insert(s.learnerTeachers).values({
    tenantId, learnerId, teacherUserId: ids.linkedTeacher, teacherEmail: "teacher@test.local", status: "ACCEPTED", acceptedAt: new Date(), invitedBy: parentId,
  } as any);

  const token = (sub: string, role: string) => signJWT({ sub, role, tenantId }, "10m");
  h = { app, db, s, teardown, tenantId, learnerId, parentId, ids, token, randomUUID };
});

afterAll(async () => {
  delete process.env.AIVO_FEATURE_CLASSROOM_SYNC;
  if (!h) return;
  await h.app.close();
  await h.teardown();
});

async function get(url: string, sub: string, role = "CAREGIVER") {
  const res = await h.app.inject({ method: "GET", url, headers: { authorization: `Bearer ${await h.token(sub, role)}` } });
  return { status: res.statusCode, body: res.json() };
}
const feedUrl = () => `/api/classroom-sync/learner/${h.learnerId}/classwork`;
const parentUrl = () => `/api/classroom-sync/parent/learners/${h.learnerId}/classwork`;

describe.skipIf(SKIP)("classwork feed honours the caregiver's grant (decision 3)", () => {
  it("the owning parent still reads both views", async () => {
    expect((await get(feedUrl(), h.parentId, "PARENT")).status).toBe(200);
    expect((await get(parentUrl(), h.parentId, "PARENT")).status).toBe(200);
  });

  it("an accepted grant carrying caregiver.assignments.view reads the feed and the parent view", async () => {
    const feed = await get(feedUrl(), h.ids.granted);
    expect(feed.status).toBe(200);
    expect(feed.body.learnerId).toBe(h.learnerId);
    expect(Array.isArray(feed.body.entries)).toBe(true);
    const parentView = await get(parentUrl(), h.ids.granted);
    expect(parentView.status).toBe(200);
    expect(parentView.body.learnerId).toBe(h.learnerId);
    if (process.env.G_FIXTURES === "1") console.log(`G_FIXTURE classwork.200 ${JSON.stringify(parentView.body)}`);
  });

  it("an accepted legacy caregiver link and a live teacher link read; an unrelated teacher does not", async () => {
    expect((await get(feedUrl(), h.ids.legacy)).status).toBe(200);
    expect((await get(feedUrl(), h.ids.linkedTeacher, "TEACHER")).status).toBe(200);
    const other = await get(feedUrl(), h.ids.otherTeacher, "TEACHER");
    expect(other.status).toBe(403);
    expect(other.body).toMatchObject({ code: "learner_access_denied", reason: "policy.denied_no_grant" });
  });

  it("a grant without the policy's keys, and no relationship, are denied typed with the policy reason", async () => {
    for (const sub of [h.ids.meetingsOnly, h.ids.stranger]) {
      for (const url of [feedUrl(), parentUrl(), `${feedUrl()}/${h.randomUUID()}`]) {
        const res = await get(url, sub);
        expect(res.status, url).toBe(403);
        expect(res.body).toMatchObject({ code: "learner_access_denied", reason: "policy.denied_no_grant" });
      }
    }
    if (process.env.G_FIXTURES === "1") console.log(`G_FIXTURE classwork.403 ${JSON.stringify((await get(parentUrl(), h.ids.meetingsOnly)).body)}`);
  });

  it("revoked, suspended and expired grants stay denied", async () => {
    for (const [sub, reason] of [
      [h.ids.revoked, "policy.denied_status_revoked"],
      [h.ids.suspended, "policy.denied_status_suspended"],
      [h.ids.expired, "policy.denied_status_expired"],
    ]) {
      const res = await get(parentUrl(), sub);
      expect(res.status).toBe(403);
      expect(res.body).toMatchObject({ code: "learner_access_denied", reason });
    }
  });

  it("the practice-state POST (a write) is not widened: the granted caregiver is refused", async () => {
    const res = await h.app.inject({
      method: "POST",
      url: `${feedUrl()}/${h.randomUUID()}/state`,
      headers: { authorization: `Bearer ${await h.token(h.ids.granted, "CAREGIVER")}` },
      payload: { action: "completed" },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().code).toBe("learner_access_denied");
    expect(res.json().reason).toBeUndefined();
  });
});
