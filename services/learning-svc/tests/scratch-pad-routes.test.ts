/**
 * Scratch pad route integration tests: session lifecycle (create → autosave
 * → submit → feedback → history), idempotent autosave replay, permission
 * scoping (unauthorized user cannot access another learner's artifacts),
 * confidence-aware recognition (low confidence never marks wrong), and
 * adult review ledgering.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { Writable } from "node:stream";
import Fastify from "fastify";
import {
  createLogger,
  registerObservabilityPlugin,
  registerSafeErrorHandler,
} from "@aivo/observability";
import { learners, learnerTeachers, lessonSessions } from "@aivo/db";
import {
  putScratchPadObject,
  scratchPadStorageMode,
} from "../src/lib/scratch-pad-storage.js";
import { registerScratchPadRoutes } from "../src/routes/scratch-pad.js";
import { withUnmanagedDiscovery } from "./helpers/discovery-release.js";
import {
  computePayloadDigest,
  InMemoryScratchPadStore,
} from "../src/services/scratch-pad-store.js";

process.env.SCRATCH_PAD_LOCAL_DIR = ".data/scratch-pad-test";

const LEARNER = {
  id: "00000000-0000-4000-8000-000000000001",
  userId: "user-learner-1",
  parentId: "user-parent-1",
  tenantId: "tenant-1",
};
const OTHER_LEARNER = {
  id: "00000000-0000-4000-8000-000000000002",
  userId: "user-learner-2",
  parentId: "user-parent-2",
  tenantId: "tenant-2",
};

/** Cycle-safe walk of a drizzle SQL clause collecting bound string params. */
function collectStringParams(node: unknown, seen = new Set<object>(), out = new Set<string>()) {
  if (typeof node === "string") {
    out.add(node);
    return out;
  }
  if (!node || typeof node !== "object" || seen.has(node as object)) return out;
  seen.add(node as object);
  if (Array.isArray(node)) {
    for (const item of node) collectStringParams(item, seen, out);
    return out;
  }
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    // Skip table/column back-references (they cycle and carry no params).
    if (key === "table" || key === "schema") continue;
    collectStringParams(value, seen, out);
  }
  return out;
}

/**
 * The access helper selects learners by id/userId via
 * select().from(learners).where(or(eq..)).limit(1). This drizzle-shaped fake
 * resolves against a fixed learner table by extracting the bound params from
 * the where clause.
 */
function dbWithLearners(lessonSession?: Record<string, unknown>) {
  const rows = [LEARNER, OTHER_LEARNER];
  return {
    select: () => ({
      from: (table: unknown) => ({
        where: (clause: any) => {
          const params = collectStringParams(clause);
          const matchingRows = () => {
            if (table === lessonSessions) {
              return lessonSession && params.has(String(lessonSession.id)) ? [lessonSession] : [];
            }
            if (table === learners) {
              const match = rows.find((r) => params.has(r.id) || params.has(r.userId));
              return match
                ? [{
                    id: match.id,
                    userId: match.userId,
                    parentId: match.parentId,
                    tenantId: match.tenantId,
                    schoolId: null,
                    districtId: null,
                    districtReleasedAt: null,
                  }]
                : [];
            }
            if (
              table === learnerTeachers &&
              params.has(LEARNER.id) &&
              params.has("user-teacher-1")
            ) {
              return [{ id: "synthetic-accepted-teacher-link" }];
            }
            return [];
          };
          return {
            limit: async () => matchingRows(),
            then: (resolve: (rows: unknown[]) => unknown, reject: (error: unknown) => unknown) =>
              Promise.resolve(matchingRows()).then(resolve, reject),
          };
        },
      }),
    }),
    insert: () => ({ values: async () => {} }),
    update: () => ({ set: () => ({ where: async () => {} }) }),
    transaction: async (fn: any) =>
      fn({
        insert: () => ({ values: async () => {} }),
        select: () => ({ from: () => ({ where: () => ({ limit: async () => [] }) }) }),
        execute: async () => {},
      }),
    // The discovery release gate reads this learner as unmanaged (no registry row).
    execute: withUnmanagedDiscovery(async () => {}),
  };
}

function authAs(sub: string, role: string, tenantId: string) {
  return { sub, role, tenantId };
}

async function buildApp(
  store: InMemoryScratchPadStore,
  lessonSession?: Record<string, unknown>,
  logger?: ReturnType<typeof createLogger>,
) {
  const app = Fastify({ logger: false });
  if (logger) {
    registerObservabilityPlugin(app, "learning-svc", { logger });
    registerSafeErrorHandler(app, logger);
  }
  const db = dbWithLearners(lessonSession);
  // Simulated auth hook: tests set x-test-sub / x-test-role / x-test-tenant.
  app.addHook("onRequest", async (req) => {
    const sub = req.headers["x-test-sub"];
    if (typeof sub === "string" && sub) {
      (req as any).auth = authAs(
        sub,
        String(req.headers["x-test-role"] ?? "LEARNER"),
        String(req.headers["x-test-tenant"] ?? "tenant-1"),
      );
    }
  });
  registerScratchPadRoutes(app, db, { store });
  await app.ready();
  return app;
}

