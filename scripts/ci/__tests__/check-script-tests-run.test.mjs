// Pins scripts/ci/check-script-tests-run.mjs: every script test file is run by
// a workflow job, or is exempted with a reason. Five script tests went red
// unseen because no job ran them; this suite proves the check sees each way a
// job can reach a test file (path, glob, package.json script, the audit
// runner) and is not fooled by text that only looks like a run.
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
  REAL_RUNS,
  TEST_DIRS,
  collectRuns,
  evaluate,
  formatViolation,
  inspect,
  listTestFiles,
  shellCommands,
  testsRunByShell,
} from "../check-script-tests-run.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, "..", "..", "..");
const CLI = path.join(REPO_ROOT, "scripts", "ci", "check-script-tests-run.mjs");

const A = "scripts/ci/__tests__/a.test.mjs";
const B = "scripts/ci/__tests__/b.test.mjs";
const C = "scripts/__tests__/c.test.mjs";
const FILES = [C, A, B].sort();

/** One push-triggered workflow with one job made of the given steps. */
const workflow = (steps, extra = {}) => ({ on: { push: {} }, jobs: { check: { "runs-on": "ubuntu-latest", steps } }, ...extra });
const runBy = (workflows, opts = {}) => collectRuns({ workflows, testFiles: FILES, ...opts });
const ranFiles = (runs) => [...runs].filter(([, by]) => by.length).map(([file]) => file);
const kinds = (violations) => violations.map((v) => `${v.kind}:${v.file}`);

test("the committed workflows run every script test file, and the committed lists are in order", async () => {
  const { testFiles, violations } = await inspect(REPO_ROOT);
  assert.ok(testFiles.length > 100, "the script test directories were found");
  assert.deepEqual(violations.map(formatViolation), []);
  for (const dir of TEST_DIRS) assert.ok(testFiles.some((f) => f.startsWith(`${dir}/`)), `${dir} has test files`);
});

test("a literal path in a run step counts, and a file no step names is reported", () => {
  const runs = runBy({ "ci.yml": workflow([{ name: "Self-tests", run: `node --test \\\n  ${A} \\\n  ${C}\n` }]) });
  assert.deepEqual(ranFiles(runs), [C, A]);
  assert.deepEqual(runs.get(A), [{ workflow: "ci.yml", job: "check", step: "Self-tests", conditional: false, env: [] }]);
  const violations = evaluate({ testFiles: FILES, runs, exempt: [], realRuns: [] });
  assert.deepEqual(kinds(violations), [`unrun:${B}`]);
  assert.match(formatViolation(violations[0]), /no workflow job runs this test file/);
});

test("a glob counts, quoted for node or bare for bash", () => {
  for (const spec of ["scripts/ci/__tests__/*.test.mjs", '"scripts/ci/__tests__/*.test.mjs"', "'scripts/**/a.test.mjs' scripts/ci/__tests__/b.test.mjs"]) {
    const runs = runBy({ "ci.yml": workflow([{ run: `node --test ${spec}` }]) });
    assert.deepEqual(ranFiles(runs), [A, B], spec);
  }
  assert.deepEqual(ranFiles(runBy({ "ci.yml": workflow([{ run: 'node --test "scripts/**/*.test.mjs"' }]) })), FILES);
});

test("a package.json script counts, through other scripts, and a script cycle ends", () => {
  const scripts = {
    "audit:a:test": `node --test ${A}`,
    "gate": "pnpm audit:a:test && pnpm run loop",
    "loop": "pnpm gate && npm run missing",
  };
  const readScripts = (dir) => (dir === "" ? scripts : null);
  assert.deepEqual(ranFiles(runBy({ "ci.yml": workflow([{ run: "pnpm gate" }]) }, { readScripts })), [A]);
  assert.deepEqual(ranFiles(runBy({ "ci.yml": workflow([{ run: "pnpm run audit:a:test" }]) }, { readScripts })), [A]);
  // A script name alone runs nothing: some step has to call it.
  assert.deepEqual(ranFiles(runBy({ "ci.yml": workflow([{ run: "echo pnpm gate" }]) }, { readScripts })), []);
  // A workspace-scoped command is another package's script, not the root's.
  assert.deepEqual(ranFiles(runBy({ "ci.yml": workflow([{ run: "pnpm --filter @aivo/web gate" }]) }, { readScripts })), []);
});

