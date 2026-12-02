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
import { loadShardMap, testArgs } from "../workspace-shards.mjs";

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

// What each mapped step must actually run. A row that names a real step
// which no longer runs the check (or runs it behind an `if:`) proves nothing,
// so every row matches exactly one rule here and its step's command and env
// must carry the rule's text.
const RUNS = [
  { row: /^`learning-migration-compatibility.*testcontainers/, run: ["workspace-shards.mjs test-args", "pnpm turbo test"] },
  { row: /^the same suite again/, run: ["pnpm --filter @aivo/db test"] },
  { row: /helm-render/, run: ["tests/web-origin-deployment.test.ts"] },
  { row: /^Dockerfile build-context probe$/, run: ["node scripts/ci/check-docker-build-context.mjs"] },
  { row: /^Dockerfile build-context gate self-test/, run: ["scripts/ci/__tests__/check-docker-build-context.test.mjs"] },
  { row: /^admin-svc render gate$/, run: ["pnpm ci:admin-svc-render"] },
  { row: /^admin-svc render gate self-test$/, run: ["check-admin-svc-helm-render.test.mjs"] },
  { row: /^guardrail-flag render gate$/, run: ["pnpm audit:guardrail-flags-render"] },
  { row: /^guardrail-flag render gate self-test$/, run: ["check-guardrail-flags-render.test.mjs"] },
  { row: /ci:k8s-validate/, run: ["pnpm ci:k8s-validate"] },
  { row: /^actionlint/, run: ["sha256sum --check", '"$actionlint_dir/actionlint"'] },
  { row: /coverage:matrix --check/, run: ["coverage:matrix --check"] },
  { row: /8 GB/, run: ["pnpm turbo typecheck", '"NODE_OPTIONS":"--max-old-space-size=8192"'] },
  { row: /Metro export/, run: ["expo export --platform all"] },
  { row: /pgBackRest/, run: ["pnpm backup:restore:test", '"AIVO_REQUIRE_RESTORE_DRILL_TESTS":"1"'] },
];

test("every mapped step runs its check unconditionally", () => {
  const cache = new Map();
  for (const row of ROWS) {
    const rules = RUNS.filter((r) => r.row.test(row.check));
    assert.equal(rules.length, 1, `exactly one command rule for row "${row.check}"`);
    if (!cache.has(row.workflow)) cache.set(row.workflow, loadWorkflow(row.workflow).jobs);
    const job = cache.get(row.workflow)[row.job];
    const step = job.steps.find((s) => s.name === row.step);
    assert.equal(job.if, undefined, `${row.job} runs without a job condition`);
    assert.equal(step.if, undefined, `"${row.step}" runs without a step condition`);
    const text = `${step.run ?? ""}\n${JSON.stringify(step.env ?? {})}`;
    for (const needle of rules[0].run) assert.ok(text.includes(needle), `"${row.step}" runs ${needle}`);
  }
  // The testcontainers suite reaches a shard only through @aivo/db's test
  // script: some shard must test @aivo/db, and vitest must not exclude it.
  const ids = spawnSync(process.execPath, [join(ROOT, "scripts/ci/workspace-shards.mjs"), "test-ids"], { encoding: "utf8", cwd: ROOT });
  assert.equal(ids.status, 0, ids.stderr);
  const shards = ids.stdout.split(/\s+/).filter(Boolean);
  // `test-args <id>` validates the whole shard map before it prints (about
  // 2 s), and the map is the same for every id. Asking the CLI once per shard
  // spent over 30 s on sixteen identical validations. The CLI is asked once,
  // which proves the map valid and the command wired; the other shards' args
  // come from testArgs(), the function the CLI prints.
  const map = loadShardMap(ROOT);
  assert.deepEqual(shards, map.shards.map((s) => s.id), "test-ids lists the shard map's ids");
  const viaCli = spawnSync(process.execPath, [join(ROOT, "scripts/ci/workspace-shards.mjs"), "test-args", shards[0]], { encoding: "utf8", cwd: ROOT });
  assert.equal(viaCli.status, 0, viaCli.stderr);
  assert.deepEqual(viaCli.stdout.split("\n").filter(Boolean), testArgs(map, shards[0]), "the CLI prints testArgs() for a shard");
  const withDb = shards.filter((id) => testArgs(map, id).includes("--filter=@aivo/db"));
  assert.equal(withDb.length, 1, "exactly one verify-test shard tests @aivo/db");
  const vitest = readFileSync(join(ROOT, "packages/db/vitest.config.ts"), "utf8");
  assert.ok(!vitest.includes("learning-migration-compatibility"), "packages/db's vitest config does not single the suite out (include or exclude)");
  assert.match(vitest, /src\/__tests__\/\*\*\/\*\.test\.ts/, "packages/db's vitest run includes src/__tests__");
});

test("requiredVia follows needs transitively and reports a job no required context depends on", () => {
  const jobs = { "cross-platform-status": { needs: ["verify"] }, verify: { needs: ["verify-test"] }, "verify-test": { needs: "verify-test-shard" }, "verify-test-shard": {}, lonely: {} };
  assert.equal(requiredVia("ci.yml", jobs, "verify-test-shard"), "verify", "the nearest required context");
  assert.equal(requiredVia("ci.yml", jobs, "verify"), "verify");
  assert.equal(requiredVia("ci.yml", jobs, "lonely"), "not required");
  assert.equal(requiredVia("mobile.yml", { validate: {} }, "validate"), "validate");
});

// Owner-accepted default (2026-11-15, "CI jobs with no required check"):
// model-plane-network-policy and coverage-matrix block a merge through the
// required verify context; infra-integration stays advisory.
test("verify needs model-plane-network-policy and coverage-matrix; infra-integration stays advisory", () => {
  const jobs = loadWorkflow("ci.yml").jobs;
  for (const leg of ["model-plane-network-policy", "coverage-matrix"]) {
    assert.ok(jobs.verify.needs.includes(leg), `verify must need ${leg}`);
    assert.equal(jobs[leg].if, undefined, `${leg} runs without a job condition, so verify never sees it skipped by design`);
    assert.equal(jobs[leg]["continue-on-error"], undefined, `${leg} may not tolerate failure`);
    assert.equal(requiredVia("ci.yml", jobs, leg), "verify");
  }
  assert.equal(requiredVia("ci.yml", jobs, "infra-integration"), "not required");
  assert.match(String(jobs.verify.if), /always\(\)/, "verify judges every leg's result, including skipped and cancelled");
});
