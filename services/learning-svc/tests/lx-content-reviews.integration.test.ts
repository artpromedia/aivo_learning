/**
 * Qualified human content review (master prompt §9) through the REAL app
 * and Postgres: a review recorded against an item's exact digest is applied
 * automatically (capability matrix, rubric evidence qualification,
 * co-learning follow-up, generic cue policy); a changed digest, a service
 * token or a non-admin can never record one; every required reviewer group
 * must approve and a later "changes requested" returns the item to draft.
 * Since migration 0451 each reviewer is a synthetic test ACCOUNT bound to its
 * registry entry and records its own decision (helpers/content-reviewers.ts).
 * The review table is global, so this suite clears it before and after
 * (test DB only): other suites assert that shipped content is still draft.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import {
  acquireContentReviewLock,
  type ContentReviewLockHandle,
} from "./helpers/content-review-lock.js";
import { createReviewerAccount, type ReviewerAccount } from "./helpers/content-reviewers.js";

const SKIP = dbSuiteSkip();
process.env.AIVO_FEATURE_LEARNER_PROJECTS_PORTFOLIO = "true";

let app: any;
let db: any;
let s: any;
let d: any;
let signJWT: any;
let admin = "";
let adminUserId = "";
let adminTenantId = "";
let reviewLock: ContentReviewLockHandle | undefined;

before(async () => {
  if (SKIP) return;
  reviewLock = await acquireContentReviewLock();
  const security = await import("@aivo/security");
  await security.initKeys();
  signJWT = security.signJWT;
  s = await import("@aivo/db");
  d = await import("drizzle-orm");
  db = s.createDb(process.env.DATABASE_URL!);
  await db.delete(s.learningContentReviews);
  await db.delete(s.contentReviewers).where(d.like(s.contentReviewers.reviewerId, `${PREFIX}%`));
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
  const [t] = await db.insert(s.tenants).values({ name: `cr-admin-${randomUUID().slice(0, 6)}` } as any).returning();
  const [u] = await db.insert(s.users).values({ tenantId: t.id, role: "PLATFORM_ADMIN", name: "Operator", email: `cr-op-${randomUUID()}@test.local` } as any).returning();
  admin = await signJWT({ sub: u.id, tenantId: t.id, role: "PLATFORM_ADMIN" });
  adminUserId = u.id;
  adminTenantId = t.id;
  SCI_TEACHER = await account(["certified_teacher"]);
  SLP = await account(["speech_language_pathologist"]);
  FAMILY = await account(["family_engagement_specialist"]);
});
after(async () => {
  if (SKIP) return;
  try {
    await db?.delete(s.learningContentReviews);
    await db?.delete(s.contentReviewers).where(d.like(s.contentReviewers.reviewerId, `${PREFIX}%`));
    await app?.close?.();
    await db?.$client?.end?.();
  } finally {
    await reviewLock?.release();
  }
});

async function call(token: string | null, method: string, url: string, payload?: unknown, headers: Record<string, string> = {}) {
  const res = await app.inject({ method, url, payload, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers } });
  return { status: res.statusCode, body: res.json() };
}

const itemsOf = async () => (await call(admin, "GET", "/api/learning/content-reviews/items")).body.items as any[];
const find = (items: any[], kind: string, key: string) => items.find((i) => i.kind === kind && i.key === key);
let n = 0;
const PREFIX = "synthetic-lx-content-reviews-";
/** A synthetic reviewer account, registered by the suite's admin (never by itself). */
const account = (qualifications: string[]) =>
  createReviewerAccount({ db, dbm: s, signJWT, prefix: PREFIX, tenantId: adminTenantId, registeredByUserId: adminUserId, qualifications });
function reviewBody(item: any, reviewer: ReviewerAccount, decision = "approved", extra: Record<string, unknown> = {}) {
  return {
    clientRequestId: `cr-${++n}-${randomUUID().slice(0, 6)}`,
    contentKind: item.kind,
    contentKey: item.key,
    contentVersion: item.version,
    contentDigest: item.digest,
    reviewer: { qualification: reviewer.qualification },
    decision,
    reviewedAt: new Date().toISOString(),
    ...extra,
  };
}
/** The reviewer records their own decision (0451). */
const record = (reviewer: ReviewerAccount, item: any, decision = "approved", extra: Record<string, unknown> = {}) =>
  call(reviewer.token, "POST", "/api/learning/content-reviews", reviewBody(item, reviewer, decision, extra));
