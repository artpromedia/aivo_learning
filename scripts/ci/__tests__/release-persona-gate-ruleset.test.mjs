// LJ WS1 (A-11): the release/* ruleset requires the staging persona receipt, and
// every required context is a job the gate workflow really produces.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RELEASE_REQUIRED_CHECKS, auditBypassActors } from "../check-branch-protection.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const ruleset = JSON.parse(fs.readFileSync(path.join(ROOT, ".github/rulesets/release-persona-gate.json"), "utf8"));
const workflow = fs.readFileSync(path.join(ROOT, ".github/workflows/adaptive-persona-release-gate.yml"), "utf8");

const contexts = ruleset.rules
  .filter((r) => r.type === "required_status_checks")
  .flatMap((r) => r.parameters.required_status_checks.map((c) => c.context));

test("the release ruleset targets release/* and requires exactly RELEASE_REQUIRED_CHECKS", () => {
  assert.deepEqual(ruleset.conditions.ref_name.include, ["refs/heads/release/*"]);
  assert.deepEqual([...contexts].sort(), RELEASE_REQUIRED_CHECKS.map((c) => c.context).sort());
  assert.ok(contexts.includes("adaptive-persona-staging-receipt"));
});

test("each required context is a job name in the gate workflow", () => {
  for (const { context } of RELEASE_REQUIRED_CHECKS) {
    assert.match(workflow, new RegExp(`\\n  ${context}:\\n    name: ${context}\\n`), context);
  }
});

test("the receipt job always reports a verdict and reads the staging job of a dispatched run", () => {
  const receipt = workflow.slice(workflow.indexOf("\n  adaptive-persona-staging-receipt:"), workflow.indexOf("\n  ws9-review-agent-calibration:"));
  assert.match(receipt, /needs: \[adaptive-persona-staging-e2e\]/);
  assert.match(receipt, /if: \$\{\{ always\(\) \}\}/, "a skipped required check would read as passing");
  assert.match(receipt, /event: "workflow_dispatch"/);
  assert.match(receipt, /j\.name === job/);
  assert.match(receipt, /actions: read/);
});

test("the receipt is enforced on push and pull request only once the repo variable is set", () => {
  const receipt = workflow.slice(workflow.indexOf("\n  adaptive-persona-staging-receipt:"), workflow.indexOf("\n  ws9-review-agent-calibration:"));
  assert.match(receipt, /RECEIPT_ENFORCED: \$\{\{ vars\.AIVO_REQUIRE_STAGING_PERSONA_RECEIPT == '1' \}\}/);
  // The opt-out sits after the dispatch branch, so a dispatched run still fails on a red staging job.
  assert.ok(receipt.indexOf('context.eventName === "workflow_dispatch"') < receipt.indexOf('process.env.RECEIPT_ENFORCED !== "true"'));
});

test("the release ruleset keeps bypass restricted to admins", () => {
  assert.deepEqual(auditBypassActors(ruleset).violations, []);
});
