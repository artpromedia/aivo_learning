/**
 * Discovery release for learning-svc's remaining learner learning surfaces
 * (owner decision: a learner has no access to learning until discovery is
 * complete). The real app (`buildApp`) over real Postgres, the gate read
 * through `discovery_brain_gate` (migration 0433); every outbound call
 * (recognizer, brain, ai-svc) is stubbed at fetch and recorded.
 *
 *   - a learner with no discovery registry row is served as before;
 *   - a learner in discovery (managed, no approved revision) is answered
 *     409 { error: "discovery_review_required", state: "missing_brain" } on
 *     the math surface (task, launch, answer, artifact save, both legacy
 *     learner-keyed routes), the item bank serve, holiday-today and its item
 *     marks, projects (create, edit, milestones, artifacts, revisions,
 *     reconcile, media intent and upload, suggestion decision, tutor
 *     context), offline (catalog, grant — its replay included — asset
 *     download, ready, reconcile), the scratch pad (create, re-open,
 *     autosave, submit, recognize, confirm), the classroom join, entry
 *     checks (offer, read, access check, attempts, resume, complete),
 *     enrichment (offer, progress), the learning path (init, refresh,
 *     advance), the lesson-shell satellites (support delivery, reconcile,
 *     explainer, representations, engagement events) and co-learning (start,
 *     accept) — with nothing created, scored, recorded or sent out;
 *   - the mission stays readable (it carries the discovery projection the
 *     home uses to launch discovery) but offers no learning and names the
 *     hold; the reads left open still answer;
 *   - the same learner, once the discovery is approved, is served again;
 *   - a gate that cannot be read serves nothing (503
 *     discovery_release_unavailable).
 *
 * LABEL: ci-local-synthetic. Synthetic learners only.
 */
process.env.NODE_ENV = "test";
process.env.INTERNAL_SERVICE_TOKEN = "drl-internal-token";
process.env.AIVO_FEATURE_LEARNER_PROJECTS_PORTFOLIO = "true";
process.env.AIVO_FEATURE_OFFLINE_LEARNING_PACKAGES = "true";
process.env.AIVO_FEATURE_HOLIDAY_PLANS = "true";
process.env.AIVO_FEATURE_CLASSROOM_LIVE_SESSIONS = "true";
process.env.AIVO_FEATURE_CO_LEARNING_COACH = "true";
process.env.AIVO_FEATURE_PROBLEM_SESSION_LEDGER = "false";

import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { approveDiscovery, gateOf, manageDiscovery } from "./helpers/discovery-release.js";
import { bootHarness, call, seedFamily, type Family, type Harness } from "./helpers/k12-7-harness.js";

const SKIP = dbSuiteSkip();
const HELD = { error: "discovery_review_required", state: "missing_brain" };
const UNAVAILABLE = { error: "Learning could not be opened right now. Please try again.", code: "discovery_release_unavailable", retryable: true };
const SERVICE = { "x-service-token": "drl-internal-token", "x-internal-service": "content-tooling" };
const TUTOR = (tenantId: string) => ({ "x-service-token": "drl-internal-token", "x-internal-service": "tutor-svc", "x-tenant-id": tenantId });
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("synthetic-png-body")]);
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

let h: Harness;
const realFetch = globalThis.fetch;
/** Every outbound call (recognizer, brain, ai-svc, …) by path. */
let outbound: string[] = [];

