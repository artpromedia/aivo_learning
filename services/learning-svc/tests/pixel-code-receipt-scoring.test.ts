/**
 * B10 — PIXEL-CODE@v1 assessed-code scoring.
 *
 * Pure scorer (no DB): the verdict comes from a VERIFIED receipt's recorded
 * outputs judged against the item's server-side declared cases — never from
 * execution output alone, never from the runner's `passed` flag alone:
 *   all declared cases pass → correct; a recorded miss → incorrect; a
 *   timeout (no definite miss) or an unavailable runner → inconclusive; no
 *   program / no receipt / tampered receipt / receipt for another program →
 *   malformed; a key without valid tests → invalid.
 *
 * Bank path (real Postgres, skipped without DATABASE_URL): an APPROVED
 * PIXEL-CODE item scored through `scoreBankedDomainResponse` with a stub
 * runner that issues genuine receipts (shared builder) — correct, incorrect,
 * inconclusive (timeout; runner unavailable; runner absent) and malformed
 * (no program; a receipt bound to another session) — with the receipt
 * persisted in `domain_item_responses.evidence` (item id/version + runner
 * version) and an idempotent replay that never re-runs the program.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  buildCodeRunReceipt,
  computeCodeRunReceiptDigest,
  expectationOf,
  normalizeDeclaredCases,
  outputMatches,
  type CodeRunBinding,
  type CodeRunCaseResult,
  type CodeRunDeclaredCase,
  type CodeRunLanguage,
} from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { DOMAIN_SCORERS, PIXEL_CODE_SCHEMA, SCORER_VERSION, domainScorerFor } from "../src/services/domain-scorers.js";
import type { CodeRunnerClient, CodeRunRequest } from "../src/services/code-run-client.js";

const SKIP = dbSuiteSkip();
let db: any, closeDb: any;

before(async () => {
  if (SKIP) return;
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
});
after(async () => { if (SKIP) return; if (db && closeDb) await closeDb(db); });

const RUNNER_VERSION = "subprocess-runner@v1";
const BINDING: CodeRunBinding = {
  tenantId: randomUUID(), learnerId: randomUUID(), sessionId: randomUUID(), stepId: "px1", itemKey: "pixel.sum.v1", itemVersion: 1,
};
const TESTS: CodeRunDeclaredCase[] = [
  { caseId: "a", stdin: "2 3\n", expectedStdout: "5\n" },
  { caseId: "b", stdin: "10 32\n", expectedTokens: ["42"] },
];
const PROGRAM = "a, b = map(int, input().split())\nprint(a + b)\n";

/** A genuine receipt for `program` whose recorded outputs come from `outputs[caseId]`. */
function receiptFor(
  program: string,
  outputs: Record<string, { stdout?: string; timedOut?: boolean; exitCode?: number | null }>,
  over: { binding?: CodeRunBinding; language?: CodeRunLanguage; declared?: CodeRunDeclaredCase[] } = {},
) {
  const declared = over.declared ?? TESTS;
  const cases: CodeRunCaseResult[] = declared.map((d) => {
    const o = outputs[d.caseId] ?? {};
    const expected = expectationOf(d);
    const actual = o.stdout ?? "";
    const timedOut = o.timedOut === true;
    return { caseId: d.caseId, stdin: d.stdin, expected, actual, stderr: "", passed: !timedOut && outputMatches(expected, actual), timedOut, exitCode: o.exitCode === undefined ? (timedOut ? null : 0) : o.exitCode };
  });
  return buildCodeRunReceipt({ receiptId: randomUUID(), runnerVersion: RUNNER_VERSION, language: over.language ?? "python", source: program, binding: over.binding ?? BINDING, cases });
}

const KEY = { language: "python", tests: TESTS };

// ---------- pure scorer ----------

