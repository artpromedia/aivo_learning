process.env.TZ = "UTC";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { test } from "node:test";
import { eq, sql } from "drizzle-orm";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { buildRoleTaskFeed } from "../src/lib/role-tasks.js";
import { countOfKind, hasKind, hasUnreadableKinds, type RoleTaskFeed, type RoleTaskKind } from "@aivo/role-tasks";

const SKIP = dbSuiteSkip();
const NOW = new Date("2026-10-26T12:00:00.000Z");

/** The actual policy tables are used: caregivers are not teacher links. */
async function seed() {
  const schema = await import("@aivo/db");
  const { db, teardown } = await schema.provisionTestDatabase();
  try {
  const tenantId = randomUUID();
  const prefix = randomUUID().slice(0, 24);
  const ids = { parent: randomUUID(), teacher: randomUUID(), therapist: randomUUID(), caregiver: randomUUID(), otherCaregiver: randomUUID() };
  await db.insert(schema.tenants).values({ id: tenantId, name: "Task pagination", slug: `pages-${tenantId}` });
  await db.insert(schema.users).values(Object.entries(ids).map(([role, id]) => ({
    id, tenantId, name: role, email: `${id}@task-pages.example.test`, role: role === "otherCaregiver" ? "CAREGIVER" : role.toUpperCase(),
  })) as any);
  const learnerA = randomUUID();
  const learnerB = randomUUID();
  const learnerUserA = randomUUID();
  const learnerUserB = randomUUID();
  await db.insert(schema.users).values([
    { id: learnerUserA, tenantId, name: "Learner A", email: null, role: "LEARNER" },
    { id: learnerUserB, tenantId, name: "Learner B", email: null, role: "LEARNER" },
  ]);
  await db.insert(schema.learners).values([
    { id: learnerA, tenantId, userId: learnerUserA, parentId: ids.parent, name: "Learner A" },
    { id: learnerB, tenantId, userId: learnerUserB, parentId: ids.parent, name: "Learner B" },
  ]);
  const caregiverGrants: Record<string, string> = {};
  const therapistGrants: Record<string, string> = {};
  for (const learnerId of [learnerA, learnerB]) {
    await db.insert(schema.learnerTeachers).values({
      tenantId, learnerId, teacherUserId: ids.teacher, invitedBy: ids.parent,
      teacherEmail: `${ids.teacher}@task-pages.example.test`, status: "ACCEPTED",
    });
    for (const [userId, relationship, permissions, target] of [
      [ids.caregiver, "caregiver", ["caregiver.assignments.view", "caregiver.schedule.view", "caregiver.progress.view"], caregiverGrants],
      [ids.therapist, "parent_invited_therapist", ["therapist.schedule.view", "therapist.progress.view", "therapist.goals.view"], therapistGrants],
    ] as const) {
      const grantId = randomUUID();
      await db.insert(schema.learnerAccessGrants).values({
        id: grantId, tenantId, learnerId, grantedBy: ids.parent, userId,
        relationship, invitationSource: "parent_invited", status: "ACCEPTED",
      });
      await db.insert(schema.accessGrantPermissions).values(permissions.map((permissionKey) => ({ grantId, permissionKey, grantedBy: ids.parent })));
      target[learnerId] = grantId;
    }
  }
  const quizId = randomUUID();
  await db.insert(schema.teacherQuizzes).values({ id: quizId, tenantId, teacherUserId: ids.teacher, title: "Pending work", status: "published" });
  return { db, teardown, schema, tenantId, ids, learnerA, learnerB, quizId, prefix, caregiverGrants, therapistGrants };
  } catch (error) { await teardown(); throw error; }
}
type Harness = Awaited<ReturnType<typeof seed>>;

