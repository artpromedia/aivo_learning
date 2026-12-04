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
 *   FIXTURE_BASE, RELEASE_SHA, RUNNER_TEMP, FIXTURE_AUTH_TOKEN and the
 *   parent credentials the controller reads.
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";

const REPO_ROOT = fileURLToPath(new URL("../../..", import.meta.url));
export const CONTROLLER = join(REPO_ROOT, "scripts", "ops", "staging-fixture-controller.mts");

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

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const phase = process.argv[2] ?? process.env.GATE_PHASE ?? "";
  let steps;
  try {
    steps = gateCommands(phase, process.env);
  } catch (err) {
    console.error(`::error title=Exclusive gate misconfigured::${err instanceof Error ? err.message : String(err)}`);
    process.exit(2);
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
