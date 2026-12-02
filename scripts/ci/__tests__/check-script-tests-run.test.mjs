// Pins scripts/ci/check-script-tests-run.mjs: every script test is run by a
// blocking step on changes to main, or is exempt with a reason. The check was
// written after five script tests were found red on a branch because no
// workflow had ever run them; a rule that cannot fail would repeat that, so
// each way of reaching a test and each way of only appearing to is planted
// here.
//
// Run: node --test scripts/ci/__tests__/check-script-tests-run.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  EXEMPT,
  SKIPS_WITHOUT,
  collectRuns,
  findViolations,
  formatReport,
  formatViolation,
  listScriptTests,
  loadState,
  simpleCommands,
  testsRunBy,
  workflowsStartedByChanges,
} from "../check-script-tests-run.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, "..", "..", "..");
const CLI = path.join(REPO_ROOT, "scripts", "ci", "check-script-tests-run.mjs");

const A = "scripts/__tests__/a.test.mjs";
const B = "scripts/ci/__tests__/b.test.mjs";
const C = "scripts/smoke/__tests__/c.test.mjs";

/** A context holding tests A, B and C, with the given root package scripts. */
function context(packageScripts = {}, indirect = {}) {
  return { tests: new Set([A, B, C]), packageScripts, indirect };
}

const files = (text, ctx = context(), cwd = ".") => [...new Set(testsRunBy(text, ctx, cwd).map((hit) => hit.file))].sort();

const ON_CHANGE = { pull_request: { branches: ["main"] }, push: { branches: ["main"] } };

/** A one-job workflow, as PyYAML would hand it over. */
function workflow(steps, { on = ON_CHANGE, job = {} } = {}) {
  return { on, jobs: { check: { "runs-on": "ubuntu-latest", ...job, steps } } };
}

/** findViolations over in-memory workflows, with empty lists unless given. */
function violations(workflows, { tests = [A, B, C], exempt = [], skipsWithout = [], packageScripts = {} } = {}) {
  const runs = collectRuns(workflows, { tests: new Set(tests), packageScripts, indirect: {} });
  return findViolations({ tests, runs, workflows, exempt, skipsWithout });
}

const kinds = (list) => list.map((v) => `${v.kind} ${v.file}`).sort();

// ---------------------------------------------------------------------------
// The committed tree
// ---------------------------------------------------------------------------

test("the committed tree: every script test is run on changes to main or exempt, and both lists hold", async () => {
  const state = await loadState(REPO_ROOT);
  assert.ok(state.tests.length > 200, `the inventory found ${state.tests.length} script tests`);
  assert.deepEqual(findViolations(state).map(formatViolation), []);
});

test("the committed lists say enough to act on", () => {
  for (const entry of EXEMPT) {
    assert.match(entry.file, /^scripts\/(.+\/)?__tests__\/[^/]+\.test\.mjs$/);
    assert.ok(entry.reason.length >= 80, `${entry.file}: the reason says why no job runs it and what would`);
  }
  for (const entry of SKIPS_WITHOUT) {
    assert.match(entry.job, /^[\w.-]+\.ya?ml:[\w-]+$/, `${entry.file}: job is "<workflow file>:<job id>"`);
    assert.ok(entry.needs && entry.evidence, `${entry.file}: names what it needs and the text that shows it`);
  }
});

test("the CLI passes on the committed tree and --report names the job behind a file", () => {
  const res = spawnSync(process.execPath, [CLI, "--report"], { encoding: "utf8" });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /\[script-tests-run\] \d+ script test file\(s\): \d+ run on changes to main, \d+ exempt with a reason/);
  assert.match(res.stdout, /scripts\/ci\/__tests__\/check-script-tests-run\.test\.mjs\n {4}ci\.yml:verify-static via path/);
  // audit:mutation is reached through pnpm release:gate -> run-all-audits.mjs -> GATES.
  assert.match(
    res.stdout,
    /scripts\/__tests__\/auditor-mutation\.test\.mjs\n {4}ci\.yml:release-gate via pnpm release:gate -> node scripts\/run-all-audits\.mjs -> pnpm audit:mutation -> path/,
  );
  const bad = spawnSync(process.execPath, [CLI, "--nope"], { encoding: "utf8" });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /unknown argument --nope/);
});