function sequenceId(h: Harness, n: number) { return `${h.prefix}${n.toString(16).padStart(12, "0")}`; }
function coverage(feed: RoleTaskFeed, kind: RoleTaskKind) {
  const row = feed.coverage.find((c) => c.kind === kind);
  assert.ok(row, `missing coverage for ${kind}`);
  return row;
}
function read(h: Harness, role: "teacher" | "therapist" | "caregiver", options: Partial<Parameters<typeof buildRoleTaskFeed>[0]> = {}) {
  return buildRoleTaskFeed({ db: h.db, role, viewerUserId: h.ids[role], tenantId: h.tenantId, now: NOW, ...options });
}
async function submissions(h: Harness, count: number) {
  const rows = Array.from({ length: count }, (_, i) => ({
    id: sequenceId(h, i + 1), tenantId: h.tenantId, learnerId: h.learnerB, quizId: h.quizId,
    status: "submitted", submittedAt: new Date("2026-10-25T12:00:00.000Z"), gradedAt: null,
  }));
  await h.db.insert(h.schema.quizSubmissions).values(rows);
  return rows.map((r) => r.id);
}

test("selected learner scope is applied before the old assignment cap", { skip: SKIP }, async () => {
  const h = await seed();
  try {
    const rows = Array.from({ length: 61 }, (_, i) => ({
      id: sequenceId(h, i + 1), learnerId: h.learnerA, homeworkMode: "STANDARD", status: "READY", subject: "math",
      createdAt: new Date("2026-10-26T09:00:00.000Z"),
    }));
    const b = { ...rows[0], id: sequenceId(h, 100), learnerId: h.learnerB, createdAt: new Date("2026-10-26T08:00:00.000Z") };
    await h.db.insert(h.schema.homeworkAssignments).values([...rows, b] as any);
    const all = await read(h, "caregiver", { kind: "shared_assignment_today", limit: 2 });
    assert.equal(coverage(all, "shared_assignment_today").complete, false);
    assert.ok(all.tasks.every((t) => t.learnerId === h.learnerA), "B is later than the original cap in the source's descending order");
    const selected = await read(h, "caregiver", { learnerId: h.learnerB, kind: "shared_assignment_today", limit: 2 });
    assert.equal(selected.contractVersion, "role-tasks/2");
    assert.deepEqual(selected.scope, { learnerId: h.learnerB });
    assert.deepEqual(selected.pagination, { consistency: "live-keyset", pageSize: 2 });
    assert.deepEqual(selected.tasks.map((t) => t.subjectId), [b.id]);
    assert.equal(selected.tasks[0].learnerName, "Learner B");
    assert.equal(coverage(selected, "shared_assignment_today").totalCount, 1);
    assert.equal(coverage(selected, "shared_assignment_today").nextCursor, null);
  } finally { await h.teardown(); }
});

test("equal-timestamp grading rows traverse by a unique key without duplicates or omissions", { skip: SKIP }, async () => {
  const h = await seed();
  try {
    const expected = await submissions(h, 7);
    const seen: string[] = [];
    let cursor: string | undefined;
    for (let pages = 0; pages < 10; pages++) {
      const page = await read(h, "teacher", { learnerId: h.learnerB, kind: "grading_due", limit: 2, cursor });
      const state = coverage(page, "grading_due");
      assert.equal(state.returnedCount, page.tasks.length);
      if (cursor || state.nextCursor) assert.equal(state.totalCount, null, "a preview/continuation is not an exact total");
      seen.push(...page.tasks.map((t) => t.subjectId!));
      if (!state.nextCursor) { assert.equal(state.complete, true); break; }
      assert.equal(state.complete, false);
      cursor = state.nextCursor;
    }
    assert.deepEqual(seen, expected);
    assert.equal(new Set(seen).size, expected.length);
  } finally { await h.teardown(); }
});

