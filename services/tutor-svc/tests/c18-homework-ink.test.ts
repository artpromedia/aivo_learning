/**
 * Homework ink (lib/homework-ink.ts, routes/homework-work.ts): the learner's
 * drawing or handwritten working on a confirmed homework question, stored
 * as a learner work artifact in the scratch pad's private store and read
 * back on resume.
 *
 * 1. Pure rules: what homework-ink/1 accepts, and its type and size limits.
 *
 * 2. The real routes on real Postgres, ai-svc stubbed at the fetch boundary
 *    (no model is involved, and the suite proves none is called):
 *      - ink is saved only for the confirmed question as it reads now, on
 *        the learner's own open session; saved, retried (a replay),
 *        replaced (the old object queued `superseded`), refused to a stale
 *        writer, and read back from another client;
 *      - the work envelope names it by its ink artifactRef, which the work
 *        route authorizes against the ink row (revision, session, item,
 *        learner);
 *      - another learner, another session, an ended session, the discovery
 *        hold and a failing store each refuse with nothing written.
 *
 * The Postgres cases are skipped when DATABASE_URL is unset.
 */
import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { LEARNER_WORK_CONTRACT_VERSION } from "@aivo/lesson-shell/client";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { manageDiscovery } from "./helpers/discovery-release.js";
import { HOMEWORK_CONFIRMATION_CONTRACT } from "../src/lib/homework-work.js";
import {
  HOMEWORK_INK_CONTRACT,
  HOMEWORK_INK_MAX_POINTS_PER_STROKE,
  HOMEWORK_INK_MAX_STROKES,
  homeworkInkStorageKey,
  parseHomeworkInk,
  setHomeworkInkStoreForTests,
} from "../src/lib/homework-ink.js";
import type { KArtifactStore } from "../src/lib/k-artifact-storage.js";

const PLUS = "What is 7 + 3?";

const ink = (strokes: Array<Array<[number, number]>>, over: Record<string, unknown> = {}) => ({
  contract: HOMEWORK_INK_CONTRACT,
  width: 400,
  height: 300,
  strokes: strokes.map((points) => ({ points, tool: "pen", color: "#1F1B16", size: 3 })),
  ...over,
});

// ── 1. pure rules ────────────────────────────────────────────────────────────

describe("homework-ink/1 — what is accepted", () => {
  test("a drawing is read, canonicalized and bounded", () => {
    const ok = parseHomeworkInk(ink([[[10, 10], [20, 25]], [[30, 40]]]));
    assert.equal(ok.ok, true);
    assert.equal((ok as any).ink.strokes[0].color, "#1f1b16");
    const timed = parseHomeworkInk(ink([[[1, 1]]], { strokes: [{ points: [[1, 1, 0], [2, 2, 16]] }] }));
    assert.equal(timed.ok, true);
  });

  test("the type, the shape and the size are limited", () => {
    const code = (value: unknown) => {
      const out = parseHomeworkInk(value);
      return out.ok ? "ok" : `${out.refusal.status} ${out.refusal.body.code}`;
    };
    assert.equal(code({ contract: "image/png", width: 1, height: 1, strokes: [] }), "415 ink_type_unsupported");
    assert.equal(code("data:image/png;base64,AAAA"), "415 ink_type_unsupported");
    assert.equal(code({ ...ink([[[1, 1]]]), svg: "<svg/>" }), "400 invalid_ink");
    assert.equal(code(ink([[[401, 1]]])), "400 invalid_ink", "a point off the canvas");
    assert.equal(code(ink([[[1, Number.NaN]]])), "400 invalid_ink");
    assert.equal(code(ink([[]])), "400 invalid_ink", "a stroke with no points");
    assert.equal(code(ink([[[1, 1]]], { width: 5000 })), "400 invalid_ink");
    assert.equal(code({ ...ink([]), strokes: [{ points: [[1, 1]], color: "red" }] }), "400 invalid_ink");
    assert.equal(code(ink(Array.from({ length: HOMEWORK_INK_MAX_STROKES + 1 }, () => [[1, 1]]))), "413 ink_too_large");
    assert.equal(code(ink([Array.from({ length: HOMEWORK_INK_MAX_POINTS_PER_STROKE + 1 }, (_, i) => [i % 400, 1] as [number, number])])), "413 ink_too_large");
    assert.equal(code(ink(Array.from({ length: 17 }, () => Array.from({ length: 1000 }, (_, i) => [i % 400, 2] as [number, number])))), "413 ink_too_large", "16,384 points in all");
  });

  test("the storage key follows the scratch pad's private key scheme", () => {
    assert.equal(homeworkInkStorageKey("t-1", "l-1", "hwink_abc", 3), "scratch-pad/t-1/l-1/hw-ink-hwink_abc/ink-r3.json");
  });
});