test("the audit runner counts: pnpm release:gate reaches the gates run-all-audits launches", () => {
  const scripts = {
    "release:gate": "pnpm release-gate:selftest && node scripts/run-all-audits.mjs",
    "release-gate:selftest": `node --test ${C}`,
    "audit:mutation": `node --test ${A}`,
  };
  const opts = { readScripts: (dir) => (dir === "" ? scripts : null), runners: { "scripts/run-all-audits.mjs": ["pnpm prod:gaps", "pnpm audit:mutation"] } };
  assert.deepEqual(ranFiles(runBy({ "ci.yml": workflow([{ run: "pnpm release:gate" }]) }, opts)), [C, A]);
  // With its own gate list the runner launches something else.
  assert.deepEqual(ranFiles(runBy({ "ci.yml": workflow([{ run: "node scripts/run-all-audits.mjs --gates other.json" }]) }, opts)), []);
});

test("the real runner still exports the gates this check follows", async () => {
  const { runs } = await inspect(REPO_ROOT);
  const mutation = runs.get("scripts/__tests__/auditor-mutation.test.mjs");
  assert.ok(mutation.some((r) => r.workflow === "ci.yml" && r.job === "release-gate"), "ci.yml release-gate reaches audit:mutation through run-all-audits.mjs");
});

test("text that only looks like a run does not count", () => {
  const notRuns = [
    `# node --test ${A}`,
    `echo "node --test ${A}"`,
    `echo node --test ${A} > note.txt # not a command`,
    `cat > run.sh <<'EOF'\nnode --test ${A}\nEOF`,
    `python3 - <<PY\nprint("node --test ${A}")\nPY`,
    `ls ${A}`,
    `node scripts/ci/tool.mjs --input ${A}`,
    `node --test /tmp/${A}`,
    `node --test "$DIR/${A}"`,
  ];
  for (const run of notRuns) assert.deepEqual(ranFiles(runBy({ "ci.yml": workflow([{ run }]) })), [], run);
  // A path filter names the file without running it.
  const filtered = { on: { push: { paths: [A] } }, jobs: { check: { steps: [{ run: "true" }] } } };
  assert.deepEqual(ranFiles(runBy({ "ci.yml": filtered })), []);
  // The command after a heredoc is a command again.
  assert.deepEqual(ranFiles(runBy({ "ci.yml": workflow([{ run: `cat <<EOF\nnode --test ${B}\nEOF\nnode --test ${A}` }]) })), [A]);
});

test("a run that cannot fail the job does not count", () => {
  const step = { run: `node --test ${A}` };
  assert.deepEqual(ranFiles(runBy({ "ci.yml": workflow([{ ...step, "continue-on-error": true }]) })), []);
  assert.deepEqual(ranFiles(runBy({ "ci.yml": workflow([{ ...step, "continue-on-error": "${{ matrix.experimental }}" }]) })), []);
  assert.deepEqual(ranFiles(runBy({ "ci.yml": workflow([{ ...step, "continue-on-error": false }]) })), [A]);
  const tolerated = { on: { push: {} }, jobs: { check: { "continue-on-error": true, steps: [step] } } };
  assert.deepEqual(ranFiles(runBy({ "ci.yml": tolerated })), []);
});

test("a reusable workflow counts only when some workflow calls it", () => {
  const reusable = { on: { workflow_call: {} }, jobs: { gate: { steps: [{ run: `node --test ${A}` }] } } };
  assert.deepEqual(ranFiles(runBy({ "reusable-gate.yml": reusable })), []);
  const caller = { on: { push: {} }, jobs: { call: { uses: "./.github/workflows/reusable-gate.yml" } } };
  const runs = runBy({ "ci.yml": caller, "reusable-gate.yml": reusable });
  assert.deepEqual(ranFiles(runs), [A]);
  assert.equal(runs.get(A)[0].workflow, "reusable-gate.yml");
  // One that can also be dispatched runs without a caller.
  const dispatchable = { ...reusable, on: { workflow_call: {}, workflow_dispatch: {} } };
  assert.deepEqual(ranFiles(runBy({ "reusable-gate.yml": dispatchable })), [A]);
});

