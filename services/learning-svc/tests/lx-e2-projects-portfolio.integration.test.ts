/**
 * E2 — project workspace + learner portfolio against real Postgres.
 * Synthetic learners only. Routes are mounted on a Fastify app with the
 * service's real auth hook and real signed JWTs; media goes to a temp-dir
 * store. Acceptance coverage:
 *
 *   A06 project continuity — every tutor/device reads the same project,
 *       objective and pinned head; a failed feedback call leaves work intact.
 *   A07 revision conflict — two devices (and an offline stale-base edit)
 *       preserve both versions; reconcile merges; old feedback reads stale.
 *   A08 portfolio sharing — preview → share → private edit does not expand
 *       the share; revoke/relationship loss/unrelated adult; temporary
 *       media-link expiry; media outside the pinned revision refused.
 *   A09 authorship/evidence — adult-completed, accepted-AI and learner-
 *       authored work qualify differently; nothing writes mastery.
 * plus media validation, the upload-after-erasure fence, deletion drain,
 * capability matrix, idempotency/CAS and flag-off behaviour.
 *
 * Skipped when DATABASE_URL is unset (fails under AIVO_REQUIRE_DB_CERTIFICATION=1).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import {
  acquireContentReviewReadLock,
  type ContentReviewLockHandle,
} from "./helpers/content-review-lock.js";

const SKIP = dbSuiteSkip();
process.env.AIVO_FEATURE_LEARNER_PROJECTS_PORTFOLIO = "true";

let app: any;
let db: any;
let teardown: (() => Promise<void>) | null = null;
let mediaDir = "";
let storage: any;
let scanVerdict: any = { status: "skipped" };
let onPut: ((key: string) => Promise<void>) | null = null;
let signJWT: any;
let s: any;
let drizzle: any;
let reviewLock: ContentReviewLockHandle | undefined;

const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("synthetic-png-body")]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("synthetic-jpeg-body")]);
const SERVICE_TOKEN = "aivo-internal-dev-token";

before(async () => {
  if (SKIP) return;
  reviewLock = await acquireContentReviewReadLock();
  const security = await import("@aivo/security");
  await security.initKeys();
  signJWT = security.signJWT;
  s = await import("@aivo/db");
  drizzle = await import("drizzle-orm");
  const provisioned = await s.provisionTestDatabase(process.env.DATABASE_URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  mediaDir = await mkdtemp(join(tmpdir(), "lx-e2-media-"));
  const { localMediaStorage } = await import("../src/services/projects/media-storage.js");
  const base = localMediaStorage(mediaDir);
  storage = {
    put: async (key: string, body: Buffer, mime: string) => {
      await base.put(key, body, mime);
      if (onPut) await onPut(key);
    },
    get: base.get,
    delete: base.delete,
  };
  const scanner = { scan: async () => scanVerdict };
  const Fastify = (await import("fastify")).default;
  app = Fastify({ logger: false });
  const { registerAuthHook } = await import("../src/lib/tenant.js");
  const { registerProjectRoutes } = await import("../src/routes/projects.js");
  const { registerPortfolioRoutes } = await import("../src/routes/portfolio.js");
  registerAuthHook(app);
  registerProjectRoutes(app, db, { storage, scanner });
  registerPortfolioRoutes(app, db, { storage });
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  try {
    await app?.close?.();
    await teardown?.();
    if (mediaDir) await rm(mediaDir, { recursive: true, force: true });
  } finally {
    await reviewLock?.release();
  }
});

async function seed() {
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(s.tenants).values({ name: `lx-e2-${stamp}`, type: "B2C_FAMILY" }).returning();
  const user = async (role: string, tag: string) =>
    (await db.insert(s.users).values({ tenantId: t.id, name: `Synthetic ${tag}`, email: `lx-e2-${tag}-${stamp}@test.local`, role }).returning())[0];
  const parent = await user("PARENT", "parent");
  const child = await user("LEARNER", "learner");
  const teacher = await user("TEACHER", "teacher");
  const caregiver = await user("CAREGIVER", "caregiver");
  const stranger = await user("PARENT", "stranger");
  const [learner] = await db.insert(s.learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Synthetic Learner", gradeLevel: "7" }).returning();
  await db.insert(s.learnerTeachers).values({ tenantId: t.id, learnerId: learner.id, teacherEmail: teacher.email, teacherUserId: teacher.id, invitedBy: parent.id, status: "ACCEPTED" });
  const [cg] = await db.insert(s.learnerCaregivers).values({ tenantId: t.id, learnerId: learner.id, caregiverEmail: caregiver.email, caregiverUserId: caregiver.id, invitedBy: parent.id, status: "ACCEPTED" }).returning();
  const tok = (u: any, role: string) => signJWT({ sub: u.id, tenantId: t.id, role });
  return {
    tenantId: t.id,
    learnerId: learner.id,
    childUserId: child.id,
    parentId: parent.id,
    teacherId: teacher.id,
    caregiverId: caregiver.id,
    caregiverLinkId: cg.id,
    learnerT: await tok(child, "LEARNER"),
    parentT: await tok(parent, "PARENT"),
    teacherT: await tok(teacher, "TEACHER"),
    caregiverT: await tok(caregiver, "CAREGIVER"),
    strangerT: await tok(stranger, "PARENT"),
  };
}

async function api(token: string | null, method: string, url: string, payload?: unknown, extraHeaders: Record<string, string> = {}) {
  const res = await app.inject({ method, url, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...extraHeaders }, payload: payload as any });
  let body: any = null;
  try {
    body = res.json();
  } catch {
    body = res.rawPayload;
  }
  return { status: res.statusCode, body, headers: res.headers, raw: res.rawPayload as Buffer };
}

const tutorHeaders = (tenantId: string, svc = "tutor-svc") => ({ "x-service-token": SERVICE_TOKEN, "x-internal-service": svc, "x-tenant-id": tenantId });

async function newProject(f: any, token = f.learnerT, body: any = {}) {
  const r = await api(token, "POST", `/api/learning/learners/${f.learnerId}/projects`, { clientRequestId: randomUUID(), templateKey: "science-cell-guide", ...body });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body;
}

async function newArtifact(f: any, projectId: string, token = f.learnerT) {
  const r = await api(token, "POST", `/api/learning/projects/${projectId}/artifacts`, { clientRequestId: randomUUID(), kind: "mixed", title: "My cell guide" });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body.artifact;
}

const text = (id: string, t: string) => ({ id, type: "text", text: t });

async function save(f: any, artifactId: string, base: string | null, blocks: any[], token = f.learnerT, extra: any = {}) {
  return api(token, "POST", `/api/learning/artifacts/${artifactId}/revisions`, { clientRevisionId: randomUUID(), baseRevisionId: base, content: { blocks }, mediaIds: extra.mediaIds ?? [], deviceId: extra.deviceId ?? "tablet-1", ...extra });
}

async function uploadPhoto(f: any, projectId: string, bytes = PNG, mime = "image/png") {
  const intent = await api(f.learnerT, "POST", `/api/learning/projects/${projectId}/media/intents`, { uploadKey: randomUUID(), kind: "photo", mime, bytes: bytes.length, sha256: sha(bytes), altText: "Photo of my clay cell model" });
  assert.equal(intent.status, 201, JSON.stringify(intent.body));
  const put = await app.inject({ method: "PUT", url: `/api/learning/media/${intent.body.media.id}/content`, headers: { authorization: `Bearer ${f.learnerT}`, "content-type": "application/octet-stream" }, payload: bytes });
  return { intent: intent.body, put: { status: put.statusCode, body: put.json() } };
}

/**
 * Hold the media-deletion drain's fleet lock while `fn` runs. Every test
 * process that builds the full app (without NODE_ENV=test) runs the
 * background drain, which skips while another session holds this lock;
 * without it a concurrent drain can claim, and lock mid-transaction, the very
 * tasks a drain test asserts on.
 */
