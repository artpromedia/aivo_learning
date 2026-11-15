// =============================================================================
// check-branch-protection.test.mjs
// -----------------------------------------------------------------------------
// Offline regression tests for scripts/ci/check-branch-protection.mjs — the
// branch-governance validator whose REQUIRED_CHECKS list is the machine mirror
// of docs/ops/branch-protection.md (AIVO-DR-0021-C Prompt 5).
//
// Proves: a complete effective-rules readback passes; a readback missing a
// required context / the PR-review rule / the force-push block fails LISTING
// the gap; the rulesets LIST shape (no rules array) is rejected as unusable
// proof; --print-expected emits the canonical JSON the closure aggregator
// consumes; and the doc + script agree on every context string.
//
// Run: node --test scripts/__tests__/check-branch-protection.test.mjs
// =============================================================================

import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

import { REQUIRED_CONTEXTS } from "../ci/check-branch-protection.mjs";
import { loadWorkflows } from "../ci/check-reusable-workflow-permissions.mjs";
import { evaluate } from "../ci/__tests__/github-expression.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const CHECKER = path.join(REPO_ROOT, "scripts", "ci", "check-branch-protection.mjs");
const DOC = path.join(REPO_ROOT, "docs", "ops", "branch-protection.md");
const WORKFLOWS = loadWorkflows(path.join(REPO_ROOT, ".github", "workflows"));

test("required Mobile validation runs on every PR to main without path filters", () => {
  const mobile = WORKFLOWS["mobile.yml"];
  const triggers = mobile.on ?? mobile.true;
  assert.deepEqual(triggers.pull_request, { branches: ["main"] });
  assert.ok(mobile.jobs.validate);
  assert.equal(mobile.jobs.validate.if, undefined);
  assert.equal(mobile.jobs.validate["continue-on-error"], undefined);
});

test("the required migration context always comes from the full reusable cycle", () => {
  const caller = WORKFLOWS["ci.yml"].jobs["migration-cycle"];
  assert.equal(caller.uses, "./.github/workflows/migrations.yml");
  assert.equal(caller.if, undefined);
  assert.equal(caller.needs, undefined);
  assert.equal(caller["continue-on-error"], undefined);
  const cycle = WORKFLOWS["migrations.yml"].jobs["migration-cycle"];
  // Inside a called workflow `github.event_name` is the CALLER's event, so a
  // hand-dispatched CI run reaches migrations.yml as `workflow_dispatch`; the
  // empty operator `environment` input is what tells it apart from an
  // operator's dispatch of migrations.yml (see the comment on the job).
  assert.equal(cycle.if, "github.event_name != 'workflow_dispatch' || inputs.environment == ''");
  assert.equal(cycle["continue-on-error"], undefined);
  const runsFor = (event_name, inputs = {}) => evaluate(cycle.if, { github: { event_name }, inputs });
  for (const event of ["pull_request", "push", "merge_group", "schedule"]) {
    assert.equal(runsFor(event), true, `the required context runs on ${event}`);
  }
  assert.equal(runsFor("workflow_dispatch"), true, "a hand-dispatched CI run (workflow_call, no operator inputs) still runs the full cycle");
  for (const environment of ["staging", "production"]) {
    for (const action of ["status", "migrate"]) {
      assert.equal(runsFor("workflow_dispatch", { environment, action }), false, `an operator ${environment} ${action} dispatch skips the cycle`);
    }
  }
});

test("cross-platform status rejects missing PR Mobile runs but permits path-filtered pushes", async () => {
  const script = WORKFLOWS["ci.yml"].jobs["cross-platform-status"].steps[0].with.script;
  for (const eventName of ["pull_request", "push"]) {
    const failures = [];
    const notices = [];
    await runInNewContext(`(async () => { ${script} })()`, {
      context: {
        eventName,
        sha: "merge-sha",
        repo: { owner: "test", repo: "repo" },
        payload: { pull_request: { head: { sha: "head-sha" } } },
      },
      github: {
        rest: { actions: { listWorkflowRuns: async () => ({ data: { workflow_runs: [] } }) } },
      },
      core: {
        setFailed: (message) => failures.push(message),
        notice: (message) => notices.push(message),
      },
    });
    assert.equal(failures.length, eventName === "pull_request" ? 1 : 0);
    assert.equal(notices.length, eventName === "push" ? 1 : 0);
    if (eventName === "pull_request") assert.match(failures[0], /head-sha/);
  }
});

const SCRATCH = fs.mkdtempSync(path.join(os.tmpdir(), "branch-protection-"));
after(() => {
  try {
    fs.rmSync(SCRATCH, { recursive: true, force: true });
  } catch {
    /* best effort */
  }
});

let caseNo = 0;
function run(inputJson, extraArgs = []) {
  const file = path.join(SCRATCH, `case-${caseNo++}.json`);
  fs.writeFileSync(file, JSON.stringify(inputJson, null, 2));
  const res = spawnSync("node", [CHECKER, "--file", file, ...extraArgs], { encoding: "utf8" });
  return { code: res.status, out: `${res.stdout}${res.stderr}` };
}

