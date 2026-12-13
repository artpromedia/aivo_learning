/**
 * LJ WS7, service side of INK-03 and INK-04, through the real scratch pad
 * routes (`registerScratchPadRoutes`, HTTP via Fastify inject, the in-memory
 * store the other scratch pad route suites use).
 *
 * INK-03: with no bucket in a production-like process, a submit used to fall
 *   back to this pod's disk, which the chart mounts read-only (EROFS, a raw
 *   500). It now answers a typed, non-retryable 503 before changing anything,
 *   and writes nothing to disk.
 * INK-04: the recognizer client read only MATH_RECOGNIZER_URL while the
 *   cluster ConfigMap sets MATH_RECOGNIZER_SVC_URL, so math ink never reached
 *   math-recognizer-svc. A submit now calls the URL the ConfigMap names.
 *
 * No real handwriting model is involved: the recognizer here is a local HTTP
 * stub that records the request and answers a fixed body.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type Server } from "node:http";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import Fastify from "fastify";
import { exportMetrics } from "@aivo/observability";
import { withUnmanagedDiscovery } from "./helpers/discovery-release.js";

// Storage and recognizer settings are read when their modules load, so they
// are fixed here, before the routes are imported below.
const LOCAL_DIR = mkdtempSync(join(tmpdir(), "aivo-lj-ws7-scratch-pad-"));
process.env.SCRATCH_PAD_LOCAL_DIR = LOCAL_DIR;
delete process.env.SCRATCH_PAD_S3_BUCKET;

const LEARNER = { id: "learner-1", userId: "user-learner-1", parentId: "user-parent-1", tenantId: "tenant-1" };
const headers = {
  "x-test-sub": LEARNER.userId,
  "x-test-role": "LEARNER",
  "x-test-tenant": LEARNER.tenantId,
  "content-type": "application/json",
};

/** The learner lookup the access helper runs; one fixed learner. */
function dbWithLearner() {
  const row = [{ id: LEARNER.id, userId: LEARNER.userId, parentId: LEARNER.parentId, tenantId: LEARNER.tenantId }];
  return {
    select: () => ({ from: () => ({ where: () => ({ limit: async () => row }) }) }),
    insert: () => ({ values: async () => {} }),
    update: () => ({ set: () => ({ where: async () => {} }) }),
    transaction: async (fn: any) =>
      fn({
        insert: () => ({ values: async () => {} }),
        select: () => ({ from: () => ({ where: () => ({ limit: async () => [] }) }) }),
        execute: async () => {},
      }),
    execute: withUnmanagedDiscovery(async () => {}),
  };
}

let routes: typeof import("../src/routes/scratch-pad.js");
let storeModule: typeof import("../src/services/scratch-pad-store.js");
let recognizerStub: Server;
let recognizerUrl = "";
const recognizerCalls: Array<{ url: string; token: string | undefined; body: any }> = [];
let recognizerReply: Record<string, unknown> = {
  status: "proposed",
  reading: { text: "72" },
  confidence: 0.42,
  model: { id: "test-reader", version: "synthetic-1" },
  qualificationId: "synthetic-qualification",
  needsConfirmation: true,
  usableForScoring: false,
};

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => resolve(raw));
  });
}

before(async () => {
  recognizerStub = createServer(async (req, res) => {
    const raw = await readBody(req);
    recognizerCalls.push({
      url: req.url ?? "",
      token: req.headers["x-service-token"] as string | undefined,
      body: raw ? JSON.parse(raw) : null,
    });
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(recognizerReply));
  });
  await new Promise<void>((resolve) => recognizerStub.listen(0, "127.0.0.1", resolve));
  recognizerUrl = `http://127.0.0.1:${(recognizerStub.address() as AddressInfo).port}`;
  routes = await import("../src/routes/scratch-pad.js");
  storeModule = await import("../src/services/scratch-pad-store.js");
});

after(async () => {
  await new Promise<void>((resolve) => recognizerStub.close(() => resolve()));
  rmSync(LOCAL_DIR, { recursive: true, force: true });
});