async function withMediaDrainLock<T>(fn: () => Promise<T>): Promise<T> {
  const { hashJobNameToLockKey } = await import("@aivo/scheduling");
  const { MEDIA_DELETION_DRAIN_JOB } = await import("../src/services/projects/media-deletion.js");
  const key = hashJobNameToLockKey(MEDIA_DELETION_DRAIN_JOB).toString();
  const conn = await db.$client.reserve();
  try {
    await conn`SELECT pg_advisory_lock(${key}::bigint)`;
    return await fn();
  } finally {
    await conn`SELECT pg_advisory_unlock(${key}::bigint)`.catch(() => undefined);
    conn.release();
  }
}

test("capability matrix covers every claimed subject and explains unsupported combinations up front", { skip: SKIP }, async () => {
  const f = await seed();
  const r = await api(f.learnerT, "GET", "/api/learning/projects/capabilities");
  assert.equal(r.status, 200);
  assert.equal(r.body.contract, "project-capability-matrix/v1");
  assert.equal(r.body.cells.length, r.body.subjects.length * r.body.responseMethods.length);
  assert.ok(r.body.subjects.length >= 14);
  const sel = r.body.cells.find((c: any) => c.subjectKey === "science" && c.responseMethod === "selection");
  assert.equal(sel.support, "unsupported");
  assert.match(sel.explanation, /no reviewed set of choices/i);
  assert.ok(r.body.cells.every((c: any) => c.tutorFeedback === "unavailable"), "tutor feedback is not claimed before it is connected");
  assert.ok(r.body.templates.length >= 3);
  assert.ok(r.body.templates.every((t: any) => t.reviewStatus === "draft_pending_review"));
  assert.ok(r.body.rubrics.every((x: any) => x.reviewStatus === "draft_pending_review"));
});

test("science and math projects: authority, capability refusal, idempotency, CAS and transitions", { skip: SKIP }, async () => {
  const f = await seed();
  const science = await newProject(f);
  assert.equal(science.project.createdByKind, "learner");
  assert.deepEqual(science.project.objectiveRefs.map((o: any) => o.ref).sort(), ["NGSS:MS-LS1-2", "science.cells.plant-animal"]);
  assert.equal(science.milestones.length, 5);

  const refused = await api(f.learnerT, "POST", `/api/learning/learners/${f.learnerId}/projects`, { clientRequestId: randomUUID(), templateKey: "science-cell-guide", responseMethods: ["selection"] });
  assert.equal(refused.status, 422);
  assert.equal(refused.body.error.code, "capability_unsupported");
  assert.match(refused.body.cells[0].explanation, /writing, drawing/i);

  const key = randomUUID();
  const mathBody = { clientRequestId: key, templateKey: "math-pattern-investigation", objectiveRefs: ["math.patterns.growing-rule", "made.up.objective"] };
  const math = await api(f.parentT, "POST", `/api/learning/learners/${f.learnerId}/projects`, mathBody);
  assert.equal(math.status, 201);
  assert.equal(math.body.project.createdByKind, "adult");
  assert.deepEqual(math.body.unverifiedObjectiveRefs, ["made.up.objective"]);
  assert.deepEqual(math.body.project.objectiveRefs.map((o: any) => o.ref), ["math.patterns.growing-rule"]);
  const replay = await api(f.parentT, "POST", `/api/learning/learners/${f.learnerId}/projects`, mathBody);
  assert.equal(replay.status, 200);
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.project.id, math.body.project.id);
  const clash = await api(f.parentT, "POST", `/api/learning/learners/${f.learnerId}/projects`, { ...mathBody, title: "Something else" });
  assert.equal(clash.status, 409);
  assert.equal(clash.body.error.code, "idempotency_key_conflict");

  const strangerCreate = await api(f.strangerT, "POST", `/api/learning/learners/${f.learnerId}/projects`, { clientRequestId: randomUUID(), templateKey: "general-inquiry" });
  assert.equal(strangerCreate.status, 403);
  const caregiverCreate = await api(f.caregiverT, "POST", `/api/learning/learners/${f.learnerId}/projects`, { clientRequestId: randomUUID(), templateKey: "general-inquiry" });
  assert.equal(caregiverCreate.status, 403, "caregivers can help with work but cannot open projects");

  const pid = science.project.id;
  const stale = await api(f.learnerT, "PATCH", `/api/learning/projects/${pid}`, { expectedVersion: 99, status: "paused" });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.error.code, "stale_version");
  assert.equal(stale.body.error.currentVersion, 1);
  const archived = await api(f.learnerT, "PATCH", `/api/learning/projects/${pid}`, { expectedVersion: 1, status: "archived" });
  assert.equal(archived.status, 200);
  const illegal = await api(f.learnerT, "PATCH", `/api/learning/projects/${pid}`, { expectedVersion: 2, status: "active" });
  assert.equal(illegal.status, 409);
  assert.equal(illegal.body.error.code, "illegal_transition");
});