function completeRules() {
  return [
    { type: "deletion" },
    { type: "non_fast_forward" },
    { type: "pull_request", parameters: { required_approving_review_count: 1, dismiss_stale_reviews_on_push: true } },
    {
      type: "required_status_checks",
      parameters: {
        strict_required_status_checks_policy: true,
        required_status_checks: REQUIRED_CONTEXTS.map((context) => ({ context })),
      },
    },
  ];
}

test("a complete effective-rules readback passes (exit 0)", () => {
  const { code, out } = run(completeRules());
  assert.equal(code, 0, out);
  assert.match(out, /OK: all 10 required status checks/);
});

test("a single-ruleset-object shape (GET /rulesets/<id>) also passes", () => {
  const { code, out } = run({ id: 42, name: "main-governance", rules: completeRules() });
  assert.equal(code, 0, out);
});

test("a missing required context fails listing exactly that context", () => {
  // Probe with a context DERIVED from the canonical list, so this test can
  // never rot the way it did when `android-e2e` was demoted out of
  // REQUIRED_CHECKS and the hardcoded probe kept naming it: the fixture no
  // longer contained the deleted context, nothing was missing, and the
  // "detects a gap" test silently stopped detecting anything.
  const probe = REQUIRED_CONTEXTS[REQUIRED_CONTEXTS.length - 1];
  const survivor = REQUIRED_CONTEXTS[0];
  const rules = completeRules();
  const scRule = rules.find((r) => r.type === "required_status_checks");
  scRule.parameters.required_status_checks = scRule.parameters.required_status_checks.filter(
    (c) => c.context !== probe,
  );
  const { code, out } = run(rules);
  assert.equal(code, 1, out);
  assert.match(out, new RegExp(`required status check not enforced on main: "${probe}"`));
  // Nothing else is falsely reported missing.
  assert.ok(
    !out.includes(`"${survivor}"`),
    `context "${survivor}" was falsely reported missing:\n${out}`,
  );
});

test("a missing pull_request rule fails", () => {
  const rules = completeRules().filter((r) => r.type !== "pull_request");
  const { code, out } = run(rules);
  assert.equal(code, 1, out);
  assert.match(out, /no pull_request rule/);
});

test("zero required approving reviews fails", () => {
  const rules = completeRules();
  rules.find((r) => r.type === "pull_request").parameters.required_approving_review_count = 0;
  const { code, out } = run(rules);
  assert.equal(code, 1, out);
  assert.match(out, /requires 0 approving review/);
});

test("a missing non_fast_forward rule (force pushes possible) fails", () => {
  const rules = completeRules().filter((r) => r.type !== "non_fast_forward");
  const { code, out } = run(rules);
  assert.equal(code, 1, out);
  assert.match(out, /force pushes to main are not blocked/);
});

test("the rulesets LIST shape (rules omitted by the API) is rejected as proof", () => {
  const { code, out } = run([{ id: 42, name: "main-governance", enforcement: "active" }]);
  assert.equal(code, 1, out);
  assert.match(out, /readback contains no rules/);
});

test("--print-expected dumps the canonical machine contract", () => {
  const res = spawnSync("node", [CHECKER, "--print-expected"], { encoding: "utf8" });
  assert.equal(res.status, 0, res.stderr);
  const expected = JSON.parse(res.stdout);
  assert.equal(expected.branch, "main");
  assert.equal(expected.requiredChecks.length, 10);
  assert.deepEqual(
    expected.requiredChecks.map((c) => c.context),
    REQUIRED_CONTEXTS,
  );
  assert.equal(expected.pullRequest.requiredApprovingReviewCount, 1);
  assert.equal(expected.blockForcePushes, true);
});

test("doc, script and the APPLIED ruleset file agree on every context (three-way parity)", () => {
  // The doc no longer inlines the ruleset JSON — the operator applies the
  // committed .github/rulesets/main-branch-protection.json via `--input`, and
  // the old assertion (a JSON blob inside the markdown) went permanently red
  // the day that move happened. The applied DOCUMENT is the artifact that
  // must carry every context; the doc must still NAME each one.
  const doc = fs.readFileSync(DOC, "utf8");
  const applied = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, ".github", "rulesets", "main-branch-protection.json"), "utf8"),
  );
  const appliedContexts = applied.rules
    .filter((r) => r.type === "required_status_checks")
    .flatMap((r) => r.parameters.required_status_checks.map((c) => c.context));
  for (const context of REQUIRED_CONTEXTS) {
    assert.ok(doc.includes(`\`${context}\``), `doc is missing required context \`${context}\``);
    assert.ok(
      appliedContexts.includes(context),
      `.github/rulesets/main-branch-protection.json is missing required context "${context}" — ` +
        "the applied ruleset would enforce less than the verified contract",
    );
  }
  // …and the applied file must not require anything the contract does not:
  // an extra context in the ruleset is a check the contract never promised,
  // which freezes main the moment that check stops running.
  for (const context of appliedContexts) {
    assert.ok(
      REQUIRED_CONTEXTS.includes(context),
      `.github/rulesets/main-branch-protection.json requires "${context}", which is not in ` +
        "REQUIRED_CHECKS — the applied ruleset and the verified contract have drifted",
    );
  }
});
