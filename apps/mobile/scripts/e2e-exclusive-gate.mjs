#!/usr/bin/env node
/**
 * The EXCLUSIVE-SEGMENT gate (mobile E2E P06) — invoked by
 * run-maestro-flows.mjs as `<gate-cmd> acquire` before a shard's exclusive
 * segment and `<gate-cmd> release` after it (always).
 *
 * acquire:
 *   1. drop THIS lane's own reader slot on the segment's domains (its main
 *      phase — the only reason it read them — is over). Best effort; it keeps
 *      two concurrent runs' gate shards from each waiting on the other's
 *      reader slot until their bounded waits expire;
 *   2. `preflight --lease-resources <domains>` — the controller records the
 *      exclusive intent (no NEW reader is admitted), waits up to
 *      GATE_WAIT_SECONDS for every other lane's reader to drain, and returns
 *      the account canonical before the writer flows start. Non-zero exit =
 *      not acquired; the runner then records the segment NOT-EXECUTED.
 *      An opt-in deadline allows further polls only while the refusal is
 *      caused by live readers from the same GitHub run attempt.
 *      With GATE_SHARED_RESOURCES (a device lane, whose gated flows still
 *      READ what its main phase read — P06 review) the same call RE-ACQUIRES
 *      the lane's reader slots on those domains: re-entrant, so the slot's
 *      expiry restarts for the segment (leases are never renewed by time).
 *      A reader slot that lapsed while the lane waited is taken back only if
 *      no writer got in; otherwise the gate fails and nothing runs unguarded.
 * release:
 *   `cleanup --lease-resources <domains>` — the controller restores the
 *   domain canonical (restore on release) and only then releases it, so a
 *   writer flow that died mid-switch never leaks into the next reader.
 *
 * Inputs (env only — credentials never on argv):
 *   GATE_RESOURCES      comma list of domains (the plan's exclusiveResources)
 *   GATE_SHARED_RESOURCES optional comma list the segment keeps READING
 *                       (re-acquired shared at the gate; never a GATE_RESOURCES entry)
 *   GATE_LANE           the shard's lease lane (same owner as its preflight)
 *   GATE_NAMESPACE      the shard's lease namespace
 *   GATE_PLATFORM       android | ios
 *   GATE_WAIT_SECONDS   bounded wait (set by the runner from the plan + budget)
 *   GATE_ACQUIRE_DEADLINE_MS optional absolute deadline for the whole acquire
 *   FIXTURE_BASE, RELEASE_SHA, RUNNER_TEMP, FIXTURE_AUTH_TOKEN and the
 *   parent credentials the controller reads.
 */
import { spawn, spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { registerLeaseProcess } from "../../../scripts/ci/lease-process-registry.mjs";

const REPO_ROOT = fileURLToPath(new URL("../../..", import.meta.url));
export const CONTROLLER = join(REPO_ROOT, "scripts", "ops", "staging-fixture-controller.mts");
const READER_POLL_MS = 15_000;
const CONTROLLER_SHUTDOWN_MS = 5_000;

function sameRunReaderRefusal(manifest, runPrefix) {
  const leases = manifest?.lease?.mutable;
  if (!Array.isArray(leases)) return null;
  const refused = leases.filter((entry) => entry?.status === "refused");
  if (refused.length !== 1 || refused[0].mode !== "exclusive") return null;
  const { detail, resource } = refused[0];
  // The controller's manifest reports only one representative from the set
  // of readers. Use its exact refusal message to distinguish reads from a
  // writer hold, failed acquire, or cancelled gate.
  const match = /^lease "([^"]+)": ([1-9]\d*) live reader\(s\) of another lane still consume it \(e\.g\. (\S+) until (\S+)\) — the exclusive intent is recorded, so no new reader can enter; waiting for these to drain$/.exec(detail);
  if (!match || match[1] !== resource || !match[3].startsWith(runPrefix)) return null;
  const expiresAt = Date.parse(match[4]);
  return Number.isFinite(expiresAt) ? { resource, count: Number(match[2]), expiresAt } : null;
}