test("ci.yml verify-static runs the check after its own test, in a blocking step that always runs", async () => {
  const { workflows } = await loadState(REPO_ROOT);
  const steps = workflows["ci.yml"].jobs["verify-static"].steps;
  const step = steps.find((s) => /node scripts\/ci\/check-script-tests-run\.mjs\s*$/m.test(String(s.run ?? "")));
  assert.ok(step, "a verify-static step runs node scripts/ci/check-script-tests-run.mjs");
  const run = String(step.run);
  assert.ok(
    run.indexOf("check-script-tests-run.test.mjs") !== -1 && run.indexOf("check-script-tests-run.test.mjs") < run.lastIndexOf("check-script-tests-run.mjs"),
    "the check's own test runs before the check",
  );
  assert.equal(step["continue-on-error"], undefined, "the step is blocking");
  assert.equal(step.if, undefined, "the step always runs");
});

// ---------------------------------------------------------------------------
// Reaching a test
// ---------------------------------------------------------------------------

test("a path written out after node --test is a run, across continuation lines, flags and VAR=value prefixes", () => {
  assert.deepEqual(files(`node --test ${A}`), [A]);
  assert.deepEqual(files(`node --test \\\n  ${A} \\\n  ${B}\n`), [A, B]);
  assert.deepEqual(files(`node --experimental-strip-types --test --test-concurrency 1 "${A}"`), [A]);
  assert.deepEqual(files(`GITLEAKS_BIN="\${RUNNER_TEMP}/gitleaks" node --test ${B}`), [B]);
  assert.deepEqual(files(`set -euo pipefail\nnode scripts/x.mjs && node --test ${A}; timeout 60 node --test ${C}`), [A, C]);
  assert.deepEqual(files(`if ! node --test ${A}; then exit 1; fi`), [A]);
});

test("a glob is a run of every file it matches, quoted for Node or bare for the shell", () => {
  assert.deepEqual(files('node --test "scripts/__tests__/*.test.mjs"'), [A]);
  assert.deepEqual(files("node --test scripts/ci/__tests__/*.test.mjs"), [B]);
  assert.deepEqual(files("node --test 'scripts/**/*.test.mjs'"), [A, B, C]);
  assert.deepEqual(files("node --test scripts/*/__tests__/?.test.mjs"), [B, C]);
  assert.deepEqual(files("node --test scripts/__tests__/*.spec.mjs"), []);
});

test("a path that nothing executes is not a run", () => {
  assert.deepEqual(files(`# node --test ${A}`), [], "a comment");
  assert.deepEqual(files(`echo "run node --test ${A} locally"`), [], "a quoted echo");
  assert.deepEqual(files(`echo node --test ${A}`), [], "a bare echo");
  assert.deepEqual(files(`node ${A}`), [], "node without --test");
  assert.deepEqual(files(`git diff --quiet -- ${A}`), [], "another program");
  assert.deepEqual(files(`python3 - <<'PY'\nprint("node --test ${A}")\nPY\nnode --test ${B}`), [B], "a heredoc body");
  assert.deepEqual(files(`node scripts/x.mjs # then node --test ${A}\nnode --test ${B}`), [B], "a trailing comment");
  assert.deepEqual(files(`echo "say \\"hi\\" && node --test ${A}"\nnode --test ${B}`), [B], "text inside a quoted string");
  assert.deepEqual(files(`grep -q x <<< "$out"\nnode --test ${B}`), [B], "a here-string is not a heredoc");
  assert.deepEqual(files(`echo "it's fine" # don't\nnode --test ${B}`), [B], "an apostrophe in a comment");
  assert.deepEqual(files(`pnpm --filter @aivo/web exec node --test ${A}`), [], "a command pnpm runs in another package");
  assert.deepEqual(files("node --test scripts/__tests__/missing.test.mjs"), [], "a path that is not a script test");
});

