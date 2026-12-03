process.env.NODE_ENV = "test";
process.env.IEP_TEST_MODE = "1";
process.env.FIXTURE_AUTH_TOKEN = "iep-fixture-test-token";

/**
 * E2E fixture `POST /api/fixtures/iep-case-manager` on real Postgres: hidden
 * (404) without the fixture token, idempotent when nothing changed, and a
 * re-arm that archives the previous run's draft so the teacher's next
 * canonical draft open starts from an empty version.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { spedIepPlans, spedIepVersions, spedOutbox, spedTeamMemberships, users } from "@aivo/db";
import { setupTestStack, seedIdentity, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
let skipReason = "";
const AUTH = { "x-fixture-auth": "iep-fixture-test-token" };

beforeAll(async () => {
  stack = await setupTestStack();
  if (!stack) skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";
}, 120_000);

async function seeded() {
  const { db } = stack!;
  const identity = await seedIdentity(db, { bootstrap: false });
  const [teacher] = await db.select({ email: users.email }).from(users).where(eq(users.id, identity.teacher.id));
  return { identity, teacherEmail: teacher!.email! };
}

describe("iep-case-manager fixture", () => {
  it("answers 404 without (or with a wrong) fixture token and writes nothing", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const { identity, teacherEmail } = await seeded();
    for (const headers of [{}, { "x-fixture-auth": "wrong" }]) {
      for (const url of ["/api/fixtures/iep-case-manager", "/api/__test__/iep-case-manager"]) {
        const res = await app.inject({ method: "POST", url, headers, payload: { learnerId: identity.learnerId, teacherEmail } });
        expect(res.statusCode).toBe(404);
      }
    }
    const plans = await db.select().from(spedIepPlans).where(eq(spedIepPlans.learnerId, identity.learnerId));
    expect(plans).toEqual([]);
  });

  it("converges a plan head + active case manager idempotently, and the teacher can then open the canonical draft", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const { identity, teacherEmail } = await seeded();

    // Before: the teacher is refused for lack of the case-manager capability.
    const before = await app.inject({ method: "POST", url: `/api/iep/learners/${identity.learnerId}/draft`, headers: { authorization: `Bearer ${identity.teacher.token}` }, payload: {} });
    expect(before.statusCode).toBe(403);
    expect(before.json().code).toBe("IEP_CAPABILITY_REQUIRED");

    const first = await app.inject({ method: "POST", url: "/api/fixtures/iep-case-manager", headers: AUTH, payload: { learnerId: identity.learnerId, teacherEmail: teacherEmail.toUpperCase() } });
    expect(first.statusCode, first.body).toBe(201);
    const body = first.json();
    expect(body).toMatchObject({ lifecycleState: "evidence_collecting", caseManagerId: identity.teacher.id, createdPlan: true, createdMembership: true, archivedPlanIds: [], idempotent: false });
    expect(JSON.stringify(body)).not.toContain("iep-fixture-test-token");

    const again = await app.inject({ method: "POST", url: "/api/__test__/iep-case-manager", headers: AUTH, payload: { learnerId: identity.learnerId, teacherEmail } });
    expect(again.statusCode).toBe(200);
    expect(again.json()).toMatchObject({ planId: body.planId, membershipId: body.membershipId, idempotent: true });

    const [plan] = await db.select().from(spedIepPlans).where(eq(spedIepPlans.id, body.planId));
    expect(plan!.source).toBe("human_entry");
    const created = await db.select().from(spedOutbox).where(and(eq(spedOutbox.tenantId, identity.tenantId), eq(spedOutbox.eventType, "iep.plan.created")));
    expect(created.length).toBe(1);
    const active = await db.select().from(spedTeamMemberships).where(and(eq(spedTeamMemberships.learnerId, identity.learnerId), eq(spedTeamMemberships.state, "active")));
    expect(active.map((m) => [m.personId, m.role])).toEqual([[identity.teacher.id, "case_manager"]]);

    const draft = await app.inject({ method: "POST", url: `/api/iep/learners/${identity.learnerId}/draft`, headers: { authorization: `Bearer ${identity.teacher.token}` }, payload: {} });
    expect(draft.statusCode, draft.body).toBe(201);

    const caseload = await app.inject({ method: "GET", url: "/api/iep/case-manager/caseload", headers: { authorization: `Bearer ${identity.teacher.token}` } });
    expect(caseload.statusCode).toBe(200);
    expect(caseload.json().learnerIds).toEqual([identity.learnerId]);
    const other = await app.inject({ method: "GET", url: "/api/iep/case-manager/caseload", headers: { authorization: `Bearer ${identity.caseManager.token}` } });
    expect(other.json().learnerIds).toEqual([]);
  });

  it("re-arms: the previous run's draft is archived and the next draft open starts empty", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const { identity, teacherEmail } = await seeded();
    const teacherAuth = { authorization: `Bearer ${identity.teacher.token}` };

    const first = (await app.inject({ method: "POST", url: "/api/fixtures/iep-case-manager", headers: AUTH, payload: { learnerId: identity.learnerId, teacherEmail } })).json();
    const run1 = await app.inject({ method: "POST", url: `/api/iep/learners/${identity.learnerId}/draft`, headers: teacherAuth, payload: {} });
    expect(run1.statusCode, run1.body).toBe(201);
    const [run1Version] = await db.select().from(spedIepVersions).where(eq(spedIepVersions.planId, first.planId));
    expect(run1Version!.state).toBe("draft");

    const rearm = await app.inject({ method: "POST", url: "/api/fixtures/iep-case-manager", headers: AUTH, payload: { learnerId: identity.learnerId, teacherEmail } });
    expect(rearm.statusCode, rearm.body).toBe(201);
    const r = rearm.json();
    expect(r.planId).not.toBe(first.planId);
    expect(r.archivedPlanIds).toEqual([first.planId]);
    expect(r.supersededVersionIds).toEqual([run1Version!.id]);
    expect(r).toMatchObject({ createdPlan: true, createdMembership: true, lifecycleState: "evidence_collecting" });

    const [oldPlan] = await db.select().from(spedIepPlans).where(eq(spedIepPlans.id, first.planId));
    expect(oldPlan!.lifecycleState).toBe("archived");
    const [oldVersion] = await db.select().from(spedIepVersions).where(eq(spedIepVersions.id, run1Version!.id));
    expect(oldVersion!.state).toBe("superseded");
    const active = await db.select().from(spedTeamMemberships).where(and(eq(spedTeamMemberships.learnerId, identity.learnerId), eq(spedTeamMemberships.state, "active")));
    expect(active.map((m) => m.planId)).toEqual([r.planId]);

    const run2 = await app.inject({ method: "POST", url: `/api/iep/learners/${identity.learnerId}/draft`, headers: teacherAuth, payload: {} });
    expect(run2.statusCode, run2.body).toBe(201);
    const opened = run2.json();
    expect(opened.plan.id).toBe(r.planId);
    for (const key of ["presentLevels", "goals", "accommodations"]) expect(opened.content?.[key] ?? []).toEqual([]);
  });

  it("refuses a teacher outside the learner's tenant", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app } = stack;
    const a = await seeded();
    const b = await seeded();
    const res = await app.inject({ method: "POST", url: "/api/fixtures/iep-case-manager", headers: AUTH, payload: { learnerId: a.identity.learnerId, teacherEmail: b.teacherEmail } });
    expect(res.statusCode).toBe(422);
    expect(res.json().detail).toBe("teacher_not_in_learner_tenant");
  });
});