test("A06: tutors and devices see the same project, objective and pinned head; failed feedback leaves work intact", { skip: SKIP }, async () => {
  const f = await seed();
  const p = await newProject(f);
  const a = await newArtifact(f, p.project.id);
  const r1 = await save(f, a.id, null, [text("b1", "A plant cell has a cell wall.")], f.learnerT, { deviceId: "tablet" });
  assert.equal(r1.status, 201);
  const r2 = await save(f, a.id, r1.body.revision.id, [text("b1", "A plant cell has a cell wall."), text("b2", "Animal cells do not.")], f.learnerT, { deviceId: "phone" });
  assert.equal(r2.status, 201);

  const byLearner = await api(f.learnerT, "GET", `/api/learning/projects/${p.project.id}/tutor-context`);
  const bySpark = await api(null, "GET", `/api/learning/projects/${p.project.id}/tutor-context`, undefined, tutorHeaders(f.tenantId));
  assert.equal(byLearner.status, 200);
  assert.equal(bySpark.status, 200);
  assert.deepEqual(byLearner.body.artifacts, bySpark.body.artifacts);
  assert.equal(bySpark.body.artifacts[0].headRevisionId, r2.body.revision.id);
  assert.deepEqual(bySpark.body.objectiveRefs.map((o: any) => o.ref), byLearner.body.objectiveRefs.map((o: any) => o.ref));
  const otherSvc = await api(null, "GET", `/api/learning/projects/${p.project.id}/tutor-context`, undefined, tutorHeaders(f.tenantId, "recommendation-svc"));
  assert.equal(otherSvc.status, 403);
  const foreign = await api(null, "GET", `/api/learning/projects/${p.project.id}/tutor-context`, undefined, tutorHeaders(randomUUID()));
  assert.equal(foreign.status, 404, "a service in another tenant never sees the project");

  // Science tutor (Spark) and art tutor (Muse) both pin to the same revision.
  for (const tutorSlug of ["spark", "muse"]) {
    const fb = await api(null, "POST", `/api/learning/artifacts/${a.id}/feedback`, { clientRequestId: randomUUID(), revisionId: r2.body.revision.id, body: `${tutorSlug}: what labels could you add?`, tutorSlug }, tutorHeaders(f.tenantId));
    assert.equal(fb.status, 201, JSON.stringify(fb.body));
    assert.equal(fb.body.feedback.authorKind, "tutor_ai");
    assert.equal(fb.body.feedback.currency, "current");
  }
  const failed = await api(null, "POST", `/api/learning/artifacts/${a.id}/feedback`, { clientRequestId: randomUUID(), revisionId: randomUUID(), body: "x", tutorSlug: "spark" }, tutorHeaders(f.tenantId));
  assert.equal(failed.status, 404);
  const detail = await api(f.learnerT, "GET", `/api/learning/projects/${p.project.id}`);
  assert.equal(detail.body.artifacts[0].head.id, r2.body.revision.id, "a failed feedback call never touches the work");
  assert.equal(detail.body.artifacts[0].head.contentDigest, r2.body.revision.contentDigest);
});

test("A07: two devices and an offline edit preserve both versions; reconcile merges; old feedback reads stale", { skip: SKIP }, async () => {
  const f = await seed();
  const p = await newProject(f);
  const a = await newArtifact(f, p.project.id);
  const r1 = (await save(f, a.id, null, [text("b1", "Cells are tiny.")])).body.revision;
  const fbOld = await api(f.teacherT, "POST", `/api/learning/artifacts/${a.id}/feedback`, { clientRequestId: randomUUID(), revisionId: r1.id, body: "Good start — name one part." });
  assert.equal(fbOld.status, 201);

  const tablet = await save(f, a.id, r1.id, [text("b1", "Cells are tiny."), text("b2", "Plant cells have chloroplasts.")], f.learnerT, { deviceId: "tablet" });
  assert.equal(tablet.status, 201);
  const phone = await save(f, a.id, r1.id, [text("b1", "Cells are very small."), text("b3", "Animal cells are round-ish.")], f.learnerT, { deviceId: "phone" });
  assert.equal(phone.status, 409);
  assert.equal(phone.body.error.code, "revision_conflict");
  assert.equal(phone.body.head.id, tablet.body.revision.id);
  assert.equal(phone.body.preserved.status, "conflicted");
  assert.equal(phone.body.error.recovery.action, "reconcile");
  // Offline queue replays an edit made from the old base: also preserved.
  const offline = await save(f, a.id, r1.id, [text("b1", "Cells are tiny."), text("b4", "Offline note")], f.learnerT, { deviceId: "tablet-offline" });
  assert.equal(offline.status, 409);

  const detail = await api(f.learnerT, "GET", `/api/learning/projects/${p.project.id}`);
  const art = detail.body.artifacts[0];
  assert.equal(art.status, "conflicted");
  assert.equal(art.head.id, tablet.body.revision.id);
  assert.deepEqual(art.conflictedRevisions.map((x: any) => x.id).sort(), [phone.body.preserved.id, offline.body.preserved.id].sort());
  assert.equal(art.feedback.find((x: any) => x.id === fbOld.body.feedback.id).currency, "stale", "feedback on an older revision never reads as current");

  // While conflicted, even a head-based write is preserved, never applied.
  const blocked = await save(f, a.id, tablet.body.revision.id, [text("b1", "x")]);
  assert.equal(blocked.status, 409);

  const cmp = await api(f.learnerT, "GET", `/api/learning/artifacts/${a.id}/revisions/${tablet.body.revision.id}/compare/${phone.body.preserved.id}`);
  assert.equal(cmp.status, 200);
  assert.equal(cmp.body.summary.changed, 1);

  const art0 = (await api(f.learnerT, "GET", `/api/learning/projects/${p.project.id}`)).body.artifacts[0];
  const merge1 = await api(f.learnerT, "POST", `/api/learning/artifacts/${a.id}/reconcile`, {
    clientRevisionId: randomUUID(),
    keepRevisionIds: [tablet.body.revision.id, phone.body.preserved.id],
    expectedVersion: art0.version,
    content: { blocks: [text("b1", "Cells are very small."), text("b2", "Plant cells have chloroplasts."), text("b3", "Animal cells are round-ish.")] },
  });
  assert.equal(merge1.status, 201, JSON.stringify(merge1.body));
  assert.deepEqual(merge1.body.revision.parentRevisionIds.sort(), [tablet.body.revision.id, phone.body.preserved.id].sort());
  assert.equal(merge1.body.artifact.status, "conflicted", "the offline branch is still open");
  const staleMerge = await api(f.learnerT, "POST", `/api/learning/artifacts/${a.id}/reconcile`, {
    clientRevisionId: randomUUID(),
    keepRevisionIds: [merge1.body.revision.id, offline.body.preserved.id],
    expectedVersion: art0.version,
    content: { blocks: [text("b1", "x")] },
  });
  assert.equal(staleMerge.status, 409);
  assert.equal(staleMerge.body.error.code, "stale_version");
  const merge2 = await api(f.learnerT, "POST", `/api/learning/artifacts/${a.id}/reconcile`, {
    clientRevisionId: randomUUID(),
    keepRevisionIds: [merge1.body.revision.id, offline.body.preserved.id],
    expectedVersion: merge1.body.artifact.version,
    content: { blocks: [...merge1.body.revision.content.blocks, text("b4", "Offline note")] },
  });
  assert.equal(merge2.status, 201);
  assert.equal(merge2.body.artifact.status, "conflicted", "the write made while conflicted is its own preserved branch");
  const merge3 = await api(f.learnerT, "POST", `/api/learning/artifacts/${a.id}/reconcile`, {
    clientRevisionId: randomUUID(),
    keepRevisionIds: [merge2.body.revision.id, blocked.body.preserved.id],
    expectedVersion: merge2.body.artifact.version,
    content: merge2.body.revision.content,
  });
  assert.equal(merge3.status, 201);
  assert.equal(merge3.body.artifact.status, "active");
  const history = await api(f.learnerT, "GET", `/api/learning/artifacts/${a.id}/revisions`);
  assert.equal(history.body.revisions.length, 8, "every version is kept as history");
  assert.ok(history.body.revisions.every((x: any) => x.status !== "conflicted"));
});