const learnerHeaders = {
  "x-test-sub": "user-learner-1",
  "x-test-role": "LEARNER",
  "x-test-tenant": "tenant-1",
  "content-type": "application/json",
};
const parentHeaders = {
  "x-test-sub": "user-parent-1",
  "x-test-role": "PARENT",
  "x-test-tenant": "tenant-1",
  "content-type": "application/json",
};
const teacherHeaders = {
  "x-test-sub": "user-teacher-1",
  "x-test-role": "TEACHER",
  "x-test-tenant": "tenant-1",
  "content-type": "application/json",
};
const unrelatedTeacherHeaders = {
  ...teacherHeaders,
  "x-test-sub": "user-teacher-unrelated",
};
const strangerHeaders = {
  "x-test-sub": "user-stranger",
  "x-test-role": "PARENT",
  "x-test-tenant": "tenant-2",
  "content-type": "application/json",
};

function stroke(id: string) {
  return {
    id,
    tool: "pencil",
    color: "#1f2937",
    width: 4,
    points: [
      { x: 0, y: 0, t: 0, pointerType: "touch" },
      { x: 20, y: 20, t: 16, pointerType: "touch" },
    ],
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

async function createSession(app: any, overrides: Record<string, unknown> = {}) {
  const response = await app.inject({
    method: "POST",
    url: "/api/learning/scratch-pad/sessions",
    headers: learnerHeaders,
    payload: {
      learnerId: LEARNER.id,
      mode: "math_grid",
      prompt: "Show your work for 47 + 25.",
      tutorKey: "nova",
      subjectId: "math",
      lessonId: "lesson-1",
      gradeBand: "3",
      ...overrides,
    },
  });
  return response;
}

test("create session validates mode/template and returns adaptation", async () => {
  const store = new InMemoryScratchPadStore();
  const app = await buildApp(store);

  const bad = await createSession(app, { mode: "not_a_mode" });
  assert.equal(bad.statusCode, 400);

  const badTemplate = await createSession(app, { template: "music_staff" });
  assert.equal(badTemplate.statusCode, 400);
  assert.equal(JSON.parse(badTemplate.body).error, "template_not_allowed_for_mode");

  const wrongTutor = await createSession(app, { tutorKey: "harmony" });
  assert.equal(wrongTutor.statusCode, 400);

  const ok = await createSession(app);
  assert.equal(ok.statusCode, 201);
  const body = JSON.parse(ok.body);
  assert.equal(body.session.mode, "math_grid");
  assert.equal(body.session.template, "math_grid");
  assert.equal(body.session.status, "active");
  assert.ok(body.pageId);
  assert.ok(body.adaptation.visibleTools.length > 0);
  assert.ok(Array.isArray(body.accessibilityAlternatives));
  await app.close();
});

test("tombstoned sessions return 404 and disappear from history and lesson listings", async () => {
  const store = new InMemoryScratchPadStore();
  const app = await buildApp(store);
  const created = await createSession(app);
  assert.equal(created.statusCode, 201, created.body);
  const { session } = JSON.parse(created.body);
  const stored = store.sessions.get(session.id);
  stored.status = "deleted";
  stored.deletedAt = new Date();

  const get = await app.inject({
    method: "GET",
    url: `/api/learning/scratch-pad/sessions/${session.id}`,
    headers: learnerHeaders,
  });
  assert.equal(get.statusCode, 404);

  const history = await app.inject({
    method: "GET",
    url: `/api/learning/scratch-pad/learners/${LEARNER.id}/history`,
    headers: learnerHeaders,
  });
  assert.equal(history.statusCode, 200);
  assert.deepEqual(JSON.parse(history.body).history, []);

  const lesson = await app.inject({
    method: "GET",
    url: `/api/learning/scratch-pad/lessons/lesson-1?learnerId=${LEARNER.id}`,
    headers: learnerHeaders,
  });
  assert.equal(lesson.statusCode, 200);
  assert.deepEqual(JSON.parse(lesson.body).sessions, []);
  await app.close();
});

test("bound show_work step overrides requested recognition policy; unbound retains it", async () => {
  const store = new InMemoryScratchPadStore();
  const app = await buildApp(store, {
    id: "lesson-1",
    learnerId: LEARNER.id,
    sessionData: {
      lessonShell: {
        lesson: {
          steps: [
            { id: "step-1", workMode: "show_work" },
            { id: "step-legacy", workMode: "legacy_invalid" },
          ],
        },
        state: { stepIndex: 0 },
      },
    },
  });

  const bound = await createSession(app, {
    lessonSessionId: "lesson-1",
    beatId: "step-1",
    recognitionPolicy: "assistive",
  });
  assert.equal(bound.statusCode, 201, bound.body);
  assert.equal(JSON.parse(bound.body).session.recognitionPolicy, "scored");

  const resolvedWithoutMode = await createSession(app, {
    lessonSessionId: "lesson-1",
    beatId: "step-legacy",
    recognitionPolicy: "scored",
  });
  assert.equal(resolvedWithoutMode.statusCode, 201, resolvedWithoutMode.body);
  assert.equal(JSON.parse(resolvedWithoutMode.body).session.recognitionPolicy, "assistive");

  const unbound = await createSession(app, { recognitionPolicy: "assistive" });
  assert.equal(unbound.statusCode, 201, unbound.body);
  assert.equal(JSON.parse(unbound.body).session.recognitionPolicy, "assistive");
  await app.close();
});

test("scratch-pad request logs omit synthetic stroke coordinates and point arrays", async () => {
  const originalFetch = globalThis.fetch;
  const originalRecognizerUrl = process.env.MATH_RECOGNIZER_URL;
  const lines: string[] = [];
  const captureStream = new Writable({
    write(chunk, _encoding, callback) {
      lines.push(String(chunk));
      callback();
    },
  });
  const logger = createLogger("learning-svc", undefined, captureStream);
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        status: "not_available",
        reason: "provider_off",
        confidence: 0.1,
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    )) as typeof fetch;
  process.env.MATH_RECOGNIZER_URL = "http://reader.test";

  const store = new InMemoryScratchPadStore();
  const app = await buildApp(store, undefined, logger);
  try {
    const created = await createSession(app, { recognitionPolicy: "assistive" });
    assert.equal(created.statusCode, 201, created.body);
    const { session, pageId } = JSON.parse(created.body);
    const syntheticStroke = {
      ...stroke("synthetic-log-stroke"),
      points: [
        { x: 987.654, y: 12.345, t: 0, pointerType: "pen" },
        { x: 988.654, y: 13.345, t: 16, pointerType: "pen" },
      ],
    };
    const autosave = await app.inject({
      method: "POST",
      url: `/api/learning/scratch-pad/sessions/${session.id}/autosave`,
      headers: learnerHeaders,
      payload: {
        sessionId: session.id,
        pageId,
        seq: 1,
        strokes: [syntheticStroke],
        objects: [],
        removedStrokeIds: [],
        removedObjectIds: [],
        clientClock: "2026-01-01T00:00:01.000Z",
        schemaVersion: 1,
      },
    });
    assert.equal(autosave.statusCode, 200, autosave.body);

    const invalidAutosave = await app.inject({
      method: "POST",
      url: `/api/learning/scratch-pad/sessions/${session.id}/autosave`,
      headers: learnerHeaders,
      payload: {
        sessionId: session.id,
        pageId,
        seq: 2,
        strokes: [{ ...syntheticStroke, color: "url(evil)" }],
        objects: [],
        removedStrokeIds: [],
        removedObjectIds: [],
        clientClock: "2026-01-01T00:00:02.000Z",
        schemaVersion: 1,
      },
    });
    assert.equal(invalidAutosave.statusCode, 422);

    const submitted = await app.inject({
      method: "POST",
      url: `/api/learning/scratch-pad/sessions/${session.id}/submit`,
      headers: learnerHeaders,
      payload: {},
    });
    assert.equal(submitted.statusCode, 200, submitted.body);

    const recognized = await app.inject({
      method: "POST",
      url: `/api/learning/scratch-pad/sessions/${session.id}/recognize`,
      headers: learnerHeaders,
      payload: { recognitionType: "math_expression" },
    });
    assert.equal(recognized.statusCode, 200, recognized.body);

    const captured = lines.join("");
    assert.ok(captured.length > 0);
    assert.doesNotMatch(captured, /987\.654/);
    assert.doesNotMatch(captured, /"points"\s*:\s*\[/);
  } finally {
    await app.close();
    globalThis.fetch = originalFetch;
    if (originalRecognizerUrl === undefined) delete process.env.MATH_RECOGNIZER_URL;
    else process.env.MATH_RECOGNIZER_URL = originalRecognizerUrl;
  }
});

test("unauthenticated and cross-tenant callers are rejected", async () => {
  const store = new InMemoryScratchPadStore();
  const app = await buildApp(store);

  const anon = await app.inject({
    method: "POST",
    url: "/api/learning/scratch-pad/sessions",
    headers: { "content-type": "application/json" },
    payload: { learnerId: LEARNER.id, mode: "free_draw", prompt: "draw" },
  });
  assert.equal(anon.statusCode, 401);

  const created = await createSession(app);
  const { session } = JSON.parse(created.body);

  const stranger = await app.inject({
    method: "GET",
    url: `/api/learning/scratch-pad/sessions/${session.id}`,
    headers: strangerHeaders,
  });
  assert.equal(stranger.statusCode, 403);

  const unrelatedTeacher = await app.inject({
    method: "GET",
    url: `/api/learning/scratch-pad/sessions/${session.id}`,
    headers: unrelatedTeacherHeaders,
  });
  assert.equal(unrelatedTeacher.statusCode, 403);

  const strangerPreview = await app.inject({
    method: "GET",
    url: `/api/learning/scratch-pad/sessions/${session.id}/preview`,
    headers: strangerHeaders,
  });
  assert.equal(strangerPreview.statusCode, 403);
  await app.close();
});

test("autosave applies deltas idempotently and enforces payload validity", async () => {
  const store = new InMemoryScratchPadStore();
  const app = await buildApp(store);
  const created = await createSession(app);
  const { session, pageId } = JSON.parse(created.body);

  const payload = {
    sessionId: session.id,
    pageId,
    seq: 1,
    strokes: [stroke("s1")],
    objects: [],
    removedStrokeIds: [],
    removedObjectIds: [],
    clientClock: "2026-01-01T00:00:01.000Z",
    schemaVersion: 1,
  };
  const first = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/autosave`,
    headers: learnerHeaders,
    payload,
  });
  assert.equal(first.statusCode, 200);
  assert.deepEqual(
    { applied: true, duplicate: false, strokeCount: 1 },
    (({ applied, duplicate, strokeCount }) => ({ applied, duplicate, strokeCount }))(
      JSON.parse(first.body),
    ),
  );

  // Replay (offline outbox retry) → duplicate no-op.
  const replay = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/strokes`,
    headers: learnerHeaders,
    payload,
  });
  assert.equal(replay.statusCode, 200);
  const replayBody = JSON.parse(replay.body);
  assert.equal(replayBody.duplicate, true);
  assert.equal(replayBody.strokeCount, 1);

  // Invalid stroke color rejected.
  const invalid = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/autosave`,
    headers: learnerHeaders,
    payload: {
      ...payload,
      seq: 2,
      strokes: [{ ...stroke("s2"), color: "url(evil)" }],
    },
  });
  assert.equal(invalid.statusCode, 422);
  await app.close();
});

test("submit is idempotent, stores artifact, and runs confidence-aware recognition", async () => {
  const store = new InMemoryScratchPadStore();
  const app = await buildApp(store);
  const created = await createSession(app);
  const { session, pageId } = JSON.parse(created.body);

  await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/autosave`,
    headers: learnerHeaders,
    payload: {
      sessionId: session.id,
      pageId,
      seq: 1,
      strokes: [stroke("s1"), stroke("s2")],
      objects: [],
      removedStrokeIds: [],
      removedObjectIds: [],
      clientClock: "2026-01-01T00:00:01.000Z",
      schemaVersion: 1,
    },
  });

  const submit = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/submit`,
    headers: learnerHeaders,
    payload: {},
  });
  assert.equal(submit.statusCode, 200);
  const submitBody = JSON.parse(submit.body);
  assert.equal(submitBody.submitted, true);
  assert.equal(submitBody.duplicate, false);
  assert.equal(submitBody.strokeCount, 2);
  assert.ok(submitBody.artifactId);
  // math_grid defaults to assistive recognition; ink-only work must land in
  // a low-confidence band that requires confirmation — never a wrong mark.
  assert.ok(submitBody.recognition);
  assert.notEqual(submitBody.recognition.confidenceBand, "recognized");
  assert.notEqual(submitBody.recognition.nextStep, "accept");

  const again = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/submit`,
    headers: learnerHeaders,
    payload: {},
  });
  assert.equal(JSON.parse(again.body).duplicate, true);

  // Autosave after submit is refused.
  const late = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/autosave`,
    headers: learnerHeaders,
    payload: {
      sessionId: session.id,
      pageId,
      seq: 3,
      strokes: [],
      objects: [],
      removedStrokeIds: [],
      removedObjectIds: [],
      clientClock: "2026-01-01T00:00:09.000Z",
      schemaVersion: 1,
    },
  });
  assert.equal(late.statusCode, 409);
  await app.close();
});

test("typed (keyboard alternative) input recognizes deterministically", async () => {
  const store = new InMemoryScratchPadStore();
  const app = await buildApp(store);
  const created = await createSession(app, {
    mode: "sentence_writing",
    tutorKey: "sage",
    subjectId: "ela",
    template: "primary_lines",
  });
  const { session, pageId } = JSON.parse(created.body);

  await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/autosave`,
    headers: learnerHeaders,
    payload: {
      sessionId: session.id,
      pageId,
      seq: 1,
      strokes: [],
      objects: [
        {
          id: "o1",
          kind: "typed_text_block",
          x: 10,
          y: 10,
          value: "The cat sat on the mat.",
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      ],
      removedStrokeIds: [],
      removedObjectIds: [],
      clientClock: "2026-01-01T00:00:01.000Z",
      schemaVersion: 1,
    },
  });

  const recognize = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/recognize`,
    headers: learnerHeaders,
    payload: { expected: "The cat sat on the mat." },
  });
  assert.equal(recognize.statusCode, 200);
  const body = JSON.parse(recognize.body);
  assert.equal(body.confidenceBand, "recognized");
  assert.equal(body.result.match, true);
  assert.equal(body.requiresHumanReview, false);
  // assistive policy: even a confident recognition may not auto-mark wrong.
  assert.equal(body.decision.mayMarkIncorrect, false);

  // Learner confirms the uncertain-or-confident result.
  const confirm = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/confirm`,
    headers: learnerHeaders,
    payload: { recognitionId: body.recognitionId },
  });
  assert.equal(JSON.parse(confirm.body).learnerConfirmed, true);
  await app.close();
});

