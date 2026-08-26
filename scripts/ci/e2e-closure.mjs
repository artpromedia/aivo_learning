#!/usr/bin/env node
// =============================================================================
// e2e-closure.mjs — the same-SHA E2E closure aggregator
// (AIVO-DR-0021-C · Prompt 5).
// -----------------------------------------------------------------------------
// Aggregates the collected per-check results for ONE exact commit and renders a
// single verdict: READY or NOT_READY — nothing in between. Every NOT_READY
// carries the full blocking list with owner / evidence / repro /
// requiredRepair / requiredRerun / exitCriterion, so the verdict is
// actionable, not just red.
//
// Inputs (flags):
//   --sha <40hex>              REQUIRED — the exact commit under closure.
//   --results <dir>            REQUIRED — directory of collected result JSON
//                              files (one per check; *.json). Expected shape:
//                                {
//                                  "checkId":          "android-e2e",       // check-run name (see REQUIRED_CHECKS)
//                                  "sha":              "<40 hex>",          // commit the check actually ran against
//                                  "status":           "passed" | "failed" | "skipped"
//                                                    | "cancelled" | "infrastructure_cancelled",
//                                  "workflowRunId":    "32345557656",
//                                  "jobId":            "91234567890",
//                                  "evidenceArtifact": "android-e2e-evidence-<sha>", // uploaded artifact name — REQUIRED
//                                  "assertionCount":   137,                 // executed assertions/flows; 0 on a passed
//                                                                           // device suite means the platform resolved
//                                                                           // to ZERO flows and is a red closure
//                                  "fixtureRevision":  "r2026-08-20.1",     // required-state.yaml revision the fixtures
//                                                                           // satisfied (device/web e2e suites)
//                                  "lease":            "android-32345557656-1" // fixture lease namespace, or null
//                                }
//   --branch-protection <file> JSON readback of the LIVE ruleset
//                              (gh api repos/{owner}/{repo}/rules/branches/main).
//                              ABSENT → NOT_READY with that named reason.
//   --out-dir <dir>            default release/certification. Emits
//                              e2e-closure.json + e2e-closure.md (human mirror).
//   --repo-root <dir>          default: the repo containing this script (tests
//                              point it at a fixture tree).
//   --today <yyyy-mm-dd>       deterministic debt-expiry evaluation (tests).
//
// REQUIRED_CHECKS mirrors docs/ops/branch-protection.md via the canonical list
// in scripts/ci/check-branch-protection.mjs (one source in code — change the
// doc and that list together).
//
// Exit: 0 READY · 1 NOT_READY · 2 usage/input error.
// =============================================================================

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  REQUIRED_CHECKS,
  REQUIRED_CONTEXTS,
  verifyBranchProtection,
} from "./check-branch-protection.mjs";
import {
  loadManifest,
  collectDebts,
  readRequiredStateRevision,
  MANIFEST_RELPATH,
} from "./journey-manifest-lib.mjs";

// Both generations of device-lane contexts: the legacy monolithic job names
// and the sharded lanes' stable certification fan-ins (Prompt 4 WS7 —
// android-e2e-cert / ios-e2e-cert are what PROMOTE_WHEN_GREEN now names).
const DEVICE_SUITE_CHECKS = new Set(["android-e2e", "ios-e2e", "android-e2e-cert", "ios-e2e-cert"]);
const FIXTURE_BOUND_CHECKS = new Set(["android-e2e", "ios-e2e", "android-e2e-cert", "ios-e2e-cert", "api-e2e"]);
const VALID_STATUSES = new Set(["passed", "failed", "skipped", "cancelled", "infrastructure_cancelled"]);

function ownerFor(checkId) {
  if (DEVICE_SUITE_CHECKS.has(checkId) || checkId === "api-e2e") return "e2e-platform";
  if (["security-gate", "gitleaks", "scan"].includes(checkId)) return "security";
  return "release-engineering";
}