test("A09: adult-completed, accepted-AI and learner-authored work qualify differently; nothing writes mastery", { skip: SKIP }, async () => {
  const f = await seed();
  const templates = await import("../src/services/projects/templates.js");
  const reviewed = templates.listRubrics().map((r: any) => ({ ...r, reviewStatus: "reviewed" }));
  const p = await newProject(f);
  const a = await newArtifact(f, p.project.id);

  // Adult entering work for the learner → never independent.
  const noDecl = await save(f, a.id, null, [text("b1", "Mitochondria make energy.")], f.parentT);
  assert.equal(noDecl.status, 400);
  assert.equal(noDecl.body.error.code, "adult_contribution_required");
  const adult = await save(f, a.id, null, [text("b1", "Mitochondria make energy.")], f.parentT, { adultContribution: "entered_for_learner" });
  assert.equal(adult.status, 201);
  assert.equal(adult.body.revision.provenance.contributions[0].kind, "adult_entered_for_learner");

  const review = (revisionId: string, token: string) => api(token, "POST", `/api/learning/revisions/${revisionId}/rubric-reviews`, { rubricKey: "science-explanation", criterionKey: "structures_accurate", level: "secure" });
  const draft = await review(adult.body.revision.id, f.teacherT);
  assert.equal(draft.body.review.evidenceClass, "not_eligible");
  assert.ok(draft.body.review.qualificationReasons.includes("rubric_not_reviewed"), "shipped draft rubrics never qualify evidence");

  templates.setRubricRegistryOverride(reviewed);
  try {
    const adultReview = await review(adult.body.revision.id, f.teacherT);
    assert.equal(adultReview.body.review.evidenceClass, "not_eligible");
    assert.deepEqual(adultReview.body.review.qualificationReasons, ["adult_completed_work"]);

    // Learner replaces the block in their own words → learner-authored.
    const own = await save(f, a.id, adult.body.revision.id, [text("b1", "Mitochondria are where the cell gets energy.")]);
    assert.equal(own.status, 201);
    assert.equal(own.body.revision.provenance.contributions[0].kind, "learner_authored");
    const independent = await review(own.body.revision.id, f.teacherT);
    assert.equal(independent.body.review.evidenceClass, "independent");
    assert.equal(independent.body.review.evidenceStatus, "pending_canonical_intake");
    assert.equal(independent.body.masteryWritten, false);
    const byGuardian = await review(own.body.revision.id, f.parentT);
    assert.equal(byGuardian.body.review.evidenceClass, "not_eligible");
    assert.ok(byGuardian.body.review.qualificationReasons.includes("reviewer_not_qualified"));
    const comm = await api(f.teacherT, "POST", `/api/learning/revisions/${own.body.revision.id}/rubric-reviews`, { rubricKey: "communication-art", criterionKey: "clear_for_audience", level: "secure" });
    assert.equal(comm.body.review.evidenceClass, "not_eligible", "a criterion without an authorized objective cannot feed canonical evidence");

    // A tutor suggestion the learner accepts → supported, attributed to the tutor.
    const sug = await api(null, "POST", `/api/learning/artifacts/${a.id}/suggestions`, { clientRequestId: randomUUID(), baseRevisionId: own.body.revision.id, kind: "insert", blockId: "b1", proposedText: "Plant cells also have a large vacuole.", tutorSlug: "spark", rationale: "Adds a difference" }, tutorHeaders(f.tenantId));
    assert.equal(sug.status, 201);
    const byParent = await api(f.parentT, "POST", `/api/learning/suggestions/${sug.body.suggestion.id}/decision`, { decision: "accept", clientRevisionId: randomUUID() });
    assert.equal(byParent.status, 403, "only the learner decides about their own work");
    const accepted = await api(f.learnerT, "POST", `/api/learning/suggestions/${sug.body.suggestion.id}/decision`, { decision: "accept", clientRevisionId: randomUUID() });
    assert.equal(accepted.status, 201, JSON.stringify(accepted.body));
    const kinds = accepted.body.revision.provenance.contributions.map((c: any) => c.kind).sort();
    assert.deepEqual(kinds, ["ai_suggestion_accepted", "learner_authored"]);
    assert.equal(accepted.body.revision.provenance.contributions.find((c: any) => c.kind === "ai_suggestion_accepted").tutorSlug, "spark");
    const supported = await review(accepted.body.revision.id, f.teacherT);
    assert.equal(supported.body.review.evidenceClass, "supported");

    // The learner edits a DIFFERENT block: the accepted block keeps its attribution.
    const blocks = accepted.body.revision.content.blocks.map((b: any) => (b.id === "b1" ? { ...b, text: "Mitochondria release energy for the cell." } : b));
    const later = await save(f, a.id, accepted.body.revision.id, blocks);
    assert.ok(later.body.revision.provenance.contributions.some((c: any) => c.kind === "ai_suggestion_accepted"), "accepted help is never relabelled as learner work");

    // A suggestion made against an old head is stale.
    const old = await api(null, "POST", `/api/learning/artifacts/${a.id}/suggestions`, { clientRequestId: randomUUID(), baseRevisionId: own.body.revision.id, kind: "replace", blockId: "b1", proposedText: "x", tutorSlug: "spark" }, tutorHeaders(f.tenantId));
    const staleDecision = await api(f.learnerT, "POST", `/api/learning/suggestions/${old.body.suggestion.id}/decision`, { decision: "accept", clientRevisionId: randomUUID() });
    assert.equal(staleDecision.status, 409);
    assert.equal(staleDecision.body.error.code, "suggestion_stale");
  } finally {
    templates.setRubricRegistryOverride(null);
  }
  const mastery = await db.select().from(s.learnerSkillMastery).where(drizzle.eq(s.learnerSkillMastery.learnerId, f.learnerId));
  assert.equal(mastery.length, 0, "projects never write mastery");
});

