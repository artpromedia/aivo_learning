/**
 * All-Tutors Agentic Program — run_code (tutor: pixel, coding).
 *
 * A REAL sandboxed code runner: executes a short learner program in a
 * subprocess and reports { exit_code, stdout, stderr, timed_out,
 * duration_ms } — never a simulated or fabricated run. This is the only
 * async domain executor.
 *
 * Honest security posture: the in-process measures here — Python rlimits
 * (CPU, address space, nproc, fsize, nofile), node's heap cap, an EMPTY
 * child environment (no inherited secrets), a fresh throwaway cwd, and a
 * hard wall-clock SIGKILL — are defense in depth only. The actual
 * ISOLATION BOUNDARY (network egress, filesystem scope) is the
 * deployment's sandbox: the pod egress policy / container security
 * profile around this service. That is why the runner is FAIL-CLOSED —
 * it refuses to execute anything unless the operator sets
 * CODE_RUNNER_MODE=subprocess, explicitly acknowledging that such a
 * boundary exists around the process.
 *
 * Learner source reaches Python as base64 inside a fixed -c harness, so
 * no quoting inside the source can escape into the harness or argv;
 * JavaScript source is written to a file in the throwaway dir for the
 * same reason.
 */
import { spawn } from "node:child_process";
import {
  accessSync,
  constants as fsConstants,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { DomainToolContext } from "../tools.js";

export const RUN_CODE_SCHEMA: {
  description: string;
  parameters: Record<string, unknown>;
} = {
  description:
    "Run a short learner program in a sandboxed subprocess and return { exit_code, stdout, stderr, " +
    "timed_out, duration_ms }. Python and JavaScript only. Source max 8192 chars, stdin max 2048 chars, " +
    "wall clock capped at 5000 ms, stdout/stderr each clipped to 8KB. The child sees an empty environment " +
    "and a throwaway working directory — use it for small teaching programs, never to reach the network " +
    "or the filesystem outside the run.",
  parameters: {
    type: "object",
    properties: {
      language: {
        type: "string",
        enum: ["python", "javascript"],
        description: "Runtime to execute with.",
      },
      source: {
        type: "string",
        description: "Complete program source to run (max 8192 chars).",
      },
      stdin: {
        type: "string",
        description: "Text piped to the program's standard input (max 2048 chars).",
      },
      time_limit_ms: {
        type: "number",
        description: "Wall-clock limit in milliseconds; default 3000, hard cap 5000.",
      },
    },
    required: ["language", "source"],
    additionalProperties: false,
  },
};

/**
 * B10: stamped on every assessed-code receipt the internal code-runs route
 * issues, so a scoring decision is auditable against the runner that
 * produced its evidence. Bump when the harness, limits or comparison-
 * relevant output handling change.
 */
export const CODE_RUNNER_VERSION = "subprocess-runner@v1";

/**
 * The fail-closed availability gate, exposed so a caller can refuse up
 * front (typed `code_runner_unavailable`) instead of learning it from the
 * first run's error string.
 */
export function codeRunnerAvailability(): { available: true } | { available: false; reason: string } {
  const mode = process.env.CODE_RUNNER_MODE ?? "disabled";
  if (mode === "" || mode === "disabled") {
    return { available: false, reason: "no isolation backend configured (CODE_RUNNER_MODE)" };
  }
  if (mode !== "subprocess") {
    return { available: false, reason: `unrecognized CODE_RUNNER_MODE "${clip(mode, 40)}" (expected "subprocess")` };
  }
  return { available: true };
}

const MAX_SOURCE_CHARS = 8_192;
const MAX_STDIN_CHARS = 2_048;
const DEFAULT_TIME_LIMIT_MS = 3_000;
const MAX_TIME_LIMIT_MS = 5_000;
const MAX_STREAM_BYTES = 8_192;

const clip = (v: unknown, max = 200): string => String(v ?? "").slice(0, max);

/** Accumulates child output up to a byte cap; excess is dropped, not buffered. */
class CappedSink {
  private chunks: Buffer[] = [];
  private size = 0;
  truncated = false;

  constructor(private readonly cap: number) {}

  push(chunk: Buffer): void {
    if (this.size >= this.cap) {
      this.truncated = true;
      return;
    }
    const room = this.cap - this.size;
    if (chunk.length > room) {
      this.chunks.push(chunk.subarray(0, room));
      this.size = this.cap;
      this.truncated = true;
    } else {
      this.chunks.push(chunk);
      this.size += chunk.length;
    }
  }

  text(): string {
    return Buffer.concat(this.chunks).toString("utf8");
  }
}

/**
 * The child runs with an EMPTY environment, so execvp inside spawn would
 * look the binary up against the child's (missing) PATH — resolve to an
 * absolute path against the parent's PATH up front instead.
 */
function resolveFromPath(bin: string): string | null {
  for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, bin);
    try {
      accessSync(candidate, fsConstants.X_OK);
      return candidate;
    } catch {
      // not in this dir — keep scanning
    }
  }
  return null;
}