let SCI_TEACHER: ReviewerAccount;
let SLP: ReviewerAccount;
let FAMILY: ReviewerAccount;

test("only a human platform admin records a review, and only against the current digest", { skip: SKIP }, async () => {
  const items = await itemsOf();
  // 11 learning-experience items + the 5 expanded-explanation extensions
  // (Profile Visibility & Recap pack) + the 3 cross-domain relation proposals
  // + the studio practice frame and 14 tutor lesson lists + Nova's
  // pinned-studio lesson list (added 2026-11-14) + the 2 scored lessons
  // (scored-lesson/v1: Sage ccss-ela.1.RF.4c, Nova ccss-math.3.NF.A.3a, items
  // 36–37) + 2 concept bundles (items 38–39) + 6 objective teaching packs
  // (items 40–45) + the 4 scored lessons added with the 224-cell matrix
  // (Pixel debug-boundary-error, Compass replan-on-constraint, Nova
  // derivative-as-limit, Nova two-sample-inference; items 46–49) + version 2
  // of all four (C22, C23, C8, C24: evidence forms; their own items, keyed
  // by template id, beside version 1), each digest-bound and draft until
  // reviewed.
  assert.equal(items.length, 53);
  assert.equal(items.filter((i) => i.kind === "scored_lesson_forms").length, 10);
  assert.ok(find(items, "scored_lesson_forms", "pixel.debug-boundary-error.v2"));
  assert.ok(find(items, "scored_lesson_forms", "compass.replan-on-constraint.v2"));
  assert.equal(find(items, "scored_lesson_forms", "nova.derivative-as-limit.v2").version, 2);
  assert.equal(find(items, "scored_lesson_forms", "nova.derivative-as-limit").version, 1);
  assert.equal(find(items, "scored_lesson_forms", "nova.two-sample-inference.v2").version, 2);
  assert.equal(find(items, "scored_lesson_forms", "nova.two-sample-inference").version, 1);
  assert.equal(items.filter((i) => i.kind === "concept_bundle").length, 2);
  assert.equal(items.filter((i) => i.kind === "objective_teaching_pack").length, 6);
  assert.deepEqual(find(items, "scored_lesson_forms", "sage.self-correct-with-context").requiredGroups.map((g: any) => [g.id, g.subjectKey ?? null]), [["subject_teacher", "reading"], ["access_specialist", null]]);
  assert.ok(find(items, "studio_practice_lessons", "studio-practice-lessons.nova.pinned-studio"));
  assert.equal(items.filter((i) => i.kind === "cross_domain_relation").length, 3);
  assert.equal(items.filter((i) => i.kind === "explanation_extension").length, 5);
  assert.ok(items.every((i) => i.review.status === "draft_pending_review"), "nothing is reviewed until a human review is recorded");
  const rubric = find(items, "project_rubric", "science-explanation");
  const [t] = await db.insert(s.tenants).values({ name: `cr-p-${randomUUID().slice(0, 6)}` } as any).returning();
  const [p] = await db.insert(s.users).values({ tenantId: t.id, role: "PARENT", name: "Parent", email: `cr-p-${randomUUID()}@test.local` } as any).returning();
  const parent = await signJWT({ sub: p.id, tenantId: t.id, role: "PARENT" });
  assert.equal((await call(parent, "GET", "/api/learning/content-reviews/items")).status, 403);
  assert.equal((await call(parent, "POST", "/api/learning/content-reviews", reviewBody(rubric, SCI_TEACHER))).body.error.code, "platform_admin_required");
  const svc = await call(null, "POST", "/api/learning/content-reviews", reviewBody(rubric, SCI_TEACHER), {
    "x-service-token": process.env.INTERNAL_SERVICE_TOKEN || "aivo-internal-dev-token",
    "x-internal-service": "content-tooling",
  });
  assert.equal(svc.status, 403);
  assert.equal(svc.body.error.code, "human_operator_required", "a service (or agent) can never sign off");
  const unregistered = await call(admin, "POST", "/api/learning/content-reviews", reviewBody(rubric, SCI_TEACHER));
  assert.equal(unregistered.status, 403);
  assert.equal(unregistered.body.error.code, "reviewer_not_registered", "an operator cannot record a review on a reviewer's behalf");
  const stale = await call(SCI_TEACHER.token, "POST", "/api/learning/content-reviews", { ...reviewBody(rubric, SCI_TEACHER), contentDigest: "0".repeat(64) });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.error.code, "review_digest_mismatch");
  assert.equal(stale.body.current.digest, rubric.digest);
  const noNote = await record(SCI_TEACHER, rubric, "changes_requested");
  assert.equal(noNote.status, 400, "changes requested needs a note");
  // Idempotent replay; same key with a different review is a conflict.
  const body = reviewBody(rubric, SCI_TEACHER);
  const first = await call(SCI_TEACHER.token, "POST", "/api/learning/content-reviews", body);
  assert.equal(first.status, 201, JSON.stringify(first.body));
  assert.equal(first.body.review.status, "reviewed", "a rubric needs one qualified subject teacher");
  const replay = await call(SCI_TEACHER.token, "POST", "/api/learning/content-reviews", body);
  assert.equal(replay.status, 200);
  assert.equal(replay.body.replayed, true);
  assert.equal((await call(SCI_TEACHER.token, "POST", "/api/learning/content-reviews", { ...body, decision: "changes_requested", notes: "x" })).body.error.code, "idempotency_key_conflict");
  assert.equal((await call(SLP.token, "POST", "/api/learning/content-reviews", { ...body, reviewer: { qualification: SLP.qualification } })).body.error.code, "idempotency_key_conflict", "another reviewer cannot replay someone else's request");
});