async function buildApp() {
  const store = new storeModule.InMemoryScratchPadStore();
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (req) => {
    const sub = req.headers["x-test-sub"];
    if (typeof sub === "string" && sub) {
      (req as any).auth = {
        sub,
        role: String(req.headers["x-test-role"] ?? "LEARNER"),
        tenantId: String(req.headers["x-test-tenant"] ?? LEARNER.tenantId),
      };
    }
  });
  routes.registerScratchPadRoutes(app, dbWithLearner(), { store });
  await app.ready();
  return { app, store };
}

async function sessionWithInk(
  app: Awaited<ReturnType<typeof buildApp>>["app"],
  recognitionPolicy?: string,
) {
  const created = await app.inject({
    method: "POST",
    url: "/api/learning/scratch-pad/sessions",
    headers,
    payload: {
      learnerId: LEARNER.id,
      mode: "math_grid",
      prompt: "Show your work for 47 + 25.",
      tutorKey: "nova",
      subjectId: "math",
      lessonId: "lesson-1",
      gradeBand: "3",
      ...(recognitionPolicy ? { recognitionPolicy } : {}),
    },
  });
  assert.ok(created.statusCode === 200 || created.statusCode === 201, created.body);
  const { session, pageId } = created.json() as { session: { id: string }; pageId: string };
  const stroke = (id: string) => ({
    id,
    tool: "pencil",
    color: "#1f2937",
    width: 4,
    points: [
      { x: 0, y: 0, t: 0, pointerType: "pen" },
      { x: 20, y: 20, t: 16, pointerType: "pen" },
    ],
    createdAt: "2026-01-01T00:00:00.000Z",
  });
  const saved = await app.inject({
    method: "POST",
    url: `/api/learning/scratch-pad/sessions/${session.id}/autosave`,
    headers,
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
  assert.equal(saved.statusCode, 200, saved.body);
  return session.id;
}

function filesUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true }).map(String);
}

/** The refusal counter as the service's /metrics exposition prints it. */
function submitRefusals(): number {
  const line = exportMetrics()
    .split("\n")
    .find((l) => l.startsWith('learning_svc_scratch_pad_storage_refusals_total{') && l.includes('route="submit"'));
  return line ? Number(line.split(" ").at(-1)) : 0;
}

