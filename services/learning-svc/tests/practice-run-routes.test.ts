/**
 * CR-B — POST /api/learning/lesson-shell/:sessionId/practice-run.
 *
 * Real-Postgres route tests: the ACTUAL route, driven through the app,
 * against migrated Postgres. DB-gated like every learning-svc suite (skips
 * without DATABASE_URL, REQUIRED under AIVO_REQUIRE_DB_CERTIFICATION=1).
 * The runner is stubbed at the seam the PIXEL-CODE scoring tests use: the
 * `CodeRunnerClient` (`setCodeRunnerClientForTests`), and for the transport
 * cases the default HTTP client's `fetchImpl`.
 *
 * Cases, by test:
 *   ok, exact program identity .................. "ok"
 *   runtime error, timeout ...................... "error and timeout"
 *   runner unreachable / not configured /
 *   refused / a result for another program ...... "unavailable"
 *   wrong learner ............................... "wrong learner"
 *   stale binding, stale cursor ................. "stale binding"
 *   non-PIXEL-CODE step, undeclared language .... "not a code step"
 *   oversized source, malformed request ......... "oversized source"
 *   output truncation ........................... "truncation"
 *   two overlapping runs out of order ........... "overlapping runs"
 *   no attempt / statistics / mastery / verdict . "no evidence"
 *   per-session rate limit ...................... "rate limit"
 *   no learner content in a log line ............ "logs"
 *
 * Steps are placed at the cursor directly (the same technique as
 * learner-work-routes.test.ts). Synthetic identities and programs only.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { stepSchema, type Step } from "@aivo/lesson-shell";
import { buildCodeRunReceipt, codeRunSourceDigest, expectationOf, outputMatches } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import type { CodeRunnerClient, CodeRunRequest, PracticeRunOutcome, PracticeRunRequest } from "../src/services/code-run-client.js";
import { bootHarness, call, outboxRows, seedFamily, sessionRow, shellEvents, type Family, type Harness } from "./helpers/k12-7-harness.js";

const SKIP = dbSuiteSkip();
const PIXEL = "PIXEL-CODE@v1";
const RUNNER_VERSION = "subprocess-runner@v1";
const realFetch = globalThis.fetch;

let h: Harness;
let restoreLogger: () => void = () => {};
/** Every route log line written while the suite runs, serialized. */
const logLines: string[] = [];

/**
 * Strings that are learner content (a program, its output) or server-only
 * item content (the declared tests). None may reach a log line, and the
 * server-only ones may not reach a response or the runner either.
 */
const SECRET = {
  program: "zebra-program-text-1717",
  stdout: "zebra-program-stdout-2828",
  stderr: "zebra-program-stderr-3939",
  hiddenInput: "zebra-hidden-input-9911",
  hiddenExpected: "zebra-hidden-expected-7781",
  hiddenCase: "zebra-hidden-case-5150",
};
const HIDDEN = [SECRET.hiddenInput, SECRET.hiddenExpected, SECRET.hiddenCase];
const KEY = {
  language: "python",
  tests: [{ caseId: SECRET.hiddenCase, stdin: `${SECRET.hiddenInput}\n`, expectedStdout: `${SECRET.hiddenExpected}\n` }],
};
const PAYLOAD = { program: "print('hi')\n", goal: "Print a greeting.", execution: { status: "ok", stdout: "hi\n" } };

/* ------------------------------ runner stub ------------------------------ */

type Behaviour = (input: PracticeRunRequest) => Promise<Record<string, unknown> | PracticeRunOutcome> | Record<string, unknown> | PracticeRunOutcome;
interface Stub {
  client: CodeRunnerClient;
  practiceCalls: PracticeRunRequest[];
  assessedCalls: CodeRunRequest[];
}

/** A genuine practice result for exactly the request the runner was sent. */
function resultFor(input: PracticeRunRequest, over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    practiceRunVersion: "code-practice-run@v1",
    runnerVersion: RUNNER_VERSION,
    language: input.language,
    sourceDigest: codeRunSourceDigest(input.source),
    scope: input.scope,
    stdout: "",
    stderr: "",
    stdoutTruncated: false,
    stderrTruncated: false,
    timedOut: false,
    exitCode: 0,
    durationMs: 12,
    ...over,
  };
}

function stubRunner(behaviour: Behaviour = () => ({})): Stub {
  const practiceCalls: PracticeRunRequest[] = [];
  const assessedCalls: CodeRunRequest[] = [];
  const client: CodeRunnerClient = {
    async run(req) {
      assessedCalls.push(req);
      return { ok: false, code: "code_runner_unavailable" };
    },
    async practice(input) {
      practiceCalls.push(input);
      const out = await behaviour(input);
      if ("ok" in out && typeof out.ok === "boolean") return out as PracticeRunOutcome;
      return { ok: true, result: resultFor(input, out as Record<string, unknown>) };
    },
  };
  return { client, practiceCalls, assessedCalls };
}

async function useRunner(client: CodeRunnerClient | null): Promise<void> {
  const { setCodeRunnerClientForTests } = await import("../src/services/code-run-client.js");
  setCodeRunnerClientForTests(client);
}

/* --------------------------------- setup --------------------------------- */