test("completion and deletion of earlier rows do not offset-skip later obligations", { skip: SKIP }, async () => {
  const h = await seed();
  try {
    const ids = await submissions(h, 6);
    const first = await read(h, "teacher", { learnerId: h.learnerB, kind: "grading_due", limit: 2 });
    assert.deepEqual(first.tasks.map((t) => t.subjectId), ids.slice(0, 2));
    const cursor = coverage(first, "grading_due").nextCursor;
    assert.ok(cursor);
    await h.db.update(h.schema.quizSubmissions).set({ gradedAt: NOW, status: "graded" }).where(eq(h.schema.quizSubmissions.id, ids[0]));
    await h.db.delete(h.schema.quizSubmissions).where(eq(h.schema.quizSubmissions.id, ids[1]));
    const second = await read(h, "teacher", { learnerId: h.learnerB, kind: "grading_due", limit: 2, cursor });
    assert.deepEqual(second.tasks.map((t) => t.subjectId), ids.slice(2, 4));
    const last = await read(h, "teacher", { learnerId: h.learnerB, kind: "grading_due", limit: 2, cursor: coverage(second, "grading_due").nextCursor! });
    assert.deepEqual(last.tasks.map((t) => t.subjectId), ids.slice(4));
  } finally { await h.teardown(); }
});

test("Postgres microseconds cannot duplicate rows when the driver cursor retains only milliseconds", { skip: SKIP }, async () => {
  const h = await seed();
  try {
    const ids = await submissions(h, 3);
    for (let n = 0; n < ids.length; n++) {
      await h.db.update(h.schema.quizSubmissions)
        .set({ submittedAt: sql`'2026-10-25T12:00:00'::timestamp + ${n + 1} * interval '1 microsecond'` })
        .where(eq(h.schema.quizSubmissions.id, ids[n]));
    }
    const seen: string[] = [];
    let cursor: string | undefined;
    for (let n = 0; n < 5; n++) {
      const page = await read(h, "teacher", { learnerId: h.learnerB, kind: "grading_due", limit: 1, cursor });
      seen.push(...page.tasks.map((t) => t.subjectId!));
      const next = coverage(page, "grading_due").nextCursor;
      if (!next) break;
      cursor = next;
    }
    assert.deepEqual(seen, ids);
  } finally { await h.teardown(); }
});

test("current authorization is rerun for a scoped continuation and for foreign/unknown scope", { skip: SKIP }, async () => {
  const h = await seed();
  try {
    await h.db.insert(h.schema.homeworkAssignments).values([1, 2, 3].map((n) => ({
      id: sequenceId(h, n), learnerId: h.learnerB, homeworkMode: "STANDARD", status: "READY", subject: "math", createdAt: NOW,
    })) as any);
    const first = await read(h, "caregiver", { learnerId: h.learnerB, kind: "shared_assignment_today", limit: 1 });
    const cursor = coverage(first, "shared_assignment_today").nextCursor!;
    await h.db.update(h.schema.learnerAccessGrants).set({ status: "REVOKED", revokedAt: NOW }).where(eq(h.schema.learnerAccessGrants.id, h.caregiverGrants[h.learnerB]));
    const forbidden = (e: unknown) => (e as { code?: string; statusCode?: number }).code === "task_scope_forbidden" && (e as { statusCode?: number }).statusCode === 403;
    await assert.rejects(read(h, "caregiver", { learnerId: h.learnerB, kind: "shared_assignment_today", limit: 1, cursor }), forbidden);
    const foreign = await seed();
    try {
      await assert.rejects(read(h, "caregiver", { learnerId: foreign.learnerB, kind: "shared_assignment_today" }), forbidden);
      await assert.rejects(read(h, "caregiver", { learnerId: randomUUID(), kind: "shared_assignment_today" }), forbidden);
    } finally { await foreign.teardown(); }
  } finally { await h.teardown(); }
});

