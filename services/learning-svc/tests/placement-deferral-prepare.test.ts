/**
 * Onboarding decision 5 — the REAL prepare + tutors routes against a real
 * Postgres, with assessment-svc's bank-coverage answer served by a local
 * stand-in (the coverage is simulated; the gate, the marker and the serve are
 * the production code paths).
 *
 *   1. a learner in a grade the bank CAN measure, with no baseline, still
 *      gets baseline_required — and no marker;
 *   2. a learner in a grade it cannot measure gets placement_deferred WITH a
 *      served lesson, and learners.curriculum_alignment.placement_deferral
 *      records it; a repeat prepare leaves the marker untouched;
 *   3. once the bank covers the grade the learner is asked for the baseline
 *      again (baseline_required) and the marker moves to baseline_due;
 *   4. the teach / consent gate still wins: no approved brain, no lesson,
 *      no marker; no coverage answer keeps baseline_required;
 *   5. the tutors hub mirrors the gate.
 *
 * Skipped when DATABASE_URL is unset (CI runs it in the DB-certification leg).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { signJWT } from "@aivo/security";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let app: any;
let db: any;
let closeDb: any;
let coverageServer: Server | null = null;
/** grade → the simulated bank verdict; absent grade → 503. */
const coverageByGrade = new Map<string, boolean>();
const coverageCalls: Array<{ url: string; token: string | undefined }> = [];