before(async () => {
  if (SKIP) return;
  process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS = "false";
  h = await bootHarness();
  // External services are best-effort in prepare; refuse them deterministically.
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 })) as typeof fetch;

  const { learningRouteLog } = await import("../src/lib/route-log.js");
  const real = learningRouteLog.logger;
  learningRouteLog.logger = new Proxy(real, {
    get(target, prop, receiver) {
      if (prop === "info" || prop === "warn" || prop === "error" || prop === "debug") {
        return (...args: unknown[]) => {
          logLines.push(JSON.stringify(args, (_k, v) => (v instanceof Error ? { name: v.name, message: v.message } : v)));
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  });
  restoreLogger = () => {
    learningRouteLog.logger = real;
  };
});

after(async () => {
  globalThis.fetch = realFetch;
  delete process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS;
  if (SKIP) return;
  restoreLogger();
  await useRunner(null);
  await h?.close();
});

/* --------------------------------- helpers -------------------------------- */

const base = (sessionId: string) => `/api/learning/lesson-shell/${sessionId}`;
const uid = () => randomUUID().slice(0, 8);

async function newSession(fam: Family): Promise<string> {
  const prep = await call(h, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", startFresh: true });
  assert.equal(prep.status, 200, prep.raw.slice(0, 300));
  assert.equal(prep.body.status, "ready", prep.raw.slice(0, 300));
  return prep.body.sessionId as string;
}

async function placeAtCursor(sessionId: string, step: Step): Promise<void> {
  const [row] = await h.db.select().from(h.dbm.lessonSessions).where(h.orm.eq(h.dbm.lessonSessions.id, sessionId));
  const data = row.sessionData as any;
  const shell = data.lessonShell;
  shell.lesson.steps.splice(shell.state.stepIndex, 0, step);
  await h.db.update(h.dbm.lessonSessions).set({ sessionData: data }).where(h.orm.eq(h.dbm.lessonSessions.id, sessionId));
}

/** An APPROVED, auto-scored PIXEL-CODE item whose key holds hidden tests. */
async function seedPixelItem(over: Record<string, unknown> = {}): Promise<{ id: string; itemKey: string; version: number }> {
  const [row] = await h.db
    .insert(h.dbm.domainItems)
    .values({
      itemKey: `test.crb.pixel.${uid()}`,
      version: 1,
      schema: PIXEL,
      construct: "cs.k12.ap.py.io",
      payload: PAYLOAD,
      answerKey: KEY,
      scoringMode: "auto",
      status: "approved",
      authoredBy: "test:crb",
      reviewedBy: "test-reviewer",
      approvedAt: new Date(),
      ...over,
    })
    .returning();
  return row;
}

const pixelStep = (item: { itemKey: string; version: number } | null): Step =>
  stepSchema.parse({
    id: `crb-px-${uid()}`,
    stage: "practice",
    kind: "guided",
    prompt: "Make the program print a greeting.",
    domainTask: {
      schema: PIXEL,
      construct: "cs.k12.ap.py.io",
      scored: true,
      payload: PAYLOAD,
      ...(item ? { itemRef: { itemKey: item.itemKey, version: item.version } } : {}),
    },
  });

interface Placed {
  fam: Family;
  sessionId: string;
  step: Step;
  item: { id: string; itemKey: string; version: number };
  binding: { itemKey: string; itemVersion: number; planVersion: number };
}

/** A fresh session with a banked PIXEL-CODE step at the cursor. */
async function pixelSession(fam?: Family, itemOver: Record<string, unknown> = {}): Promise<Placed> {
  const family = fam ?? (await seedFamily(h, { grade: "8", label: "crb" }));
  const item = await seedPixelItem(itemOver);
  const sessionId = await newSession(family);
  const step = pixelStep(item);
  await placeAtCursor(sessionId, step);
  return { fam: family, sessionId, step, item, binding: { itemKey: item.itemKey, itemVersion: item.version, planVersion: 0 } };
}

const run = (token: string, p: Pick<Placed, "sessionId" | "step" | "binding">, code: string, over: Record<string, unknown> = {}) =>
  call(h, token, "POST", `${base(p.sessionId)}/practice-run`, { stepId: p.step.id, binding: p.binding, code, runToken: `run-${uid()}`, ...over });

/** Response keys that would be a verdict, a hidden expectation or a receipt. */
const FORBIDDEN_RESPONSE_KEYS = [
  "correct", "result", "passed", "expected", "expectedStdout", "expectedTokens", "cases", "tests", "receipt", "receiptId", "receiptDigest", "digest",
  "masteryDelta", "starsDelta", "advance", "verdict", "feedsMastery", "workReceipt", "shellState",
];

function assertNoHidden(text: string, where: string): void {
  for (const secret of HIDDEN) assert.equal(text.includes(secret), false, `${where} must not carry the item's hidden test content`);
}

/* ---------------------------------- cases --------------------------------- */

test("ok: the learner's program runs once with no test case, and the response names exactly the program that ran", { skip: SKIP }, async () => {
  const p = await pixelSession();
  const stub = stubRunner(() => ({ stdout: `${SECRET.stdout}\n` }));
  await useRunner(stub.client);
  const code = `print("${SECRET.program}")\n`;

  const res = await run(p.fam.learnerToken, p, code, { runToken: "run-A.1", revision: 7, language: "javascript" });
  assert.equal(res.status, 200, res.raw);
  assert.deepEqual(res.body, {
    runToken: "run-A.1",
    revision: 7,
    stepId: p.step.id,
    binding: p.binding,
    sourceDigest: codeRunSourceDigest(code),
    // The task's own language wins over the request's: practice runs the runtime the assessed run uses.
    language: "python",
    status: "ok",
    stdout: `${SECRET.stdout}\n`,
    stderr: "",
    stdoutTruncated: false,
    stderrTruncated: false,
    exitCode: 0,
    durationMs: 12,
    exampleInput: null,
    assessed: false,
    runnerVersion: RUNNER_VERSION,
  });
  for (const key of FORBIDDEN_RESPONSE_KEYS) assert.equal(key in res.body, false, `a practice run returns no ${key}`);
  assertNoHidden(res.raw, "the response");

  // The runner got the program, no input (the served task shows none), and the scope. Nothing else.
  assert.equal(stub.practiceCalls.length, 1);
  assert.deepEqual(stub.practiceCalls[0], {
    language: "python",
    source: code,
    stdin: "",
    scope: { tenantId: p.fam.tenantId, learnerId: p.fam.learnerId, sessionId: p.sessionId, stepId: p.step.id },
  });
  assertNoHidden(JSON.stringify(stub.practiceCalls), "the runner request");
  assert.equal(stub.assessedCalls.length, 0, "a practice run never calls the assessed runner path");

  // An adult who may write for the learner can run it too; revision is optional.
  const adult = await run(p.fam.parentToken, p, code);
  assert.equal(adult.status, 200, adult.raw);
  assert.equal(adult.body.revision, null);
  assert.equal(adult.body.sourceDigest, codeRunSourceDigest(code));
});

test("error and timeout: a crash and a stopped program are ordinary 200 results the editor keeps", { skip: SKIP }, async () => {
  const p = await pixelSession();
  const stub = stubRunner((input) =>
    input.source.includes("while True")
      ? { timedOut: true, exitCode: null, stdout: "partial\n", durationMs: 2003 }
      : input.source.includes("killed")
        ? { exitCode: null }
        : { exitCode: 1, stderr: `Traceback (most recent call last):\nValueError: ${SECRET.stderr}\n` },
  );
  await useRunner(stub.client);

  const crash = await run(p.fam.learnerToken, p, "raise ValueError('x')\n");
  assert.equal(crash.status, 200, crash.raw);
  assert.equal(crash.body.status, "error");
  assert.equal(crash.body.exitCode, 1);
  assert.match(crash.body.stderr, new RegExp(SECRET.stderr));
  assert.equal(crash.body.assessed, false);

  const loop = await run(p.fam.learnerToken, p, "while True:\n    pass\n");
  assert.equal(loop.status, 200, loop.raw);
  assert.equal(loop.body.status, "timeout");
  assert.equal(loop.body.exitCode, null);
  assert.equal(loop.body.stdout, "partial\n");
  assert.equal(loop.body.durationMs, 2003);

  // Ended by a signal without the wall clock firing (a resource limit): an error, not ok.
  const killed = await run(p.fam.learnerToken, p, "# killed\n");
  assert.equal(killed.body.status, "error");
  for (const r of [crash, loop, killed]) for (const key of FORBIDDEN_RESPONSE_KEYS) assert.equal(key in r.body, false);
});

test("unavailable: not configured, refused, unreachable or an unverifiable result is a typed 503, never a fabricated run", { skip: SKIP }, async () => {
  const p = await pixelSession();
  const code = "print(1)\n";
  const { httpCodeRunnerClient } = await import("../src/services/code-run-client.js");
  const expect503 = (res: Awaited<ReturnType<typeof run>>, reason: string, retryable: boolean, runToken: string) => {
    assert.equal(res.status, 503, res.raw);
    assert.deepEqual(res.body, {
      error: "practice_runner_unavailable",
      code: "practice_runner_unavailable",
      retryable,
      reason,
      sourceDigest: codeRunSourceDigest(code),
      runToken,
      revision: null,
    });
  };

  // No runner address in this topology (the default client, as deployed without TUTOR_SVC_URL).
  let fetched = 0;
  await useRunner(httpCodeRunnerClient({ env: {}, fetchImpl: (async () => { fetched++; return new Response("{}"); }) as typeof fetch }));
  expect503(await run(p.fam.learnerToken, p, code, { runToken: "t-none" }), "not_configured", false, "t-none");
  assert.equal(fetched, 0, "nothing is called when no runner is configured");

  // A client with no practice call at all (an older stub).
  await useRunner({ async run() { return { ok: false, code: "code_runner_unavailable" }; } });
  expect503(await run(p.fam.learnerToken, p, code, { runToken: "t-old" }), "not_configured", false, "t-old");

  // The transport: what the default client sends, and how each upstream answer reads.
  const sent: Array<{ url: string; body: any }> = [];
  const viaHttp = (respond: () => Promise<Response>) =>
    httpCodeRunnerClient({
      env: { TUTOR_SVC_URL: "http://tutor.test/" },
      fetchImpl: (async (url: any, init: any) => {
        sent.push({ url: String(url), body: JSON.parse(String(init?.body ?? "{}")) });
        return respond();
      }) as typeof fetch,
    });

  await useRunner(viaHttp(async () => { throw new Error("connect ECONNREFUSED 10.0.0.1:3000"); }));
  expect503(await run(p.fam.learnerToken, p, code, { runToken: "t-net" }), "runner_unreachable", true, "t-net");

  await useRunner(viaHttp(async () => new Response(JSON.stringify({ error: "code execution unavailable", code: "code_runner_unavailable", retryable: false }), { status: 503 })));
  expect503(await run(p.fam.learnerToken, p, code, { runToken: "t-off" }), "runner_unavailable", false, "t-off");

  await useRunner(viaHttp(async () => new Response(JSON.stringify({ error: "validation", code: "validation", field: "scope" }), { status: 422 })));
  expect503(await run(p.fam.learnerToken, p, code, { runToken: "t-422" }), "runner_rejected", false, "t-422");

  await useRunner(viaHttp(async () => new Response("bad gateway", { status: 502 })));
  expect503(await run(p.fam.learnerToken, p, code, { runToken: "t-502" }), "runner_unreachable", true, "t-502");

  assert.equal(sent.length, 4);
  for (const s of sent) {
    assert.equal(s.url, "http://tutor.test/api/tutor/internal/code-practice-runs");
    assert.deepEqual(Object.keys(s.body).sort(), ["language", "scope", "source", "stdin"]);
    assert.equal(s.body.stdin, "");
    assertNoHidden(JSON.stringify(s.body), "the runner request");
  }

  // A stub that throws reads as unreachable.
  await useRunner(stubRunner(() => { throw new Error("boom"); }).client);
  expect503(await run(p.fam.learnerToken, p, code, { runToken: "t-throw" }), "runner_unreachable", true, "t-throw");

  // A result for another program, another session or with no exit state is refused, never shown.
  for (const over of [{ sourceDigest: codeRunSourceDigest("print(2)\n") }, { scope: { tenantId: p.fam.tenantId, learnerId: p.fam.learnerId, sessionId: randomUUID(), stepId: p.step.id } }, { language: "javascript" }, { timedOut: "no" }, { stdout: 5 }]) {
    await useRunner(stubRunner(() => over).client);
    expect503(await run(p.fam.learnerToken, p, code, { runToken: "t-bad" }), "runner_result_invalid", false, "t-bad");
  }

  // A passing run through the same transport, for contrast.
  await useRunner(viaHttp(async () => new Response(JSON.stringify(resultFor({ language: "python", source: code, stdin: "", scope: { tenantId: p.fam.tenantId, learnerId: p.fam.learnerId, sessionId: p.sessionId, stepId: p.step.id } }, { stdout: "1\n" })), { status: 200, headers: { "content-type": "application/json" } })));
  const ok = await run(p.fam.learnerToken, p, code);
  assert.equal(ok.status, 200, ok.raw);
  assert.equal(ok.body.stdout, "1\n");
});

test("wrong learner: another family gets the uniform 404 and nothing runs", { skip: SKIP }, async () => {
  const p = await pixelSession();
  const other = await seedFamily(h, { grade: "8", label: "crb-other" });
  const stub = stubRunner();
  await useRunner(stub.client);
  for (const token of [other.learnerToken, other.parentToken]) {
    const res = await run(token, p, "print(1)\n");
    assert.equal(res.status, 404, res.raw);
    assert.deepEqual(res.body, { error: "not_found" });
  }
  const anon = await h.app.inject({ method: "POST", url: `${base(p.sessionId)}/practice-run`, payload: { stepId: p.step.id, binding: p.binding, code: "print(1)\n", runToken: "t" } });
  assert.equal(anon.statusCode, 401);
  const missing = await run(p.fam.learnerToken, { ...p, sessionId: randomUUID() }, "print(1)\n");
  assert.equal(missing.status, 404);
  assert.equal(stub.practiceCalls.length, 0);
});

test("stale binding: another item version, another plan, or a step that is no longer current is refused before any run", { skip: SKIP }, async () => {
  const p = await pixelSession();
  const stub = stubRunner();
  await useRunner(stub.client);
  const current = { itemKey: p.item.itemKey, itemVersion: 1, planVersion: 0 };

  for (const binding of [{ ...p.binding, itemVersion: 2 }, { ...p.binding, planVersion: 3 }, { ...p.binding, itemKey: "some.other.item" }, { planVersion: 0 }]) {
    const res = await run(p.fam.learnerToken, { ...p, binding: binding as Placed["binding"] }, "print(1)\n", { runToken: "t-stale", revision: 2 });
    assert.equal(res.status, 409, res.raw);
    assert.deepEqual(res.body, { error: "stale_task_binding", retryable: false, current, runToken: "t-stale", revision: 2 });
  }

  const cursor = await call(h, p.fam.learnerToken, "POST", `${base(p.sessionId)}/practice-run`, { stepId: "not-current", binding: p.binding, code: "print(1)\n", runToken: "t-cursor" });
  assert.equal(cursor.status, 409, cursor.raw);
  assert.deepEqual(cursor.body, { error: "stale_cursor", retryable: false, cursorStepId: p.step.id, runToken: "t-cursor", revision: null });

  // The plan moved on under the editor: the old binding stops running, the current one runs.
  const [row] = await h.db.select().from(h.dbm.lessonSessions).where(h.orm.eq(h.dbm.lessonSessions.id, p.sessionId));
  const data = row.sessionData as any;
  data.lessonShell.state.adaptive = { ...(data.lessonShell.state.adaptive ?? {}), planVersion: 1 };
  await h.db.update(h.dbm.lessonSessions).set({ sessionData: data }).where(h.orm.eq(h.dbm.lessonSessions.id, p.sessionId));
  const old = await run(p.fam.learnerToken, p, "print(1)\n");
  assert.equal(old.status, 409);
  assert.equal(old.body.error, "stale_task_binding");
  assert.equal(stub.practiceCalls.length, 0, "a refused request never reaches the runner");
  const rebound = await run(p.fam.learnerToken, { ...p, binding: { ...p.binding, planVersion: 1 } }, "print(1)\n");
  assert.equal(rebound.status, 200, rebound.raw);
  assert.deepEqual(rebound.body.binding, { ...p.binding, planVersion: 1 });
});

test("not a code step: only a PIXEL-CODE step runs, and only in a declared language", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "8", label: "crb-kind" });
  const stub = stubRunner(() => ({ stdout: "ok\n" }));
  await useRunner(stub.client);

  // A graded choice step.
  const sessionId = await newSession(fam);
  const mcq = stepSchema.parse({ id: `crb-mcq-${uid()}`, stage: "practice", kind: "mcq", prompt: "What is 12 - 5?", choices: [{ t: "7", correct: true }, { t: "17" }], hints: ["Count back."], masteryDelta: 8 });
  await placeAtCursor(sessionId, mcq);
  const notCode = await call(h, fam.learnerToken, "POST", `${base(sessionId)}/practice-run`, { stepId: mcq.id, binding: { planVersion: 0 }, code: "print(1)\n", runToken: "t-mcq" });
  assert.equal(notCode.status, 409, notCode.raw);
  assert.deepEqual(notCode.body, { error: "practice_run_not_available_for_step", code: "practice_run_not_available_for_step", retryable: false, reason: "not_a_code_step", stepId: mcq.id, runToken: "t-mcq", revision: null });

  // Another banked domain step (a sequencing item) is not a code step either.
  const [seq] = await h.db.insert(h.dbm.domainItems).values({ itemKey: `test.crb.seq.${uid()}`, version: 1, schema: "CHR-SEQ@v1", construct: "sequencing-events", payload: { events: ["a", "b"] }, answerKey: { order: ["a", "b"] }, scoringMode: "auto", status: "approved", authoredBy: "test:crb", reviewedBy: "test-reviewer", approvedAt: new Date() }).returning();
  const seqStep = stepSchema.parse({ id: `crb-seq-${uid()}`, stage: "practice", kind: "guided", prompt: "Order them.", domainTask: { schema: "CHR-SEQ@v1", construct: "sequencing-events", scored: true, payload: { events: ["a", "b"] }, itemRef: { itemKey: seq.itemKey, version: 1 } } });
  await placeAtCursor(sessionId, seqStep);
  const other = await call(h, fam.learnerToken, "POST", `${base(sessionId)}/practice-run`, { stepId: seqStep.id, binding: { itemKey: seq.itemKey, itemVersion: 1, planVersion: 0 }, code: "print(1)\n", runToken: "t-seq" });
  assert.equal(other.status, 409);
  assert.equal(other.body.reason, "not_a_code_step");

  // A step that claims PIXEL-CODE over an item that is not one.
  const lying = pixelStep({ itemKey: seq.itemKey, version: 1 });
  await placeAtCursor(sessionId, lying);
  const mismatch = await call(h, fam.learnerToken, "POST", `${base(sessionId)}/practice-run`, { stepId: lying.id, binding: { itemKey: seq.itemKey, itemVersion: 1, planVersion: 0 }, code: "print(1)\n", runToken: "t-lie" });
  assert.equal(mismatch.status, 409);
  assert.equal(mismatch.body.reason, "item_unavailable");
  assert.equal(stub.practiceCalls.length, 0);

  // An item whose key declares no language: the request's language is used, and without one nothing runs.
  const noLang = await pixelSession(fam, { answerKey: { tests: KEY.tests } });
  const undeclared = await run(fam.learnerToken, noLang, "console.log(1)\n");
  assert.equal(undeclared.status, 409, undeclared.raw);
  assert.equal(undeclared.body.reason, "language_undeclared");
  assert.equal(stub.practiceCalls.length, 0);
  const js = await run(fam.learnerToken, noLang, "console.log(1)\n", { language: "javascript" });
  assert.equal(js.status, 200, js.raw);
  assert.equal(js.body.language, "javascript");
  assert.equal(stub.practiceCalls[0].language, "javascript");

  // A PIXEL-CODE step with no banked item: bound by plan only, language from the request.
  const inlineSession = await newSession(fam);
  const inline = pixelStep(null);
  await placeAtCursor(inlineSession, inline);
  const ran = await call(h, fam.learnerToken, "POST", `${base(inlineSession)}/practice-run`, { stepId: inline.id, binding: { planVersion: 0 }, code: "print(1)\n", runToken: "t-inline", language: "python" });
  assert.equal(ran.status, 200, ran.raw);
  assert.deepEqual(ran.body.binding, { itemKey: null, itemVersion: null, planVersion: 0 });
});