// ── 2. the real routes on real Postgres ─────────────────────────────────────

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let app: FastifyInstance;
let db: any;
let dbm: typeof import("@aivo/db");
let orm: typeof import("drizzle-orm");
let signJWT: (payload: object, expiresIn?: string) => Promise<string>;
const realFetch = globalThis.fetch;
/** Every ai-svc call the routes make, by path. */
let aiCalls: string[] = [];

/** An in-memory private store; `failPuts` makes every write fail. */
const objects = new Map<string, { body: Buffer; contentType: string }>();
let failPuts = false;
const memoryStore: KArtifactStore = {
  async put(key, body, contentType) {
    if (failPuts) throw new Error("store down");
    objects.set(key, { body: Buffer.from(body), contentType });
  },
  async get(key) {
    return objects.get(key) ?? null;
  },
  async delete(key) {
    objects.delete(key);
  },
};

before(async () => {
  if (SKIP) return;
  const security = await import("@aivo/security");
  await security.initKeys();
  signJWT = security.signJWT;
  dbm = await import("@aivo/db");
  orm = await import("drizzle-orm");
  db = dbm.createDb(process.env.DATABASE_URL!);
  setHomeworkInkStoreForTests(memoryStore);
  const { registerHomeworkRoutes } = await import("../src/routes/homework.js");
  app = Fastify();
  registerHomeworkRoutes(app, db);
  await app.ready();
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input?.url ?? input);
    const sent = init?.body ? JSON.parse(String(init.body)) : null;
    const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
    if (url.includes("/api/ai/")) aiCalls.push(new URL(url).pathname);
    if (url.endsWith("/api/ai/homework/ocr")) {
      const problems = [
        { number: 1, problem_text: PLUS, confidence: 0.93, confidence_source: "runtime", needs_confirmation: false },
        { number: 2, problem_text: "Which shape has 3 sides?", extracted_choices: ["square", "triangle", "circle"], confidence: 0.95, confidence_source: "runtime", needs_confirmation: false },
      ];
      return json({ problems, raw_text: problems.map((p) => p.problem_text).join("\n"), detected_subject: { subject: "MATH", confidence: 0.9 }, confirm_threshold: 0.8 });
    }
    if (url.endsWith("/api/ai/homework/adapt")) {
      return json({ adapted_problems: sent.extracted_problems.map((p: any) => ({ problem_number: p.number, original: p.problem_text, adapted: p.problem_text, choices: p.extracted_choices ?? [], expected_answer: null })) });
    }
    if (url.endsWith("/api/responsible-ai/evaluate")) return json({ allowed: true, severity: "none", recommendedAction: "allow" });
    return json({ error: "unavailable in test" }, 503);
  }) as typeof fetch;
});

after(async () => {
  if (SKIP) return;
  globalThis.fetch = realFetch;
  setHomeworkInkStoreForTests(null);
  await app?.close();
  await dbm.closeDb(db);
});

beforeEach(() => {
  aiCalls = [];
  failPuts = false;
});

interface Who {
  tenantId: string;
  learnerId: string;
  token: string;
  adultToken: string;
}

