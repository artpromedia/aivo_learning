/**
 * All-Tutors Agentic Program — run_code executor tests.
 *
 * The runner must be FAIL-CLOSED (it refuses unless CODE_RUNNER_MODE is
 * explicitly "subprocess"), honest about unsupported languages and
 * oversized input, bounded on stdout/stderr, and must execute in a
 * scrubbed child: empty environment, throwaway cwd, hard wall-clock kill.
 *
 * Imported directly (not via src/agent/tools.js) so this suite does not
 * depend on sibling domain modules still being written.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { runCode, RUN_CODE_SCHEMA } from "../src/agent/domain/code-runner.js";
import type { DomainToolContext } from "../src/agent/tools.js";
import type { LessonObservation } from "../src/agent/orchestrator.js";

const OBSERVATION: LessonObservation = {
  beatIndex: 4,
  totalBeats: 8,
  beatKind: "guided",
  beatKinds: ["welcome", "goal", "micro", "example", "guided", "guided", "check", "celebrate"],
  prompt: "Write a program that prints the sum of 2 and 3.",
  learnerResponse: "print(2 + 3)",
  isCorrect: false,
  skillId: "cs.k12.ap.py.1",
};

const CTX: DomainToolContext = {
  learnerId: "11111111-1111-4111-8111-111111111111",
  observation: OBSERVATION,
};

let hasPython = true;
try {
  execFileSync("python3", ["--version"], { stdio: "ignore" });
} catch {
  hasPython = false;
}

interface RunResult {
  error?: string;
  language?: string;
  exit_code?: number | null;
  stdout?: string;
  stderr?: string;
  stdout_truncated?: boolean;
  stderr_truncated?: boolean;
  timed_out?: boolean;
  duration_ms?: number;
}

function withMode(mode: string | undefined, fn: () => Promise<void>): Promise<void> {
  const saved = process.env.CODE_RUNNER_MODE;
  if (mode === undefined) delete process.env.CODE_RUNNER_MODE;
  else process.env.CODE_RUNNER_MODE = mode;
  return fn().finally(() => {
    if (saved === undefined) delete process.env.CODE_RUNNER_MODE;
    else process.env.CODE_RUNNER_MODE = saved;
  });
}

describe("run_code schema", () => {
  it("advertises a strict object schema with its limits in the description", () => {
    assert.equal((RUN_CODE_SCHEMA.parameters as { type: string }).type, "object");
    assert.equal(RUN_CODE_SCHEMA.parameters.additionalProperties, false);
    assert.deepEqual(RUN_CODE_SCHEMA.parameters.required, ["language", "source"]);
    const props = RUN_CODE_SCHEMA.parameters.properties as Record<
      string,
      { enum?: string[] }
    >;
    assert.deepEqual(props.language.enum, ["python", "javascript"]);
    assert.match(RUN_CODE_SCHEMA.description, /8192/);
    assert.match(RUN_CODE_SCHEMA.description, /empty environment/i);
  });
});

describe("run_code fail-closed availability", () => {
  it("refuses by default when CODE_RUNNER_MODE is unset", () =>
    withMode(undefined, async () => {
      const result = (await runCode(
        { language: "python", source: 'print("hi")' },
        CTX,
      )) as RunResult;
      assert.equal(
        result.error,
        "code execution unavailable: no isolation backend configured (CODE_RUNNER_MODE)",
      );
      assert.equal(result.stdout, undefined, "no fabricated run output");
    }));

  it('refuses when CODE_RUNNER_MODE is explicitly "disabled"', () =>
    withMode("disabled", async () => {
      const result = (await runCode(
        { language: "javascript", source: "console.log(1)" },
        CTX,
      )) as RunResult;
      assert.match(result.error ?? "", /code execution unavailable/);
    }));

  it("refuses an unrecognized mode instead of guessing a backend", () =>
    withMode("firecracker", async () => {
      const result = (await runCode(
        { language: "python", source: 'print("hi")' },
        CTX,
      )) as RunResult;
      assert.match(result.error ?? "", /unrecognized CODE_RUNNER_MODE "firecracker"/);
      assert.match(result.error ?? "", /subprocess/);
    }));
});

describe("run_code subprocess mode", () => {
  const saved = process.env.CODE_RUNNER_MODE;
  before(() => {
    process.env.CODE_RUNNER_MODE = "subprocess";
  });
  after(() => {
    if (saved === undefined) delete process.env.CODE_RUNNER_MODE;
    else process.env.CODE_RUNNER_MODE = saved;
  });

  it("runs a python program and returns its real stdout", async (t) => {
    if (!hasPython) return t.skip("python3 not on PATH");
    const result = (await runCode(
      { language: "python", source: 'print("hello", 6 * 7)' },
      CTX,
    )) as RunResult;
    assert.equal(result.error, undefined);
    assert.equal(result.language, "python");
    assert.equal(result.exit_code, 0);
    assert.equal(result.stdout, "hello 42\n");
    assert.equal(result.stderr, "");
    assert.equal(result.timed_out, false);
    assert.equal(result.stdout_truncated, false);
    assert.ok(typeof result.duration_ms === "number" && result.duration_ms >= 0);
  });

  it("pipes stdin into a python program", async (t) => {
    if (!hasPython) return t.skip("python3 not on PATH");
    const result = (await runCode(
      { language: "python", source: 'name = input()\nprint("hi " + name)', stdin: "pixel\n" },
      CTX,
    )) as RunResult;
    assert.equal(result.error, undefined);
    assert.equal(result.stdout, "hi pixel\n");
    assert.equal(result.exit_code, 0);
  });

  it("reports a python crash as a real nonzero exit with the traceback", async (t) => {
    if (!hasPython) return t.skip("python3 not on PATH");
    const result = (await runCode({ language: "python", source: "1 / 0" }, CTX)) as RunResult;
    assert.equal(result.error, undefined, "a failing program is a result, not a tool error");
    assert.ok(typeof result.exit_code === "number" && result.exit_code !== 0);
    assert.match(result.stderr ?? "", /ZeroDivisionError/);
    assert.equal(result.timed_out, false);
  });

  it("kills a python infinite loop at the wall clock and says so", async (t) => {
    if (!hasPython) return t.skip("python3 not on PATH");
    const result = (await runCode(
      { language: "python", source: "while True:\n    pass", time_limit_ms: 500 },
      CTX,
    )) as RunResult;
    assert.equal(result.error, undefined);
    assert.equal(result.timed_out, true);
    assert.equal(result.exit_code, null, "SIGKILLed — no exit code to report");
    assert.ok((result.duration_ms ?? 0) >= 500);
  });

  it("does not leak parent environment secrets into the child", async (t) => {
    if (!hasPython) return t.skip("python3 not on PATH");
    process.env.AIVO_TEST_SECRET = "hunter2";
    try {
      const result = (await runCode(
        {
          language: "python",
          source:
            'import os\nprint(os.environ.get("AIVO_TEST_SECRET", "ABSENT"), sorted(os.environ))',
        },
        CTX,
      )) as RunResult;
      assert.equal(result.error, undefined);
      const [secret, ...keyDump] = (result.stdout ?? "").trim().split(" ");
      assert.equal(secret, "ABSENT");
      // The interpreter may self-inject locale coercion (PEP 538 writes
      // LC_CTYPE into its own environ); nothing else may be present.
      const keys = JSON.parse(keyDump.join(" ").replace(/'/g, '"')) as string[];
      assert.ok(
        keys.every((k) => k === "LC_CTYPE" || k === "LC_ALL"),
        `unexpected inherited env keys: ${keys.join(", ")}`,
      );
    } finally {
      delete process.env.AIVO_TEST_SECRET;
    }
  });

  it("runs each program in a fresh throwaway working directory", async (t) => {
    if (!hasPython) return t.skip("python3 not on PATH");
    const result = (await runCode(
      { language: "python", source: "import os\nprint(os.getcwd())" },
      CTX,
    )) as RunResult;
    assert.equal(result.error, undefined);
    assert.match(result.stdout ?? "", /aivo-run-/);
  });

  it("runs a javascript program and returns its real stdout", async () => {
    const result = (await runCode(
      { language: "javascript", source: 'console.log("sum:", 2 + 3);' },
      CTX,
    )) as RunResult;
    assert.equal(result.error, undefined);
    assert.equal(result.language, "javascript");
    assert.equal(result.exit_code, 0);
    assert.equal(result.stdout, "sum: 5\n");
    assert.equal(result.timed_out, false);
  });

  it("passes through a javascript program's chosen exit code", async () => {
    const result = (await runCode(
      { language: "javascript", source: "process.exit(3);" },
      CTX,
    )) as RunResult;
    assert.equal(result.error, undefined);
    assert.equal(result.exit_code, 3);
  });

  it("kills a javascript infinite loop at the wall clock", async () => {
    const result = (await runCode(
      { language: "javascript", source: "while (true) {}", time_limit_ms: 500 },
      CTX,
    )) as RunResult;
    assert.equal(result.error, undefined);
    assert.equal(result.timed_out, true);
    assert.equal(result.exit_code, null);
  });

  it("clips stdout to 8KB and flags the truncation", async () => {
    const result = (await runCode(
      { language: "javascript", source: 'process.stdout.write("x".repeat(20000));' },
      CTX,
    )) as RunResult;
    assert.equal(result.error, undefined);
    assert.equal(result.exit_code, 0);
    assert.equal((result.stdout ?? "").length, 8192);
    assert.equal(result.stdout_truncated, true);
    assert.equal(result.stderr_truncated, false);
  });

  it("clamps an oversized time_limit_ms to the 5s cap instead of refusing", async () => {
    const result = (await runCode(
      { language: "javascript", source: "console.log(1);", time_limit_ms: 999_999 },
      CTX,
    )) as RunResult;
    assert.equal(result.error, undefined);
    assert.equal(result.exit_code, 0);
    assert.ok((result.duration_ms ?? Infinity) < 5_000);
  });

  it("refuses a language outside the allowlist, naming the allowlist", async () => {
    const result = (await runCode({ language: "ruby", source: 'puts "hi"' }, CTX)) as RunResult;
    assert.match(result.error ?? "", /unsupported language "ruby"/);
    assert.match(result.error ?? "", /python, javascript/);
  });

  it("refuses oversized source honestly", async () => {
    const result = (await runCode(
      { language: "python", source: "# pad\n".repeat(1_500) },
      CTX,
    )) as RunResult;
    assert.match(result.error ?? "", /source too long/);
    assert.match(result.error ?? "", /8192/);
  });

  it("refuses empty or missing source", async () => {
    for (const source of [undefined, "", "   \n  ", 42]) {
      const result = (await runCode({ language: "python", source }, CTX)) as RunResult;
      assert.match(result.error ?? "", /source is required/);
    }
  });

  it("refuses oversized stdin honestly", async () => {
    const result = (await runCode(
      { language: "javascript", source: "console.log(1);", stdin: "y".repeat(3_000) },
      CTX,
    )) as RunResult;
    assert.match(result.error ?? "", /stdin too long/);
  });

  it("refuses an invalid time_limit_ms instead of guessing", async () => {
    for (const time_limit_ms of [-5, 0, Number.NaN, "fast"]) {
      const result = (await runCode(
        { language: "javascript", source: "console.log(1);", time_limit_ms },
        CTX,
      )) as RunResult;
      assert.match(result.error ?? "", /time_limit_ms must be a positive number/);
    }
  });

  it("never throws on hostile arguments", async () => {
    const hostile: Record<string, unknown>[] = [
      {},
      { language: null, source: null },
      { language: ["python"], source: {} },
      { language: "python", source: 'print("hi")', stdin: 7 },
    ];
    for (const args of hostile) {
      await assert.doesNotReject(async () => {
        const result = (await runCode(args, CTX)) as RunResult;
        assert.ok(typeof result.error === "string" && result.error.length > 0);
      });
    }
  });

  it("quoting in python source cannot break out of the exec harness", async (t) => {
    if (!hasPython) return t.skip("python3 not on PATH");
    // Source stuffed with quote/paren sequences that would terminate a
    // naively interpolated -c string; it must still run as plain code.
    const source = 's = "\\")\\nimport sys\\n"\nprint("still", "inside", len(s))';
    const result = (await runCode({ language: "python", source }, CTX)) as RunResult;
    assert.equal(result.error, undefined);
    assert.equal(result.exit_code, 0);
    assert.match(result.stdout ?? "", /^still inside \d+\n$/);
  });
});
