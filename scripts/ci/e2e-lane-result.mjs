#!/usr/bin/env node
// =============================================================================
// scripts/ci/e2e-lane-result.mjs
// -----------------------------------------------------------------------------
// Machine-readable LANE RESULT for one Mobile E2E device lane (incident
// 2026-08-28): one JSON that answers, without reading logs, "did this lane
// run its plan, and if not, WHOSE failure is it?"
//
// Failure classes (ALL fail the aggregate verdict — none is advisory):
//   infra_failure               simulator/emulator provisioning, runtime
//                               corruption, device unavailable, install
//                               failure, driver death — the journal records
//                               classification "infrastructure", or the
//                               runner never executed at all.
//   repeated_failure            both attempts of a flow were infrastructure-
//                               class and stopped at the same step with the
//                               same message ("repeated-failure"): one
//                               repeatable fault, not two device accidents.
//   product_test_failure        the app launched, Maestro executed, an
//                               assertion said no ("product-failure"). Never
//                               retried, never downgraded.
//   state_contamination_failure a flow failed inside the normalize-auth-state
//                               contract — a PREVIOUS flow's residue (held
//                               invitation, restored session) made this one
//                               start from a non-normalized auth state
//                               (classification "state-contamination"). The
//                               defect belongs to the leaking flow, not the
//                               one that tripped here.
//   test_plan_failure           the plan itself broke: zero flows selected,
//                               planned flows missing from the journal, or
//                               flows recorded not-executed (budget
//                               exhaustion).
//
// The runner's own exit code and the certification manifest remain the
// GATES; this file is the classification evidence the verdict + humans read.
//
// CLI:
//   node scripts/ci/e2e-lane-result.mjs \
//     --journal <journal.jsonl>            (absent file → infra_failure)
//     --planned-flows "a.yaml b.yaml …" \
//     --lane <label> --platform android|ios \
//     [--device-info <device-info.json>] \
//     [--out lane-result.json]
//
// Always exits 0 — reporting must not mask the runner's own exit.
// Unit tests: scripts/ci/__tests__/e2e-lane-result.test.mjs
// =============================================================================
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Fold journal final records + the plan into the lane result. Pure.
 */
export function buildLaneResult({ journalEntries, plannedFlows, lane, platform, deviceInfo = null, manifestDigest = null, manifestGeneration = null }) {
  const finals = new Map();
  for (const e of journalEntries) {
    if (e.kind === "flow-final") finals.set(e.flow, e);
  }
  const flows = plannedFlows.map((flow) => {
    const rec = finals.get(flow);
    if (!rec) return { flow, status: "missing", classification: "missing" };
    return {
      flow,
      status: rec.status,
      classification: rec.classification ?? null,
      attempts: rec.attempts ?? null,
      durationMs: rec.durationMs ?? null,
      failureMessage: rec.failureMessage ?? null,
    };
  });
  const passed = flows.filter((f) => f.status === "passed").length;
  const failed = flows.filter((f) => f.status === "failed").length;
  const notExecuted = flows.filter((f) => f.status === "not-executed").length;
  const missing = flows.filter((f) => f.status === "missing").length;
  const executed = passed + failed;

  const failureClasses = [];
  if (flows.some((f) => f.status === "failed" && f.classification === "infrastructure")) {
    failureClasses.push("infra_failure");
  }
  if (flows.some((f) => f.status === "failed" && f.classification === "repeated-failure")) {
    failureClasses.push("repeated_failure");
  }
  if (flows.some((f) => f.status === "failed" && f.classification === "product-failure")) {
    failureClasses.push("product_test_failure");
  }
  if (flows.some((f) => f.status === "failed" && f.classification === "state-contamination")) {
    failureClasses.push("state_contamination_failure");
  }
  if (plannedFlows.length === 0 || executed === 0 || notExecuted > 0 || missing > 0) {
    failureClasses.push("test_plan_failure");
  }

  const invariants = {
    plannedEqualsAccounted: plannedFlows.length === executed + notExecuted + missing,
    executedEqualsPassedPlusFailed: true, // by construction — recorded for the reader
    zeroExecuted: executed === 0,
  };

  return {
    laneResultVersion: 1,
    lane,
    platform,
    device: deviceInfo,
    // The exact fixture-manifest generation this lane executed against —
    // recorded so evidence can never be mistaken for another generation's.
    ...(manifestDigest ? { manifestDigest } : {}),
    ...(manifestGeneration ? { manifestGeneration } : {}),
    counts: { planned: plannedFlows.length, executed, passed, failed, notExecuted, missing },
    invariants,
    ok:
      plannedFlows.length > 0 &&
      failed === 0 &&
      notExecuted === 0 &&
      missing === 0 &&
      executed === plannedFlows.length,
    failureClasses,
    flows,
  };
}