async function family(): Promise<Who> {
  const { tenants, users, learners } = dbm;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `hwink-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "Ink Parent", role: "PARENT", email: `hwink-p-${stamp}@test.local` } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "Ink Learner", role: "LEARNER", email: `hwink-l-${stamp}@test.local` } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Ink Learner", gradeLevel: "3" } as any).returning();
  // Service-role tokens, as the C18 suite: access is decided by the subject.
  const token = await signJWT({ sub: learner.id, role: "service", tenantId: t.id }, "10m");
  const adultToken = await signJWT({ sub: parent.id, role: "service", tenantId: t.id }, "10m");
  return { tenantId: t.id, learnerId: learner.id, token, adultToken };
}

const call = async (token: string | null, method: "GET" | "POST" | "PUT", url: string, payload?: unknown, headers: Record<string, string> = {}) => {
  const res = await app.inject({ method, url, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers }, ...(payload === undefined ? {} : { payload: payload as any }) });
  let body: any = null;
  try {
    body = res.json();
  } catch {
    body = res.body;
  }
  return { status: res.statusCode, body };
};

const IMAGE = Buffer.from("the original worksheet page").toString("base64");

/** An uploaded, confirmed-on-question-1 assignment and a session on it. */
async function confirmedSession(w: Who) {
  const up = await call(w.token, "POST", "/api/tutors/homework/upload", { learnerId: w.learnerId, imageBase64: IMAGE, mimeType: "image/png", confirmationContract: HOMEWORK_CONFIRMATION_CONTRACT });
  assert.equal(up.status, 200, JSON.stringify(up.body).slice(0, 300));
  const assignmentId: string = up.body.assignment.id;
  const artifactId: string = up.body.assignment.artifactId;
  const confirmed = await call(w.token, "POST", `/api/tutors/homework/${assignmentId}/confirmation`, { learnerId: w.learnerId, expectedVersion: 1, artifactId, itemIndex: 0 });
  assert.equal(confirmed.status, 200, JSON.stringify(confirmed.body));
  const started = await call(w.token, "POST", "/api/tutors/homework/session/start", { learnerId: w.learnerId, assignmentId, questionIndex: 0 });
  assert.equal(started.status, 200, JSON.stringify(started.body).slice(0, 300));
  return { assignmentId, sessionId: started.body.sessionId as string, questionId: confirmed.body.questionId as string };
}

const putInk = (token: string, sessionId: string, body: Record<string, unknown>) => call(token, "PUT", `/api/tutors/homework/session/${sessionId}/ink`, { itemNumber: 1, questionRevision: 1, ...body });
const getInk = (token: string, sessionId: string, query = "") => call(token, "GET", `/api/tutors/homework/session/${sessionId}/ink${query}`);
const putWork = (token: string, sessionId: string, body: Record<string, unknown>) => call(token, "PUT", `/api/tutors/homework/session/${sessionId}/work`, { itemNumber: 1, questionRevision: 1, ...body });
const workWith = (ref: unknown) => ({ contractVersion: LEARNER_WORK_CONTRACT_VERSION, responseMode: "ink", parts: [{ kind: "artifact", id: "ink1", ref, interpretation: { status: "unconfirmed", text: null } }] });

async function inkRows(sessionId: string) {
  return db.select().from(dbm.homeworkWorkInks).where(orm.eq(dbm.homeworkWorkInks.sessionId, sessionId));
}

test("saved on the confirmed question, retried, replaced, refused to a stale writer, read back on another client; never sent to a model", { skip: SKIP }, async () => {
  const w = await family();
  const { sessionId, questionId, assignmentId } = await confirmedSession(w);
  aiCalls = [];

  const drawing = ink([[[10, 10], [60, 80], [120, 90]], [[200, 40], [220, 60]]]);
  const first = await putInk(w.token, sessionId, { questionId, baseRevision: 0, ink: drawing });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.deepEqual([first.body.saved, first.body.replayed, first.body.ink.revision, first.body.ink.binding], [true, false, 1, "current"]);
  const inkId: string = first.body.ink.inkId;
  assert.match(inkId, /^hwink_[0-9a-f-]{36}$/);
  assert.deepEqual(first.body.ink.artifactRef, { kind: "ink", scratchPadSessionId: inkId, artifactId: inkId, artifactRevision: 1 });
  assert.deepEqual([first.body.ink.strokeCount, first.body.ink.pointCount, first.body.ink.questionRevision, first.body.ink.questionId], [2, 5, 1, questionId]);
  assert.equal(first.body.ink.contentType, "application/json");
  assert.equal(JSON.stringify(first.body).includes("scratch-pad/"), false, "the storage key is never sent");
  const key1 = homeworkInkStorageKey(w.tenantId, w.learnerId, inkId, 1);
  assert.ok(objects.has(key1), "the strokes are in the private store");

  // A retry of the same save: a replay, written once.
  for (let i = 0; i < 2; i += 1) {
    const retry = await putInk(w.token, sessionId, { baseRevision: 0, ink: drawing });
    assert.deepEqual([retry.status, retry.body.replayed, retry.body.ink.revision], [200, true, 1]);
  }
  // Another drawing from the same base: a stale writer, nothing overwritten.
  const stale = await putInk(w.token, sessionId, { baseRevision: 0, ink: ink([[[1, 1]]]) });
  assert.deepEqual([stale.status, stale.body.code, stale.body.current.revision], [409, "stale_ink_revision", 1]);

  // The next revision; the old object is queued for deletion as superseded.
  const more = ink([[[10, 10], [60, 80], [120, 90]], [[200, 40], [220, 60]], [[300, 200], [310, 210]]]);
  const second = await putInk(w.token, sessionId, { baseRevision: 1, ink: more });
  assert.deepEqual([second.status, second.body.ink.revision, second.body.ink.inkId], [200, 2, inkId]);
  const queued = await db.select().from(dbm.tutorKPhotoObjectDeletions).where(orm.eq(dbm.tutorKPhotoObjectDeletions.storageKey, key1));
  assert.deepEqual(queued.map((q: any) => q.reason), ["superseded"]);
  assert.equal((await inkRows(sessionId)).length, 1);

  // Read back, on the learner's client and on the parent's.
  for (const token of [w.token, w.adultToken]) {
    const read = await getInk(token, sessionId);
    assert.equal(read.status, 200, JSON.stringify(read.body));
    assert.equal(read.body.assignmentId, assignmentId);
    const item = read.body.items["1"];
    assert.deepEqual([item.revision, item.binding, item.ink.contract, item.ink.strokes.length], [2, "current", HOMEWORK_INK_CONTRACT, 3]);
    assert.deepEqual(item.ink.strokes[2].points, [[300, 200], [310, 210]]);
  }
  const one = await getInk(w.token, sessionId, "?itemNumber=2");
  assert.deepEqual(one.body.items, {});

  // The work envelope names the ink; a stale revision of it is refused.
  const stalePart = await putWork(w.token, sessionId, { baseRevision: 0, value: workWith({ ...first.body.ink.artifactRef }) });
  assert.deepEqual([stalePart.status, stalePart.body.code], [409, "work_artifact_revision_mismatch"]);
  const work = await putWork(w.token, sessionId, { baseRevision: 0, value: workWith(second.body.ink.artifactRef) });
  assert.equal(work.status, 200, JSON.stringify(work.body));
  assert.deepEqual(work.body.work.value.parts[0].ref, second.body.ink.artifactRef);
  // A reference that claims a recognition homework ink never has is not authorized.
  const claimed = await putWork(w.token, sessionId, { baseRevision: 1, value: workWith({ ...second.body.ink.artifactRef, recognitionId: "rec-1" }) });
  assert.deepEqual([claimed.status, claimed.body.code], [403, "work_artifact_not_authorized"]);

  assert.deepEqual(aiCalls, [], "no model and no recognizer was called for ink");
});

test("bound to the confirmed question as it reads now, and to the learner's own open session", { skip: SKIP }, async () => {
  const w = await family();
  const { sessionId } = await confirmedSession(w);
  const drawing = ink([[[5, 5], [6, 6]]]);
  // Question 2 was never confirmed.
  const unconfirmed = await putInk(w.token, sessionId, { itemNumber: 2, baseRevision: 0, ink: drawing });
  assert.deepEqual([unconfirmed.status, unconfirmed.body.code], [409, "unconfirmed_question"]);
  const staleQuestion = await putInk(w.token, sessionId, { questionRevision: 2, baseRevision: 0, ink: drawing });
  assert.deepEqual([staleQuestion.status, staleQuestion.body.code], [409, "stale_question_revision"]);
  const otherId = await putInk(w.token, sessionId, { questionId: "hw:not-this-question", baseRevision: 0, ink: drawing });
  assert.deepEqual([otherId.status, otherId.body.code], [409, "stale_question_revision"]);
  const unknown = await putInk(w.token, sessionId, { itemNumber: 9, baseRevision: 0, ink: drawing });
  assert.deepEqual([unknown.status, unknown.body.code], [422, "invalid_problem_number"]);
  const wrongType = await putInk(w.token, sessionId, { baseRevision: 0, ink: { contract: "image/svg+xml", width: 1, height: 1, strokes: [] } });
  assert.deepEqual([wrongType.status, wrongType.body.code], [415, "ink_type_unsupported"]);
  const notJson = await call(w.token, "PUT", `/api/tutors/homework/session/${sessionId}/ink`, "<svg/>", { "content-type": "image/svg+xml" });
  assert.equal(notJson.status, 415);
  const tooLarge = await putInk(w.token, sessionId, { baseRevision: 0, ink: ink(Array.from({ length: HOMEWORK_INK_MAX_STROKES + 1 }, () => [[1, 1]])) });
  assert.deepEqual([tooLarge.status, tooLarge.body.code], [413, "ink_too_large"]);
  assert.equal((await inkRows(sessionId)).length, 0, "nothing was written");

  // Another learner can neither write nor read this attempt's ink.
  const other = await family();
  assert.equal((await putInk(other.token, sessionId, { baseRevision: 0, ink: drawing })).status, 403);
  assert.equal((await getInk(other.token, sessionId)).status, 403);

  // Ink drawn in this session cannot be attached to another learner's work, or to another session's.
  const saved = await putInk(w.token, sessionId, { baseRevision: 0, ink: drawing });
  assert.equal(saved.status, 200);
  const theirs = await confirmedSession(other);
  const foreign = await putWork(other.token, theirs.sessionId, { baseRevision: 0, value: workWith(saved.body.ink.artifactRef) });
  assert.deepEqual([foreign.status, foreign.body.code], [403, "work_artifact_not_authorized"]);
  const second = await call(w.token, "POST", "/api/tutors/homework/session/start", { learnerId: w.learnerId, assignmentId: (await confirmedSession(w)).assignmentId, questionIndex: 0 });
  const elsewhere = await putWork(w.token, second.body.sessionId, { baseRevision: 0, value: workWith(saved.body.ink.artifactRef) });
  assert.deepEqual([elsewhere.status, elsewhere.body.code], [409, "work_artifact_session_mismatch"]);

  // An ended session takes no more ink.
  await db.update(dbm.homeworkSessions).set({ endedAt: new Date() }).where(orm.eq(dbm.homeworkSessions.id, sessionId));
  const ended = await putInk(w.token, sessionId, { baseRevision: 1, ink: ink([[[7, 7]]]) });
  assert.deepEqual([ended.status, ended.body.code], [409, "session_already_completed"]);
  assert.equal((await getInk(w.token, sessionId)).status, 200, "a finished attempt's ink is still readable");
});

test("a failing store records nothing; a learner in discovery is held on both routes", { skip: SKIP }, async () => {
  const w = await family();
  const { sessionId } = await confirmedSession(w);
  failPuts = true;
  const down = await putInk(w.token, sessionId, { baseRevision: 0, ink: ink([[[5, 5]]]) });
  assert.deepEqual([down.status, down.body.code, down.body.retryable], [503, "ink_storage_unavailable", true]);
  assert.equal((await inkRows(sessionId)).length, 0);
  failPuts = false;

  await manageDiscovery(db, w.tenantId, w.learnerId);
  const held = { error: "discovery_review_required", state: "missing_brain" };
  const write = await putInk(w.token, sessionId, { baseRevision: 0, ink: ink([[[5, 5]]]) });
  assert.deepEqual([write.status, write.body], [409, held]);
  const read = await getInk(w.token, sessionId);
  assert.deepEqual([read.status, read.body], [409, held]);
  assert.equal((await inkRows(sessionId)).length, 0);
});
