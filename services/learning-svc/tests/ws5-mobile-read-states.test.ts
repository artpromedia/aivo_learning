/**
 * Redesign addendum C1/C8 (WS5 mobile) — learning-svc read states, real Postgres.
 *
 *   - mastery-evidence: `evidence` is always an array with `state` + `reason`
 *     (`no_evidence_recorded` | `no_match_for_filter`), `readAt`/`sourceAsOf`;
 *     an unrelated caller gets a typed 404; a failed read is a typed 503.
 *   - portfolio entries: confirmed-empty `state: "empty"`; a failed read is a
 *     typed 503, never a 500 the client maps to null.
 *   - project capabilities: `state` + `readAt`; a failed review overlay is 503.
 *   - mission: additive `nextAction.step` / `nextAction.minutes`, `sources`,
 *     `degraded`, `readAt`; a failed source is named, not hidden.
 *
 * Fixture payloads printed with WS5_FIXTURES=1 feed docs/redesign/addendum/ws5-mobile.md.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let app: any;
let brokenApp: any;
let db: any;
let closeDb: any;
const fx = (label: string, body: unknown) => {
  if (process.env.WS5_FIXTURES === "1") console.log(`WS5_FIXTURE ${label} ${JSON.stringify(body)}`);
};

/** A db handle whose reads of the named tables throw, as during an outage of that read. */
function failingOn(real: any, tables: unknown[]): any {
  const wrapBuilder = (builder: any) =>
    new Proxy(builder, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver);
        if (prop === "from") {
          return (table: unknown, ...rest: unknown[]) => {
            if (tables.includes(table)) throw new Error("simulated read outage");
            return value.call(target, table, ...rest);
          };
        }
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  return new Proxy(real, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (prop === "select" || prop === "selectDistinct") return (...args: unknown[]) => wrapBuilder(value.apply(target, args));
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

async function buildTestApp(handle: any) {
  const Fastify = (await import("fastify")).default;
  const { registerAuthHook } = await import("../src/lib/tenant.js");
  const { registerAdaptiveRoutes } = await import("../src/routes/adaptive.js");
  const { registerMissionRoutes } = await import("../src/routes/mission.js");
  const { registerProjectRoutes } = await import("../src/routes/projects.js");
  const { registerPortfolioRoutes } = await import("../src/routes/portfolio.js");
  const a = Fastify({ logger: false });
  registerAuthHook(a);
  registerAdaptiveRoutes(a, handle);
  registerMissionRoutes(a, handle);
  registerProjectRoutes(a, handle);
  registerPortfolioRoutes(a, handle);
  await a.ready();
  return a;
}

interface Fam {
  tenantId: string;
  learnerId: string;
  parentToken: string;
  strangerToken: string;
}

async function seed(): Promise<Fam> {
  const { signJWT } = await import("@aivo/security");
  const { tenants, users, learners } = await import("@aivo/db");
  const stamp = randomUUID().slice(0, 8);
  const [t] = await db.insert(tenants).values({ name: `ws5-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "WS5 Parent", email: `ws5-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [stranger] = await db.insert(users).values({ tenantId: t.id, name: "WS5 Stranger", email: `ws5-s-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "WS5 Kid", email: `ws5-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "WS5 Kid", gradeLevel: "3" } as any).returning();
  return {
    tenantId: t.id,
    learnerId: learner.id,
    parentToken: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }),
    strangerToken: await signJWT({ sub: stranger.id, tenantId: t.id, role: "PARENT" }),
  };
}

async function get(a: any, url: string, token: string) {
  const res = await a.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });
  return { status: res.statusCode, body: res.json(), headers: res.headers };
}

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  app = await buildTestApp(db);
  brokenApp = await buildTestApp(
    failingOn(db, [dbmod.adaptiveMasteryEvidence, dbmod.learnerPortfolioEntries, dbmod.learningContentReviews, dbmod.teacherLessonAssignments]),
  );
});

after(async () => {
  if (SKIP) return;
  await app?.close();
  await brokenApp?.close();
  await closeDb?.();
});

test("mission next-action detail is pure and never invents minutes", async () => {
  const { missionNextActionDetail } = await import("../src/routes/mission.js");
  const base = {
    kind: "continue", lessonId: null, tutorSlug: "nova", title: "Fractions", currentStepIndex: 2, totalSteps: 5,
    estimatedMinutesRemaining: null, lastActivityAt: null, resumeSessionId: "s", nextExpectedAction: "resume_step",
    offlineAvailability: "unknown", dueAt: null, dueSource: null, recommendationReasonCode: null, whyKey: "resumeSaved", whyParams: null,
  } as any;
  assert.deepEqual(missionNextActionDetail(base), {
    action: "resume_step",
    step: { number: 3, total: 5, remaining: 3 },
    minutes: { state: "not_declared", reason: "lesson_declares_no_timing" },
  });
  assert.deepEqual(missionNextActionDetail({ ...base, estimatedMinutesRemaining: 7 }).minutes, { state: "declared", remaining: 7 });
  const start = missionNextActionDetail({ ...base, kind: "chooseTutor", currentStepIndex: null, totalSteps: null, nextExpectedAction: "choose_tutor" });
  assert.equal(start.step, null);
  assert.deepEqual(start.minutes, { state: "not_declared", reason: "no_lesson_in_progress" });
  // A step index past the end is not a step.
  assert.equal(missionNextActionDetail({ ...base, currentStepIndex: 5 }).step, null);
});

