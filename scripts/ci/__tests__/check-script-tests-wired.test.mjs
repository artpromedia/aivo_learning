// check-script-tests-wired.mjs decides which script tests a workflow job
// runs. If it credits a file that no job executes, that test goes stale again
// and nothing says so; if it misses one that is run, the build fails for no
// reason. This suite pins the resolution three ways:
//
//   1. against a real run: each scenario's step script is executed with bash
//      and the installed Node in a throwaway repository whose test files
//      record that they ran, and the check must credit exactly those files
//      (literal paths, shell and Node globs, a directory argument, Node's own
//      discovery, working directories, arrays, package.json scripts, and
//      Python unittest files run with python3);
//   2. on the workflow features that decide whether a step runs at all
//      (reusable workflows, `if: false`, composite actions, comments);
//   3. on this repository: every script test is run by a job, the record of
//      tests that cannot run in CI carries a reason per entry, and the check
//      is a blocking step of verify-static.
//
// Run: node --test scripts/ci/__tests__/check-script-tests-wired.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  MIN_REASON_LENGTH,
  REGISTRY_FILE,
  TEST_DIRS,
  analyze,
  evaluate,
  expandBraces,
  expandGlob,
  hasMagic,
  isNodeTest,
  isPythonTest,
  listTests,
  loadRegistry,
  loadWorkflows,
  resolveInRepo,
  tokenize,
  triggersOf,
} from "../check-script-tests-wired.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const CLI = path.join(ROOT, "scripts", "ci", "check-script-tests-wired.mjs");

// A test file that records that it ran (for the real-run comparison).
const RECORDING_TEST = [
  'import fs from "node:fs";',
  'import { test } from "node:test";',
  'import { fileURLToPath } from "node:url";',
  'if (process.env.RAN_LOG) fs.appendFileSync(process.env.RAN_LOG, `${fileURLToPath(import.meta.url)}\\n`);',
  'test("recorded", () => {});',
  "",
].join("\n");

const A = "scripts/__tests__/a.test.mjs";
const B = "scripts/__tests__/b.test.mjs";
const C = "scripts/ci/__tests__/c.test.mjs";
const D = "scripts/ci/__tests__/nested/d.test.mjs";
const ALL = [A, B, C, D];

/** A throwaway repository holding `files` ({ path: content }) plus the four test files. */
function repo(t, files = {}, tests = ALL) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "script-tests-wired-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const all = { ...Object.fromEntries(tests.map((f) => [f, RECORDING_TEST])), ...files };
  for (const [rel, content] of Object.entries(all)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), content);
  }
  return root;
}

const indent = (text, spaces) => text.split("\n").map((line) => " ".repeat(spaces) + line).join("\n");

/** One workflow, one job, one step that runs `script`. `step` adds keys to the step, `on` sets the trigger. */
function workflow(script, { on = "pull_request", step = "", job = "" } = {}) {
  return [
    `on: ${on}`,
    "jobs:",
    "  check:",
    "    runs-on: ubuntu-latest",
    ...(job ? [indent(job, 4)] : []),
    "    steps:",
    "      - name: tests",
    ...(step ? [indent(step, 8)] : []),
    "        run: |",
    indent(script, 10),
    "",
  ].join("\n");
}

/** The test files the check credits to a live job, for the repository at `root`. */
function credited(root) {
  const result = analyze({ root });
  return result.tests.filter((file) => result.runs.get(file).some((run) => run.live));
}

/** The test files that really execute when `script` runs in `cwd` under bash and this Node. */
function reallyRuns(root, script, cwd = "") {
  const log = path.join(root, "ran.log");
  fs.rmSync(log, { force: true });
  const env = { ...process.env, RAN_LOG: log, GITHUB_WORKSPACE: root };
  delete env.NODE_TEST_CONTEXT; // the inner `node --test` is a run of its own
  spawnSync("bash", ["-c", script], { cwd: path.join(root, cwd), env, encoding: "utf8" });
  const lines = fs.existsSync(log) ? fs.readFileSync(log, "utf8").split("\n").filter(Boolean) : [];
  return [...new Set(lines.map((abs) => path.relative(root, abs).split(path.sep).join("/")))].sort();
}

// ---------------------------------------------------------------------------
// 1. The check agrees with a real run
// ---------------------------------------------------------------------------

const PACKAGE = JSON.stringify({
  name: "fixture",
  private: true,
  scripts: {
    "test:a": "node --test scripts/__tests__/a.test.mjs",
    "test:glob": 'node --test "scripts/ci/__tests__/*.test.mjs"',
    gate: "npm run test:a && node --test scripts/__tests__/b.test.mjs",
    loop: "npm run loop:again",
    "loop:again": "true",
  },
});