test("paths resolve against the step's working directory", () => {
  const run = `node --test ${A}`;
  const mobile = { defaults: { run: { "working-directory": "apps/mobile" } } };
  assert.deepEqual(ranFiles(runBy({ "mobile.yml": workflow([{ run }], mobile) })), [], "apps/mobile/scripts/... is not the file");
  assert.deepEqual(ranFiles(runBy({ "mobile.yml": workflow([{ run, "working-directory": "${{ github.workspace }}" }], mobile) })), [A]);
  assert.deepEqual(ranFiles(runBy({ "mobile.yml": workflow([{ run: "node --test ../../scripts/ci/__tests__/a.test.mjs" }], mobile) })), [A]);
  assert.deepEqual(ranFiles(runBy({ "mobile.yml": workflow([{ run: 'node --test "${{ github.workspace }}/scripts/ci/__tests__/a.test.mjs"' }], mobile) })), [A]);
  const jobDefault = { on: { push: {} }, jobs: { check: { defaults: { run: { "working-directory": "scripts/ci" } }, steps: [{ run: "node --test __tests__/a.test.mjs" }] } } };
  assert.deepEqual(ranFiles(runBy({ "ci.yml": jobDefault })), [A]);
  assert.deepEqual(ranFiles(runBy({ "ci.yml": workflow([{ run: "cd scripts/ci\nnode --test __tests__/a.test.mjs" }]) })), [A]);
  assert.deepEqual(ranFiles(runBy({ "ci.yml": workflow([{ run: `cd e2e && node --test ${A}` }]) })), []);
  // A subshell's cd ends with the subshell; a cd to an unknown place hides what follows.
  assert.deepEqual(ranFiles(runBy({ "ci.yml": workflow([{ run: `( cd e2e && npx playwright test )\nnode --test ${A}` }]) })), [A]);
  assert.deepEqual(ranFiles(runBy({ "ci.yml": workflow([{ run: `cd "$WORK"\nnode --test ${A}` }]) })), []);
  // A directory given as an expression is unknown at every level, and never falls back to the root.
  const matrixDir = "${{ matrix.dir }}";
  assert.deepEqual(ranFiles(runBy({ "ci.yml": workflow([{ run, "working-directory": matrixDir }]) })), []);
  assert.deepEqual(ranFiles(runBy({ "ci.yml": workflow([{ run }], { defaults: { run: { "working-directory": matrixDir } } }) })), []);
  const jobUnknown = { on: { push: {} }, defaults: { run: { "working-directory": "scripts/ci" } }, jobs: { check: { defaults: { run: { "working-directory": matrixDir } }, steps: [{ run: "node --test __tests__/a.test.mjs" }] } } };
  assert.deepEqual(ranFiles(runBy({ "ci.yml": jobUnknown })), []);
  // A path written from the workspace root resolves wherever the step is.
  assert.deepEqual(ranFiles(runBy({ "ci.yml": workflow([{ run: 'cd "$WORK"\nnode --test "$GITHUB_WORKSPACE/scripts/ci/__tests__/a.test.mjs"' }]) })), [A]);
  // A package script runs in the directory whose package.json defines it.
  const readScripts = (dir) => (dir === "apps/mobile" ? { "audit:e2e": "node --test ../../scripts/__tests__/c.test.mjs" } : null);
  assert.deepEqual(ranFiles(runBy({ "mobile.yml": workflow([{ run: "npm run audit:e2e" }], mobile) }, { readScripts })), [C]);
});

test("a local composite action's steps count for the job that uses it", () => {
  const actions = { "script-selftests": { runs: { using: "composite", steps: [{ run: `node --test ${A}`, shell: "bash" }] } } };
  const runs = runBy({ "ci.yml": workflow([{ name: "Self-tests", uses: "./.github/actions/script-selftests" }]) }, { actions });
  assert.deepEqual(runs.get(A).map((r) => `${r.workflow} ${r.job} ${r.step}`), ["ci.yml check Self-tests"]);
  assert.deepEqual(ranFiles(runBy({ "ci.yml": workflow([{ uses: "actions/checkout@v4" }]) }, { actions })), []);
  const moved = { "script-selftests": { runs: { using: "composite", steps: [{ run: "node --test __tests__/a.test.mjs", shell: "bash", "working-directory": "scripts/ci" }, { run: `node --test ${B}`, shell: "bash", "working-directory": "${{ inputs.dir }}" }] } } };
  assert.deepEqual(ranFiles(runBy({ "ci.yml": workflow([{ uses: "./.github/actions/script-selftests" }]) }, { actions: moved })), [A]);
});

test("an if: condition still counts and is marked conditional", () => {
  const runs = runBy({ "ci.yml": workflow([{ run: `node --test ${A}`, if: "github.event_name == 'workflow_dispatch'" }, { run: `node --test ${B}` }]) });
  assert.equal(runs.get(A)[0].conditional, true);
  assert.equal(runs.get(B)[0].conditional, false);
});