/** Journal file → entries (tolerates corrupt lines; they surface as missing flows). */
export function readJournal(path) {
  if (!existsSync(path)) return null;
  const entries = [];
  for (const line of readFileSync(path, "utf8").split("\n")) {
    if (!line.trim()) continue;
    try {
      entries.push(JSON.parse(line));
    } catch {
      /* corrupt line — the cert generator names it; here the flow shows as missing */
    }
  }
  return entries;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const arg = (name, dflt = null) => {
    const i = process.argv.indexOf(`--${name}`);
    return i >= 0 ? process.argv[i + 1] : dflt;
  };
  const plannedFlows = (arg("planned-flows", "") ?? "").split(/[\s,]+/).filter(Boolean);
  const lane = arg("lane", "unknown");
  const platform = arg("platform", "unknown");
  const journalPath = arg("journal", "");
  const deviceInfoPath = arg("device-info", "");
  const out = arg("out", "");
  // Ambient from the manifest-adoption step (MANIFEST_DIGEST/MANIFEST_GENERATION
  // in GITHUB_ENV) unless passed explicitly.
  const manifestDigest = arg("manifest-digest", process.env.MANIFEST_DIGEST ?? null) || null;
  const manifestGeneration = arg("manifest-generation", process.env.MANIFEST_GENERATION ?? null) || null;

  let deviceInfo = null;
  if (deviceInfoPath && existsSync(deviceInfoPath)) {
    try {
      deviceInfo = JSON.parse(readFileSync(deviceInfoPath, "utf8"));
    } catch {
      deviceInfo = { unparseable: deviceInfoPath };
    }
  }

  const journalEntries = journalPath ? readJournal(journalPath) : null;
  const result =
    journalEntries === null
      ? {
          laneResultVersion: 1,
          lane,
          platform,
          device: deviceInfo,
          ...(manifestDigest ? { manifestDigest } : {}),
          ...(manifestGeneration ? { manifestGeneration } : {}),
          counts: { planned: plannedFlows.length, executed: 0, passed: 0, failed: 0, notExecuted: 0, missing: plannedFlows.length },
          invariants: { plannedEqualsAccounted: true, executedEqualsPassedPlusFailed: true, zeroExecuted: true },
          ok: false,
          failureClasses: ["infra_failure", "test_plan_failure"],
          reason: "no journal — the per-flow runner never executed (provisioning or install died first)",
          flows: plannedFlows.map((flow) => ({ flow, status: "missing", classification: "missing" })),
        }
      : buildLaneResult({ journalEntries, plannedFlows, lane, platform, deviceInfo, manifestDigest, manifestGeneration });

  const rendered = `${JSON.stringify(result, null, 2)}\n`;
  if (out) writeFileSync(out, rendered);
  else process.stdout.write(rendered);
  const classes = result.failureClasses.length ? result.failureClasses.join(",") : "none";
  console.error(
    `lane-result: lane=${lane} ok=${result.ok} classes=${classes} counts=${JSON.stringify(result.counts)}`,
  );
}