test("oversized source: over the runner's 8,192-character bound is a 413, and a malformed request is a 400; neither runs", { skip: SKIP }, async () => {
  const p = await pixelSession();
  const stub = stubRunner(() => ({ stdout: "ok\n" }));
  await useRunner(stub.client);

  const tooBig = await run(p.fam.learnerToken, p, `# ${"x".repeat(8191)}`, { runToken: "t-big", revision: 4 });
  assert.equal(tooBig.status, 413, tooBig.raw.slice(0, 300));
  assert.deepEqual(tooBig.body, { error: "source_too_large", code: "source_too_large", retryable: false, maxChars: 8192, runToken: "t-big", revision: 4 });
  assert.equal(stub.practiceCalls.length, 0);

  const atLimit = await run(p.fam.learnerToken, p, `# ${"x".repeat(8190)}`);
  assert.equal(atLimit.status, 200, atLimit.raw.slice(0, 300));
  assert.equal(stub.practiceCalls.length, 1);
  assert.equal(stub.practiceCalls[0].source.length, 8192);

  const bad: Array<Record<string, unknown>> = [
    { code: "   \n" },
    { code: 5 },
    { runToken: "has spaces" },
    { runToken: "x".repeat(129) },
    { revision: -1 },
    { revision: 1.5 },
    { language: "ruby" },
    { binding: { itemKey: p.item.itemKey, planVersion: 0 } },
    { stepId: "" },
    { tests: [{ caseId: "a", expectedStdout: "1" }] },
    { stdin: "7\n" },
  ];
  for (const over of bad) {
    const res = await run(p.fam.learnerToken, p, "print(1)\n", over);
    assert.equal(res.status, 400, `${JSON.stringify(over).slice(0, 80)} → ${res.raw.slice(0, 200)}`);
    assert.equal(res.body.error, "invalid_practice_run");
    assert.equal(res.raw.includes("has spaces"), false, "a refusal never repeats the refused value");
  }
  assert.equal(stub.practiceCalls.length, 1, "no malformed request reaches the runner");
});