test("B10 scorer: registered; a key without valid tests is invalid; a value without program/receipt is malformed", () => {
  const s = domainScorerFor(PIXEL_CODE_SCHEMA)!;
  assert.ok(s);
  assert.equal(DOMAIN_SCORERS[PIXEL_CODE_SCHEMA], s);
  assert.equal(SCORER_VERSION, "domain-scorer@v3");
  assert.equal(s({ program: PROGRAM, receipt: receiptFor(PROGRAM, { a: { stdout: "5\n" }, b: { stdout: "42\n" } }) }, {}), "invalid");
  assert.equal(s({ program: PROGRAM }, { tests: [{ caseId: "a", expectedStdout: "1", expectedTokens: ["1"] }] }), "invalid");
  assert.equal(s({ program: PROGRAM, receipt: receiptFor(PROGRAM, {}) }, { language: "ruby", tests: TESTS }), "invalid");
  assert.equal(s("print(1)", KEY), "malformed");
  assert.equal(s({ program: PROGRAM }, KEY), "malformed");
  assert.equal(s({ program: "", receipt: receiptFor(PROGRAM, { a: { stdout: "5" }, b: { stdout: "42" } }) }, KEY), "malformed");
  // Execution output alone is never correctness: an `execution` blob with
  // the right stdout but no receipt is malformed, not correct.
  assert.equal(s({ program: PROGRAM, execution: { status: "ok", stdout: "5\n42\n" } }, KEY), "malformed");
});

test("B10 scorer: all declared cases pass → correct; a recorded miss → incorrect (outputs normalized, not the runner's flag)", () => {
  const s = DOMAIN_SCORERS[PIXEL_CODE_SCHEMA];
  assert.equal(s({ program: PROGRAM, receipt: receiptFor(PROGRAM, { a: { stdout: "5\n" }, b: { stdout: "42\n" } }) }, KEY), "correct");
  // trailing whitespace / CRLF differences are not misses
  assert.equal(s({ program: PROGRAM, receipt: receiptFor(PROGRAM, { a: { stdout: "5 \r\n\n" }, b: { stdout: "  42\n" } }) }, KEY), "correct");
  assert.equal(s({ program: PROGRAM, receipt: receiptFor(PROGRAM, { a: { stdout: "6\n" }, b: { stdout: "42\n" } }) }, KEY), "incorrect");
  assert.equal(s({ program: PROGRAM, receipt: receiptFor(PROGRAM, { a: { stdout: "5\n" }, b: { stdout: "42 extra\n" } }) }, KEY), "incorrect");
  // A crash with empty output is a miss.
  assert.equal(s({ program: PROGRAM, receipt: receiptFor(PROGRAM, { a: { stdout: "", exitCode: 1 }, b: { stdout: "42\n" } }) }, KEY), "incorrect");
  // A runner `passed: true` on a non-matching output is a lie → malformed, never correct.
  const lying = receiptFor(PROGRAM, { a: { stdout: "6\n" }, b: { stdout: "42\n" } });
  const forged = { ...lying, cases: lying.cases.map((c) => ({ ...c, passed: true })) };
  const { digest: _d, ...body } = forged;
  const resigned = { ...forged, digest: computeCodeRunReceiptDigest(body as any) };
  assert.equal(s({ program: PROGRAM, receipt: resigned }, KEY), "malformed");
});

test("B10 scorer: a timeout without a definite miss → inconclusive; runner unavailable → inconclusive; a miss outranks a timeout", () => {
  const s = DOMAIN_SCORERS[PIXEL_CODE_SCHEMA];
  assert.equal(s({ program: PROGRAM, receipt: receiptFor(PROGRAM, { a: { timedOut: true }, b: { stdout: "42\n" } }) }, KEY), "inconclusive");
  assert.equal(s({ program: PROGRAM, receipt: null, runnerUnavailable: true }, KEY), "inconclusive");
  assert.equal(s({ program: PROGRAM, receipt: receiptFor(PROGRAM, { a: { timedOut: true }, b: { stdout: "41\n" } }) }, KEY), "incorrect");
});