test("media: declared limits, digest and magic checks, idempotent upload, scanner hold, private reads", { skip: SKIP }, async () => {
  const f = await seed();
  const p = await newProject(f);
  const pid = p.project.id;
  const intent = (body: any) => api(f.learnerT, "POST", `/api/learning/projects/${pid}/media/intents`, { uploadKey: randomUUID(), ...body });
  assert.equal((await intent({ kind: "photo", mime: "image/gif", bytes: 10, sha256: sha(PNG) })).status, 415);
  assert.equal((await intent({ kind: "photo", mime: "image/png", bytes: 9 * 1024 * 1024, sha256: sha(PNG) })).status, 413);

  const ok = await uploadPhoto(f, pid);
  assert.equal(ok.put.status, 200, JSON.stringify(ok.put.body));
  assert.equal(ok.put.body.media.status, "ready");
  const again = await app.inject({ method: "PUT", url: `/api/learning/media/${ok.intent.media.id}/content`, headers: { authorization: `Bearer ${f.learnerT}`, "content-type": "application/octet-stream" }, payload: PNG });
  assert.equal(again.statusCode, 200);
  assert.equal(again.json().replayed, true);
  const different = await app.inject({ method: "PUT", url: `/api/learning/media/${ok.intent.media.id}/content`, headers: { authorization: `Bearer ${f.learnerT}`, "content-type": "application/octet-stream" }, payload: JPEG });
  assert.equal(different.statusCode, 409);

  const got = await api(f.teacherT, "GET", `/api/learning/media/${ok.intent.media.id}`);
  assert.equal(got.status, 200);
  assert.equal(got.headers["cache-control"], "private, no-store");
  assert.ok(Buffer.from(got.raw).equals(PNG));
  assert.equal((await api(f.strangerT, "GET", `/api/learning/media/${ok.intent.media.id}`)).status, 403);

  const wrongDigest = await api(f.learnerT, "POST", `/api/learning/projects/${pid}/media/intents`, { uploadKey: randomUUID(), kind: "photo", mime: "image/png", bytes: PNG.length, sha256: "0".repeat(64) });
  const wd = await app.inject({ method: "PUT", url: `/api/learning/media/${wrongDigest.body.media.id}/content`, headers: { authorization: `Bearer ${f.learnerT}`, "content-type": "application/octet-stream" }, payload: PNG });
  assert.equal(wd.statusCode, 422);
  assert.equal(wd.json().error.code, "media_digest_mismatch");
  const mismatch = await uploadPhoto(f, pid, JPEG, "image/png");
  assert.equal(mismatch.put.status, 422);
  assert.equal(mismatch.put.body.error.code, "media_content_mismatch");

  // Production with no scanner fails closed: held, never attachable.
  scanVerdict = { status: "unavailable", reason: "scanner_unavailable" };
  try {
    const held = await uploadPhoto(f, pid, JPEG, "image/jpeg");
    assert.equal(held.put.status, 202);
    assert.equal(held.put.body.media.status, "pending_validation");
    assert.equal(held.put.body.held.reason, "scanner_unavailable");
    const a = await newArtifact(f, pid);
    const attach = await save(f, a.id, null, [{ id: "m1", type: "media", mediaId: held.intent.media.id }], f.learnerT, { mediaIds: [held.intent.media.id] });
    assert.equal(attach.status, 409);
    assert.equal(attach.body.error.code, "media_not_ready");
  } finally {
    scanVerdict = { status: "skipped" };
  }

  // Upload-after-erasure fence: the row disappears while bytes are in flight.
  const fenced = await api(f.learnerT, "POST", `/api/learning/projects/${pid}/media/intents`, { uploadKey: randomUUID(), kind: "photo", mime: "image/png", bytes: PNG.length, sha256: sha(PNG) });
  onPut = async () => {
    await db.delete(s.learnerProjectMedia).where(drizzle.eq(s.learnerProjectMedia.id, fenced.body.media.id));
  };
  try {
    const put = await app.inject({ method: "PUT", url: `/api/learning/media/${fenced.body.media.id}/content`, headers: { authorization: `Bearer ${f.learnerT}`, "content-type": "application/octet-stream" }, payload: PNG });
    assert.equal(put.statusCode, 404);
  } finally {
    onPut = null;
  }
  const [{ storageKey }] = await db.select({ storageKey: s.learnerMediaDeletionTasks.storageKey }).from(s.learnerMediaDeletionTasks).where(drizzle.eq(s.learnerMediaDeletionTasks.reason, "upload_after_erasure")).limit(1);
  assert.equal(await storage.get(storageKey), null, "no orphan object outlives an erased learner");

  const del = await api(f.learnerT, "DELETE", `/api/learning/media/${ok.intent.media.id}`);
  assert.equal(del.status, 200);
  assert.equal(del.body.media.status, "deleted");
  assert.equal((await api(f.learnerT, "GET", `/api/learning/media/${ok.intent.media.id}`)).status, 409);
});