const REAL_RUNS = [
  { name: "one literal path", script: `node --test ${A}`, runs: [A] },
  { name: "two paths on one line", script: `node --test ${A} ${C}`, runs: [A, C] },
  { name: "a list continued over lines", script: `node --test \\\n  ${A} \\\n  ${B} \\\n  ${C}`, runs: [A, B, C] },
  { name: "an unquoted glob (the shell expands it)", script: "node --test scripts/__tests__/*.test.mjs", runs: [A, B] },
  { name: "a quoted glob (Node expands it)", script: 'node --test "scripts/ci/__tests__/*.test.mjs"', runs: [C] },
  { name: "a quoted ** crosses directories", script: 'node --test "scripts/**/*.test.mjs"', runs: [A, B, C, D] },
  { name: "an unquoted ** is * to the shell: one level only", script: "node --test scripts/**/*.test.mjs", runs: [A, B] },
  { name: "braces", script: "node --test scripts/{ci/,}__tests__/*.test.mjs", runs: [A, B, C] },
  { name: "a single-quoted glob with a character class", script: "node --test 'scripts/__tests__/[ab].test.mjs'", runs: [A, B] },
  { name: "a glob that matches nothing", script: 'node --test "scripts/__tests__/*.spec.mjs"', runs: [] },
  { name: "a directory argument runs nothing in it", script: "node --test scripts/__tests__", runs: [] },
  { name: "a directory argument with a trailing slash", script: "node --test scripts/ci/__tests__/", runs: [] },
  { name: "a directory beside a file: the file still runs", script: `node --test scripts/__tests__ ${C}`, runs: [C] },
  { name: "no argument: Node's discovery below the working directory", script: "node --test", runs: [A, B, C, D] },
  { name: "no argument after cd", script: "cd scripts/ci && node --test", runs: [C, D] },
  { name: "options before and between the files", script: `node --test-concurrency=1 --test --test-reporter spec ${A}`, runs: [A] },
  { name: "node running a script is not the test runner", script: `node scripts/tool.mjs --test ${A}`, runs: [] },
  { name: "cd, then a relative path", script: "cd scripts\nnode --test __tests__/a.test.mjs", runs: [A] },
  { name: "cd && on one line", script: "cd scripts/ci && node --test __tests__/c.test.mjs", runs: [C] },
  { name: "a subshell's cd ends with it", script: `( cd scripts && node --test __tests__/b.test.mjs )\nnode --test ${A}`, runs: [A, B] },
  { name: "pushd and popd", script: `pushd scripts >/dev/null\nnode --test __tests__/a.test.mjs\npopd >/dev/null\nnode --test ${C}`, runs: [A, C] },
  { name: "a path that climbs back into the repository", script: "cd scripts/ci && node --test ../__tests__/b.test.mjs", runs: [B] },
  { name: "$GITHUB_WORKSPACE", script: 'cd scripts && node --test "$GITHUB_WORKSPACE/scripts/__tests__/a.test.mjs"', runs: [A] },
  { name: "an array filled by a glob", script: 'tests=(scripts/__tests__/*.test.mjs)\nnode --test "${tests[@]}"', runs: [A, B] },
  { name: "an array appended to", script: `tests=(${A})\ntests+=(${C})\nnode --test "\${tests[@]}"`, runs: [A, C] },
  { name: "a scalar variable", script: `file=${B}\nnode --test "$file"`, runs: [B] },
  { name: "an unquoted variable holding two paths", script: `files="${A} ${C}"\nnode --test $files`, runs: [A, C] },
  { name: "a for loop over a glob", script: 'for f in scripts/__tests__/*.test.mjs; do node --test "$f"; done', runs: [A, B] },
  { name: "an environment prefix", script: `FOO=1 BAR=2 node --test ${A}`, runs: [A] },
  { name: "env, timeout and time in front", script: `env FOO=1 node --test ${A}\ntimeout 120 node --test ${B}\ntime node --test ${C}`, runs: [A, B, C] },
  { name: "&&, ; and a pipe", script: `node --test ${A} && node --test ${B}; node --test ${C} | cat`, runs: [A, B, C] },
  { name: "output redirected", script: `node --test ${A} > out.log 2>&1`, runs: [A] },
  { name: "a command substitution runs its command", script: `out="$(node --test ${B})"`, runs: [B] },
  { name: "if … then", script: `if node --test ${A}; then node --test ${B}; fi`, runs: [A, B] },
  { name: "a comment names a test", script: `# node --test ${A}\ntrue`, runs: [] },
  { name: "an echo names a test", script: `echo "node --test ${A}"\necho node --test ${B} >/dev/null`, runs: [] },
  { name: "a heredoc names a test", script: `cat > note.txt <<'EOF'\nnode --test ${A}\nEOF\nnode --test ${B}`, runs: [B] },
  { name: "an indented heredoc (<<-)", script: `cat > note.txt <<-EOF\n\tnode --test ${A}\n\tEOF\nnode --test ${C}`, runs: [C] },
  { name: "a quoted string holds the command", script: `msg='node --test ${A}'\ntrue`, runs: [] },
  { name: "bash -c", script: `bash -c 'node --test ${A}'`, runs: [A] },
  { name: "a shell file is read through", script: "bash scripts/run-tests.sh", runs: [B, C], files: { "scripts/run-tests.sh": `#!/usr/bin/env bash\nset -euo pipefail\nnode --test ${B} \\\n  ${C}\n` } },
  { name: "npm run", script: "npm run --silent test:a", runs: [A], files: { "package.json": PACKAGE } },
  { name: "a package script whose glob Node expands", script: "npm run --silent test:glob", runs: [C], files: { "package.json": PACKAGE } },
  { name: "a package script that calls another", script: "npm run --silent gate", runs: [A, B], files: { "package.json": PACKAGE } },
  { name: "a package script that runs no test", script: "npm run --silent loop", runs: [], files: { "package.json": PACKAGE } },
  { name: "working-directory on the step", script: "node --test __tests__/a.test.mjs", cwd: "scripts", step: "working-directory: scripts", runs: [A] },
  { name: "working-directory, no argument", script: "node --test", cwd: "scripts/ci/__tests__/nested", step: "working-directory: scripts/ci/__tests__/nested", runs: [D] },
];