test("bound math scratch-pad confirmation accepts an equivalent typed answer", async () => {
  const store = new InMemoryScratchPadStore();
  const app = await buildApp(store, {
    id: "lesson-1",
    learnerId: LEARNER.id,
    sessionData: {
      lessonShell: {
        lesson: { steps: [{ id: "step-1", answer: "1/2" }] },
        state: { stepIndex: 0 },
      },
    },
  });
  const created = await createSession(app, {
    mode: "math_grid",
    template: "math_grid",
    prompt: "Enter one half.",
  });
  const { session, pageId } = JSON.parse(created.body);
  await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/autosave`,
    headers: learnerHeaders,
    payload: {
      sessionId: session.id,
      pageId,
      seq: 1,
      strokes: [],
      objects: [
        {
          id: "math-answer",
          kind: "typed_text_block",
          x: 10,
          y: 10,
          value: "0.5",
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      ],
      removedStrokeIds: [],
      removedObjectIds: [],
      clientClock: "2026-01-01T00:00:01.000Z",
      schemaVersion: 1,
    },
  });
  const recognize = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/recognize`,
    headers: learnerHeaders,
    payload: { recognitionType: "math_expression" },
  });
  assert.equal(recognize.statusCode, 200, recognize.body);
  const recognition = JSON.parse(recognize.body);
  const confirmed = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/confirm`,
    headers: learnerHeaders,
    payload: { recognitionId: recognition.recognitionId },
  });
  assert.equal(confirmed.statusCode, 200, confirmed.body);
  const stored = await store.getRecognition(recognition.recognitionId);
  assert.equal((stored?.resultJson as Record<string, unknown>).match, true);
  await app.close();
});

test("adult review is ledgered; feedback flows; learners cannot post feedback", async () => {
  const store = new InMemoryScratchPadStore();
  const app = await buildApp(store);
  const created = await createSession(app);
  const { session, pageId } = JSON.parse(created.body);
  await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/autosave`,
    headers: learnerHeaders,
    payload: {
      sessionId: session.id,
      pageId,
      seq: 1,
      strokes: [stroke("s1")],
      objects: [],
      removedStrokeIds: [],
      removedObjectIds: [],
      clientClock: "2026-01-01T00:00:01.000Z",
      schemaVersion: 1,
    },
  });
  await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/submit`,
    headers: learnerHeaders,
    payload: {},
  });

  // Parent views → review event ledgered.
  const parentView = await app.inject({
    method: "GET",
    url: `/api/learning/scratch-pad/sessions/${session.id}`,
    headers: parentHeaders,
  });
  assert.equal(parentView.statusCode, 200);
  assert.equal(store.reviewEvents.filter((e) => e.action === "viewed").length, 1);
  assert.equal(store.reviewEvents[0].actorType, "parent");

  // Learner self-view is NOT ledgered as review.
  await app.inject({
    method: "GET",
    url: `/api/learning/scratch-pad/sessions/${session.id}`,
    headers: learnerHeaders,
  });
  assert.equal(store.reviewEvents.filter((e) => e.action === "viewed").length, 1);

  // Learner cannot post feedback.
  const learnerFeedback = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/feedback`,
    headers: learnerHeaders,
    payload: { feedbackText: "I like my own work" },
  });
  assert.equal(learnerFeedback.statusCode, 403);

  // Teacher feedback moves the session to reviewed.
  const teacherFeedback = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/feedback`,
    headers: teacherHeaders,
    payload: { feedbackText: "Nice regrouping — check the ones column." },
  });
  assert.equal(teacherFeedback.statusCode, 201);
  const after = await store.getSession(session.id);
  assert.equal(after.status, "reviewed");

  // Preview streams for authorized parent.
  const preview = await app.inject({
    method: "GET",
    url: `/api/learning/scratch-pad/sessions/${session.id}/preview`,
    headers: parentHeaders,
  });
  assert.equal(preview.statusCode, 200);
  assert.match(String(preview.headers["content-type"]), /image\/svg\+xml/);
  assert.match(preview.body, /<svg/);
  // Vector preview must not contain script or foreign content.
  assert.doesNotMatch(preview.body, /<script/i);
  await app.close();
});

test("history returns sessions with feedback summaries; export streams", async () => {
  const store = new InMemoryScratchPadStore();
  const app = await buildApp(store);
  const created = await createSession(app);
  const { session, pageId } = JSON.parse(created.body);
  await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/autosave`,
    headers: learnerHeaders,
    payload: {
      sessionId: session.id,
      pageId,
      seq: 1,
      strokes: [stroke("s1")],
      objects: [],
      removedStrokeIds: [],
      removedObjectIds: [],
      clientClock: "2026-01-01T00:00:01.000Z",
      schemaVersion: 1,
    },
  });

  const history = await app.inject({
    method: "GET",
    url: `/api/learning/scratch-pad/learners/${LEARNER.id}/history`,
    headers: parentHeaders,
  });
  assert.equal(history.statusCode, 200);
  const historyBody = JSON.parse(history.body);
  assert.equal(historyBody.history.length, 1);
  assert.equal(historyBody.history[0].session.mode, "math_grid");

  const exported = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/export`,
    headers: teacherHeaders,
    payload: { format: "svg" },
  });
  assert.equal(exported.statusCode, 201);
  const { exportId } = JSON.parse(exported.body);
  const stream = await app.inject({
    method: "GET",
    url: `/api/learning/scratch-pad/sessions/${session.id}/exports/${exportId}`,
    headers: teacherHeaders,
  });
  assert.equal(stream.statusCode, 200);
  assert.match(stream.body, /<svg/);
  assert.equal(store.reviewEvents.some((event) => event.action === "export_downloaded"), true);

  // Lesson listing scoped by learner.
  const lesson = await app.inject({
    method: "GET",
    url: `/api/learning/scratch-pad/lessons/lesson-1?learnerId=${LEARNER.id}`,
    headers: teacherHeaders,
  });
  assert.equal(lesson.statusCode, 200);
  assert.equal(JSON.parse(lesson.body).sessions.length, 1);
  await app.close();
});

test("status transitions are guarded", async () => {
  const store = new InMemoryScratchPadStore();
  const app = await buildApp(store);
  const created = await createSession(app);
  const { session } = JSON.parse(created.body);

  const invalid = await app.inject({
    method: "PATCH",
    url: `/api/learning/scratch-pad/sessions/${session.id}`,
    headers: learnerHeaders,
    payload: { status: "reviewed" },
  });
  assert.equal(invalid.statusCode, 409);

  const abandon = await app.inject({
    method: "PATCH",
    url: `/api/learning/scratch-pad/sessions/${session.id}`,
    headers: learnerHeaders,
    payload: { status: "abandoned" },
  });
  assert.equal(abandon.statusCode, 200);
  assert.equal(JSON.parse(abandon.body).session.status, "abandoned");

  const resume = await app.inject({
    method: "PATCH",
    url: `/api/learning/scratch-pad/sessions/${session.id}`,
    headers: learnerHeaders,
    payload: { status: "active" },
  });
  assert.equal(JSON.parse(resume.body).session.status, "active");
  await app.close();
});

test("G7: tuple strokes, spatial erase->rewrite, re-open revision bump, seq conflict, and confirm operationId conflict", async () => {
  process.env.AIVO_ALLOW_TEST_FAULT_INJECTION = "1";
  const store = new InMemoryScratchPadStore();
  const app = await buildApp(store);
  const created = await createSession(app, { recognitionPolicy: "scored" });
  const { session, pageId } = JSON.parse(created.body);

  // 1. Interrupted autosave rolls back cleanly and allows retry.
  const crashed = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/autosave`,
    headers: { ...learnerHeaders, "x-aivo-test-fault": "autosave_mid_write" },
    payload: {
      sessionId: session.id,
      pageId,
      seq: 1,
      strokes: [
        {
          id: "wrong-digit",
          tool: "pen",
          color: "#111827",
          width: 4,
          points: [
            [10, 10, 0, 0.7],
            [30, 30, 16, 0.7],
          ],
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      ],
      objects: [],
      removedStrokeIds: [],
      removedObjectIds: [],
      clientClock: "2026-01-01T00:00:01.000Z",
      schemaVersion: 1,
    },
  });
  assert.equal(crashed.statusCode, 503);

  const retrySeq1 = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/autosave`,
    headers: learnerHeaders,
    payload: {
      sessionId: session.id,
      pageId,
      seq: 1,
      strokes: [
        {
          id: "wrong-digit",
          tool: "pen",
          color: "#111827",
          width: 4,
          points: [
            [10, 10, 0, 0.7],
            [30, 30, 16, 0.7],
          ],
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      ],
      objects: [],
      removedStrokeIds: [],
      removedObjectIds: [],
      clientClock: "2026-01-01T00:00:01.000Z",
      schemaVersion: 1,
    },
  });
  assert.equal(retrySeq1.statusCode, 200);
  assert.equal(JSON.parse(retrySeq1.body).applied, true);

  // Divergent payload at seq 1 -> 409 autosave_seq_conflict.
  const seqConflict = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/autosave`,
    headers: learnerHeaders,
    payload: {
      sessionId: session.id,
      pageId,
      seq: 1,
      strokes: [stroke("divergent-stroke")],
      objects: [],
      removedStrokeIds: [],
      removedObjectIds: [],
      clientClock: "2026-01-01T00:00:01.000Z",
      schemaVersion: 1,
    },
  });
  assert.equal(seqConflict.statusCode, 409);
  assert.equal(JSON.parse(seqConflict.body).error, "autosave_seq_conflict");

  // 2. Spatial eraser stroke removes wrong-digit, then rewrite adds rewritten-digit.
  await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/autosave`,
    headers: learnerHeaders,
    payload: {
      sessionId: session.id,
      pageId,
      seq: 2,
      strokes: [
        {
          id: "eraser-1",
          tool: "eraser",
          color: "#ffffff",
          width: 12,
          points: [
            [8, 30, 20],
            [32, 8, 36],
          ],
          createdAt: "2026-01-01T00:00:02.000Z",
        },
        {
          id: "rewritten-digit",
          tool: "pen",
          color: "#111827",
          width: 4,
          points: [
            [100, 100, 40, 0.8],
            [120, 120, 56, 0.8],
          ],
          createdAt: "2026-01-01T00:00:03.000Z",
        },
      ],
      objects: [],
      removedStrokeIds: [],
      removedObjectIds: [],
      clientClock: "2026-01-01T00:00:03.000Z",
      schemaVersion: 1,
    },
  });

  const sub1 = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/submit`,
    headers: learnerHeaders,
    payload: {},
  });
  assert.equal(sub1.statusCode, 200);
  const sub1Body = JSON.parse(sub1.body);
  assert.equal(sub1Body.artifactRevision, 1);
  // Only rewritten-digit survives spatial erasing!
  assert.equal(sub1Body.strokeCount, 1);
  assert.ok(Array.isArray(sub1Body.recognition.recourseOptions));

  // 3. Re-open submitted session -> active, add work, re-submit -> artifactRevision 2.
  const reopen = await app.inject({
    method: "PATCH",
    url: `/api/learning/scratch-pad/sessions/${session.id}`,
    headers: learnerHeaders,
    payload: { status: "active" },
  });
  assert.equal(reopen.statusCode, 200);
  assert.equal(JSON.parse(reopen.body).session.status, "active");

  const sub2 = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/submit`,
    headers: learnerHeaders,
    payload: {},
  });
  const sub2Body = JSON.parse(sub2.body);
  assert.equal(sub2Body.artifactRevision, 2);

  // 4. Confirm recourse with operationId idempotency and conflict detection.
  const recId = sub2Body.recognition.recognitionId;
  const conf1 = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/confirm`,
    headers: learnerHeaders,
    payload: {
      recognitionId: recId,
      operationId: "op-confirm-1",
      resolutionMode: "typed_fallback",
      correctedValue: "72",
    },
  });
  assert.equal(conf1.statusCode, 200);
  const conf1Body = JSON.parse(conf1.body);
  assert.equal(conf1Body.duplicate, false);
  assert.equal(conf1Body.selectedAnswer, "72");
  assert.equal(conf1Body.receipt.artifactRevision, 2);

  const confReplay = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/confirm`,
    headers: learnerHeaders,
    payload: {
      recognitionId: recId,
      operationId: "op-confirm-1",
      resolutionMode: "typed_fallback",
      correctedValue: "72",
    },
  });
  assert.equal(confReplay.statusCode, 200);
  assert.equal(JSON.parse(confReplay.body).duplicate, true);

  const confConflict = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/confirm`,
    headers: learnerHeaders,
    payload: {
      recognitionId: recId,
      operationId: "op-confirm-1",
      resolutionMode: "typed_fallback",
      correctedValue: "99",
    },
  });
  assert.equal(confConflict.statusCode, 409);
  assert.equal(JSON.parse(confConflict.body).error, "operation_conflict");

  delete process.env.AIVO_ALLOW_TEST_FAULT_INJECTION;
  await app.close();
});