test("truncation: a clipped stream says so, whether the runner clipped it or this service did", { skip: SKIP }, async () => {
  const p = await pixelSession();
  const long = "x".repeat(20_000);
  const stub = stubRunner((input) =>
    input.source.includes("runner-clipped")
      ? { stdout: "y".repeat(8192), stdoutTruncated: true, stderr: "e".repeat(8192), stderrTruncated: true, exitCode: 1 }
      : input.source.includes("pair")
        ? { stdout: `${"a".repeat(8191)}\u{1F600}tail` }
        : input.source.includes("oversized")
          ? { stdout: long, stderr: long }
          : { stdout: "z".repeat(8192), stderr: "short" },
  );
  await useRunner(stub.client);

  const runnerClipped = await run(p.fam.learnerToken, p, "# runner-clipped\n");
  assert.equal(runnerClipped.status, 200);
  assert.equal(runnerClipped.body.stdout.length, 8192);
  assert.equal(runnerClipped.body.stdoutTruncated, true);
  assert.equal(runnerClipped.body.stderrTruncated, true);
  assert.equal(runnerClipped.body.status, "error");

  // A runner that did not keep its own bound is bounded here, with the flag.
  const oversized = await run(p.fam.learnerToken, p, "# oversized\n");
  assert.equal(oversized.status, 200);
  assert.equal(oversized.body.stdout.length, 8192);
  assert.equal(oversized.body.stderr.length, 8192);
  assert.equal(oversized.body.stdoutTruncated, true);
  assert.equal(oversized.body.stderrTruncated, true);

  // The cut never splits a character.
  const pair = await run(p.fam.learnerToken, p, "# pair\n");
  assert.equal(pair.body.stdout, "a".repeat(8191));
  assert.equal(pair.body.stdoutTruncated, true);

  // Exactly at the bound: whole, and not flagged.
  const whole = await run(p.fam.learnerToken, p, "# whole\n");
  assert.equal(whole.body.stdout.length, 8192);
  assert.equal(whole.body.stdoutTruncated, false);
  assert.equal(whole.body.stderr, "short");
  assert.equal(whole.body.stderrTruncated, false);
});