/** Run `fn` with env overrides, then put every value back. */
async function withEnv<T>(overrides: Record<string, string | undefined>, fn: () => Promise<T>): Promise<T> {
  const before: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(overrides)) {
    before[key] = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    return await fn();
  } finally {
    for (const [key, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test("INK-03: with no bucket in production a submit is a typed 503 and nothing is written to disk", async () => {
  const { app, store } = await buildApp();
  const sessionId = await sessionWithInk(app);
  const refusedBefore = submitRefusals();

  for (const nodeEnv of ["production", "staging"]) {
    const refused = await withEnv({ NODE_ENV: nodeEnv }, () =>
      app.inject({ method: "POST", url: `/api/learning/scratch-pad/sessions/${sessionId}/submit`, headers, payload: {} }),
    );
    assert.equal(refused.statusCode, 503, `${nodeEnv}: ${refused.body}`);
    const body = refused.json() as { code: string; retryable: boolean; learnerMessage: string };
    assert.equal(body.code, "scratch_pad_storage_unconfigured");
    assert.equal(body.retryable, false, "Retry cannot fix a missing bucket");
    assert.ok(body.learnerMessage.length > 0);
    assert.ok(!/EROFS|ENOENT|read-only|\.data/i.test(refused.body), "no filesystem error reaches the client");
  }
  assert.deepEqual(filesUnder(LOCAL_DIR), [], "nothing was written to this pod's disk");
  assert.equal((await store.getSession(sessionId))?.status, "active", "the session is untouched, strokes kept");
  assert.equal(await store.latestArtifact(sessionId), null, "no artifact row was recorded");
  assert.equal(submitRefusals(), refusedBefore + 2, "each refusal is counted");

  const exportRefused = await withEnv({ NODE_ENV: "production" }, () =>
    app.inject({ method: "POST", url: `/api/learning/scratch-pad/sessions/${sessionId}/export`, headers, payload: { format: "json" } }),
  );
  assert.equal(exportRefused.statusCode, 503, exportRefused.body);
  assert.equal((exportRefused.json() as { code: string }).code, "scratch_pad_storage_unconfigured");

  // The same session turns in once the process has a store again (here: the
  // development local directory).
  const stored = await withEnv({ NODE_ENV: "test", MATH_RECOGNIZER_URL: recognizerUrl }, () =>
    app.inject({ method: "POST", url: `/api/learning/scratch-pad/sessions/${sessionId}/submit`, headers, payload: {} }),
  );
  assert.equal(stored.statusCode, 200, stored.body);
  assert.equal((stored.json() as { submitted: boolean }).submitted, true);
  assert.ok(filesUnder(LOCAL_DIR).some((f) => f.endsWith("vector-v1.json")), "the artifact is stored outside production");
  await app.close();
});

test("INK-04: a submit reaches math-recognizer-svc at the URL the cluster ConfigMap names", async () => {
  const { app } = await buildApp();
  const sessionId = await sessionWithInk(app);
  recognizerCalls.length = 0;

  const submit = await withEnv(
    { NODE_ENV: "test", MATH_RECOGNIZER_URL: undefined, MATH_RECOGNIZER_SVC_URL: `${recognizerUrl}/` },
    () => app.inject({ method: "POST", url: `/api/learning/scratch-pad/sessions/${sessionId}/submit`, headers, payload: {} }),
  );
  assert.equal(submit.statusCode, 200, submit.body);

  assert.equal(recognizerCalls.length, 1, "one recognizer call for the turned-in ink");
  const call = recognizerCalls[0];
  assert.equal(call.url, "/api/math-recognizer/handwriting/read");
  assert.ok(call.token, "the service token is presented");
  assert.deepEqual(Object.keys(call.body).sort(), ["strokes", "subject"]);
  assert.equal(call.body.subject, "math");
  assert.equal(call.body.strokes.length, 2, "the active strokes are sent");
  for (const stroke of call.body.strokes) {
    assert.deepEqual(Object.keys(stroke).sort(), ["points", "tool"]);
    assert.equal("id" in stroke, false);
    for (const point of stroke.points) {
      assert.deepEqual(Object.keys(point).sort(), ["t", "x", "y"]);
    }
  }

  const body = submit.json() as { recognition: { confidenceBand: string; nextStep: string } };
  // A proposal from the recognizer is still a proposal: the learner confirms
  // before anything is scored (LJ-D6). 0.42 is never "recognized".
  assert.notEqual(body.recognition.confidenceBand, "recognized");
  assert.notEqual(body.recognition.nextStep, "accept");
  await app.close();
});

test("INK-04: an unavailable reader is surfaced as provider-unavailable", async () => {
  const { app } = await buildApp();
  const sessionId = await sessionWithInk(app);
  recognizerReply = {
    status: "not_available",
    reason: "provider_off",
    needsConfirmation: true,
    usableForScoring: false,
  };
  try {
    const submit = await withEnv(
      { NODE_ENV: "test", MATH_RECOGNIZER_URL: recognizerUrl },
      () =>
        app.inject({
          method: "POST",
          url: `/api/learning/scratch-pad/sessions/${sessionId}/submit`,
          headers,
          payload: {},
        }),
    );
    assert.equal(submit.statusCode, 200, submit.body);
    const body = submit.json() as {
      recognition: { providerUnavailable: boolean; nextStep: string; recourseOptions: unknown[] };
    };
    assert.equal(body.recognition.providerUnavailable, true);
    assert.ok(body.recognition.recourseOptions.length > 0);
  } finally {
    recognizerReply = {
      status: "proposed",
      reading: { text: "72" },
      confidence: 0.42,
      model: { id: "test-reader", version: "synthetic-1" },
      qualificationId: "synthetic-qualification",
      needsConfirmation: true,
      usableForScoring: false,
    };
    await app.close();
  }
});

test("INK-04: a reader proposal under scored policy still requires learner confirmation", async () => {
  const { app } = await buildApp();
  const sessionId = await sessionWithInk(app, "scored");
  recognizerReply = {
    status: "proposed",
    reading: { text: "72" },
    confidence: 0.96,
    model: { id: "test-reader", version: "synthetic-1" },
    qualificationId: "synthetic-qualification",
    needsConfirmation: true,
    usableForScoring: false,
  };
  try {
    const submit = await withEnv(
      { NODE_ENV: "test", MATH_RECOGNIZER_URL: recognizerUrl },
      () =>
        app.inject({
          method: "POST",
          url: `/api/learning/scratch-pad/sessions/${sessionId}/submit`,
          headers,
          payload: {},
        }),
    );
    assert.equal(submit.statusCode, 200, submit.body);
    const body = submit.json() as {
      receipt?: unknown;
      recognition: {
        nextStep: string;
        recourseOptions: unknown[];
        confidenceBand: string;
      };
    };
    assert.equal(body.receipt, undefined);
    assert.equal(body.recognition.confidenceBand, "recognized");
    assert.equal(body.recognition.nextStep, "ask_learner_confirm");
    assert.ok(body.recognition.recourseOptions.length > 0);
  } finally {
    recognizerReply = {
      status: "proposed",
      reading: { text: "72" },
      confidence: 0.42,
      model: { id: "test-reader", version: "synthetic-1" },
      qualificationId: "synthetic-qualification",
      needsConfirmation: true,
      usableForScoring: false,
    };
    await app.close();
  }
});

test("INK-04: a reader proposal without confidence is stored as zero and still requires confirmation", async () => {
  const { app, store } = await buildApp();
  const sessionId = await sessionWithInk(app, "scored");
  recognizerReply = {
    status: "proposed",
    reading: { text: "72" },
    model: { id: "test-reader", version: "synthetic-1" },
    qualificationId: "synthetic-qualification",
    needsConfirmation: true,
    usableForScoring: false,
  };
  try {
    const submit = await withEnv(
      { NODE_ENV: "test", MATH_RECOGNIZER_URL: recognizerUrl },
      () =>
        app.inject({
          method: "POST",
          url: `/api/learning/scratch-pad/sessions/${sessionId}/submit`,
          headers,
          payload: {},
        }),
    );
    assert.equal(submit.statusCode, 200, submit.body);
    const body = submit.json() as {
      receipt?: unknown;
      recognition: { recognitionId: string; nextStep: string };
    };
    assert.equal(body.receipt, undefined);
    assert.equal(body.recognition.nextStep, "ask_learner_confirm");
    const recognition = await store.getRecognition(body.recognition.recognitionId);
    assert.equal(recognition?.confidence, 0);
  } finally {
    recognizerReply = {
      status: "proposed",
      reading: { text: "72" },
      confidence: 0.42,
      model: { id: "test-reader", version: "synthetic-1" },
      qualificationId: "synthetic-qualification",
      needsConfirmation: true,
      usableForScoring: false,
    };
    await app.close();
  }
});

test("INK-04: the service-specific name still wins, and production has no localhost default", async () => {
  const { resolveMathRecognizerUrl } = await import("../src/services/scratch-pad-recognizer.js");
  assert.equal(
    resolveMathRecognizerUrl({ NODE_ENV: "production", MATH_RECOGNIZER_URL: "http://a:3000", MATH_RECOGNIZER_SVC_URL: "http://b:3000" }),
    "http://a:3000",
  );
  assert.equal(resolveMathRecognizerUrl({ NODE_ENV: "production", MATH_RECOGNIZER_SVC_URL: "http://b:3000" }), "http://b:3000");
  assert.equal(resolveMathRecognizerUrl({ NODE_ENV: "production" }), null);
  assert.equal(resolveMathRecognizerUrl({ NODE_ENV: "staging" }), null);
  assert.equal(resolveMathRecognizerUrl({ NODE_ENV: "development" }), "http://localhost:3062");

  // With neither name set the stub is never called, and the submit still
  // succeeds on the low-confidence path that asks the learner to confirm.
  const { app } = await buildApp();
  const sessionId = await sessionWithInk(app);
  recognizerCalls.length = 0;
  const submit = await withEnv(
    { NODE_ENV: "development", MATH_RECOGNIZER_URL: undefined, MATH_RECOGNIZER_SVC_URL: undefined },
    async () => {
      // development keeps local storage; the recognizer default points at a
      // port nothing listens on here, which the client reports as unavailable.
      return app.inject({ method: "POST", url: `/api/learning/scratch-pad/sessions/${sessionId}/submit`, headers, payload: {} });
    },
  );
  assert.equal(submit.statusCode, 200, submit.body);
  assert.equal(recognizerCalls.length, 0);
  assert.notEqual((submit.json() as { recognition: { nextStep: string } }).recognition.nextStep, "accept");
  await app.close();
});