test("autosave keeps points in object references and reports tampered snapshots unavailable", async () => {
  const store = new InMemoryScratchPadStore();
  const app = await buildApp(store);
  const created = await createSession(app);
  const { session, pageId } = JSON.parse(created.body);
  const payload = {
    sessionId: session.id,
    pageId,
    seq: 1,
    strokes: [
      {
        ...stroke("points-only"),
        points: [{ x: 987.654, y: 12.345, t: 0, pointerType: "pen" }],
      },
    ],
    objects: [],
    removedStrokeIds: [],
    removedObjectIds: [],
    clientClock: "2026-01-01T00:00:01.000Z",
    schemaVersion: 1,
  };
  const saved = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/autosave`,
    headers: learnerHeaders,
    payload,
  });
  assert.equal(saved.statusCode, 200, saved.body);

  const page = store.pages.get(pageId);
  const firstRef = page.strokesJson;
  assert.equal(firstRef.$ref, "scratch-pad-object/1");
  assert.equal(firstRef.key.endsWith(`page-${pageId}-s1.json`), true);
  assert.match(firstRef.digest, /^sha256:[0-9a-f]{64}$/);
  assert.equal(firstRef.strokeCount, 1);
  assert.equal(firstRef.objectCount, 0);
  assert.ok(firstRef.byteSize > 0);
  assert.deepEqual(page.objectsJson, []);
  assert.equal(store.ledger[0].payloadJson.$ref, "scratch-pad-object/1");
  assert.equal(
    store.ledger[0].payloadJson.key.endsWith(`autosave-${pageId}-s1.json`),
    true,
  );
  assert.doesNotMatch(JSON.stringify([page, store.ledger]), /987\.654|"points"\s*:/);

  const read = await app.inject({
    method: "GET",
    url: `/api/learning/scratch-pad/sessions/${session.id}`,
    headers: learnerHeaders,
  });
  assert.equal(read.statusCode, 200, read.body);
  assert.equal(JSON.parse(read.body).pages[0].strokesJson[0].points[0].x, 987.654);

  const next = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/autosave`,
    headers: learnerHeaders,
    payload: { ...payload, seq: 2, strokes: [] },
  });
  assert.equal(next.statusCode, 200, next.body);
  assert.equal(
    store.objectDeletionQueue.some(
      (queued) => queued.storageKey === firstRef.key && queued.reason === "superseded",
    ),
    true,
  );

  await putScratchPadObject(
    page.strokesJson.key,
    JSON.stringify({ strokes: [], objects: [] }),
    "application/json",
  );
  const tampered = await app.inject({
    method: "GET",
    url: `/api/learning/scratch-pad/sessions/${session.id}`,
    headers: learnerHeaders,
  });
  assert.equal(tampered.statusCode, 503, tampered.body);
  assert.deepEqual(JSON.parse(tampered.body), {
    error: "scratch_pad_points_unavailable",
  });
  await app.close();
});

