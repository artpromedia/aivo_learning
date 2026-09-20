process.env.NODE_ENV = "test";
// Force the deterministic (non-model) turn path — no ai-svc, no fetch mock:
// the scope-binding under test sits entirely in front of the model call.
process.env.IEP_AGENT_MODEL_TURNS_ENABLED = "false";

/**
 * F04 — agent session/turn plan-scope binding on real Postgres. Proves: a
 * supplied planId must be the AUTHORIZED learner's own plan (foreign,
 * cross-tenant and unknown ids all get the byte-identical `no_plan`
 * response); `baseVersionId` must be a version of the session's plan; EVERY
 * turn — replays of stored request keys included — reauthorizes the caller
 * against the learner, so a revoked guardian or an expired roster
 * membership makes the session unusable; a changed verified role gets a
 * distinct `audience_changed` conflict instead of silently reusing the
 * stale session audience; and a foreign tenant cannot probe session ids.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import {
  auditEvents,
  learners,
  spedAgentSessions,
  spedAgentTurns,
  spedIepPlans,
  spedTeamMemberships,
  users,
} from "@aivo/db";
import { signJWT } from "@aivo/security";
import { TOOL_REGISTRY } from "../../domain/agent/tools.js";
import { setupTestStack, seedIdentity, createDraftVersion, type SeededIdentity, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
let skipReason = "";

beforeAll(async () => {
  stack = await setupTestStack();
  if (!stack) skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";
}, 120_000);

async function openSession(app: TestStack["app"], token: string, learnerId: string, mode: string, planId?: string) {
  return app.inject({
    method: "POST",
    url: `/api/iep/learners/${learnerId}/agent/sessions`,
    headers: { authorization: `Bearer ${token}` },
    payload: { mode, ...(planId ? { planId } : {}) },
  });
}

async function postTurn(app: TestStack["app"], token: string, sessionId: string, payload: Record<string, unknown>) {
  return app.inject({
    method: "POST",
    url: `/api/iep/agent/sessions/${sessionId}/turns`,
    headers: { authorization: `Bearer ${token}` },
    payload: { input: "How is progress?", requestKey: crypto.randomUUID(), mode: "progress_review", ...payload },
  });
}

/** A SECOND learner in the SAME tenant with their own plan head — the sibling fixture. */
async function seedSiblingPlan(db: TestStack["db"], identity: SeededIdentity): Promise<{ learnerId: string; planId: string }> {
  const [siblingUser] = await db.insert(users).values({ tenantId: identity.tenantId, name: "Sibling Learner (user)", role: "LEARNER", email: `sibling-${crypto.randomUUID()}@test.local`, emailVerified: true }).returning();
  const [siblingGuardian] = await db.insert(users).values({ tenantId: identity.tenantId, name: "Sibling Guardian", role: "PARENT", email: `sibling-guardian-${crypto.randomUUID()}@test.local`, emailVerified: true }).returning();
  const [sibling] = await db
    .insert(learners)
    .values({ tenantId: identity.tenantId, userId: siblingUser!.id, parentId: siblingGuardian!.id, name: "Sibling Learner", gradeLevel: "3", schoolId: identity.schoolId })
    .returning();
  const [plan] = await db
    .insert(spedIepPlans)
    .values({
      tenantId: identity.tenantId,
      districtId: identity.tenantId,
      schoolId: identity.schoolId,
      learnerId: sibling!.id,
      lifecycleState: "evidence_collecting",
      createdBy: identity.schoolAdmin.id,
      source: "human_entry",
    })
    .returning();
  return { learnerId: sibling!.id, planId: plan!.id };
}

describe("agent session create — plan-scope binding", () => {
  it("denies a sibling's, a cross-tenant, and an unknown planId with the byte-identical no_plan response; accepts the learner's own plan", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const sibling = await seedSiblingPlan(db, identity);
    const foreign = await seedIdentity(db);

    const siblingRes = await openSession(app, identity.caseManager.token, identity.learnerId, "progress_review", sibling.planId);
    const crossTenantRes = await openSession(app, identity.caseManager.token, identity.learnerId, "progress_review", foreign.planId!);
    const unknownRes = await openSession(app, identity.caseManager.token, identity.learnerId, "progress_review", crypto.randomUUID());
    for (const res of [siblingRes, crossTenantRes, unknownRes]) {
      expect(res.statusCode, res.body).toBe(404);
      expect(res.json().code).toBe("no_plan");
    }
    // No existence oracle: foreign-but-real and absent ids are indistinguishable.
    expect(crossTenantRes.json()).toEqual(unknownRes.json());
    expect(siblingRes.json()).toEqual(unknownRes.json());

    const rows = await db.select().from(spedAgentSessions).where(eq(spedAgentSessions.tenantId, identity.tenantId));
    expect(rows.length).toBe(0);

    const explicit = await openSession(app, identity.caseManager.token, identity.learnerId, "progress_review", identity.planId!);
    expect(explicit.statusCode, explicit.body).toBe(201);
    expect(explicit.json().planId).toBe(identity.planId);
    const defaulted = await openSession(app, identity.caseManager.token, identity.learnerId, "progress_review");
    expect(defaulted.statusCode, defaulted.body).toBe(201);
    expect(defaulted.json().planId).toBe(identity.planId);
  }, 30_000);
});

