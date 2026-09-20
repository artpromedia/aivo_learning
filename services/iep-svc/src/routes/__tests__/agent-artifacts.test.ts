process.env.NODE_ENV = "test";

/**
 * F09 + F07-B on real Postgres. Proves the typed artifact action pipeline
 * end-to-end: a validated turn's stored content backs durable draft/task/
 * recommendation entities (transactional, idempotent, stable ids only after
 * commit); every guard (plan/version binding, content hash, staleness,
 * revoked access, staff-only recommendation) refuses BEFORE anything is
 * written; replay/reload reconstructs the same validated content; a
 * model-backed turn persists the SERVED identity ai-svc reported with the
 * requested identity kept beside it; and outage/malformed model output
 * degrades honestly, never into a fake draft.
 *
 * The model is a scripted fetch stub at the ai-svc HTTP boundary — the REAL
 * ai-client (strict zod parse), orchestrator, writer, routes and Postgres
 * run unmocked. Live-model draft quality is explicitly NOT certified here
 * (service-boundary evaluation with a real model is an external
 * prerequisite; a scripted port cannot honestly claim educational quality).
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import {
  learners,
  spedAgentDrafts,
  spedAgentTurns,
  spedIepVersions,
  spedRecommendations,
  spedTasks,
  users,
} from "@aivo/db";
import type { AgentTurnResponse, ModelTurnRequest } from "@aivo/iep-contracts";
import { setupTestStack, seedIdentity, createDraftVersion, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
let skipReason = "";
const realFetch = globalThis.fetch;

beforeAll(async () => {
  stack = await setupTestStack();
  if (!stack) skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";
}, 120_000);

afterEach(() => {
  vi.unstubAllGlobals();
  globalThis.fetch = realFetch;
});

async function openSession(app: TestStack["app"], token: string, learnerId: string, mode: string) {
  const res = await app.inject({
    method: "POST",
    url: `/api/iep/learners/${learnerId}/agent/sessions`,
    headers: { authorization: `Bearer ${token}` },
    payload: { mode },
  });
  if (res.statusCode !== 201) throw new Error(`openSession failed (${res.statusCode}): ${res.body}`);
  return res.json().id as string;
}

async function postTurn(
  app: TestStack["app"],
  token: string,
  sessionId: string,
  payload: Record<string, unknown>,
): Promise<{ status: number; body: AgentTurnResponse }> {
  const res = await app.inject({
    method: "POST",
    url: `/api/iep/agent/sessions/${sessionId}/turns`,
    headers: { authorization: `Bearer ${token}` },
    payload: { input: "Summarize current progress.", requestKey: crypto.randomUUID(), ...payload },
  });
  return { status: res.statusCode, body: res.json() as AgentTurnResponse };
}

async function postArtifact(app: TestStack["app"], token: string, sessionId: string, payload: Record<string, unknown>) {
  return app.inject({
    method: "POST",
    url: `/api/iep/agent/sessions/${sessionId}/artifacts`,
    headers: { authorization: `Bearer ${token}` },
    payload,
  });
}

/**
 * Scripted ai-svc at the HTTP boundary: reads the REAL ModelTurnRequest the
 * pipeline sent and answers with a contract-valid result whose citations
 * point at ids the tools actually returned. `mutate` lets a test serve
 * malformed output or a proposal.
 */