test("mastery-evidence: typed empty states, sourceAsOf, typed 404 and 503", { skip: SKIP }, async () => {
  const fam = await seed();
  const url = `/api/learning/learners/${fam.learnerId}/mastery-evidence`;

  const none = await get(app, url, fam.parentToken);
  assert.equal(none.status, 200);
  assert.deepEqual(none.body.evidence, []);
  assert.equal(none.body.state, "empty");
  assert.equal(none.body.reason, "no_evidence_recorded");
  assert.equal(none.body.sourceAsOf, null);
  assert.ok(Date.parse(none.body.readAt));
  fx("mastery-evidence.empty", none.body);

  const { adaptiveMasteryEvidence } = await import("@aivo/db");
  const at = new Date(Date.now() - 60_000);
  await db.insert(adaptiveMasteryEvidence).values({
    tenantId: fam.tenantId, learnerId: fam.learnerId, lessonSessionId: randomUUID(), subjectKey: "math", skillId: "math.ws5",
    standardCode: "AIVO.MATH.3.NF.2", targetGrade: "3", supportLevel: 1, attempted: 4, correct: 3, outcome: "emerging", createdAt: at,
  } as any);

  const ok = await get(app, url, fam.parentToken);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.state, "ok");
  assert.equal(ok.body.reason, null);
  assert.equal(ok.body.evidence.length, 1);
  assert.equal(ok.body.sourceAsOf, at.toISOString());
  assert.equal(ok.headers["cache-control"], "private, no-store");
  fx("mastery-evidence.ok", ok.body);

  const filtered = await get(app, `${url}?subject=reading`, fam.parentToken);
  assert.equal(filtered.body.state, "empty");
  assert.equal(filtered.body.reason, "no_match_for_filter");

  const denied = await get(app, url, fam.strangerToken);
  assert.equal(denied.status, 404);
  assert.equal(denied.body.code, "learner_not_found");

  const down = await get(brokenApp, url, fam.parentToken);
  assert.equal(down.status, 503);
  assert.equal(down.body.code, "temporarily_unavailable");
  assert.equal(down.body.retryable, true);
  fx("mastery-evidence.503", down.body);
});

test("portfolio entries: confirmed empty is state:empty; a failed read is a typed 503", { skip: SKIP }, async () => {
  const fam = await seed();
  const url = `/api/learning/learners/${fam.learnerId}/portfolio/entries`;
  const empty = await get(app, url, fam.parentToken);
  assert.equal(empty.status, 200, JSON.stringify(empty.body));
  assert.deepEqual(empty.body.entries, []);
  assert.equal(empty.body.state, "empty");
  assert.ok(Date.parse(empty.body.readAt));
  fx("portfolio-entries.empty", empty.body);

  const denied = await get(app, url, fam.strangerToken);
  assert.equal(denied.status, 403);
  assert.equal(denied.body.error.code, "relationship_required");

  const down = await get(brokenApp, url, fam.parentToken);
  assert.equal(down.status, 503);
  assert.equal(down.body.error.code, "temporarily_unavailable");
  assert.equal(down.body.error.retryable, true);
  fx("portfolio-entries.503", down.body);
});

test("project capabilities: state + readAt; a failed review overlay is a typed 503", { skip: SKIP }, async () => {
  const fam = await seed();
  const ok = await get(app, "/api/learning/projects/capabilities", fam.parentToken);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.state, ok.body.templates.length > 0 ? "ok" : "empty");
  assert.ok(Array.isArray(ok.body.templates));
  assert.ok(Date.parse(ok.body.readAt));
  fx("project-capabilities.ok", { ...ok.body, templates: ok.body.templates.slice(0, 1), cells: ok.body.cells.slice(0, 1), rubrics: ok.body.rubrics.slice(0, 1) });

  const down = await get(brokenApp, "/api/learning/projects/capabilities", fam.parentToken);
  assert.equal(down.status, 503);
  assert.equal(down.body.error.code, "temporarily_unavailable");
  fx("project-capabilities.503", down.body);
});

test("mission: nextAction, sources and degraded are additive and truthful", { skip: SKIP }, async () => {
  const fam = await seed();
  const url = `/api/learning/learners/${fam.learnerId}/mission`;
  const ok = await get(app, url, fam.parentToken);
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.ok(ok.body.mission, "the frozen `mission` object is still there");
  assert.equal(ok.body.nextAction.action, ok.body.mission.nextExpectedAction);
  assert.equal(ok.body.nextAction.step, null);
  assert.deepEqual(ok.body.nextAction.minutes, { state: "not_declared", reason: "no_lesson_in_progress" });
  assert.deepEqual(ok.body.sources, { resume: "ok", teacherAssignments: "ok", classwork: "ok", decision: "ok" });
  assert.equal(ok.body.degraded, false);
  fx("mission.ok", ok.body);

  const degraded = await get(brokenApp, url, fam.parentToken);
  assert.equal(degraded.status, 200);
  assert.equal(degraded.body.sources.teacherAssignments, "unavailable");
  assert.equal(degraded.body.degraded, true);
  fx("mission.degraded", degraded.body);
});
