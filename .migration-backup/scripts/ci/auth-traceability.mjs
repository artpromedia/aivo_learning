import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { executionIdentity, playwrightCases } from "./journey-execution.mjs";

const digest = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

export function loadExecution(summaryFile, reportFile, expected, kind) {
  try {
    const summary = JSON.parse(fs.readFileSync(summaryFile, "utf8"));
    const identity = summary.execution;
    if (!/^[0-9a-f]{40}$/.test(expected.candidateSha ?? "") ||
        identity?.candidateSha !== expected.candidateSha || identity.checkoutSha !== expected.candidateSha ||
        !/^\d+$/.test(expected.runId ?? "") || !/^[1-9]\d*$/.test(expected.attempt ?? "") ||
        identity.runId !== expected.runId || identity.attempt !== expected.attempt ||
        identity.workflowRef !== expected.workflowRef ||
        !String(identity.workflowRef).includes("/.github/workflows/deploy-staging.yml@") ||
        !Number.isFinite(Date.parse(identity.observedAt)) || identity.reportSha256 !== digest(reportFile)) {
      return { problem: "execution identity or report digest mismatch" };
    }
    const report = JSON.parse(fs.readFileSync(reportFile, "utf8"));
    if (kind === "HERMETIC") {
      if (report.success !== true || report.numFailedTests !== 0 || report.numFailedTestSuites !== 0 ||
          !Array.isArray(report.testResults)) return { problem: "hermetic runner did not pass" };
      const cases = report.testResults.flatMap((suite) => (suite.assertionResults ?? []).map((test) => ({
        file: String(suite.name).replaceAll("\\", "/"), title: test.title, passed: test.status === "passed",
      })));
      return { identity, cases, reportFile: path.basename(reportFile) };
    }
    if (!Array.isArray(report.suites) || report.errors?.length || summary.mode !== "ran") {
      return { problem: "live report missing, collected-only or runner failed" };
    }
    return { identity, cases: playwrightCases(report), reportFile: path.basename(reportFile) };
  } catch { return { problem: "execution record or report unavailable" }; }
}

export function evaluateAuthTraceability(manifest, sources) {
  if (!Array.isArray(manifest?.requirements) || manifest.requirements.length === 0) {
    return { schema: "aivo.auth-traceability/v1", rows: [], satisfied: 0, blocked: 1,
      verdict: "HOLD", problem: "required auth registry unavailable or empty" };
  }
  const rows = manifest.requirements.map((requirement) => {
    const records = requirement.evidence.map((owner) => {
      const source = sources[owner.lane];
      const tests = owner.tests.map((title) => {
        const matches = source?.cases?.filter((c) =>
          (c.file === owner.file || c.file.endsWith(`/${owner.file}`)) && c.title === title) ?? [];
        return { title, status: matches.length === 1 && matches[0].passed ? "passed" : "not-proven" };
      });
      const passed = Boolean(source?.identity) && !source.problem && tests.length > 0 && tests.every((t) => t.status === "passed");
      return { evidenceClass: owner.evidenceClass, lane: owner.lane, owningTest: owner.file,
        tests, status: passed ? "verified" : "BLOCKED", execution: passed ? source.identity : null,
        report: passed ? source.reportFile : null, problem: source?.problem ?? (passed ? null : "named test missing, skipped, red, flaky or duplicated") };
    });
    const verified = records.length > 0 && records.every((r) => r.status === "verified");
    return { requirement: requirement.id, row: requirement.row, evidenceClass: requirement.evidenceClass,
      status: verified ? "verified" : "BLOCKED", launchStatus: verified && !requirement.deploymentGap ? "SATISFIED" : "HOLD",
      deploymentGap: requirement.deploymentGap ?? null, records };
  });
  return { schema: "aivo.auth-traceability/v1", rows, satisfied: rows.filter((r) => r.launchStatus === "SATISFIED").length,
    blocked: rows.filter((r) => r.launchStatus === "HOLD").length,
    verdict: rows.every((r) => r.launchStatus === "SATISFIED") ? "pass" : "HOLD" };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, report, out] = process.argv.slice(2);
  if (command !== "--record-hermetic" || !report || !out) throw new Error("usage: auth-traceability.mjs --record-hermetic <vitest.json> <execution.json>");
  fs.writeFileSync(out, `${JSON.stringify({ execution: executionIdentity(report) }, null, 2)}\n`);
}