for (const scenario of REAL_RUNS) {
  test(`agrees with a real run: ${scenario.name}`, (t) => {
    const root = repo(t, {
      "scripts/tool.mjs": "process.exit(0);\n",
      ...scenario.files,
      ".github/workflows/ci.yml": workflow(scenario.script, { step: scenario.step }),
    });
    const real = reallyRuns(root, scenario.script, scenario.cwd);
    assert.deepEqual(real, [...scenario.runs].sort(), "the scenario runs what this suite says it runs (bash + this Node)");
    assert.deepEqual(credited(root), real, "the check credits exactly the files that ran");
  });
}

// A Python unittest file that records that its test method ran. E calls
// unittest.main() when run as a script; F does not.
const RECORDING_PYTHON_TEST = [
  "import os",
  "import unittest",
  "",
  "",
  "class Recorded(unittest.TestCase):",
  "    def test_recorded(self):",
  '        log = os.environ.get("RAN_LOG")',
  "        if log:",
  '            with open(log, "a", encoding="utf-8") as out:',
  '                out.write(os.path.abspath(__file__) + "\\n")',
  "",
].join("\n");
const E = "scripts/ci/__tests__/test_e.py";
const F = "scripts/__tests__/f_test.py";
const PYTHON_FILES = {
  [E]: `${RECORDING_PYTHON_TEST}\n\nif __name__ == "__main__":\n    unittest.main()\n`,
  [F]: RECORDING_PYTHON_TEST,
};

const PYTHON_RUNS = [
  { name: "python3 -m unittest with a file", script: `python3 -m unittest ${E}`, runs: [E] },
  { name: "interpreter and unittest options, two files", script: `python3 -B -m unittest -v ${E} ${F}`, runs: [E, F] },
  { name: "-k takes a value, the file still runs", script: `python3 -m unittest -k recorded ${E}`, runs: [E] },
  { name: "an unquoted glob (the shell expands it)", script: "python3 -m unittest scripts/ci/__tests__/test_*.py", runs: [E] },
  { name: "a quoted glob reaches Python as it is and names no file", script: 'python3 -m unittest "scripts/ci/__tests__/test_*.py"', runs: [] },
  { name: "after cd", script: "cd scripts/ci/__tests__ && python3 -m unittest test_e.py", runs: [E] },
  { name: "behind env", script: `env PYTHONDONTWRITEBYTECODE=1 python3 -m unittest ${E}`, runs: [E] },
  { name: "run as a script, the file calls unittest.main()", script: `python3 ${E}`, runs: [E] },
  { name: "run as a script without unittest.main(): no test runs", script: `python3 ${F}`, runs: [] },
  { name: "python3 -c is not a test run", script: `python3 -c 'import sys' ${E}`, runs: [] },
  { name: "node --test does not run a Python file", script: `node --test ${C} ${E}`, runs: [C] },
  { name: "Node's discovery takes no Python file", script: "node --test", runs: [A, B, C, D] },
  { name: "a Node test and a Python test in one step", script: `node --test ${A}\npython3 -m unittest ${F}`, runs: [A, F] },
];

for (const scenario of PYTHON_RUNS) {
  test(`agrees with a real run (Python): ${scenario.name}`, (t) => {
    const root = repo(t, { ...PYTHON_FILES, ".github/workflows/ci.yml": workflow(scenario.script) });
    const real = reallyRuns(root, scenario.script);
    assert.deepEqual(real, [...scenario.runs].sort(), "the scenario runs what this suite says it runs (bash + python3 + this Node)");
    assert.deepEqual(credited(root), real, "the check credits exactly the files that ran");
  });
}

