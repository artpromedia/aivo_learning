/**
 * lesson-servability.test.mjs — the lesson servability probe (mobile E2E shard
 * fixes, Bug 1) and the exclusive gate step that runs it.
 *
 * Pinned:
 *  - the probe sends the request the MOBILE stage sends (a drift guard reads
 *    the shared hook's sources), with the learner's bearer and the native
 *    client header, and never replays an ambiguous POST;
 *  - a pass abandons the session it created; a refusal is reported as codes
 *    through the controller's own parser, retried only when the server says
 *    an identical request can end differently;
 *  - the trace lands in the manifest and the JSONL file, and carries no
 *    learner id, token or free text;
 *  - the CLI exits 0 / 4 / 2 and prints the ::error line with the gate codes;
 *  - the exclusive gate runs the probe only for segments that take
 *    learner.alpha.progress, only after it acquired the domains, and keeps
 *    credentials off argv.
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
  describeServability,
  mobileStagePrepareBody,
  probeLessonServability,
  recordServabilityTrace,
  runCli,
} from "../lesson-servability.mjs";
import {
  EXIT_LESSON_NOT_SERVABLE,
  LESSON_PROGRESS_DOMAIN,
  SERVABILITY_PROBE,
  gateCommands,
} from "../../../apps/mobile/scripts/e2e-exclusive-gate.mjs";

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
    clientCapabilities: { tts: true, audio_output: true, captions: true, keyboard: true, evidence_form: true },
    acceptsStatuses: ["placement_deferred", "resume_unavailable", "preparing"],
    startFresh: true,
  });
});

test("a pass: learner bearer + native header + idempotency key, then the probe session is abandoned", async () => {
  const { impl, calls } = scriptedFetch([json(200, { sessionId: "sess-1", contentSource: "authored" }), json(200, { accepted: true })]);
  const { deps } = fixedDeps(impl);
  const t = await probeLessonServability(deps);
  assert.equal(t.outcome, "passed");
  assert.equal(t.servable, true);
  assert.equal(t.contentSource, "authored");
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

  const recover = scriptedFetch([json(503, undecided), json(200, { sessionId: "sess-2" }), json(200, { accepted: true })]);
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
  const { impl, calls } = scriptedFetch([drop, json(200, { sessionId: "sess-3" }), json(200, { accepted: true })]);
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

test("CLI: exit 4 with the gate codes on ::error, exit 0 on a pass, exit 2 when misconfigured", async () => {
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

    globalThis.fetch = scriptedFetch([json(200, { sessionId: "sess-9", contentSource: "authored" }), json(200, { accepted: true })]).impl;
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

const gateEnv = {
  GATE_LANE: "android-device-small-phone-api30",
  GATE_NAMESPACE: "mobile-1-1-android-d-small",
  GATE_PLATFORM: "android",
  GATE_WAIT_SECONDS: "600",
  FIXTURE_BASE: BASE,
  RUNNER_TEMP: "/runner/temp",
  FIXTURE_AUTH_TOKEN: "fixture-secret-value",
  E2E_STAGING_PARENT_PASSWORD: "parent-password-value",
  MAESTRO_LEARNER_PIN_D1: "9",
};
const flag = (args, name) => args[args.indexOf(name) + 1];

test("the gate probes the lesson only for segments that take learner.alpha.progress, after acquiring", () => {
  assert.equal(LESSON_PROGRESS_DOMAIN, "learner.alpha.progress");
  const device = gateCommands("acquire", {
    ...gateEnv,
    GATE_RESOURCES: "learner.alpha.focus,learner.alpha.progress,tenant.entitlements",
    GATE_SHARED_RESOURCES: "parent.language-preferences",
  });
  assert.deepEqual(device.map((s) => [s.script ?? "controller", s.args[0], s.required]), [
    ["controller", "cleanup", false],
    ["controller", "preflight", true],
    [SERVABILITY_PROBE, "--phase", true],
  ]);
  const probe = device[2];
  assert.equal(probe.onlyIfAcquired, true, "never probes a learner another lane may be mid-lesson on");
  assert.equal(probe.exitWithStepStatus, true, "the gate exits with the probe's code");
  assert.equal(EXIT_LESSON_NOT_SERVABLE, EXIT_NOT_SERVABLE, "the gate's documented code is the probe's");
  assert.equal(flag(probe.args, "--phase"), "exclusive-gate");
  assert.equal(flag(probe.args, "--trace-file"), "/runner/temp/maestro-report/lesson-servability.jsonl", "inside the uploaded report dir");
  assert.equal(flag(probe.args, "--manifest"), "/runner/temp/exclusive-gate-manifest.json");
  assert.ok(existsSync(SERVABILITY_PROBE), SERVABILITY_PROBE);
  for (const s of device) {
    for (const secret of ["fixture-secret-value", "parent-password-value", LEARNER, "9"]) {
      assert.ok(!s.args.includes(secret), `no credential or learner id on argv (${secret})`);
    }
  }
  // The language segment (a shard gate) is unchanged: account re-arm only.
  const language = gateCommands("acquire", { ...gateEnv, GATE_RESOURCES: "parent.language-preferences" });
  assert.deepEqual(language.map((s) => s.args[0]), ["cleanup", "preflight"]);
  assert.ok(language.every((s) => !s.script));
  // Release never probes.
  const release = gateCommands("release", { ...gateEnv, GATE_RESOURCES: "learner.alpha.progress" });
  assert.deepEqual(release.map((s) => s.args[0]), ["cleanup"]);
});
