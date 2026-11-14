/**
 * B10 — POST /api/tutor/internal/code-runs (assessed-code receipts).
 *
 *   - service-only: a human bearer principal is refused 403 internal_only;
 *   - fail-closed: without CODE_RUNNER_MODE=subprocess → 503
 *     code_runner_unavailable, and NO run happens;
 *   - REAL subprocess runs (python3 and node): per-case stdin/expected/actual,
 *     passed computed by the shared output rule, a timed-out case is
 *     `timedOut: true, passed: false`, and the receipt digest recomputes
 *     (parseCodeRunReceipt) and binds to the task;
 *   - a tampered receipt (any field) no longer parses;
 *   - the receipt judged against the declared cases yields the closed
 *     correct / incorrect / inconclusive / malformed vocabulary.
 *
 *   - every issued receipt emits ONE TUTOR_CODE_RECEIPT_ISSUED audit event
 *     (receipt id, digest, binding, pass counts; never source or output);
 *     a refused or unavailable run emits none.
 *
 * No DB needed (the audit emitter is injected). Python cases skip when
 * python3 is not on PATH.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import Fastify from "fastify";
import {
  CODE_RUN_RECEIPT_VERSION,
  judgeCodeRunReceipt,
  normalizeDeclaredCases,
  parseCodeRunReceipt,
} from "@aivo/security";
import { registerInternalCodeRunRoutes } from "../src/routes/internalCodeRuns.js";
import { CODE_RUNNER_VERSION } from "../src/agent/domain/code-runner.js";

let hasPython = true;
try {
  execFileSync("python3", ["--version"], { stdio: "ignore" });
} catch {
  hasPython = false;
}

const BINDING = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  learnerId: "22222222-2222-4222-8222-222222222222",
  sessionId: "33333333-3333-4333-8333-333333333333",
  stepId: "px3",
  itemKey: "pixel.sum-two.v1",
  itemVersion: 1,
};

async function appFor(auth: Record<string, unknown>, audits: any[] = []) {
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (req) => {
    (req as any).auth = auth;
  });
  registerInternalCodeRunRoutes(app, null, {
    audit: async (input) => {
      audits.push(input);
    },
  });
  await app.ready();
  return app;
}

function withMode<T>(mode: string | undefined, fn: () => Promise<T>): Promise<T> {
  const saved = process.env.CODE_RUNNER_MODE;
  if (mode === undefined) delete process.env.CODE_RUNNER_MODE;
  else process.env.CODE_RUNNER_MODE = mode;
  return fn().finally(() => {
    if (saved === undefined) delete process.env.CODE_RUNNER_MODE;
    else process.env.CODE_RUNNER_MODE = saved;
  });
}

const post = (app: any, payload: unknown) =>
  app.inject({ method: "POST", url: "/api/tutor/internal/code-runs", payload }).then((r: any) => ({ status: r.statusCode, body: r.json() }));

test("B10: a human principal is refused — the runner is an internal surface", async () => {
  const app = await appFor({ sub: "u1", role: "PARENT", tenantId: BINDING.tenantId });
  try {
    const res = await withMode("subprocess", () =>
      post(app, { language: "javascript", source: "console.log(1)", binding: BINDING, cases: [{ caseId: "a", expectedStdout: "1" }] }),
    );
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "internal_only");
  } finally {
    await app.close();
  }
});

test("B10: fail-closed — no CODE_RUNNER_MODE means 503 code_runner_unavailable and no run", async () => {
  let runs = 0;
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (req) => {
    (req as any).auth = { role: "service", sub: "service", tenantId: BINDING.tenantId };
  });
  const audits: unknown[] = [];
  registerInternalCodeRunRoutes(app, null, {
    audit: async (input) => {
      audits.push(input);
    },
    run: async () => {
      runs++;
      return { stdout: "1\n", stderr: "", exit_code: 0, timed_out: false };
    },
  });
  await app.ready();
  try {
    for (const mode of [undefined, "disabled", "docker"]) {
      const res = await withMode(mode, () =>
        post(app, { language: "javascript", source: "console.log(1)", binding: BINDING, cases: [{ caseId: "a", expectedStdout: "1" }] }),
      );
      assert.equal(res.status, 503, `mode=${mode}`);
      assert.equal(res.body.code, "code_runner_unavailable");
    }
    assert.equal(runs, 0, "no case may run without the isolation backend");
    assert.equal(audits.length, 0, "no receipt was issued, so nothing is audited");
  } finally {
    await app.close();
  }
});

test("B10: validation — language, source, binding and cases are required and bounded", async () => {
  const app = await appFor({ role: "service", sub: "service" });
  try {
    await withMode("subprocess", async () => {
      const base = { language: "javascript", source: "console.log(1)", binding: BINDING, cases: [{ caseId: "a", expectedStdout: "1" }] };
      assert.equal((await post(app, { ...base, language: "ruby" })).body.field, "language");
      assert.equal((await post(app, { ...base, source: "" })).body.field, "source");
      assert.equal((await post(app, { ...base, binding: { ...BINDING, itemVersion: "1" } })).body.field, "binding");
      assert.equal((await post(app, { ...base, cases: [] })).body.field, "cases");
      // exactly one expectation per case; unique case ids
      assert.equal((await post(app, { ...base, cases: [{ caseId: "a", expectedStdout: "1", expectedTokens: ["1"] }] })).body.field, "cases");
      assert.equal((await post(app, { ...base, cases: [{ caseId: "a", expectedStdout: "1" }, { caseId: "a", expectedStdout: "1" }] })).body.field, "cases");
    });
  } finally {
    await app.close();
  }
});

test("B10: real javascript runs — receipt per declared case, digest verifies, verdicts follow the recorded output", async () => {
  const app = await appFor({ role: "service", sub: "service" });
  try {
    await withMode("subprocess", async () => {
      const source = [
        "let data = '';",
        "process.stdin.on('data', (c) => (data += c));",
        "process.stdin.on('end', () => { const [a, b] = data.trim().split(/\\s+/).map(Number); console.log(a + b); });",
      ].join("\n");
      const cases = [
        { caseId: "sum-small", stdin: "2 3\n", expectedStdout: "5" },
        { caseId: "sum-tokens", stdin: "10 32\n", expectedTokens: ["42"] },
        { caseId: "sum-wrong-key", stdin: "1 1\n", expectedStdout: "3" },
      ];
      const res = await post(app, { language: "javascript", source, binding: BINDING, cases });
      assert.equal(res.status, 200, JSON.stringify(res.body));
      const receipt = res.body;
      assert.equal(receipt.receiptVersion, CODE_RUN_RECEIPT_VERSION);
      assert.equal(receipt.runnerVersion, CODE_RUNNER_VERSION);
      assert.equal(receipt.language, "javascript");
      assert.deepEqual(receipt.binding, BINDING);
      assert.equal(receipt.cases.length, 3);
      const byId = Object.fromEntries(receipt.cases.map((c: any) => [c.caseId, c]));
      assert.equal(byId["sum-small"].actual.trim(), "5");
      assert.equal(byId["sum-small"].passed, true);
      assert.equal(byId["sum-small"].exitCode, 0);
      assert.equal(byId["sum-small"].timedOut, false);
      assert.equal(byId["sum-tokens"].passed, true);
      assert.deepEqual(byId["sum-tokens"].expected, { kind: "tokens", value: ["42"] });
      assert.equal(byId["sum-wrong-key"].actual.trim(), "2");
      assert.equal(byId["sum-wrong-key"].passed, false);

      // The digest recomputes from the receipt's own content.
      const parsed = parseCodeRunReceipt(receipt);
      assert.ok(parsed, "receipt digest must verify");
      // Judged against the declared cases: one definite miss → incorrect.
      assert.equal(judgeCodeRunReceipt(parsed!, normalizeDeclaredCases(cases)!), "incorrect");
      // Only the passing cases declared → correct.
      assert.equal(judgeCodeRunReceipt(parsed!, normalizeDeclaredCases(cases.slice(0, 2))!), "correct");
      // A declared case the receipt does not carry → malformed.
      assert.equal(
        judgeCodeRunReceipt(parsed!, normalizeDeclaredCases([...cases, { caseId: "missing", expectedStdout: "0" }])!),
        "malformed",
      );

      // Tampering: flipping a verdict, an output or the binding breaks the digest.
      const flipped = JSON.parse(JSON.stringify(receipt));
      flipped.cases[2].passed = true;
      assert.equal(parseCodeRunReceipt(flipped), null);
      const rebound = JSON.parse(JSON.stringify(receipt));
      rebound.binding.sessionId = "44444444-4444-4444-8444-444444444444";
      assert.equal(parseCodeRunReceipt(rebound), null);
      const edited = JSON.parse(JSON.stringify(receipt));
      edited.cases[2].actual = "3\n";
      assert.equal(parseCodeRunReceipt(edited), null);
    });
  } finally {
    await app.close();
  }
});

test("B10: a runaway javascript program is recorded as timedOut (never passed) → inconclusive", async () => {
  const app = await appFor({ role: "service", sub: "service" });
  try {
    await withMode("subprocess", async () => {
      const res = await post(app, {
        language: "javascript",
        source: "while (true) {}",
        binding: BINDING,
        cases: [{ caseId: "loop", expectedStdout: "done" }],
        timeLimitMs: 600,
      });
      assert.equal(res.status, 200, JSON.stringify(res.body));
      const c = res.body.cases[0];
      assert.equal(c.timedOut, true);
      assert.equal(c.passed, false);
      const parsed = parseCodeRunReceipt(res.body);
      assert.ok(parsed);
      assert.equal(judgeCodeRunReceipt(parsed!, normalizeDeclaredCases([{ caseId: "loop", expectedStdout: "done" }])!), "inconclusive");
    });
  } finally {
    await app.close();
  }
});

test("B10: real python runs — stdin-driven cases, exit code and stderr excerpt recorded", { skip: !hasPython }, async () => {
  const app = await appFor({ role: "service", sub: "service" });
  try {
    await withMode("subprocess", async () => {
      const source = "import sys\nn = int(sys.stdin.readline())\nprint(n * n)\n";
      const cases = [
        { caseId: "sq-3", stdin: "3\n", expectedStdout: "9\n" },
        { caseId: "sq-12", stdin: "12\n", expectedTokens: ["144"] },
      ];
      const res = await post(app, { language: "python", source, binding: BINDING, cases });
      assert.equal(res.status, 200, JSON.stringify(res.body));
      assert.equal(res.body.language, "python");
      assert.ok(res.body.cases.every((c: any) => c.passed === true && c.exitCode === 0), JSON.stringify(res.body.cases));
      const parsed = parseCodeRunReceipt(res.body);
      assert.ok(parsed);
      assert.equal(judgeCodeRunReceipt(parsed!, normalizeDeclaredCases(cases)!), "correct");

      // A crashing program: non-zero exit, stderr excerpt, not passed.
      const crash = await post(app, {
        language: "python",
        source: "raise ValueError('boom')\n",
        binding: BINDING,
        cases: [{ caseId: "c", expectedStdout: "ok" }],
      });
      assert.equal(crash.status, 200);
      assert.notEqual(crash.body.cases[0].exitCode, 0);
      assert.match(crash.body.cases[0].stderr, /ValueError/);
      assert.equal(crash.body.cases[0].passed, false);
      assert.equal(crash.body.cases[0].timedOut, false);
    });
  } finally {
    await app.close();
  }
});

test("B10: an issued receipt is audited once — binding, digest and counts, never source or output", async () => {
  const audits: any[] = [];
  const app = await appFor({ role: "service", sub: "service", tenantId: BINDING.tenantId }, audits);
  try {
    await withMode("subprocess", async () => {
      // A refused (human) or invalid call issues no receipt and no audit row.
      const source = "console.log('secret-program-output-' + (40 + 2))";
      const invalid = await post(app, { language: "ruby", source, binding: BINDING, cases: [{ caseId: "a", expectedStdout: "x" }] });
      assert.equal(invalid.status, 422);
      assert.equal(audits.length, 0);

      const res = await post(app, {
        language: "javascript",
        source,
        binding: BINDING,
        cases: [
          { caseId: "ok", expectedStdout: "secret-program-output-42" },
          { caseId: "miss", expectedStdout: "nope" },
        ],
      });
      assert.equal(res.status, 200, JSON.stringify(res.body));
      assert.equal(audits.length, 1);
      const [a] = audits;
      assert.equal(a.eventType, "TUTOR_CODE_RECEIPT_ISSUED");
      assert.equal(a.resourceType, "assessed_code_receipt");
      assert.equal(a.sessionId, res.body.receiptId, "the audited resource is the receipt");
      assert.equal(a.tenantId, BINDING.tenantId);
      assert.equal(a.learnerId, BINDING.learnerId);
      assert.equal(a.db, null, "the route hands the audit writer its own db handle");
      assert.deepEqual(a.details, {
        receiptVersion: CODE_RUN_RECEIPT_VERSION,
        runnerVersion: CODE_RUNNER_VERSION,
        digest: res.body.digest,
        language: "javascript",
        caseCount: 2,
        passed: 1,
        timedOut: 0,
        tutorSessionId: BINDING.sessionId,
        stepId: BINDING.stepId,
        itemKey: BINDING.itemKey,
        itemVersion: BINDING.itemVersion,
      });
      const serialized = JSON.stringify(a.details);
      assert.ok(!serialized.includes("secret-program-output"), "neither source nor output reaches the audit row");
    });
  } finally {
    await app.close();
  }
});

test("B10: a human principal's refused call is not audited", async () => {
  const audits: any[] = [];
  const app = await appFor({ sub: "u1", role: "PARENT", tenantId: BINDING.tenantId }, audits);
  try {
    const res = await withMode("subprocess", () =>
      post(app, { language: "javascript", source: "console.log(1)", binding: BINDING, cases: [{ caseId: "a", expectedStdout: "1" }] }),
    );
    assert.equal(res.status, 403);
    assert.equal(audits.length, 0);
  } finally {
    await app.close();
  }
});