test("a Python unittest file is run by python3 -m unittest with the path written out, and by nothing looser", () => {
  const PY = "scripts/ci/__tests__/test_access.py";
  const ctx = { tests: new Set([A, PY]), packageScripts: {}, indirect: {} };
  const run = (text, cwd = ".") => files(text, ctx, cwd);

  assert.deepEqual(run(`python3 -m unittest ${PY}`), [PY]);
  assert.deepEqual(run(`node --test ${A}\npython3 -m unittest -v ${PY}`), [A, PY], "after a node --test in the same block");
  assert.deepEqual(run(`python -m unittest ${PY}`), [PY]);
  assert.deepEqual(run(`/usr/bin/python3.11 -m unittest ${PY}`), [PY]);
  assert.deepEqual(run("python3 -m unittest test_access.py", "scripts/ci/__tests__"), [PY], "from the step's directory");

  assert.deepEqual(run("python3 -m unittest discover -s scripts/ci/__tests__"), [], "discovery names no file");
  assert.deepEqual(run("python3 -m unittest scripts.ci.__tests__.test_access"), [], "a dotted module name");
  assert.deepEqual(run("python3 -m unittest"), [], "no file at all");
  assert.deepEqual(run(`python3 -m pytest ${PY}`), [], "pytest is not followed");
  assert.deepEqual(run(`python3 ${PY}`), [], "the file run as a script");
  assert.deepEqual(run(`# python3 -m unittest ${PY}`), [], "a comment");
  assert.deepEqual(run(`echo python3 -m unittest ${PY}`), [], "an echo");
  assert.deepEqual(run(`node --test ${PY}`), [], "node --test cannot run a Python file");
  assert.deepEqual(run("node --test scripts/ci/__tests__/*"), [], "nor through a glob that happens to match one");
});

test("a relative path is read from the directory the command runs in", () => {
  assert.deepEqual(files(`cd apps/web\nnode --test ${A}`), [], "after cd, the path is not a repository path");
  assert.deepEqual(files(`cd scripts && node --test __tests__/a.test.mjs`), [A]);
  assert.deepEqual(files(`( cd e2e && node --test utils/x.test.ts )\nnode --test ${A}`), [A], "a subshell's cd ends with it");
  assert.deepEqual(files(`cd e2e\ncd "$GITHUB_WORKSPACE"\nnode --test ${A}`), [A]);
  assert.deepEqual(files(`cd "$SOMEWHERE"\nnode --test ${A}`), [], "a computed directory is not followed");
  assert.deepEqual(files(`node --test ../${A}`, context(), "e2e"), [A], "a step's working-directory");
  assert.deepEqual(
    simpleCommands("FOO=1 node a.mjs && ( cd x; pnpm test ) | tee log").map((c) => `${c.cwd}: ${c.words.join(" ")}`),
    [".: node a.mjs", "x: pnpm test", ".: tee log"],
  );
});

test("a root package script is followed through any chain of root scripts", () => {
  const ctx = context({
    "audit:one:test": `node --test ${A}`,
    "gate": "pnpm audit:one:test && node scripts/audit.mjs",
    "meta": 'node --test "scripts/ci/__tests__/*.test.mjs"',
    "loop": "pnpm loop && pnpm audit:one:test",
    "lint": "eslint .",
  });
  assert.deepEqual(files("pnpm audit:one:test", ctx), [A]);
  assert.deepEqual(files("pnpm run gate", ctx), [A]);
  assert.deepEqual(files("npm run meta", ctx), [B]);
  assert.deepEqual(files("pnpm -s gate -- --verbose", ctx), [A]);
  assert.deepEqual(files("pnpm loop", ctx), [A], "a script that calls itself ends");
  assert.deepEqual(files("pnpm lint", ctx), []);
  assert.deepEqual(files("pnpm --filter @aivo/web gate", ctx), [], "another package's script of the same name");
  assert.deepEqual(files("pnpm gate", ctx, "e2e"), [], "from another directory the name is not a root script");
  assert.deepEqual(files('echo "then run pnpm gate"', ctx), []);
  assert.equal(testsRunBy("pnpm gate", ctx)[0].via, "pnpm gate -> pnpm audit:one:test -> path");
});