/**
 * Fixed -c harness: rlimits first, then the learner source decoded from
 * base64 — the source string itself never touches argv or the harness
 * syntax, so quoting cannot break out. Soft limits are clamped to the
 * existing hard cap so setrlimit can never itself fail; RLIMIT_CPU catches
 * runaway loops even if the parent's wall-clock kill were to misfire.
 */
function pythonHarness(source: string): string {
  const b64 = Buffer.from(source, "utf8").toString("base64");
  return [
    "import base64, resource",
    "def _cap(res, val):",
    "    _soft, hard = resource.getrlimit(res)",
    "    resource.setrlimit(res, (val if hard == resource.RLIM_INFINITY else min(val, hard), hard))",
    "_cap(resource.RLIMIT_CPU, 2)",
    "_cap(resource.RLIMIT_AS, 256 * 1024 * 1024)",
    "_cap(resource.RLIMIT_NPROC, 16)",
    "_cap(resource.RLIMIT_FSIZE, 1024 * 1024)",
    "_cap(resource.RLIMIT_NOFILE, 32)",
    `exec(compile(base64.b64decode("${b64}").decode("utf-8"), "<learner>", "exec"), {"__name__": "__main__"})`,
  ].join("\n");
}

interface ChildRun {
  spawnError?: string;
  exitCode: number | null;
  stdout: CappedSink;
  stderr: CappedSink;
  timedOut: boolean;
  durationMs: number;
}

function spawnCapped(
  cmd: string,
  argv: string[],
  opts: { cwd: string; stdin: string; killAfterMs: number },
): Promise<ChildRun> {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const stdout = new CappedSink(MAX_STREAM_BYTES);
    const stderr = new CappedSink(MAX_STREAM_BYTES);
    let timedOut = false;
    let settled = false;
    let killer: ReturnType<typeof setTimeout> | undefined;

    const finish = (partial: { spawnError?: string; exitCode: number | null }) => {
      if (settled) return;
      settled = true;
      if (killer) clearTimeout(killer);
      resolve({
        ...partial,
        stdout,
        stderr,
        timedOut,
        durationMs: Date.now() - startedAt,
      });
    };

    const child = spawn(cmd, argv, {
      cwd: opts.cwd,
      // Empty on purpose: the child must not inherit service secrets,
      // proxy settings, or anything else from this process.
      env: {},
      stdio: ["pipe", "pipe", "pipe"],
    });

    killer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, opts.killAfterMs);

    child.stdout?.on("data", (chunk: Buffer) => stdout.push(chunk));
    child.stderr?.on("data", (chunk: Buffer) => stderr.push(chunk));
    // A child that exits without reading its stdin EPIPEs the write —
    // a normal outcome (e.g. `print("hi")` fed unused stdin), not a failure.
    child.stdin?.on("error", () => {});
    child.stdin?.end(opts.stdin);

    child.on("error", (err) => finish({ spawnError: err.message, exitCode: null }));
    child.on("close", (code) => finish({ exitCode: code }));
  });
}