test("media deletion drain: confirmed delete or already-absent completes; failures back off then go to review", { skip: SKIP }, () => withMediaDrainLock(async () => {
  const f = await seed();
  const { drainMediaDeletionTasksOnce, MEDIA_DELETION_MAX_ATTEMPTS } = await import("../src/services/projects/media-deletion.js");
  const p = await newProject(f);
  const up = await uploadPhoto(f, p.project.id);
  const [row] = await db.select().from(s.learnerProjectMedia).where(drizzle.eq(s.learnerProjectMedia.id, up.intent.media.id));
  await api(f.learnerT, "DELETE", `/api/learning/media/${row.id}`);
  const absentKey = `projects/${f.tenantId}/${randomUUID()}`;
  await db.insert(s.learnerMediaDeletionTasks).values({ tenantId: f.tenantId, storageKey: absentKey, reason: "erasure" });
  const stats = await drainMediaDeletionTasksOnce(db, storage, { limit: 500 });
  assert.ok(stats.deleted >= 1 && stats.absent >= 1, JSON.stringify(stats));
  assert.equal(await storage.get(row.storageKey), null);
  const done = await db.select().from(s.learnerMediaDeletionTasks).where(drizzle.inArray(s.learnerMediaDeletionTasks.storageKey, [row.storageKey, absentKey]));
  assert.ok(done.every((t: any) => t.status === "deleted"));

  const failingKey = `projects/${f.tenantId}/${randomUUID()}`;
  // One clock: the task is due at exactly the instant the simulated drains
  // start from (a DB now() default carries microseconds a JS Date cannot, so
  // a same-millisecond first drain could otherwise skip it).
  let now = new Date();
  await db.insert(s.learnerMediaDeletionTasks).values({ tenantId: f.tenantId, storageKey: failingKey, reason: "erasure", nextRetryAt: now });
  const broken = { ...storage, delete: async () => { throw new Error("bucket unavailable"); } };
  for (let i = 0; i < MEDIA_DELETION_MAX_ATTEMPTS; i++) {
    await drainMediaDeletionTasksOnce(db, broken, { limit: 500, now });
    now = new Date(now.getTime() + 7 * 3_600_000);
  }
  const [failed] = await db.select().from(s.learnerMediaDeletionTasks).where(drizzle.eq(s.learnerMediaDeletionTasks.storageKey, failingKey));
  assert.equal(failed.status, "review");
  assert.equal(failed.attempts, MEDIA_DELETION_MAX_ATTEMPTS);
  assert.match(failed.lastError, /bucket unavailable/);
}));

test("A08: portfolio share pins the chosen revision; revoke, relationship loss, unrelated adults and link expiry", { skip: SKIP }, async () => {
  const f = await seed();
  const p = await newProject(f);
  const a = await newArtifact(f, p.project.id);
  const photo = await uploadPhoto(f, p.project.id);
  const mid = photo.intent.media.id;
  const r1 = await save(f, a.id, null, [text("b1", "My cell model."), { id: "m1", type: "media", mediaId: mid }], f.learnerT, { mediaIds: [mid] });
  assert.equal(r1.status, 201);

  const parentCannotCurate = await api(f.parentT, "POST", `/api/learning/learners/${f.learnerId}/portfolio/entries`, { clientRequestId: randomUUID(), artifactId: a.id, revisionId: r1.body.revision.id, title: "x" });
  assert.equal(parentCannotCurate.status, 403);
  const entry = await api(f.learnerT, "POST", `/api/learning/learners/${f.learnerId}/portfolio/entries`, { clientRequestId: randomUUID(), artifactId: a.id, revisionId: r1.body.revision.id, title: "My cell guide" });
  assert.equal(entry.status, 201);
  assert.equal(entry.body.entry.status, "private", "private is the default");
  const eid = entry.body.entry.id;

  const preview = await api(f.learnerT, "POST", `/api/learning/portfolio/entries/${eid}/shares/preview`, { audience: "care_team" });
  assert.equal(preview.status, 200);
  assert.deepEqual(preview.body.members.map((m: any) => m.userId), [f.caregiverId]);
  assert.equal(preview.body.revision.id, r1.body.revision.id);
  assert.match(preview.body.copyNotice, /cannot take that copy back/);
  const share = await api(f.learnerT, "POST", `/api/learning/portfolio/entries/${eid}/shares`, { clientRequestId: randomUUID(), audience: "care_team" });
  assert.equal(share.status, 201);
  const guardianShare = await api(f.learnerT, "POST", `/api/learning/portfolio/entries/${eid}/shares`, { clientRequestId: randomUUID(), audience: "guardians" });
  assert.equal(guardianShare.status, 201);
  const sid = share.body.share.id;

  // The learner keeps editing privately: the share still shows the chosen version.
  const r2 = await save(f, a.id, r1.body.revision.id, [text("b1", "My cell model, now with labels."), { id: "m1", type: "media", mediaId: mid }], f.learnerT, { mediaIds: [mid] });
  assert.equal(r2.status, 201);
  const read = await api(f.caregiverT, "GET", `/api/learning/portfolio/shares/${sid}`);
  assert.equal(read.status, 200);
  assert.equal(read.body.revision.id, r1.body.revision.id);
  assert.equal(read.body.revision.content.blocks[0].text, "My cell model.");
  const list = await api(f.learnerT, "GET", `/api/learning/learners/${f.learnerId}/portfolio/entries`);
  assert.equal(list.body.entries[0].newerVersionAvailable, true);

  // Temporary media link: bound to share, media and viewer; expires.
  const link = read.body.media[0].link.href;
  const fetched = await api(f.caregiverT, "GET", link);
  assert.equal(fetched.status, 200);
  assert.ok(Buffer.from(fetched.raw).equals(PNG));
  assert.equal((await api(f.parentT, "GET", link)).status, 404, "the parent is not in the care-team share's audience");
  const tampered = link.replace(/token=([^&]+)/, (_: string, t: string) => `token=${encodeURIComponent(decodeURIComponent(t).slice(0, -2) + "xx")}`);
  assert.equal((await api(f.caregiverT, "GET", tampered)).status, 403);
  const { mintMediaLinkToken } = await import("../src/services/projects/sharing.js");
  const old = mintMediaLinkToken(sid, mid, f.caregiverId, new Date(Date.now() - 10 * 60_000))!;
  const expired = await api(f.caregiverT, "GET", `/api/learning/portfolio/shares/${sid}/media/${mid}?token=${encodeURIComponent(old.token)}`);
  assert.equal(expired.status, 410);
  assert.equal(expired.body.error.code, "media_link_expired");
  const other = await uploadPhoto(f, p.project.id, JPEG, "image/jpeg");
  const outside = mintMediaLinkToken(sid, other.intent.media.id, f.caregiverId)!;
  assert.equal((await api(f.caregiverT, "GET", `/api/learning/portfolio/shares/${sid}/media/${other.intent.media.id}?token=${encodeURIComponent(outside.token)}`)).status, 404, "media outside the pinned revision is never served");

  // Unrelated adult and the teacher (not in this audience) see nothing.
  assert.equal((await api(f.strangerT, "GET", `/api/learning/portfolio/shares/${sid}`)).status, 404);
  assert.equal((await api(f.teacherT, "GET", `/api/learning/portfolio/shares/${sid}`)).status, 404);
  const mine = await api(f.caregiverT, "GET", `/api/learning/portfolio/shared-with-me?learnerId=${f.learnerId}`);
  assert.deepEqual(mine.body.shares.map((x: any) => x.id), [sid]);

  // The caregiver relationship ends: access ends on the next read.
  await db.update(s.learnerCaregivers).set({ status: "REVOKED" }).where(drizzle.eq(s.learnerCaregivers.id, f.caregiverLinkId));
  assert.equal((await api(f.caregiverT, "GET", `/api/learning/portfolio/shares/${sid}`)).status, 404);

  // The learner revokes the guardian share: the parent gets an honest "ended".
  const gsid = guardianShare.body.share.id;
  assert.equal((await api(f.parentT, "GET", `/api/learning/portfolio/shares/${gsid}`)).status, 200);
  const revoke = await api(f.learnerT, "POST", `/api/learning/portfolio/shares/${gsid}/revoke`);
  assert.equal(revoke.status, 200);
  assert.equal(revoke.body.share.status, "revoked");
  const after = await api(f.parentT, "GET", `/api/learning/portfolio/shares/${gsid}`);
  assert.equal(after.status, 410);
  assert.equal(after.body.error.code, "share_revoked");

  const exported = await api(f.parentT, "GET", `/api/learning/learners/${f.learnerId}/portfolio/export`);
  assert.equal(exported.status, 200);
  assert.equal(exported.body.entries[0].revision.id, r1.body.revision.id);
  assert.equal(exported.body.entries[0].media[0].id, mid);
  assert.ok(!JSON.stringify(exported.body).includes("storageKey"), "internal locators never leave the service");
  assert.equal((await api(f.teacherT, "GET", `/api/learning/learners/${f.learnerId}/portfolio/export`)).status, 403);
});