test("an exemption needs a reason, a file that exists, and a file no job runs", () => {
  const runs = runBy({ "ci.yml": workflow([{ run: `node --test ${A}` }]) });
  const reason = "Needs a device farm that no workflow job has.";
  const check = (exempt) => kinds(evaluate({ testFiles: FILES, runs, exempt, realRuns: [] }));
  assert.deepEqual(check([{ file: B, reason }, { file: C, reason }]), []);
  assert.deepEqual(check([{ file: B, reason }]), [`unrun:${C}`]);
  assert.deepEqual(check([{ file: B, reason: "flaky" }, { file: C, reason }]), [`exempt-invalid:${B}`, `unrun:${B}`]);
  assert.deepEqual(check([{ file: B }, { file: C, reason }]), [`exempt-invalid:${B}`, `unrun:${B}`]);
  assert.deepEqual(check([{ file: B, reason }, { file: B, reason }, { file: C, reason }]), [`exempt-invalid:${B}`]);
  assert.deepEqual(check([{ file: B, reason }, { file: C, reason }, { file: "scripts/ci/__tests__/gone.test.mjs", reason }]), ["exempt-missing:scripts/ci/__tests__/gone.test.mjs"]);
  // The list cannot outlive its reason: once a job runs the file, the entry fails.
  const stale = evaluate({ testFiles: FILES, runs, exempt: [{ file: A, reason }, { file: B, reason }, { file: C, reason }], realRuns: [] });
  assert.deepEqual(kinds(stale), [`exempt-run:${A}`]);
  assert.match(formatViolation(stale[0]), /ci\.yml job check runs it/);
});

test("a tool-gated test must run in the job recorded as supplying the tool, with the variable set", () => {
  const entry = { file: A, needs: "the gitleaks binary", workflow: "gitleaks.yml", job: "scan", env: "GITLEAKS_BIN" };
  const others = `node --test ${B} ${C}`;
  const check = (workflows) => kinds(evaluate({ testFiles: FILES, runs: runBy(workflows), exempt: [], realRuns: [entry] }));
  const scan = (steps) => ({ on: { push: {} }, jobs: { scan: { steps } } });
  const ci = workflow([{ run: `node --test ${A}\n${others}` }]);
  // Running it somewhere without the tool is a skip, not the real run.
  assert.deepEqual(check({ "ci.yml": ci }), [`real-run-missing:${A}`]);
  assert.deepEqual(check({ "ci.yml": ci, "gitleaks.yml": scan([{ run: `node --test ${A}` }]) }), [`real-run-missing:${A}`]);
  assert.deepEqual(check({ "ci.yml": ci, "gitleaks.yml": scan([{ run: `GITLEAKS_BIN="\${RUNNER_TEMP}/gitleaks" node --test ${A}` }]) }), []);
  assert.deepEqual(check({ "ci.yml": ci, "gitleaks.yml": scan([{ run: `node --test ${A}`, env: { GITLEAKS_BIN: "/usr/bin/gitleaks" } }]) }), []);
  // Job-level and workflow-level env reach the step too.
  const jobEnv = { on: { push: {} }, jobs: { scan: { env: { GITLEAKS_BIN: "x" }, steps: [{ run: `node --test ${A}` }] } } };
  assert.deepEqual(check({ "ci.yml": ci, "gitleaks.yml": jobEnv }), []);
  // The variable on another command of the step does not reach this one.
  assert.deepEqual(check({ "ci.yml": ci, "gitleaks.yml": scan([{ run: `GITLEAKS_BIN=x node --version\nnode --test ${A}` }]) }), [`real-run-missing:${A}`]);
  const incomplete = evaluate({ testFiles: FILES, runs: runBy({ "ci.yml": ci }), exempt: [], realRuns: [{ file: A, workflow: "ci.yml" }, { ...entry, file: "scripts/ci/__tests__/gone.test.mjs" }] });
  assert.deepEqual(kinds(incomplete), [`real-run-invalid:${A}`, "real-run-invalid:scripts/ci/__tests__/gone.test.mjs"]);
});

