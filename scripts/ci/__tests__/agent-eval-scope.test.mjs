// SEC-3 (red team 2026-11-04): the live tutor-agent evaluation runs on pull
// requests that touch tutor or evaluation paths, and stays dispatchable.
//
// Run: node --test scripts/ci/__tests__/agent-eval-scope.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

import { AGENT_EVAL_PATHS, inScope } from "../agent-eval-scope.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const SCRIPT = join(ROOT, "scripts/ci/agent-eval-scope.mjs");

test("tutor / evaluation changes are in scope", () => {
  for (const f of [
    "services/tutor-svc/src/agent/orchestrator.ts",
    "services/tutor-svc/tests/agent-eval/corpus.ts",
    "services/ai-svc/src/ai_svc/routes/generate.py",
    "packages/answer-withholding/src/index.ts",
    "packages/tutor-runtime/src/turn.ts",
    "scripts/agent-eval.mjs",
    ".github/workflows/ci.yml",
  ]) {
    assert.equal(inScope([f]).inScope, true, f);
  }
});

test("unrelated changes are out of scope", () => {
  for (const f of [
    "apps/web/src/app/page.tsx",
    "services/billing-svc/src/index.ts",
    "docs/ci/run-ci-locally.md",
    "services/tutor-svc-legacy/readme.md",
    "scripts/agent-eval.mjs.bak",
  ]) {
    assert.equal(inScope([f]).inScope, false, f);
  }
});

test("an empty or unreadable diff fails closed (in scope)", () => {
  assert.equal(inScope([]).inScope, true);
  assert.equal(inScope(["", "  "]).inScope, true);
});

test("CLI prints in_scope for $GITHUB_OUTPUT", () => {
  const run = (input) => spawnSync(process.execPath, [SCRIPT], { input, encoding: "utf8" }).stdout.trim();
  assert.equal(run("apps/web/src/x.ts\nservices/tutor-svc/src/y.ts\n"), "in_scope=true");
  assert.equal(run("apps/web/src/x.ts\n"), "in_scope=false");
  assert.equal(run(""), "in_scope=true");
});

test("every scoped path exists in the repository", () => {
  const { existsSync } = createRequire(import.meta.url)("node:fs");
  for (const p of AGENT_EVAL_PATHS) assert.ok(existsSync(join(ROOT, p)), p);
});

test("ci.yml agent-eval runs on pull_request (path-scoped) and workflow_dispatch, never on main", () => {
  const ci = readFileSync(join(ROOT, ".github/workflows/ci.yml"), "utf8");
  const jobText = (id) => ci.split(new RegExp(`\\n {2}${id}:\\n`))[1].split(/\n {2}[a-z0-9-]+:\n/)[0];
  const ifOf = (text) => /\n {4}if: (.+)\n/.exec(`\n${text}`)[1];

  const scope = jobText("agent-eval-scope");
  assert.match(ifOf(scope), /github\.event_name == 'pull_request'/);
  assert.match(scope, /agent-eval-scope\.mjs/, "the PR diff decides the scope");
  assert.match(scope, /compare\/\$\{BASE_SHA\}\.\.\.\$\{HEAD_SHA\}/);
  assert.match(scope, /in_scope=true/, "non-PR events and unreadable diffs run the evaluation");
  assert.match(scope, /in_scope: \$\{\{ steps\.scope\.outputs\.in_scope \}\}/);

  const job = jobText("agent-eval");
  const ifLine = ifOf(job);
  assert.match(ifLine, /github\.event_name == 'pull_request'/);
  assert.match(ifLine, /github\.event_name == 'workflow_dispatch'/);
  assert.match(ifLine, /github\.ref != 'refs\/heads\/main'/);
  assert.match(ifLine, /needs\.agent-eval-scope\.outputs\.in_scope == 'true'/, "the live evaluation is gated on the scope");
  assert.match(job, /\n {4}needs: agent-eval-scope\n/);
  assert.match(job, /pnpm agent:eval/);
  // The pull_request trigger itself is unfiltered (a required-check-safe job
  // that decides scope inside, rather than a workflow-level paths filter).
  assert.match(ci, /\n {2}pull_request:\n {4}branches: \[main\]\n/);
  assert.match(ci, /\n {2}workflow_dispatch:\n/);
});