test("workload: each active project contributes exactly its next open milestone under a stable identity", { skip: SKIP }, async () => {
  const f = await seed();
  const { listProjectWorkItems } = await import("../src/services/projects/workload.js");
  const p = await newProject(f);
  const items = await listProjectWorkItems(db, f.learnerId, f.tenantId);
  assert.equal(items.length, 1);
  const first = p.milestones[0];
  assert.equal(items[0].id, `project-milestone:${p.project.id}:${first.id}`);
  assert.equal(items[0].minutes, 20);
  assert.equal(items[0].required, false);
  const done = await api(f.learnerT, "PATCH", `/api/learning/milestones/${first.id}`, { expectedVersion: first.version, status: "done" });
  assert.equal(done.status, 200);
  const next = await listProjectWorkItems(db, f.learnerId, f.tenantId);
  assert.equal(next[0].milestoneId, p.milestones[1].id);
  const route = await api(f.parentT, "GET", `/api/learning/learners/${f.learnerId}/projects/work-items`);
  assert.deepEqual(route.body.items.map((i: any) => i.id), next.map((i) => i.id));
  await api(f.learnerT, "PATCH", `/api/learning/projects/${p.project.id}`, { expectedVersion: 1, status: "paused" });
  assert.equal((await listProjectWorkItems(db, f.learnerId, f.tenantId)).length, 0, "paused projects add no work");
});

test("flag off refuses new work but reads, revocation and export keep working", { skip: SKIP }, async () => {
  const f = await seed();
  const p = await newProject(f);
  const a = await newArtifact(f, p.project.id);
  const r1 = await save(f, a.id, null, [text("b1", "Kept safe.")]);
  const entry = await api(f.learnerT, "POST", `/api/learning/learners/${f.learnerId}/portfolio/entries`, { clientRequestId: randomUUID(), artifactId: a.id, revisionId: r1.body.revision.id, title: "Safe" });
  const share = await api(f.learnerT, "POST", `/api/learning/portfolio/entries/${entry.body.entry.id}/shares`, { clientRequestId: randomUUID(), audience: "guardians" });
  process.env.AIVO_FEATURE_LEARNER_PROJECTS_PORTFOLIO = "false";
  try {
    const create = await api(f.learnerT, "POST", `/api/learning/learners/${f.learnerId}/projects`, { clientRequestId: randomUUID(), templateKey: "general-inquiry" });
    assert.equal(create.status, 503);
    assert.equal(create.body.error.code, "feature_disabled");
    assert.equal((await save(f, a.id, r1.body.revision.id, [text("b1", "no")])).status, 503);
    const read = await api(f.learnerT, "GET", `/api/learning/projects/${p.project.id}`);
    assert.equal(read.status, 200);
    assert.equal(read.body.artifacts[0].head.content.blocks[0].text, "Kept safe.");
    assert.equal((await api(f.learnerT, "PATCH", `/api/learning/projects/${p.project.id}`, { expectedVersion: 1, status: "paused" })).status, 200);
    assert.equal((await api(f.learnerT, "POST", `/api/learning/portfolio/shares/${share.body.share.id}/revoke`)).status, 200);
    assert.equal((await api(f.learnerT, "GET", `/api/learning/learners/${f.learnerId}/portfolio/export`)).status, 200);
  } finally {
    process.env.AIVO_FEATURE_LEARNER_PROJECTS_PORTFOLIO = "true";
  }
});

