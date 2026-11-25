/**
 * Content-review reviewer identity (migration 0451) through the REAL app and
 * Postgres. Synthetic accounts and synthetic registry entries only; no real
 * reviewer, approval or date is written anywhere but this test database.
 *
 *   - a reviewer is registered bound to their own account, never by
 *     themselves, and one account holds one registry entry;
 *   - the review route takes the reviewer from the authenticated caller: an
 *     unregistered, inactive or unqualified caller is refused, a body
 *     reviewer id naming someone else is refused, and the recorded name and
 *     qualification detail are the registry's;
 *   - one approval per person per digest, in the route (typed 409) and in
 *     the database (unique index; trigger for unregistered identities);
 *   - the serving gate (scored lesson: subject reviewer AND accessibility
 *     specialist on the current digest) counts only approvals that pass these
 *     rules: one person holding both qualifications is not enough, rows
 *     recorded before 0451 (no reviewer account) and on-behalf rows never
 *     count, and deactivating a reviewer or removing a qualification stops
 *     their approval counting;
 *   - a support view-session token never records a review.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getScoredLessonByKey } from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { acquireContentReviewLock, type ContentReviewLockHandle } from "./helpers/content-review-lock.js";
import { createReviewerAccount, type ReviewerAccount } from "./helpers/content-reviewers.js";

const SKIP = dbSuiteSkip();
const PREFIX = "synthetic-cr-identity-";
const SCORED_KEY = "pixel.debug-boundary-error";

let app: any;
let db: any;
let s: any;
let d: any;
let signJWT: any;
let admin = "";
let adminUserId = "";
let tenantId = "";
let reviewLock: ContentReviewLockHandle | undefined;

async function cleanup() {
  await db.delete(s.contentReviewAssignments).where(d.eq(s.contentReviewAssignments.contentKey, SCORED_KEY));
  await db.delete(s.learningContentReviews).where(d.or(d.like(s.learningContentReviews.reviewerId, `${PREFIX}%`), d.eq(s.learningContentReviews.contentKey, SCORED_KEY)));
  await db.delete(s.contentReviewers).where(d.like(s.contentReviewers.reviewerId, `${PREFIX}%`));
}

before(async () => {
  if (SKIP) return;
  reviewLock = await acquireContentReviewLock();
  const security = await import("@aivo/security");
  await security.initKeys();
  signJWT = security.signJWT;
  s = await import("@aivo/db");
  d = await import("drizzle-orm");
  db = s.createDb(process.env.DATABASE_URL!);
  await cleanup();
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
  const [t] = await db.insert(s.tenants).values({ name: `cri-${randomUUID().slice(0, 6)}` } as any).returning();
  const [u] = await db.insert(s.users).values({ tenantId: t.id, role: "PLATFORM_ADMIN", name: "Operator", email: `${PREFIX}op-${randomUUID()}@test.local` } as any).returning();
  admin = await signJWT({ sub: u.id, tenantId: t.id, role: "PLATFORM_ADMIN" });
  adminUserId = u.id;
  tenantId = t.id;
});
after(async () => {
  if (SKIP) return;
  try {
    await cleanup();
    await app?.close?.();
    await db?.$client?.end?.();
  } finally {
    await reviewLock?.release();
  }
});

async function call(token: string | null, method: string, url: string, payload?: unknown) {
  const res = await app.inject({ method, url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.statusCode, body: res.json() };
}
const account = (qualifications: string[], subjectKeys: string[] = []) =>
  createReviewerAccount({ db, dbm: s, signJWT, prefix: PREFIX, tenantId, registeredByUserId: adminUserId, qualifications, subjectKeys });
const itemsOf = async () => (await call(admin, "GET", "/api/learning/content-reviews/items")).body.items as any[];
const findItem = async (kind: string, key: string) => (await itemsOf()).find((i) => i.kind === kind && i.key === key);
function body(item: any, decision = "approved", extra: Record<string, unknown> = {}) {
  return {
    clientRequestId: `cri-${randomUUID()}`,
    contentKind: item.kind,
    contentKey: item.key,
    contentVersion: item.version,
    contentDigest: item.digest,
    decision,
    reviewedAt: new Date().toISOString(),
    ...(decision === "changes_requested" ? { notes: "Synthetic test fixture: changes requested" } : {}),
    ...extra,
  };
}
const record = (who: ReviewerAccount, item: any, extra: Record<string, unknown> = {}, decision = "approved") =>
  call(who.token, "POST", "/api/learning/content-reviews", body(item, decision, { reviewer: { qualification: who.qualification }, ...extra }));

async function serveRole() {
  const { scoredLessonServeFor } = await import("../src/services/scored-lesson-serve.js");
  const def = getScoredLessonByKey(SCORED_KEY)!;
  return (await scoredLessonServeFor(db, def.template as any))!;
}

test("a reviewer is registered bound to their own account, by someone else, once", { skip: SKIP }, async () => {
  const [u] = await db.insert(s.users).values({ tenantId, role: "PLATFORM_ADMIN", name: "Synthetic Reviewer", email: `${PREFIX}reg-${randomUUID()}@test.local` } as any).returning();
  const reviewerId = `${PREFIX}reg-${randomUUID()}@test.local`;
  const reg = (token: string, extra: Record<string, unknown>) =>
    call(token, "POST", "/api/learning/content-reviewers", { reviewerId, reviewerName: "Synthetic Reviewer", qualifications: ["certified_teacher"], qualificationDetail: "Synthetic test fixture", subjectKeys: [], ...extra });

  const missing = await reg(admin, {});
  assert.equal(missing.status, 400);
  assert.ok(missing.body.fields.includes("userId"), "a registry entry must name the reviewer's own account");
  const unknown = await reg(admin, { userId: randomUUID() });
  assert.equal(unknown.status, 400, "the account must exist");

  const self = await reg(admin, { userId: adminUserId });
  assert.equal(self.status, 403);
  assert.equal(self.body.error.code, "reviewer_self_registration");

  const ok = await reg(admin, { userId: u.id });
  assert.equal(ok.status, 201, JSON.stringify(ok.body));
  assert.equal(ok.body.reviewer.userId, u.id);

  // The bound reviewer cannot edit their own entry (e.g. add a qualification).
  const ownToken = await signJWT({ sub: u.id, tenantId, role: "PLATFORM_ADMIN" });
  const ownEdit = await reg(ownToken, { userId: u.id, qualifications: ["certified_teacher", "sped_specialist"] });
  assert.equal(ownEdit.status, 403);
  assert.equal(ownEdit.body.error.code, "reviewer_self_registration");

  // One account, one entry.
  const second = await call(admin, "POST", "/api/learning/content-reviewers", {
    reviewerId: `${PREFIX}reg2-${randomUUID()}@test.local`, userId: u.id, reviewerName: "Synthetic Reviewer", qualifications: ["sped_specialist"], qualificationDetail: "Synthetic test fixture",
  });
  assert.equal(second.status, 409);
  assert.equal(second.body.error.code, "reviewer_account_already_registered");
  // The database refuses a self-bound entry even without the route.
  await assert.rejects(
    db.insert(s.contentReviewers).values({ reviewerId: `${PREFIX}raw-${randomUUID()}`, userId: adminUserId, reviewerName: "x", qualifications: ["certified_teacher"], qualificationDetail: "Synthetic test fixture", registeredByUserId: adminUserId } as any),
    (err: any) => (err?.cause?.code ?? err?.code) === "23514",
  );
});

test("the review is taken from the authenticated caller, never from the body", { skip: SKIP }, async () => {
  const template = await findItem("project_template", "science-cell-guide");
  const unregistered = await call(admin, "POST", "/api/learning/content-reviews", body(template, "approved", { reviewer: { id: "someone.else@school.example", name: "Someone Else", qualification: "certified_teacher", qualificationDetail: "x" } }));
  assert.equal(unregistered.status, 403);
  assert.equal(unregistered.body.error.code, "reviewer_not_registered", "an admin cannot enter a review on someone's behalf");

  const teacher = await account(["certified_teacher"]);
  const other = await account(["speech_language_pathologist"]);
  const impostor = await record(teacher, template, { reviewer: { id: other.reviewerId, qualification: "certified_teacher" } });
  assert.equal(impostor.status, 403);
  assert.equal(impostor.body.error.code, "reviewer_identity_mismatch");

  const unheld = await record(teacher, template, { reviewer: { qualification: "speech_language_pathologist" } });
  assert.equal(unheld.status, 403);
  assert.equal(unheld.body.error.code, "reviewer_qualification_not_held");

  const both = await account(["certified_teacher", "sped_specialist"]);
  const ambiguous = await call(both.token, "POST", "/api/learning/content-reviews", body(template));
  assert.equal(ambiguous.status, 400, "a reviewer with two qualifications says which one the review is made under");

  // The caller's own id in the body is accepted; a body name is ignored.
  const ok = await record(teacher, template, { reviewer: { id: teacher.reviewerId, name: "Not The Registry Name", qualification: "certified_teacher" } });
  assert.equal(ok.status, 201, JSON.stringify(ok.body));
  const [row] = await db.select().from(s.learningContentReviews).where(d.eq(s.learningContentReviews.id, ok.body.reviewId));
  assert.equal(row.reviewerId, teacher.reviewerId);
  assert.equal(row.reviewerUserId, teacher.userId);
  assert.equal(row.recordedByUserId, teacher.userId);
  assert.equal(row.reviewerName, "Synthetic Reviewer");
  assert.equal(row.qualificationDetail, "Synthetic test fixture; not a real reviewer");

  await db.update(s.contentReviewers).set({ active: false }).where(d.eq(s.contentReviewers.id, other.registryRowId));
  const inactive = await record(other, template);
  assert.equal(inactive.status, 403);
  assert.equal(inactive.body.error.code, "reviewer_inactive");

  const support = await signJWT({ sub: teacher.userId, tenantId, role: "PLATFORM_ADMIN", imp: true, imp_sid: randomUUID(), act: adminUserId });
  const viewAs = await call(support, "POST", "/api/learning/content-reviews", body(template, "approved", { reviewer: { qualification: "certified_teacher" } }));
  // Refused before or at the route: the auth hook already rejects an
  // unverified view-session token (401); the route refuses one that gets
  // through (403 support_read_only).
  assert.ok(viewAs.status === 401 || (viewAs.status === 403 && viewAs.body.error.code === "support_read_only"), JSON.stringify(viewAs));
});

test("one approval per person per digest: the same person never supplies both required approvals", { skip: SKIP }, async () => {
  const item = await findItem("scored_lesson_forms", SCORED_KEY);
  assert.deepEqual(item.requiredGroups.map((g: any) => [g.id, g.subjectKey ?? null]), [["subject_teacher", "coding"], ["access_specialist", null]]);
  const dual = await account(["certified_teacher", "sped_specialist"], ["coding"]);
  const first = await record({ ...dual, qualification: "certified_teacher" }, item);
  assert.equal(first.status, 201, JSON.stringify(first.body));
  assert.deepEqual(first.body.review.missingGroups, ["access_specialist"]);
  const again = await record({ ...dual, qualification: "sped_specialist" }, item);
  assert.equal(again.status, 409);
  assert.equal(again.body.error.code, "reviewer_already_approved");
  const twice = await record({ ...dual, qualification: "certified_teacher" }, item);
  assert.equal(twice.body.error.code, "reviewer_already_approved", "nor approve the same digest twice");
  assert.equal((await serveRole()).evidenceRole, "practice_only");

  // The database holds the rule without the route: a direct second approval
  // by the same account fails the unique index.
  const [row] = await db.select().from(s.learningContentReviews).where(d.eq(s.learningContentReviews.id, first.body.reviewId));
  await assert.rejects(
    db.insert(s.learningContentReviews).values({ ...row, id: undefined, reviewerQualification: "sped_specialist", clientRequestId: randomUUID(), recordedAt: undefined } as any),
    (err: any) => (err?.cause?.code ?? err?.code) === "23505",
  );
  // ... and an identity that is not a registered, active reviewer holding
  // the claimed qualification fails the trigger.
  await assert.rejects(
    db.insert(s.learningContentReviews).values({ ...row, id: undefined, reviewerId: `${PREFIX}ghost@test.local`, clientRequestId: randomUUID(), recordedAt: undefined } as any),
    (err: any) => (err?.cause?.code ?? err?.code) === "23514",
  );

  // A different accessibility specialist completes it: graph evidence.
  const slp = await account(["speech_language_pathologist"]);
  const done = await record(slp, item);
  assert.equal(done.status, 201, JSON.stringify(done.body));
  assert.equal(done.body.review.status, "reviewed");
  assert.equal((await serveRole()).evidenceRole, "graph");

  // Two groups one qualification could both satisfy still need two people.
  const { deriveItemState, loadReviewerSubjects } = await import("../src/services/content-review/status.js");
  const { scoredLessonReviewItem } = await import("../src/services/content-review/registry.js");
  const reviewItem = scoredLessonReviewItem(getScoredLessonByKey(SCORED_KEY)!);
  const twoAccessGroups = {
    ...reviewItem,
    requiredGroups: [
      { id: "access_a", label: "a", anyOf: ["speech_language_pathologist"], why: "fixture" },
      { id: "access_b", label: "b", anyOf: ["speech_language_pathologist"], why: "fixture" },
    ],
  } as any;
  const rows = await db.select().from(s.learningContentReviews).where(d.eq(s.learningContentReviews.contentKey, SCORED_KEY));
  const shared = deriveItemState(twoAccessGroups, rows, await loadReviewerSubjects(db));
  assert.deepEqual([shared.satisfiedGroups, shared.missingGroups], [["access_a"], ["access_b"]]);

  // Deactivating a reviewer, or removing the qualification they approved
  // under, stops their approval counting at once.
  await db.update(s.contentReviewers).set({ active: false }).where(d.eq(s.contentReviewers.id, slp.registryRowId));
  const off = await serveRole();
  assert.equal(off.evidenceRole, "practice_only");
  assert.deepEqual(off.receipt.missingGroups, ["access_specialist"]);
  await db.update(s.contentReviewers).set({ active: true }).where(d.eq(s.contentReviewers.id, slp.registryRowId));
  assert.equal((await serveRole()).evidenceRole, "graph");
  await db.update(s.contentReviewers).set({ qualifications: ["sped_specialist"] }).where(d.eq(s.contentReviewers.id, dual.registryRowId));
  const unqualified = (await findItem("scored_lesson_forms", SCORED_KEY)).review;
  assert.equal(unqualified.status, "draft_pending_review");
  assert.deepEqual(unqualified.uncountedApprovals.map((a: any) => a.reason), ["qualification_not_held"]);
  assert.equal((await serveRole()).evidenceRole, "practice_only");
});

test("approvals recorded before 0451, or on someone's behalf, never count", { skip: SKIP }, async () => {
  await db.delete(s.learningContentReviews).where(d.eq(s.learningContentReviews.contentKey, SCORED_KEY));
  const item = await findItem("scored_lesson_forms", SCORED_KEY);
  const subject = await account(["certified_teacher"], ["coding"]);
  const access = await account(["sped_specialist"]);
  // Rows shaped exactly like those recorded before migration 0451: entered by
  // an operator on the reviewers' behalf, with no reviewer account. The
  // forward migration left such rows in place (its CHECK and trigger are NOT
  // VALID / insert-only), so the suite reproduces them by suspending both
  // around one insert, inside one transaction.
  const legacy = (who: ReviewerAccount, qualification: string) => ({
    contentKind: item.kind, contentKey: item.key, contentVersion: item.version, contentDigest: item.digest,
    reviewerId: who.reviewerId, reviewerName: "Synthetic Reviewer", reviewerQualification: qualification,
    qualificationDetail: "Synthetic test fixture; not a real reviewer", decision: "approved", reviewedAt: new Date(),
    recordedByUserId: adminUserId, reviewerUserId: null, clientRequestId: randomUUID(),
  });
  await db.transaction(async (tx: any) => {
    await tx.execute(d.sql`ALTER TABLE learning_content_reviews DISABLE TRIGGER learning_content_reviews_registered_reviewer`);
    await tx.execute(d.sql`ALTER TABLE learning_content_reviews DROP CONSTRAINT learning_content_reviews_reviewer_is_recorder`);
    await tx.insert(s.learningContentReviews).values([legacy(subject, "certified_teacher"), legacy(access, "sped_specialist")]);
    await tx.execute(d.sql`ALTER TABLE learning_content_reviews ADD CONSTRAINT learning_content_reviews_reviewer_is_recorder CHECK (reviewer_user_id IS NOT NULL AND reviewer_user_id = recorded_by_user_id) NOT VALID`);
    await tx.execute(d.sql`ALTER TABLE learning_content_reviews ENABLE TRIGGER learning_content_reviews_registered_reviewer`);
  });
  const state = (await findItem("scored_lesson_forms", SCORED_KEY)).review;
  assert.equal(state.status, "draft_pending_review");
  assert.deepEqual(state.missingGroups, ["subject_teacher", "access_specialist"]);
  assert.deepEqual(state.uncountedApprovals.map((a: any) => a.reason), ["identity_not_verified", "identity_not_verified"]);
  const serve = await serveRole();
  assert.equal(serve.evidenceRole, "practice_only");
  assert.equal(serve.receipt.heldReason, "review_pending");
  const latest = (await findItem("scored_lesson_forms", SCORED_KEY)).latestDecisions;
  assert.ok(latest.every((r: any) => r.identityVerified === false));

  // The same reviewers recording their own decisions is what counts.
  assert.equal((await record(subject, item)).status, 201);
  const done = await record(access, item);
  assert.equal(done.status, 201, JSON.stringify(done.body));
  assert.equal(done.body.review.status, "reviewed");
  assert.equal((await serveRole()).evidenceRole, "graph");
});
