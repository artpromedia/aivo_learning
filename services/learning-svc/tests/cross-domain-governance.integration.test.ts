/**
 * Cross-domain learning — governance through the REAL routes on real
 * Postgres: consent, learner/adult controls, per-item delivery evidence, and
 * the qualified-review queue that is the ONLY way a relation becomes served.
 *
 * Synthetic learners; source history SEEDED in the persisted shape (FIXTURE).
 * The relation under review is a FIXTURE placed in the base catalogue with
 * `setRelationCatalogueForTests` — it starts unreviewed and only the review
 * record recorded through the routes below can make it servable.
 *
 * Skipped without DATABASE_URL.
 */
import { randomUUID } from "node:crypto";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { TUTOR_KEY_TO_SKU } from "@aivo/billing-entitlements";
import { CROSS_DOMAIN_RELATIONS, type CrossDomainRelation } from "@aivo/pedagogy";
import type { Step } from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { setRelationCatalogueForTests } from "../src/services/content-review/cross-domain-items.js";
import {
  acquireContentReviewLock,
  type ContentReviewLockHandle,
} from "./helpers/content-review-lock.js";

const SKIP = dbSuiteSkip();
const GATE = "AIVO_FEATURE_CROSS_DOMAIN_SUPPORT";
const EXPLAINER_FLAG = "AIVO_FEATURE_LESSON_EXPLAINERS";

let app: any;
let db: any;
let closeDb: any;
let reviewLock: ContentReviewLockHandle | undefined;
const saved: Record<string, string | undefined> = {};

// T3: what this suite wrote, so `after` deletes it again and a database an
// earlier run used holds none of it. The review-queue cases also deactivate
// every reviewer another suite registered (their "nobody qualified" start);
// those are reactivated afterwards instead of being left switched off.
const RUN = randomUUID();
let seq = 0;
const createdTenants: string[] = [];
const contentKeys: string[] = [];
const reviewerTags: string[] = [];
/** Reviewer id → the FIXTURE user account its registry entry is bound to (0451). */
const reviewerUsers = new Map<string, string>();

/** Tables holding this suite's tenant-scoped rows, children before parents. */
const TENANT_TABLES = [
  "lesson_shell_events",
  "lesson_support_decisions",
  "lesson_session_summaries",
  "adaptive_explainability_events",
  "adaptive_next_action_decisions",
  "adaptive_lesson_plans",
  "adaptive_event_outbox",
  "learner_prerequisite_frontiers",
  "cross_domain_support_controls",
  "lesson_sessions",
  "consents",
  "learner_profiles",
  "brain_states",
  "subscriptions",
  "learners",
  "users",
];

async function cleanup() {
  const { sql } = await import("drizzle-orm");
  if (contentKeys.length > 0) {
    await db.execute(sql`DELETE FROM adaptive_event_outbox WHERE event_type LIKE 'content_review.%' AND payload->>'contentKey' IN ${contentKeys}`);
    await db.execute(sql`DELETE FROM content_review_assignments WHERE content_key IN ${contentKeys}`);
    await db.execute(sql`DELETE FROM learning_content_reviews WHERE content_key IN ${contentKeys}`);
  }
  for (const tag of reviewerTags) await db.execute(sql`DELETE FROM content_reviewers WHERE reviewer_id LIKE ${`%-${tag}`}`);
  const accounts = [...reviewerUsers.values()];
  if (accounts.length > 0) await db.execute(sql`DELETE FROM users WHERE id IN ${accounts}`);
  if (createdTenants.length === 0) return;
  for (const table of TENANT_TABLES) {
    await db.execute(sql`DELETE FROM ${sql.identifier(table)} WHERE tenant_id IN ${createdTenants}`);
  }
  await db.execute(sql`DELETE FROM tenants WHERE id IN ${createdTenants}`);
}

/** Deactivate every active reviewer; returns the restore step. */
async function deactivateAllReviewers(): Promise<() => Promise<void>> {
  const { contentReviewers } = await import("@aivo/db");
  const { eq, inArray } = await import("drizzle-orm");
  const was = await db.update(contentReviewers).set({ active: false }).where(eq(contentReviewers.active, true)).returning({ id: contentReviewers.id });
  const ids = was.map((r: { id: string }) => r.id);
  return async () => {
    if (ids.length > 0) await db.update(contentReviewers).set({ active: true }).where(inArray(contentReviewers.id, ids));
  };
}