before(async () => {
  if (SKIP) return;
  h = await bootHarness();
  globalThis.fetch = (async (input: any) => {
    const url = String(input?.url ?? input);
    try {
      outbound.push(new URL(url).pathname);
    } catch {
      outbound.push(url);
    }
    return new Response(JSON.stringify({ error: "unavailable in test" }), { status: 503, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
});
after(async () => {
  if (SKIP) return;
  globalThis.fetch = realFetch;
  await h.close();
});
beforeEach(() => {
  outbound = [];
});

type Res = { status: number; body: any; raw: string };
/** A service-token call (no bearer). */
async function svc(method: string, url: string, payload: unknown, headers: Record<string, string>): Promise<Res> {
  const res = await h.app.inject({ method, url, headers, payload: payload as any });
  let body: any = null;
  try {
    body = res.json();
  } catch {
    body = res.body;
  }
  return { status: res.statusCode, body, raw: String(res.body) };
}
const isHeld = (r: Res) => r.status === 409 && r.body?.error === HELD.error && r.body?.state === HELD.state;
const today = () => new Date().toISOString().slice(0, 10);

/* --------------------------------- fixtures -------------------------------- */

interface Served {
  attemptId: string;
  taskId: string;
  taskVersion: number;
  planId: string;
  itemId: string;
  projectId: string;
  milestoneId: string;
  artifactId: string;
  revisionId: string;
  mediaId: string;
  suggestionId: string;
  packageId: string;
  grantId: string;
  deviceId: string;
  grantClientRequestId: string;
  scratchSessionId: string;
  lessonSessionId: string;
  coLearningSessionId: string;
}

async function offlinePackage(tag: string): Promise<string> {
  const key = `drl-${tag}-${randomUUID().slice(0, 8)}`;
  const AUDIO = Buffer.from(`drl-narration-${key}`.repeat(20));
  const created = await svc("POST", "/api/learning/offline/packages", {
    packageKey: key,
    version: 1,
    title: "Plant and animal cells",
    subjectKey: "science",
    objectiveRefs: [{ ref: "MS-LS1-2", label: "Cells have parts that do different jobs" }],
    languages: ["en"],
    accessModes: ["standard", "read_aloud"],
    supportedInteractions: ["choice", "tap"],
    localFeedback: "practice_only",
    stagePlan: {
      title: "Cells",
      objective: "Name the parts of a cell",
      beats: [
        {
          id: "check-1",
          type: "interaction",
          narration: "Which part holds the instructions?",
          surface: {
            id: "s-check-1",
            type: "choice_grid",
            prompt: "Which part of the cell holds its instructions?",
            accessibility: { altText: "Choose the part that holds the instructions", keyboardAlternative: true, reduceMotionSafe: true },
            choices: [
              { id: "a", label: "nucleus", correct: true },
              { id: "b", label: "cell wall", correct: false },
            ],
            gradingKey: { kind: "recall_cloze", rubricVersion: "recall-cloze/1" },
          },
        },
      ],
    },
    assets: [{ assetId: "narration-en", kind: "audio", mime: "audio/mp4", required: true, servesAccessModes: ["read_aloud"], language: "en", contentBase64: AUDIO.toString("base64") }],
    validDays: 14,
    maxOfflineHours: 72,
    reviewStatus: "reviewed",
  }, SERVICE);
  assert.equal(created.status, 201, created.raw.slice(0, 400));
  const approved = await svc("POST", `/api/learning/offline/packages/${created.body.package.packageId}/approve`, {}, SERVICE);
  assert.equal(approved.status, 200, approved.raw.slice(0, 400));
  return created.body.package.packageId;
}

/** Serve the (still unmanaged) learner once on every surface, keeping the ids the held routes act on. */
async function served(fam: Family): Promise<Served> {
  const L = fam.learnerToken;
  // Math surface: a resolved task (an attempt).
  const task = await call(h, L, "GET", `/api/learning/surfaces/math/task?learnerId=${fam.learnerId}`);
  assert.equal(task.status, 200, task.raw.slice(0, 400));
  // Holiday plan: an active plan with an item today.
  const [plan] = await h.db.insert(h.dbm.holidayLearningPlans).values({
    tenantId: fam.tenantId, learnerId: fam.learnerId, status: "ACTIVE", startDate: today(), endDate: today(), timezone: "UTC",
  } as any).returning();
  const [item] = await h.db.insert(h.dbm.holidayLearningPlanItems).values({
    planId: plan.id, plannedDate: today(), subject: "math", activityType: "practice", minutes: 10, requiredOrOptional: "required",
  } as any).returning();
  // Project work: a project, a milestone, an artifact with a revision, a media intent, a tutor suggestion.
  const project = await call(h, L, "POST", `/api/learning/learners/${fam.learnerId}/projects`, { clientRequestId: randomUUID(), title: "My cell guide", drivingQuestion: "What are cells made of?" });
  assert.equal(project.status, 201, project.raw.slice(0, 400));
  const projectId = project.body.project.id;
  const milestone = await call(h, L, "POST", `/api/learning/projects/${projectId}/milestones`, { title: "Draw a cell" });
  assert.equal(milestone.status, 201, milestone.raw.slice(0, 400));
  const artifact = await call(h, L, "POST", `/api/learning/projects/${projectId}/artifacts`, { clientRequestId: randomUUID(), kind: "mixed", title: "Cell guide" });
  assert.equal(artifact.status, 201, artifact.raw.slice(0, 400));
  const artifactId = artifact.body.artifact.id;
  const revision = await call(h, L, "POST", `/api/learning/artifacts/${artifactId}/revisions`, { clientRevisionId: randomUUID(), baseRevisionId: null, content: { blocks: [{ id: "b1", type: "text", text: "Cells are small." }] }, mediaIds: [], deviceId: "tablet-1" });
  assert.equal(revision.status, 201, revision.raw.slice(0, 400));
  const revisionId = revision.body.revision.id;
  const media = await call(h, L, "POST", `/api/learning/projects/${projectId}/media/intents`, { uploadKey: randomUUID(), kind: "photo", mime: "image/png", bytes: PNG.length, sha256: sha(PNG), altText: "My clay cell" });
  assert.equal(media.status, 201, media.raw.slice(0, 400));
  const suggestion = await svc("POST", `/api/learning/artifacts/${artifactId}/suggestions`, { clientRequestId: randomUUID(), baseRevisionId: revisionId, kind: "insert", blockId: "b1", proposedText: "Plant cells have a wall.", tutorSlug: "spark", rationale: "Adds a difference" }, TUTOR(fam.tenantId));
  assert.equal(suggestion.status, 201, suggestion.raw.slice(0, 400));
  // Offline: an approved package and a grant on this device.
  const packageId = await offlinePackage("pkg");
  const deviceId = `drl-dev-${randomUUID().slice(0, 8)}`;
  const grantClientRequestId = `drl-grant-${randomUUID().slice(0, 8)}`;
  const grant = await call(h, L, "POST", "/api/learning/offline/grants", { clientRequestId: grantClientRequestId, learnerId: fam.learnerId, packageId, deviceId, platform: "android" });
  assert.equal(grant.status, 201, grant.raw.slice(0, 400));
  // Scratch pad: a session.
  const scratch = await call(h, L, "POST", "/api/learning/scratch-pad/sessions", { learnerId: fam.learnerId, mode: "math_grid", recognitionPolicy: "scored", tutorKey: "nova" });
  assert.equal(scratch.status, 201, scratch.raw.slice(0, 400));
  // A lesson-shell run row (the satellites and co-learning act on one) and an adult's co-learning offer.
  const [lesson] = await h.db.insert(h.dbm.lessonSessions).values({
    tenantId: fam.tenantId, learnerId: fam.learnerId, tutorSku: "NOVA", subject: "math", status: "IN_PROGRESS", sessionData: {},
  } as any).returning();
  const [offer] = await h.db.insert(h.dbm.coLearningSessions).values({
    tenantId: fam.tenantId, learnerId: fam.learnerId, lessonSessionId: lesson.id, status: "invited", mode: "paired_device",
    initiatedBy: "adult", createdByUserId: fam.parentId, invitedAdultUserId: fam.parentId, inviteExpiresAt: new Date(Date.now() + 600_000),
  } as any).returning();
  return {
    attemptId: task.body.attemptId,
    taskId: task.body.task.taskId,
    taskVersion: task.body.taskVersion,
    planId: plan.id,
    itemId: item.id,
    projectId,
    milestoneId: milestone.body.milestone.id,
    artifactId,
    revisionId,
    mediaId: media.body.media.id,
    suggestionId: suggestion.body.suggestion.id,
    packageId,
    grantId: grant.body.grant.grantId ?? grant.body.manifest.grantId,
    deviceId,
    grantClientRequestId,
    scratchSessionId: scratch.body.session.id,
    lessonSessionId: lesson.id,
    coLearningSessionId: offer.id,
  };
}

/* ------------------------------ gated requests ----------------------------- */

type Run = () => Promise<Res>;

/** One request per newly gated route. */
function routes(fam: Family, s: Served, target: (token: string, method: string, url: string, payload?: unknown, headers?: Record<string, string>) => Promise<Res>): Record<string, Run> {
  const L = fam.learnerToken;
  const P = fam.parentToken;
  const learnerId = fam.learnerId;
  const anyId = "00000000-0000-4000-8000-000000000001";
  const ec = `/api/learning/learners/${learnerId}/entry-check`;
  return {
    "math task": () => target(L, "GET", `/api/learning/surfaces/math/task?learnerId=${learnerId}`),
    "math launch": () => target(L, "POST", "/api/learning/surfaces/math/launch", { learnerId, assignmentId: anyId, taskId: s.taskId, taskVersion: s.taskVersion }),
    "math answer": () => target(L, "POST", `/api/learning/surfaces/math/attempts/${s.attemptId}/answer`, { taskId: s.taskId, taskVersion: s.taskVersion, response: { expr: "1/2" } }, { "idempotency-key": "drl-answer-1" }),
    "math artifact save": () => target(L, "PUT", `/api/learning/surfaces/artifacts/${s.attemptId}`, { expectedVersion: 0, artifact: { schemaVersion: "math-surface-artifact/1", complete: false, strokes: [{ tool: "pen", points: [{ x: 1, y: 2 }] }] } }),
    "legacy surface read": () => target(L, "GET", `/api/learning/surfaces/${learnerId}`),
    "legacy surface capture": () => target(L, "POST", `/api/learning/surfaces/${learnerId}`, { surface: "ink", payload: { strokes: 2 } }),
    "item serve (learner)": () => target(L, "GET", "/api/learning/domain-items/serve?itemKey=drl-item&version=1"),
    "item serve (named learner)": () => target(P, "GET", `/api/learning/domain-items/serve?itemKey=drl-item&version=1&learnerId=${learnerId}`),
    "holiday today": () => target(L, "GET", `/api/learning/learners/${learnerId}/holiday-today`),
    "holiday start": () => target(L, "POST", `/api/learning/holiday-plans/${s.planId}/items/${s.itemId}/start`, {}),
    "holiday complete": () => target(L, "POST", `/api/learning/holiday-plans/${s.planId}/items/${s.itemId}/complete`, {}),
    "holiday skip": () => target(L, "POST", `/api/learning/holiday-plans/${s.planId}/items/${s.itemId}/skip`, {}),
    "project create": () => target(L, "POST", `/api/learning/learners/${learnerId}/projects`, { clientRequestId: randomUUID(), title: "Another", drivingQuestion: "Why?" }),
    "project edit": () => target(L, "PATCH", `/api/learning/projects/${s.projectId}`, { expectedVersion: 1, title: "Renamed" }),
    "milestone add": () => target(L, "POST", `/api/learning/projects/${s.projectId}/milestones`, { title: "Label the parts" }),
    "milestone edit": () => target(L, "PATCH", `/api/learning/milestones/${s.milestoneId}`, { expectedVersion: 1, status: "in_progress" }),
    "artifact add": () => target(L, "POST", `/api/learning/projects/${s.projectId}/artifacts`, { clientRequestId: randomUUID(), kind: "mixed", title: "Second" }),
    "revision save": () => target(L, "POST", `/api/learning/artifacts/${s.artifactId}/revisions`, { clientRevisionId: randomUUID(), baseRevisionId: s.revisionId, content: { blocks: [{ id: "b1", type: "text", text: "Cells are tiny." }] }, mediaIds: [], deviceId: "tablet-1" }),
    "revision reconcile": () => target(L, "POST", `/api/learning/artifacts/${s.artifactId}/reconcile`, { clientRevisionId: randomUUID(), keepRevisionIds: [s.revisionId], expectedVersion: 1, content: { blocks: [] } }),
    "media intent": () => target(L, "POST", `/api/learning/projects/${s.projectId}/media/intents`, { uploadKey: randomUUID(), kind: "photo", mime: "image/png", bytes: PNG.length, sha256: sha(PNG) }),
    "media upload": () => target(L, "PUT", `/api/learning/media/${s.mediaId}/content`, PNG, { "content-type": "image/png" }),
    "suggestion decision": () => target(L, "POST", `/api/learning/suggestions/${s.suggestionId}/decision`, { decision: "reject" }),
    "project tutor context": () => target(L, "GET", `/api/learning/projects/${s.projectId}/tutor-context`),
    "offline catalog": () => target(L, "GET", `/api/learning/offline/catalog?learnerId=${learnerId}`),
    "offline grant (replay)": () => target(L, "POST", "/api/learning/offline/grants", { clientRequestId: s.grantClientRequestId, learnerId, packageId: s.packageId, deviceId: s.deviceId, platform: "android" }),
    "offline grant (new)": () => target(L, "POST", "/api/learning/offline/grants", { clientRequestId: `drl-new-${randomUUID().slice(0, 8)}`, learnerId, packageId: s.packageId, deviceId: `${s.deviceId}-2`, platform: "android" }),
    "offline asset": () => target(L, "GET", `/api/learning/offline/grants/${s.grantId}/assets/lesson`, undefined, { "x-aivo-device-id": s.deviceId }),
    "offline ready": () => target(L, "POST", `/api/learning/offline/grants/${s.grantId}/ready`, { deviceId: s.deviceId, verified: [] }),
    "offline reconcile": () => target(L, "POST", `/api/learning/offline/grants/${s.grantId}/reconcile`, { deviceId: s.deviceId, ops: [] }),
    "scratch create": () => target(L, "POST", "/api/learning/scratch-pad/sessions", { learnerId, mode: "math_grid", recognitionPolicy: "scored", tutorKey: "nova" }),
    "scratch re-open": () => target(L, "PATCH", `/api/learning/scratch-pad/sessions/${s.scratchSessionId}`, { prompt: "new prompt" }),
    "scratch autosave": () => target(L, "POST", `/api/learning/scratch-pad/sessions/${s.scratchSessionId}/autosave`, { pageId: randomUUID(), seq: 1, strokes: [] }),
    "scratch submit": () => target(L, "POST", `/api/learning/scratch-pad/sessions/${s.scratchSessionId}/submit`, {}),
    "scratch recognize": () => target(L, "POST", `/api/learning/scratch-pad/sessions/${s.scratchSessionId}/recognize`, { recognitionType: "math", expected: "7" }),
    "scratch confirm": () => target(L, "POST", `/api/learning/scratch-pad/sessions/${s.scratchSessionId}/confirm`, { recognitionId: randomUUID() }),
    "classroom join": () => target(L, "POST", `/api/learning/classroom-sessions/${anyId}/join`, {}),
    "entry check offer": () => target(L, "POST", ec, { domain: "music" }),
    "entry check read": () => target(L, "GET", `${ec}/${anyId}`),
    "entry check access": () => target(L, "PATCH", `${ec}/${anyId}/access-check`, { audio: "ok" }),
    "entry check attempt": () => target(L, "POST", `${ec}/${anyId}/attempts`, { attemptKey: "a1", taskId: "t1", choiceId: "c1" }),
    "entry check resume": () => target(L, "POST", `${ec}/${anyId}/resume`, {}),
    "entry check complete": () => target(L, "POST", `${ec}/${anyId}/complete`, {}),
    "enrichment offer": () => target(L, "GET", `/api/learning/learners/${learnerId}/enrichment`),
    "enrichment progress": () => target(L, "POST", `/api/learning/learners/${learnerId}/enrichment/drl-content/progress`, { offerId: "o1", activityKind: "reading_chapter", position: 1 }),
    "path init": () => target(L, "POST", `/api/learning/path/${learnerId}/math/init`, {}),
    "path refresh": () => target(L, "POST", `/api/learning/path/${learnerId}/math/refresh-topics`, {}),
    "path advance": () => target(L, "POST", `/api/learning/path/${learnerId}/math/advance`, {}),
    "support delivery": () => target(L, "POST", `/api/learning/lesson-shell/${s.lessonSessionId}/support-delivery`, { supportKey: "read_aloud", state: "presented", supportsRevision: 0, clientEventId: "drl-sd-1" }),
    "support reconcile": () => target(L, "POST", `/api/learning/lesson-shell/${s.lessonSessionId}/reconcile`, {}),
    "explainer request": () => target(L, "POST", `/api/learning/lesson-shell/${s.lessonSessionId}/explainer/expanded`, { purpose: "preview" }),
    "explainer read": () => target(L, "GET", `/api/learning/lesson-shell/${s.lessonSessionId}/explainer/expanded?purpose=preview`),
    "explainer media": () => target(L, "GET", `/api/learning/lesson-shell/${s.lessonSessionId}/explainer/media/${anyId}`),
    "representation offers": () => target(L, "GET", `/api/learning/lesson-shell/${s.lessonSessionId}/representations?stepId=s1&planVersion=1`),
    "representation request": () => target(L, "POST", `/api/learning/lesson-shell/${s.lessonSessionId}/representations`, { requestId: "drl-rep-1", stepId: "s1", planVersion: 1, contentVersion: "v1", kind: "plain_example" }),
    "representation receipt": () => target(L, "GET", `/api/learning/lesson-shell/${s.lessonSessionId}/representations/drl-rep-1`),
    "representation apply": () => target(L, "POST", `/api/learning/lesson-shell/${s.lessonSessionId}/representations/drl-rep-1/apply`, { revisionId: "r1", planVersion: 1 }),
    "engagement events": () => target(L, "POST", `/api/learning/lesson-shell/${s.lessonSessionId}/engagement-events`, { contractVersion: "lesson-engagement-events.v1", runId: s.lessonSessionId, events: [{ type: "x" }] }, { "idempotency-key": "drl-eng-1" }),
    "co-learning start": () => target(L, "POST", "/api/learning/co-learning/sessions", { clientRequestId: randomUUID(), lessonSessionId: s.lessonSessionId, mode: "paired_device" }),
    "co-learning accept": () => target(L, "POST", `/api/learning/co-learning/sessions/${s.coLearningSessionId}/accept`, {}),
  };
}

const onApp = (token: string, method: string, url: string, payload?: unknown, headers: Record<string, string> = {}) => call(h, token, method, url, payload, headers);

/** The learner's rows on every table these routes write, and the rows the served flow made. */
async function writes(fam: Family, s: Served) {
  const counts: Record<string, number> = {};
  for (const table of [
    "math_surface_attempts", "math_surface_artifacts", "surface_submissions", "scratch_pad_sessions", "learner_projects",
    "learner_project_milestones", "learner_project_artifacts", "learner_project_artifact_revisions", "learner_project_media",
    "offline_package_grants", "entry_check_sessions", "learner_enrichment_sessions", "learning_paths",
    "classroom_session_participants", "co_learning_sessions", "lesson_sessions", "lesson_representation_requests",
  ]) {
    const res = await h.db.execute(sql`SELECT count(*)::int AS n FROM ${sql.raw(table)} WHERE learner_id::text = ${fam.learnerId}`);
    counts[table] = Number((Array.isArray(res) ? res : res.rows)[0].n);
  }
  const one = async (q: any) => {
    const res = await h.db.execute(q);
    return (Array.isArray(res) ? res : res.rows)[0];
  };
  return {
    counts,
    attempt: await one(sql`SELECT status, verdict FROM math_surface_attempts WHERE id::text = ${s.attemptId}`),
    item: await one(sql`SELECT status FROM holiday_learning_plan_items WHERE id::text = ${s.itemId}`),
    project: await one(sql`SELECT title, version, status FROM learner_projects WHERE id::text = ${s.projectId}`),
    milestone: await one(sql`SELECT status, version FROM learner_project_milestones WHERE id::text = ${s.milestoneId}`),
    media: await one(sql`SELECT status FROM learner_project_media WHERE id::text = ${s.mediaId}`),
    suggestion: await one(sql`SELECT status FROM learner_project_suggestions WHERE id::text = ${s.suggestionId}`),
    grant: await one(sql`SELECT status FROM offline_package_grants WHERE id::text = ${s.grantId}`),
    scratch: await one(sql`SELECT status, prompt, updated_at FROM scratch_pad_sessions WHERE id::text = ${s.scratchSessionId}`),
    lesson: await one(sql`SELECT status, session_data FROM lesson_sessions WHERE id::text = ${s.lessonSessionId}`),
    offer: await one(sql`SELECT status, version FROM co_learning_sessions WHERE id::text = ${s.coLearningSessionId}`),
  };
}

/* ---------------------------------- tests ---------------------------------- */

test("a learner with no discovery registry row is served as before", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "3", label: "drl-u" });
  assert.equal((await gateOf(h.db, fam.tenantId, fam.learnerId)).managed, false);
  const s = await served(fam);
  const r = routes(fam, s, onApp);
  const got: Record<string, Res> = {};
  for (const [label, run] of Object.entries(r)) {
    const res = await run();
    got[label] = res;
    assert.ok(!isHeld(res), `${label} is not held: ${res.raw.slice(0, 200)}`);
    assert.notEqual(res.body?.code, UNAVAILABLE.code, label);
  }
  // The served paths answer as they always have (the rest answer their own
  // contracts' refusals for these synthetic bodies, as before).
  for (const label of [
    "math task", "math answer", "math artifact save", "legacy surface read", "legacy surface capture", "holiday today",
    "holiday start", "project create", "milestone add", "artifact add", "offline catalog", "offline grant (replay)",
    "scratch create", "entry check offer", "enrichment offer",
  ]) {
    assert.ok(got[label].status >= 200 && got[label].status < 300, `${label}: ${got[label].status} ${got[label].raw.slice(0, 200)}`);
  }
  assert.equal(got["holiday today"].body.today?.[0]?.id, s.itemId);
  const mission = await call(h, fam.learnerToken, "GET", `/api/learning/learners/${fam.learnerId}/mission`);
  assert.equal(mission.status, 200, mission.raw.slice(0, 300));
  assert.equal(mission.body.discoveryHold, null);
});

test("a learner in discovery is held on every learning surface with nothing written, the mission names the hold, and is served once approved", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "3", label: "drl-m" });
  const s = await served(fam);
  await manageDiscovery(h.db, fam.tenantId, fam.learnerId);
  const gate = await gateOf(h.db, fam.tenantId, fam.learnerId);
  assert.deepEqual([gate.managed, gate.active_revision_id], [true, null]);

  outbound = [];
  const before = await writes(fam, s);
  for (const [label, run] of Object.entries(routes(fam, s, onApp))) {
    const res = await run();
    assert.equal(res.status, 409, `${label}: ${res.raw.slice(0, 300)}`);
    assert.deepEqual(res.body, HELD, label);
  }
  assert.deepEqual(outbound, [], "no recognizer, brain, ai-svc or other outbound call");
  assert.deepEqual(await writes(fam, s), before, "nothing created, scored, marked, uploaded, granted or recorded");

  // The mission stays readable (the discovery projection) but offers no learning.
  const mission = await call(h, fam.learnerToken, "GET", `/api/learning/learners/${fam.learnerId}/mission`);
  assert.equal(mission.status, 200, mission.raw.slice(0, 300));
  assert.deepEqual(mission.body.discoveryHold, HELD);
  assert.equal(mission.body.mission.resumeSessionId, null);
  assert.equal(mission.body.mission.tutorSlug, null);
  assert.ok(!["continue", "start", "homeworkFirst"].includes(mission.body.mission.kind), JSON.stringify(mission.body.mission));
  assert.ok(mission.body.discovery, "the discovery projection is still served");

  // Left open: history reads, stops and removals.
  const L = fam.learnerToken;
  assert.equal((await call(h, L, "GET", `/api/learning/surfaces/artifacts/${s.attemptId}`)).status, 404, "artifact read answers (none saved)");
  assert.equal((await call(h, L, "GET", `/api/learning/projects/${s.projectId}`)).status, 200);
  assert.equal((await call(h, L, "GET", `/api/learning/scratch-pad/sessions/${s.scratchSessionId}`)).status, 200);
  assert.equal((await call(h, L, "GET", `/api/learning/scratch-pad/learners/${fam.learnerId}/history`)).status, 200);
  assert.equal((await call(h, L, "GET", `/api/learning/offline/grants/${s.grantId}`)).status, 200);
  assert.equal((await call(h, L, "GET", "/api/learning/learner/classroom-sessions")).status, 200);
  const stop = await call(h, L, "PATCH", `/api/learning/scratch-pad/sessions/${s.scratchSessionId}`, { status: "abandoned" });
  assert.equal(stop.status, 200, `a stop is never held: ${stop.raw.slice(0, 300)}`);

  // Approved: the same learner is served again.
  await approveDiscovery(h.db, fam.tenantId, fam.learnerId, { grade: "3" });
  for (const [label, run] of Object.entries(routes(fam, s, onApp))) {
    const res = await run();
    assert.ok(!isHeld(res), `${label} is served after approval: ${res.raw.slice(0, 200)}`);
    assert.notEqual(res.body?.code, UNAVAILABLE.code, label);
  }
  const task = await call(h, L, "GET", `/api/learning/surfaces/math/task?learnerId=${fam.learnerId}`);
  assert.equal(task.status, 200, task.raw.slice(0, 300));
  assert.ok(task.body.attemptId);
  const project = await call(h, L, "POST", `/api/learning/learners/${fam.learnerId}/projects`, { clientRequestId: randomUUID(), title: "After", drivingQuestion: "How?" });
  assert.equal(project.status, 201, project.raw.slice(0, 300));
  const scratch = await call(h, L, "POST", "/api/learning/scratch-pad/sessions", { learnerId: fam.learnerId, mode: "math_grid", recognitionPolicy: "scored", tutorKey: "nova" });
  assert.equal(scratch.status, 201, scratch.raw.slice(0, 300));
  const catalog = await call(h, L, "GET", `/api/learning/offline/catalog?learnerId=${fam.learnerId}`);
  assert.equal(catalog.status, 200, catalog.raw.slice(0, 300));
  // A new offline grant opens its served session under the approved release:
  // the discovery_session_release trigger refuses one without the revision and brain.
  const freshGrant = await call(h, L, "POST", "/api/learning/offline/grants", {
    clientRequestId: `drl-approved-${randomUUID().slice(0, 8)}`,
    learnerId: fam.learnerId,
    packageId: s.packageId,
    deviceId: `${s.deviceId}-approved`,
    platform: "android",
  });
  assert.equal(freshGrant.status, 201, freshGrant.raw.slice(0, 400));
  const releasedGate = (await gateOf(h.db, fam.tenantId, fam.learnerId)) as { active_revision_id: string | null; brain_id?: string | null };
  const grantId = freshGrant.body.grant?.grantId ?? freshGrant.body.manifest?.grantId;
  const grantSession = await h.db.execute(sql`
    SELECT ls.profile_revision_id::text AS revision, ls.brain_state_id AS brain
      FROM offline_package_grants g JOIN lesson_sessions ls ON ls.id = g.lesson_session_id
     WHERE g.id::text = ${grantId}`);
  const grantRow = (Array.isArray(grantSession) ? grantSession : grantSession.rows)[0];
  assert.equal(grantRow?.revision, releasedGate.active_revision_id, "the grant's session carries the approved revision");
  assert.equal(grantRow?.brain, releasedGate.brain_id, "the grant's session carries the released brain");
  const holiday = await call(h, L, "GET", `/api/learning/learners/${fam.learnerId}/holiday-today`);
  assert.equal(holiday.status, 200, holiday.raw.slice(0, 300));
  const released = await call(h, L, "GET", `/api/learning/learners/${fam.learnerId}/mission`);
  assert.equal(released.body.discoveryHold, null);
});