async function startCoverageStandIn(): Promise<string> {
  coverageServer = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://stand-in");
    coverageCalls.push({ url: req.url ?? "", token: req.headers["x-service-token"] as string | undefined });
    const grade = url.searchParams.get("grade") ?? "";
    if (url.pathname !== "/api/assessments/baseline/internal/bank-coverage" || !coverageByGrade.has(grade)) {
      res.writeHead(503, { "content-type": "application/json" }).end(JSON.stringify({ error: "unavailable" }));
      return;
    }
    const measurable = coverageByGrade.get(grade)!;
    res.writeHead(200, { "content-type": "application/json" }).end(
      JSON.stringify({
        version: "baseline-coverage/1",
        grade,
        parsedGrade: null,
        measurable,
        reason: measurable ? "measurable" : "bank_cannot_measure_grade",
        selection: "legacy",
        bank: { bankId: "baseline-core", version: measurable ? "v2.0.0" : "v1.0.0" },
        blockers: measurable ? [] : ["only 0 item(s) within 3 grade(s)"],
      }),
    );
  });
  await new Promise<void>((resolve) => coverageServer!.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(coverageServer!.address() as AddressInfo).port}`;
}

async function boot() {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  process.env.ASSESSMENT_SVC_URL = await startCoverageStandIn();
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
}

interface Family {
  tenantId: string;
  learnerId: string;
  parentToken: string;
}

/** A family with a premium plan, NO baseline, and (by default) an approved brain. */
async function seedFamily(gradeLevel: string, opts: { brain?: "approved" | "pending" | "none" } = {}): Promise<Family> {
  const { tenants, users, learners, brainStates, subscriptions } = await import("@aivo/db");
  const brain = opts.brain ?? "approved";
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `defer-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Defer Parent", email: `defer-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Defer Child", email: `defer-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Defer Child", gradeLevel } as any)
    .returning();
  if (brain !== "none") {
    await db.insert(brainStates).values({
      tenantId: t.id,
      learnerId: learner.id,
      masteryLevels: { math: 0.5 },
      functioningLevelProfile: { level: "STANDARD" },
      activeAccommodations: [],
      curriculumAlignment: { grade_band: gradeLevel },
      approvalStatus: brain === "approved" ? "approved" : "pending_parent_review",
      version: 1,
    } as any);
  }
  await db.insert(subscriptions).values({
    tenantId: t.id,
    userId: parent.id,
    plan: "premium",
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  } as any);
  const parentToken = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { tenantId: t.id, learnerId: learner.id, parentToken };
}

/** A current client: it opts into `placement_deferred` (useLessonSession does). */
async function prepare(fam: Family, body: Record<string, unknown> = {}) {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { learnerId: fam.learnerId, tutorSlug: "nova", acceptsStatuses: ["placement_deferred"], ...body },
  });
  return { status: res.statusCode, body: res.json() };
}

async function marker(learnerId: string): Promise<any> {
  const { learners } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select({ a: learners.curriculumAlignment }).from(learners).where(eq(learners.id, learnerId));
  return (row?.a as any)?.placement_deferral ?? null;
}

before(async () => {
  if (SKIP) return;
  await boot();
});
after(async () => {
  if (SKIP) return;
  await app?.close?.();
  await new Promise<void>((resolve) => (coverageServer ? coverageServer.close(() => resolve()) : resolve()));
  if (db && closeDb) await closeDb(db);
});

test("a covered grade without a baseline still gets baseline_required, and no marker", { skip: SKIP }, async () => {
  coverageByGrade.set("4", true);
  const fam = await seedFamily("4");
  coverageCalls.length = 0;
  const { status, body } = await prepare(fam);
  assert.equal(status, 200);
  assert.equal(body.status, "baseline_required", JSON.stringify(body));
  assert.equal(body.sessionId, undefined, "no lesson is served");
  assert.equal(await marker(fam.learnerId), null);
  // baseline_required because the bank SAYS it can measure grade 4 — the
  // gate asked, it did not skip the question.
  assert.ok(coverageCalls.some((c) => c.url.includes("grade=4")), "the bank's coverage was consulted");
});

test("an uncovered grade gets placement_deferred with a first lesson; the marker is durable and idempotent", { skip: SKIP }, async () => {
  coverageByGrade.set("3", false);
  const fam = await seedFamily("3");
  coverageCalls.length = 0;
  const first = await prepare(fam);
  assert.equal(first.status, 200);
  assert.equal(first.body.status, "placement_deferred", JSON.stringify(first.body).slice(0, 400));
  assert.ok(first.body.sessionId, "a lesson session is served");
  const stages = new Set(first.body.lesson.steps.map((s: any) => s.stage));
  for (const stage of ["ready", "learn", "guided", "practice", "show", "reflect"]) assert.ok(stages.has(stage), `stage ${stage}`);
  assert.equal(first.body.placementDeferral.state, "deferred");
  assert.equal(first.body.placementDeferral.enrolledGrade, "3");
  assert.equal(first.body.placementDeferral.entryLevel, "3");
  assert.equal(first.body.placementDeferral.retry, "when_bank_covers_grade");
  assert.equal(first.body.placementProbe, undefined, "a deferred lesson is not a placement probe");

  // The stand-in was asked about the grade with the service token — never about a learner.
  assert.ok(coverageCalls.length >= 1);
  assert.ok(coverageCalls.every((c) => c.url.includes("grade=3") && !c.url.includes(fam.learnerId) && Boolean(c.token)));

  const stored = await marker(fam.learnerId);
  assert.equal(stored.status, "deferred");
  assert.equal(stored.version, "placement-deferral/1");
  assert.equal(stored.reason, "bank_cannot_measure_grade");
  assert.deepEqual(stored.bank, { bankId: "baseline-core", version: "v1.0.0" });

  // Idempotent: another serve leaves the marker exactly as it was.
  const again = await prepare(fam, { startFresh: true });
  assert.equal(again.body.status, "placement_deferred");
  assert.notEqual(again.body.sessionId, first.body.sessionId);
  assert.deepEqual(await marker(fam.learnerId), stored);

  // Racing prepares: a second write of the same (status, grade) — even one
  // carrying a later deferredAt — changes no row, so the first deferral wins.
  const { writePlacementDeferralMarker } = await import("../src/services/placement-deferral.js");
  assert.equal(
    await writePlacementDeferralMarker(db, fam.learnerId, { ...stored, deferredAt: new Date(Date.now() + 60_000).toISOString() }),
    false,
  );
  assert.deepEqual(await marker(fam.learnerId), stored);

  // A build that predates the status (no acceptsStatuses) still starts the
  // lesson: `ready`, with the same deferral block — never an unknown gate.
  const legacyClient = await prepare(fam, { startFresh: true, acceptsStatuses: undefined });
  assert.equal(legacyClient.body.status, "ready");
  assert.ok(legacyClient.body.sessionId);
  assert.deepEqual(legacyClient.body.placementDeferral, first.body.placementDeferral);
  assert.deepEqual(await marker(fam.learnerId), stored);
});

test("once the bank covers the grade, the learner is asked for a baseline again", { skip: SKIP }, async () => {
  coverageByGrade.set("5", false);
  const fam = await seedFamily("5");
  assert.equal((await prepare(fam)).body.status, "placement_deferred");
  const deferred = await marker(fam.learnerId);

  coverageByGrade.set("5", true); // an adequate bank was imported
  const retried = await prepare(fam);
  assert.equal(retried.body.status, "baseline_required", JSON.stringify(retried.body).slice(0, 300));
  const due = await marker(fam.learnerId);
  assert.equal(due.status, "baseline_due");
  assert.equal(due.deferredAt, deferred.deferredAt, "the deferral history is kept");
  assert.ok(due.coverageFoundAt);
  assert.deepEqual(due.bank, { bankId: "baseline-core", version: "v2.0.0" });
});

test("the consent / teach gate still wins, and no coverage answer keeps the baseline gate", { skip: SKIP }, async () => {
  coverageByGrade.set("6", false);
  coverageCalls.length = 0;
  const pending = await seedFamily("6", { brain: "pending" });
  const p = await prepare(pending);
  assert.equal(p.body.status, "missing_brain");
  assert.equal(p.body.stateContext?.reason, "pending_parent_approval");
  assert.equal(await marker(pending.learnerId), null, "nothing is recorded behind an unapproved brain");

  const noBrain = await seedFamily("6", { brain: "none" });
  assert.equal((await prepare(noBrain)).body.status, "missing_brain");
  assert.equal(await marker(noBrain.learnerId), null);
  assert.equal(coverageCalls.length, 0, "the teach gate answers before the bank is even asked");

  // Grade "7" is unknown to the stand-in: it answers 503 → no verdict.
  const unknown = await seedFamily("7");
  assert.equal((await prepare(unknown)).body.status, "baseline_required");
  assert.equal(await marker(unknown.learnerId), null);
  assert.ok(coverageCalls.some((c) => c.url.includes("grade=7")), "asked, got no verdict, kept the gate");
});

test("the tutors hub mirrors the gate (no 'baseline required' where prepare teaches)", { skip: SKIP }, async () => {
  coverageByGrade.set("3", false);
  coverageByGrade.set("4", true);
  const deferred = await seedFamily("3");
  const covered = await seedFamily("4");
  const hub = async (fam: Family) =>
    (
      await app.inject({
        method: "GET",
        url: `/api/learning/lesson-shell/tutors?learnerId=${fam.learnerId}`,
        headers: { authorization: `Bearer ${fam.parentToken}` },
      })
    ).json();
  const d = await hub(deferred);
  assert.ok(d.readiness.nova.readinessV2.reasons.includes("placement_deferred"), JSON.stringify(d.readiness.nova));
  assert.ok(!d.readiness.nova.readinessV2.reasons.includes("baseline_required"));
  assert.notEqual(d.readiness.nova.readinessV2.state, "unavailable");
  assert.equal(await marker(deferred.learnerId), null, "the projection reads the verdict; only prepare writes the marker");

  const c = await hub(covered);
  assert.deepEqual(c.readiness.nova.readinessV2.reasons, ["baseline_required"]);
  assert.equal(c.readiness.nova.readinessV2.state, "unavailable");
});
