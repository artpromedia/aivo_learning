/**
 * lease-process-registry.mjs: the processes of one CI job that can take a
 * fixture lease, written down where the job's release step can find them.
 *
 * WHY. When GitHub cancels a step it signals the step's entry process only
 * (the shell of a `run:` step, node for a JavaScript action): SIGINT, then
 * SIGTERM after 7.5 s, and it kills the process tree only if that one process
 * ignores both. A step shell that is waiting for a child ignores the SIGINT
 * and dies of the SIGTERM, so the runner stops there and the children live on
 * until the job ends. A flow runner waiting at its exclusive gate, or a
 * controller waiting for a held lease, is such a child. It keeps waiting,
 * and it takes the lease after the job's release step has run. Nothing is
 * left to release it, so the lease stands for its whole TTL (Deploy — Staging
 * run 1300: `learner.alpha.progress` was taken 12 seconds after the
 * small-iPhone lane's release step ended, and blocked the staging converge).
 *
 * WHAT. Each process that can take a lease, or start one that can, writes
 * `<pid>.json` into one directory of the job's temp folder when it starts and
 * removes it when it exits. scripts/ci/stop-lease-processes.mjs reads that
 * directory at the head of every release step and stops what is still alive.
 *
 * The registry is per job: RUNNER_TEMP is one job's folder, emptied by the
 * runner before the job starts. Outside CI (no RUNNER_TEMP and no explicit
 * directory) nothing is written. Registering never throws: a process that
 * cannot write its entry runs exactly as it did before.
 */
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

export const REGISTRY_DIRNAME = "fixture-lease-processes";

/** The job's registry directory, or null when this is not a CI job. */
export function leaseProcessRegistryDir(env = process.env) {
  const explicit = (env.FIXTURE_LEASE_PROCESS_DIR ?? "").trim();
  if (explicit) return explicit;
  const temp = (env.RUNNER_TEMP ?? "").trim();
  return temp ? path.join(temp, REGISTRY_DIRNAME) : null;
}

/**
 * Record this process. `marker` is the script's file name: the stop script
 * kills a recorded pid only while its command line still contains it, so a
 * pid the system gave to another program after this one exited is left alone.
 * Returns the entry's path, or null when nothing was written.
 */
export function registerLeaseProcess(role, { env = process.env, pid = process.pid, script = process.argv[1] } = {}) {
  try {
    const dir = leaseProcessRegistryDir(env);
    const marker = script ? path.basename(script) : "";
    if (!dir || !marker) return null;
    mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${pid}.json`);
    // Written under a temporary name and renamed into place, so a reader sees
    // either no entry or the whole entry, never a half-written one.
    const partial = `${file}.${process.pid}.tmp`;
    writeFileSync(partial, `${JSON.stringify({ pid, role, marker, startedAt: new Date().toISOString() })}\n`);
    renameSync(partial, file);
    process.once("exit", () => {
      try {
        rmSync(file, { force: true });
      } catch {
        // A leftover entry of a dead process is skipped by the stop script.
      }
    });
    return file;
  } catch {
    return null;
  }
}