test("shellCommands splits commands, groups quotes and drops comments and heredocs", () => {
  const argv = (text) => shellCommands(text).filter((c) => c.argv).map((c) => c.argv);
  assert.deepEqual(argv("a b && c 'd e' || f; g | h\ni"), [["a", "b"], ["c", "d e"], ["f"], ["g"], ["h"], ["i"]]);
  assert.deepEqual(argv('X="1 2" node --test \\\n  a.mjs \\\n  b.mjs'), [["X=1 2", "node", "--test", "a.mjs", "b.mjs"]]);
  assert.deepEqual(argv("a # b\n# c\nd#e"), [["a"], ["d#e"]]);
  assert.deepEqual(argv("cat <<-'EOF' > f\n\tnode --test x\n\tEOF\nnext"), [["cat", "<<-EOF", ">", "f"], ["next"]]);
  // An unquoted substitution is read as commands; a quoted one is one opaque word.
  assert.deepEqual(argv("v=$(node --print 1)"), [["v=$"], ["node", "--print", "1"]]);
  assert.deepEqual(argv('v="$(node --print 1)"'), [["v=$(node --print 1)"]]);
  assert.deepEqual(shellCommands("( cd x && y )"), [{ open: true }, { argv: ["cd", "x"] }, { argv: ["y"] }, { close: true }]);
  // `node x.test.mjs` runs the file; a later argument is data for it.
  const ctx = { testFiles: FILES, readScripts: () => null, runners: {} };
  assert.deepEqual(testsRunByShell(`node ${A} ${B}`, "", ctx), [{ file: A, env: [] }]);
  assert.deepEqual(testsRunByShell(`CI=1 node --experimental-strip-types --test ${A}`, "", ctx), [{ file: A, env: ["CI"] }]);
  assert.deepEqual(testsRunByShell(`pnpm exec node --test ${A}`, "", ctx), [{ file: A, env: [] }]);
  // A shell condition is not evaluated: the command inside it still counts.
  assert.deepEqual(testsRunByShell(`if [ -f x ]; then node --test ${A}; else node --test ${B}; fi`, "", ctx).map((r) => r.file), [A, B]);
  assert.deepEqual(testsRunByShell(`if ! node --test ${A}; then exit 1; fi`, "", ctx).map((r) => r.file), [A]);
});

test("every committed exemption and real-run entry is complete", () => {
  for (const e of EXEMPT) assert.ok(typeof e.file === "string" && e.reason.trim().length >= 20, `EXEMPT ${e.file} has a reason`);
  for (const r of REAL_RUNS) {
    for (const key of ["file", "needs", "workflow", "job", "env"]) assert.ok(typeof r[key] === "string" && r[key], `REAL_RUNS ${r.file} has ${key}`);
    assert.ok(fs.existsSync(path.join(REPO_ROOT, ".github", "workflows", r.workflow)), `${r.workflow} exists`);
  }
});

test("the CLI exits 1 and names each unrun file, exits 0 once a job runs it, and --list says where", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "script-tests-run-"));
  const write = (rel, body) => {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), body);
  };
  const cli = (...args) => spawnSync(process.execPath, [CLI, "--root", root, ...args], { encoding: "utf8" });
  try {
    write("scripts/__tests__/wired.test.mjs", "");
    write("scripts/smoke/__tests__/orphan.test.mjs", "");
    write("scripts/smoke/__tests__/helper.mjs", "");
    write("package.json", JSON.stringify({ scripts: { "smoke:test": 'node --test "scripts/smoke/__tests__/*.test.mjs"' } }));
    write(".github/workflows/ci.yml", "name: CI\non: { push: {} }\njobs:\n  verify-static:\n    runs-on: ubuntu-latest\n    steps:\n      - name: Self-tests\n        run: node --test scripts/__tests__/wired.test.mjs\n");
    assert.deepEqual(listTestFiles(root), ["scripts/__tests__/wired.test.mjs", "scripts/smoke/__tests__/orphan.test.mjs"]);

    const red = cli();
    assert.equal(red.status, 1, red.stderr);
    assert.match(red.stderr, /::error title=script test not run \(unrun\)::scripts\/smoke\/__tests__\/orphan\.test\.mjs/);
    assert.doesNotMatch(red.stderr, /wired\.test\.mjs/);
    assert.match(red.stderr, /1 violation\(s\)/);

    fs.appendFileSync(path.join(root, ".github/workflows/ci.yml"), "      - name: Smoke self-tests\n        run: pnpm smoke:test\n");
    const green = cli("--list");
    assert.equal(green.status, 0, green.stderr);
    assert.match(green.stdout, /scripts\/smoke\/__tests__\/orphan\.test\.mjs\n {4}ci\.yml verify-static/);
    assert.match(green.stdout, /2 script test files are each run by a workflow job/);

    const bad = cli("--nope");
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /unknown argument --nope/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