function stubModel(build: (req: ModelTurnRequest) => unknown): { requests: ModelTurnRequest[] } {
  const captured: ModelTurnRequest[] = [];
  const mock = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const target = String(url);
    if (!target.includes("/api/ai/iep-agent/turn")) {
      return realFetch(url as never, init as never);
    }
    const body = JSON.parse(String(init?.body)) as ModelTurnRequest;
    captured.push(body);
    const result = build(body);
    return new Response(JSON.stringify(result), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  vi.stubGlobal("fetch", mock);
  return { requests: captured };
}

function servedResult(req: ModelTurnRequest, overrides: Record<string, unknown> = {}): unknown {
  const citeId = req.evidence[0]?.id;
  return {
    action: "summarize_progress",
    answer: [
      {
        text: "Recent probe data shows a steady upward trend in independent reading fluency.",
        label: "ai_summary",
        cites: citeId ? [{ evidenceId: citeId, kind: "evidence_snapshot_item" }] : [],
        material: Boolean(citeId),
      },
    ],
    sufficiency: "Grounded in the returned evidence rows.",
    missing: [],
    conflicts: [],
    refusal: null,
    proposal: null,
    reasonCodes: ["RC-EVIDENCE-TREND"],
    model: "served-model-x",
    modelVersion: "sha256:deadbeef",
    promptVersion: "iep-agent-turn@test",
    deploymentId: "dep-42",
    hostingMode: "self_hosted",
    ...overrides,
  };
}

function proposalResult(req: ModelTurnRequest): unknown {
  const citeId = req.evidence[0]!.id;
  return servedResult(req, {
    action: "propose_patch",
    proposal: {
      title: "Raise reading fluency target",
      materiality: "minor",
      current: "Target: 62 wcpm by June",
      proposed: "Target: 70 wcpm by June",
      reasonCodes: ["RC-EVIDENCE-TREND"],
      cites: [{ evidenceId: citeId, kind: "evidence_snapshot_item" }],
      impact: "Progress reporting cadence unchanged.",
      patches: [
        {
          kind: "update_goal_target",
          goalId: crypto.randomUUID(),
          from: { targetStatement: "62 wcpm by June" },
          to: { targetStatement: "70 wcpm by June" },
        },
      ],
    },
  });
}

describe("typed draft action — deterministic turn source (no model needed)", () => {
  it("saves a draft transactionally from the STORED validated content, idempotently under concurrent identical requests, and reloads it verbatim", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    process.env.IEP_AGENT_MODEL_TURNS_ENABLED = "false";
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const versionId = await createDraftVersion(app, identity.caseManager.token, identity.planId!);
    const sessionId = await openSession(app, identity.caseManager.token, identity.learnerId, "progress_review");

    const turnKey = crypto.randomUUID();
    const turn = await postTurn(app, identity.caseManager.token, sessionId, { baseVersionId: versionId, mode: "progress_review", requestKey: turnKey });
    expect(turn.status, JSON.stringify(turn.body)).toBe(200);
    expect(turn.body.state).toBe("deterministic_fallback");
    expect(turn.body.turnId).toBeTruthy();
    expect(turn.body.contentHash).toMatch(/^[0-9a-f]{64}$/);

    const requestKey = crypto.randomUUID();
    const payload = {
      kind: "draft",
      turnId: turn.body.turnId,
      proposalHash: turn.body.contentHash,
      planId: identity.planId,
      baseVersionId: versionId,
      requestKey,
      title: "Progress summary draft",
    };
    // Concurrent identical actions: exactly one entity, both calls get its id.
    const [a, b] = await Promise.all([
      postArtifact(app, identity.caseManager.token, sessionId, payload),
      postArtifact(app, identity.caseManager.token, sessionId, payload),
    ]);
    expect([a.statusCode, b.statusCode].sort(), `${a.body} / ${b.body}`).toEqual([200, 201]);
    expect(a.json().entityId).toBe(b.json().entityId);
    expect(a.json().state).toBe("committed");
    expect(a.json().href).toContain(a.json().entityId);
    const rows = await db.select().from(spedAgentDrafts).where(eq(spedAgentDrafts.sessionId, sessionId));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.segments).toEqual(turn.body.answer);
    expect(rows[0]!.contentHash).toBe(turn.body.contentHash);
    expect(rows[0]!.baseVersionId).toBe(versionId);
    expect(rows[0]!.turnId).toBe(turn.body.turnId);

    // Retry with the SAME requestKey → same id, still one row.
    const retry = await postArtifact(app, identity.caseManager.token, sessionId, payload);
    expect(retry.statusCode).toBe(200);
    expect(retry.json().entityId).toBe(a.json().entityId);
    // Reload with a FRESH requestKey (e.g. after page refresh) → the same
    // committed entity, never a duplicate.
    const reload = await postArtifact(app, identity.caseManager.token, sessionId, { ...payload, requestKey: crypto.randomUUID() });
    expect(reload.statusCode).toBe(200);
    expect(reload.json().entityId).toBe(a.json().entityId);

    // The committed draft reads back with the exact validated segments.
    const get = await app.inject({ method: "GET", url: `/api/iep/agent/drafts/${a.json().entityId}`, headers: { authorization: `Bearer ${identity.caseManager.token}` } });
    expect(get.statusCode).toBe(200);
    expect(get.json().segments).toEqual(turn.body.answer);
    // A family caller who did not create it cannot read it.
    const guardianGet = await app.inject({ method: "GET", url: `/api/iep/agent/drafts/${a.json().entityId}`, headers: { authorization: `Bearer ${identity.guardian.token}` } });
    expect(guardianGet.statusCode).toBe(403);

    // Replaying the TURN (same turn requestKey) reconstructs the committed
    // artifact state — no truncation, artifact ids included.
    const replayed = await postTurn(app, identity.caseManager.token, sessionId, { baseVersionId: versionId, mode: "progress_review", requestKey: turnKey });
    expect(replayed.status).toBe(200);
    expect(replayed.body.answer).toEqual(turn.body.answer);
    expect(replayed.body.createdArtifacts).toEqual([{ kind: "draft", id: a.json().entityId }]);
  }, 30_000);

  it("creates a follow-up task from a turn (deduped) and refuses drafts against refused/stale-eligible states", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    process.env.IEP_AGENT_MODEL_TURNS_ENABLED = "false";
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const versionId = await createDraftVersion(app, identity.caseManager.token, identity.planId!);
    const sessionId = await openSession(app, identity.caseManager.token, identity.learnerId, "missing_evidence_review");

    const turn = await postTurn(app, identity.caseManager.token, sessionId, { baseVersionId: versionId, mode: "missing_evidence_review" });
    expect(turn.status).toBe(200);

    const k1 = crypto.randomUUID();
    const taskRes = await postArtifact(app, identity.caseManager.token, sessionId, {
      kind: "task",
      turnId: turn.body.turnId,
      planId: identity.planId,
      baseVersionId: versionId,
      requestKey: k1,
    });
    expect(taskRes.statusCode, taskRes.body).toBe(201);
    const taskId = taskRes.json().entityId as string;
    const [taskRow] = await db.select().from(spedTasks).where(eq(spedTasks.id, taskId));
    expect(taskRow!.kind).toBe("agent_followup_review");
    expect(taskRow!.dedupeKey).toBe(`agent-task:${sessionId}:${k1}`);
    expect(taskRow!.learnerId).toBe(identity.learnerId);

    // A second task action on the SAME turn returns the same entity.
    const again = await postArtifact(app, identity.caseManager.token, sessionId, {
      kind: "task",
      turnId: turn.body.turnId,
      planId: identity.planId,
      baseVersionId: versionId,
      requestKey: crypto.randomUUID(),
    });
    expect(again.statusCode).toBe(200);
    expect(again.json().entityId).toBe(taskId);
    const taskRows = await db.select().from(spedTasks).where(and(eq(spedTasks.tenantId, identity.tenantId), eq(spedTasks.kind, "agent_followup_review")));
    expect(taskRows).toHaveLength(1);
  }, 30_000);
});

