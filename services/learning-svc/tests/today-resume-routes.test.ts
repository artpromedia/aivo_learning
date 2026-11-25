/**
 * today-resume/v1: real-Postgres route tests for the source the Today
 * composer reads (`GET /api/learning/lesson-shell/today-resume`).
 *
 * Drives the ACTUAL routes (prepare, task-draft, answer, event, pause,
 * complete, the outbox drain into engagement-svc) against migrated Postgres,
 * then reads the source as the signed-in learner. DB-gated like every
 * learning-svc suite (skips without DATABASE_URL, REQUIRED under
 * AIVO_REQUIRE_DB_CERTIFICATION=1).
 *
 * Cases, by test:
 *   in-progress draft .................. "in-progress draft"
 *   break and return ................... "break and return"
 *   revised and completed (no resume) .. "revised and completed"
 *   child switching .................... "child switching"
 *   duplicate resume ................... "duplicate resume"
 *   missing preview (summary kept) ..... "missing preview"
 *   no reward receipt .................. "no reward receipt"
 *   an empty day ....................... "empty day"
 *   a withdrawn assignment ............. "withdrawn assignment"
 *   a changed content version .......... "changed content version"
 *   a generated studio task's draft .... "studio task"
 *   whole-learner / private reflection . "private steps"
 *
 * Steps are placed at the cursor directly (the same technique as
 * learner-work-routes.test.ts) so each case runs on a known step.
 * Synthetic identities and synthetic work only.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import type { Step } from "@aivo/lesson-shell";
import { TodayResumeSourceSchema, deriveCompletionId } from "@aivo/tutor-surface-protocol";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { bootHarness, call, complete, runCorrect, seedFamily, seedTeacher, sessionCount, shellEvents, sessionRow, storedShell, type Family, type Harness } from "./helpers/k12-7-harness.js";

const SKIP = dbSuiteSkip();
const V = "learner-work/v1";
const SOURCE = "/api/learning/lesson-shell/today-resume";
const realFetch = globalThis.fetch;

let h: Harness;
let engagement: any;
/** "down": every outbound call fails (no reward receipt). "ok": completions reach the real engagement-svc app. */
let transport: "down" | "ok" = "down";

/** Text a learner typed in this suite. None of it may appear in what Today is told. */
const SECRET = {
  typed: "zebra-today-typed-1717",
  revised: "zebra-today-revised-2828",
  ink: "zebra-today-ink-reading-3939",
  reflection: "zebra-today-private-reflection-4040",
  feeling: "zebra-today-feeling-5151",
  workspace: "zebra-today-workspace-6161",
};

before(async () => {
  if (SKIP) return;
  // The authored lesson, not a practice-only studio lesson (as in learner-work-routes.test.ts).
  process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS = "false";
  h = await bootHarness();
  const { buildApp: buildEngagement } = await import("../../engagement-svc/src/index.js");
  engagement = await buildEngagement(h.db);
  globalThis.fetch = (async (url: any, init: any) => {
    if (transport === "ok" && String(url).endsWith("/api/engagement/internal/lesson-completed")) {
      const response = await engagement.inject({ method: "POST", url: "/api/engagement/internal/lesson-completed", headers: init.headers, payload: JSON.parse(init.body) });
      return new Response(response.body, { status: response.statusCode, headers: { "content-type": "application/json" } });
    }
    return new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 });
  }) as typeof fetch;
});

after(async () => {
  globalThis.fetch = realFetch;
  delete process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS;
  if (SKIP) return;
  await engagement?.close?.();
  await h?.close();
});

/* --------------------------------- helpers -------------------------------- */

const base = (sessionId: string) => `/api/learning/lesson-shell/${sessionId}`;
const uid = () => randomUUID().slice(0, 8);
const key = (label: string) => `tr-${label}-${uid()}`;