test("cursor is bound to principal, role, tenant, learner scope and task kind", { skip: SKIP }, async () => {
  const h = await seed();
  try {
    await submissions(h, 3);
    const first = await read(h, "teacher", { learnerId: h.learnerB, kind: "grading_due", limit: 1 });
    const cursor = coverage(first, "grading_due").nextCursor!;
    const invalid = (e: unknown) => (e as { code?: string }).code === "invalid_task_cursor";
    for (const override of [
      { viewerUserId: h.ids.otherCaregiver }, { tenantId: randomUUID() },
      { learnerId: h.learnerA }, { kind: "access_exception" as const },
    ]) {
      await assert.rejects(read(h, "teacher", { learnerId: h.learnerB, kind: "grading_due", limit: 1, cursor, ...override }), invalid);
    }
    await assert.rejects(read(h, "therapist", { learnerId: h.learnerB, kind: "grading_due", cursor }), (e: unknown) => (e as { code?: string }).code === "task_kind_not_supported");
    for (const malformed of ["!not-a-cursor", Buffer.from("{}").toString("base64url"), "x".repeat(2049)]) {
      await assert.rejects(read(h, "teacher", { learnerId: h.learnerB, kind: "grading_due", cursor: malformed }), invalid);
    }
    await assert.rejects(read(h, "teacher", { cursor }), (e: unknown) => (e as { code?: string }).code === "task_cursor_requires_kind");
  } finally { await h.teardown(); }
});

test("empty filtered goal candidate pages keep a continuation until a later qualifying goal", { skip: SKIP }, async () => {
  const h = await seed();
  try {
    const goalIds = [1, 2, 3].map((n) => sequenceId(h, n));
    await h.db.insert(h.schema.therapyGoals).values(goalIds.map((id, index) => ({
      id, tenantId: h.tenantId, learnerId: h.learnerB, goalText: index < 2 ? "On track" : "Needs review", status: "active",
      currentProgress: index < 2 ? "90%" : "20%", updatedAt: NOW,
    })));
    let cursor: string | undefined;
    const seen: string[] = [];
    let emptyPages = 0;
    for (let n = 0; n < 5; n++) {
      const page = await read(h, "therapist", { learnerId: h.learnerB, kind: "goal_review_due", limit: 1, cursor });
      const state = coverage(page, "goal_review_due");
      if (page.tasks.length === 0 && state.nextCursor) {
        emptyPages++;
        assert.equal(state.complete, false);
        assert.equal(hasKind(page, "goal_review_due"), undefined);
        assert.equal(countOfKind(page, "goal_review_due"), undefined);
      }
      seen.push(...page.tasks.map((t) => t.subjectId!));
      if (!state.nextCursor) break;
      cursor = state.nextCursor;
    }
    assert.equal(emptyPages, 2);
    assert.deepEqual(seen, [goalIds[2]]);
  } finally { await h.teardown(); }
});

test("filtered request candidates do not hide a later currently authorized request", { skip: SKIP }, async () => {
  const h = await seed();
  try {
    await h.db.update(h.schema.learnerAccessGrants).set({ status: "REVOKED", revokedAt: NOW }).where(eq(h.schema.learnerAccessGrants.id, h.caregiverGrants[h.learnerA]));
    const requestA = sequenceId(h, 1);
    const requestB = sequenceId(h, 2);
    await h.db.insert(h.schema.roleTaskRequests).values([
      { id: requestA, tenantId: h.tenantId, learnerId: h.learnerA, requesterUserId: h.ids.therapist, recipientUserId: h.ids.caregiver, kind: "observation_requested", status: "REQUESTED", createdAt: NOW },
      { id: requestB, tenantId: h.tenantId, learnerId: h.learnerB, requesterUserId: h.ids.therapist, recipientUserId: h.ids.caregiver, kind: "observation_requested", status: "REQUESTED", createdAt: NOW },
    ]);
    const first = await read(h, "caregiver", { kind: "observation_requested", limit: 1 });
    assert.deepEqual(first.tasks, []);
    assert.equal(hasKind(first, "observation_requested"), undefined);
    const next = coverage(first, "observation_requested").nextCursor;
    assert.ok(next);
    const second = await read(h, "caregiver", { kind: "observation_requested", limit: 1, cursor: next });
    assert.equal(coverage(second, "observation_requested").verdict, "available", JSON.stringify(second));
    const { authorizeLearnerRead, OBSERVATION_REQUEST_RECEIVE } = await import("../src/lib/learner-read-access.js");
    const eligibility = await authorizeLearnerRead(h.db, { sub: h.ids.caregiver, tenantId: h.tenantId, role: "CAREGIVER" }, h.learnerB, OBSERVATION_REQUEST_RECEIVE);
    assert.equal(eligibility.allow, true, JSON.stringify(eligibility));
    assert.deepEqual(second.tasks.map((t) => t.subjectId), [requestB], JSON.stringify({ second, first, decoded: JSON.parse(Buffer.from(next, "base64url").toString()) }));
    assert.equal(second.tasks[0].learnerName, "Learner B");
  } finally { await h.teardown(); }
});