test("overlapping runs: two runs that finish out of order each identify their own program", { skip: SKIP }, async () => {
  const p = await pixelSession();
  const codeA = "print('first edit')\n";
  const codeB = "print('second edit')\n";
  let releaseA: () => void = () => {};
  const aHeld = new Promise<void>((resolve) => { releaseA = resolve; });
  let aStarted: () => void = () => {};
  const aRunning = new Promise<void>((resolve) => { aStarted = resolve; });
  const finished: string[] = [];
  const stub = stubRunner(async (input) => {
    if (input.source === codeA) {
      aStarted();
      await aHeld;
      finished.push("A");
      return { stdout: "first edit\n" };
    }
    finished.push("B");
    return { stdout: "second edit\n" };
  });
  await useRunner(stub.client);

  // A is sent first and held in the runner; B is sent after it and finishes first.
  const pendingA = run(p.fam.learnerToken, p, codeA, { runToken: "run-A", revision: 1 });
  await aRunning;
  const b = await run(p.fam.learnerToken, p, codeB, { runToken: "run-B", revision: 2 });
  assert.deepEqual(finished, ["B"], "B finished while A was still running: the session row is not locked by a run");
  releaseA();
  const a = await pendingA;
  assert.deepEqual(finished, ["B", "A"]);

  assert.equal(a.status, 200, a.raw);
  assert.equal(b.status, 200, b.raw);
  assert.deepEqual(
    { runToken: a.body.runToken, revision: a.body.revision, sourceDigest: a.body.sourceDigest, stdout: a.body.stdout },
    { runToken: "run-A", revision: 1, sourceDigest: codeRunSourceDigest(codeA), stdout: "first edit\n" },
  );
  assert.deepEqual(
    { runToken: b.body.runToken, revision: b.body.revision, sourceDigest: b.body.sourceDigest, stdout: b.body.stdout },
    { runToken: "run-B", revision: 2, sourceDigest: codeRunSourceDigest(codeB), stdout: "second edit\n" },
  );
  assert.notEqual(a.body.sourceDigest, b.body.sourceDigest);
});

