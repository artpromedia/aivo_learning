/**
 * lesson-servability.test.mjs — the lesson servability probe (mobile E2E shard
 * fixes, Bug 1) that seed-preflight runs through staging-fixture-health.mjs.
 *
 * Pinned:
 *  - the probe sends the request the MOBILE stage sends (a drift guard reads
 *    the shared hook's sources), with the learner's bearer and the native
 *    client header, and never replays an ambiguous POST;
 *  - a pass needs a gate-approved session AND contentSource "generated"
 *    (owner direction 2026-12-03); an authored lesson fails as
 *    content_source_not_generated, is never retried, and its session is
 *    still abandoned;
 *  - a pass abandons the session it created; a refusal is reported as codes
 *    through the controller's own parser, retried only when the server says
 *    an identical request can end differently;
 *  - the trace lands in the manifest and the JSONL file, and carries no
 *    learner id, token or free text;
 *  - the CLI exits 0 / 4 / 2 and prints the ::error line with the gate codes;
 *  - before it probes, the CLI waits a bounded time for the parent's hub to
 *    report a stored generated lesson (reads only, parent bearer), records the
 *    wait as `reserve`, and never lets the wait change the probe's verdict.
 *
 * The exclusive-gate step that also runs the probe lives in apps/mobile and
 * ships with PR 2 (it is outside PR 1's scope); its composition test ships
 * there too.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  EXIT_MISCONFIGURED,
  EXIT_NOT_SERVABLE,
  EXIT_SERVABLE,
  MOBILE_STAGE_ACCEPTS_STATUSES,
  MOBILE_STAGE_CLIENT_CAPABILITIES,
  NOT_GENERATED_CODE,
  PREPARE_DROPPABLE_CAPABILITIES,
  REQUIRED_CONTENT_SOURCE,
  STOCK_POLL_MS,
  STOCK_WAIT_MS,
  awaitStoredLesson,
  describeServability,
  describeStock,
  mobileStagePrepareBody,
  probeLessonServability,
  recordServabilityTrace,
  runCli,
} from "../lesson-servability.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const LEARNER = "5e4b6fd1-b51d-4462-b2c3-ac5f97964142";
const TOKEN = "learner-bearer-token-value";
const BASE = "https://staging.example.test";
const PREPARE = `${BASE}/api/bff/learning/api/learning/lesson-shell/prepare`;

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** A scripted fetch: each call takes the next responder; every request is recorded. */
function scriptedFetch(responders) {
  const calls = [];
  const queue = [...responders];
  const impl = async (url, init = {}) => {
    const headers = Object.fromEntries(Object.entries(init.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
    calls.push({ url: String(url), method: init.method ?? "GET", headers, body: init.body ? JSON.parse(init.body) : null });
    const next = queue.shift();
    if (!next) throw new Error(`unexpected request ${init.method} ${url}`);
    return typeof next === "function" ? next(url, init) : next;
  };
  return { impl, calls };
}

const fixedDeps = (fetchImpl, extra = {}) => {
  let clock = 0;
  const slept = [];
  let n = 0;
  return {
    slept,
    deps: {
      base: BASE,
      token: TOKEN,
      learnerId: LEARNER,
      tutorSlug: "nova",
      fetchImpl,
      now: () => clock,
      sleep: async (ms) => {
        slept.push(ms);
        clock += ms;
      },
      newKey: () => `lesson-prep-probe-key-${++n}`,
      newRequestId: () => `lsp-req${n}`,
      ...extra,
    },
  };
};

const REFUSAL = {
  error: "lesson_gate_failed",
  code: "lesson_gate_failed",
  retryable: false,
  failedGates: ["redteam-review"],
  requestId: "req-1",
  verdictOutcome: "rejected",
  verdictSource: "cache_hit",
  reviewFailureReasons: ["transfer_novelty", "resource_content_accessibility", "a reviewer quote with spaces"],
  verdictId: "rtv_abcdefgh1234",
  lessonDigestPrefix: "0123456789ab",
  contentSource: "authored",
  scriptRetired: false,
  fallbacksTried: ["authored"],
};

test("the probe's request is the mobile stage's fresh prepare (drift guard against the shared hook's sources)", () => {
  const caps = readFileSync(path.join(ROOT, "apps/web/src/lib/lesson-shell/clientCapabilities.ts"), "utf8");
  const rn = /navigator\.product === "ReactNative"\)\s*\{\s*return\s*(\{[^}]*\})/.exec(caps);
  assert.ok(rn, "clientCapabilities.ts still has a ReactNative branch returning a literal");
  const rnCaps = Function(`return (${rn[1]});`)();
  const stage = readFileSync(path.join(ROOT, "apps/web/src/lib/lesson-shell/useLearnerStageSession.ts"), "utf8");
  assert.match(stage, /clientCapabilities: \{ \.\.\.options\.clientCapabilities, evidence_form: true \}/);
  assert.deepEqual({ ...rnCaps, evidence_form: true }, { ...MOBILE_STAGE_CLIENT_CAPABILITIES });

  const types = readFileSync(path.join(ROOT, "packages/lesson-shell/src/types.ts"), "utf8");
  const resumeCode = /export const RESUME_UNAVAILABLE_CODE = "([a-z_]+)"/.exec(types)[1];
  const optIn = /export const OPT_IN_PREPARE_STATUSES = \[([^\]]*)\]/.exec(types)[1]
    .split(",")
    .map((s) => s.trim())
    .map((s) => (s === "RESUME_UNAVAILABLE_CODE" ? resumeCode : s.replace(/"/g, "")));
  const api = readFileSync(path.join(ROOT, "apps/web/src/lib/api/lesson-shell.ts"), "utf8");
  assert.match(api, /\[\.\.\.input\.acceptsStatuses, "preparing" as const\]/, "prepareLessonShell still appends preparing");
  assert.deepEqual([...MOBILE_STAGE_ACCEPTS_STATUSES], [...optIn, "preparing"]);

  const session = readFileSync(path.join(ROOT, "apps/web/src/lib/lesson-shell/useLessonSession.ts"), "utf8");
  assert.match(session, /acceptsStatuses: \[\.\.\.OPT_IN_PREPARE_STATUSES\]/);
  assert.match(session, /prepareLessonShell\(input, freshOperationKey\(\), \{ signal: prepareAbort\.signal, acceptPreparing: true \}\)/);
  const mobile = readFileSync(path.join(ROOT, "apps/mobile/src/screens/TutorStage.tsx"), "utf8");
  assert.match(mobile, /import \{ useLearnerStageSession as useLessonSession \} from "@\/lib\/lesson-shell\/useLearnerStageSession"/);

  assert.deepEqual(mobileStagePrepareBody({ learnerId: LEARNER, tutorSlug: "nova" }), {
    learnerId: LEARNER,
    tutorSlug: "nova",
    mode: "lesson",
    clientCapabilities: {
      tts: true, audio_output: true, captions: true, keyboard: true, evidence_form: true, first_then: true, visual_timer: true,
      learner_experience_v2: true, supported_activity_contract: "v2",
    },
    acceptsStatuses: ["placement_deferred", "resume_unavailable", "preparing"],
    startFresh: true,
  });
});

test("a pass: learner bearer + native header + idempotency key, then the probe session is abandoned", async () => {
  const { impl, calls } = scriptedFetch([json(200, { sessionId: "sess-1", contentSource: "generated" }), json(200, { accepted: true })]);
  const { deps } = fixedDeps(impl);
  const t = await probeLessonServability(deps);
  assert.equal(REQUIRED_CONTENT_SOURCE, "generated");
  assert.equal(t.outcome, "passed");
  assert.equal(t.servable, true);
  assert.equal(t.code, null);
  assert.equal(t.contentSource, "generated");
  assert.equal(t.sessionAbandoned, true);
  assert.equal(calls.length, 2);
  const [post, abandon] = calls;
  assert.equal(post.url, PREPARE);
  assert.equal(post.method, "POST");
  assert.equal(post.headers.authorization, `Bearer ${TOKEN}`);
  assert.equal(post.headers["x-aivo-client"], "native");
  assert.equal(post.headers["idempotency-key"], "lesson-prep-probe-key-1");
  assert.deepEqual(post.body, mobileStagePrepareBody({ learnerId: LEARNER, tutorSlug: "nova" }));
  assert.equal(abandon.url, `${BASE}/api/bff/learning/api/learning/lesson-shell/sess-1/abandon`);
  assert.equal(abandon.method, "POST");
  assert.equal(abandon.headers.authorization, `Bearer ${TOKEN}`);
});

test("the probe drops exactly the keys the app drops (drift guard against prepareLessonShell)", () => {
  const api = readFileSync(path.join(ROOT, "apps/web/src/lib/api/lesson-shell.ts"), "utf8");
  const list = /const PREPARE_DROPPABLE_CAPABILITIES: ReadonlySet<string> = new Set\(\[([\s\S]*?)\]\);/.exec(api);
  assert.ok(list, "lesson-shell.ts still declares PREPARE_DROPPABLE_CAPABILITIES as a literal");
  const appKeys = [...list[1].matchAll(/"([a-z0-9_]+)"/g)].map((m) => m[1]);
  assert.deepEqual([...PREPARE_DROPPABLE_CAPABILITIES], appKeys);
  assert.match(api, /const V2_EXPERIENCE_KEYS = \["learner_experience_v2", "supported_activity_contract"\] as const;/);
});

const unknownKeys = (keys) => json(400, {
  error: "invalid_client_capabilities",
  code: "invalid_client_capabilities",
  issues: [{ code: "unrecognized_keys", keys, path: [], message: "Unrecognized key(s) in object" }],
});

test("an older service that rejects new capability keys: the probe drops them once under the SAME key, as the app does", async () => {
  const { impl, calls } = scriptedFetch([
    unknownKeys(["first_then", "visual_timer", "learner_experience_v2"]),
    json(200, { sessionId: "sess-legacy", contentSource: "generated" }),
    json(200, { accepted: true }),
  ]);
  const { deps } = fixedDeps(impl);
  const t = await probeLessonServability(deps);
  assert.equal(t.outcome, "passed");
  assert.deepEqual(t.droppedCapabilities, ["first_then", "visual_timer", "learner_experience_v2", "supported_activity_contract"]);
  assert.equal(calls.length, 3);
  const [first, second] = calls;
  assert.equal(second.headers["idempotency-key"], first.headers["idempotency-key"]);
  assert.deepEqual(first.body.clientCapabilities, { ...MOBILE_STAGE_CLIENT_CAPABILITIES });
  assert.deepEqual(second.body.clientCapabilities, { tts: true, audio_output: true, captions: true, keyboard: true, evidence_form: true });
});

test("a capability refusal the app would not downgrade is reported as is, with no second post", async () => {
  for (const refusal of [
    unknownKeys(["tts"]),
    unknownKeys(["first_then", "first_then"]),
    json(400, { code: "invalid_client_capabilities", issues: [{ code: "invalid_type", path: ["tts"] }] }),
    json(400, { code: "invalid_client_capabilities" }),
  ]) {
    const { impl, calls } = scriptedFetch([refusal]);
    const { deps } = fixedDeps(impl);
    const t = await probeLessonServability(deps);
    assert.equal(t.outcome, "error");
    assert.equal(t.code, "invalid_client_capabilities");
    assert.equal(calls.length, 1);
  }
});

test("a second capability refusal after the downgrade is reported, not retried again", async () => {
  const { impl, calls } = scriptedFetch([unknownKeys(["first_then"]), unknownKeys(["visual_timer"])]);
  const { deps } = fixedDeps(impl);
  const t = await probeLessonServability(deps);
  assert.equal(t.outcome, "error");
  assert.equal(t.code, "invalid_client_capabilities");
  assert.deepEqual(t.droppedCapabilities, ["first_then"]);
  assert.equal(calls.length, 2);
});

test("a gate-approved AUTHORED lesson is not servable: content_source_not_generated, one attempt, session still abandoned", async () => {
  for (const served of [{ contentSource: "authored" }, { contentSource: "seeded" }, {}]) {
    const { impl, calls } = scriptedFetch([json(200, { sessionId: "sess-a", ...served }), json(200, { accepted: true })]);
    const { deps, slept } = fixedDeps(impl);
    const t = await probeLessonServability(deps);
    assert.equal(t.outcome, "not_generated", JSON.stringify(served));
    assert.equal(t.servable, false);
    assert.equal(t.httpStatus, 200);
    assert.equal(t.code, NOT_GENERATED_CODE);
    assert.equal(t.code, "content_source_not_generated");
    assert.equal(t.contentSource, served.contentSource ?? null);
    assert.equal(t.sessionAbandoned, true);
    assert.deepEqual(calls.map((c) => c.method), ["POST", "POST"], "never retried: a retry cannot change the source");
    assert.match(calls[1].url, /sess-a\/abandon$/);
    assert.deepEqual(slept, []);
    assert.match(t.hint, /AIVO_TEST_BRIDGE_AUTHORED_FALLBACK/);
    const line = describeServability(t);
    assert.match(line, /^not_generated — HTTP 200 content_source_not_generated/);
    assert.match(line, new RegExp(`contentSource: ${served.contentSource ?? "unknown"} \\(required: generated\\)`));
  }
  // The abandon failing is reported, not hidden.
  const stuck = scriptedFetch([json(200, { sessionId: "sess-b", contentSource: "authored" }), json(500, {})]);
  const t = await probeLessonServability(fixedDeps(stuck.impl).deps);
  assert.equal(t.sessionAbandoned, false);
  assert.match(describeServability(t), /probe session NOT abandoned/);
});

test("a decided refusal: one attempt, codes only, through the controller's parser", async () => {
  const { impl, calls } = scriptedFetch([json(503, REFUSAL)]);
  const { deps, slept } = fixedDeps(impl);
  const t = await probeLessonServability(deps);
  assert.equal(calls.length, 1, "retryable:false is never retried");
  assert.deepEqual(slept, []);
  assert.equal(t.outcome, "refused");
  assert.equal(t.servable, false);
  assert.equal(t.httpStatus, 503);
  assert.equal(t.code, "lesson_gate_failed");
  assert.deepEqual(t.failedGates, ["redteam-review"]);
  assert.deepEqual(t.refusal.reviewFailureReasons, ["transfer_novelty", "resource_content_accessibility"], "free text is dropped");
  assert.equal(t.refusal.verdictSource, "cache_hit");
  assert.equal(t.refusal.lessonDigestPrefix, "0123456789ab");
  assert.deepEqual(t.refusal.fallbacksTried, ["authored"]);
  assert.match(t.hint, /authored lesson/);
  const serialized = JSON.stringify(t);
  assert.ok(!serialized.includes(LEARNER), "the trace never carries the learner id");
  assert.ok(!serialized.includes(TOKEN));
  assert.ok(!serialized.includes("reviewer quote"));
  const line = describeServability(t);
  assert.match(line, /failedGates: redteam-review/);
  assert.match(line, /reasons: transfer_novelty, resource_content_accessibility/);
  assert.match(line, /digest: 0123456789ab/);
  assert.match(line, /verdict: rejected \(cache_hit\)/);
});

test("a refusal the server marks retryable is tried again under a NEW key, then reported", async () => {
  const undecided = { ...REFUSAL, retryable: true, verdictOutcome: null, verdictSource: "fresh_review", reviewFailureReasons: ["review_not_completed"] };
  const { impl, calls } = scriptedFetch([json(503, undecided), json(503, undecided), json(503, undecided)]);
  const { deps, slept } = fixedDeps(impl);
  const t = await probeLessonServability(deps);
  assert.equal(calls.length, 3, "1 + LESSON_SHELL_PREPARE_GATE_RETRIES attempts");
  assert.deepEqual(new Set(calls.map((c) => c.headers["idempotency-key"])).size, 3);
  assert.deepEqual(slept, [3_000, 10_000]);
  assert.equal(t.attempt, 3);
  assert.equal(t.outcome, "refused");

  const recover = scriptedFetch([json(503, undecided), json(200, { sessionId: "sess-2", contentSource: "generated" }), json(200, { accepted: true })]);
  const passed = await probeLessonServability(fixedDeps(recover.impl).deps);
  assert.equal(passed.servable, true);
  assert.equal(passed.attempt, 2);
});

test("202 preparing reconciles through the authorized GET with the SAME key; the POST is never replayed", async () => {
  const { impl, calls } = scriptedFetch([
    json(202, { status: "preparing", retryAfterMs: 1_000 }),
    json(202, { status: "preparing" }),
    json(503, REFUSAL),
  ]);
  const { deps } = fixedDeps(impl);
  const t = await probeLessonServability(deps);
  assert.equal(t.outcome, "refused");
  assert.deepEqual(calls.map((c) => c.method), ["POST", "GET", "GET"]);
  for (const get of calls.slice(1)) {
    assert.equal(get.url, `${PREPARE}?learnerId=${LEARNER}&tutorSlug=nova`);
    assert.equal(get.headers["idempotency-key"], "lesson-prep-probe-key-1");
  }
});

test("an ambiguous POST (dropped connection or timeout) is reconciled, not replayed", async () => {
  const drop = () => {
    throw new TypeError("fetch failed");
  };
  const { impl, calls } = scriptedFetch([drop, json(200, { sessionId: "sess-3", contentSource: "generated" }), json(200, { accepted: true })]);
  const t = await probeLessonServability(fixedDeps(impl).deps);
  assert.equal(t.servable, true);
  assert.deepEqual(calls.map((c) => c.method), ["POST", "GET", "POST"]);
  assert.match(calls[2].url, /sess-3\/abandon$/);

  const pending = () => json(202, { status: "preparing" });
  const stuck = scriptedFetch([pending, ...Array.from({ length: 200 }, () => pending)]);
  const t2 = await probeLessonServability(fixedDeps(stuck.impl, { reconcileBudgetMs: 10_000, pollMs: 2_000 }).deps);
  assert.equal(t2.outcome, "error");
  assert.equal(t2.code, "prepare_reconcile_timeout");
  assert.equal(t2.servable, false);
});

const expired = (overrides = {}) => json(200, {
  status: "expired", operationState: "expired", code: "prepare_operation_expired",
  retryable: true, operationKey: "lesson-prep-probe-key-1", ...overrides,
});

test("a confirmed expiry can reclaim the original key once and still requires a generated session", async () => {
  const { impl, calls } = scriptedFetch([
    json(202, { status: "preparing" }), expired(), json(202, { status: "preparing" }),
    json(200, { status: "ready", sessionId: "recovered", contentSource: "generated" }), json(200, {}),
  ]);
  const result = await probeLessonServability(fixedDeps(impl).deps);
  assert.equal(result.servable, true);
  assert.equal(result.attempt, 2);
  assert.deepEqual(calls.map(c => c.method), ["POST", "GET", "POST", "GET", "POST"]);
  assert.ok(calls.slice(0, 4).every(c => c.headers["idempotency-key"] === "lesson-prep-probe-key-1"));
  assert.deepEqual(calls[2].body, calls[0].body);
  assert.match(calls[4].url, /recovered\/abandon$/);
});

test("repeated, unscoped, non-retryable or contradictory expiry never certifies a lesson", async () => {
  for (const fields of [{}, { operationKey: "wrong" }, { retryable: false }, { sessionId: "old", contentSource: "generated" }]) {
    const { impl, calls } = scriptedFetch([
      json(202, { status: "preparing" }), expired(fields), json(202, { status: "preparing" }), expired(),
    ]);
    const result = await probeLessonServability(fixedDeps(impl).deps);
    assert.equal(result.servable, false);
    assert.equal(result.code, "prepare_operation_expired");
    assert.equal(calls.length, Object.keys(fields).length ? 2 : 4);
  }
});

test("any other answer is a failure with a safe code, never a pass", async () => {
  const resume = await probeLessonServability(fixedDeps(scriptedFetch([json(200, { status: "resume" })]).impl).deps);
  assert.equal(resume.servable, false);
  assert.equal(resume.code, "unexpected_prepare_state:resume");
  const denied = await probeLessonServability(fixedDeps(scriptedFetch([json(403, { code: "LEARNER_ACCESS_DENIED" })]).impl).deps);
  assert.equal(denied.servable, false);
  assert.equal(denied.code, "LEARNER_ACCESS_DENIED");
});

test("the trace is appended to the manifest's lessonServability list and to the JSONL file", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "lesson-servability-"));
  try {
    const manifest = path.join(dir, "journey-fixture-manifest.json");
    const original = { schemaVersion: 1, resolvedEnv: { MAESTRO_LEARNER_ID: LEARNER }, checksums: { resolvedEnv: "sha256:abc" } };
    writeFileSync(manifest, JSON.stringify(original));
    const traceFile = path.join(dir, "maestro-report", "lesson-servability.jsonl");
    const entry = { schemaVersion: "aivo.lesson-servability/v1", outcome: "refused", phase: "seed-preflight" };
    recordServabilityTrace(entry, { manifestPath: manifest, traceFile });
    recordServabilityTrace({ ...entry, phase: "exclusive-gate" }, { manifestPath: manifest, traceFile });
    const doc = JSON.parse(readFileSync(manifest, "utf8"));
    assert.deepEqual(doc.resolvedEnv, original.resolvedEnv, "the checksummed env bridge is untouched");
    assert.deepEqual(doc.checksums, original.checksums);
    assert.deepEqual(doc.lessonServability.map((e) => e.phase), ["seed-preflight", "exclusive-gate"]);
    const lines = readFileSync(traceFile, "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(lines.length, 2);
    // A missing manifest is skipped, not created.
    assert.deepEqual(recordServabilityTrace(entry, { manifestPath: path.join(dir, "absent.json") }), []);
    assert.equal(existsSync(path.join(dir, "absent.json")), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("CLI: exit 4 with the gate codes on ::error, exit 4 on an authored lesson, exit 0 on a generated pass, exit 2 when misconfigured", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "lesson-servability-cli-"));
  const realFetch = globalThis.fetch;
  const lines = { log: [], error: [] };
  const out = { log: (l) => lines.log.push(l), error: (l) => lines.error.push(l) };
  const env = { LESSON_PROBE_BASE: BASE, LESSON_PROBE_LEARNER_TOKEN: TOKEN, MAESTRO_LEARNER_ID: LEARNER, MAESTRO_LESSON_TUTOR_SLUG: "nova" };
  try {
    globalThis.fetch = scriptedFetch([json(503, REFUSAL)]).impl;
    const traceFile = path.join(dir, "trace.jsonl");
    const code = await runCli(["--phase", "exclusive-gate", "--trace-file", traceFile], env, out);
    assert.equal(code, EXIT_NOT_SERVABLE);
    const error = lines.error.find((l) => l.startsWith("::error title=Lesson not servable (exclusive-gate)::"));
    assert.ok(error, lines.error.join("\n"));
    assert.match(error, /failedGates: redteam-review/);
    assert.match(error, /reasons: transfer_novelty/);
    assert.ok(!lines.error.join("\n").includes(TOKEN));
    const traced = JSON.parse(lines.log.find((l) => l.startsWith("LESSON_SERVABILITY_TRACE ")).slice("LESSON_SERVABILITY_TRACE ".length));
    assert.equal(traced.phase, "exclusive-gate");
    assert.equal(traced.learner, "learner.alpha");
    assert.ok(!JSON.stringify(traced).includes(LEARNER));
    assert.equal(JSON.parse(readFileSync(traceFile, "utf8").trim()).outcome, "refused");

    globalThis.fetch = scriptedFetch([json(200, { sessionId: "sess-8", contentSource: "authored" }), json(200, { accepted: true })]).impl;
    assert.equal(await runCli(["--phase", "seed-preflight"], env, out), EXIT_NOT_SERVABLE);
    const notGenerated = lines.error.at(-1);
    assert.match(notGenerated, /^::error title=Lesson not servable \(seed-preflight\)::learner\.alpha \+ nova: not_generated — HTTP 200 content_source_not_generated/);
    assert.match(notGenerated, /contentSource: authored \(required: generated\)/);
    assert.match(notGenerated, /not the generated path/);

    globalThis.fetch = scriptedFetch([json(200, { sessionId: "sess-9", contentSource: "generated" }), json(200, { accepted: true })]).impl;
    assert.equal(await runCli(["--phase", "seed-preflight"], env, out), EXIT_SERVABLE);

    assert.equal(await runCli(["--phase", "seed-preflight"], { ...env, MAESTRO_LESSON_TUTOR_SLUG: "" }, out), EXIT_MISCONFIGURED);
    const noCreds = { LESSON_PROBE_BASE: BASE, MAESTRO_LEARNER_ID: LEARNER, MAESTRO_LESSON_TUTOR_SLUG: "nova" };
    assert.equal(await runCli(["--phase", "exclusive-gate"], noCreds, out), EXIT_MISCONFIGURED);
    assert.match(lines.error.at(-1), /parent credentials are not in this step's environment/);
  } finally {
    globalThis.fetch = realFetch;
    rmSync(dir, { recursive: true, force: true });
  }
});

// ── Stored lessons first: the wait before the probe ─────────────────────────

const PARENT_TOKEN = "parent-bearer-token-value";
const TUTORS = `${BASE}/api/bff/learning/api/learning/lesson-shell/tutors?learnerId=${LEARNER}`;
const hub = (readyDays, slug = "nova") =>
  json(200, { tutors: [], readiness: { [slug]: { readiness: "ready", readinessV2: { state: "ready", reserve: { readyDays, oldestCreatedAt: null } } } } });

/** A clock that only moves when the code under test sleeps. */
function fakeClock() {
  let t = 1_000_000;
  const slept = [];
  return { now: () => t, sleep: async (ms) => { slept.push(ms); t += ms; }, slept };
}

test("the stored-lesson wait reads the parent's hub once and stops when a stored lesson is ready", async () => {
  const f = scriptedFetch([hub(2)]);
  const clock = fakeClock();
  const r = await awaitStoredLesson({ base: BASE, parentToken: PARENT_TOKEN, learnerId: LEARNER, tutorSlug: "nova", fetchImpl: f.impl, ...clock });
  assert.deepEqual(r, { outcome: "stocked", readyDays: 2, reads: 1, httpStatus: 200, waitedMs: 0 });
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].url, TUTORS);
  assert.equal(f.calls[0].method, "GET");
  assert.equal(f.calls[0].headers.authorization, `Bearer ${PARENT_TOKEN}`);
  assert.equal(f.calls[0].headers["x-aivo-client"], "native");
  assert.deepEqual(clock.slept, []);
  assert.equal(STOCK_WAIT_MS, 6 * 60 * 1000);
  assert.equal(STOCK_POLL_MS, 15_000);
});

test("the stored-lesson wait polls an empty store until the first fill lands", async () => {
  const f = scriptedFetch([hub(0), hub(0), hub(1)]);
  const clock = fakeClock();
  const r = await awaitStoredLesson({ base: BASE, parentToken: PARENT_TOKEN, learnerId: LEARNER, tutorSlug: "nova", fetchImpl: f.impl, ...clock });
  assert.equal(r.outcome, "stocked");
  assert.equal(r.readyDays, 1);
  assert.equal(r.reads, 3);
  assert.equal(r.waitedMs, 2 * STOCK_POLL_MS);
  assert.deepEqual(clock.slept, [STOCK_POLL_MS, STOCK_POLL_MS]);
});

test("the stored-lesson wait is bounded: an empty store is reported as not_stocked when the wait runs out", async () => {
  const f = scriptedFetch(Array.from({ length: 50 }, () => hub(0)));
  const clock = fakeClock();
  const r = await awaitStoredLesson({ base: BASE, parentToken: PARENT_TOKEN, learnerId: LEARNER, tutorSlug: "nova", fetchImpl: f.impl, ...clock, waitMs: 60_000, pollMs: 15_000 });
  assert.equal(r.outcome, "not_stocked");
  assert.equal(r.readyDays, 0);
  assert.equal(r.reads, 5);
  assert.ok(r.waitedMs <= 60_000, `waited ${r.waitedMs}`);
  assert.match(describeStock(r), /^no stored generated lesson after 60s, 5 hub read\(s\)/);
});

test("the stored-lesson wait does not wait where the hub reports no stored count for the tutor", async () => {
  for (const body of [
    { tutors: [], readiness: { nova: { readiness: "ready", readinessV2: { state: "ready" } } } },
    { tutors: [], readiness: { sage: { readinessV2: { reserve: { readyDays: 4 } } } } },
    { tutors: [] },
  ]) {
    const f = scriptedFetch([json(200, body)]);
    const clock = fakeClock();
    const r = await awaitStoredLesson({ base: BASE, parentToken: PARENT_TOKEN, learnerId: LEARNER, tutorSlug: "nova", fetchImpl: f.impl, ...clock });
    assert.equal(r.outcome, "not_reported", JSON.stringify(body));
    assert.equal(r.reads, 1);
    assert.deepEqual(clock.slept, []);
  }
});

test("the stored-lesson wait rides out hub errors and reports error only when no read ever answered", async () => {
  const flaky = scriptedFetch([json(502, { error: "bad gateway" }), () => { throw new TypeError("fetch failed"); }, hub(3)]);
  const clock = fakeClock();
  const ok = await awaitStoredLesson({ base: BASE, parentToken: PARENT_TOKEN, learnerId: LEARNER, tutorSlug: "nova", fetchImpl: flaky.impl, ...clock });
  assert.equal(ok.outcome, "stocked");
  assert.equal(ok.reads, 3);

  const down = scriptedFetch(Array.from({ length: 10 }, () => json(503, { error: "unavailable" })));
  const r = await awaitStoredLesson({ base: BASE, parentToken: PARENT_TOKEN, learnerId: LEARNER, tutorSlug: "nova", fetchImpl: down.impl, ...fakeClock(), waitMs: 30_000, pollMs: 15_000 });
  assert.equal(r.outcome, "error");
  assert.equal(r.httpStatus, 503);
  assert.equal(r.readyDays, null);
  assert.match(describeStock(r), /HTTP 503/);
});

test("CLI: with a parent session it waits for a stored lesson before the prepare, records the wait, and the wait never changes the verdict", async () => {
  const realFetch = globalThis.fetch;
  const lines = { log: [], error: [] };
  const out = { log: (l) => lines.log.push(l), error: (l) => lines.error.push(l) };
  const env = {
    LESSON_PROBE_BASE: BASE,
    LESSON_PROBE_LEARNER_TOKEN: TOKEN,
    LESSON_PROBE_PARENT_TOKEN: PARENT_TOKEN,
    MAESTRO_LEARNER_ID: LEARNER,
    MAESTRO_LESSON_TUTOR_SLUG: "nova",
  };
  const traceOf = () => JSON.parse(lines.log.at(-1).slice("LESSON_SERVABILITY_TRACE ".length));
  try {
    // Empty, then stocked: the hub reads use the parent bearer and come first; the prepare uses the learner's.
    let f = scriptedFetch([hub(0), hub(2), json(200, { sessionId: "sess-1", contentSource: "generated" }), json(200, { accepted: true })]);
    globalThis.fetch = f.impl;
    const clock = fakeClock();
    assert.equal(await runCli(["--phase", "seed-preflight"], env, out, { stockWait: { now: clock.now, sleep: clock.sleep } }), EXIT_SERVABLE);
    assert.deepEqual(f.calls.map((c) => c.url), [TUTORS, TUTORS, PREPARE, `${BASE}/api/bff/learning/api/learning/lesson-shell/sess-1/abandon`]);
    assert.equal(f.calls[0].headers.authorization, `Bearer ${PARENT_TOKEN}`);
    assert.equal(f.calls[2].headers.authorization, `Bearer ${TOKEN}`);
    assert.deepEqual(traceOf().reserve, { outcome: "stocked", readyDays: 2, reads: 2, httpStatus: 200, waitedMs: STOCK_POLL_MS });
    assert.ok(lines.error.some((l) => /seed-preflight: learner\.alpha \+ nova: stored generated lessons ready: 2/.test(l)));

    // Never stocked, and the prepare is refused: still exit 4 with the refusal codes.
    f = scriptedFetch([...Array.from({ length: 5 }, () => hub(0)), json(503, REFUSAL)]);
    globalThis.fetch = f.impl;
    const c2 = fakeClock();
    assert.equal(
      await runCli(["--phase", "seed-preflight"], { ...env, LESSON_PROBE_STOCK_WAIT_SECONDS: "60" }, out, { stockWait: { now: c2.now, sleep: c2.sleep } }),
      EXIT_NOT_SERVABLE,
    );
    assert.equal(traceOf().reserve.outcome, "not_stocked");
    assert.equal(traceOf().outcome, "refused");
    assert.match(lines.error.at(-1), /^::error title=Lesson not servable \(seed-preflight\)::/);

    // Never stocked, and the prepare serves a generated lesson anyway: the verdict is the prepare's.
    f = scriptedFetch([...Array.from({ length: 5 }, () => hub(0)), json(200, { sessionId: "sess-2", contentSource: "generated" }), json(200, { accepted: true })]);
    globalThis.fetch = f.impl;
    const c3 = fakeClock();
    assert.equal(
      await runCli(["--phase", "seed-preflight"], { ...env, LESSON_PROBE_STOCK_WAIT_SECONDS: "60" }, out, { stockWait: { now: c3.now, sleep: c3.sleep } }),
      EXIT_SERVABLE,
    );
    assert.equal(traceOf().reserve.outcome, "not_stocked");

    // A wait of 0 skips the hub read.
    f = scriptedFetch([json(200, { sessionId: "sess-3", contentSource: "generated" }), json(200, { accepted: true })]);
    globalThis.fetch = f.impl;
    assert.equal(await runCli(["--phase", "seed-preflight"], { ...env, LESSON_PROBE_STOCK_WAIT_SECONDS: "0" }, out), EXIT_SERVABLE);
    assert.equal(f.calls[0].url, PREPARE);
    assert.equal(traceOf().reserve.outcome, "skipped");

    // A malformed wait is a misconfiguration, not a default.
    assert.equal(await runCli(["--phase", "seed-preflight"], { ...env, LESSON_PROBE_STOCK_WAIT_SECONDS: "6m" }, out), EXIT_MISCONFIGURED);
    assert.match(lines.error.at(-1), /LESSON_PROBE_STOCK_WAIT_SECONDS must be a whole number of seconds/);

    const all = [...lines.log, ...lines.error].join("\n");
    assert.ok(!all.includes(PARENT_TOKEN), "the parent token never reaches a log line");
    assert.ok(!all.includes(LEARNER), "the learner id never reaches a log line");
  } finally {
    globalThis.fetch = realFetch;
  }
});