test("a gate that cannot be read serves nothing: 503 discovery_release_unavailable, nothing written", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "3", label: "drl-b" });
  const s = await served(fam);
  const isGate = (query: unknown) => {
    const chunks = (query as { queryChunks?: unknown[] } | null)?.queryChunks;
    return Array.isArray(chunks) && chunks.some((c) => Array.isArray((c as { value?: unknown })?.value) && (c as { value: string[] }).value.join("").includes("discovery_brain_gate"));
  };
  const broken = new Proxy(h.db, {
    get(target, prop) {
      if (prop === "execute") return (query: unknown) => (isGate(query) ? Promise.reject(new Error("gate read failed")) : target.execute(query));
      const value = Reflect.get(target, prop);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  const Fastify = (await import("fastify")).default;
  const { registerAuthHook } = await import("../src/lib/tenant.js");
  const modules = await Promise.all([
    import("../src/routes/surfaces.js").then((m) => m.registerSurfaceRoutes),
    import("../src/routes/domain-items.js").then((m) => m.registerDomainItemRoutes),
    import("../src/routes/holiday-items.js").then((m) => m.registerHolidayItemRoutes),
    import("../src/routes/projects.js").then((m) => m.registerProjectRoutes),
    import("../src/routes/offline-packages.js").then((m) => m.registerOfflinePackageRoutes),
    import("../src/routes/scratch-pad.js").then((m) => m.registerScratchPadRoutes),
    import("../src/routes/classroom-live.js").then((m) => m.registerClassroomLiveRoutes),
    import("../src/routes/entry-check.js").then((m) => m.registerEntryCheckRoutes),
    import("../src/routes/enrichment.js").then((m) => m.registerEnrichmentRoutes),
    import("../src/routes/sessions.js").then((m) => m.registerSessionRoutes),
    import("../src/routes/lesson-shell-supports.js").then((m) => m.registerLessonShellSupportRoutes),
    import("../src/routes/lesson-shell-explanations.js").then((m) => m.registerLessonShellExplanationRoutes),
    import("../src/routes/lesson-representations.js").then((m) => m.registerLessonRepresentationRoutes),
    import("../src/routes/lesson-engagement-events.js").then((m) => m.registerLessonEngagementEventRoutes),
    import("../src/routes/co-learning.js").then((m) => m.registerCoLearningRoutes),
  ]);
  const app = Fastify({ logger: false });
  registerAuthHook(app);
  for (const register of modules) (register as (a: unknown, d: unknown) => void)(app, broken);
  const { registerMissionRoutes } = await import("../src/routes/mission.js");
  registerMissionRoutes(app, broken);
  await app.ready();
  const onBroken = async (token: string, method: string, url: string, payload?: unknown, headers: Record<string, string> = {}): Promise<Res> => {
    const res = await app.inject({ method: method as any, url, headers: { authorization: `Bearer ${token}`, ...headers }, payload: payload as any });
    let body: any = null;
    try {
      body = res.json();
    } catch {
      body = res.body;
    }
    return { status: res.statusCode, body, raw: String(res.body) };
  };
  try {
    outbound = [];
    const before = await writes(fam, s);
    for (const [label, run] of Object.entries(routes(fam, s, onBroken))) {
      const res = await run();
      assert.equal(res.status, 503, `${label}: ${res.raw.slice(0, 300)}`);
      assert.deepEqual(res.body, UNAVAILABLE, label);
    }
    assert.deepEqual(outbound, []);
    assert.deepEqual(await writes(fam, s), before);
    // The mission fails closed too: no learning offered, the 503 body named.
    const mission = await onBroken(fam.learnerToken, "GET", `/api/learning/learners/${fam.learnerId}/mission`);
    assert.equal(mission.status, 200, mission.raw.slice(0, 300));
    assert.deepEqual(mission.body.discoveryHold, UNAVAILABLE);
    assert.equal(mission.body.mission.resumeSessionId, null);
  } finally {
    await app.close();
  }
});