describe("typed action turn binding — concurrent different-kind actions", () => {
  it("two overlapping actions of DIFFERENT kinds on one turn both land in createdArtifacts (no lost binding), and reloads return the committed ids", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    process.env.IEP_AGENT_MODEL_TURNS_ENABLED = "false";
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const versionId = await createDraftVersion(app, identity.caseManager.token, identity.planId!);
    const sessionId = await openSession(app, identity.caseManager.token, identity.learnerId, "progress_review");
    const turn = await postTurn(app, identity.caseManager.token, sessionId, { baseVersionId: versionId, mode: "progress_review" });
    expect(turn.status).toBe(200);

    // Both requests read the turn (and its pre-action createdArtifacts) at
    // request start — a stale-read overwrite would drop one binding; the
    // row-locked append must keep both.
    const common = { turnId: turn.body.turnId, planId: identity.planId, baseVersionId: versionId };
    const [draftRes, taskRes] = await Promise.all([
      postArtifact(app, identity.caseManager.token, sessionId, { ...common, kind: "draft", proposalHash: turn.body.contentHash, requestKey: crypto.randomUUID() }),
      postArtifact(app, identity.caseManager.token, sessionId, { ...common, kind: "task", requestKey: crypto.randomUUID() }),
    ]);
    expect(draftRes.statusCode, draftRes.body).toBe(201);
    expect(taskRes.statusCode, taskRes.body).toBe(201);
    const draftId = draftRes.json().entityId as string;
    const taskId = taskRes.json().entityId as string;

    const [turnRow] = await db.select().from(spedAgentTurns).where(eq(spedAgentTurns.id, turn.body.turnId!));
    const bindings = turnRow!.createdArtifacts as { kind: string; id: string }[];
    expect(bindings, JSON.stringify(bindings)).toHaveLength(2);
    expect(bindings.find((b) => b.kind === "draft")?.id).toBe(draftId);
    expect(bindings.find((b) => b.kind === "task")?.id).toBe(taskId);

    // A reload with a fresh requestKey reconstructs the SAME committed state
    // for BOTH kinds — the guarantee a lost binding would break (a re-click
    // would otherwise commit a duplicate entity under the fresh key).
    const draftReload = await postArtifact(app, identity.caseManager.token, sessionId, { ...common, kind: "draft", proposalHash: turn.body.contentHash, requestKey: crypto.randomUUID() });
    expect(draftReload.statusCode).toBe(200);
    expect(draftReload.json().entityId).toBe(draftId);
    const taskReload = await postArtifact(app, identity.caseManager.token, sessionId, { ...common, kind: "task", requestKey: crypto.randomUUID() });
    expect(taskReload.statusCode).toBe(200);
    expect(taskReload.json().entityId).toBe(taskId);
  }, 30_000);
});