describe("agent turns — base-version binding", () => {
  it("denies a foreign tenant's version id and an unknown id (invalid_base_version) and stores no turn; accepts the plan's own version", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const foreign = await seedIdentity(db);
    const ownVersionId = await createDraftVersion(app, identity.caseManager.token, identity.planId!);
    const foreignVersionId = await createDraftVersion(app, foreign.caseManager.token, foreign.planId!);

    const opened = await openSession(app, identity.caseManager.token, identity.learnerId, "progress_review");
    expect(opened.statusCode, opened.body).toBe(201);
    const sessionId = opened.json().id as string;

    const foreignRes = await postTurn(app, identity.caseManager.token, sessionId, { baseVersionId: foreignVersionId });
    const unknownRes = await postTurn(app, identity.caseManager.token, sessionId, { baseVersionId: crypto.randomUUID() });
    for (const res of [foreignRes, unknownRes]) {
      expect(res.statusCode, res.body).toBe(400);
      expect(res.json().code).toBe("invalid_base_version");
    }
    const turns = await db.select().from(spedAgentTurns).where(eq(spedAgentTurns.sessionId, sessionId));
    expect(turns.length).toBe(0);

    const ok = await postTurn(app, identity.caseManager.token, sessionId, { baseVersionId: ownVersionId });
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json().state).toBe("deterministic_fallback");
    expect(ok.json().deterministicFallback).toBe(true);
    expect(ok.json().envelope.learnerId).toBe(identity.learnerId);
    expect(ok.json().envelope.tenantId).toBe(identity.tenantId);
    expect(ok.json().envelope.baseVersionId).toBe(ownVersionId);
    // The stored record carries the same binding.
    const [turn] = await db.select().from(spedAgentTurns).where(eq(spedAgentTurns.sessionId, sessionId));
    expect(turn!.learnerId).toBe(identity.learnerId);
  }, 30_000);

  it("rejects a turn whose mode differs from the session's mode", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const versionId = await createDraftVersion(app, identity.caseManager.token, identity.planId!);
    const opened = await openSession(app, identity.caseManager.token, identity.learnerId, "progress_review");
    const res = await postTurn(app, identity.caseManager.token, opened.json().id, { baseVersionId: versionId, mode: "learner_summary" });
    expect(res.statusCode, res.body).toBe(409);
    expect(res.json().code).toBe("mode_mismatch");
  }, 30_000);
});

