#!/usr/bin/env node
/**
 * scripts/ci/check-onboarding-discovery-certification.mjs
 *   pnpm onboarding-discovery:certification             release gate
 *   pnpm onboarding-discovery:certification:structure   consistency gate (CI)
 *
 * FAIL-CLOSED gate for the onboarding and discovery release ledger,
 * docs/release/onboarding-discovery-certification.json.
 *
 * The ledger has two lists:
 *
 *   lanes  one entry per executed (or owed) test lane: the exact command, the
 *          commit and schema it ran at, and its executed / passed / failed /
 *          skipped counts.
 *   paths  one entry per role x entry x platform x policy, with the
 *          checkpoints it covers and the lanes that prove it.
 *
 * Rules enforced here (there is no waiver and no partial credit):
 *
 *   - A lane is `passed` only with a 40-hex commit, executed > 0,
 *     passed === executed, failed === 0, and executed >= its floor. A
 *     `certifying` lane must also have skipped === 0. A lane with skips can be
 *     recorded as `regression` evidence and cannot certify a path.
 *   - A lane that is `failed` or `not_run` must name its blocker, owner and
 *     recovery.
 *   - A path is `certified` only when every lane it cites exists, passed, is
 *     certifying, and has the proof class its platform demands: a real-service
 *     API lane cannot certify a browser path, a browser lane cannot certify a
 *     device path, and nothing but a staging lane certifies a staging path.
 *   - A path that depends on a Maestro flow still sitting in
 *     apps/mobile/.maestro/pending-fixture/ cannot be certified.
 *   - A path that is `open` must name its blocker, owner and recovery.
 *   - release.verdict must equal the computed verdict: `certified` only when
 *     every path is certified; otherwise `open`.
 *
 * Exit codes: 0 ledger consistent and (release mode) certified; 1 ledger
 * inconsistent; 2 ledger consistent but the release is open (release mode).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const LEDGER_PATH = "docs/release/onboarding-discovery-certification.json";
export const LEDGER_VERSION = "onboarding-discovery-certification/v1";

export const PROOF_CLASSES = ["source", "unit", "real_service_api", "browser", "device", "staging"];
/** The proof class a path on each platform needs before it is certified. */
export const PLATFORM_PROOF = {
  api: "real_service_api",
  web: "browser",
  android: "device",
  ios: "device",
  staging: "staging",
};
const LANE_STATUSES = ["passed", "failed", "not_run"];
const LANE_ROLES = ["certifying", "regression"];
const PATH_STATUSES = ["certified", "open"];
const HEX40 = /^[0-9a-f]{40}$/;

const text = (v) => typeof v === "string" && v.trim().length > 0;
const count = (v) => Number.isInteger(v) && v >= 0;

/**
 * Evaluate a parsed ledger. `fileExists(relPath)` answers for the repository
 * the ledger describes (injected so the rules are testable without a tree).
 */
