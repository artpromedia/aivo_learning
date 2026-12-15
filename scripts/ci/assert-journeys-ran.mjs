#!/usr/bin/env node
/**
 * Gate: a staging certification run must PROVE its journeys, not merely exit 0.
 *
 * Playwright reports a skipped test as a non-failure, so a run in which every
 * journey self-skipped — because E2E_BASE_URL or the staging credentials were
 * never provisioned — exits 0 exactly like a run in which they all passed. The
 * certify job then stamps `staging-certified-<sha>`, and deploy-production's
 * promotion check only verifies that marker exists and the digests match. Net:
 * a release could be promoted having proved nothing.
 *
 * This asserts, from the JSON reporter output, that:
 *   1. the report exists and parses (an absent or malformed report is a red
 *      gate — the run produced no evidence);
 *   2. no test was skipped (a serial group whose beforeAll failed reports its
 *      remaining tests as skipped — those are journeys that did NOT run, never
 *      acceptable optional skips);
 *   3. at least MIN_JOURNEYS tests actually ran (so a spec silently dropped
 *      from the matcher is red, not invisible);
 *   4. nothing failed or timed out — and every journey that did not pass
 *      cleanly is reported with its per-attempt outcomes and first error line
 *      (sanitized: no ANSI, no URL query strings), so a fixture timeout, a red
 *      assertion and a missing prerequisite read as the different failure
 *      classes they are. A journey that passed only on retry still passes,
 *      but is named in the output and recorded as flaky in the summary;
 *   5. with --expect <manifest> --lane <name>: EVERY enumerated journey id
 *      (`<spec basename>::<title>`) is present in the report and passed —
 *      deleting or renaming a required spec cannot be hidden by adding
 *      unrelated tests, and the manifest's `minimum` floor is enforced too;
 *   6. a journey that skipped itself because a fixture alias it needs failed
 *      to converge is reported under THAT ALIAS and its refusal, as a counted
 *      dependent, never as a failure of its own. Deploy — Staging 1292 to
 *      1297 lost five Focus journeys to `lesson.servable`, and the log listed
 *      ten Focus lines under one alias line: a lesson supply failure read as
 *      a Focus failure. The verdict is the same either way: the lane is red.
 *
 * Usage:
 *   node scripts/ci/assert-journeys-ran.mjs <results.json> [--min N]
 *        [--expect e2e/fixtures/staging-journeys.expected.json --lane core]
 *        [--fixture-diagnostics <file.json>] [--fixture-manifest <file.json>]
 *        [--summary-out <file.json>] [--allow-skips [--waiver operator|policy|none]] [--collected]
 *
 * --fixture-manifest is optional and only ever adds text: the controller's
 * diagnostics bound each alias detail to 200 characters, which cuts the
 * `last refusal:` off a `lesson.servable` line; the manifest carries the line
 * whole. Neither file can turn a failing lane into a passing one.
 *
 * --summary-out always writes the lane summary (expected / passed / failed /
 * skipped / not-run / missing ids, plus the raw status histogram) BEFORE the
 * verdict is decided, so a failing lane still leaves machine-readable evidence.
 *
 * --collected (LOAD-TIME guard, no target needed): the report is the output of
 * `playwright test --list --reporter=json` — the same spec load Playwright
 * performs before a run, in the same JSON shape, with no results. Deploy —
 * Staging #927's fixture project collected ZERO tests because a
 * `test.use({ trace })` sat inside a describe group: a load error, not a type
 * error, invisible to every gate before the staging run itself. In this mode
 * statuses are not judged (nothing ran); the verdict is: no runner errors,
 * every enumerated journey id present, the floor met. Wired into e2e.yml so a
 * spec that cannot load fails the PR, never the release gate.
 */
import fs from "node:fs";
import path from "node:path";
import { executionIdentity, playwrightCases } from "./journey-execution.mjs";