const SCOPE_COLUMNS = ["tenant_id", "learner_id", "user_id", "child_id", "session_id", "lesson_session_id", "item_id", "aggregate_id", "subject"];

/**
 * Row count and content fingerprint of every public table, over the rows
 * that belong to this case: its tenant, learner, users, session and item,
 * by any of the columns a row is scoped with. Any insert, update or delete
 * of such a row shows. Scoped, not whole-table, because other suites write
 * to the same database while this one runs.
 */
async function scopedFingerprint(p: Placed): Promise<Map<string, string>> {
  const ids = [p.fam.tenantId, p.fam.learnerId, p.fam.parentId, p.fam.childUserId, p.sessionId, p.item.id];
  const idList = h.orm.sql.join(ids.map((id) => h.orm.sql`${id}`), h.orm.sql`, `);
  const columns = (await h.db.execute(h.orm.sql`
    SELECT c.table_name, c.column_name
    FROM information_schema.columns c
    JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name
    WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
      AND c.column_name IN (${h.orm.sql.join(SCOPE_COLUMNS.map((c) => h.orm.sql`${c}`), h.orm.sql`, `)})
    ORDER BY c.table_name, c.column_name
  `)) as unknown as Array<{ table_name: string; column_name: string }>;
  const byTable = new Map<string, string[]>();
  for (const { table_name, column_name } of columns) byTable.set(table_name, [...(byTable.get(table_name) ?? []), column_name]);
  // The item row itself (its key and tests must not change either).
  byTable.set("domain_items", [...(byTable.get("domain_items") ?? []), "id"]);
  byTable.set("lesson_sessions", [...(byTable.get("lesson_sessions") ?? []), "id"]);
  const out = new Map<string, string>();
  for (const [table, cols] of byTable) {
    const where = h.orm.sql.join(cols.map((c) => h.orm.sql`t.${h.orm.sql.identifier(c)}::text IN (${idList})`), h.orm.sql` OR `);
    const [row] = (await h.db.execute(
      h.orm.sql`SELECT count(*)::text AS n, coalesce(sum(hashtextextended(t::text, 0)), 0)::text AS fp FROM ${h.orm.sql.identifier(table)} AS t WHERE ${where}`,
    )) as unknown as Array<{ n: string; fp: string }>;
    out.set(table, `${row.n}:${row.fp}`);
  }
  return out;
}