async function newSession(fam: Family): Promise<string> {
  const prep = await call(h, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", startFresh: true });
  assert.equal(prep.status, 200, prep.raw.slice(0, 300));
  assert.equal(prep.body.status, "ready", prep.raw.slice(0, 300));
  return prep.body.sessionId as string;
}

async function patchShell(sessionId: string, patch: (shell: any) => void): Promise<void> {
  const row = await sessionRow(h, sessionId);
  const data = row.sessionData as any;
  patch(data.lessonShell);
  await h.db.update(h.dbm.lessonSessions).set({ sessionData: data }).where(h.orm.eq(h.dbm.lessonSessions.id, sessionId));
}

/** Put `step` right after the welcome step and move the session's cursor onto it (a session that has begun). */
async function placeAtCursor(sessionId: string, step: Step): Promise<void> {
  await patchShell(sessionId, (shell) => {
    shell.lesson.steps.splice(1, 0, step);
    shell.state.stepIndex = 1;
  });
}

/** A graded choice step: index 0 is the keyed answer. */
const gradedStep = (): Step =>
  ({
    id: `tr-mcq-${uid()}`,
    stage: "practice",
    kind: "mcq",
    prompt: "Which day was warmer than 16 degrees?",
    choices: [{ t: "Tuesday at 18", correct: true }, { t: "Monday at 14" }, { t: "Sunday at 12" }],
    hints: ["Find the bar above the 16 line."],
    feedbackRight: "Yes, Tuesday reached 18.",
    masteryDelta: 8,
  }) as unknown as Step;

const typed = (id: string, text: string) => ({ kind: "typed_step", id, text });
const work = (parts: unknown[], over: Record<string, unknown> = {}) => ({ contractVersion: V, parts, ...over });

const putDraft = (token: string, sessionId: string, step: Step, baseRevision: number, value: unknown) =>
  call(h, token, "PUT", `${base(sessionId)}/task-draft`, { stepId: step.id, binding: { planVersion: 0 }, baseRevision, work: value });

const submit = (token: string, sessionId: string, step: Step, response: unknown, attemptKey: string, baseRevision: number, value: unknown) =>
  call(h, token, "POST", `${base(sessionId)}/answer`, { stepId: step.id, response, hintsUsed: 0, clientEventId: attemptKey, work: { binding: { planVersion: 0 }, baseRevision, value } });

/** Read the source as `token` and check it against the wire contract. */
async function readSource(token: string) {
  const res = await call(h, token, "GET", SOURCE);
  assert.equal(res.status, 200, res.raw.slice(0, 300));
  const parsed = TodayResumeSourceSchema.safeParse(res.body);
  assert.ok(parsed.success, `the source matches today-resume-source/v1: ${parsed.success ? "" : JSON.stringify(parsed.error.issues).slice(0, 400)}`);
  return { raw: res.raw, body: parsed.data };
}

const entryFor = (source: Awaited<ReturnType<typeof readSource>>, sessionId: string) => source.body.sessions.find((s) => s.sessionId === sessionId) ?? null;

/** The learner-facing text of a resume: the only fields a client words on screen. */
const learnerFacing = (resume: { artifactSummary: string | null; artifactParts: unknown; outstandingQuestion?: string }) =>
  JSON.stringify([resume.artifactSummary, resume.artifactParts, resume.outstandingQuestion ?? null]);

/** A scratch-pad session with one artifact revision owned by `fam`. */
async function seedInk(fam: Family) {
  const padId = `pad-${randomUUID()}`;
  const artifactId = `art-${randomUUID()}`;
  await h.db.insert(h.dbm.scratchPadSessions).values({ id: padId, tenantId: fam.tenantId, learnerId: fam.learnerId, mode: "math_grid", template: "blank" } as any);
  await h.db.insert(h.dbm.scratchPadArtifacts).values({ id: artifactId, sessionId: padId, tenantId: fam.tenantId, artifactRevision: 1, storageKey: `private/${artifactId}.json` } as any);
  return { kind: "ink" as const, scratchPadSessionId: padId, artifactId, artifactRevision: 1 };
}

/** A second learner under the same parent and tenant, with a learner token. */
async function seedSibling(fam: Family): Promise<{ learnerId: string; userId: string; token: string }> {
  const stamp = `${Date.now()}-${uid()}`;
  const [user] = await h.db
    .insert(h.dbm.users)
    .values({ tenantId: fam.tenantId, name: "Synthetic Sibling", email: `tr-sib-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await h.db
    .insert(h.dbm.learners)
    .values({ tenantId: fam.tenantId, userId: user.id, parentId: fam.parentId, name: "Synthetic Sibling", gradeLevel: "3", curriculumAlignment: { grade_band: "3", delivery_level: "3" } } as any)
    .returning();
  return { learnerId: learner.id, userId: user.id, token: await signJWT({ sub: user.id, tenantId: fam.tenantId, role: "LEARNER", learnerId: learner.id }) };
}

/* ---------------------------------- tests --------------------------------- */

test("in-progress draft: the session, its step, the saved revision, a structural summary, the served question and help used", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "3", label: "tr-draft" });
  const sessionId = await newSession(fam);
  const step = gradedStep();
  await placeAtCursor(sessionId, step);

  // On the step, nothing saved yet: the position is what Today can name.
  const before = entryFor(await readSource(fam.learnerToken), sessionId);
  assert.ok(before, "a session that has begun is listed");
  assert.equal(before.tutorId, "nova");
  assert.equal(before.resume.contractVersion, "today-resume/v1");
  assert.equal(before.resume.sessionId, sessionId);
  assert.equal(before.resume.stepId, step.id);
  assert.equal(before.resume.workRevision, 0);
  assert.equal(before.resume.artifactSummary, null);
  assert.deepEqual(before.resume.artifactParts, []);
  assert.equal(before.resume.outstandingQuestion, "Which day was warmer than 16 degrees?");
  assert.equal(before.resume.helpUsed, false);
  assert.equal(before.resume.confirmed, true);
  assert.equal(before.resume.contentChanged, false);

  // The learner saves a draft: typed working, a mark on the graph and an ink page.
  const ink = await seedInk(fam);
  const draft = work([
    typed("s1", SECRET.typed),
    { kind: "placement", id: "p1", surfaceId: "temperature-graph", operations: [{ kind: "place", objectId: "mark-tuesday", targetId: "bar-tuesday" }] },
    { kind: "artifact", id: "a1", ref: ink, interpretation: { status: "unconfirmed", text: SECRET.ink } },
  ]);
  const d1 = await putDraft(fam.learnerToken, sessionId, step, 0, draft);
  assert.equal(d1.status, 200, d1.raw);
  const stored = await sessionRow(h, sessionId);
  const eventsBefore = (await shellEvents(h, sessionId)).length;

  const source = await readSource(fam.learnerToken);
  assert.equal(source.body.learnerId, fam.learnerId);
  assert.equal(source.body.sessions.length, 1);
  const saved = entryFor(source, sessionId)!;
  assert.equal(saved.resume.stepId, step.id);
  assert.equal(saved.resume.workRevision, 1);
  assert.equal(saved.resume.savedAt, d1.body.savedAt, "the time the work was saved");
  assert.equal(saved.resume.confirmed, true);
  assert.equal(saved.resume.contentChanged, false);
  assert.equal(saved.resume.helpUsed, false);
  assert.equal(saved.resume.artifactSummary, "Saved work: 1 typed line, 1 item placed and 1 written or drawn page.");
  assert.deepEqual(saved.resume.artifactParts, [{ kind: "typed_step", count: 1 }, { kind: "placement", count: 1 }, { kind: "ink", count: 1 }]);
  assert.equal(saved.resume.outstandingQuestion, "Which day was warmer than 16 degrees?");
  assert.equal(saved.taskOccurrenceId, null);
  assert.equal(saved.assignmentId, null);

  // No learner text, no artifact reference, no choice, hint or key anywhere in the response.
  for (const text of [SECRET.typed, SECRET.ink, ink.scratchPadSessionId, ink.artifactId, "mark-tuesday", "bar-tuesday", "temperature-graph"]) {
    assert.ok(!source.raw.includes(text), `the source must not carry "${text}"`);
  }
  for (const held of ["Tuesday at 18", "Monday at 14", "Find the bar", "Yes, Tuesday", "correct"]) {
    assert.ok(!learnerFacing(saved.resume).includes(held), `the resume must not carry "${held}"`);
  }

  // Reading is read-only: no row changed, no event written, no revision minted.
  const after = await sessionRow(h, sessionId);
  assert.deepEqual(after.sessionData, stored.sessionData);
  assert.equal(after.status, stored.status);
  assert.equal((await shellEvents(h, sessionId)).length, eventsBefore);

  // A miss on the step: the question stays open, the latest work is the saved
  // revision, and the hint the ladder revealed is help used on this step.
  const revised = work([typed("s1", SECRET.typed), typed("s2", SECRET.revised)]);
  const miss = await submit(fam.learnerToken, sessionId, step, { choiceIndex: 1 }, key("miss"), 1, revised);
  assert.equal(miss.status, 200, miss.raw);
  assert.equal(miss.body.result, "incorrect");
  const afterMiss = await readSource(fam.learnerToken);
  const open = entryFor(afterMiss, sessionId)!;
  assert.equal(open.resume.stepId, step.id);
  assert.equal(open.resume.workRevision, 2);
  assert.equal(open.resume.artifactSummary, "Saved work: 2 typed lines.");
  assert.equal(open.resume.outstandingQuestion, "Which day was warmer than 16 degrees?");
  assert.equal(open.resume.helpUsed, true);
  assert.equal(open.resume.contentChanged, false);
  for (const text of [SECRET.typed, SECRET.revised]) assert.ok(!afterMiss.raw.includes(text));
});

test("break and return: a paused session keeps the same step, revision and summary, before and after the learner comes back", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "3", label: "tr-break" });
  const sessionId = await newSession(fam);
  const step = gradedStep();
  await placeAtCursor(sessionId, step);

  // A break with nothing saved on the step: the saved position is the pause.
  const breakStart = await call(h, fam.learnerToken, "POST", `${base(sessionId)}/event`, { eventType: "break_started", stepId: step.id, clientEventId: key("break") });
  assert.equal(breakStart.status, 200, breakStart.raw);
  const paused = await call(h, fam.learnerToken, "POST", `${base(sessionId)}/pause`, {});
  assert.equal(paused.status, 200, paused.raw);
  const pausedState = (await storedShell(h, sessionId)).state;
  assert.equal(pausedState.paused, true);
  const onBreak = entryFor(await readSource(fam.learnerToken), sessionId)!;
  assert.equal(onBreak.resume.stepId, step.id);
  assert.equal(onBreak.resume.workRevision, 0);
  assert.equal(onBreak.resume.savedAt, new Date(pausedState.pausedAt).toISOString());

  // Back from the break: the same session is resumed, and work is saved.
  const back = await call(h, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", resumeSessionId: sessionId });
  assert.equal(back.status, 200, back.raw.slice(0, 300));
  assert.equal(back.body.sessionId, sessionId);
  const d1 = await putDraft(fam.learnerToken, sessionId, step, 0, work([typed("s1", SECRET.typed)]));
  assert.equal(d1.status, 200, d1.raw);
  const working = entryFor(await readSource(fam.learnerToken), sessionId)!;

  // A second break, with work saved: Today names the same step and revision.
  assert.equal((await call(h, fam.learnerToken, "POST", `${base(sessionId)}/pause`, {})).status, 200);
  const secondBreak = entryFor(await readSource(fam.learnerToken), sessionId)!;
  assert.deepEqual(secondBreak.resume, working.resume, "a break changes nothing Today says about the saved work");
  assert.equal(secondBreak.resume.workRevision, 1);
  assert.equal(secondBreak.resume.savedAt, d1.body.savedAt);
  assert.equal(secondBreak.resume.artifactSummary, "Saved work: 1 typed line.");

  // And after the return: the saved work is what the session read restores.
  const again = await call(h, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", resumeSessionId: sessionId });
  assert.equal(again.body.sessionId, sessionId);
  assert.equal(again.body.taskSupport.drafts[step.id].revision, secondBreak.resume.workRevision);
  assert.deepEqual(entryFor(await readSource(fam.learnerToken), sessionId)!.resume, working.resume);
});

test("revised and completed: the revised step is left behind, and a completed session has no resume", { skip: SKIP }, async () => {
  transport = "down";
  const fam = await seedFamily(h, { grade: "3", label: "tr-done" });
  const sessionId = await newSession(fam);
  const step = gradedStep();
  await placeAtCursor(sessionId, step);

  // Draft, a miss, then the revised answer.
  assert.equal((await putDraft(fam.learnerToken, sessionId, step, 0, work([typed("s1", SECRET.typed)]))).status, 200);
  const miss = await submit(fam.learnerToken, sessionId, step, { choiceIndex: 2 }, key("miss"), 1, work([typed("s1", SECRET.typed)]));
  assert.equal(miss.body.result, "incorrect", miss.raw);
  const fixed = await submit(fam.learnerToken, sessionId, step, { choiceIndex: 0 }, key("fixed"), 1, work([typed("s1", SECRET.revised)]));
  assert.equal(fixed.status, 200, fixed.raw);
  assert.equal(fixed.body.result, "correct");

  // The session moved on: Today names the NEXT step, with no work of its own.
  const shell = await storedShell(h, sessionId);
  const next = shell.lesson.steps[shell.state.stepIndex];
  assert.notEqual(next.id, step.id);
  const moved = entryFor(await readSource(fam.learnerToken), sessionId)!;
  assert.equal(moved.resume.stepId, next.id);
  assert.equal(moved.resume.workRevision, 0, "the revised step's work is not carried onto the next step");
  assert.equal(moved.resume.artifactSummary, null);
  assert.equal(moved.resume.helpUsed, false, "help used on the revised step is not help on this one");

  // Finish and complete the lesson.
  await runCorrect(h, fam, sessionId);
  const done = await complete(h, fam, sessionId);
  assert.equal(done.status, 200, done.raw.slice(0, 300));
  assert.equal((await sessionRow(h, sessionId)).status, "COMPLETED");
  const source = await readSource(fam.learnerToken);
  assert.equal(entryFor(source, sessionId), null, "a completed session is not resumable");
  assert.equal(source.body.sessions.length, 0);
  for (const text of [SECRET.typed, SECRET.revised]) assert.ok(!source.raw.includes(text));
});

test("child switching: each learner token reads that learner only; an adult, a stranger and a mixed-identity token read nothing", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "3", label: "tr-switch" });
  const other = await seedFamily(h, { grade: "3", label: "tr-other" });
  const sibling = await seedSibling(fam);
  const sessionId = await newSession(fam);
  const step = gradedStep();
  await placeAtCursor(sessionId, step);
  assert.equal((await putDraft(fam.learnerToken, sessionId, step, 0, work([typed("s1", SECRET.typed)]))).status, 200);

  // The sibling has an in-progress session of their own, on other work.
  const mine = await sessionRow(h, sessionId);
  const siblingData = JSON.parse(JSON.stringify(mine.sessionData));
  siblingData.lessonShell.state.taskSupport.drafts[step.id].revision = 7;
  const [siblingSession] = await h.db
    .insert(h.dbm.lessonSessions)
    .values({ tenantId: fam.tenantId, learnerId: sibling.learnerId, tutorSku: mine.tutorSku, subject: mine.subject, status: "IN_PROGRESS", sessionData: siblingData } as any)
    .returning({ id: h.dbm.lessonSessions.id });

  const first = await readSource(fam.learnerToken);
  assert.equal(first.body.learnerId, fam.learnerId);
  assert.deepEqual(first.body.sessions.map((s) => s.sessionId), [sessionId]);
  assert.equal(first.body.sessions[0].resume.workRevision, 1);
  assert.ok(!first.raw.includes(siblingSession.id));

  // The account switches to the sibling: only the sibling's own session.
  const second = await readSource(sibling.token);
  assert.equal(second.body.learnerId, sibling.learnerId);
  assert.deepEqual(second.body.sessions.map((s) => s.sessionId), [siblingSession.id]);
  assert.equal(second.body.sessions[0].resume.workRevision, 7);
  assert.ok(!second.raw.includes(sessionId), "the first child's session is not in the sibling's preview");

  // And back: unchanged.
  assert.deepEqual((await readSource(fam.learnerToken)).body.sessions, first.body.sessions);
  // The same learner signed in by PIN (sub = the learner row, no learnerId claim).
  const pinToken = await signJWT({ sub: fam.learnerId, tenantId: fam.tenantId, role: "LEARNER" });
  assert.deepEqual((await readSource(pinToken)).body.sessions, first.body.sessions);

  // Another family's learner reads their own (empty) source.
  assert.deepEqual((await readSource(other.learnerToken)).body.sessions, []);
  // There is no learner id to supply: a query or path cannot widen the read.
  const widened = await call(h, other.learnerToken, "GET", `${SOURCE}?learnerId=${fam.learnerId}`);
  assert.equal(widened.status, 200);
  assert.equal(widened.body.learnerId, other.learnerId);
  assert.deepEqual(widened.body.sessions, []);
  // A token that names two different learners is refused, not resolved to either.
  const mixed = await signJWT({ sub: sibling.userId, tenantId: fam.tenantId, role: "LEARNER", learnerId: fam.learnerId });
  assert.equal((await call(h, mixed, "GET", SOURCE)).status, 404);
  // Today is the learner's surface: an adult token and an anonymous call get nothing.
  assert.equal((await call(h, fam.parentToken, "GET", SOURCE)).status, 403);
  const anonymous = await h.app.inject({ method: "GET", url: SOURCE });
  assert.equal(anonymous.statusCode, 401);
});

test("duplicate resume: reading twice, resuming twice and a second device all name the one session and mint nothing", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "3", label: "tr-dup" });
  const sessionId = await newSession(fam);
  const step = gradedStep();
  await placeAtCursor(sessionId, step);
  assert.equal((await putDraft(fam.learnerToken, sessionId, step, 0, work([typed("s1", SECRET.typed)]))).status, 200);
  const sessionsBefore = await sessionCount(h, fam.learnerId);

  const [a, b] = await Promise.all([readSource(fam.learnerToken), readSource(fam.learnerToken)]);
  assert.deepEqual(a.body.sessions, b.body.sessions);
  assert.equal(a.body.sessions.filter((s) => s.sessionId === sessionId).length, 1);

  // Resume tapped twice (two deliveries at once), then from a second device.
  const resume = () => call(h, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", resumeSessionId: sessionId });
  const [r1, r2] = await Promise.all([resume(), resume()]);
  const r3 = await resume();
  for (const r of [r1, r2, r3]) {
    assert.equal(r.status, 200, r.raw.slice(0, 300));
    assert.equal(r.body.sessionId, sessionId, "every resume opens the same session");
    assert.equal(r.body.taskSupport.drafts[step.id].revision, 1);
  }
  assert.equal(await sessionCount(h, fam.learnerId), sessionsBefore, "no second session was created");

  const after = await readSource(fam.learnerToken);
  assert.equal(after.body.sessions.length, 1);
  assert.equal(after.body.sessions[0].sessionId, sessionId);
  assert.equal(after.body.sessions[0].resume.workRevision, 1, "resuming did not mint a revision");
  assert.equal(after.body.sessions[0].resume.stepId, step.id);
  assert.equal(after.body.sessions[0].resume.artifactSummary, a.body.sessions[0].resume.artifactSummary);
});

test("missing preview: the text summary is still present when the artifact behind the work is gone, and for a workspace saved without parts", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "3", label: "tr-preview" });
  const sessionId = await newSession(fam);
  const step = gradedStep();
  await placeAtCursor(sessionId, step);
  const ink = await seedInk(fam);
  const d1 = await putDraft(fam.learnerToken, sessionId, step, 0, work([{ kind: "artifact", id: "a1", ref: ink, interpretation: { status: "unconfirmed", text: null } }]));
  assert.equal(d1.status, 200, d1.raw);

  // The scratch pad that holds the drawing is deleted: no preview can be drawn.
  await h.db.delete(h.dbm.scratchPadArtifacts).where(h.orm.eq(h.dbm.scratchPadArtifacts.id, ink.artifactId));
  await h.db.update(h.dbm.scratchPadSessions).set({ deletedAt: new Date() } as any).where(h.orm.eq(h.dbm.scratchPadSessions.id, ink.scratchPadSessionId));
  const gone = await readSource(fam.learnerToken);
  const entry = entryFor(gone, sessionId)!;
  assert.equal(entry.resume.workRevision, 1);
  assert.equal(entry.resume.artifactSummary, "Saved work: 1 written or drawn page.");
  assert.deepEqual(entry.resume.artifactParts, [{ kind: "ink", count: 1 }]);
  assert.ok(!gone.raw.includes(ink.artifactId) && !gone.raw.includes(ink.scratchPadSessionId));

  // A task workspace saved before the work envelope existed: no parts to
  // draw, and still a usable sentence.
  await patchShell(sessionId, (shell) => {
    shell.state.taskSupport.drafts[step.id] = { itemKey: null, itemVersion: null, planVersion: 0, revision: 4, stage: null, draft: { understand: { asked: SECRET.workspace } }, savedAt: "2026-11-20T10:15:00.000Z" };
  });
  const legacy = await readSource(fam.learnerToken);
  const old = entryFor(legacy, sessionId)!;
  assert.equal(old.resume.workRevision, 4);
  assert.equal(old.resume.artifactSummary, "Saved in-progress work on this step.");
  assert.deepEqual(old.resume.artifactParts, [{ kind: "workspace", count: 1 }]);
  assert.equal(old.resume.savedAt, "2026-11-20T10:15:00.000Z");
  assert.ok(!legacy.raw.includes(SECRET.workspace));
});

test("no reward receipt: nothing is reported until the durable grant exists, then exactly the confirmed projection's grant, and never after a retraction", { skip: SKIP }, async () => {
  transport = "down";
  const fam = await seedFamily(h, { grade: "3", label: "tr-reward" });
  const other = await seedFamily(h, { grade: "3", label: "tr-reward-other" });
  const sessionId = await newSession(fam);
  await runCorrect(h, fam, sessionId);
  const done = await complete(h, fam, sessionId);
  assert.equal(done.status, 200, done.raw.slice(0, 300));
  assert.equal(done.body.rewards, undefined, "the completion carried no reward echo");
  assert.equal(done.body.learnerRecognition.grant, "pending");

  // No receipt of a reward: Today is told of none.
  const pending = await readSource(fam.learnerToken);
  assert.deepEqual(pending.body.rewards, []);
  assert.deepEqual(pending.body.sessions, []);

  // The award lands (the outbox drain delivers the completion to engagement-svc).
  transport = "ok";
  const { learningOutboxDeliverer } = await import("../src/services/whole-learner-share.js");
  const drained = await h.dbm.drainAdaptiveOutboxOnce(h.db, {
    sourceService: "learning-svc",
    idempotencyKeys: [`lesson-completed:${sessionId}`],
    deliver: learningOutboxDeliverer(h.db),
    log: { info() {}, warn() {}, error() {} },
  });
  transport = "down";
  assert.equal(drained.delivered, 1, JSON.stringify(drained));

  const completionId = deriveCompletionId(fam.tenantId, fam.learnerId, sessionId);
  const projection = await call(h, fam.learnerToken, "GET", `${base(sessionId)}/recognition`);
  assert.equal(projection.status, 200, projection.raw);
  assert.equal(typeof projection.body.grant, "object", "the confirmed projection now holds the grant");
  const granted = await readSource(fam.learnerToken);
  assert.equal(granted.body.rewards.length, 1);
  assert.deepEqual(granted.body.rewards[0], { sessionId, completionId, grant: projection.body.grant }, "the reward is the confirmed projection's grant, unchanged");
  // Another learner is told nothing about it.
  assert.deepEqual((await readSource(other.learnerToken)).body.rewards, []);

  // A retracted grant is not a reward.
  await h.db
    .update(h.dbm.learnerRecognitionGrants)
    .set({ retractedAt: new Date(), retractionReason: "test" } as any)
    .where(h.orm.eq(h.dbm.learnerRecognitionGrants.completionId, completionId));
  assert.deepEqual((await readSource(fam.learnerToken)).body.rewards, []);
});

test("empty day: no session, a session that never began, an abandoned one and one past the resume window are all nothing to resume", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "3", label: "tr-empty" });
  const none = await readSource(fam.learnerToken);
  assert.equal(none.body.version, "today-resume-source/v1");
  assert.equal(none.body.learnerId, fam.learnerId);
  assert.deepEqual(none.body.sessions, []);
  assert.deepEqual(none.body.rewards, []);

  // Prepared and never begun (the cursor is still on the welcome step).
  const sessionId = await newSession(fam);
  assert.deepEqual((await readSource(fam.learnerToken)).body.sessions, []);

  // Begun, then left for longer than the resume window.
  const step = gradedStep();
  await placeAtCursor(sessionId, step);
  assert.equal((await readSource(fam.learnerToken)).body.sessions.length, 1);
  const long = new Date(Date.now() - 9 * 24 * 60 * 60 * 1000).toISOString();
  await patchShell(sessionId, (shell) => { shell.state.clockAt = long; shell.state.pausedAt = long; shell.state.paused = true; });
  assert.deepEqual((await readSource(fam.learnerToken)).body.sessions, []);

  // Back inside the window.
  const recent = new Date().toISOString();
  await patchShell(sessionId, (shell) => { shell.state.clockAt = recent; shell.state.pausedAt = recent; });
  assert.equal((await readSource(fam.learnerToken)).body.sessions.length, 1);

  // A row whose stored ledger this reader cannot interpret is left out; the read still answers.
  await patchShell(sessionId, (shell) => { shell.state.adaptive = { planVersion: 0 }; });
  assert.deepEqual((await readSource(fam.learnerToken)).body.sessions, []);
  await patchShell(sessionId, (shell) => { delete shell.state.adaptive; });
  assert.equal((await readSource(fam.learnerToken)).body.sessions.length, 1);

  // Abandoned.
  const abandoned = await call(h, fam.learnerToken, "POST", `${base(sessionId)}/abandon`, {});
  assert.equal(abandoned.status, 200, abandoned.raw);
  assert.deepEqual((await readSource(fam.learnerToken)).body.sessions, []);
});

test("withdrawn assignment: a session started under an assignment is named with it while it is live, and not once it is withdrawn, re-versioned or no longer the learner's", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "3", label: "tr-assign" });
  const { teacherId } = await seedTeacher(h, fam);
  const [assignment] = await h.db
    .insert(h.dbm.teacherLessonAssignments)
    .values({ tenantId: fam.tenantId, teacherId, title: "Temperature graphs", subject: "Mathematics", status: "active", learnerIds: [fam.learnerId], version: 1 } as any)
    .returning();
  const sessionId = await newSession(fam);
  const step = gradedStep();
  await placeAtCursor(sessionId, step);
  await patchShell(sessionId, (shell) => {
    shell.entry = { entrySource: "teacher_assigned", assignmentId: assignment.id, assignmentVersion: 1, intakeId: null, objective: null };
  });
  assert.equal((await putDraft(fam.learnerToken, sessionId, step, 0, work([typed("s1", SECRET.typed)]))).status, 200);
  const setAssignment = (patch: Record<string, unknown>) =>
    h.db.update(h.dbm.teacherLessonAssignments).set(patch as any).where(h.orm.eq(h.dbm.teacherLessonAssignments.id, assignment.id));

  const live = entryFor(await readSource(fam.learnerToken), sessionId)!;
  assert.equal(live.assignmentId, assignment.id);
  assert.equal(live.assignmentVersion, 1);
  assert.equal(live.resume.workRevision, 1);

  // Withdrawn: the saved work is still in the session row, and Today is not told to resume it.
  await setAssignment({ status: "withdrawn", withdrawnAt: new Date() });
  assert.equal(entryFor(await readSource(fam.learnerToken), sessionId), null);
  assert.equal((await storedShell(h, sessionId)).state.taskSupport.drafts[step.id].revision, 1, "nothing was deleted");

  // Live again at a NEW version: the session was started under the old one.
  await setAssignment({ status: "active", withdrawnAt: null, version: 2 });
  assert.equal(entryFor(await readSource(fam.learnerToken), sessionId), null);

  // The same version, but the learner is no longer in the cohort.
  await setAssignment({ version: 1, learnerIds: [] });
  assert.equal(entryFor(await readSource(fam.learnerToken), sessionId), null);

  // Restored exactly: named again.
  await setAssignment({ learnerIds: [fam.learnerId] });
  assert.equal(entryFor(await readSource(fam.learnerToken), sessionId)?.resume.workRevision, 1);
});

test("changed content version: work saved against a step that now reads differently, a superseded plan or withdrawn content is flagged, never shown as plainly resumable", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "3", label: "tr-content" });
  const sessionId = await newSession(fam);
  const step = gradedStep();
  await placeAtCursor(sessionId, step);
  assert.equal((await putDraft(fam.learnerToken, sessionId, step, 0, work([typed("s1", SECRET.typed)]))).status, 200);
  const current = entryFor(await readSource(fam.learnerToken), sessionId)!;
  assert.equal(current.resume.contentChanged, false);

  // The served step is corrected after the save.
  await patchShell(sessionId, (shell) => { shell.lesson.steps[shell.state.stepIndex].prompt = "Which day was warmer than 17 degrees?"; });
  const reworded = entryFor(await readSource(fam.learnerToken), sessionId)!;
  assert.equal(reworded.resume.contentChanged, true);
  assert.equal(reworded.resume.workRevision, 1, "the saved work is still named");
  assert.equal(reworded.resume.artifactSummary, "Saved work: 1 typed line.");
  assert.equal(reworded.resume.outstandingQuestion, "Which day was warmer than 17 degrees?", "the question is the one served now");
  await patchShell(sessionId, (shell) => { shell.lesson.steps[shell.state.stepIndex].prompt = step.prompt; });
  assert.equal(entryFor(await readSource(fam.learnerToken), sessionId)!.resume.contentChanged, false);

  // The plan moved on after the save (an adaptive change).
  const ledger = (planVersion: number) => ({ planVersion, exposedItemIds: [], items: {}, reteachesInSession: 0, lastAction: null });
  await patchShell(sessionId, (shell) => { shell.state.adaptive = { ...ledger(1), ...(shell.state.adaptive ?? {}), planVersion: 1 }; });
  assert.equal(entryFor(await readSource(fam.learnerToken), sessionId)!.resume.contentChanged, true);
  await patchShell(sessionId, (shell) => { shell.state.adaptive = { ...ledger(0), ...(shell.state.adaptive ?? {}), planVersion: 0 }; });
  assert.equal(entryFor(await readSource(fam.learnerToken), sessionId)!.resume.contentChanged, false);

  // The served content version is withdrawn for correction.
  const { servedContentVersion } = await import("../src/services/mastery-observation-contract.js");
  const version = servedContentVersion((await storedShell(h, sessionId)).lesson.steps);
  const [incident] = await h.db
    .insert(h.dbm.learningCorrectionIncidents)
    .values({ incidentKey: `inc-${randomUUID()}`, kind: "wrong_answer_key", status: "identified", affectedRef: { contentVersion: version }, servingWindowStart: new Date(), reason: "test", openedBy: "test", openedByRole: "PLATFORM_ADMIN" } as any)
    .returning({ id: h.dbm.learningCorrectionIncidents.id });
  const [quarantine] = await h.db
    .insert(h.dbm.contentServingQuarantines)
    .values({ incidentId: incident.id, scopeKind: "content_version", scopeValue: version, status: "active", reason: "test", createdBy: "test", savedWorkPolicy: "keep_saved_work" } as any)
    .returning({ id: h.dbm.contentServingQuarantines.id });
  try {
    const withdrawn = entryFor(await readSource(fam.learnerToken), sessionId)!;
    assert.equal(withdrawn.resume.contentChanged, true);
    assert.equal(withdrawn.resume.workRevision, 1);
  } finally {
    await h.db.update(h.dbm.contentServingQuarantines).set({ status: "lifted" } as any).where(h.orm.eq(h.dbm.contentServingQuarantines.id, quarantine.id));
  }
  assert.equal(entryFor(await readSource(fam.learnerToken), sessionId)!.resume.contentChanged, false);
});

test("studio task: a draft a generated studio step saves through the same store is the draft Today points at, with no task schema involved", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "3", label: "tr-studio" });
  const sessionId = await newSession(fam);
  // The practice-only studio's "your turn" step: a teach step with a working
  // purpose. It has no banked item and no task-support schema.
  const studio = {
    id: `sp-try-${uid()}`,
    stage: "practice",
    kind: "teach",
    purpose: "practice",
    objectiveRole: "target",
    title: "Your turn, your way",
    prompt: "Now build the array once more, your own way.",
    chunks: ["Build a 3 by 4 array.", "Take your time."],
    hints: [],
  } as unknown as Step;
  await placeAtCursor(sessionId, studio);

  // Before anything is saved: the open task is named, with no work.
  const fresh = entryFor(await readSource(fam.learnerToken), sessionId)!;
  assert.equal(fresh.resume.stepId, studio.id);
  assert.equal(fresh.resume.workRevision, 0);
  assert.equal(fresh.resume.outstandingQuestion, "Now build the array once more, your own way.");

  // The studio saves its draft through PUT task-draft, like any other step.
  const first = work([{ kind: "placement", id: "p1", surfaceId: "studio.array-builder", operations: [{ kind: "place", objectId: "counter-1", targetId: "cell-1-1" }, { kind: "place", objectId: "counter-2", targetId: "cell-1-2" }] }], { responseMode: "tap", focusPartId: "p1" });
  const d1 = await putDraft(fam.learnerToken, sessionId, studio, 0, first);
  assert.equal(d1.status, 200, d1.raw);
  const second = work([...first.parts, typed("s1", SECRET.typed)]);
  const d2 = await putDraft(fam.learnerToken, sessionId, studio, 1, second);
  assert.equal(d2.status, 200, d2.raw);

  const source = await readSource(fam.learnerToken);
  const entry = entryFor(source, sessionId)!;
  // The same record the session read restores: its step, revision and save time.
  const session = await call(h, fam.learnerToken, "GET", base(sessionId));
  assert.equal(session.status, 200, session.raw.slice(0, 300));
  const record = session.body.taskSupport.drafts[studio.id];
  const receipt = session.body.taskSupport.work[studio.id];
  assert.equal(entry.resume.stepId, receipt.stepId);
  assert.equal(entry.resume.workRevision, record.revision);
  assert.equal(entry.resume.workRevision, receipt.revision);
  assert.equal(entry.resume.workRevision, 2);
  assert.equal(entry.resume.savedAt, record.savedAt);
  assert.equal(receipt.status, "draft");
  assert.equal(entry.resume.contentChanged, false);
  assert.equal(entry.resume.artifactSummary, "Saved work: 1 typed line and 2 items placed.");
  assert.deepEqual(entry.resume.artifactParts, [{ kind: "typed_step", count: 1 }, { kind: "placement", count: 2 }]);
  assert.equal(entry.resume.outstandingQuestion, "Now build the array once more, your own way.");
  for (const text of [SECRET.typed, "counter-1", "cell-1-2", "studio.array-builder"]) assert.ok(!source.raw.includes(text), text);

  // A task with a schema this service has no registry entry for is read the same way.
  const generated = { ...gradedStep(), id: `gen-${uid()}`, kind: "manipulate", prompt: "Share 12 counters into 3 equal groups.", domainTask: { schema: "GEN-STUDIO-SHARE@v7", construct: "math.equal-groups", scored: false, payload: { counters: 12, groups: 3 } } } as unknown as Step;
  await patchShell(sessionId, (shell) => { shell.lesson.steps.splice(shell.state.stepIndex, 0, generated); });
  const g1 = await putDraft(fam.learnerToken, sessionId, generated, 0, work([{ kind: "placement", id: "p1", surfaceId: "studio.share", operations: [{ kind: "place", objectId: "c1", targetId: "group-1" }] }]));
  assert.equal(g1.status, 200, g1.raw);
  const next = entryFor(await readSource(fam.learnerToken), sessionId)!;
  assert.equal(next.resume.stepId, generated.id);
  assert.equal(next.resume.workRevision, 1);
  assert.equal(next.resume.artifactSummary, "Saved work: 1 item placed.");
  assert.equal(next.resume.outstandingQuestion, "Share 12 counters into 3 equal groups.");
});

test("private steps: a reflection's saved words and a whole-learner step's work and question are never described", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "3", label: "tr-private" });
  const sessionId = await newSession(fam);
  const reflect = { id: `tr-reflect-${uid()}`, stage: "reflect", kind: "reflect", prompt: "What did you notice about the graph?", hints: [] } as unknown as Step;
  await placeAtCursor(sessionId, reflect);
  const d1 = await putDraft(fam.learnerToken, sessionId, reflect, 0, work([typed("s1", SECRET.reflection)]));
  assert.equal(d1.status, 200, d1.raw);
  const source = await readSource(fam.learnerToken);
  const entry = entryFor(source, sessionId)!;
  assert.equal(entry.resume.stepId, reflect.id);
  assert.equal(entry.resume.workRevision, 1, "that work is saved is stated");
  assert.equal(entry.resume.artifactSummary, null, "what it holds is not");
  assert.deepEqual(entry.resume.artifactParts, []);
  assert.equal(entry.resume.outstandingQuestion, "What did you notice about the graph?");
  assert.ok(!source.raw.includes(SECRET.reflection));

  // A whole-learner check-in at the cursor, with a saved workspace.
  const feelings = {
    id: `tr-har-${uid()}`,
    stage: "practice",
    kind: "mcq",
    prompt: "How does your body feel right now?",
    choices: [{ t: "Calm" }, { t: "Wound up" }],
    hints: [],
    domainTask: { schema: "HAR-CHECK@v1", construct: "sel.check-in", scored: false, payload: {} },
  } as unknown as Step;
  await patchShell(sessionId, (shell) => {
    shell.lesson.steps.splice(shell.state.stepIndex, 0, feelings);
    shell.state.taskSupport.drafts[feelings.id] = { itemKey: null, itemVersion: null, planVersion: 0, revision: 2, stage: null, draft: { feeling: SECRET.feeling }, savedAt: "2026-11-20T10:15:00.000Z" };
  });
  const gated = await readSource(fam.learnerToken);
  const whole = entryFor(gated, sessionId)!;
  assert.equal(whole.resume.stepId, feelings.id);
  assert.equal(whole.resume.workRevision, 2);
  assert.equal(whole.resume.artifactSummary, null);
  assert.deepEqual(whole.resume.artifactParts, []);
  assert.equal("outstandingQuestion" in whole.resume, false, "a gated whole-learner step shows no question on Today");
  for (const text of [SECRET.feeling, "How does your body feel", "Wound up"]) assert.ok(!gated.raw.includes(text), text);
});