test("per-kind policies do not disclose schedule or goal tasks under unrelated permissions", { skip: SKIP }, async () => {
  const h = await seed();
  try {
    await h.db.delete(h.schema.accessGrantPermissions).where(eq(h.schema.accessGrantPermissions.grantId, h.caregiverGrants[h.learnerB]));
    await h.db.insert(h.schema.accessGrantPermissions).values({ grantId: h.caregiverGrants[h.learnerB], permissionKey: "caregiver.assignments.view", grantedBy: h.ids.parent });
    await h.db.insert(h.schema.therapySessions).values({ tenantId: h.tenantId, learnerId: h.learnerB, sessionDate: new Date(NOW.getTime() + 30 * 60_000) });
    const schedule = await read(h, "caregiver", { learnerId: h.learnerB, kind: "upcoming_session" });
    assert.deepEqual(schedule.tasks, [], "assignment permission does not disclose the learner's schedule");
    await h.db.delete(h.schema.accessGrantPermissions).where(eq(h.schema.accessGrantPermissions.grantId, h.therapistGrants[h.learnerB]));
    await h.db.insert(h.schema.accessGrantPermissions).values({ grantId: h.therapistGrants[h.learnerB], permissionKey: "therapist.schedule.view", grantedBy: h.ids.parent });
    await h.db.insert(h.schema.therapyGoals).values({ tenantId: h.tenantId, learnerId: h.learnerB, goalText: "Private goal", status: "active", currentProgress: "20%", updatedAt: NOW });
    const goals = await read(h, "therapist", { learnerId: h.learnerB, kind: "goal_review_due" });
    assert.deepEqual(goals.tasks, [], "schedule permission does not disclose goals");
  } finally { await h.teardown(); }
});

test("one failing producer stays unavailable while another source remains actionable", { skip: SKIP }, async () => {
  const h = await seed();
  try {
    await submissions(h, 1);
    await h.db.update(h.schema.learnerTeachers).set({ suspendedAt: NOW }).where(eq(h.schema.learnerTeachers.learnerId, h.learnerA));
    const broken = new Proxy(h.db, {
      get(target, key) {
        if (key !== "select") { const value = Reflect.get(target, key); return typeof value === "function" ? value.bind(target) : value; }
        return (...args: any[]) => {
          const builder = (target.select as any)(...args);
          return new Proxy(builder, { get(query, property) {
            if (property === "from") return (table: unknown) => {
              if (table === h.schema.quizSubmissions) throw new Error("grading storage temporarily unavailable");
              return query.from(table);
            };
            const value = Reflect.get(query, property); return typeof value === "function" ? value.bind(query) : value;
          } });
        };
      },
    });
    const feed = await read(h, "teacher", { db: broken });
    assert.equal(coverage(feed, "grading_due").verdict, "unavailable");
    assert.equal(countOfKind(feed, "grading_due"), undefined);
    assert.equal(coverage(feed, "access_exception").verdict, "available");
    assert.equal(feed.tasks.filter((t) => t.kind === "access_exception").length, 1);
    assert.equal(hasUnreadableKinds(feed), true);
  } finally { await h.teardown(); }
});