test("every required group must approve; a later changes-requested returns the item to draft; the capability matrix reflects it", { skip: SKIP }, async () => {
  const items = await itemsOf();
  const template = find(items, "project_template", "science-cell-guide");
  assert.deepEqual(template.requiredGroups.map((g: any) => g.id), ["subject_teacher", "access_specialist"]);
  const afterTeacher = await record(SCI_TEACHER, template);
  assert.equal(afterTeacher.body.review.status, "draft_pending_review");
  assert.deepEqual(afterTeacher.body.review.missingGroups, ["access_specialist"]);
  const afterSlp = await record(SLP, template);
  assert.equal(afterSlp.body.review.status, "reviewed");
  const caps = await call(admin, "GET", "/api/learning/projects/capabilities");
  assert.equal(caps.body.templates.find((t: any) => t.key === "science-cell-guide").reviewStatus, "reviewed");
  assert.equal(caps.body.templates.find((t: any) => t.key === "math-pattern-investigation").reviewStatus, "draft_pending_review");
  assert.equal(caps.body.rubrics.find((r: any) => r.key === "science-explanation").reviewStatus, "reviewed");
  // A reviewer (here a second SLP) asks for changes → draft again until resolved.
  const SLP2 = await account(["speech_language_pathologist"]);
  const changes = await record(SLP2, template, "changes_requested", { notes: "Add a picture-based option to milestone 3." });
  assert.equal(changes.body.review.status, "draft_pending_review");
  assert.equal(changes.body.review.changesRequested[0].notes, "Add a picture-based option to milestone 3.");
  const later = new Date(Date.now() + 1000).toISOString();
  const resolved = await record(SLP2, template, "approved", { reviewedAt: later });
  assert.equal(resolved.body.review.status, "reviewed", "the same reviewer's later approval supersedes their change request");
});