/** Each retry needs fresh evidence. Only the first attempt uses the planned controller wait. */
export async function acquireWithReaderWait({ deadline, env, attempt, readReaders, now = Date.now, wait = sleep }) {
  const { GITHUB_REPOSITORY: repository, GITHUB_RUN_ID: run, GITHUB_RUN_ATTEMPT: runAttempt = "1" } = env;
  const runPrefix = repository && run ? `${repository}/${run}/${runAttempt}#` : null;
  let result = await attempt();
  while (!result.ok && runPrefix && now() < deadline) {
    const refusal = sameRunReaderRefusal(result.manifest, runPrefix);
    if (!refusal) break;
    let expiresAt = refusal.expiresAt;
    if (refusal.count > 1) {
      const readers = await readReaders(refusal.resource);
      if (!readers || readers.some(({ owner }) => !owner.startsWith(runPrefix))) break;
      expiresAt = readers.length > 0 ? Math.min(...readers.map((reader) => Date.parse(reader.expiresAt))) : now();
    }
    const current = now();
    await wait(Math.max(0, Math.min(READER_POLL_MS, expiresAt - current, deadline - current)));
    if (now() >= deadline) break;
    result = await attempt(0);
  }
  return result.ok;
}

/** Read the same family-scoped slots the controller uses to find foreign readers. */
async function readLiveReaders(resource, env, deadline) {
  try {
    const { buildLiveApi, buildLeaseStore, createHttpTransport } = await import("../../../scripts/ops/staging-fixture-controller.mts");
    const {
      DEFAULT_READER_SLOTS, fixtureFamilyFromEnv, isExpired, leaseOwner,
      readSnapshots, readerSlotResource, scopedLeaseStore,
    } = await import("../../../scripts/ops/fixture-lease.mts");
    const remaining = deadline - Date.now();
    if (remaining <= 0) return null;
    const signal = AbortSignal.timeout(remaining);
    const api = buildLiveApi(env.FIXTURE_BASE, env, createHttpTransport({ signal }));
    const store = buildLeaseStore(api, null);
    if (!store) return null;
    const family = fixtureFamilyFromEnv(env);
    const owner = leaseOwner(env.GATE_LANE, env);
    const slots = Array.from({ length: DEFAULT_READER_SLOTS }, (_, i) => readerSlotResource(resource, i));
    const snapshots = await readSnapshots(scopedLeaseStore(store, family), slots);
    const now = new Date();
    return snapshots.map(({ record }) => record).filter((record) => record && record.owner !== owner && !isExpired(record, now));
  } catch {
    console.error("[exclusive-gate] could not verify all live readers; keeping the planned wait");
    return null;
  }
}

/**
 * The controller invocations for one gate phase. Pure — unit-tested.
 * Returns [{ args, required, why }].
 */
export function gateCommands(phase, env) {
  const resources = String(env.GATE_RESOURCES ?? "")
    .split(/[\s,]+/)
    .filter(Boolean)
    .join(",");
  if (!resources) throw new Error("GATE_RESOURCES is empty — an exclusive gate must name the domains it takes");
  const exclusiveSet = new Set(resources.split(","));
  const shared = String(env.GATE_SHARED_RESOURCES ?? "")
    .split(/[\s,]+/)
    .filter((r) => r && !exclusiveSet.has(r))
    .join(",");
  for (const k of ["GATE_LANE", "GATE_NAMESPACE", "GATE_PLATFORM", "FIXTURE_BASE"]) {
    if (!env[k]) throw new Error(`${k} is required for the exclusive gate`);
  }
  const temp = env.RUNNER_TEMP || "/tmp";
  const common = [
    "--base", env.FIXTURE_BASE,
    "--namespace", env.GATE_NAMESPACE,
    "--platform", env.GATE_PLATFORM,
    "--lane", env.GATE_LANE,
    "--only", "parent.primary",
    "--audit-log", join(temp, "exclusive-gate-audit.jsonl"),
  ];
  if (phase === "acquire") {
    const wait = Number(env.GATE_WAIT_SECONDS ?? "0");
    if (!Number.isFinite(wait) || wait < 0) throw new Error(`GATE_WAIT_SECONDS must be a non-negative number, got "${env.GATE_WAIT_SECONDS}"`);
    return [
      {
        args: ["cleanup", ...common, "--lease-shared-resources", resources],
        required: false,
        why: "drop this lane's own reader slot (its readers are done)",
      },
      {
        args: [
          "preflight", ...common,
          "--lease-resources", resources,
          ...(shared ? ["--lease-shared-resources", shared] : []),
          "--lease-wait-seconds", String(Math.floor(wait)),
          ...(env.RELEASE_SHA ? ["--release-sha", env.RELEASE_SHA] : []),
          "--manifest-out", join(temp, "exclusive-gate-manifest.json"),
        ],
        required: true,
        why: shared
          ? "take the segment's domains exclusively once every reader lane drained, and re-acquire this lane's reader slots for the segment"
          : "take the segment's domains exclusively once every reader lane drained",
      },
    ];
  }
  if (phase === "release") {
    return [
      {
        args: ["cleanup", ...common, "--lease-resources", resources],
        required: true,
        why: "restore the domain canonical, then release it",
      },
    ];
  }
  throw new Error(`unknown gate phase "${phase}" (acquire | release)`);
}