test("B10 scorer: a receipt for another program, another language, a tampered field or missing cases → malformed", () => {
  const s = DOMAIN_SCORERS[PIXEL_CODE_SCHEMA];
  const other = receiptFor("print(5)\nprint(42)\n", { a: { stdout: "5\n" }, b: { stdout: "42\n" } });
  assert.equal(s({ program: PROGRAM, receipt: other }, KEY), "malformed");
  const js = receiptFor(PROGRAM, { a: { stdout: "5\n" }, b: { stdout: "42\n" } }, { language: "javascript" });
  assert.equal(s({ program: PROGRAM, receipt: js }, KEY), "malformed");
  const good = receiptFor(PROGRAM, { a: { stdout: "5\n" }, b: { stdout: "42\n" } });
  const tampered = JSON.parse(JSON.stringify(good));
  tampered.cases[0].actual = "5\n";
  tampered.binding.sessionId = randomUUID();
  assert.equal(s({ program: PROGRAM, receipt: tampered }, KEY), "malformed");
  const partial = receiptFor(PROGRAM, { a: { stdout: "5\n" } }, { declared: TESTS.slice(0, 1) });
  assert.equal(s({ program: PROGRAM, receipt: partial }, KEY), "malformed");
  // A receipt whose declared expectation differs from the key's → malformed
  const altered = receiptFor(PROGRAM, { a: { stdout: "6\n" }, b: { stdout: "42\n" } }, { declared: [{ ...TESTS[0], expectedStdout: "6\n" }, TESTS[1]] });
  assert.equal(s({ program: PROGRAM, receipt: altered }, KEY), "malformed");
});

// ---------- bank path (DB) ----------

/** A stub runner that issues genuine receipts from a scripted output table, recording its calls. */
function stubRunner(script: (req: CodeRunRequest) => Record<string, { stdout?: string; timedOut?: boolean; exitCode?: number | null }> | { unavailable: true } | { throws: true }) {
  const calls: CodeRunRequest[] = [];
  const client: CodeRunnerClient = {
    async run(req) {
      calls.push(req);
      const out = script(req);
      if ("unavailable" in out) return { ok: false, code: "code_runner_unavailable", detail: "CODE_RUNNER_MODE unset" };
      if ("throws" in out) throw new Error("socket hang up");
      return { ok: true, receipt: receiptFor(req.source, out, { binding: req.binding, language: req.language, declared: req.cases }) };
    },
  };
  return { client, calls };
}

async function seedPixelItem(over: Partial<Record<string, unknown>> = {}) {
  const { domainItems } = await import("@aivo/db");
  const stamp = randomUUID().slice(0, 8);
  const [row] = await db.insert(domainItems).values({
    itemKey: `test.pixel.${stamp}`,
    version: 1,
    schema: PIXEL_CODE_SCHEMA,
    construct: "cs.k12.ap.py.io",
    payload: { goal: "Read two numbers and print their sum." },
    answerKey: KEY,
    scoringMode: "auto",
    status: "approved",
    authoredBy: "author-1",
    reviewedBy: "reviewer-1",
    approvedAt: new Date(),
    ...over,
  }).returning();
  return row;
}

const scopeFor = (item: { itemKey: string }) => ({
  tenantId: randomUUID(), learnerId: randomUUID(), sessionId: randomUUID(), stepId: "px1", itemKey: item.itemKey, itemVersion: 1,
  responseSchema: PIXEL_CODE_SCHEMA, stepSchema: PIXEL_CODE_SCHEMA,
});