test("a script that runs root scripts itself is followed through the scripts it names", () => {
  const ctx = context(
    { "release:gate": "node scripts/run-all-audits.mjs", "audit:mutation": `node --test ${C}`, "prod:gaps": "node scripts/check-prod-gaps.mjs" },
    { "scripts/run-all-audits.mjs": ["prod:gaps", "audit:mutation", "not-a-script"] },
  );
  assert.deepEqual(files("pnpm release:gate", ctx), [C]);
  assert.deepEqual(files("node scripts/run-all-audits.mjs --gates x.json", ctx), [C]);
  assert.deepEqual(files("node scripts/other.mjs", ctx), []);
});

// ---------------------------------------------------------------------------
// Steps and workflows
// ---------------------------------------------------------------------------

test("a step counts from the checkout root, however the root is spelled, and not from elsewhere", () => {
  const steps = [
    { run: `node --test ${A}`, "working-directory": "${{ github.workspace }}" },
    { run: "node --test ../../scripts/ci/__tests__/b.test.mjs", "working-directory": "apps/mobile" },
    { run: `node --test ${C}`, "working-directory": "apps/mobile" },
  ];
  assert.deepEqual(kinds(violations({ "ci.yml": workflow(steps) })), [`unrun ${C}`]);
  const viaDefaults = workflow([{ run: `node --test ${A}` }], { job: { defaults: { run: { "working-directory": "apps/mobile" } } } });
  assert.deepEqual(kinds(violations({ "ci.yml": viaDefaults }, { tests: [A] })), [`unrun ${A}`]);
});

test("a step that cannot turn the job red is not a run", () => {
  const all = `node --test ${A} ${B} ${C}`;
  const cases = {
    "continue-on-error on the step": workflow([{ run: all, "continue-on-error": true }]),
    "continue-on-error on the job": workflow([{ run: all }], { job: { "continue-on-error": true } }),
    "if: false on the step": workflow([{ run: all, if: false }]),
    "if: ${{ false }} on the job": workflow([{ run: all }], { job: { if: "${{ false }}" } }),
    "a python step": workflow([{ run: all, shell: "python" }]),
    "a uses step": workflow([{ uses: "actions/checkout@v4", with: { path: A } }]),
  };
  for (const [name, wf] of Object.entries(cases)) {
    assert.deepEqual(kinds(violations({ "ci.yml": wf })), [`unrun ${A}`, `unrun ${B}`, `unrun ${C}`], name);
  }
  const advisory = violations({ "ci.yml": cases["continue-on-error on the step"] }, { tests: [A] });
  assert.match(advisory[0].message, /only ci\.yml:check runs this file, under continue-on-error, so a red test leaves the job green/);
  const conditional = workflow([{ run: all, if: "github.event_name == 'pull_request'" }]);
  assert.deepEqual(violations({ "ci.yml": conditional }), [], "a real condition is not evaluated");
});

test("only a workflow that starts on a pull request into main or a push to main counts", () => {
  const started = (on) => workflowsStartedByChanges({ "w.yml": { on, jobs: {} } }).has("w.yml");
  assert.equal(started("push"), true);
  assert.equal(started(["workflow_dispatch", "pull_request"]), true);
  assert.equal(started({ pull_request: null }), true);
  assert.equal(started({ push: { branches: ["main"], paths: ["apps/**"] } }), true, "a paths filter is not evaluated");
  assert.equal(started({ pull_request: { branches: ["release/*", "ma*"] } }), true);
  assert.equal(started({ merge_group: {} }), true);
  assert.equal(started({ workflow_dispatch: {} }), false);
  assert.equal(started({ schedule: [{ cron: "0 3 * * *" }], workflow_run: { workflows: ["CI"] } }), false);
  assert.equal(started({ pull_request: { branches: ["release/*"] }, push: { branches: ["release/*"] } }), false);
  assert.equal(started({ push: { branches: ["**", "!main"] } }), false);
  assert.equal(started({ push: { "branches-ignore": ["main"] } }), false);
  assert.equal(started({ push: { tags: ["v*"] } }), false, "a tag push is not a change to main");
  // PyYAML reads the bare key `on` as the boolean true.
  assert.equal(workflowsStartedByChanges({ "w.yml": { true: { push: null }, jobs: {} } }).has("w.yml"), true);
});