test("legacy inline scratch-pad snapshots remain readable", async () => {
  const store = new InMemoryScratchPadStore();
  const app = await buildApp(store);
  const created = await createSession(app);
  const { session, pageId } = JSON.parse(created.body);
  const legacy = [stroke("legacy-inline")];
  store.pages.get(pageId).strokesJson = legacy;

  const response = await app.inject({
    method: "GET",
    url: `/api/learning/scratch-pad/sessions/${session.id}`,
    headers: learnerHeaders,
  });
  assert.equal(response.statusCode, 200, response.body);
  assert.deepEqual(JSON.parse(response.body).pages[0].strokesJson, legacy);
  await app.close();
});

test("legacy inline ledger rows retain payload-digest replay fallback", async () => {
  const store = new InMemoryScratchPadStore();
  const sessionId = "legacy-session";
  const pageId = "legacy-page";
  const session = await store.createSession({
    id: sessionId,
    tenantId: LEARNER.tenantId,
    learnerId: LEARNER.id,
    mode: "math_grid",
    template: "math_grid",
    pageId,
  });
  const payload = {
    sessionId,
    pageId,
    seq: 1,
    strokes: [stroke("legacy-ledger")],
    objects: [],
    removedStrokeIds: [],
    removedObjectIds: [],
    clientClock: "2026-01-01T00:00:01.000Z",
    schemaVersion: 1,
  };
  store.pages.get(pageId).strokesJson = payload.strokes;
  store.ledger.push({
    id: "legacy-ledger-row",
    sessionId,
    pageId,
    tenantId: LEARNER.tenantId,
    seq: 1,
    payloadJson: payload,
    payloadDigest: undefined,
    strokeCount: payload.strokes.length,
  });
  assert.equal(
    store.ledger[0].payloadDigest,
    undefined,
  );
  const replay = await store.applyAutosave(session, payload as any, "replay");
  assert.equal(replay.duplicate, true);
  assert.equal(replay.applied, false);
  assert.equal(replay.payloadDigest, computePayloadDigest(payload as any));
});