export function evaluateLedger(ledger, { fileExists }) {
  const failures = [];
  const fail = (code, message) => failures.push({ code, message });

  if (ledger?.ledgerVersion !== LEDGER_VERSION) fail("ledger.version", `ledgerVersion must be ${LEDGER_VERSION}`);
  const lanes = Array.isArray(ledger?.lanes) ? ledger.lanes : [];
  const paths = Array.isArray(ledger?.paths) ? ledger.paths : [];
  if (lanes.length === 0) fail("ledger.no-lanes", "the ledger lists no lanes");
  if (paths.length === 0) fail("ledger.no-paths", "the ledger lists no paths");

  const laneById = new Map();
  for (const lane of lanes) {
    const id = lane?.id;
    if (!text(id)) {
      fail("lane.id", "a lane has no id");
      continue;
    }
    if (laneById.has(id)) fail("lane.duplicate", `lane ${id} is listed twice`);
    laneById.set(id, lane);
    if (!PROOF_CLASSES.includes(lane.proofClass)) fail("lane.proof-class", `lane ${id}: unknown proofClass ${lane.proofClass}`);
    if (!LANE_ROLES.includes(lane.role)) fail("lane.role", `lane ${id}: role must be one of ${LANE_ROLES.join(", ")}`);
    if (!LANE_STATUSES.includes(lane.status)) fail("lane.status", `lane ${id}: unknown status ${lane.status}`);
    if (!text(lane.command)) fail("lane.command", `lane ${id}: the exact command is missing`);

    if (lane.status === "passed") {
      if (!HEX40.test(String(lane.sha ?? ""))) fail("lane.sha", `lane ${id}: a passed lane names the 40-hex commit it ran at`);
      if (!text(lane.schema)) fail("lane.schema", `lane ${id}: a passed lane names the schema it ran at`);
      for (const k of ["executed", "passed", "failed", "skipped"]) {
        if (!count(lane[k])) fail("lane.counts", `lane ${id}: ${k} must be a non-negative integer`);
      }
      if (count(lane.executed) && lane.executed === 0) fail("lane.empty", `lane ${id}: a lane that executed nothing did not pass`);
      if (lane.failed !== 0) fail("lane.failed-cases", `lane ${id}: a passed lane has failed === 0`);
      if (lane.passed !== lane.executed) fail("lane.count-mismatch", `lane ${id}: passed must equal executed`);
      if (lane.role === "certifying" && lane.skipped !== 0) {
        fail("lane.skips", `lane ${id}: a certifying lane has skipped === 0 (record a lane with skips as regression evidence)`);
      }
      if (lane.floor !== undefined && !(count(lane.floor) && lane.executed >= lane.floor)) {
        fail("lane.floor", `lane ${id}: executed ${lane.executed} is below its floor ${lane.floor}`);
      }
    } else if (LANE_STATUSES.includes(lane.status)) {
      for (const k of ["blocker", "owner", "recovery"]) {
        if (!text(lane[k])) fail("lane.unexplained", `lane ${id} is ${lane.status} and names no ${k}`);
      }
    }
  }

  const pathIds = new Set();
  const open = [];
  for (const p of paths) {
    const id = p?.id;
    if (!text(id)) {
      fail("path.id", "a path has no id");
      continue;
    }
    if (pathIds.has(id)) fail("path.duplicate", `path ${id} is listed twice`);
    pathIds.add(id);
    for (const k of ["role", "entry", "policy"]) if (!text(p[k])) fail("path.dimension", `path ${id}: ${k} is missing`);
    const needed = PLATFORM_PROOF[p.platform];
    if (!needed) fail("path.platform", `path ${id}: unknown platform ${p.platform}`);
    if (!Array.isArray(p.checkpoints) || p.checkpoints.length === 0 || !p.checkpoints.every(text)) {
      fail("path.checkpoints", `path ${id}: lists no checkpoints`);
    }
    if (!PATH_STATUSES.includes(p.status)) fail("path.status", `path ${id}: unknown status ${p.status}`);
    const cited = Array.isArray(p.lanes) ? p.lanes : [];
    for (const laneId of [...cited, ...(Array.isArray(p.supportingLanes) ? p.supportingLanes : [])]) {
      if (!laneById.has(laneId)) fail("path.unknown-lane", `path ${id}: cites lane ${laneId}, which the ledger does not list`);
    }
    const pendingFlows = (Array.isArray(p.pendingFixtureFlows) ? p.pendingFixtureFlows : []).filter((f) => fileExists(f));

    if (p.status === "certified") {
      if (cited.length === 0) fail("path.unproven", `path ${id}: certified with no lane`);
      for (const laneId of cited) {
        const lane = laneById.get(laneId);
        if (!lane) continue;
        if (lane.status !== "passed") fail("path.lane-not-passed", `path ${id}: lane ${laneId} is ${lane.status}`);
        if (lane.role !== "certifying") fail("path.lane-not-certifying", `path ${id}: lane ${laneId} is regression evidence only`);
        if (needed && lane.proofClass !== needed) {
          fail("path.proof-class", `path ${id}: platform ${p.platform} needs ${needed} proof; lane ${laneId} is ${lane.proofClass}`);
        }
      }
      if (pendingFlows.length > 0) {
        fail("path.pending-fixture", `path ${id}: ${pendingFlows.join(", ")} is still a pending-fixture flow, so the path is open`);
      }
      if (p.blocker != null) fail("path.certified-with-blocker", `path ${id}: a certified path names no blocker`);
    } else if (p.status === "open") {
      open.push(id);
      for (const k of ["blocker", "owner", "recovery"]) {
        if (!text(p[k])) fail("path.unexplained", `path ${id} is open and names no ${k}`);
      }
    }
  }

  const verdict = open.length === 0 && paths.length > 0 ? "certified" : "open";
  if (ledger?.release?.verdict !== verdict) {
    fail("release.verdict", `release.verdict is ${ledger?.release?.verdict}; the paths compute to ${verdict}`);
  }
  return { failures, open, verdict, lanes: lanes.length, paths: paths.length };
}

function main(argv) {
  const structureOnly = argv.includes("--structure");
  const fileArg = argv.find((a) => !a.startsWith("--"));
  const file = path.resolve(REPO_ROOT, fileArg ?? LEDGER_PATH);
  let ledger;
  try {
    ledger = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (err) {
    console.error(`::error title=onboarding-discovery certification::cannot read ${path.relative(REPO_ROOT, file)}: ${err.message}`);
    return 1;
  }
  const result = evaluateLedger(ledger, { fileExists: (rel) => fs.existsSync(path.resolve(REPO_ROOT, rel)) });
  for (const f of result.failures) console.error(`::error title=onboarding-discovery certification (${f.code})::${f.message}`);
  if (result.failures.length > 0) return 1;
  const certified = result.paths - result.open.length;
  console.log(
    `[onboarding-discovery] ledger consistent: ${result.lanes} lanes, ${result.paths} paths (${certified} certified, ${result.open.length} open); release ${result.verdict}`,
  );
  if (result.open.length > 0) console.log(`[onboarding-discovery] open paths: ${result.open.join(", ")}`);
  if (structureOnly) return 0;
  return result.verdict === "certified" ? 0 : 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exit(main(process.argv.slice(2)));
}