test("no evidence: practice runs write no attempt, verdict, item response, statistic, mastery or stars; only the rate-limit counter moves", { skip: SKIP }, async () => {
  const p = await pixelSession();
  const stub = stubRunner((input) => (input.source.includes("crash") ? { exitCode: 1, stderr: "Traceback\n" } : input.source.includes("loop") ? { timedOut: true, exitCode: null } : { stdout: `${SECRET.hiddenExpected.replace("hidden-expected", "visible")}\n` }));
  await useRunner(stub.client);

  const sessionBefore = await sessionRow(h, p.sessionId);
  const eventsBefore = await shellEvents(h, p.sessionId);
  const outboxBefore = await outboxRows(h, p.sessionId);
  const before = await scopedFingerprint(p);
  assert.ok(before.size > 300, `the fingerprint covers the schema (${before.size} tables)`);
  assert.notEqual(before.get("lesson_sessions"), "0:0", "and sees this case's rows");

  for (const code of ["print('visible')\n", "# crash\n", "# loop\n", "print('visible')\n"]) {
    const res = await run(p.fam.learnerToken, p, code);
    assert.equal(res.status, 200, res.raw);
  }
  // Refusals write nothing either.
  assert.equal((await run(p.fam.learnerToken, { ...p, binding: { ...p.binding, planVersion: 9 } }, "print(1)\n")).status, 409);
  await useRunner(stubRunner(() => ({ ok: false, code: "code_runner_unavailable" }) as PracticeRunOutcome).client);
  assert.equal((await run(p.fam.learnerToken, p, "print(1)\n")).status, 503);

  const afterRuns = await scopedFingerprint(p);
  const changed = [...afterRuns.keys()].filter((t) => afterRuns.get(t) !== before.get(t));
  assert.deepEqual(changed, ["rate_limits"], "a practice run changes no row of this learner, session or item but the rate-limit counter");

  // The named stores, read directly.
  assert.deepEqual(await sessionRow(h, p.sessionId), sessionBefore, "the session row (state, stars, drafts, updatedAt) is untouched");
  assert.equal((await shellEvents(h, p.sessionId)).length, eventsBefore.length, "no attempt, verdict or support event");
  assert.equal((await outboxRows(h, p.sessionId)).length, outboxBefore.length, "no outbox event");
  const responses = await h.db.select().from(h.dbm.domainItemResponses).where(h.orm.eq(h.dbm.domainItemResponses.sessionId, p.sessionId));
  assert.equal(responses.length, 0, "no item response, so nothing an assessed submission could be credited from");
  const stats = await h.db.select().from(h.dbm.domainItemStats).where(h.orm.eq(h.dbm.domainItemStats.itemId, p.item.id));
  assert.equal(stats.length, 0, "no item statistic");
  assert.equal(stub.assessedCalls.length, 0);

  // Contrast: the assessed submission still goes through the answer route,
  // which obtains ITS OWN receipt from the runner for the declared tests.
  // (This also shows the fingerprint above does see evidence being written.)
  const assessed: CodeRunRequest[] = [];
  await useRunner({
    async run(req) {
      assessed.push(req);
      const cases = req.cases.map((c) => {
        const expected = expectationOf(c);
        const actual = c.expectedStdout ?? "";
        return { caseId: c.caseId, stdin: c.stdin, expected, actual, stderr: "", passed: outputMatches(expected, actual), timedOut: false, exitCode: 0 };
      });
      return { ok: true, receipt: buildCodeRunReceipt({ receiptId: randomUUID(), runnerVersion: RUNNER_VERSION, language: req.language, source: req.source, binding: req.binding, cases }) };
    },
    async practice() {
      throw new Error("the assessed submission must not use the practice path");
    },
  });
  const program = "print('visible')\n";
  const answer = await call(h, p.fam.learnerToken, "POST", `${base(p.sessionId)}/answer`, {
    stepId: p.step.id,
    response: {},
    hintsUsed: 0,
    clientEventId: `crb-${randomUUID()}`,
    domainResponse: { schema: PIXEL, value: { program } },
  });
  assert.equal(answer.status, 200, answer.raw.slice(0, 400));
  assert.equal(assessed.length, 1, "the answer route ran the program itself; the earlier practice runs were not reused");
  assert.equal(assessed[0].source, program);
  assert.deepEqual(assessed[0].cases.map((c) => c.caseId), [SECRET.hiddenCase]);
  const scored = await h.db.select().from(h.dbm.domainItemResponses).where(h.orm.eq(h.dbm.domainItemResponses.sessionId, p.sessionId));
  assert.equal(scored.length, 1);
  assert.equal((scored[0].evidence as any).kind, "code_run_receipt");
  const afterAnswer = await scopedFingerprint(p);
  const written = [...afterAnswer.keys()].filter((t) => afterAnswer.get(t) !== afterRuns.get(t));
  for (const table of ["lesson_shell_events", "domain_item_responses", "lesson_sessions"]) {
    assert.ok(written.includes(table), `an assessed answer writes ${table} (saw: ${written.join(", ")})`);
  }
  assertNoHidden(answer.raw, "the answer response");
});

test("rate limit: a session's runs are metered, and a refused run does not reach the runner", { skip: SKIP }, async () => {
  const { PRACTICE_RUN_SESSION_RATE } = await import("../src/services/practice-run.js");
  const p = await pixelSession();
  const stub = stubRunner(() => ({ stdout: "ok\n" }));
  await useRunner(stub.client);

  for (let i = 0; i < PRACTICE_RUN_SESSION_RATE.burst; i++) {
    const res = await run(p.fam.learnerToken, p, "print(1)\n");
    assert.equal(res.status, 200, `run ${i + 1}: ${res.raw}`);
  }
  const limited = await h.app.inject({
    method: "POST",
    url: `${base(p.sessionId)}/practice-run`,
    headers: { authorization: `Bearer ${p.fam.learnerToken}` },
    payload: { stepId: p.step.id, binding: p.binding, code: "print(1)\n", runToken: "t-limited", revision: 3 },
  });
  assert.equal(limited.statusCode, 429, limited.body);
  const body = limited.json();
  assert.equal(body.error, "practice_run_rate_limited");
  assert.equal(body.code, "practice_run_rate_limited");
  assert.equal(body.retryable, true);
  assert.equal(body.runToken, "t-limited");
  assert.equal(body.revision, 3);
  assert.ok(body.retryAfterSeconds >= 1 && body.retryAfterSeconds <= PRACTICE_RUN_SESSION_RATE.windowSeconds);
  assert.equal(limited.headers["retry-after"], String(body.retryAfterSeconds));
  assert.equal(limited.headers["x-ratelimit-limit"], String(PRACTICE_RUN_SESSION_RATE.burst));
  assert.equal(stub.practiceCalls.length, PRACTICE_RUN_SESSION_RATE.burst);

  // A request refused before the run (stale binding) is not metered: the bucket is for runs.
  const q = await pixelSession(p.fam);
  for (let i = 0; i < PRACTICE_RUN_SESSION_RATE.burst + 2; i++) {
    assert.equal((await run(p.fam.learnerToken, { ...q, binding: { ...q.binding, planVersion: 9 } }, "print(1)\n")).status, 409);
  }
  assert.equal((await run(p.fam.learnerToken, q, "print(1)\n")).status, 200, "another session of the same learner still runs");
});