test("a recorded rubric approval is applied to evidence qualification automatically; follow-ups and the cue set need both groups", { skip: SKIP }, async () => {
  const items = await itemsOf();
  // Seed a learner with a learner-authored revision and a teacher who may review it.
  const [t] = await db.insert(s.tenants).values({ name: `cr-f-${randomUUID().slice(0, 6)}`, type: "B2C_FAMILY" } as any).returning();
  const mk = async (role: string) => (await db.insert(s.users).values({ tenantId: t.id, role, name: `S ${role}`, email: `cr-${role}-${randomUUID()}@test.local` } as any).returning())[0];
  const parent = await mk("PARENT");
  const teacher = await mk("TEACHER");
  const child = await mk("LEARNER");
  const [learner] = await db.insert(s.learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "S Learner", gradeLevel: "7" } as any).returning();
  await db.insert(s.learnerTeachers).values({ tenantId: t.id, learnerId: learner.id, teacherEmail: teacher.email, teacherUserId: teacher.id, invitedBy: parent.id, status: "ACCEPTED" } as any);
  const [project] = await db
    .insert(s.learnerProjects)
    .values({ tenantId: t.id, learnerId: learner.id, title: "Cells", drivingQuestion: "How do cells differ?", objectiveRefs: [{ ref: "math.patterns.growing-rule", subjectKey: "math", label: "Growing patterns" }], status: "active", createdByUserId: child.id, createdByKind: "learner", clientRequestId: "p" })
    .returning();
  const [artifact] = await db.insert(s.learnerProjectArtifacts).values({ tenantId: t.id, learnerId: learner.id, projectId: project.id, kind: "writing", title: "Rule", status: "active", clientRequestId: "a" }).returning();
  const [rev] = await db
    .insert(s.learnerProjectArtifactRevisions)
    .values({
      tenantId: t.id, learnerId: learner.id, artifactId: artifact.id, revisionNumber: 1, status: "saved", authorKind: "learner", authorUserId: child.id, clientRevisionId: "r1",
      content: { blocks: [{ id: "b1", type: "text", text: "Add 3 each time." }] }, contentDigest: "c".repeat(64),
      provenance: { contributions: [{ kind: "learner_authored", blockIds: ["b1"], byUserId: child.id }], accessSupports: [] },
    })
    .returning();
  const teacherT = await signJWT({ sub: teacher.id, tenantId: t.id, role: "TEACHER" });
  const review = () => call(teacherT, "POST", `/api/learning/revisions/${rev.id}/rubric-reviews`, { rubricKey: "math-reasoning", criterionKey: "rule_stated", level: "secure" });
  const draft = await review();
  assert.equal(draft.status < 300, true, JSON.stringify(draft.body));
  assert.equal(draft.body.review.evidenceClass, "not_eligible");
  assert.ok(draft.body.review.qualificationReasons.includes("rubric_not_reviewed"));
  const MATH_TEACHER = await account(["certified_teacher"]);
  assert.equal((await record(MATH_TEACHER, find(items, "project_rubric", "math-reasoning"))).body.review.status, "reviewed");
  const qualified = await review();
  assert.equal(qualified.body.review.evidenceClass, "independent", JSON.stringify(qualified.body));
  assert.equal(qualified.body.review.rubricReviewStatus, "reviewed");
  assert.equal(qualified.body.review.evidenceStatus, "pending_canonical_intake");
  assert.equal(qualified.body.masteryWritten, false, "a reviewed rubric qualifies evidence; it never writes mastery");

  const { effectiveReviewStatus } = await import("../src/services/content-review/status.js");
  const follow = find(items, "co_learning_followup", "science.observe-and-sort");
  await record(SCI_TEACHER, follow);
  assert.equal(await effectiveReviewStatus(db, "co_learning_followup", follow.key), "draft_pending_review", "a teacher alone is not enough for parent-facing guidance");
  await record(FAMILY, follow);
  assert.equal(await effectiveReviewStatus(db, "co_learning_followup", follow.key), "reviewed");
  const cues = find(items, "co_learning_cue_set", "co-learning.generic-cues");
  assert.equal(await effectiveReviewStatus(db, "co_learning_cue_set", cues.key), "draft_pending_review");
});

test("a content change produces a new digest and an earlier review stops applying", { skip: SKIP }, async () => {
  const { listReviewableItems } = await import("../src/services/content-review/registry.js");
  const { deriveItemState } = await import("../src/services/content-review/status.js");
  const { loadReviewerSubjects } = await import("../src/services/content-review/status.js");
  const rows = await db.select().from(s.learningContentReviews);
  const registry = await loadReviewerSubjects(db);
  const rubric = listReviewableItems().find((i: any) => i.key === "science-explanation")!;
  assert.equal(deriveItemState(rubric, rows, registry).status, "reviewed");
  assert.equal(deriveItemState(rubric, rows).status, "draft_pending_review", "with no registry, no approval counts");
  const { stableDigest } = await import("../src/lib/learning-experience.js");
  const edited = { ...rubric, content: { ...(rubric.content as any), title: "Science explanation (edited)" } };
  const editedItem = { ...edited, digest: stableDigest(edited.content) };
  assert.notEqual(editedItem.digest, rubric.digest);
  assert.equal(deriveItemState(editedItem, rows, registry).status, "draft_pending_review", "edited wording needs a new review");
});