describe("agent turns — per-turn reauthorization", () => {
  it("a revoked guardian is denied on new turns AND on replays of stored request keys; family turns never ran staff tools", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const versionId = await createDraftVersion(app, identity.caseManager.token, identity.planId!);

    const opened = await openSession(app, identity.guardian.token, identity.learnerId, "learner_summary");
    expect(opened.statusCode, opened.body).toBe(201);
    expect(opened.json().audience).toBe("parent_guardian");
    const sessionId = opened.json().id as string;

    const requestKey = crypto.randomUUID();
    const first = await postTurn(app, identity.guardian.token, sessionId, { baseVersionId: versionId, mode: "learner_summary", requestKey });
    expect(first.statusCode, first.body).toBe(200);
    expect(first.json().envelope.audience).toBe("parent_guardian");
    // Family audience: every receipted tool is an all-audience tool — no
    // staff-scoped read executed for a family caller.
    const receipts = first.json().toolReceipts as { tool: keyof typeof TOOL_REGISTRY; status: string }[];
    expect(receipts.length).toBeGreaterThan(0);
    for (const r of receipts) expect(TOOL_REGISTRY[r.tool].audiences).toBe("all");

    // Revoke the guardianship (learners.parentId reassigned to another user).
    const [learner] = await db.select().from(learners).where(eq(learners.id, identity.learnerId));
    const [newGuardian] = await db.insert(users).values({ tenantId: identity.tenantId, name: "Replacement Guardian", role: "PARENT", email: `new-guardian-${crypto.randomUUID()}@test.local`, emailVerified: true }).returning();
    await db.update(learners).set({ parentId: newGuardian!.id }).where(eq(learners.id, identity.learnerId));

    const fresh = await postTurn(app, identity.guardian.token, sessionId, { baseVersionId: versionId, mode: "learner_summary" });
    expect(fresh.statusCode).toBe(403);
    expect(fresh.json()).toEqual({ error: "Forbidden" });
    // Replaying an already-stored request key is not an escape hatch.
    const replayed = await postTurn(app, identity.guardian.token, sessionId, { baseVersionId: versionId, mode: "learner_summary", requestKey });
    expect(replayed.statusCode).toBe(403);
    const turns = await db.select().from(spedAgentTurns).where(eq(spedAgentTurns.sessionId, sessionId));
    expect(turns.length).toBe(1);
    // The denial is audited (reason in details, none in the response body).
    const denials = await db.select().from(auditEvents).where(and(eq(auditEvents.tenantId, identity.tenantId), eq(auditEvents.eventType, "IEP_ACCESS_DENIED")));
    expect(denials.some((d) => (d.details as Record<string, unknown>).route === "createIepAgentTurn")).toBe(true);

    // Restoring the relationship restores the session — the block was
    // reauthorization, not session corruption.
    await db.update(learners).set({ parentId: learner!.parentId }).where(eq(learners.id, identity.learnerId));
    const restored = await postTurn(app, identity.guardian.token, sessionId, { baseVersionId: versionId, mode: "learner_summary", requestKey });
    expect(restored.statusCode, restored.body).toBe(200);
  }, 30_000);

  it("a membership-only staffer loses the session when the roster row expires (expiry evaluated live)", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const versionId = await createDraftVersion(app, identity.caseManager.token, identity.planId!);

    // A team member whose ONLY relationship is the sped_team_memberships row.
    const [memberUser] = await db.insert(users).values({ tenantId: identity.tenantId, name: "Roster-only Member", role: "TEACHER", email: `member-${crypto.randomUUID()}@test.local`, emailVerified: true, schoolId: identity.schoolId }).returning();
    await db.insert(spedTeamMemberships).values({
      tenantId: identity.tenantId,
      districtId: identity.tenantId,
      schoolId: identity.schoolId,
      learnerId: identity.learnerId,
      planId: identity.planId!,
      personId: memberUser!.id,
      role: "team_member",
      relationshipBasis: "assigned_by:school_admin (test fixture)",
      effectiveAt: new Date(),
      state: "active",
      createdBy: identity.schoolAdmin.id,
      source: "human_entry",
    });
    const memberToken = await signJWT({ sub: memberUser!.id, tenantId: identity.tenantId, role: "TEACHER" }, "30m");

    const opened = await openSession(app, memberToken, identity.learnerId, "progress_review");
    expect(opened.statusCode, opened.body).toBe(201);
    const sessionId = opened.json().id as string;
    const first = await postTurn(app, memberToken, sessionId, { baseVersionId: versionId });
    expect(first.statusCode, first.body).toBe(200);

    await db
      .update(spedTeamMemberships)
      .set({ expiresAt: new Date(Date.now() - 1_000) })
      .where(and(eq(spedTeamMemberships.tenantId, identity.tenantId), eq(spedTeamMemberships.personId, memberUser!.id)));

    const expired = await postTurn(app, memberToken, sessionId, { baseVersionId: versionId });
    expect(expired.statusCode).toBe(403);
    expect(expired.json()).toEqual({ error: "Forbidden" });
  }, 30_000);

  it("a changed verified role conflicts with the stored audience (audience_changed), never silently reusing it", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const versionId = await createDraftVersion(app, identity.caseManager.token, identity.planId!);
    const opened = await openSession(app, identity.caseManager.token, identity.learnerId, "progress_review");
    expect(opened.statusCode, opened.body).toBe(201);

    // Same person, different verified role → different derived audience.
    const changedRoleToken = await signJWT({ sub: identity.caseManager.id, tenantId: identity.tenantId, role: "SPEECH_LANGUAGE_PATHOLOGIST" }, "30m");
    const res = await postTurn(app, changedRoleToken, opened.json().id, { baseVersionId: versionId });
    expect(res.statusCode, res.body).toBe(409);
    expect(res.json().code).toBe("audience_changed");
  }, 30_000);
});

describe("agent sessions — cross-tenant and cross-caller probes", () => {
  it("a foreign tenant's caller cannot read or drive a session id; a same-tenant non-creator cannot run turns", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const foreign = await seedIdentity(db);
    const versionId = await createDraftVersion(app, identity.caseManager.token, identity.planId!);
    const opened = await openSession(app, identity.caseManager.token, identity.learnerId, "progress_review");
    const sessionId = opened.json().id as string;

    const get = await app.inject({ method: "GET", url: `/api/iep/agent/sessions/${sessionId}`, headers: { authorization: `Bearer ${foreign.caseManager.token}` } });
    expect(get.statusCode).toBe(404);
    const turn = await postTurn(app, foreign.caseManager.token, sessionId, { baseVersionId: versionId });
    expect(turn.statusCode).toBe(404);

    const nonCreator = await postTurn(app, identity.teacher.token, sessionId, { baseVersionId: versionId });
    expect(nonCreator.statusCode).toBe(403);
  }, 30_000);
});
