import fs from "node:fs";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

export function executionIdentity(reportFile, env = process.env) {
  let checkoutSha = null;
  try { checkoutSha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(); } catch {}
  return {
    candidateSha: env.CANDIDATE_SHA || null,
    checkoutSha,
    workflowRef: env.GITHUB_WORKFLOW_REF || null,
    runId: env.GITHUB_RUN_ID || null,
    attempt: env.GITHUB_RUN_ATTEMPT || null,
    observedAt: new Date().toISOString(),
    reportSha256: fs.existsSync(reportFile) ? crypto.createHash("sha256").update(fs.readFileSync(reportFile)).digest("hex") : null,
  };
}

export function playwrightCases(report) {
  const cases = [];
  function visit(suite) {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        const results = test.results ?? [];
        cases.push({
          file: String(spec.file ?? "").split(/[\\/]/).pop(),
          title: spec.title,
          // Expected failures, list-only reports and a failed retry never prove a requirement.
          passed: test.expectedStatus === "passed" && test.status === "expected" &&
            results.length > 0 && results.every((r) => r.status === "passed"),
        });
      }
    }
    for (const child of suite.suites ?? []) visit(child);
  }
  for (const suite of report.suites ?? []) visit(suite);
  return cases;
}