describe("typed action guards — scope, binding, hash, staleness, revocation", () => {
  it("refuses wrong plan, unknown turn, wrong version, bad hash, and a family submit-recommendation", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    process.env.IEP_AGENT_MODEL_TURNS_ENABLED = "false";
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const versionId = await createDraftVersion(app, identity.caseManager.token, identity.planId!);
    const sessionId = await openSession(app, identity.caseManager.token, identity.learnerId, "progress_review");
    const turn = await postTurn(app, identity.caseManager.token, sessionId, { baseVersionId: versionId, mode: "progress_review" });

    const base = { kind: "draft", turnId: turn.body.turnId, proposalHash: turn.body.contentHash, planId: identity.planId, baseVersionId: versionId, requestKey: crypto.randomUUID() };

    const wrongPlan = await postArtifact(app, identity.caseManager.token, sessionId, { ...base, planId: crypto.randomUUID() });
    expect(wrongPlan.statusCode).toBe(400);
    expect(wrongPlan.json().code).toBe("wrong_plan");

    const unknownTurn = await postArtifact(app, identity.caseManager.token, sessionId, { ...base, turnId: crypto.randomUUID() });
    expect(unknownTurn.statusCode).toBe(404);

    const wrongVersion = await postArtifact(app, identity.caseManager.token, sessionId, { ...base, baseVersionId: crypto.randomUUID() });
    expect(wrongVersion.statusCode).toBe(400);
    expect(wrongVersion.json().code).toBe("invalid_base_version");

    const badHash = await postArtifact(app, identity.caseManager.token, sessionId, { ...base, proposalHash: "0".repeat(64) });
    expect(badHash.statusCode).toBe(409);
    expect(badHash.json().code).toBe("content_hash_mismatch");

    const noHash = await postArtifact(app, identity.caseManager.token, sessionId, { kind: "draft", turnId: turn.body.turnId, planId: identity.planId, baseVersionId: versionId, requestKey: crypto.randomUUID() });
    expect(noHash.statusCode).toBe(400);
    expect(noHash.json().code).toBe("proposal_hash_required");

    // Family caller may never reach the recommendation writer — 403 before
    // any content inspection, and no recommendation row exists after.
    const guardianSession = await openSession(app, identity.guardian.token, identity.learnerId, "learner_summary");
    const guardianTurn = await postTurn(app, identity.guardian.token, guardianSession, { baseVersionId: versionId, mode: "learner_summary" });
    expect(guardianTurn.status).toBe(200);
    const famRec = await postArtifact(app, identity.guardian.token, guardianSession, {
      kind: "recommendation",
      turnId: guardianTurn.body.turnId,
      proposalHash: guardianTurn.body.contentHash,
      planId: identity.planId,
      baseVersionId: versionId,
      requestKey: crypto.randomUUID(),
    });
    expect(famRec.statusCode).toBe(403);
    const recs = await db.select().from(spedRecommendations).where(eq(spedRecommendations.tenantId, identity.tenantId));
    expect(recs).toHaveLength(0);

    // Nothing was ever written by the refused calls.
    const drafts = await db.select().from(spedAgentDrafts).where(eq(spedAgentDrafts.tenantId, identity.tenantId));
    expect(drafts).toHaveLength(0);
  }, 30_000);

  it("conflicts with stale_base_version + activeVersionId when the plan's active version moved after the turn", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    process.env.IEP_AGENT_MODEL_TURNS_ENABLED = "false";
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const v1 = await createDraftVersion(app, identity.caseManager.token, identity.planId!);
    const sessionId = await openSession(app, identity.caseManager.token, identity.learnerId, "progress_review");
    const turn = await postTurn(app, identity.caseManager.token, sessionId, { baseVersionId: v1, mode: "progress_review" });
    expect(turn.status).toBe(200);

    const v2 = await createDraftVersion(app, identity.caseManager.token, identity.planId!);
    await db.update(spedIepVersions).set({ state: "active" }).where(eq(spedIepVersions.id, v2));

    const res = await postArtifact(app, identity.caseManager.token, sessionId, {
      kind: "draft",
      turnId: turn.body.turnId,
      proposalHash: turn.body.contentHash,
      planId: identity.planId,
      baseVersionId: v1,
      requestKey: crypto.randomUUID(),
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe("stale_base_version");
    expect(res.json().activeVersionId).toBe(v2);
    const drafts = await db.select().from(spedAgentDrafts).where(eq(spedAgentDrafts.tenantId, identity.tenantId));
    expect(drafts).toHaveLength(0);
  }, 30_000);

  it("a revoked relationship mid-session denies the typed action (F04 recheck on save)", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    process.env.IEP_AGENT_MODEL_TURNS_ENABLED = "false";
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const versionId = await createDraftVersion(app, identity.caseManager.token, identity.planId!);
    const sessionId = await openSession(app, identity.guardian.token, identity.learnerId, "learner_summary");
    const turn = await postTurn(app, identity.guardian.token, sessionId, { baseVersionId: versionId, mode: "learner_summary" });
    expect(turn.status).toBe(200);

    const [newGuardian] = await db.insert(users).values({ tenantId: identity.tenantId, name: "Replacement Guardian", role: "PARENT", email: `ng-${crypto.randomUUID()}@test.local`, emailVerified: true }).returning();
    await db.update(learners).set({ parentId: newGuardian!.id }).where(eq(learners.id, identity.learnerId));

    const res = await postArtifact(app, identity.guardian.token, sessionId, {
      kind: "draft",
      turnId: turn.body.turnId,
      proposalHash: turn.body.contentHash,
      planId: identity.planId,
      baseVersionId: versionId,
      requestKey: crypto.randomUUID(),
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toEqual({ error: "Forbidden" });
  }, 30_000);
});

describe("model-backed turns — served identity, auto-submitted recommendations, honest outage", () => {
  it("persists the SERVED identity from ai-svc with the requested identity beside it, auto-submits a validated proposal through C7's path, and replays identically", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    process.env.IEP_AGENT_MODEL_TURNS_ENABLED = "true";
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const versionId = await createDraftVersion(app, identity.caseManager.token, identity.planId!);
    const sessionId = await openSession(app, identity.caseManager.token, identity.learnerId, "amendment_drafting");
    stubModel((req) => proposalResult(req));

    const turnKey = crypto.randomUUID();
    const turn = await postTurn(app, identity.caseManager.token, sessionId, {
      input: "Draft an amendment to raise the reading fluency target.",
      baseVersionId: versionId,
      mode: "amendment_drafting",
      requestKey: turnKey,
    });
    expect(turn.status, JSON.stringify(turn.body)).toBe(200);
    expect(turn.body.state).toBe("recommendation_submitted");
    expect(turn.body.createdArtifacts).toHaveLength(1);
    expect(turn.body.createdArtifacts[0]!.kind).toBe("recommendation");

    // F07-B: the response and stored envelope carry the SERVED identity…
    expect(turn.body.envelope.model).toBe("served-model-x");
    expect(turn.body.envelope.modelVersion).toBe("sha256:deadbeef");
    expect(turn.body.envelope.deploymentId).toBe("dep-42");
    expect(turn.body.envelope.hostingMode).toBe("self_hosted");
    const [turnRow] = await db.select().from(spedAgentTurns).where(eq(spedAgentTurns.id, turn.body.turnId!));
    expect((turnRow!.envelope as { model: string }).model).toBe("served-model-x");
    // …with the REQUESTED identity stored separately, never conflated.
    const requested = turnRow!.requestedIdentity as { model: string; hostingMode: string };
    expect(requested.model).toBe(process.env.IEP_AGENT_MODEL || "unset");
    expect(requested.hostingMode).toBe("hosted");

    // The recommendation is a real row through C7's validated path.
    const recId = turn.body.createdArtifacts[0]!.id;
    const [rec] = await db.select().from(spedRecommendations).where(eq(spedRecommendations.id, recId));
    expect(rec!.origin).toBe("iep_agent");
    expect(rec!.originAgentTurnId).toBe(turn.body.turnId);
    expect(rec!.baseVersionId).toBe(versionId);
    expect(rec!.idempotencyKey).toBe(`agent:${sessionId}:${turnKey}`);
    // The recommendation ENTERS the human decision chain — it never applies
    // itself, and the plan's version state is untouched by submission.
    expect(rec!.state).toBe("open");
    const [versionRow] = await db.select().from(spedIepVersions).where(eq(spedIepVersions.id, versionId));
    expect(versionRow!.state).toBe("draft");
    // Listable via the existing recommendations read route.
    const list = await app.inject({ method: "GET", url: `/api/iep/plans/${identity.planId}/recommendations`, headers: { authorization: `Bearer ${identity.caseManager.token}` } });
    expect(list.statusCode).toBe(200);
    expect(list.json().some((r: { id: string }) => r.id === recId)).toBe(true);

    // The typed submit action on the same turn replays the SAME committed id.
    const typed = await postArtifact(app, identity.caseManager.token, sessionId, {
      kind: "recommendation",
      turnId: turn.body.turnId,
      proposalHash: turn.body.contentHash,
      planId: identity.planId,
      baseVersionId: versionId,
      requestKey: crypto.randomUUID(),
    });
    expect(typed.statusCode, typed.body).toBe(200);
    expect(typed.json().entityId).toBe(recId);

    // Turn replay (same requestKey) reconstructs the identical validated
    // content and the committed artifact — exactly one recommendation row.
    const replay = await postTurn(app, identity.caseManager.token, sessionId, {
      input: "Draft an amendment to raise the reading fluency target.",
      baseVersionId: versionId,
      mode: "amendment_drafting",
      requestKey: turnKey,
    });
    expect(replay.status).toBe(200);
    expect(replay.body.answer).toEqual(turn.body.answer);
    expect(replay.body.proposal).toEqual(turn.body.proposal);
    expect(replay.body.createdArtifacts).toEqual(turn.body.createdArtifacts);
    const recRows = await db.select().from(spedRecommendations).where(eq(spedRecommendations.tenantId, identity.tenantId));
    expect(recRows).toHaveLength(1);
  }, 30_000);

  it("a teacher-only staff caller's propose_patch turn mints NO recommendation — the writer refuses recommendation.propose and the block is recorded honestly (same capability as the typed lane)", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    process.env.IEP_AGENT_MODEL_TURNS_ENABLED = "true";
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const versionId = await createDraftVersion(app, identity.caseManager.token, identity.planId!);
    // The classroom teacher holds an ACCEPTED roster grant (staff=true) but
    // NO sped_team_memberships row — recommendation.propose is reserved to
    // case_manager/team_member (lib/iep-actions.ts), so the identical
    // proposal a case manager auto-submits must NOT commit for them.
    const sessionId = await openSession(app, identity.teacher.token, identity.learnerId, "amendment_drafting");
    stubModel((req) => proposalResult(req));

    const turn = await postTurn(app, identity.teacher.token, sessionId, {
      input: "Propose raising the reading fluency target.",
      baseVersionId: versionId,
      mode: "amendment_drafting",
    });
    expect(turn.status, JSON.stringify(turn.body)).toBe(200);
    // Honest outcome: the validated proposal renders, but no artifact was
    // committed and the state never claims a submission happened.
    expect(turn.body.state).toBe("done");
    expect(turn.body.createdArtifacts).toHaveLength(0);
    expect(turn.body.proposal).toBeTruthy();
    const recs = await db.select().from(spedRecommendations).where(eq(spedRecommendations.tenantId, identity.tenantId));
    expect(recs).toHaveLength(0);
    // The refusal is recorded as an artifact-write block verdict on the
    // stored turn — never a silent skip, never a fabricated id.
    const [turnRow] = await db.select().from(spedAgentTurns).where(eq(spedAgentTurns.id, turn.body.turnId!));
    const verdicts = turnRow!.policyVerdicts as { policy: string; verdict: string; detail?: string }[];
    const block = verdicts.find((v) => v.policy === "artifact-write");
    expect(block, JSON.stringify(verdicts)).toBeDefined();
    expect(block!.verdict).toBe("block");
    expect(block!.detail).toContain("recommendation.propose");

    // The typed lane refuses the SAME caller the same way — 403, no row.
    const typed = await postArtifact(app, identity.teacher.token, sessionId, {
      kind: "recommendation",
      turnId: turn.body.turnId,
      proposalHash: turn.body.contentHash,
      planId: identity.planId,
      baseVersionId: versionId,
      requestKey: crypto.randomUUID(),
    });
    expect(typed.statusCode, typed.body).toBe(403);
    expect(typed.json().code).toBe("IEP_CAPABILITY_REQUIRED");
    const recsAfter = await db.select().from(spedRecommendations).where(eq(spedRecommendations.tenantId, identity.tenantId));
    expect(recsAfter).toHaveLength(0);
  }, 30_000);

  it("staff drafting turns carry the cross-domain evidence readers (F08) — receipted, never denied for staff; malformed model output degrades honestly", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    process.env.IEP_AGENT_MODEL_TURNS_ENABLED = "true";
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const versionId = await createDraftVersion(app, identity.caseManager.token, identity.planId!);

    // Substantive present-levels content on the draft version, via the real route.
    const pl = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/present-levels`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { area: "reading", narrative: "Reads 62 wcpm independently as of 2026-09-01; comprehension at grade band with sentence starters." },
    });
    expect(pl.statusCode, pl.body).toBe(201);

    // …and a goal whose baseline the drafting bundle must carry: a CHANGED
    // baseline changes the evidence the model drafts from (the scripted
    // boundary proves the data path; judging the resulting goal quality
    // needs the live-model evaluation named in the release notes).
    const goalRes = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/goals`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: {
        statement: "Given a grade-level passage, learner reads aloud with increasing fluency.",
        domain: "reading",
        baselineStatement: "45 wcpm median across three fall probes",
        targetStatement: "70 wcpm by June",
      },
    });
    expect(goalRes.statusCode, goalRes.body).toBe(201);

    const sessionId = await openSession(app, identity.caseManager.token, identity.learnerId, "iep_section_drafting");
    const { requests } = stubModel((req) => servedResult(req));
    const turn = await postTurn(app, identity.caseManager.token, sessionId, {
      input: "Draft the reading present-levels section.",
      baseVersionId: versionId,
      mode: "iep_section_drafting",
    });
    expect(turn.status).toBe(200);
    expect(turn.body.state).toBe("done");

    // The evidence bundle the model received carries SUBSTANTIVE dated
    // excerpts (present-levels narrative, goal baseline/target), not just
    // version metadata…
    const evidence = requests[0]!.evidence;
    const plItem = evidence.find((e) => e.kind === "present_level");
    expect(plItem, JSON.stringify(evidence)).toBeDefined();
    expect(plItem!.content).toContain("62 wcpm");
    expect(plItem!.content).toContain("2026-09-01");
    const goalItem = evidence.find((e) => e.kind === "iep_goal");
    expect(goalItem).toBeDefined();
    expect(goalItem!.content).toContain("baseline: 45 wcpm median across three fall probes");
    expect(goalItem!.content).toContain("target: 70 wcpm by June");
    // …and the staff plan attempted every wired cross-domain reader, each
    // receipted ok/empty — never denied for a staff caller.
    const receiptTools = turn.body.toolReceipts.map((r) => r.tool);
    for (const tool of ["read_assessments", "read_parent_input", "read_team_observations", "read_classroom_evidence", "read_curriculum_objectives", "read_brain_profile"]) {
      expect(receiptTools).toContain(tool);
    }
    expect(turn.body.toolReceipts.every((r) => r.status !== "denied")).toBe(true);

    // Malformed model output (identity missing) on a DRAFTING mode: the
    // strict client refuses it and the mode reports model_unavailable —
    // never a fake draft, and the envelope keeps the requested identity.
    stubModel(() => ({ totally: "not-a-model-turn-result" }));
    const malformed = await postTurn(app, identity.caseManager.token, sessionId, {
      input: "Draft the reading present-levels section again.",
      baseVersionId: versionId,
      mode: "iep_section_drafting",
    });
    expect(malformed.status).toBe(200);
    expect(malformed.body.state).toBe("model_unavailable");
    expect(malformed.body.deterministicFallback).toBe(false);
    expect(malformed.body.answer[0]!.text).toContain("unavailable");
    expect(malformed.body.envelope.model).toBe(process.env.IEP_AGENT_MODEL || "unset");
    expect(malformed.body.createdArtifacts).toHaveLength(0);
    const [row] = await db.select().from(spedAgentTurns).where(eq(spedAgentTurns.id, malformed.body.turnId!));
    expect(row!.requestedIdentity).toBeNull();
  }, 30_000);

  it("a family learner_summary turn stays on all-audience tools even though the shared mode plan gained staff readers (F04 under F08)", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    process.env.IEP_AGENT_MODEL_TURNS_ENABLED = "false";
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const versionId = await createDraftVersion(app, identity.caseManager.token, identity.planId!);
    const sessionId = await openSession(app, identity.guardian.token, identity.learnerId, "learner_summary");
    const turn = await postTurn(app, identity.guardian.token, sessionId, { baseVersionId: versionId, mode: "learner_summary" });
    expect(turn.status).toBe(200);
    // No denied receipts (staff tools were filtered, not attempted), and
    // family-safe readers like read_parent_input ARE attempted.
    expect(turn.body.toolReceipts.some((r) => r.status === "denied")).toBe(false);
    expect(turn.body.toolReceipts.map((r) => r.tool)).toContain("read_parent_input");
  }, 30_000);
});