test("B10 bank: approved PIXEL-CODE item — runner receipt persisted as evidence; correct/incorrect feed mastery; replay never re-runs", { skip: SKIP }, async () => {
  const { scoreBankedDomainResponse } = await import("../src/services/domain-item-bank.js");
  const { domainItemResponses } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const item = await seedPixelItem();
  const runner = stubRunner((req) => (req.source.includes("a + b") ? { a: { stdout: "5\n" }, b: { stdout: "42\n" } } : { a: { stdout: "-1\n" }, b: { stdout: "42\n" } }));

  const scope = scopeFor(item);
  const key = `t-${randomUUID()}`;
  const r1 = await scoreBankedDomainResponse(db, { ...scope, response: { language: "python", program: PROGRAM }, idempotencyKey: key, codeRunner: runner.client });
  assert.equal(r1.result, "correct");
  assert.equal(r1.feedsMastery, true);
  assert.equal(r1.scorerVersion, SCORER_VERSION);
  assert.equal(runner.calls.length, 1);
  // The runner saw the server-side declared cases and the task binding — never the client.
  assert.deepEqual(runner.calls[0].cases, normalizeDeclaredCases(TESTS));
  assert.deepEqual(runner.calls[0].binding, { tenantId: scope.tenantId, learnerId: scope.learnerId, sessionId: scope.sessionId, stepId: "px1", itemKey: item.itemKey, itemVersion: 1 });

  const [row] = await db.select().from(domainItemResponses).where(eq(domainItemResponses.id, r1.responseId));
  assert.equal(row.result, "correct");
  const ev = row.evidence as any;
  assert.equal(ev.kind, "code_run_receipt");
  assert.equal(ev.itemId, item.id);
  assert.equal(ev.itemVersion, 1);
  assert.equal(ev.runnerVersion, RUNNER_VERSION);
  assert.equal(ev.receipt.binding.sessionId, scope.sessionId);
  assert.equal(ev.receipt.digest, ev.receiptDigest);
  assert.equal(ev.receipt.cases.length, 2);
  // The persisted response keeps the submission; the key's tests never land on it.
  assert.equal(JSON.stringify(row.response).includes("expectedStdout"), false);

  // Replay: same key → same outcome and evidence, no second run, no second row.
  const r2 = await scoreBankedDomainResponse(db, { ...scope, response: { language: "python", program: PROGRAM }, idempotencyKey: key, codeRunner: runner.client });
  assert.equal(r2.replayed, true);
  assert.equal(r2.result, "correct");
  assert.equal((r2.evidence as any)?.receiptId, ev.receiptId);
  assert.equal(runner.calls.length, 1);
  const rows = await db.select().from(domainItemResponses).where(eq(domainItemResponses.idempotencyKey, key));
  assert.equal(rows.length, 1);

  // A wrong program → incorrect, with its own receipt as evidence.
  const wrong = await scoreBankedDomainResponse(db, { ...scope, response: { language: "python", program: "print(-1)\n" }, idempotencyKey: `t-${randomUUID()}`, codeRunner: runner.client });
  assert.equal(wrong.result, "incorrect");
  assert.equal(wrong.correct, false);
  assert.equal((wrong.evidence as any).kind, "code_run_receipt");
  assert.equal((wrong.evidence as any).receipt.cases[0].passed, false);
});

test("B10 bank: timeouts, an unavailable runner, an unreachable runner and NO runner → inconclusive (recorded, zero mastery)", { skip: SKIP }, async () => {
  const { scoreBankedDomainResponse } = await import("../src/services/domain-item-bank.js");
  const item = await seedPixelItem();
  const scope = scopeFor(item);
  const response = { language: "python", program: "while True:\n    pass\n" };

  const timing = stubRunner(() => ({ a: { timedOut: true }, b: { timedOut: true } }));
  const t = await scoreBankedDomainResponse(db, { ...scope, response, idempotencyKey: `t-${randomUUID()}`, codeRunner: timing.client });
  assert.equal(t.result, "inconclusive");
  assert.equal(t.feedsMastery, false);
  assert.equal((t.evidence as any).kind, "code_run_receipt");
  assert.ok((t.evidence as any).receipt.cases.every((c: any) => c.timedOut && !c.passed));

  const down = stubRunner(() => ({ unavailable: true }));
  const u = await scoreBankedDomainResponse(db, { ...scope, response: { language: "python", program: PROGRAM }, idempotencyKey: `t-${randomUUID()}`, codeRunner: down.client });
  assert.equal(u.result, "inconclusive");
  assert.deepEqual({ kind: (u.evidence as any).kind, status: (u.evidence as any).status, reason: (u.evidence as any).reason }, { kind: "code_run", status: "runner_unavailable", reason: "code_runner_unavailable" });

  const broken = stubRunner(() => ({ throws: true }));
  const b = await scoreBankedDomainResponse(db, { ...scope, response: { language: "python", program: PROGRAM }, idempotencyKey: `t-${randomUUID()}`, codeRunner: broken.client });
  assert.equal(b.result, "inconclusive");
  assert.equal((b.evidence as any).reason, "code_runner_unreachable");

  const none = await scoreBankedDomainResponse(db, { ...scope, response: { language: "python", program: PROGRAM }, idempotencyKey: `t-${randomUUID()}` });
  assert.equal(none.result, "inconclusive");
  assert.equal((none.evidence as any).reason, "no_runner_configured");
});