test("a reusable workflow counts when a workflow that starts on changes to main calls it", () => {
  const reusable = workflow([{ run: `node --test ${A}` }], { on: { workflow_call: {} } });
  const caller = (on) => ({ on, jobs: { call: { uses: "./.github/workflows/reusable.yml" } } });
  assert.deepEqual(violations({ "ci.yml": caller(ON_CHANGE), "reusable.yml": reusable }, { tests: [A] }), []);
  const nested = { "ci.yml": caller(ON_CHANGE), "reusable.yml": { on: { workflow_call: {} }, jobs: { hop: { uses: "./.github/workflows/leaf.yml" } } }, "leaf.yml": reusable };
  assert.deepEqual(violations(nested, { tests: [A] }), []);
  assert.deepEqual(kinds(violations({ "deploy.yml": caller({ workflow_dispatch: {} }), "reusable.yml": reusable }, { tests: [A] })), [`unrun ${A}`]);
});

test("a test run only off main is reported with the job that runs it and how that job starts", () => {
  const deploy = workflow([{ run: `node --test ${A}` }], { on: { workflow_dispatch: {}, workflow_run: { workflows: ["CI"] } } });
  const [v] = violations({ "deploy-production.yml": deploy }, { tests: [A] });
  assert.equal(v.kind, "unrun");
  assert.match(v.message, /only deploy-production\.yml:check runs this file, and its workflow \(on: workflow_dispatch, workflow_run\) does not start on a pull request into main or a push to main/);
  const [none] = violations({ "ci.yml": workflow([{ run: "true" }]) }, { tests: [A] });
  assert.match(none.message, /^no workflow job runs this file\. Run it in a blocking step .*or add it to EXEMPT in scripts\/ci\/check-script-tests-run\.mjs with the reason\.$/);
  assert.equal(formatViolation(none), `::error file=${A},title=script-tests-run (unrun)::${A}: ${none.message}`);
  // The same file run on main as well is covered; the off-main run is then only a note in the report.
  const both = { "ci.yml": workflow([{ run: `node --test ${A}` }]), "deploy-production.yml": deploy };
  assert.deepEqual(violations(both, { tests: [A] }), []);
  const runs = collectRuns(both, context());
  assert.equal(formatReport([A, B], runs), [A, "    ci.yml:check via path", "    deploy-production.yml:check via path (not on changes to main)", B, "    (no job)"].join("\n"));
});

// ---------------------------------------------------------------------------
// The two lists
// ---------------------------------------------------------------------------

test("an exemption covers its file only while it is true and says why", () => {
  const ci = { "ci.yml": workflow([{ run: `node --test ${A}` }]) };
  const reason = "needs a GPU runner; runs in gpu-qualification.yml, which starts on schedule";
  assert.deepEqual(kinds(violations(ci)), [`unrun ${B}`, `unrun ${C}`]);
  assert.deepEqual(violations(ci, { exempt: [{ file: B, reason }, { file: C, reason }] }), []);

  const stale = violations(ci, { tests: [A], exempt: [{ file: A, reason }] });
  assert.deepEqual(kinds(stale), [`exempt-run ${A}`]);
  assert.match(stale[0].message, /exempt, but ci\.yml:check runs it\. Remove the entry\./);

  const gone = violations(ci, { tests: [A], exempt: [{ file: "scripts/__tests__/deleted.test.mjs", reason }] });
  assert.deepEqual(kinds(gone), ["exempt-missing scripts/__tests__/deleted.test.mjs"]);

  assert.deepEqual(kinds(violations(ci, { tests: [A, B], exempt: [{ file: B, reason: "  " }] })), [`exempt-reason ${B}`]);
  assert.deepEqual(kinds(violations(ci, { tests: [A, B], exempt: [{ file: B }] })), [`exempt-reason ${B}`]);
  assert.deepEqual(kinds(violations(ci, { tests: [A, B], exempt: [{ file: B, reason }, { file: B, reason }] })), [`exempt-reason ${B}`]);

  // A run that does not count leaves the exemption standing: the file is still not run on changes to main.
  const offMain = { ...ci, "nightly.yml": workflow([{ run: `node --test ${B}` }], { on: { schedule: [{ cron: "0 3 * * *" }] } }) };
  assert.deepEqual(violations(offMain, { tests: [A, B], exempt: [{ file: B, reason }] }), []);
});

