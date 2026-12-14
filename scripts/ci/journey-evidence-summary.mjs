#!/usr/bin/env node
/**
 * One final journey-evidence record per Deploy — Staging run.
 *
 * Merges the per-lane summaries that scripts/ci/assert-journeys-ran.mjs wrote
 * (--summary-out) with the candidate identity and the Clerk waiver decision
 * into ONE JSON file + a Markdown block for the job summary, so the release
 * record states, per lane: expected / passed / failed / skipped / not-run /
 * missing journey ids; which SHA was tested against which deployed build;
 * and, when Clerk coverage was waived, the reason and its scope. A lane whose
 * summary file is absent is reported as `not-run` with every expected id
 * missing — never silently omitted.
 *
 * Usage:
 *   node scripts/ci/journey-evidence-summary.mjs \
 *     --lane core=<summary.json> --lane fixture=<summary.json> \
 *     [--lane contract=<summary.json>] [--lane clerk=<summary.json>] \
 *     --expect e2e/fixtures/staging-journeys.expected.json \
 *     --out <journey-evidence-summary.json> [--markdown-out <file.md>]
 *
 * Identity and waiver inputs come from the environment (set by the workflow):
 *   WORKFLOW_SHA, CANDIDATE_SHA, TEST_CHECKOUT_SHA, DEPLOYED_HEALTH_SHA,
 *   RELEASE_IMAGE_DIGESTS (JSON), CLERK_WAIVED (true|false),
 *   CLERK_WAIVER_REASON, CLERK_WAIVER_SCOPE, CLERK_WAIVER_SOURCE.
 *
 * Reporting only: this script never decides the gate (the per-lane asserts
 * do) and always exits 0 once it has written the record, so a failing lane
 * still leaves a complete summary behind.
 */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { loadExecution, evaluateAuthTraceability } from "./auth-traceability.mjs";