test("both ends: this route, the default client and tutor-svc's practice route agree on the wire, with a real sandboxed run", { skip: SKIP }, async () => {
  // The real tutor-svc route on a bare app, reached through the default
  // HTTP client's own request (headers and body as it sends them), with the
  // caller resolved from the service token the way a receiver does it.
  const { default: Fastify } = await import("fastify");
  const { resolveServiceIdentity } = await import("@aivo/security");
  const { registerInternalCodeRunRoutes } = await import("../../tutor-svc/src/routes/internalCodeRuns.js");
  const { httpCodeRunnerClient } = await import("../src/services/code-run-client.js");
  const tutor = Fastify({ logger: false });
  const audits: unknown[] = [];
  tutor.addHook("onRequest", async (req) => {
    const identity = resolveServiceIdentity(req.headers as Record<string, unknown>, { audience: "tutor-svc" });
    (req as any).auth = identity.kind === "service" ? { role: "service", sub: identity.identity.actorId } : { role: "LEARNER" };
  });
  registerInternalCodeRunRoutes(tutor as any, null, { audit: async (input) => { audits.push(input); } });
  await tutor.ready();
  const viaTutor = httpCodeRunnerClient({
    env: { TUTOR_SVC_URL: "http://tutor.test" },
    fetchImpl: (async (url: any, init: any) => {
      const res = await tutor.inject({ method: "POST", url: new URL(String(url)).pathname, headers: init.headers, payload: String(init.body) });
      return new Response(res.body, { status: res.statusCode, headers: { "content-type": "application/json" } });
    }) as typeof fetch,
  });
  const p = await pixelSession(undefined, { answerKey: { language: "javascript", tests: KEY.tests } });
  const savedMode = process.env.CODE_RUNNER_MODE;
  try {
    await useRunner(viaTutor);

    // The runner's own fail-closed mode reads as unavailable here.
    delete process.env.CODE_RUNNER_MODE;
    const off = await run(p.fam.learnerToken, p, "console.log(1)\n");
    assert.equal(off.status, 503, off.raw);
    assert.equal(off.body.reason, "runner_unavailable");
    assert.equal(off.body.retryable, false);

    process.env.CODE_RUNNER_MODE = "subprocess";
    const code = "console.log('real-run-' + (40 + 2))\n";
    const ok = await run(p.fam.learnerToken, p, code, { runToken: "real-1", revision: 1 });
    assert.equal(ok.status, 200, ok.raw);
    assert.equal(ok.body.status, "ok");
    assert.equal(ok.body.stdout, "real-run-42\n");
    assert.equal(ok.body.stderr, "");
    assert.equal(ok.body.exitCode, 0);
    assert.equal(ok.body.language, "javascript");
    assert.equal(ok.body.sourceDigest, codeRunSourceDigest(code));
    assert.equal(ok.body.runnerVersion, RUNNER_VERSION);
    assert.equal(typeof ok.body.durationMs, "number");

    const crash = await run(p.fam.learnerToken, p, "throw new Error('real-boom')\n");
    assert.equal(crash.status, 200, crash.raw);
    assert.equal(crash.body.status, "error");
    assert.match(crash.body.stderr, /real-boom/);

    // The runner's own 2 s wall clock: no time limit is sent from here.
    const loop = await run(p.fam.learnerToken, p, "while (true) {}\n");
    assert.equal(loop.status, 200, loop.raw);
    assert.equal(loop.body.status, "timeout");
    assert.ok(loop.body.durationMs >= 1900 && loop.body.durationMs < 5000, `stopped at the runner's limit (${loop.body.durationMs} ms)`);

    const big = await run(p.fam.learnerToken, p, "process.stdout.write('x'.repeat(20000))\n");
    assert.equal(big.body.status, "ok");
    assert.equal(big.body.stdout.length, 8192);
    assert.equal(big.body.stdoutTruncated, true);

    // A program that reads input gets none: the served task shows no example input.
    const reads = await run(p.fam.learnerToken, p, "let d='';process.stdin.on('data',(c)=>(d+=c));process.stdin.on('end',()=>console.log('input:[' + d + ']'));\n");
    assert.equal(reads.body.stdout, "input:[]\n");
    assert.equal(audits.length, 0, "no assessed-code receipt event is written for a practice run");
  } finally {
    if (savedMode === undefined) delete process.env.CODE_RUNNER_MODE;
    else process.env.CODE_RUNNER_MODE = savedMode;
    await tutor.close();
  }
});

test("logs: no program text, output, run token or hidden test content reaches a route log line", { skip: SKIP }, async () => {
  const lines = logLines.filter((l) => l.includes("practice_run."));
  assert.ok(lines.some((l) => l.includes("practice_run.completed")), "completed runs are logged");
  assert.ok(lines.some((l) => l.includes("practice_run.unavailable")), "unavailable runs are logged");
  const all = logLines.join("\n");
  for (const secret of Object.values(SECRET)) assert.equal(all.includes(secret), false, `${secret} must not be logged`);
  for (const fragment of ["first edit", "second edit", "run-A", "run-B", "t-limited", "ECONNREFUSED", "Traceback"]) {
    assert.equal(lines.join("\n").includes(fragment), false, `"${fragment}" must not be in a practice-run log line`);
  }
  // What a line does carry: ids, sizes, status and durations.
  const completed = JSON.parse(lines.find((l) => l.includes("practice_run.completed"))!)[0];
  assert.deepEqual(Object.keys(completed).sort(), [
    "elapsedMs", "event", "exitCode", "language", "learnerId", "runDurationMs", "sessionId", "sourceChars", "status",
    "stderrChars", "stderrTruncated", "stdoutChars", "stdoutTruncated", "stepId", "tenantId",
  ]);
});