/** Build the closure verdict. Pure — no process.exit, no I/O beyond what the caller loaded. */
export function aggregateClosure({ sha, results, fixtureRevision, debts, branchProtection, todayIso }) {
  const blocking = [];
  const byCheckId = new Map();

  const block = (item) => blocking.push(item);

  for (const r of results) {
    if (byCheckId.has(r.checkId)) {
      block({
        id: `duplicate-result:${r.checkId}`,
        checkId: r.checkId,
        reason: `two result files claim checkId ${r.checkId} — the collection step is ambiguous`,
        owner: "release-engineering",
        evidence: `${r.file} and ${byCheckId.get(r.checkId).file}`,
        repro: `ls <results-dir> and diff the two files claiming ${r.checkId}`,
        requiredRepair: "fix the collector so exactly one result file is written per check per SHA",
        requiredRerun: "re-collect results for this SHA",
        exitCriterion: `exactly one ${r.checkId} result present`,
      });
      continue;
    }
    byCheckId.set(r.checkId, r);
  }

  // ── every result must be about THIS sha, uncancelled, well-formed ─────────
  for (const r of byCheckId.values()) {
    if (!VALID_STATUSES.has(r.status)) {
      block({
        id: `invalid-status:${r.checkId}`,
        checkId: r.checkId,
        reason: `result ${r.file} carries unknown status "${r.status}"`,
        owner: "release-engineering",
        evidence: r.file,
        repro: `cat ${r.file}`,
        requiredRepair: "fix the collector to emit passed|failed|skipped|cancelled|infrastructure_cancelled",
        requiredRerun: "re-collect this check's result",
        exitCriterion: "status is a member of the closed vocabulary",
      });
    }
    if (r.sha !== sha) {
      block({
        id: `foreign-sha:${r.checkId}`,
        checkId: r.checkId,
        reason: `result for ${r.checkId} was produced against ${r.sha ?? "<missing sha>"}, not ${sha} — same-SHA closure forbids mixing commits`,
        owner: ownerFor(r.checkId),
        evidence: `${r.file} (workflowRunId ${r.workflowRunId ?? "?"})`,
        repro: `jq .sha ${r.file}`,
        requiredRepair: "none — the evidence is simply not about this commit",
        requiredRerun: `re-run ${r.checkId} against ${sha} and re-collect`,
        exitCriterion: `every result file's sha equals ${sha}`,
      });
    }
    if (r.status === "cancelled" || r.status === "infrastructure_cancelled") {
      block({
        id: `cancelled:${r.checkId}`,
        checkId: r.checkId,
        reason: `${r.checkId} was ${r.status} — a cancelled workflow proves nothing and closes nothing`,
        owner: ownerFor(r.checkId),
        evidence: `${r.file} (workflowRunId ${r.workflowRunId ?? "?"})`,
        repro: `gh run view ${r.workflowRunId ?? "<run-id>"}`,
        requiredRepair: r.status === "infrastructure_cancelled" ? "restore runner capacity / infrastructure" : "none",
        requiredRerun: `re-run ${r.checkId} to completion against ${sha}`,
        exitCriterion: `${r.checkId} result status is passed`,
      });
    }
  }

  // ── required checks: present, not skipped, passed, evidenced, fixture-true ─
  const requiredChecksReport = [];
  for (const context of REQUIRED_CONTEXTS) {
    const r = byCheckId.get(context);
    requiredChecksReport.push({ checkId: context, status: r?.status ?? "missing", evidenceArtifact: r?.evidenceArtifact ?? null });
    if (!r) {
      block({
        id: `missing-check:${context}`,
        checkId: context,
        reason: `required check ${context} has no collected result for ${sha}`,
        owner: ownerFor(context),
        evidence: "none — that is the problem",
        repro: `ls <results-dir> | grep -i ${context.split(" ")[0]}`,
        requiredRepair: "none if the workflow simply has not run",
        requiredRerun: `run the workflow producing ${context} against ${sha} and re-collect`,
        exitCriterion: `a passed ${context} result with evidence is present`,
      });
      continue;
    }
    if (r.status === "skipped") {
      block({
        id: `skipped-check:${context}`,
        checkId: context,
        reason: `required check ${context} was SKIPPED — a skip is a missing proof, not a pass`,
        owner: ownerFor(context),
        evidence: `${r.file} (workflowRunId ${r.workflowRunId ?? "?"})`,
        repro: `gh run view ${r.workflowRunId ?? "<run-id>"} --job ${r.jobId ?? "<job-id>"}`,
        requiredRepair: "provision the prerequisite that caused the skip (path filter, secret, environment)",
        requiredRerun: `re-run ${context} so it executes against ${sha}`,
        exitCriterion: `${context} result status is passed`,
      });
      continue;
    }
    if (r.status === "failed") {
      block({
        id: `failed-check:${context}`,
        checkId: context,
        reason: `required check ${context} FAILED`,
        owner: ownerFor(context),
        evidence: `${r.evidenceArtifact ?? r.file} (workflowRunId ${r.workflowRunId ?? "?"})`,
        repro: `gh run view ${r.workflowRunId ?? "<run-id>"} --job ${r.jobId ?? "<job-id>"} --log`,
        requiredRepair: "fix the failure at its root (no gate relaxation)",
        requiredRerun: `re-run ${context} against ${sha}`,
        exitCriterion: `${context} result status is passed`,
      });
    }
    if (r.status === "passed") {
      if (!r.evidenceArtifact) {
        block({
          id: `no-evidence:${context}`,
          checkId: context,
          reason: `${context} passed but uploaded NO evidence artifact — an unevidenced pass is not closable`,
          owner: ownerFor(context),
          evidence: r.file,
          repro: `gh run view ${r.workflowRunId ?? "<run-id>"} (artifacts tab)`,
          requiredRepair: "fix the workflow's evidence upload step (upload must run on success too)",
          requiredRerun: `re-run ${context} against ${sha} with evidence upload restored`,
          exitCriterion: `${context} result names an uploaded evidenceArtifact`,
        });
      }
      if (DEVICE_SUITE_CHECKS.has(context) && (r.assertionCount ?? 0) === 0) {
        block({
          id: `zero-flows:${context}`,
          checkId: context,
          reason: `${context} passed with assertionCount 0 — the platform resolved to ZERO flows; an empty suite passing is the classic silent-green failure`,
          owner: "e2e-platform",
          evidence: `${r.evidenceArtifact ?? r.file}`,
          repro: `inspect the junit report inside ${r.evidenceArtifact ?? "the evidence artifact"} — it will contain zero testcases`,
          requiredRepair: "fix the tag plan / flow discovery so the suite selects the intended flows",
          requiredRerun: `re-run ${context} against ${sha} and verify assertionCount > 0`,
          exitCriterion: `${context} passes with assertionCount > 0`,
        });
      }
      if (FIXTURE_BOUND_CHECKS.has(context)) {
        if (!r.fixtureRevision) {
          block({
            id: `no-fixture-revision:${context}`,
            checkId: context,
            reason: `${context} result carries no fixtureRevision — cannot prove the fixtures matched required-state.yaml (${fixtureRevision})`,
            owner: "e2e-platform",
            evidence: r.file,
            repro: `jq .fixtureRevision ${r.file}`,
            requiredRepair: "collector must copy fixtureRevision from the journey-fixture manifest",
            requiredRerun: `re-run ${context} with fixture manifest capture enabled`,
            exitCriterion: `fixtureRevision equals ${fixtureRevision}`,
          });
        } else if (r.fixtureRevision !== fixtureRevision) {
          block({
            id: `stale-fixture-revision:${context}`,
            checkId: context,
            reason: `${context} ran against fixture revision ${r.fixtureRevision}, but required-state.yaml is at ${fixtureRevision} — evidence produced against a stale contract is void`,
            owner: "e2e-platform",
            evidence: `${r.file} (lease ${r.lease ?? "?"})`,
            repro: `jq .fixtureRevision ${r.file} && grep '^revision:' e2e/fixtures/required-state.yaml`,
            requiredRepair: "converge staging to the current required-state revision",
            requiredRerun: `re-run ${context} against ${sha} on revision ${fixtureRevision}`,
            exitCriterion: `fixtureRevision equals ${fixtureRevision}`,
          });
        }
      }
    }
  }

  // ── any non-required result that failed is surfaced too (no silent extras) ─
  for (const r of byCheckId.values()) {
    // The device lanes are deferred out of REQUIRED_CONTEXTS until their
    // PROMOTE_WHEN_GREEN promotion, but a collected device result claiming
    // "passed" with ZERO flows is the silent-green failure whether or not
    // the context is required yet — refuse it now, not on promotion day.
    if (
      !REQUIRED_CONTEXTS.includes(r.checkId) &&
      DEVICE_SUITE_CHECKS.has(r.checkId) &&
      r.status === "passed" &&
      (r.assertionCount ?? 0) === 0
    ) {
      block({
        id: `zero-flows:${r.checkId}`,
        checkId: r.checkId,
        reason: `${r.checkId} passed with assertionCount 0 — the platform resolved to ZERO flows; an empty suite passing is the classic silent-green failure`,
        owner: "e2e-platform",
        evidence: `${r.evidenceArtifact ?? r.file}`,
        repro: `inspect the junit report inside ${r.evidenceArtifact ?? "the evidence artifact"} — it will contain zero testcases`,
        requiredRepair: "fix the tag plan / flow discovery so the suite selects the intended flows",
        requiredRerun: `re-run ${r.checkId} against ${sha} and verify assertionCount > 0`,
        exitCriterion: `${r.checkId} passes with assertionCount > 0`,
      });
    }
    if (!REQUIRED_CONTEXTS.includes(r.checkId) && r.status === "failed") {
      block({
        id: `failed-extra:${r.checkId}`,
        checkId: r.checkId,
        reason: `collected (non-required) check ${r.checkId} FAILED — closure does not average away a red signal that was collected`,
        owner: ownerFor(r.checkId),
        evidence: `${r.evidenceArtifact ?? r.file}`,
        repro: `gh run view ${r.workflowRunId ?? "<run-id>"}`,
        requiredRepair: "fix or explicitly remove the check from collection with a recorded decision",
        requiredRerun: `re-run ${r.checkId} against ${sha}`,
        exitCriterion: `${r.checkId} passes or is formally out of scope`,
      });
    }
  }

  // ── accepted coverage debt must be inside its expiry ──────────────────────
  for (const d of debts) {
    if (d.expires && d.expires < todayIso) {
      block({
        id: `expired-debt:${d.journeyId}:${d.platform}`,
        checkId: null,
        reason: `accepted coverage debt EXPIRED ${d.expires} (today ${todayIso}): ${d.journeyId} on ${d.platform} — ${d.reason}`,
        owner: d.owner ?? "e2e-platform",
        evidence: MANIFEST_RELPATH,
        repro: `node scripts/ci/check-journey-manifest.mjs`,
        requiredRepair: "land the executable evidence, or re-negotiate the debt with a new expiry in the same commit as the decision record",
        requiredRerun: "re-run this aggregation after the manifest is green",
        exitCriterion: "no debt in the journey manifest is past its expiry",
      });
    }
  }

  // ── branch protection must be verified from a live readback ───────────────
  if (branchProtection === undefined) {
    block({
      id: "branch-protection-not-verified",
      checkId: null,
      reason: "branch protection NOT VERIFIED — no --branch-protection readback was supplied, so the required checks may not actually be enforced on main",
      owner: "release-engineering",
      evidence: "none — that is the problem",
      repro: "gh api repos/{owner}/{repo}/rules/branches/main > ruleset-readback.json",
      requiredRepair: "none — produce the readback (operator action, see docs/ops/branch-protection.md)",
      requiredRerun: "re-run this aggregation with --branch-protection ruleset-readback.json",
      exitCriterion: "a live readback verifies every required check, PR reviews and the force-push block",
    });
  } else {
    const { ok, missing } = verifyBranchProtection(branchProtection);
    if (!ok) {
      for (const m of missing) {
        block({
          id: `branch-protection:${m.code}`,
          checkId: null,
          reason: `branch governance gap: ${m.message}`,
          owner: "release-engineering",
          evidence: "the supplied ruleset readback",
          repro: "node scripts/ci/check-branch-protection.mjs --file <readback.json>",
          requiredRepair: "apply the ruleset per docs/ops/branch-protection.md (operator action)",
          requiredRerun: "re-read the ruleset and re-run this aggregation",
          exitCriterion: "check-branch-protection.mjs exits 0 on the live readback",
        });
      }
    }
  }

  const verdict = blocking.length === 0 ? "READY" : "NOT_READY";
  return { verdict, blocking, requiredChecksReport };
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function renderMarkdown(report) {
  const lines = [];
  lines.push(`# E2E closure — ${report.sha}`);
  lines.push("");
  lines.push(`- Verdict: **${report.verdict}**`);
  lines.push(`- Generated: ${report.generatedAt}`);
  lines.push(`- Fixture revision (required-state.yaml): \`${report.fixtureRevision}\``);
  lines.push(`- Journey manifest: \`${report.journeyManifestRevision}\` (${report.acceptedDebts.length} accepted debt(s))`);
  lines.push("");
  lines.push("## Required checks");
  lines.push("");
  lines.push("| check | status | evidence artifact |");
  lines.push("| --- | --- | --- |");
  for (const c of report.requiredChecks) {
    lines.push(`| \`${c.checkId}\` | ${c.status} | ${c.evidenceArtifact ?? "—"} |`);
  }
  lines.push("");
  if (report.verdict === "READY") {
    lines.push("All required checks passed against this exact SHA, with evidence, on the current fixture revision; no accepted debt is expired; branch governance verified from a live readback.");
  } else {
    lines.push(`## Blocking items (${report.blocking.length})`);
    lines.push("");
    for (const b of report.blocking) {
      lines.push(`### ${b.id}`);
      lines.push("");
      lines.push(`- **Reason**: ${b.reason}`);
      lines.push(`- **Owner**: ${b.owner}`);
      lines.push(`- **Evidence**: ${b.evidence}`);
      lines.push(`- **Repro**: \`${b.repro}\``);
      lines.push(`- **Required repair**: ${b.requiredRepair}`);
      lines.push(`- **Required rerun**: ${b.requiredRerun}`);
      lines.push(`- **Exit criterion**: ${b.exitCriterion}`);
      lines.push("");
    }
  }
  lines.push("## Accepted coverage debt (journey manifest)");
  lines.push("");
  if (report.acceptedDebts.length === 0) {
    lines.push("None.");
  } else {
    lines.push("| journey | platform | criticality | owner | expires | reason |");
    lines.push("| --- | --- | --- | --- | --- | --- |");
    for (const d of report.acceptedDebts) {
      lines.push(`| ${d.journeyId} | ${d.platform} | ${d.criticality} | ${d.owner} | ${d.expires} | ${d.reason} |`);
    }
  }
  lines.push("");
  return `${lines.join("\n")}\n`;
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function main(argv) {
  const args = argv.slice(2);
  const flag = (name) => {
    const i = args.indexOf(name);
    return i !== -1 ? args[i + 1] : undefined;
  };

  const sha = flag("--sha");
  if (!sha || !/^[0-9a-f]{40}$/.test(sha)) {
    console.error("::error::--sha <40 hex> is required (the exact commit under closure)");
    return 2;
  }
  const resultsDir = flag("--results");
  if (!resultsDir) {
    console.error("::error::--results <dir> is required (directory of collected result JSON files)");
    return 2;
  }
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(flag("--repo-root") ?? path.join(scriptDir, "..", ".."));
  const outDir = path.resolve(flag("--out-dir") ?? path.join(repoRoot, "release", "certification"));
  const todayIso = flag("--today") ?? new Date().toISOString().slice(0, 10);

  // Collected results.
  let results = [];
  if (fs.existsSync(resultsDir)) {
    for (const name of fs.readdirSync(resultsDir).filter((n) => n.endsWith(".json")).sort()) {
      const file = path.join(resultsDir, name);
      try {
        results.push({ ...JSON.parse(fs.readFileSync(file, "utf8")), file: path.relative(process.cwd(), file) });
      } catch (err) {
        console.error(`::error::unparseable result file ${file}: ${err.message}`);
        return 2;
      }
    }
  }

  // Fixture + journey contracts.
  let fixtureRevision;
  let manifest;
  try {
    fixtureRevision = readRequiredStateRevision(repoRoot);
    manifest = loadManifest(path.join(repoRoot, MANIFEST_RELPATH));
  } catch (err) {
    console.error(`::error::cannot load the fixture/journey contracts: ${err.message}`);
    return 2;
  }
  const debts = collectDebts(manifest);

  // Branch-protection readback (optional input; absence is a NOT_READY reason, not a usage error).
  let branchProtection;
  const bpPath = flag("--branch-protection");
  if (bpPath) {
    try {
      branchProtection = JSON.parse(fs.readFileSync(bpPath, "utf8"));
    } catch (err) {
      console.error(`::error::cannot read --branch-protection ${bpPath}: ${err.message}`);
      return 2;
    }
  }

  const { verdict, blocking, requiredChecksReport } = aggregateClosure({
    sha,
    results,
    fixtureRevision,
    debts,
    branchProtection,
    todayIso,
  });

  const report = {
    schemaVersion: 1,
    tool: "scripts/ci/e2e-closure.mjs",
    generatedAt: new Date().toISOString(),
    sha,
    verdict,
    fixtureRevision,
    journeyManifestRevision: manifest.revision,
    requiredChecks: requiredChecksReport,
    collectedResults: results.map(({ file, checkId, status, sha: rSha, workflowRunId, evidenceArtifact, assertionCount, fixtureRevision: fr, lease }) => ({
      file, checkId, status, sha: rSha, workflowRunId, evidenceArtifact, assertionCount, fixtureRevision: fr, lease,
    })),
    acceptedDebts: debts,
    blocking,
  };

  fs.mkdirSync(outDir, { recursive: true });
  const jsonPath = path.join(outDir, "e2e-closure.json");
  const mdPath = path.join(outDir, "e2e-closure.md");
  fs.writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(mdPath, renderMarkdown(report));

  if (verdict === "NOT_READY") {
    for (const b of blocking) console.error(`::error::${b.id}: ${b.reason}`);
    console.error(`\nNOT_READY: ${blocking.length} blocking item(s). Full detail: ${jsonPath} / ${mdPath}`);
    return 1;
  }
  console.log(`READY: all ${REQUIRED_CHECKS.length} required checks closed against ${sha}. Report: ${jsonPath}`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exit(main(process.argv));
}