test("unittest discovery, module names and pytest are not resolved: nothing is credited, and the step is named", (t) => {
  const cases = [
    ["python3 -m unittest discover -s scripts/ci/__tests__ -p 'test_*.py'", /unittest` discovery is not resolved/],
    ["python3 -m unittest discover scripts/__tests__", /unittest` discovery is not resolved/],
    ["python3 -m unittest", /unittest` discovery is not resolved/],
    ["python3 -m unittest scripts.ci.__tests__.test_e", /names a module, not a file/],
    [`python3 -m pytest ${E}`, /pytest is not resolved/],
    [`pytest -q ${E}`, /pytest is not resolved/],
    [`python3 ${F}`, /does not call unittest\.main\(\): none of its tests run/],
  ];
  for (const [script, expected] of cases) {
    const root = repo(t, { ...PYTHON_FILES, ".github/workflows/ci.yml": workflow(script) });
    assert.deepEqual(credited(root), [], script);
    const { notes } = analyze({ root });
    assert.equal(notes.length, 1, script);
    assert.match(notes[0].text, expected, script);
  }
  // Discovery or pytest somewhere else in the repository is not this check's business.
  for (const script of ["python3 -m unittest discover -s scripts/ops/tests -v", "cd services/x && python3 -m pytest -q", "python3 -m unittest discover -s=ml"]) {
    const root = repo(t, { ...PYTHON_FILES, "scripts/ops/tests/test_x.py": "", "services/x/test_y.py": "", ".github/workflows/ci.yml": workflow(script) });
    assert.deepEqual(analyze({ root }).notes, [], script);
    assert.deepEqual(credited(root), [], script);
  }
});

test("a directory argument is reported, with the glob to use instead", (t) => {
  const root = repo(t, { ".github/workflows/ci.yml": workflow("node --test scripts/__tests__") });
  const { notes } = analyze({ root });
  assert.equal(notes.length, 1);
  assert.match(notes[0].where, /ci\.yml job check, step "tests"/);
  assert.match(notes[0].text, /names a directory: Node 22 loads it as a module and runs none of the tests inside/);
  assert.match(notes[0].text, /scripts\/__tests__\/\*\.test\.mjs/);
});

// ---------------------------------------------------------------------------
// 2. What the check follows without running it, and what it refuses to assume
// ---------------------------------------------------------------------------

test("pnpm and yarn scripts are followed like npm's, with their flags", (t) => {
  for (const [call, expected] of [
    ["pnpm test:a", [A]],
    ["pnpm run test:a", [A]],
    ["pnpm -s test:a", [A]],
    ["pnpm --silent run gate", [A, B]],
    ["yarn test:a", [A]],
    ["yarn run gate", [A, B]],
    ["npm test", [C]],
    ["pnpm test", [C]],
    ["pnpm run test:a -- --test-reporter=dot", [A]],
    ["pnpm exec node --test scripts/__tests__/b.test.mjs", [B]],
    ["npx tsx --test scripts/__tests__/b.test.mjs", [B]],
    ["pnpm tsx --test scripts/__tests__/b.test.mjs", [B]],
    ["time -p node --test scripts/__tests__/b.test.mjs", [B]],
    ["pnpm --dir tools check", [D]],
    ["pnpm -C tools check", [D]],
    ["npm --prefix tools run check", [D]],
    // Not enumerable from here: which packages a filter selects, a script that does not exist, pnpm's own commands.
    ["pnpm --filter @x/y test:a", []],
    ["pnpm -r test:a", []],
    ["pnpm no-such-script", []],
    ["pnpm install", []],
  ]) {
    const root = repo(t, {
      "package.json": JSON.stringify({ scripts: { ...JSON.parse(PACKAGE).scripts, gate: "pnpm run test:a && node --test scripts/__tests__/b.test.mjs", test: `node --test ${C}`, install: `node --test ${A}` } }),
      "tools/package.json": JSON.stringify({ scripts: { check: "node --test ../scripts/ci/__tests__/nested/d.test.mjs" } }),
      ".github/workflows/ci.yml": workflow(call),
    });
    assert.deepEqual(credited(root), expected, call);
  }
});

test("package scripts that call each other in a circle end", (t) => {
  const root = repo(t, {
    "package.json": JSON.stringify({ scripts: { ping: `pnpm pong && node --test ${A}`, pong: "pnpm ping" } }),
    ".github/workflows/ci.yml": workflow("pnpm ping"),
  });
  assert.deepEqual(credited(root), [A]);
});

test("a package script that no workflow calls leaves its tests unwired, and the failure names the script", (t) => {
  const root = repo(t, {
    "package.json": JSON.stringify({ scripts: { "gate:meta": 'node --test "scripts/__tests__/*.test.mjs"', lint: "eslint ." } }),
    ".github/workflows/ci.yml": workflow(`pnpm lint\nnode --test ${C} ${D}`),
  });
  const verdict = evaluate(analyze({ root }), loadRegistry(path.join(root, REGISTRY_FILE)));
  assert.equal(verdict.ok, false);
  assert.deepEqual(verdict.orphans.map((o) => o.file), [A, B]);
  for (const orphan of verdict.orphans) assert.match(orphan.hints.join("\n"), /package\.json script "gate:meta" runs it, but no workflow job calls that script/);
});

test("the working directory comes from the step, the job defaults or the workflow defaults", (t) => {
  const run = "node --test __tests__/a.test.mjs";
  for (const [label, text, expected] of [
    ["step", workflow(run, { step: "working-directory: scripts" }), [A]],
    ["job defaults", workflow(run, { job: "defaults:\n  run:\n    working-directory: scripts" }), [A]],
    ["workflow defaults", `defaults:\n  run:\n    working-directory: scripts\n${workflow(run)}`, [A]],
    ["step over job defaults", workflow("node --test __tests__/c.test.mjs", { step: "working-directory: scripts/ci", job: "defaults:\n  run:\n    working-directory: scripts" }), [C]],
    ["the workspace expression", workflow(`node --test ${B}`, { step: "working-directory: ${{ github.workspace }}", job: "defaults:\n  run:\n    working-directory: scripts" }), [B]],
    ["a path under the workspace expression", workflow(run, { step: "working-directory: ${{ github.workspace }}/scripts" }), [A]],
    ["the workspace expression in an argument", workflow("node --test ${{ github.workspace }}/scripts/__tests__/b.test.mjs", { step: "working-directory: scripts/ci" }), [B]],
    ["no working directory: the path does not exist from the root", workflow(run), []],
    ["a directory only known at run time", workflow(`node --test ${A}`, { step: "working-directory: ${{ matrix.dir }}" }), []],
    ["cd to a runtime value", workflow(`cd "$SOMEWHERE"\nnode --test ${A}`), []],
    ["cd to a directory that is not there", workflow(`cd missing\nnode --test ${A}`), []],
    ["a path that leaves the checkout", workflow("node --test ../outside/scripts/__tests__/a.test.mjs"), []],
  ]) {
    const root = repo(t, { ".github/workflows/ci.yml": text });
    assert.deepEqual(credited(root), expected, label);
  }
});

test("literal env values are substituted; a value from an expression is not guessed", (t) => {
  const literal = repo(t, { ".github/workflows/ci.yml": workflow('node --test "$TESTS"', { step: `env:\n  TESTS: ${A}` }) });
  assert.deepEqual(credited(literal), [A]);

  const runtime = repo(t, { ".github/workflows/ci.yml": workflow('node --test "$TESTS" "${{ inputs.file }}"', { step: "env:\n  TESTS: ${{ inputs.tests }}" }) });
  const result = analyze({ root: runtime });
  assert.deepEqual(credited(runtime), []);
  assert.equal(result.notes.length, 1, "both runtime arguments are one kind of note for this step");
  assert.match(result.notes[0].text, /built at run time .* credits no file/);
});

test("files piped to xargs are known only at run time: nothing is credited, and the step is named", (t) => {
  const root = repo(t, { ".github/workflows/ci.yml": workflow("find scripts -name '*.test.mjs' | xargs node --test\nls scripts/__tests__ | xargs -n 1 echo") });
  assert.deepEqual(credited(root), [], "not Node's discovery: the files come from find");
  const { notes } = analyze({ root });
  assert.equal(notes.length, 1);
  assert.match(notes[0].text, /xargs … node --test` takes its files from standard input at run time/);
});

test("an option whose value is an expression is still an option", (t) => {
  const root = repo(t, { ".github/workflows/ci.yml": workflow(`node --test --test-reporter-destination=\${{ runner.temp }}/report.json ${A}`) });
  assert.deepEqual(credited(root), [A]);
  assert.deepEqual(analyze({ root }).notes, []);
});

test("only jobs that can run count: reusable workflows, `if: false`, other shells", (t) => {
  const reusable = `on:\n  workflow_call:\njobs:\n  inner:\n    runs-on: ubuntu-latest\n    steps:\n      - run: node --test ${A}\n`;
  const caller = (uses) => `on:\n  push:\n  schedule:\n    - cron: "0 3 * * *"\njobs:\n  call:\n    uses: ${uses}\n`;

  const uncalled = repo(t, { ".github/workflows/reusable.yml": reusable, ".github/workflows/ci.yml": workflow(`node --test ${B} ${C} ${D}`) });
  const verdict = evaluate(analyze({ root: uncalled }), loadRegistry(path.join(uncalled, REGISTRY_FILE)));
  assert.deepEqual(verdict.orphans.map((o) => o.file), [A]);
  assert.match(verdict.orphans[0].hints.join("\n"), /reusable\.yml job inner names it, but never runs: no triggered workflow calls reusable\.yml/);

  const called = repo(t, { ".github/workflows/reusable.yml": reusable, ".github/workflows/nightly.yml": caller("./.github/workflows/reusable.yml") });
  const runs = analyze({ root: called }).runs.get(A);
  assert.equal(runs.length, 1);
  assert.deepEqual({ workflow: runs[0].workflow, job: runs[0].job, live: runs[0].live, events: runs[0].events }, { workflow: "reusable.yml", job: "inner", live: true, events: ["push", "schedule"] });

  const viaTwo = repo(t, {
    ".github/workflows/reusable.yml": reusable,
    ".github/workflows/middle.yml": "on:\n  workflow_call:\njobs:\n  hop:\n    uses: ./.github/workflows/reusable.yml\n",
    ".github/workflows/top.yml": "on: pull_request\njobs:\n  call:\n    uses: ./.github/workflows/middle.yml\n",
  });
  assert.deepEqual(credited(viaTwo), [A]);

  const calledByDeadJob = repo(t, { ".github/workflows/reusable.yml": reusable, ".github/workflows/top.yml": "on: push\njobs:\n  call:\n    if: false\n    uses: ./.github/workflows/reusable.yml\n" });
  assert.deepEqual(credited(calledByDeadJob), []);

  for (const [label, text] of [
    ["job if: false", workflow(`node --test ${A}`, { job: "if: false" })],
    ["job if: ${{ false }}", workflow(`node --test ${A}`, { job: "if: ${{ false }}" })],
    ["step if: false", workflow(`node --test ${A}`, { step: "if: false" })],
    ["a python step", workflow(`node --test ${A}`, { step: "shell: python" })],
  ]) {
    assert.deepEqual(credited(repo(t, { ".github/workflows/ci.yml": text })), [], label);
  }
  // A condition that is not the literal false may hold, so the step counts.
  assert.deepEqual(credited(repo(t, { ".github/workflows/ci.yml": workflow(`node --test ${A}`, { step: "if: github.event_name == 'push'" }) })), [A]);
});

test("a local composite action's run steps count for the job that uses it", (t) => {
  const root = repo(t, {
    ".github/actions/selftest/action.yml": `name: selftest\nruns:\n  using: composite\n  steps:\n    - shell: bash\n      run: node --test ${A}\n    - shell: bash\n      working-directory: scripts/ci\n      run: node --test __tests__/c.test.mjs\n`,
    ".github/workflows/ci.yml": "on: pull_request\njobs:\n  check:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - name: self-tests\n        uses: ./.github/actions/selftest\n",
  });
  assert.deepEqual(credited(root), [A, C]);
  assert.match(analyze({ root }).runs.get(A)[0].step, /^self-tests › /);
});

test("which events start the workflows that run a test is reported, not failed", (t) => {
  const root = repo(t, {
    ".github/workflows/ci.yml": workflow(`node --test ${A}`),
    ".github/workflows/deploy.yml": workflow(`node --test ${A} ${B}`, { on: "workflow_dispatch" }),
    ".github/workflows/nightly.yml": workflow(`node --test ${C} ${D}`, { on: "[push, schedule]" }),
  });
  const verdict = evaluate(analyze({ root }), loadRegistry(path.join(root, REGISTRY_FILE)));
  assert.equal(verdict.ok, true);
  assert.deepEqual(verdict.outsidePullRequests, [B, C, D]);
});

test("triggersOf reads every form of `on`, including PyYAML's `true` key", () => {
  assert.deepEqual(triggersOf({ on: "push" }), ["push"]);
  assert.deepEqual(triggersOf({ on: ["push", "pull_request"] }), ["push", "pull_request"]);
  assert.deepEqual(triggersOf({ true: { workflow_call: null, schedule: [] } }), ["workflow_call", "schedule"]);
  assert.deepEqual(triggersOf({}), []);
});

// ---------------------------------------------------------------------------
// The pieces
// ---------------------------------------------------------------------------

test("tokenize: quotes, continuations, comments, heredocs and redirections", () => {
  const words = (src) =>
    tokenize(src).map((token) => (token.t === "word" ? token.parts.map((p) => (p.k === "lit" ? p.text : p.k === "var" ? `$${p.name}` : `<${p.k}>`)).join("") : token.t === "op" ? token.v : `<${token.t}>`));
  assert.deepEqual(words("node --test a.mjs \\\n  b.mjs"), ["node", "--test", "a.mjs", "b.mjs"]);
  assert.deepEqual(words("a 'b c' \"d $e\" f\\ g"), ["a", "b c", "d $e", "f g"]);
  assert.deepEqual(words("a # b c\nd"), ["a", "\n", "d"]);
  assert.deepEqual(words("a#b"), ["a#b"], "# inside a word is not a comment");
  assert.deepEqual(words("a && b || c; d | e"), ["a", "&&", "b", "||", "c", ";", "d", "|", "e"]);
  assert.deepEqual(words("cat <<EOF\nnode --test x\nEOF\nnext"), ["cat", "\n", "next"]);
  assert.deepEqual(words("a > out 2>&1 < in"), ["a", "<redir>", "out", "<redir>", "1", "<redir>", "in"]);
  assert.deepEqual(words('x="$(node --test a)" y=`b`'), ["x=<cmdsub>", "y=<cmdsub>"]);
  assert.deepEqual(words("echo ${x:-y} $((1 + 2)) $1 ${a[@]}"), ["echo", "<unknown>", "<unknown>", "<unknown>", "$a"]);
  assert.deepEqual(words("( a ) && b"), ["(", "a", ")", "&&", "b"]);
  const array = tokenize("tests=(a 'b c')")[0];
  assert.deepEqual({ t: array.t, name: array.name, append: array.append, words: array.words.length }, { t: "array", name: "tests", append: false, words: 2 });
});

test("globs: braces, magic and the two engines", (t) => {
  assert.deepEqual(expandBraces("a/{b,c}/d"), ["a/b/d", "a/c/d"]);
  assert.deepEqual(expandBraces("{a,b{c,d}}"), ["a", "bc", "bd"]);
  assert.deepEqual(expandBraces("a/{b}/c"), ["a/{b}/c"], "one alternative is literal");
  assert.equal(hasMagic("a/*.mjs"), true);
  assert.equal(hasMagic("a/\\*.mjs"), false);
  assert.equal(hasMagic("a/b.mjs"), false);
  assert.equal(hasMagic("a/{b,c}"), true);

  const root = repo(t, { "scripts/__tests__/.hidden.test.mjs": "", "scripts/__tests__/node_modules/x/y.test.mjs": "" });
  const paths = (pattern, globstar) => expandGlob(root, pattern, { globstar }).map((m) => m.path);
  assert.deepEqual(paths("scripts/__tests__/*.test.mjs", false), [A, B], "a leading dot is not matched by *");
  assert.deepEqual(paths("scripts/**/*.test.mjs", false), [A, B]);
  assert.deepEqual(paths("scripts/**/*.test.mjs", true), [A, B, C, D], "** skips node_modules and dot directories");
  assert.deepEqual(paths("scripts/__tests__/?.test.mjs", true), [A, B]);
  assert.deepEqual(paths("scripts/__tests__/[!a].test.mjs", true), [B]);
  assert.deepEqual(expandGlob(root, "scripts/__tests__", { globstar: true }), [{ path: "scripts/__tests__", kind: "dir" }]);
  assert.deepEqual(paths("scripts/__tests__/missing.test.mjs", true), []);
});

test("resolveInRepo keeps a path inside the checkout or returns null", () => {
  assert.equal(resolveInRepo("", "scripts/a"), "scripts/a");
  assert.equal(resolveInRepo("scripts/ci", "../__tests__/./a"), "scripts/__tests__/a");
  assert.equal(resolveInRepo("scripts", "../.."), null);
  assert.equal(resolveInRepo("", "/etc/passwd"), null);
  assert.equal(resolveInRepo(null, "scripts/a"), null, "an unknown working directory places nothing");
});

// ---------------------------------------------------------------------------
// The record of tests that cannot run in CI
// ---------------------------------------------------------------------------

function cli(root, ...args) {
  const res = spawnSync(process.execPath, [CLI, "--root", root, ...args], { encoding: "utf8" });
  return { code: res.status, text: `${res.stdout}${res.stderr}` };
}

test("an unwired test fails the check and is listed; wiring it passes", (t) => {
  const root = repo(t, { ".github/workflows/ci.yml": workflow(`node --test ${A} ${B} ${C}`) });
  const failed = cli(root);
  assert.equal(failed.code, 1);
  assert.match(failed.text, /FAIL: 1 test file\(s\) are run by no workflow job:\n {2}scripts\/ci\/__tests__\/nested\/d\.test\.mjs/);
  assert.match(failed.text, /3 run by at least one workflow job/);

  fs.writeFileSync(path.join(root, ".github/workflows/ci.yml"), workflow('node --test "scripts/**/*.test.mjs"'));
  const passed = cli(root);
  assert.equal(passed.code, 0, passed.text);
  assert.match(passed.text, /4 run by at least one workflow job/);
  assert.match(passed.text, /OK: every script test is run by a workflow job/);
});

test("a recorded test is excused only with a reason, and the reason is printed on every run", (t) => {
  const reason = "needs the vendor's licensed emulator, which no hosted runner may install";
  const root = repo(t, {
    ".github/workflows/ci.yml": workflow(`node --test ${A} ${B} ${C}`),
    [REGISTRY_FILE]: JSON.stringify({ notRunInCi: [{ file: D, reason }] }),
  });
  const excused = cli(root);
  assert.equal(excused.code, 0, excused.text);
  assert.match(excused.text, /1 recorded in scripts\/ci\/script-tests-not-in-ci\.json as not runnable in CI\. No job runs these:/);
  assert.ok(excused.text.includes(`${D}\n      reason: ${reason}`), "the entry and its reason are printed");

  const write = (entries) => fs.writeFileSync(path.join(root, REGISTRY_FILE), JSON.stringify({ notRunInCi: entries }));
  for (const [label, entries, expected] of [
    ["no reason", [{ file: D }], /recorded as not run in CI without a reason/],
    ["an empty reason", [{ file: D, reason: "   " }], /recorded as not run in CI without a reason/],
    ["a placeholder reason", [{ file: D, reason: "todo" }], /recorded as not run in CI without a reason/],
    ["a file a job runs", [{ file: D, reason }, { file: A, reason }], /a\.test\.mjs is recorded as not run in CI, but ci\.yml job check runs it \(remove the entry\)/],
    ["a file that is gone", [{ file: D, reason }, { file: "scripts/__tests__/gone.test.mjs", reason }], /gone\.test\.mjs is recorded as not run in CI but is not a test file under/],
    ["the same file twice", [{ file: D, reason }, { file: D, reason }], /recorded twice/],
    ["an entry that is not an object", ["scripts/x.test.mjs"], /must be \{ "file"/],
  ]) {
    write(entries);
    const res = cli(root);
    assert.equal(res.code, 1, label);
    assert.match(res.text, expected, label);
  }
  assert.ok("todo".length < MIN_REASON_LENGTH);

  fs.writeFileSync(path.join(root, REGISTRY_FILE), "{ not json");
  assert.match(cli(root).text, /is not valid JSON/);
  fs.writeFileSync(path.join(root, REGISTRY_FILE), JSON.stringify({ allow: [D] }));
  const wrongShape = cli(root);
  assert.equal(wrongShape.code, 1);
  assert.match(wrongShape.text, /"notRunInCi" must be an array/);

  // A recorded test with no reason is still listed as unwired, not hidden.
  write([{ file: D }]);
  assert.match(cli(root).text, /FAIL: 1 test file\(s\) are run by no workflow job:\n {2}scripts\/ci\/__tests__\/nested\/d\.test\.mjs/);
});

test("--list and --json report every test with the jobs that run it", (t) => {
  const root = repo(t, { "package.json": PACKAGE.replaceAll("npm run", "pnpm run"), ".github/workflows/ci.yml": workflow(`pnpm gate\nnode --test ${C}`) });
  const list = cli(root, "--list");
  assert.equal(list.code, 1);
  assert.match(list.text, /scripts\/__tests__\/a\.test\.mjs\n {4}ci\.yml job check, step "tests" \(via pnpm gate → pnpm test:a\) \[pull_request\]/);
  assert.match(list.text, /nested\/d\.test\.mjs\n {4}\(no job runs it\)/);

  const json = JSON.parse(cli(root, "--json").text);
  assert.equal(json.ok, false);
  assert.deepEqual(json.orphans.map((o) => o.file), [D]);
  assert.deepEqual(json.tests.find((entry) => entry.file === B).runs.map((r) => r.via), ["pnpm gate"]);
});

test("only *.test.mjs and Python unittest files under the two folders are counted", (t) => {
  const root = repo(t, {
    "scripts/__tests__/helper.mjs": "",
    "scripts/__tests__/x.test.ts": "",
    "scripts/release/__tests__/other.test.mjs": "",
    "scripts/ci/__tests__/fixtures/data.json": "{}",
    "scripts/ci/__tests__/helper.py": "",
    "scripts/ci/__tests__/conftest.py": "",
    "scripts/ci/__tests__/__pycache__/test_e.cpython-312.pyc": "",
    "scripts/release/__tests__/test_other.py": "",
    ...PYTHON_FILES,
  });
  assert.deepEqual(listTests(root), [...ALL, E, F].sort());
  assert.deepEqual(TEST_DIRS, ["scripts/ci/__tests__", "scripts/__tests__"]);
  assert.ok(isNodeTest(A) && !isNodeTest(E) && isPythonTest(E) && isPythonTest(F) && !isPythonTest(A));
  assert.ok(!isPythonTest("scripts/ci/__tests__/test_.py") && !isPythonTest("scripts/ci/__tests__/latest.py"));
});

// ---------------------------------------------------------------------------
// 3. This repository
// ---------------------------------------------------------------------------

test("this repository: every script test is run by a workflow job", () => {
  const result = analyze({ root: ROOT });
  const verdict = evaluate(result, loadRegistry(path.join(ROOT, REGISTRY_FILE)));
  assert.ok(result.tests.length >= 129, `the two folders hold the script tests (found ${result.tests.length})`);
  assert.ok(result.tests.includes("scripts/ci/__tests__/check-script-tests-wired.test.mjs"), "this suite is one of them");
  assert.deepEqual(verdict.problems, []);
  assert.deepEqual(verdict.orphans.map((o) => o.file), [], "run each from a job (see the check's output for where)");
  for (const { file, reason } of verdict.recorded) assert.ok(reason.length >= MIN_REASON_LENGTH, `${file} carries its reason`);
  assert.deepEqual(result.notes.filter((n) => /names a directory/.test(n.text)), [], "no workflow passes a directory to node --test");
});

test("this repository: the check is a blocking step of verify-static", () => {
  const ci = loadWorkflows(ROOT)["ci.yml"];
  assert.ok(triggersOf(ci).includes("pull_request"), "ci.yml runs on pull requests");
  const steps = ci.jobs["verify-static"].steps;
  const check = steps.filter((s) => typeof s.run === "string" && /node scripts\/ci\/check-script-tests-wired\.mjs(\s|$)/m.test(s.run));
  assert.equal(check.length, 1, "exactly one verify-static step runs the check");
  assert.equal(check[0]["continue-on-error"], undefined, "the check blocks");
  assert.equal(check[0].if, undefined, "the check runs unconditionally");
  assert.equal(ci.jobs["verify-static"]["continue-on-error"], undefined);
  assert.match(check[0].run, /node --test scripts\/ci\/__tests__\/check-script-tests-wired\.test\.mjs/, "its self-test runs in the same step");
});
