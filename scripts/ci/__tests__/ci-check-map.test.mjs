// S23: docs/ci/run-ci-locally.md maps each check a work session could not
// run (Docker, helm, 8 GB, Metro, pgBackRest, ...) to the CI step that runs
// it, and says which required status context depends on that job. This suite
// keeps the map true: every row must name an existing workflow, job and step,
// and its "required via" column must be what the workflows and
// scripts/ci/check-branch-protection.mjs actually say.
//
// Run: node --test scripts/ci/__tests__/ci-check-map.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { REQUIRED_CHECKS } from "../check-branch-protection.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const DOC = join(ROOT, "docs", "ci", "run-ci-locally.md");
const PYTHON = process.platform === "win32" ? "python" : "python3";

function loadWorkflow(file) {
  const res = spawnSync(PYTHON, ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", join(ROOT, ".github", "workflows", file)], { encoding: "utf8" });
  assert.equal(res.status, 0, `${file}: ${res.stderr}`);
  return JSON.parse(res.stdout);
}

export function mapRows(markdown) {
  const start = markdown.indexOf("<!-- ci-check-map:start -->");
  const end = markdown.indexOf("<!-- ci-check-map:end -->");
  assert.ok(start >= 0 && end > start, "the map markers are present");
  return markdown
    .slice(start, end)
    .split("\n")
    .filter((l) => l.startsWith("| ") && !l.startsWith("| check ") && !l.startsWith("| ---"))
    .map((l) => {
      const cells = l.slice(2, -2).split(" | ").map((c) => c.trim());
      assert.equal(cells.length, 5, `five columns: ${l}`);
      const [check, workflow, job, step, requiredVia] = cells;
      return { check, workflow, job, step, requiredVia };
    });
}

/** The required context that depends on `jobId` (itself or a job that needs it, transitively). */
export function requiredVia(workflowFile, jobs, jobId) {
  const requiredJobs = REQUIRED_CHECKS.filter((c) => c.workflow === `.github/workflows/${workflowFile}`).map((c) => c.context.split(" / ")[0]);
  const needs = (id) => {
    const n = jobs[id]?.needs;
    return n === undefined ? [] : Array.isArray(n) ? n : [n];
  };
  const reaches = (from, target, seen = new Set()) => {
    if (from === target) return true;
    if (seen.has(from)) return false;
    seen.add(from);
    return needs(from).some((n) => reaches(n, target, seen));
  };
  const hit = requiredJobs.filter((r) => jobs[r] && reaches(r, jobId));
  // Name the nearest required context: cross-platform-status needs verify, so
  // a verify leg is reported as "verify", not as both.
  const nearest = hit.filter((r) => !hit.some((h) => h !== r && reaches(r, h)));
  return nearest.length ? nearest.sort().join(", ") : "not required";
}

const ROWS = mapRows(readFileSync(DOC, "utf8"));

test("the map names every check S23 listed", () => {
  const text = ROWS.map((r) => r.check).join("\n");
  for (const needle of [
    "learning-migration-compatibility",
    "helm-render",
    "build-context probe",
    "admin-svc render gate",
    "guardrail-flag render gate",
    "ci:k8s-validate",
    "actionlint",
    "coverage:matrix --check",
    "8 GB",
    "Metro export",
    "pgBackRest",
  ]) {
    assert.ok(text.includes(needle), `the map has a row for ${needle}`);
  }
});

test("every row names a real workflow, job and step, and the right required context", () => {
  const cache = new Map();
  for (const row of ROWS) {
    if (!cache.has(row.workflow)) cache.set(row.workflow, loadWorkflow(row.workflow).jobs);
    const jobs = cache.get(row.workflow);
    const job = jobs[row.job];
    assert.ok(job, `${row.workflow} has job ${row.job}`);
    const names = (job.steps ?? []).map((s) => s.name);
    assert.ok(names.includes(row.step), `${row.workflow} ${row.job} has a step named "${row.step}"`);
    const step = job.steps.find((s) => s.name === row.step);
    assert.equal(step["continue-on-error"], undefined, `${row.step} may not tolerate failure`);
    assert.equal(row.requiredVia, requiredVia(row.workflow, jobs, row.job), `${row.check}: required via`);
  }
});

test("requiredVia follows needs transitively and reports a job no required context depends on", () => {
  const jobs = { "cross-platform-status": { needs: ["verify"] }, verify: { needs: ["verify-test"] }, "verify-test": { needs: "verify-test-shard" }, "verify-test-shard": {}, lonely: {} };
  assert.equal(requiredVia("ci.yml", jobs, "verify-test-shard"), "verify", "the nearest required context");
  assert.equal(requiredVia("ci.yml", jobs, "verify"), "verify");
  assert.equal(requiredVia("ci.yml", jobs, "lonely"), "not required");
  assert.equal(requiredVia("mobile.yml", { validate: {} }, "validate"), "validate");
});