export async function runCode(
  args: Record<string, unknown>,
  _ctx: DomainToolContext,
): Promise<Record<string, unknown>> {
  // Fail-closed availability gate: without an explicit operator opt-in the
  // runner must refuse, whatever the arguments look like.
  const mode = process.env.CODE_RUNNER_MODE ?? "disabled";
  if (mode === "" || mode === "disabled") {
    return {
      error: "code execution unavailable: no isolation backend configured (CODE_RUNNER_MODE)",
    };
  }
  if (mode !== "subprocess") {
    return {
      error: `code execution unavailable: unrecognized CODE_RUNNER_MODE "${clip(mode, 40)}" (expected "subprocess")`,
    };
  }

  const language = args.language;
  if (language !== "python" && language !== "javascript") {
    return {
      error: `unsupported language "${clip(args.language, 40)}" — supported: python, javascript`,
    };
  }
  const source = args.source;
  if (typeof source !== "string" || source.trim() === "") {
    return { error: "source is required: a non-empty string of program code" };
  }
  if (source.length > MAX_SOURCE_CHARS) {
    return { error: `source too long: ${source.length} chars (max ${MAX_SOURCE_CHARS})` };
  }
  const stdinArg = args.stdin;
  if (stdinArg !== undefined && typeof stdinArg !== "string") {
    return { error: "stdin must be a string" };
  }
  if (typeof stdinArg === "string" && stdinArg.length > MAX_STDIN_CHARS) {
    return { error: `stdin too long: ${stdinArg.length} chars (max ${MAX_STDIN_CHARS})` };
  }
  const limitArg = args.time_limit_ms;
  if (
    limitArg !== undefined &&
    (typeof limitArg !== "number" || !Number.isFinite(limitArg) || limitArg <= 0)
  ) {
    return {
      error: `time_limit_ms must be a positive number of milliseconds (capped at ${MAX_TIME_LIMIT_MS})`,
    };
  }
  const killAfterMs = Math.min(
    typeof limitArg === "number" ? limitArg : DEFAULT_TIME_LIMIT_MS,
    MAX_TIME_LIMIT_MS,
  );

  let workDir: string;
  try {
    workDir = mkdtempSync(path.join(tmpdir(), "aivo-run-"));
  } catch (err) {
    return {
      error: `could not create a scratch directory for the run: ${clip(
        err instanceof Error ? err.message : err,
        120,
      )}`,
    };
  }

  try {
    let cmd: string;
    let argv: string[];
    if (language === "python") {
      const python = resolveFromPath("python3");
      if (!python) {
        return { error: "code execution unavailable: python3 interpreter not found on PATH" };
      }
      cmd = python;
      argv = ["-I", "-S", "-E", "-c", pythonHarness(source)];
    } else {
      const file = path.join(workDir, "main.js");
      writeFileSync(file, source, "utf8");
      cmd = process.execPath;
      argv = ["--max-old-space-size=128", file];
    }

    const run = await spawnCapped(cmd, argv, {
      cwd: workDir,
      stdin: stdinArg ?? "",
      killAfterMs,
    });
    if (run.spawnError) {
      return { error: `could not start the ${language} runtime: ${clip(run.spawnError, 120)}` };
    }
    return {
      language,
      exit_code: run.exitCode,
      stdout: run.stdout.text(),
      stderr: run.stderr.text(),
      stdout_truncated: run.stdout.truncated,
      stderr_truncated: run.stderr.truncated,
      timed_out: run.timedOut,
      duration_ms: run.durationMs,
    };
  } catch (err) {
    return {
      error: `execution failed: ${clip(err instanceof Error ? err.message : err, 160)}`,
    };
  } finally {
    try {
      rmSync(workDir, { recursive: true, force: true });
    } catch {
      // A leftover scratch dir must never turn a finished run into a throw.
    }
  }
}