const args = process.argv.slice(2);
const positional = args.filter((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
const file = positional[0];
const flag = (name) => {
  const i = args.indexOf(name);
  return i !== -1 ? args[i + 1] : undefined;
};
const MIN_ARG = flag("--min");
let MIN = MIN_ARG !== undefined ? Number(MIN_ARG) : Number(process.env.MIN_JOURNEYS ?? 0);
const EXPECT_FILE = flag("--expect") ?? process.env.JOURNEY_EXPECT_FILE;
const LANE = flag("--lane") ?? process.env.JOURNEY_LANE;
const SUMMARY_OUT = flag("--summary-out") ?? process.env.JOURNEY_SUMMARY_OUT;
// PARTIAL-MATRIX WAIVER MODE (--allow-skips / ALLOW_SKIPS=1): credential-gated
// journeys may self-skip, but ONLY under the recorded operator waiver lane in
// deploy-staging.yml — the caller that sets this also reports clerk_waived=true,
// so certify mints the DISTINCT with-waiver marker production refuses by
// default. Skips are still enumerated loudly, failures are still fatal, and
// the minimum now counts journeys that actually RAN (a fully self-skipped run
// stays red). Never set this on the full-certification path, and never
// combine it with --expect (required lanes have no optional journeys).
const ALLOW_SKIPS = args.includes("--allow-skips") || process.env.ALLOW_SKIPS === "1";
// WHO allowed the skips, stated by the caller rather than inferred from
// ALLOW_SKIPS: the full-certification Clerk branch also passes --allow-skips
// to its exchange lane, whose only skips are test.fixme DEFERRED rows, and the
// log used to call those an "operator waiver ... on missing credentials" when
// no waiver was in effect. operator | policy | none; absent = "unrecorded".
// Wording and recorded fields only: this never changes pass or fail.
const WAIVER_VALUES = new Set(["operator", "policy", "none"]);
const WAIVER_ARG = flag("--waiver") ?? process.env.JOURNEY_WAIVER;
// LOAD-TIME MODE (--collected): the report comes from `--list`, so every test
// is unrun by construction and its status carries no verdict. Presence,
// runner errors and the floor are judged; pass/skip/fail are not.
const COLLECTED = args.includes("--collected");
const STRICT = args.includes("--strict-execution");
// The runner's own exit status (the workflow captures it instead of letting
// `set -e` abort before this assertion — run 38675319380 lost its Clerk lane
// summary that way). A nonzero exit with no failing case means the run was
// interrupted or crashed, which must never read as a pass.
const RUNNER_EXIT_ARG = flag("--runner-exit");
const RUNNER_EXIT = RUNNER_EXIT_ARG === undefined ? null : Number(RUNNER_EXIT_ARG);
const FIXTURE_DIAGNOSTICS_FILE = flag("--fixture-diagnostics") ?? process.env.JOURNEY_FIXTURE_DIAGNOSTICS;
// The fixture manifest the converge wrote (the file the journeys themselves
// read through JOURNEY_FIXTURE_MANIFEST). Optional: text only, never a verdict.
const FIXTURE_MANIFEST_FILE = flag("--fixture-manifest") ?? process.env.JOURNEY_FIXTURE_MANIFEST;

function readFixtureDiagnostics(diagFile) {
  if (!diagFile || !fs.existsSync(diagFile)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(diagFile, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * The controller's primary failure, reduced to what a lane summary reports.
 * The refusal codes were already sanitized by the controller; they explain
 * the failure and never change the verdict.
 */
function fixturePrimaryFailure(diag) {
  const pf = diag?.primaryFailure ?? null;
  if (!pf) return null;
  return {
    alias: pf.alias ?? null,
    safeReasonCode: pf.safeReasonCode ?? null,
    requestId: pf.requestId ?? null,
    failedGates: Array.isArray(pf.failedGates) ? pf.failedGates : [],
    detail: pf.detail ?? null,
    refusal: pf.refusal && typeof pf.refusal === "object" ? pf.refusal : null,
    prepareAttempts: Number.isInteger(pf.prepareAttempts) ? pf.prepareAttempts : null,
    hint: typeof pf.hint === "string" ? pf.hint : null,
  };
}

/**
 * alias → what the controller said about it, for every alias the diagnostics
 * report as FAILED. A journey is tied to a prerequisite only through this
 * map: an alias the controller verified, or did not report, classifies
 * nothing.
 */
function failedFixtureAliases(diag) {
  const out = new Map();
  if (!diag) return out;
  const put = (entry) => {
    if (!entry || typeof entry.alias !== "string" || !entry.alias || out.has(entry.alias)) return;
    out.set(entry.alias, {
      safeReasonCode: typeof entry.safeReasonCode === "string" && entry.safeReasonCode ? entry.safeReasonCode : "unknown",
      detail: typeof entry.detail === "string" && entry.detail.trim() ? entry.detail : null,
    });
  };
  for (const entry of Array.isArray(diag.selectedAliases) ? diag.selectedAliases : []) {
    if (entry?.status === "failed") put(entry);
  }
  put(diag.primaryFailure);
  return out;
}

/** alias → the controller's full failure line, from the fixture manifest; empty when the file is absent or unreadable. */
function manifestFailureDetails(manifestFile) {
  const out = new Map();
  if (!manifestFile || !fs.existsSync(manifestFile)) return out;
  try {
    const parsed = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
    for (const entry of Array.isArray(parsed?.entries) ? parsed.entries : []) {
      const detail = entry?.verification?.detail;
      if (typeof entry?.alias === "string" && entry.verification?.status === "failed" && typeof detail === "string" && detail.trim()) {
        out.set(entry.alias, detail);
      }
    }
  } catch {
    // An unreadable manifest only costs the longer refusal text.
  }
  return out;
}

/**
 * Mutable leases the converge was REFUSED, from the controller's manifest
 * (`lease.mutable[]`, status "refused"). A refused lease makes the controller
 * release every other lease and change nothing, so each alias that needed one
 * then fails as "blocked": the lease and its holder are the cause, and the
 * aliases are behind it. Text only, like every other read of the manifest.
 *
 * The controller writes "refused" for a second thing too: a lease this run
 * HAD taken and could not give back after the refusal (its release came back
 * contended or with a store error). That lease was not refused by anyone, and
 * it may still be held, so it is returned apart, as `unreleased`.
 */
const UNRELEASED_DETAIL = /^could not release after a partial acquisition\b/;

function leaseRefusals(manifestFile) {
  const none = { refused: [], unreleased: [] };
  if (!manifestFile || !fs.existsSync(manifestFile)) return none;
  try {
    const parsed = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
    const seen = new Set();
    const refused = [];
    const unreleased = [];
    for (const lease of Array.isArray(parsed?.lease?.mutable) ? parsed.lease.mutable : []) {
      if (lease?.status !== "refused" || typeof lease.resource !== "string") continue;
      const detail = typeof lease.detail === "string" ? lease.detail.replace(/\s+/g, " ").trim().slice(0, 300) : "";
      const own = UNRELEASED_DETAIL.test(detail);
      const key = `${own ? "own" : "held-elsewhere"}:${lease.resource}`;
      if (seen.has(key)) continue;
      seen.add(key);
      (own ? unreleased : refused).push({ resource: lease.resource, detail });
    }
    return { refused, unreleased };
  } catch {
    return none;
  }
}

/**
 * The refused-lease reason line, or null when the converge was refused no
 * lease. It says the other leases were released only when the manifest
 * records no failed release.
 */
function refusedLeaseReason({ refused, unreleased }, diag, pf) {
  if (refused.length === 0 && unreleased.length === 0) return null;
  const list = (leases) => leases.map((l) => (l.detail ? `${l.resource} (${l.detail})` : l.resource)).join("; ");
  const failedCount = Number.isFinite(diag?.failedAliasCount) ? diag.failedAliasCount : null;
  const notReleased = `could NOT release ${unreleased.length} lease(s) it had taken: ${list(unreleased)}. Each may stay held until it expires`;
  if (refused.length === 0) {
    return (
      `FIXTURE LEASE CLEANUP FAILED: the converge changed nothing and ${notReleased}` +
      (failedCount ? `; ${failedCount} alias(es) failed, the first of them ${pf?.alias ?? "unknown"}` : "")
    );
  }
  return (
    `FIXTURE LEASE REFUSED: ${list(refused)}. ` +
    (unreleased.length === 0 ? `The converge released its other leases and changed nothing` : `The converge changed nothing and ${notReleased}`) +
    (failedCount ? `; ${failedCount} alias(es) failed behind the refusal, the first of them ${pf?.alias ?? "unknown"}` : "")
  );
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!file) {
  fail("FAIL: usage: assert-journeys-ran.mjs <results.json> [--min N] [--expect <manifest> --lane <name>] [--summary-out <file>] [--fixture-diagnostics <file>] [--fixture-manifest <file>] [--allow-skips [--waiver operator|policy|none]] [--collected]");
}
if (EXPECT_FILE && ALLOW_SKIPS) {
  fail("FAIL: --expect enumerates REQUIRED journeys; it cannot be combined with --allow-skips.");
}
if (COLLECTED && ALLOW_SKIPS) {
  fail("FAIL: --collected judges what LOADS, not what ran; it cannot be combined with --allow-skips.");
}
if (WAIVER_ARG !== undefined && !WAIVER_VALUES.has(WAIVER_ARG)) {
  fail(`FAIL: --waiver must be one of ${[...WAIVER_VALUES].join(", ")} (got "${WAIVER_ARG}").`);
}
const WAIVER = WAIVER_ARG ?? "unrecorded";

/** Load the expected-journey manifest for one lane (or null when not requested). */
function loadExpectations() {
  if (!EXPECT_FILE) return null;
  if (!LANE) fail("FAIL: --expect requires --lane <name> (which lane of the manifest to enforce).");
  if (!fs.existsSync(EXPECT_FILE)) fail(`FAIL: expected-journey manifest not found at ${path.resolve(EXPECT_FILE)}.`);
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(EXPECT_FILE, "utf8"));
  } catch (err) {
    fail(`FAIL: could not parse expected-journey manifest ${EXPECT_FILE}: ${err.message}`);
  }
  const lane = manifest?.lanes?.[LANE];
  if (!lane || !Array.isArray(lane.journeys) || lane.journeys.length === 0) {
    fail(`FAIL: expected-journey manifest has no non-empty lane "${LANE}".`);
  }
  const ids = lane.journeys.map(String);
  if (new Set(ids).size !== ids.length) fail(`FAIL: lane "${LANE}" lists duplicate journey ids.`);
  const minimum = Number(lane.minimum ?? 0);
  if (minimum > 0 && ids.length < minimum) {
    fail(`FAIL: lane "${LANE}" enumerates ${ids.length} journeys but declares minimum ${minimum} — the floor may only move up.`);
  }
  const matchBy = lane.matchBy ?? "title";
  if (!["title", "journey-key"].includes(matchBy)) fail(`FAIL: lane "${LANE}" has unknown matchBy "${matchBy}".`);
  return { ids, minimum, project: lane.project ?? null, matchBy };
}
const expectations = loadExpectations();
if (expectations && expectations.minimum > MIN) MIN = expectations.minimum;

/** Summary skeleton — written even when the verdict is a failure. */
const summary = {
  execution: executionIdentity(file),
  lane: LANE ?? null,
  report: path.resolve(file),
  project: expectations?.project ?? null,
  mode: COLLECTED ? "collected" : "ran",
  expected: expectations?.ids.length ?? null,
  minimum: MIN,
  total: 0,
  passed: 0,
  failed: 0,
  skipped: 0,
  notRun: 0,
  missing: 0,
  passedIds: [],
  failedIds: [],
  skippedIds: [],
  missingIds: [],
  unexpectedIds: [],
  // Journeys that passed only on retry: counted as passed, never hidden.
  flaky: 0,
  flakyIds: [],
  // Tests with at least one timed-out attempt (a fixture or journey that never
  // reached its assertions — a different failure class from a red assertion).
  timedOut: 0,
  // id → { attempts: [...per-attempt status], firstError } for every journey
  // that failed or needed a retry, so the evidence record carries the cause.
  details: {},
  statusHistogram: {},
  verdict: "unknown",
  executionStatus: "unknown",
  runnerExit: RUNNER_EXIT,
  matchBy: expectations?.matchBy ?? "title",
  deferredIds: [],
  // The waiver the caller says was in effect (operator | policy | none |
  // unrecorded), and the skipped ids that were NOT deferred test.fixme rows.
  waiver: WAIVER,
  nonDeferredSkippedIds: [],
  blockedBeforePlaywright: false,
  blockedReason: null,
  // True whenever the fixture diagnostics say the converge did not reach
  // ready, whether or not Playwright then ran.
  fixtureConvergeFailed: false,
  fixtureFailureReason: null,
  // Leases the converge was refused (resource, the holder's line). Text only.
  refusedLeases: [],
  // Leases the converge had taken and could not release after a refusal.
  unreleasedLeases: [],
  primaryFailure: null,
  // One entry per failed fixture alias that journeys skipped for: the alias,
  // its refusal and the ids that did not run because of it. Those ids stay in
  // skippedIds too; this says why, it does not excuse them.
  prerequisiteFailures: [],
  problems: [],
};

function writeSummary() {
  if (!SUMMARY_OUT) return;
  try {
    fs.mkdirSync(path.dirname(path.resolve(SUMMARY_OUT)), { recursive: true });
    fs.writeFileSync(SUMMARY_OUT, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  } catch (err) {
    console.error(`WARN: could not write lane summary to ${SUMMARY_OUT}: ${err.message}`);
  }
}

if (!fs.existsSync(file)) {
  // A missing report is itself a failure: the run did not produce evidence.
  summary.verdict = "no-report";
  summary.executionStatus = "no-report";
  const diag = readFixtureDiagnostics(FIXTURE_DIAGNOSTICS_FILE);
  if (diag && diag.readinessStatus !== "ready") {
    summary.blockedBeforePlaywright = true;
    summary.fixtureConvergeFailed = true;
    const pf = fixturePrimaryFailure(diag);
    summary.primaryFailure = pf;
    summary.fixtureFailureReason = pf
      ? `fixture converge failed on ${pf.alias ?? "unknown"} (${pf.safeReasonCode ?? "unknown"})`
      : "fixture convergence did not reach ready";
    summary.blockedReason = pf
      ? `blocked before Playwright: fixture converge failed on ${pf.alias ?? "unknown"} (${pf.safeReasonCode ?? "unknown"})`
      : "blocked before Playwright: fixture convergence did not reach ready";
    const leases = leaseRefusals(FIXTURE_MANIFEST_FILE);
    summary.refusedLeases = leases.refused;
    summary.unreleasedLeases = leases.unreleased;
    const leaseReason = refusedLeaseReason(leases, diag, pf);
    if (leaseReason) {
      summary.fixtureFailureReason = leaseReason;
      summary.blockedReason = `blocked before Playwright: ${leaseReason}`;
    }
    summary.problems.push(summary.blockedReason);
  }
  summary.problems.push("no Playwright JSON report was produced");
  if (expectations) summary.missingIds = [...expectations.ids];
  summary.missing = summary.missingIds.length;
  writeSummary();
  fail(
    `FAIL: no Playwright JSON report at ${path.resolve(file)} — the journey run produced no evidence.\n` +
      (summary.blockedReason ? `      ${summary.blockedReason}\n` : "") +
      `      A certification lane must not pass on an absent report.`,
  );
}

let report;
try {
  report = JSON.parse(fs.readFileSync(file, "utf8"));
} catch (err) {
  summary.verdict = "malformed-report";
  summary.executionStatus = "malformed-report";
  summary.problems.push(`malformed report: ${err.message}`);
  if (expectations) summary.missingIds = [...expectations.ids];
  summary.missing = summary.missingIds.length;
  writeSummary();
  fail(`FAIL: could not parse ${file}: ${err.message}`);
}
if (!report || typeof report !== "object" || !Array.isArray(report.suites)) {
  summary.verdict = "malformed-report";
  summary.executionStatus = "malformed-report";
  summary.problems.push("report has no suites array");
  writeSummary();
  fail(`FAIL: ${file} is not a Playwright JSON report (no suites array).`);
}

/** Walk suites recursively; Playwright nests suite → spec → test → results. */
const byStatus = new Map();
const skipped = [];
/** One row per skipped test, with the reason the test itself gave (test.skip(condition, reason)). */
const skippedTests = [];
const failed = [];
const flaky = [];
const passedIds = new Set();
const seenIds = new Map(); // id → status
/** id → sanitized per-attempt detail for every journey that did not pass cleanly. */
const detailById = new Map();
let timedOut = 0;
let failedTimedOut = 0;
let total = 0;

const keyTitles = new Map(); // journey-key id → distinct spec titles that claimed it
function journeyId(spec) {
  const specFile = typeof spec.file === "string" ? path.basename(spec.file) : "unknown";
  if (expectations?.matchBy === "journey-key") {
    const key = /^(J\d+)\b/.exec(spec.title)?.[1];
    if (key) {
      const id = `${specFile}::${key}`;
      keyTitles.set(id, new Set([...(keyTitles.get(id) ?? []), spec.title]));
      return id;
    }
  }
  return `${specFile}::${spec.title}`;
}
const deferred = new Set();
const deferredNames = new Set(); // display names of deferred rows, for the log
const resultStatuses = new Map(); // final-attempt result status (timedOut / interrupted live here, not on the test)

// eslint-disable-next-line no-control-regex -- ANSI escape sequences in reporter output
const ANSI = /\u001b\[[0-9;]*[A-Za-z]/g;
const MAX_ERROR_LINE = 240;

/**
 * The first line of a result's error, safe for a job log: no ANSI colour, no
 * URL query string (invitation tokens travel there — the staging invitation
 * specs redact their own diagnostics for exactly that reason), bounded length.
 */
function firstErrorLine(result) {
  const raw = result?.error?.message ?? result?.errors?.[0]?.message ?? "";
  const line = String(raw)
    .replace(ANSI, "")
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l.length > 0);
  if (!line) return null;
  const scrubbed = line.replace(/\?[^\s'")\]]*/g, "?[query redacted]");
  return scrubbed.length > MAX_ERROR_LINE ? `${scrubbed.slice(0, MAX_ERROR_LINE - 1)}…` : scrubbed;
}

/** A controller or spec line made safe for one log line: no ANSI or control characters, no credentials, no URL query string, bounded. */
function safeLine(raw, max) {
  const line = String(raw ?? "")
    .replace(ANSI, "")
    // eslint-disable-next-line no-control-regex -- control characters never belong in a one-line log field
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[redacted-email]")
    .replace(/\b(Bearer|Basic)\s+\S+/gi, "$1 [redacted]")
    .replace(/\beyJ[A-Za-z0-9_-]*(?:\.[A-Za-z0-9_-]*){1,2}/g, "[redacted]")
    .replace(/[A-Za-z0-9+=_-]{40,}/g, "[redacted]")
    .replace(/\?[^\s'")\]]*/g, "?[query redacted]")
    .replace(/\s+/g, " ")
    .trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}

/** The reason a test gave for skipping itself; null when it gave none (a bare test.skip(), a test.fixme row). */
function skipReason(t) {
  const annotation = (t.annotations ?? []).find((a) => a?.type === "skip" && typeof a.description === "string" && a.description.trim());
  return annotation ? annotation.description.trim() : null;
}

/**
 * The fixture alias a skip reason names. The staging specs refuse an alias in
 * one form, `fixture alias "<alias>" is not ...` (e2e/utils/fixture-manifest.ts
 * verifiedEntry; the Focus spec's beforeAll, behind the
 * `lesson prerequisite, not the Focus lock:` prefix of
 * e2e/utils/focus-staging-prerequisites.ts). null when the reason names none.
 */
function prerequisiteAliasOf(reason) {
  return /fixture alias "([^"]+)"/.exec(reason ?? "")?.[1] ?? null;
}

/**
 * `[unexpected: timedOut, timedOut] — Test timeout of 60000ms exceeded while
 * setting up "collaborationInvite".` — the per-attempt outcomes and the first
 * error line, so the log of a red lane names the failure CLASS (a fixture
 * timeout is not a product regression and not a missing prerequisite —
 * Deploy — Staging #1069 needed the report artifact to tell them apart).
 */
function attemptDetail(t, status) {
  const results = Array.isArray(t.results) ? t.results : [];
  const attempts = results.map((r) => r?.status ?? "unknown");
  const firstError = results.map(firstErrorLine).find((l) => l !== null);
  const head = attempts.length > 0 ? `${status}: ${attempts.join(", ")}` : status;
  return { attempts, firstError: firstError ?? null, text: `[${head}]${firstError ? ` — ${firstError}` : ""}` };
}

function visitSuite(suite, trail = []) {
  const here = suite.title ? [...trail, suite.title] : trail;
  for (const spec of suite.specs ?? []) {
    const id = journeyId(spec);
    for (const t of spec.tests ?? []) {
      total += 1;
      if (COLLECTED) {
        // `--list` output: the test exists and loaded; its status is a
        // placeholder ("skipped"), not an outcome. Presence is the evidence.
        byStatus.set("collected", (byStatus.get("collected") ?? 0) + 1);
        seenIds.set(id, "collected");
        continue;
      }
      // `status` is the test's expected-vs-actual outcome across retries.
      const status = t.status ?? t.results?.[t.results.length - 1]?.status ?? "unknown";
      byStatus.set(status, (byStatus.get(status) ?? 0) + 1);
      const last = t.results?.[t.results.length - 1]?.status;
      if (last) resultStatuses.set(last, (resultStatuses.get(last) ?? 0) + 1);
      const name = [...here, spec.title].join(" › ");
      const ok = STRICT
        ? status === "expected" && t.expectedStatus === "passed" &&
          t.results?.length > 0 && t.results.every((r) => r.status === "passed") && !seenIds.has(id)
        : status === "expected" || status === "passed" || status === "flaky";
      const detail = attemptDetail(t, status);
      if (detail.attempts.includes("timedOut")) timedOut += 1;
      if (status === "skipped") {
        // test.fixme() is DEFERRED coverage the spec declares on purpose —
        // not a missing credential and not an operator waiver.
        if ((t.annotations ?? []).some((a) => a?.type === "fixme")) {
          deferred.add(id);
          deferredNames.add(name);
        }
        skipped.push(name);
        skippedTests.push({ name, id, reason: skipReason(t) });
        seenIds.set(id, "skipped");
      } else if (!ok) {
        failed.push(`${name} ${detail.text}`);
        if (detail.attempts.includes("timedOut")) failedTimedOut += 1;
        seenIds.set(id, "failed");
        detailById.set(id, detail);
      } else {
        passedIds.add(id);
        if (!seenIds.has(id) || seenIds.get(id) === "passed") seenIds.set(id, "passed");
        if (status === "flaky") {
          // A pass on retry is still a pass (the CI config retries once on
          // purpose) — but it is evidence of an unreliable journey, and the
          // record must say so rather than absorb it into the green count.
          flaky.push(`${name} ${detail.text}`);
          detailById.set(id, detail);
        }
      }
    }
  }
  for (const child of suite.suites ?? []) visitSuite(child, here);
}
for (const suite of report.suites) visitSuite(suite);

// A test-runner failure (a spec that could not even load, a global-setup
// error) leaves `errors` at the top level with zero tests underneath.
const runnerErrors = Array.isArray(report.errors) ? report.errors : [];

const problems = [];
// The journeys ran although the fixture converge did not reach ready (the
// workflow lets them, so the ones that do not need the failed alias still
// leave evidence). That can never be a pass: a lane certifies a fixture set
// its controller established, whatever the journeys then reported.
const fixtureDiag = readFixtureDiagnostics(FIXTURE_DIAGNOSTICS_FILE);
if (fixtureDiag && fixtureDiag.readinessStatus !== "ready") {
  const pf = fixturePrimaryFailure(fixtureDiag);
  summary.fixtureConvergeFailed = true;
  summary.primaryFailure = pf;
  summary.fixtureFailureReason = pf
    ? `fixture converge failed on ${pf.alias ?? "unknown"} (${pf.safeReasonCode ?? "unknown"})`
    : "fixture convergence did not reach ready";
  // A refused lease is the cause, and the aliases that failed are behind it
  // (staging run 1298 was reported as an invitation alias failing when another
  // run held learner.alpha.focus). The verdict is the same; the name is right.
  const leases = leaseRefusals(FIXTURE_MANIFEST_FILE);
  summary.refusedLeases = leases.refused;
  summary.unreleasedLeases = leases.unreleased;
  summary.fixtureFailureReason = refusedLeaseReason(leases, fixtureDiag, pf) ?? summary.fixtureFailureReason;
  problems.push(
    `${summary.fixtureFailureReason} — the journeys ran against a fixture set that was not fully established, so this lane cannot pass` +
      (pf?.hint ? `\n        · ${pf.hint}` : ""),
  );
}

// ── Journeys that skipped for a FAILED fixture alias ────────────────────────
// A skip is tied to a prerequisite only when both sides say so: the journey's
// own skip reason names the alias, and the controller reports that alias
// failed. Those journeys are dependents of the alias; the alias and its
// refusal are the failure, and are reported as such. Every other skip is
// reported exactly as before. Under --allow-skips nothing is reclassified.
// Either way each skipped journey lands in a problem, so the lane stays red.
const REFUSAL_MAX = 600;
const failedAliases = ALLOW_SKIPS ? new Map() : failedFixtureAliases(fixtureDiag);
const manifestDetails = failedAliases.size > 0 ? manifestFailureDetails(FIXTURE_MANIFEST_FILE) : new Map();
/** alias → { alias, lessonSupply, safeReasonCode, refusal, refusalSource, dependents: [{ name, id, reason }] } */
const prerequisites = new Map();
const otherSkipped = [];
const otherSkippedIds = new Set();
for (const s of skippedTests) {
  const alias = prerequisiteAliasOf(s.reason);
  const failure = alias ? failedAliases.get(alias) : undefined;
  if (!failure) {
    otherSkipped.push(s.name);
    otherSkippedIds.add(s.id);
    continue;
  }
  if (!prerequisites.has(alias)) {
    const full = manifestDetails.get(alias) ?? null;
    prerequisites.set(alias, {
      alias,
      // lesson.* aliases are the fixture learner's supply of reviewed lessons.
      lessonSupply: alias.startsWith("lesson."),
      safeReasonCode: failure.safeReasonCode,
      refusal: safeLine(full ?? failure.detail ?? "", REFUSAL_MAX) || "the controller recorded no detail for this alias",
      refusalSource: full ? "manifest" : failure.detail ? "diagnostics" : "none",
      dependents: [],
    });
  }
  prerequisites.get(alias).dependents.push(s);
}
const prerequisiteIds = new Set([...prerequisites.values()].flatMap((g) => g.dependents.map((d) => d.id)));
for (const g of prerequisites.values()) {
  const bySpec = new Map();
  for (const d of g.dependents) {
    const spec = d.id.split("::")[0];
    bySpec.set(spec, (bySpec.get(spec) ?? 0) + 1);
  }
  const reasons = [...new Set(g.dependents.map((d) => safeLine(d.reason, MAX_ERROR_LINE)))];
  problems.push(
    `${g.lessonSupply ? "LESSON SUPPLY PREREQUISITE" : "FIXTURE PREREQUISITE"} FAILED: fixture alias ${g.alias} did not converge (${g.safeReasonCode}). ` +
      `${g.dependents.length} journey(s) did not run because of it; they are its dependents, not the failure.\n` +
      `        · refusal: ${g.refusal}\n` +
      `        · dependents that did not run: ${[...bySpec].map(([spec, n]) => `${spec} (${n})`).join(", ")}\n` +
      reasons.map((r) => `        · their stated reason: ${r}`).join("\n"),
  );
}
summary.prerequisiteFailures = [...prerequisites.values()].map((g) => ({
  alias: g.alias,
  class: g.lessonSupply ? "lesson-supply" : "fixture",
  safeReasonCode: g.safeReasonCode,
  refusal: g.refusal,
  refusalSource: g.refusalSource,
  dependentIds: [...new Set(g.dependents.map((d) => d.id))].sort(),
}));

for (const [id, titles] of keyTitles) {
  if (titles.size > 1) problems.push(`journey key ${id} is claimed by ${titles.size} tests (${[...titles].join(" | ")}) — keys must be unique`);
}
if (RUNNER_EXIT !== null && RUNNER_EXIT !== 0 && failed.length === 0) {
  problems.push(`the test runner exited ${RUNNER_EXIT} without a failing journey in the report (interrupted, timed out or crashed) — the report is incomplete`);
}
if (total === 0) {
  problems.push("the report contains ZERO tests — an empty suite proves nothing");
}
if (runnerErrors.length > 0) {
  problems.push(
    `${runnerErrors.length} test-runner error(s) were reported (a spec failed to load or global setup failed):\n` +
      runnerErrors.map((e) => `        · ${String(e?.message ?? e).split("\n")[0]}`).join("\n"),
  );
}
if (otherSkipped.length > 0 && !ALLOW_SKIPS) {
  problems.push(
    `${otherSkipped.length} journey(s) were SKIPPED — a missing prerequisite is a red gate, not a pass:\n` +
      otherSkipped.map((s) => `        · ${s}`).join("\n"),
  );
}
if (failed.length > 0) {
  problems.push(`${failed.length} journey(s) did not pass:\n` + failed.map((s) => `        · ${s}`).join("\n"));
}
const ran = total - skipped.length;
if (MIN > 0 && (ALLOW_SKIPS ? ran : total) < MIN) {
  problems.push(
    `only ${ALLOW_SKIPS ? ran : total} journey(s) ran, expected at least ${MIN}. A spec dropped from the ` +
      `project matcher disappears silently otherwise — raise the floor when adding specs, never lower it.`,
  );
}

if (expectations) {
  const missing = expectations.ids.filter((id) => !seenIds.has(id));
  const notPassed = COLLECTED
    ? [] // nothing ran; presence is the whole verdict in this mode
    : expectations.ids
        .filter((id) => seenIds.has(id) && seenIds.get(id) !== "passed")
        // Already reported, under the alias they waited for.
        .filter((id) => !(seenIds.get(id) === "skipped" && prerequisiteIds.has(id) && !otherSkippedIds.has(id)));
  const unexpected = [...seenIds.keys()].filter((id) => !expectations.ids.includes(id));
  summary.missingIds = missing;
  summary.missing = missing.length;
  summary.unexpectedIds = unexpected;
  if (missing.length > 0) {
    problems.push(
      `${missing.length} REQUIRED journey id(s) are MISSING from the report (deleted, renamed, or never collected):\n` +
        missing.map((s) => `        · ${s}`).join("\n"),
    );
  }
  if (notPassed.length > 0) {
    problems.push(
      `${notPassed.length} REQUIRED journey id(s) ran but did not pass:\n` +
        notPassed.map((s) => `        · ${s} ${detailById.get(s)?.text ?? `[${seenIds.get(s)}]`}`).join("\n"),
    );
  }
  if (unexpected.length > 0) {
    // Not fatal: an added spec is welcome — but it must be enrolled so the
    // floor moves up with it. Surfaced loudly so it is never silent.
    console.log(`NOTE: ${unexpected.length} journey id(s) in the report are not enumerated in lane "${LANE}" — enrol them:\n` +
      unexpected.map((s) => `        · ${s}`).join("\n"));
  }
}

summary.total = total;
summary.cases = COLLECTED ? [] : playwrightCases(report);
summary.passed = passedIds.size;
summary.failed = failed.length;
summary.skipped = skipped.length;
summary.notRun = skipped.length;
summary.flaky = flaky.length;
summary.timedOut = timedOut;
summary.passedIds = [...passedIds].sort();
summary.failedIds = [...seenIds].filter(([, s]) => s === "failed").map(([id]) => id).sort();
summary.skippedIds = [...seenIds].filter(([, s]) => s === "skipped").map(([id]) => id).sort();
summary.flakyIds = [...detailById].filter(([id]) => passedIds.has(id)).map(([id]) => id).sort();
summary.details = Object.fromEntries(
  [...detailById].sort(([a], [b]) => a.localeCompare(b)).map(([id, d]) => [id, { attempts: d.attempts, firstError: d.firstError }]),
);
summary.statusHistogram = Object.fromEntries([...byStatus].sort());
summary.deferredIds = [...deferred].sort();
summary.nonDeferredSkippedIds = summary.skippedIds.filter((id) => !deferred.has(id));
summary.executionStatus = COLLECTED
  ? "collected"
  : (resultStatuses.get("interrupted") ?? 0) > 0
    ? "interrupted"
    : (resultStatuses.get("timedOut") ?? 0) > 0 && failed.length === (resultStatuses.get("timedOut") ?? 0)
      ? "timed-out"
      : failed.length > 0
        ? "test-failure"
        : runnerErrors.length > 0 || (RUNNER_EXIT !== null && RUNNER_EXIT !== 0)
          ? "runner-error"
          : total === 0
            ? "empty"
            : "completed";
summary.problems = problems.map((p) => p.split("\n")[0]);
summary.verdict = problems.length > 0 ? "fail" : COLLECTED ? "collected" : ALLOW_SKIPS && skipped.length > 0 ? "partial" : "pass";
writeSummary();

/**
 * Remediation that matches what actually went wrong. One generic "provision
 * the missing prerequisite" line sent Deploy — Staging #1069's readers looking
 * for a credential when seven fixture setups had TIMED OUT; a skip, a timeout,
 * a red assertion, a missing spec and a runner error are five different
 * next actions. A failed fixture alias is a sixth: the thing to fix is what
 * its refusal names, and running the job again fixes nothing.
 */
function remediation() {
  const lines = [];
  if (runnerErrors.length > 0) lines.push("a spec failed to load or global setup failed: fix the spec/setup error above (see e2e.yml's --collected guard).");
  for (const g of prerequisites.values()) {
    lines.push(
      `${g.alias} is a failed prerequisite, not a journey failure: fix what its refusal names (` +
        (g.lessonSupply
          ? "the lesson supply for the fixture learner: its reserve of reviewed lessons, and the generation and review that fill it"
          : "the fixture controller's converge of that alias, or the staging state it reads") +
        `). Its ${g.dependents.length} dependent journey(s) need no change.`,
    );
  }
  if (otherSkipped.length > 0 && !ALLOW_SKIPS) lines.push("skipped journeys name an unprovisioned prerequisite: provision it (credentials, fixture token, manifest). A run is not repeated to turn it green; the next candidate's run proves them.");
  if (failedTimedOut > 0) {
    lines.push(
      "timed-out journeys never reached their assertions: read the failing tests' attachments in the lane's Playwright report " +
        "(page-diagnostics, network-summary, fixture-controller-*) for the fixture or request that stalled before suspecting the product.",
    );
  }
  if (failed.length > failedTimedOut) {
    lines.push("failed journeys are red assertions against the deployed build: open the lane's Playwright report for the step and attachments.");
  }
  if (summary.missing > 0) lines.push("missing required ids: a spec was deleted, renamed or not collected — restore it, or enrol the rename deliberately in e2e/fixtures/staging-journeys.expected.json.");
  if (MIN > 0 && (ALLOW_SKIPS ? ran : total) < MIN && lines.length === 0) lines.push("the coverage floor was not met: a spec dropped out of the project matcher — restore it; never lower the floor.");
  return lines;
}

if (problems.length > 0) {
  console.error(COLLECTED ? "FAIL: staging journey lane does not LOAD completely\n" : "FAIL: staging journey evidence is incomplete\n");
  for (const p of problems) console.error(`  - ${p}`);
  if (COLLECTED) {
    console.error(
      "\n  A spec that cannot load collects ZERO journeys on the release gate. Fix the spec;\n" +
        "  do not relax this gate to get green.",
    );
  } else {
    console.error("\n  This release is NOT certified. Next action by failure class:");
    for (const line of remediation()) console.error(`    · ${line}`);
    console.error("  Do not relax this gate to get green.");
  }
  process.exit(1);
}

if (COLLECTED) {
  console.log(
    `OK (collected): ${total} staging journey(s) load` +
      (MIN > 0 ? ` (minimum ${MIN})` : "") +
      (expectations ? `; all ${expectations.ids.length} required "${LANE}" journeys present` : "") +
      " — nothing ran, nothing is proven beyond loading.",
  );
} else if (ALLOW_SKIPS && skipped.length > 0) {
  const deferredSkips = skipped.filter((s) => deferredNames.has(s));
  const otherSkips = skipped.filter((s) => !deferredNames.has(s));
  const waiverLabel = {
    operator: "operator waiver",
    policy: "staging policy waiver",
    none: "no waiver in effect",
    unrecorded: "waiver not recorded by the caller",
  }[WAIVER];
  const counts = [
    otherSkips.length > 0 ? `${otherSkips.length} skipped` : null,
    deferredSkips.length > 0 ? `${deferredSkips.length} deferred (test.fixme)` : null,
  ].filter(Boolean).join(", ");
  console.log(
    `OK (PARTIAL — ${waiverLabel}): ${ran} staging journey(s) ran, ${counts}, 0 failed` +
      (MIN > 0 ? ` (minimum ${MIN} ran).` : "."),
  );
  if (otherSkips.length > 0) {
    console.log(
      WAIVER === "operator" || WAIVER === "policy"
        ? "  Skipped under the waiver (credential-gated) — this evidence is INCOMPLETE by design:"
        : "  Skipped WITHOUT a recorded waiver and not deferred — read each skip reason in the report:",
    );
    for (const s of otherSkips) console.log(`    · ${s}`);
  }
  if (deferredSkips.length > 0) {
    console.log("  Deferred by the spec (test.fixme): not provable on a live lane; each names the hermetic suite that proves it:");
    for (const s of deferredSkips) console.log(`    · ${s}`);
  }
} else {
  console.log(
    `OK: ${total} staging journey(s) ran, 0 skipped, 0 failed` +
      (MIN > 0 ? ` (minimum ${MIN}).` : ".") +
      (expectations ? ` All ${expectations.ids.length} required "${LANE}" journeys present and passed.` : ""),
  );
}
if (flaky.length > 0) {
  console.log(`NOTE: ${flaky.length} journey(s) passed only on retry — counted as passed, recorded as flaky in the lane summary:`);
  for (const s of flaky) console.log(`    · ${s}`);
}
for (const [status, n] of [...byStatus].sort()) console.log(`  - ${status}: ${n}`);