test(
  "autosave refuses before writes when object storage is unconfigured",
  {
    skip:
      scratchPadStorageMode({ ...process.env, NODE_ENV: "production" }) !==
      "unconfigured",
  },
  async () => {
    const store = new InMemoryScratchPadStore();
    const app = await buildApp(store);
    const created = await createSession(app);
    const { session, pageId } = JSON.parse(created.body);
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    let response: any;
    try {
      response = await app.inject({
        method: "POST",
        url: `/api/learning/scratch-pad/sessions/${session.id}/autosave`,
        headers: learnerHeaders,
        payload: {
          sessionId: session.id,
          pageId,
          seq: 1,
          strokes: [stroke("unconfigured")],
          objects: [],
          removedStrokeIds: [],
          removedObjectIds: [],
          clientClock: "2026-01-01T00:00:01.000Z",
          schemaVersion: 1,
        },
      });
    } finally {
      if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = originalNodeEnv;
    }
    assert.equal(response.statusCode, 503, response.body);
    assert.equal(JSON.parse(response.body).code, "scratch_pad_storage_unconfigured");
    assert.deepEqual(store.pages.get(pageId).strokesJson, []);
    assert.deepEqual(store.pages.get(pageId).objectsJson, []);
    assert.equal(store.ledger.length, 0);
    assert.equal(store.sessions.get(session.id).lastSeq, 0);
    await app.close();
  },
);