test("a test that skips without a tool is held to the job that supplies the tool", () => {
  const entry = { file: A, needs: "pgbackrest", job: "ci.yml:release-gate", evidence: "AIVO_REQUIRE_RESTORE_DRILL_TESTS" };
  const releaseGate = (steps) => ({ on: ON_CHANGE, jobs: { "release-gate": { steps }, "verify-static": { steps: [{ run: `node --test ${A}` }] } } });
  const supplied = { run: `node --test ${A}`, env: { AIVO_REQUIRE_RESTORE_DRILL_TESTS: "1" } };
  const check = (wf, skipsWithout = [entry]) => violations({ "ci.yml": wf }, { tests: [A], skipsWithout });

  assert.deepEqual(check(releaseGate([supplied])), []);
  assert.deepEqual(check(releaseGate([{ run: "sudo apt-get install -y pgbackrest" }, { run: `node --test ${A}` }]), [{ ...entry, evidence: "pgbackrest" }]), []);

  // verify-static still runs the file, so it is "run"; without the named job it only ever skips.
  const moved = check(releaseGate([{ run: "true" }]));
  assert.deepEqual(kinds(moved), [`skips-job ${A}`]);
  assert.match(moved[0].message, /skips without pgbackrest, and ci\.yml:release-gate, named as the job that supplies it, no longer runs it in a blocking step/);

  assert.deepEqual(kinds(check(releaseGate([{ ...supplied, "continue-on-error": true }]))), [`skips-job ${A}`]);
  assert.match(check(releaseGate([supplied]), [{ ...entry, job: "ci.yml:renamed" }])[0].message, /ci\.yml:renamed, named as the job that supplies it, does not exist/);

  const toolGone = check(releaseGate([{ run: `node --test ${A}` }]));
  assert.deepEqual(kinds(toolGone), [`skips-evidence ${A}`]);
  assert.match(toolGone[0].message, /no longer mentions "AIVO_REQUIRE_RESTORE_DRILL_TESTS", so the test would skip there too/);

  assert.deepEqual(kinds(check(releaseGate([supplied]), [{ ...entry, file: B }])), [`skips-missing ${B}`]);
});

// ---------------------------------------------------------------------------
// A checkout on disk, in the YAML the workflows are really written in
// ---------------------------------------------------------------------------

function checkout(tree) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "script-tests-run-"));
  for (const [rel, body] of Object.entries(tree)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), body);
  }
  return root;
}