const args = process.argv.slice(2);
const lanes = [];
let expectFile = null;
let out = null;
let markdownOut = null;
let authExpect = null;
let hermeticReport = null;
let hermeticExecution = null;
let fixtureDiagnosticsFile = null;
for (let i = 0; i < args.length; i += 1) {
  const a = args[i];
  if (a === "--lane") {
    const [name, file] = String(args[++i] ?? "").split("=");
    if (name && file) lanes.push({ name, file });
  } else if (a === "--expect") expectFile = args[++i];
  else if (a === "--out") out = args[++i];
  else if (a === "--markdown-out") markdownOut = args[++i];
  else if (a === "--auth-expect") authExpect = args[++i];
  else if (a === "--hermetic-report") hermeticReport = args[++i];
  else if (a === "--hermetic-execution") hermeticExecution = args[++i];
  else if (a === "--fixture-diagnostics") fixtureDiagnosticsFile = args[++i];
}
if (!out) {
  console.error("usage: journey-evidence-summary.mjs --lane <name>=<summary.json> ... --out <file> [--expect <manifest>] [--markdown-out <file>]");
  process.exit(2);
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

const manifest = expectFile ? readJson(expectFile) : null;
const fixtureDiagnostics = fixtureDiagnosticsFile && fs.existsSync(fixtureDiagnosticsFile) ? readJson(fixtureDiagnosticsFile) : null;

function laneRecord({ name, file }) {
  const expectedIds = manifest?.lanes?.[name]?.journeys ?? null;
  const summary = fs.existsSync(file) ? readJson(file) : null;
  if (!summary) {
    return {
      lane: name,
      status: "not-run",
      expected: expectedIds?.length ?? null,
      passed: 0,
      failed: 0,
      skipped: 0,
      notRun: expectedIds?.length ?? null,
      missing: expectedIds?.length ?? null,
      missingIds: expectedIds ?? [],
      failedIds: [],
      skippedIds: [],
      executionStatus: fs.existsSync(file) ? "malformed-summary" : "no-summary",
      runnerExit: null,
      deferredIds: [],
      flakyIds: [],
      timedOut: 0,
      details: {},
      blockedBeforePlaywright: false,
      blockedReason: null,
      fixtureConvergeFailed: false,
      fixtureFailureReason: null,
      primaryFailure: null,
      detail: fs.existsSync(file) ? "summary file unreadable" : "no lane summary was produced (lane never ran or died before asserting)",
    };
  }
  return {
    lane: name,
    status: summary.verdict ?? "unknown",
    expected: summary.expected ?? expectedIds?.length ?? null,
    passed: summary.passed ?? 0,
    failed: summary.failed ?? 0,
    skipped: summary.skipped ?? 0,
    notRun: summary.notRun ?? summary.skipped ?? 0,
    missing: summary.missing ?? 0,
    missingIds: summary.missingIds ?? [],
    failedIds: summary.failedIds ?? [],
    skippedIds: summary.skippedIds ?? [],
    flakyIds: summary.flakyIds ?? [],
    timedOut: summary.timedOut ?? 0,
    details: summary.details ?? {},
    // Failed prerequisites the lane's assert tied to skipped journeys (alias,
    // refusal, dependent ids). The ids stay in skippedIds: this names the
    // cause, it does not excuse them.
    prerequisiteFailures: Array.isArray(summary.prerequisiteFailures) ? summary.prerequisiteFailures : [],
    problems: summary.problems ?? [],
    executionStatus: summary.executionStatus ?? "unknown",
    runnerExit: summary.runnerExit ?? null,
    deferredIds: summary.deferredIds ?? [],
    blockedBeforePlaywright: summary.blockedBeforePlaywright === true,
    blockedReason: summary.blockedReason ?? null,
    fixtureConvergeFailed: summary.fixtureConvergeFailed === true,
    fixtureFailureReason: summary.fixtureFailureReason ?? null,
    primaryFailure: summary.primaryFailure ?? null,
    execution: summary.execution ?? null,
    report: summary.report ?? null,
  };
}

const env = process.env;
let releaseImageDigests = null;
if (env.RELEASE_IMAGE_DIGESTS) {
  try {
    releaseImageDigests = JSON.parse(env.RELEASE_IMAGE_DIGESTS);
  } catch {
    releaseImageDigests = { unparsed: env.RELEASE_IMAGE_DIGESTS };
  }
} else if (env.RELEASE_IMAGE_WEB || env.RELEASE_IMAGE_HELP || env.RELEASE_IMAGE_SHOP || env.RELEASE_IMAGE_ADMIN) {
  releaseImageDigests = {
    web: env.RELEASE_IMAGE_WEB || null,
    help: env.RELEASE_IMAGE_HELP || null,
    shop: env.RELEASE_IMAGE_SHOP || null,
    admin: env.RELEASE_IMAGE_ADMIN || null,
  };
}

const record = {
  generatedAt: new Date().toISOString(),
  candidate: {
    workflowSha: env.WORKFLOW_SHA ?? null,
    candidateSha: env.CANDIDATE_SHA ?? null,
    testCheckoutSha: env.TEST_CHECKOUT_SHA ?? null,
    deployedHealthSha: env.DEPLOYED_HEALTH_SHA ?? null,
    releaseImageDigests,
    // Evidence is only evidence for the build it ran against.
    checkoutMatchesCandidate:
      env.TEST_CHECKOUT_SHA && env.CANDIDATE_SHA ? env.TEST_CHECKOUT_SHA === env.CANDIDATE_SHA : null,
  },
  clerk: {
    waived: env.CLERK_WAIVED === "true" ? true : env.CLERK_WAIVED === "false" ? false : null,
    reason: env.CLERK_WAIVER_REASON || null,
    scope: env.CLERK_WAIVER_SCOPE || null,
    source: env.CLERK_WAIVER_SOURCE || null,
    // What was REQUESTED (decided before execution) — never proof it completed.
    requestedMode: env.CLERK_MODE || null,
  },
  lanes: lanes.map(laneRecord),
};
record.requiredLanesPassed = record.lanes
  .filter((l) => ["core", "fixture", "contract"].includes(l.lane))
  .every((l) => l.status === "pass") && ["core", "fixture", "contract"].every((name) => lanes.some((l) => l.name === name));
// requiredLanesPassed covers ONLY the native lanes (historical scope). The
// overall verdict covers EVERY applicable lane: when the full Clerk matrix
// was requested (CLERK_MODE=full / waived=false) its lanes are required too,
// so a failed full-Clerk run can never surface as an overall pass.
record.requiredLanesScope = ["core", "fixture", "contract"];
{
  const full = record.clerk.requestedMode === "full" || record.clerk.waived === false;
  const applicable = [...record.requiredLanesScope, ...(full ? ["clerk-exchange", "clerk"] : [])];
  const accepted = (l) => l.status === "pass" || (l.lane === "clerk-exchange" && l.status === "partial" && l.skippedIds.every((id) => l.deferredIds.includes(id)));
  const failing = applicable.filter((name) => {
    const l = record.lanes.find((x) => x.lane === name);
    return !l || !accepted(l);
  });
  record.overall = {
    applicableLanes: applicable,
    failingLanes: failing,
    verdict: failing.length > 0 ? "fail" : record.clerk.waived === true ? "pass-with-clerk-waiver" : full ? "pass" : "incomplete",
  };
}

if (authExpect) {
  const expected = { candidateSha: env.CANDIDATE_SHA, runId: env.GITHUB_RUN_ID,
    attempt: env.GITHUB_RUN_ATTEMPT, workflowRef: env.GITHUB_WORKFLOW_REF };
  const sources = Object.fromEntries(lanes.map(({ name, file }) => {
    const summary = readJson(file);
    const report = path.join(path.dirname(file), path.basename(summary?.report ?? "absent.json"));
    return [name, loadExecution(file, report, expected, "LIVE")];
  }));
  sources["auth-hermetic"] = loadExecution(hermeticExecution, hermeticReport, expected, "HERMETIC");
  const authManifest = readJson(authExpect);
  record.authTraceability = authManifest?.requirements?.length
    ? evaluateAuthTraceability(authManifest, sources)
    : { schema: "aivo.auth-traceability/v1", verdict: "HOLD", rows: [], problem: "auth requirements unavailable" };
  record.authTraceability.requirementsSha256 = fs.existsSync(authExpect) ? createHash("sha256").update(fs.readFileSync(authExpect)).digest("hex") : null;
  record.launchAuthVerdict = record.authTraceability.verdict === "pass" &&
    record.candidate.checkoutMatchesCandidate === true && env.DEPLOYED_HEALTH_SHA === env.CANDIDATE_SHA &&
    record.clerk.waived === false ? "pass" : "HOLD";
}

if (fixtureDiagnostics) {
  record.fixtureDiagnostics = {
    schemaVersion: fixtureDiagnostics.schemaVersion ?? null,
    readinessStatus: fixtureDiagnostics.readinessStatus ?? null,
    selectedAliasCount: fixtureDiagnostics.selectedAliasCount ?? null,
    verifiedAliasCount: fixtureDiagnostics.verifiedAliasCount ?? null,
    failedAliasCount: fixtureDiagnostics.failedAliasCount ?? null,
    primaryFailure: fixtureDiagnostics.primaryFailure ?? null,
    blockedDependencies: Array.isArray(fixtureDiagnostics.blockedDependencies) ? fixtureDiagnostics.blockedDependencies : [],
  };
}

fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(out, `${JSON.stringify(record, null, 2)}\n`, "utf8");

const md = [];
md.push("### Journey evidence");
md.push("");
md.push(`Overall (every applicable lane: ${record.overall.applicableLanes.join(", ")}): **${record.overall.verdict}**` +
  (record.overall.failingLanes.length ? ` — failing: ${record.overall.failingLanes.join(", ")}` : "") +
  `. Clerk requested mode: ${record.clerk.requestedMode ?? "unknown"}. requiredLanesPassed covers ${record.requiredLanesScope.join("/")} only.`);
md.push("");
md.push(`| lane | status | expected | passed | failed | skipped / not-run | missing |`);
md.push(`|---|---|---:|---:|---:|---:|---:|`);
for (const l of record.lanes) {
  const statusLabel = l.blockedBeforePlaywright
    ? `${l.status} (blocked before Playwright)`
    : l.status;
  md.push(`| ${l.lane} | ${statusLabel} | ${l.expected ?? "—"} | ${l.passed} | ${l.failed} | ${l.notRun ?? l.skipped} | ${l.missing ?? 0} |`);
}
md.push("");
for (const l of record.lanes) {
  // Blocked before Playwright (no report), or the journeys ran although the
  // converge failed: either way the fixture failure is named here.
  const fixtureLine = l.blockedBeforePlaywright && l.blockedReason
    ? l.blockedReason
    : l.fixtureConvergeFailed && l.fixtureFailureReason
      ? `${l.fixtureFailureReason}; the journeys that do not need it still ran`
      : null;
  if (fixtureLine) {
    const reqPart = l.primaryFailure?.requestId ? ` (requestId \`${l.primaryFailure.requestId}\`)` : "";
    md.push(`> **${l.lane}** — ${fixtureLine}${reqPart}`);
    const pf = l.primaryFailure;
    const codeList = (value) => (Array.isArray(value) ? value.filter((v) => typeof v === "string").map((v) => `\`${v}\``).join(", ") : "");
    const gates = codeList(pf?.failedGates);
    const reasons = codeList(pf?.refusal?.reviewFailureReasons);
    const facts = [
      gates && `failed gates: ${gates}`,
      typeof pf?.refusal?.verdictOutcome === "string" && `verdict: ${pf.refusal.verdictOutcome} (${pf.refusal.verdictSource ?? "unknown"})`,
      reasons && `reasons: ${reasons}`,
      typeof pf?.refusal?.verdictId === "string" && `verdict id \`${pf.refusal.verdictId}\``,
      typeof pf?.refusal?.contentSource === "string" && `content: ${pf.refusal.contentSource}`,
      typeof pf?.refusal?.retryable === "boolean" && `retryable: ${pf.refusal.retryable}`,
      Number.isInteger(pf?.prepareAttempts) && pf.prepareAttempts > 1 && `attempts: ${pf.prepareAttempts}`,
    ].filter(Boolean);
    if (facts.length > 0) md.push(`> ${facts.join("; ")}`);
    if (typeof pf?.hint === "string" && pf.hint) md.push(`> What to do: ${pf.hint}`);
    md.push("");
  }
}
if (record.authTraceability) {
  md.push("### Auth requirement traceability (not additional journey counts)");
  md.push("");
  md.push("| requirement | class | named execution | launch | remaining deployed gap |");
  md.push("|---|---|---|---|---|");
  for (const row of record.authTraceability.rows) {
    md.push(`| ${row.requirement} | ${row.evidenceClass} | ${row.status} | ${row.launchStatus} | ${row.deploymentGap ?? "—"} |`);
  }
  md.push("");
  md.push(`Auth launch verdict: **${record.launchAuthVerdict}**. Hermetic passes never imply a deployed fault or human observation.`);
  md.push("");
}
md.push(`Candidate SHA: \`${record.candidate.candidateSha ?? "n/a"}\` · test checkout: \`${record.candidate.testCheckoutSha ?? "n/a"}\` · deployed /api/health: \`${record.candidate.deployedHealthSha ?? "n/a"}\``);
if (record.candidate.checkoutMatchesCandidate === false) {
  md.push("");
  md.push("> **Checkout ≠ candidate** — this evidence does NOT describe the deployed build.");
}
md.push("");
if (record.clerk.waived === true) {
  md.push(`Clerk coverage: **WAIVED** (${record.clerk.source ?? "unspecified source"}; scope: ${record.clerk.scope ?? "unspecified"})`);
  md.push("");
  md.push(`> ${record.clerk.reason ?? "no reason recorded"}`);
} else if (record.clerk.waived === false) {
  md.push("Clerk coverage: executed (full matrix).");
} else {
  md.push("Clerk coverage: decision not recorded.");
}
for (const l of record.lanes) {
  const cause = (id) => {
    const d = l.details?.[id];
    if (!d) return "";
    const attempts = d.attempts?.length ? ` (${d.attempts.join(", ")})` : "";
    return `${attempts}${d.firstError ? ` — ${d.firstError}` : ""}`;
  };
  // A journey that did not run because a prerequisite alias failed is a
  // dependent of that failure, and is listed as one. It still counts as not
  // proven, in the table above and in the verdict.
  const prerequisiteOf = new Map();
  for (const failure of l.prerequisiteFailures ?? []) {
    for (const id of failure.dependentIds ?? []) prerequisiteOf.set(id, failure.alias);
  }
  for (const failure of l.prerequisiteFailures ?? []) {
    const n = (failure.dependentIds ?? []).length;
    md.push("");
    md.push(
      `> **${l.lane}**: prerequisite \`${failure.alias}\` failed` +
        (failure.safeReasonCode ? ` (${failure.safeReasonCode})` : "") +
        `. ${n} journey(s) did not run because of it; they are its dependents, not the failure.` +
        (failure.refusal ? ` Refusal: ${String(failure.refusal).replace(/\s+/g, " ").slice(0, 600)}` : ""),
    );
  }
  const listed = [
    ...l.missingIds.map((id) => `missing: ${id}`),
    ...l.failedIds.map((id) => `failed: ${id}${cause(id)}`),
    ...l.skippedIds.map((id) => `not-run: ${id}${prerequisiteOf.has(id) ? ` (dependent of failed prerequisite ${prerequisiteOf.get(id)})` : ""}`),
  ];
  if (listed.length) {
    md.push("");
    md.push(`<details><summary>${l.lane}: ${listed.length} journey(s) not proven</summary>`);
    md.push("");
    for (const line of listed) md.push(`- ${line}`);
    md.push("");
    md.push("</details>");
  }
  // Passed, but only on retry: part of the record, never part of the green count's silence.
  if (l.flakyIds?.length) {
    md.push("");
    md.push(`<details><summary>${l.lane}: ${l.flakyIds.length} journey(s) passed only on retry (flaky)</summary>`);
    md.push("");
    for (const id of l.flakyIds) md.push(`- flaky: ${id}${cause(id)}`);
    md.push("");
    md.push("</details>");
  }
}
const markdown = `${md.join("\n")}\n`;
if (markdownOut) fs.writeFileSync(markdownOut, markdown, "utf8");
process.stdout.write(markdown);