test("A20 (E2 slice): N5 export carries project work without locators; erasure removes it and queues the media bytes", { skip: SKIP }, () => withMediaDrainLock(async () => {
  // Minimal family (no teacher/caregiver links, which remain review_required
  // owners elsewhere and would correctly hold the receipt).
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(s.tenants).values({ name: `lx-e2-n5-${stamp}`, type: "B2C_FAMILY" }).returning();
  const [parent] = await db.insert(s.users).values({ tenantId: t.id, name: "Synthetic Parent", email: `lx-e2-n5-p-${stamp}@test.local`, role: "PARENT" }).returning();
  const [child] = await db.insert(s.users).values({ tenantId: t.id, name: "Synthetic Learner", email: `lx-e2-n5-l-${stamp}@test.local`, role: "LEARNER" }).returning();
  const [learner] = await db.insert(s.learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Synthetic Learner", gradeLevel: "7" }).returning();
  const f = { tenantId: t.id, learnerId: learner.id, learnerT: await signJWT({ sub: child.id, tenantId: t.id, role: "LEARNER" }) };
  const p = await newProject(f);
  const a = await newArtifact(f, p.project.id);
  const photo = await uploadPhoto(f, p.project.id);
  const r1 = await save(f, a.id, null, [text("b1", "My model"), { id: "m1", type: "media", mediaId: photo.intent.media.id }], f.learnerT, { mediaIds: [photo.intent.media.id] });
  const entry = await api(f.learnerT, "POST", `/api/learning/learners/${f.learnerId}/portfolio/entries`, { clientRequestId: randomUUID(), artifactId: a.id, revisionId: r1.body.revision.id, title: "Model" });
  assert.equal(entry.status, 201);
  const [mediaRow] = await db.select().from(s.learnerProjectMedia).where(drizzle.eq(s.learnerProjectMedia.id, photo.intent.media.id));

  const { learningData } = await import("../src/services/learning-data-lifecycle.js");
  const exported = await learningData(db, { subjectId: learner.id, tenantId: t.id });
  assert.equal(exported.counts.learner_projects, 1);
  assert.equal(exported.counts.learner_project_artifact_revisions, 1);
  assert.equal(exported.counts.learner_project_media, 1);
  assert.equal(exported.counts.learner_portfolio_entries, 1);
  assert.ok(!JSON.stringify(exported.bundle).includes(mediaRow.storageKey), "the export never discloses storage locators");

  const erased = await learningData(db, { subjectId: learner.id, tenantId: t.id }, true);
  assert.equal(erased.counts.learner_projects, 1);
  assert.equal(erased.counts.learner_media_deletion_queued, 1);
  const left = await db.select().from(s.learnerProjects).where(drizzle.eq(s.learnerProjects.learnerId, learner.id));
  assert.equal(left.length, 0);
  const [task] = await db.select().from(s.learnerMediaDeletionTasks).where(drizzle.eq(s.learnerMediaDeletionTasks.storageKey, mediaRow.storageKey));
  assert.equal(task.reason, "erasure");
  assert.ok(await storage.get(mediaRow.storageKey), "bytes remain until the drain confirms deletion");
  const { drainMediaDeletionTasksOnce } = await import("../src/services/projects/media-deletion.js");
  await drainMediaDeletionTasksOnce(db, storage, { limit: 500 });
  assert.equal(await storage.get(mediaRow.storageKey), null);
}));

test("coordinated-unit goal report: assigned goal first, one artifact counted once per goal, honest per-goal distribution", { skip: SKIP }, async () => {
  const f = await seed();
  // A teacher assignment authorizes the math objective (the PRIMARY goal); the template's science objective is a companion.
  await db.insert(s.teacherLessonAssignments).values({
    tenantId: f.tenantId, teacherId: f.teacherId, title: "Growing patterns", subject: "math", status: "active",
    learnerIds: [f.learnerId], objectiveSnapshot: { objectiveRef: "math.patterns.growing-rule" },
  } as any);
  const created = await newProject(f, f.teacherT, { objectiveRefs: ["science.cells.plant-animal", "math.patterns.growing-rule"] });
  const projectId = created.project.id;
  const a = await newArtifact(f, projectId);
  const rev = await save(f, a.id, null, [text("b1", "Plant cells have walls; the pattern grows by 3 each step.")]);
  assert.equal(rev.status, 201, JSON.stringify(rev.body));
  const revisionId = rev.body.revision.id;
  const review = (token: string, rubricKey: string, criterionKey: string, level: string) =>
    api(token, "POST", `/api/learning/revisions/${revisionId}/rubric-reviews`, { rubricKey, criterionKey, level });

  const templates = await import("../src/services/projects/templates.js");
  // Draft rubric first: recorded, listed as not eligible, never counted.
  assert.equal((await review(f.teacherT, "math-reasoning", "rule_stated", "secure")).body.review.evidenceClass, "not_eligible");
  let report = (await api(f.parentT, "GET", `/api/learning/projects/${projectId}/goal-report`)).body.report;
  const math0 = report.goals.find((g: any) => g.ref === "math.patterns.growing-rule");
  assert.equal(math0.status, "not_assessed");
  assert.ok(math0.notEligible[0].reasons.includes("rubric_not_reviewed"));

  templates.setRubricRegistryOverride(templates.listRubrics().map((r: any) => ({ ...r, reviewStatus: "reviewed" })));
  try {
    await review(f.teacherT, "math-reasoning", "rule_stated", "secure");
    await review(f.caregiverT, "math-reasoning", "rule_stated", "secure"); // older/other review of the same criterion → replaced, not added
    await review(f.teacherT, "math-reasoning", "justified", "developing"); // second criterion of the same objective → combined, not added
    await review(f.teacherT, "science-explanation", "structures_accurate", "not_yet");
    await review(f.teacherT, "communication-art", "clear_for_audience", "secure"); // feedback-only criterion → no goal
    const done = await api(f.teacherT, "PATCH", `/api/learning/projects/${projectId}`, { status: "completed", expectedVersion: created.project.version });
    report = (await api(f.parentT, "GET", `/api/learning/projects/${projectId}/goal-report`)).body.report;
    assert.equal(report.masteryWritten, false);
    assert.deepEqual(report.goals.map((g: any) => [g.ref, g.role]), [
      ["math.patterns.growing-rule", "assigned"],
      ["science.cells.plant-animal", "project"],
    ]);
    const math = report.goals[0];
    const science = report.goals[1];
    assert.equal(math.evidence.length, 1, "one artifact evidences the goal once");
    assert.deepEqual(math.evidence[0].criteria.map((c: any) => c.criterionKey).sort(), ["justified", "rule_stated"]);
    assert.equal(math.status, "partially_met", "secure on one criterion and developing on the other is not 'met'");
    assert.equal(science.status, "not_yet", "a well-done math part never lifts the science goal");
    if (done.status === 200) assert.equal(report.projectStatus, "completed");
    assert.ok(report.summary.notYet >= 1, "a completed project still shows the unmet goal");
    // Scoped: a stranger cannot read it.
    assert.notEqual((await api(f.strangerT, "GET", `/api/learning/projects/${projectId}/goal-report`)).status, 200);
  } finally {
    templates.setRubricRegistryOverride(null);
  }
});