function runControllerBefore(args, env, deadline) {
  const remaining = deadline - Date.now();
  if (remaining <= 0) return Promise.resolve(null);
  return new Promise((resolveStatus) => {
    const child = spawn(process.execPath, ["--experimental-strip-types", CONTROLLER, ...args], { env, stdio: "inherit" });
    // The controller handles TERM by aborting HTTP and releasing partial
    // acquisitions. Reserve time for that cleanup within the budget.
    const terminate = setTimeout(() => child.kill("SIGTERM"), Math.max(remaining / 2, remaining - CONTROLLER_SHUTDOWN_MS));
    const kill = setTimeout(() => child.kill("SIGKILL"), remaining);
    child.on("error", (err) => console.error(`[exclusive-gate] controller failed: ${err.message}`));
    child.once("close", (status) => {
      clearTimeout(terminate);
      clearTimeout(kill);
      resolveStatus(status);
    });
  });
}

async function acquireBefore(steps, env, deadline) {
  const [drop, take] = steps;
  console.error(`[exclusive-gate] acquire: ${drop.why}`);
  const dropped = await runControllerBefore(drop.args, env, deadline);
  if (dropped !== 0) console.error(`[exclusive-gate] best-effort step exited ${dropped}; continuing`);

  const waitIndex = take.args.indexOf("--lease-wait-seconds") + 1;
  const manifestPath = take.args[take.args.indexOf("--manifest-out") + 1];
  const attempt = async (waitSeconds = Number(take.args[waitIndex])) => {
    const args = [...take.args];
    const remaining = Math.max(0, Math.floor((deadline - Date.now()) / 1000));
    args[waitIndex] = String(Math.min(waitSeconds, remaining));
    // A crash before the controller writes its manifest must never reuse a
    // previous refusal as permission to continue waiting.
    rmSync(manifestPath, { force: true });
    console.error(`[exclusive-gate] acquire: ${take.why} (controller wait ${args[waitIndex]}s)`);
    if (await runControllerBefore(args, env, deadline) === 0) return { ok: true };
    try {
      return { ok: false, manifest: JSON.parse(readFileSync(manifestPath, "utf8")) };
    } catch {
      return { ok: false };
    }
  };
  return acquireWithReaderWait({
    deadline, env, attempt,
    readReaders: (resource) => readLiveReaders(resource, env, deadline),
  });
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  // A gate that outlives its cancelled step is still waiting for the lease:
  // the job's release step stops it before it releases
  // (scripts/ci/stop-lease-processes.mjs).
  registerLeaseProcess("exclusive-gate");
  const phase = process.argv[2] ?? process.env.GATE_PHASE ?? "";
  let steps;
  try {
    steps = gateCommands(phase, process.env);
  } catch (err) {
    console.error(`::error title=Exclusive gate misconfigured::${err instanceof Error ? err.message : String(err)}`);
    process.exit(2);
  }
  const deadline = Number(process.env.GATE_ACQUIRE_DEADLINE_MS);
  if (phase === "acquire" && Number.isSafeInteger(deadline) && deadline > 0) {
    process.exit(await acquireBefore(steps, process.env, deadline) ? 0 : 1);
  }
  let failed = false;
  for (const step of steps) {
    console.error(`[exclusive-gate] ${phase}: ${step.why}`);
    const res = spawnSync(process.execPath, ["--experimental-strip-types", CONTROLLER, ...step.args], {
      stdio: "inherit",
      env: process.env,
    });
    if (res.status !== 0 && step.required) failed = true;
    if (res.status !== 0 && !step.required) {
      console.error(`[exclusive-gate] best-effort step exited ${res.status}; continuing`);
    }
  }
  process.exit(failed ? 1 : 0);
}