test("a checkout is read end to end: inventory, block-style workflows, package scripts and GATES", async (t) => {
  const TEST = 'import { test } from "node:test";\ntest("ok", () => {});\n';
  const root = checkout({
    "package.json": JSON.stringify({
      scripts: {
        "release:gate": "pnpm release-gate:selftest && node scripts/run-all-audits.mjs",
        "release-gate:selftest": "node --test scripts/release-gate/__tests__/engine.test.mjs",
        "audit:mutation": "node --test scripts/__tests__/auditor-mutation.test.mjs",
      },
    }),
    "scripts/run-all-audits.mjs": 'export const GATES = [{ key: "audit:mutation", exitCodeGate: true }];\n',
    "scripts/__tests__/auditor-mutation.test.mjs": TEST,
    "scripts/__tests__/in-a-comment.test.mjs": TEST,
    "scripts/__tests__/deploy-only.test.mjs": TEST,
    "scripts/ci/__tests__/listed.test.mjs": TEST,
    "scripts/ci/__tests__/fixtures/not-a-test.mjs": "export {};\n",
    "scripts/ci/__tests__/helper.mjs": "export {};\n",
    "scripts/ci/__tests__/test_access.py": "import unittest\n",
    "scripts/ci/__tests__/discovered_test.py": "import unittest\n",
    "scripts/ci/__tests__/helper.py": "VALUE = 1\n",
    "scripts/release/__tests__/one.test.mjs": TEST,
    "scripts/release/__tests__/two.test.mjs": TEST,
    "scripts/release-gate/__tests__/engine.test.mjs": TEST,
    "scripts/smoke/__tests__/unrun.test.mjs": TEST,
    "scripts/node_modules/pkg/__tests__/vendored.test.mjs": TEST,
    ".github/workflows/ci.yml": [
      "name: CI",
      "on:",
      "  push:",
      "    branches: [main]",
      "  pull_request:",
      "    branches: [main]",
      "jobs:",
      "  verify-static:",
      "    runs-on: ubuntu-latest",
      "    steps:",
      "      - uses: actions/checkout@v4",
      "      # scripts/__tests__/in-a-comment.test.mjs is only mentioned here.",
      "      - name: Listed self-tests",
      "        run: |",
      "          # node --test scripts/__tests__/in-a-comment.test.mjs",
      "          node --test \\",
      "            scripts/ci/__tests__/listed.test.mjs",
      "          python3 -m unittest scripts/ci/__tests__/test_access.py",
      "          python3 -m unittest discover -s scripts/ci/__tests__ -p '*_test.py'",
      "      - name: Release rules",
      "        run: node --test scripts/release/__tests__/*.test.mjs",
      "  release-gate:",
      "    runs-on: ubuntu-latest",
      "    steps:",
      "      - name: Release gate",
      "        run: pnpm release:gate",
      "",
    ].join("\n"),
    ".github/workflows/deploy.yml": [
      "name: Deploy",
      "on:",
      "  workflow_dispatch:",
      "jobs:",
      "  gate:",
      "    runs-on: ubuntu-latest",
      "    steps:",
      "      - run: node --test scripts/__tests__/deploy-only.test.mjs",
      "",
    ].join("\n"),
  });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  assert.deepEqual(listScriptTests(root), [
    "scripts/__tests__/auditor-mutation.test.mjs",
    "scripts/__tests__/deploy-only.test.mjs",
    "scripts/__tests__/in-a-comment.test.mjs",
    "scripts/ci/__tests__/discovered_test.py",
    "scripts/ci/__tests__/listed.test.mjs",
    "scripts/ci/__tests__/test_access.py",
    "scripts/release-gate/__tests__/engine.test.mjs",
    "scripts/release/__tests__/one.test.mjs",
    "scripts/release/__tests__/two.test.mjs",
    "scripts/smoke/__tests__/unrun.test.mjs",
  ]);

  const state = await loadState(root);
  const found = findViolations({ ...state, exempt: [], skipsWithout: [] });
  assert.deepEqual(kinds(found), [
    "unrun scripts/__tests__/deploy-only.test.mjs",
    "unrun scripts/__tests__/in-a-comment.test.mjs",
    "unrun scripts/ci/__tests__/discovered_test.py",
    "unrun scripts/smoke/__tests__/unrun.test.mjs",
  ]);
  assert.match(found.find((v) => v.file.endsWith("deploy-only.test.mjs")).message, /only deploy\.yml:gate runs this file, and its workflow \(on: workflow_dispatch\) does not start on a pull request into main/);
  assert.equal(
    state.runs.get("scripts/__tests__/auditor-mutation.test.mjs")[0].via,
    "pnpm release:gate -> node scripts/run-all-audits.mjs -> pnpm audit:mutation -> path",
  );
  assert.equal(state.runs.get("scripts/release/__tests__/two.test.mjs")[0].via, "glob scripts/release/__tests__/*.test.mjs");
  assert.deepEqual(
    state.runs.get("scripts/ci/__tests__/test_access.py").map((r) => `${r.workflow}:${r.job}:${r.step} via ${r.via}`),
    ["ci.yml:verify-static:Listed self-tests via path"],
  );
  assert.deepEqual(
    state.runs.get("scripts/ci/__tests__/listed.test.mjs").map((r) => `${r.workflow}:${r.job}:${r.step}`),
    ["ci.yml:verify-static:Listed self-tests"],
  );
});
