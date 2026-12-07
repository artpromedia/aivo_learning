/**
 * Bounded child-process runner. Every FFmpeg/ffprobe invocation runs with a
 * hard wall-clock timeout (SIGKILL on expiry), capped stdout/stderr capture
 * and NO shell: arguments are passed as an argv array, so no lesson text can
 * ever be interpreted by a shell. Text that FFmpeg must read (narration) is
 * written to files and referenced by path, never interpolated into filters.
 */
import { spawn } from "node:child_process";

export class RenderProcessError extends Error {
  constructor(
    public readonly code: "timeout" | "exit_nonzero" | "spawn_failed" | "cancelled",
    message: string,
    public readonly stderrTail: string,
  ) {
    super(message);
    this.name = "RenderProcessError";
  }
}

export interface RunOptions {
  timeoutMs: number;
  /** Max bytes of stdout kept (stderr keeps a rolling tail). */
  maxStdoutBytes?: number;
  /** Consume bounded streaming output without collecting it as text. */
  onStdoutChunk?: (chunk: Buffer) => void;
  signal?: AbortSignal;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
}

export interface RunResult {
  stdout: string;
  stderr: string;
  durationMs: number;
}

const STDERR_TAIL = 16_000;

export function runProcess(command: string, args: readonly string[], opts: RunOptions): Promise<RunResult> {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    if (opts.signal?.aborted) {
      reject(new RenderProcessError("cancelled", `${command} cancelled before start`, ""));
      return;
    }
    let child;
    try {
      child = spawn(command, args, { cwd: opts.cwd, env: opts.env, stdio: ["ignore", "pipe", "pipe"], shell: false });
    } catch (err) {
      reject(new RenderProcessError("spawn_failed", `${command} could not start: ${String(err)}`, ""));
      return;
    }
    const maxOut = opts.maxStdoutBytes ?? 4_000_000;
    let stdout = "";
    let stderr = "";
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      opts.signal?.removeEventListener("abort", onAbort);
      fn();
    };
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      finish(() => reject(new RenderProcessError("timeout", `${command} exceeded ${opts.timeoutMs}ms`, stderr.slice(-STDERR_TAIL))));
    }, opts.timeoutMs);
    const onAbort = () => {
      child.kill("SIGKILL");
      finish(() => reject(new RenderProcessError("cancelled", `${command} cancelled`, stderr.slice(-STDERR_TAIL))));
    };
    opts.signal?.addEventListener("abort", onAbort, { once: true });
    child.stdout.on("data", (d: Buffer) => {
      if (settled) return;
      if (opts.onStdoutChunk) {
        try {
          opts.onStdoutChunk(d);
        } catch (err) {
          child.kill("SIGKILL");
          finish(() => reject(err));
        }
        return;
      }
      if (stdout.length < maxOut) stdout += d.toString("utf8");
    });
    child.stderr.on("data", (d: Buffer) => {
      stderr = (stderr + d.toString("utf8")).slice(-STDERR_TAIL);
    });
    child.on("error", (err) => finish(() => reject(new RenderProcessError("spawn_failed", `${command}: ${String(err)}`, stderr))));
    child.on("close", (code) => {
      finish(() => {
        if (code === 0) resolve({ stdout, stderr, durationMs: Date.now() - started });
        else reject(new RenderProcessError("exit_nonzero", `${command} exited with ${code}`, stderr.slice(-STDERR_TAIL)));
      });
    });
  });
}