async function boot() {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
}

interface Family {
  tenantId: string;
  learnerId: string;
  parentToken: string;
}

async function seedFamily(): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${RUN}-${++seq}`;
  const [t] = await db.insert(tenants).values({ name: `xg-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  createdTenants.push(t.id);
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Synthetic Parent", email: `xg-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Synthetic Learner", email: `xg-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Synthetic Learner", gradeLevel: "3" } as any)
    .returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.62 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: "3" },
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0.1, subjectThetas: { math: 0.1 } } as any);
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

async function inject(fam: Family, method: "GET" | "POST", url: string, payload?: Record<string, unknown>) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${fam.parentToken}` }, ...(payload ? { payload } : {}) });
  return { status: res.statusCode, body: res.json() };
}

async function answer(fam: Family, sessionId: string, step: Pick<Step, "id">, response: Record<string, unknown>, clientEventId: string, hintsUsed = 0) {
  return inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, { stepId: step.id, response, hintsUsed, inputMode: "tap", clientEventId });
}

async function stuck(fam: Family, sessionId: string, step: Pick<Step, "id">, clientEventId: string) {
  const r = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/event`, { eventType: "hint_requested", stepId: step.id, clientEventId });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body as { accepted: boolean; support: { kind: string; text: string } | null };
}



/** FIXTURE: a reviewed reading→science strategy relation between skills with authored lessons. */
const FIXTURE_RELATION_REVIEWED_UNUSED: CrossDomainRelation = {
  ...CROSS_DOMAIN_RELATIONS.find((r) => r.id === "XD-ELA-SCI-002")!,
  id: "FIXTURE-ELA-SCI",
  source: { skillId: "ccss.ela.3.rl.2", subject: "reading" },
  target: { skillId: "ngss.3-ls1-1", subject: "science" },
  review: {
    status: "reviewed",
    reviewer: { reviewerId: "FIXTURE-reviewer", role: "curriculum_reviewer", decidedAt: "2026-11-01T00:00:00.000Z", rubricVersion: "FIXTURE/1" },
    reviewBy: "2027-06-01",
  },
  bridge: {
    title: "Point to the proof — in science",
    learnerCue: "Let's use the point-to-the-proof steps we practised in reading.",
    modelChunks: ["In reading, the proof was a sentence in the story.", "In science, the proof is what we observed."],
  },
};

/** Synthetic consent: the canonical ledger row that authorizes runtime personalization. */
async function grantConsent(fam: Family) {
  const { consents } = await import("@aivo/db");
  await db.insert(consents).values({ tenantId: fam.tenantId, subjectId: fam.learnerId, consentType: "child_data_collection", granted: true, method: "FIXTURE", policyVersion: "FIXTURE" } as any);
}

/** FIXTURE source history: one completed Sage session in the persisted shape. */
async function seedSageSession(fam: Family, opts: { readAloud: boolean; correct: boolean; n: number }): Promise<string> {
  const { lessonSessions } = await import("@aivo/db");
  const steps = Array.from({ length: opts.n }, (_, i) => ({ id: `s${i}`, stage: "practice", kind: "mcq", prompt: "FIXTURE", hints: [] }));
  const now = new Date(Date.now() - 3600_000);
  const outcomes = steps.map((s) => ({
    stepId: s.id, kind: "mcq", stage: "practice", result: opts.correct ? "correct" : "incorrect",
    attempts: 1, hintsUsed: 0, masteryDelta: 0, starsDelta: 0, response: { choiceIndex: 0 }, isCheck: false,
    skillCode: "3.RL.2", answeredAt: now.toISOString(),
  }));
  const [row] = await db.insert(lessonSessions).values({
    tenantId: fam.tenantId, learnerId: fam.learnerId, tutorSku: TUTOR_KEY_TO_SKU.sage, subject: "reading", status: "COMPLETED",
    contentType: "LESSON", startedAt: new Date(now.getTime() - 600_000), completedAt: now, durationSeconds: 600,
    sessionData: { lessonShell: {
      tutorSlug: "sage", templateId: "FIXTURE-sage", graphSkillIds: ["ccss.ela.3.rl.2"],
      lesson: { skillCode: "3.RL.2", steps }, state: { outcomes },
      renderProfile: { readAloudAuto: opts.readAloud },
    } },
  } as any).returning();
  return row.id as string;
}

async function storedRow(sessionId: string) {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  return row as any;
}
async function outboxFor(sessionId: string) {
  const { adaptiveEventOutbox } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return (await db.select().from(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.aggregateId, sessionId))) as any[];
}
const prepare = (fam: Family, tutorSlug: string) =>
  inject(fam, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug });


/** FIXTURE relation with authored bridge copy, UNREVIEWED: only the review record can serve it. */
const UNDER_REVIEW: CrossDomainRelation = {
  ...FIXTURE_RELATION_REVIEWED_UNUSED,
  id: "FIXTURE-UNDER-REVIEW",
  review: { status: "proposed", reviewer: null, reviewBy: null },
};

async function admin() {
  const sub = randomUUID();
  return { tenantId: "", learnerId: "", parentToken: await signJWT({ sub, role: "PLATFORM_ADMIN" }) } as Family;
}
/**
 * The FIXTURE account a reviewer entry is bound to (reviewer identity,
 * migration 0451): registered by the operator, and the only caller that may
 * record that reviewer's decisions.
 */
async function reviewerAccount(reviewerId: string): Promise<string> {
  const known = reviewerUsers.get(reviewerId);
  if (known) return known;
  const { users } = await import("@aivo/db");
  const [u] = await db.insert(users).values({ role: "PLATFORM_ADMIN", name: `FIXTURE ${reviewerId}`, email: `${reviewerId}@fixture.test` } as any).returning({ id: users.id });
  reviewerUsers.set(reviewerId, u.id);
  return u.id;
}
/** The reviewer's own session, for recording their decision. */
async function asReviewer(reviewerId: string): Promise<Family> {
  return { tenantId: "", learnerId: "", parentToken: await signJWT({ sub: await reviewerAccount(reviewerId), role: "PLATFORM_ADMIN" }) } as Family;
}
async function learnerToken(fam: Family): Promise<Family> {
  return { ...fam, parentToken: await signJWT({ sub: fam.learnerId, tenantId: fam.tenantId, role: "LEARNER", learnerId: fam.learnerId }) };
}
async function seedDeliveryEvents(fam: Family, sessionId: string, stepIds: string[], state: string) {
  const { lessonShellEvents } = await import("@aivo/db");
  for (const stepId of stepIds) {
    await db.insert(lessonShellEvents).values({
      lessonSessionId: sessionId, tenantId: fam.tenantId, learnerId: fam.learnerId, tutorSlug: "sage",
      eventType: "support_delivery_reported", stepId, payload: { supportKey: "read_aloud", state, claim: true, stale: false },
      clientEventId: `FIXTURE-${randomUUID()}`,
    } as any);
  }
}
const plan = async (prep: any) => (await storedRow(prep.body.sessionId)).qualityGateResult.crossDomainPlan;

before(async () => {
  if (SKIP) return;
  reviewLock = await acquireContentReviewLock();
  for (const k of [GATE, EXPLAINER_FLAG]) saved[k] = process.env[k];
  process.env[GATE] = "true";
  delete process.env[EXPLAINER_FLAG];
  await boot();
});
after(async () => {
  if (SKIP) return;
  try {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    setRelationCatalogueForTests(null);
    await app?.close?.();
    if (db) await cleanup();
    if (db && closeDb) await closeDb(db);
  } finally {
    await reviewLock?.release();
  }
});

test("consent is required and fail-closed: no record, or a later decline, means no other-subject evidence is used", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  await seedSageSession(fam, { readAloud: false, correct: false, n: 3 });
  await seedSageSession(fam, { readAloud: true, correct: true, n: 3 });
  let p = await plan(await prepare(fam, "nova"));
  assert.deepEqual(p.permission, { permitted: false, reason: "no_consent_record" });
  assert.deepEqual(p.actions, []);
  await grantConsent(fam);
  const { consents } = await import("@aivo/db");
  await db.insert(consents).values({ tenantId: fam.tenantId, subjectId: fam.learnerId, consentType: "ai_personalization", granted: false, method: "FIXTURE" } as any);
  p = await plan(await prepare(fam, "nova"));
  assert.deepEqual(p.permission, { permitted: false, reason: "consent_declined_or_revoked" });
});

test("per-item delivery: read-aloud that was only AVAILABLE is unknown; recorded delivery decides the access facet", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  await grantConsent(fam);
  await seedSageSession(fam, { readAloud: false, correct: false, n: 3 }); // read by the learner (no read-aloud available)
  const heard = await seedSageSession(fam, { readAloud: true, correct: true, n: 3 }); // available, delivery unrecorded
  let p = await plan(await prepare(fam, "nova"));
  assert.deepEqual(p.actions, [], "oral comprehension is not assessed while delivery is unrecorded");
  await seedDeliveryEvents(fam, heard, ["s0", "s1", "s2"], "presented");
  p = await plan(await prepare(fam, "nova"));
  assert.deepEqual(p.actions.map((a: any) => [a.kind, a.supports]), [["presentation_access", ["read_aloud", "chunking"]]]);
});

test("learner/adult controls: decline a support, decline everything, role rules on withdrawal, tenant scoping", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  await grantConsent(fam);
  await seedSageSession(fam, { readAloud: false, correct: false, n: 3 });
  const heard = await seedSageSession(fam, { readAloud: true, correct: true, n: 3 });
  await seedDeliveryEvents(fam, heard, ["s0", "s1", "s2"], "used");
  const base = `/api/learning/learners/${fam.learnerId}/cross-domain`;

  const view = await inject(fam, "GET", base);
  assert.equal(view.status, 200, JSON.stringify(view.body));
  assert.equal(view.body.permitted, true);
  assert.ok(!JSON.stringify(view.body).includes("FIXTURE-sage"), "no source work in the adult view");

  const bad = await inject(fam, "POST", `${base}/controls`, { clientRequestId: "c-bad", scope: "support", target: "teleport" });
  assert.equal(bad.status, 400);
  const d1 = await inject(fam, "POST", `${base}/controls`, { clientRequestId: "c-1", scope: "support", target: "read_aloud", reason: "prefers to read" });
  assert.equal(d1.status, 201, JSON.stringify(d1.body));
  assert.equal((await inject(fam, "POST", `${base}/controls`, { clientRequestId: "c-1", scope: "support", target: "read_aloud" })).body.replayed, true);
  let p = await plan(await prepare(fam, "nova"));
  assert.deepEqual(p.actions.map((a: any) => a.supports), [["chunking"]]);

  const d2 = await inject(fam, "POST", `${base}/controls`, { clientRequestId: "c-2", scope: "all" });
  assert.equal(d2.status, 201);
  p = await plan(await prepare(fam, "nova"));
  assert.deepEqual(p.permission, { permitted: false, reason: "declined_by_learner_or_adult" });

  // The learner cannot withdraw the adult's decision, but can see it.
  const me = await learnerToken(fam);
  assert.equal((await inject(me, "GET", base)).status, 200);
  assert.equal((await inject(me, "POST", `${base}/controls/${d2.body.control.id}/revoke`, {})).status, 403);
  // The learner can make and withdraw their own.
  const mine = await inject(me, "POST", `${base}/controls`, { clientRequestId: "c-self", scope: "support", target: "chunking" });
  assert.equal(mine.status, 201, JSON.stringify(mine.body));
  assert.equal((await inject(me, "POST", `${base}/controls/${mine.body.control.id}/revoke`, {})).status, 200);

  // The adult withdraws theirs; support returns (read-aloud still declined).
  assert.equal((await inject(fam, "POST", `${base}/controls/${d2.body.control.id}/revoke`, {})).status, 200);
  p = await plan(await prepare(fam, "nova"));
  assert.equal(p.permission.permitted, true);
  assert.deepEqual(p.actions.map((a: any) => a.supports), [["chunking"]]);
  const history = (await inject(fam, "GET", base)).body.controls;
  assert.equal(history.length, 3, "history kept");

  // Another family's adult cannot read or decide for this learner.
  const stranger = await seedFamily();
  assert.equal((await inject(stranger, "GET", base)).status, 404);
  assert.equal((await inject(stranger, "POST", `${base}/controls`, { clientRequestId: "x", scope: "all" })).status, 404);
});

test("review queue: no reviewer → honest pending; register → assign → lease rules → expiry/escalation → reviews make the relation servable", { skip: SKIP }, async () => {
  // T3: the relation key is per run. A fixed key carried the previous run's
  // approving reviews, so on a reused database the relation was already
  // servable before this run reviewed it.
  const tag = randomUUID().slice(0, 8);
  const key = `FIXTURE-UNDER-REVIEW-${tag}`;
  contentKeys.push(key);
  setRelationCatalogueForTests([...CROSS_DOMAIN_RELATIONS, { ...UNDER_REVIEW, id: key }]);
  const { contentReviewAssignments } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  reviewerTags.push(tag);
  // Re-runnable on a shared test database: every other reviewer is
  // deactivated so "nobody qualified" is true at the start of this run.
  const reactivate = await deactivateAllReviewers();
  try {
    const fam = await seedFamily();
    await grantConsent(fam);
    await seedSageSession(fam, { readAloud: false, correct: true, n: 3 });
    let p = await plan(await prepare(fam, "spark"));
    assert.deepEqual(p.considered, [{ relationId: key, decision: "not_reviewed" }]);

    const op = await admin();
    const queueOf = async () => {
      const q = await inject(op, "GET", "/api/learning/content-reviews/queue?kind=cross_domain_relation");
      assert.equal(q.status, 200, JSON.stringify(q.body));
      return q.body.queue.find((i: any) => i.key === key);
    };
    let item = await queueOf();
    assert.deepEqual(item.groups.map((g: any) => g.groupId), ["source_subject_teacher", "target_subject_teacher", "access_specialist"]);
    // Honest pending: assigning with nobody qualified refuses, never guesses.
    const none = await inject(op, "POST", "/api/learning/content-reviews/assignments", { contentKind: "cross_domain_relation", contentKey: key, groupId: "access_specialist" });
    assert.equal(none.status, 409);
    assert.equal(none.body.error.code, "no_qualified_reviewer");

    const reg = async (reviewerId: string, qualifications: string[], subjectKeys: string[]) =>
      inject(op, "POST", "/api/learning/content-reviewers", { reviewerId, userId: await reviewerAccount(reviewerId), reviewerName: `FIXTURE ${reviewerId}`, qualifications, qualificationDetail: "FIXTURE qualification", subjectKeys, maxOpenAssignments: 3 });
    for (const [id, q, subj] of [
      [`read-${tag}`, ["certified_teacher"], ["reading"]],
      [`sci-${tag}`, ["certified_teacher"], ["science"]],
      [`sped-${tag}`, ["sped_specialist"], []],
      [`sped2-${tag}`, ["sped_specialist"], []],
    ] as const) assert.equal((await reg(id, [...q], [...subj])).status, 201);

    const assign = (groupId: string, reviewerId?: string) =>
      inject(op, "POST", "/api/learning/content-reviews/assignments", { contentKind: "cross_domain_relation", contentKey: key, groupId, ...(reviewerId ? { reviewerId } : {}) });
    // Subject routing: the science teacher is not eligible for the reading group.
    assert.equal((await assign("source_subject_teacher", `sci-${tag}`)).status, 409);
    const a1 = await assign("source_subject_teacher");
    assert.equal(a1.status, 201, JSON.stringify(a1.body));
    assert.equal(a1.body.assignment.reviewerId, `read-${tag}`);
    assert.equal((await assign("source_subject_teacher")).body.status, "already_assigned");

    // Expiry → back to the queue; repeated expiry → escalated.
    const a3 = await assign("access_specialist", `sped-${tag}`);
    for (let i = 0; i < 2; i++) {
      await db.update(contentReviewAssignments).set({ leaseExpiresAt: new Date(Date.now() - 60_000) }).where(and(eq(contentReviewAssignments.status, "assigned"), eq(contentReviewAssignments.contentKey, key)));
      item = await queueOf();
      if (i === 0) {
        assert.equal(item.groups.find((g: any) => g.groupId === "access_specialist").state, "unassigned");
        assert.equal((await assign("access_specialist", `sped-${tag}`)).status, 201);
        assert.equal((await assign("source_subject_teacher")).status, 201);
      }
    }
    assert.ok(a3.body.assignment);
    assert.equal(item.groups.find((g: any) => g.groupId === "access_specialist").state, "escalated");

    // Leases and reviews.
    const items = (await inject(op, "GET", "/api/learning/content-reviews/items")).body.items;
    const it = items.find((i: any) => i.kind === "cross_domain_relation" && i.key === key);
    // Each reviewer records their own decision (0451); the operator cannot.
    const review = async (reviewerId: string, qualification: string, extra: Record<string, unknown> = {}) =>
      inject(await asReviewer(reviewerId), "POST", "/api/learning/content-reviews", {
        clientRequestId: `rv-${reviewerId}-${randomUUID().slice(0, 6)}`,
        contentKind: "cross_domain_relation", contentKey: key, contentVersion: it.version, contentDigest: it.digest,
        reviewer: { id: reviewerId, qualification },
        decision: "approved", reviewedAt: new Date().toISOString(), ...extra,
      });
    const a4 = await assign("source_subject_teacher");
    assert.equal(a4.body.assignment.reviewerId, `read-${tag}`);
    const a5 = await assign("access_specialist", `sped2-${tag}`);
    assert.equal(a5.status, 201, JSON.stringify(a5.body));
    // Another qualified reviewer may not take over a held lease without an override.
    const held = await review(`sped-${tag}`, "sped_specialist");
    assert.equal(held.status, 409);
    assert.equal(held.body.error.code, "assignment_held_by_other");
    const r1 = await review(`read-${tag}`, "certified_teacher");
    assert.equal(r1.status, 201, JSON.stringify(r1.body));
    assert.ok(r1.body.assignments.completed >= 1);
    const r2 = await review(`sped-${tag}`, "sped_specialist", { overrideLease: true, overrideReason: "FIXTURE: original reviewer unavailable" });
    assert.equal(r2.status, 201);
    assert.equal(r2.body.assignments.superseded, 1);
    p = await plan(await prepare(fam, "spark"));
    assert.deepEqual(p.considered, [{ relationId: key, decision: "not_reviewed" }], "a missing group keeps it unreviewed");
    const r3 = await review(`sci-${tag}`, "certified_teacher");
    assert.equal(r3.status, 201);
    assert.equal(r3.body.review.status, "reviewed");

    const prep = await prepare(fam, "spark");
    p = await plan(prep);
    assert.deepEqual(p.considered, [{ relationId: key, decision: "applied" }]);
    const row = await storedRow(prep.body.sessionId);
    assert.ok(row.sessionData.lessonShell.lesson.steps.some((s: Step) => s.id === `xd-${key}`));

    const cov = await inject(op, "GET", "/api/learning/cross-domain/coverage");
    assert.equal(cov.status, 200);
    assert.equal(cov.body.coverage.totals.reviewed_relation, 2);
    assert.equal(cov.body.coverage.fullReady, false);
  } finally {
    setRelationCatalogueForTests(null);
    await reactivate();
  }
});

test("reviewer notifications: assigned and due-soon go to the reviewer, escalation to the operator inbox, once each; no address → nothing enqueued", { skip: SKIP }, async () => {
  const tag = randomUUID().slice(0, 8);
  const key = `FIXTURE-NOTIFY-${tag}`;
  contentKeys.push(key);
  reviewerTags.push(tag);
  setRelationCatalogueForTests([...CROSS_DOMAIN_RELATIONS, { ...UNDER_REVIEW, id: key }]);
  const { adaptiveEventOutbox, contentReviewAssignments } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const savedInbox = process.env.CONTENT_REVIEW_ESCALATION_EMAIL;
  delete process.env.CONTENT_REVIEW_ESCALATION_EMAIL;
  const reactivate = await deactivateAllReviewers();
  try {
    const op = await admin();
    const reg = async (reviewerId: string, contactEmail?: string) =>
      inject(op, "POST", "/api/learning/content-reviewers", { reviewerId, userId: await reviewerAccount(reviewerId), reviewerName: `FIXTURE ${reviewerId}`, qualifications: ["sped_specialist"], qualificationDetail: "FIXTURE qualification", subjectKeys: [], maxOpenAssignments: 3, ...(contactEmail !== undefined ? { contactEmail } : {}) });
    const bad = await reg(`bad-${tag}`, "not an address");
    assert.equal(bad.status, 400);
    assert.deepEqual(bad.body.error.fields ?? bad.body.fields, ["contactEmail"]);
    assert.equal((await reg(`mail-${tag}`, `mail-${tag}@example.test`)).status, 201);
    assert.equal((await reg(`nomail-${tag}`)).status, 201);

    const assign = (reviewerId: string) =>
      inject(op, "POST", "/api/learning/content-reviews/assignments", { contentKind: "cross_domain_relation", contentKey: key, groupId: "access_specialist", reviewerId });
    const outboxFor = (assignmentId: string) => db.select().from(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.aggregateId, assignmentId));
    const queue = async () => {
      const q = await inject(op, "GET", "/api/learning/content-reviews/queue?kind=cross_domain_relation");
      assert.equal(q.status, 200, JSON.stringify(q.body));
      return q.body;
    };

    // Assigned: one outbox row to comms-svc in the lease's transaction.
    const a1 = await assign(`mail-${tag}`);
    assert.equal(a1.status, 201, JSON.stringify(a1.body));
    let rows = await outboxFor(a1.body.assignment.id);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].eventType, "content_review.assigned");
    assert.equal(rows[0].audience, "comms-svc");
    assert.equal(rows[0].targetPath, "/api/comms/internal/content-review-event");
    assert.equal(rows[0].idempotencyKey, `content-review:${a1.body.assignment.id}:assigned`);
    assert.equal(rows[0].learnerId, null, "curriculum content: no learner on the event");
    assert.equal(rows[0].payload.to, `mail-${tag}@example.test`);
    assert.equal(rows[0].payload.contentKey, key);
    assert.equal(rows[0].payload.groupId, "access_specialist");
    assert.ok(rows[0].payload.groupLabel);

    // Due soon (a 7-day lease now inside the 48h window): once, however often the sweep runs.
    const dayMs = 86_400_000;
    await db.update(contentReviewAssignments).set({ createdAt: new Date(Date.now() - 6 * dayMs), leaseExpiresAt: new Date(Date.now() + dayMs) }).where(eq(contentReviewAssignments.id, a1.body.assignment.id));
    await queue();
    await queue();
    rows = await outboxFor(a1.body.assignment.id);
    assert.deepEqual(rows.map((r: any) => r.eventType).sort(), ["content_review.assigned", "content_review.lease_expiring"]);

    // Expiry #1, then a reviewer with no address: the lease exists, nothing is enqueued.
    await db.update(contentReviewAssignments).set({ leaseExpiresAt: new Date(Date.now() - 60_000) }).where(eq(contentReviewAssignments.id, a1.body.assignment.id));
    await queue();
    const a2 = await assign(`nomail-${tag}`);
    assert.equal(a2.status, 201, JSON.stringify(a2.body));
    assert.equal((await outboxFor(a2.body.assignment.id)).length, 0);

    // Expiry #2 → escalated; with no operator inbox it is counted unrouted, not sent.
    await db.update(contentReviewAssignments).set({ leaseExpiresAt: new Date(Date.now() - 60_000) }).where(eq(contentReviewAssignments.id, a2.body.assignment.id));
    const body = await queue();
    assert.ok(body.sweep.notifications.unrouted >= 1);
    assert.equal((await outboxFor(a2.body.assignment.id)).length, 0);
    assert.equal(body.queue.find((i: any) => i.key === key).groups.find((g: any) => g.groupId === "access_specialist").state, "escalated");

    // With the operator inbox configured, the next escalation is sent once.
    process.env.CONTENT_REVIEW_ESCALATION_EMAIL = `ops-${tag}@example.test`;
    const a3 = await assign(`mail-${tag}`);
    assert.equal(a3.status, 201, JSON.stringify(a3.body));
    await db.update(contentReviewAssignments).set({ leaseExpiresAt: new Date(Date.now() - 60_000) }).where(eq(contentReviewAssignments.id, a3.body.assignment.id));
    await queue();
    await queue();
    const esc = await db
      .select()
      .from(adaptiveEventOutbox)
      .where(and(eq(adaptiveEventOutbox.eventType, "content_review.escalated"), eq(adaptiveEventOutbox.idempotencyKey, `content-review:escalated:cross_domain_relation:${key}:v${a3.body.assignment.contentVersion}:access_specialist`)));
    assert.equal(esc.length, 1);
    assert.equal(esc[0].payload.to, `ops-${tag}@example.test`);
    assert.equal(esc[0].payload.expiredLeases, "3");
  } finally {
    if (savedInbox === undefined) delete process.env.CONTENT_REVIEW_ESCALATION_EMAIL;
    else process.env.CONTENT_REVIEW_ESCALATION_EMAIL = savedInbox;
    setRelationCatalogueForTests(null);
    await reactivate();
  }
});