test("B10 bank: no program, undeclared language, or a receipt bound to another session → malformed (never scored, no run credited)", { skip: SKIP }, async () => {
  const { scoreBankedDomainResponse } = await import("../src/services/domain-item-bank.js");
  const item = await seedPixelItem();
  const scope = scopeFor(item);
  const ok = stubRunner(() => ({ a: { stdout: "5\n" }, b: { stdout: "42\n" } }));

  const noProgram = await scoreBankedDomainResponse(db, { ...scope, response: { execution: { status: "ok", stdout: "5\n42\n" } }, idempotencyKey: `t-${randomUUID()}`, codeRunner: ok.client });
  assert.equal(noProgram.result, "malformed");
  assert.equal((noProgram.evidence as any).status, "no_program");
  assert.equal(ok.calls.length, 0, "nothing runs without a program");

  const noLang = await seedPixelItem({ answerKey: { tests: TESTS } });
  const nl = await scoreBankedDomainResponse(db, { ...scopeFor(noLang), response: { program: PROGRAM }, idempotencyKey: `t-${randomUUID()}`, codeRunner: ok.client });
  assert.equal(nl.result, "malformed");
  assert.equal((nl.evidence as any).status, "language_undeclared");

  // A runner that answers with a receipt for ANOTHER session/task: dropped, malformed.
  const foreign: CodeRunnerClient = {
    async run(req) {
      return { ok: true, receipt: receiptFor(req.source, { a: { stdout: "5\n" }, b: { stdout: "42\n" } }, { binding: { ...req.binding, sessionId: randomUUID() }, declared: req.cases }) };
    },
  };
  const f = await scoreBankedDomainResponse(db, { ...scope, response: { language: "python", program: PROGRAM }, idempotencyKey: `t-${randomUUID()}`, codeRunner: foreign });
  assert.equal(f.result, "malformed");
  assert.equal((f.evidence as any).status, "binding_mismatch");

  // A receipt for a different program than the one submitted: malformed.
  const swapped: CodeRunnerClient = {
    async run(req) {
      return { ok: true, receipt: receiptFor("print(5)\nprint(42)\n", { a: { stdout: "5\n" }, b: { stdout: "42\n" } }, { binding: req.binding, declared: req.cases }) };
    },
  };
  const sw = await scoreBankedDomainResponse(db, { ...scope, response: { language: "python", program: PROGRAM }, idempotencyKey: `t-${randomUUID()}`, codeRunner: swapped });
  assert.equal(sw.result, "malformed");
  assert.equal((sw.evidence as any).status, "source_mismatch");

  // Envelope schema mismatch is still malformed before any run.
  const mis = await scoreBankedDomainResponse(db, { ...scope, responseSchema: "CHR-SEQ@v1", response: { language: "python", program: PROGRAM }, idempotencyKey: `t-${randomUUID()}`, codeRunner: ok.client });
  assert.equal(mis.result, "malformed");
  assert.equal(ok.calls.length, 0);
});
