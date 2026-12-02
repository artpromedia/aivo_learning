// Guard for the parallel verify-test / verify-build legs of ci.yml.
//
// verify-test-shard runs the workspace suites in the groups listed in
// scripts/ci/test-shards.json; a package missing from that map would simply
// never be tested while every check stays green. This suite fails when any
// workspace package with a `test` script (other than the excluded @aivo/web,
// which has verify-web-test) is in no shard or in two, when the map names a
// package that does not exist, when ci.yml's matrices drift from the map or
// from the workspace's Next.js apps, and when the fan-ins stop failing closed.
// Pure Node + python3/PyYAML (as the other workflow tests); no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  PACKAGES_TARGET,
  buildArgs,
  buildTargets,
  deriveTestBuilds,
  loadShardMap,
  loadWorkspace,
  main,
  nextApps,
  runtimeSpecifiers,
  testArgs,
  testBuildArgs,
  testablePackages,
  validateShardMap,
  validateTestBuilds,
} from "../workspace-shards.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const SCRIPT = path.join(REPO_ROOT, "scripts", "ci", "workspace-shards.mjs");
const PYTHON = process.platform === "win32" ? "python" : "python3";

function loadWorkflow(rel) {
  const res = spawnSync(PYTHON, ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", path.join(REPO_ROOT, rel)], { encoding: "utf8" });
  assert.equal(res.status, 0, `${rel} is not valid YAML: ${res.stderr}`);
  return JSON.parse(res.stdout);
}

const JOBS = loadWorkflow(".github/workflows/ci.yml").jobs;
const WORKSPACE = loadWorkspace(REPO_ROOT);
const MAP = loadShardMap(REPO_ROOT);
const clone = (v) => JSON.parse(JSON.stringify(v));
const runText = (job) => (job.steps ?? []).map((s) => String(s.run ?? "")).join("\n");
const needsOf = (job) => (job?.needs === undefined ? [] : Array.isArray(job.needs) ? job.needs : [job.needs]);

test("cross-platform status selects the newest Mobile run even when creation timestamps tie", async () => {
  const script = JOBS["cross-platform-status"].steps.find((step) => step.uses === "actions/github-script@v7").with.script;
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
  const evaluate = new AsyncFunction("github", "context", "core", script);
  const created_at = "2026-11-16T08:53:16Z";
  const older = { id: 43834906241, created_at, status: "completed", conclusion: "cancelled", html_url: "older" };
  const newer = { id: 43834907773, created_at, status: "completed", conclusion: "success", html_url: "newer" };
  for (const conclusion of ["success", "failure", "cancelled"]) {
    for (const reverse of [false, true]) {
      const failures = [];
      const messages = [];
      const runs = [older, { ...newer, conclusion }];
      if (reverse) runs.reverse();
      await evaluate(
        { rest: { actions: { listWorkflowRuns: async () => ({ data: { workflow_runs: runs } }) } } },
        { eventName: "pull_request", payload: { pull_request: { head: { sha: "candidate" } } }, repo: { owner: "owner", repo: "repo" } },
        { setFailed: (message) => failures.push(message), info: (message) => messages.push(message) },
      );
      if (conclusion === "success") {
        assert.deepEqual(failures, []);
        assert.match(messages.join("\n"), /newer/);
      } else {
        assert.equal(failures.length, 1);
        assert.match(failures[0], new RegExp(`concluded '${conclusion}' \\(newer\\)`));
      }
    }
  }
});

/** A throwaway workspace: { "<dir>": package.json object } under the given globs. */
function fixtureRepo(globs, packages, shardMap, files = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "workspace-shards-"));
  fs.writeFileSync(path.join(root, "pnpm-workspace.yaml"), `packages:\n${globs.map((g) => `  - "${g}"`).join("\n")}\n\noverrides:\n  x: "1"\n`);
  for (const [dir, pkg] of Object.entries(packages)) {
    fs.mkdirSync(path.join(root, dir), { recursive: true });
    fs.writeFileSync(path.join(root, dir, "package.json"), JSON.stringify(pkg));
  }
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
  if (shardMap) {
    fs.mkdirSync(path.join(root, "scripts", "ci"), { recursive: true });
    fs.writeFileSync(path.join(root, "scripts", "ci", "test-shards.json"), JSON.stringify(shardMap));
  }
  return root;
}

const FIXTURE_PACKAGES = {
  "apps/web": { name: "@x/web", scripts: { test: "vitest run", build: "next build" }, dependencies: { next: "15" } },
  "apps/admin": { name: "@x/admin", scripts: { test: "vitest run", build: "next build" }, devDependencies: { next: "15" } },
  "packages/a": { name: "@x/a", scripts: { test: "vitest run", build: "tsc" } },
  "packages/b": { name: "@x/b", scripts: { test: "node --test", build: "tsc" } },
  "packages/no-tests": { name: "@x/no-tests", scripts: { build: "tsc" } },
  "packages/not-a-package": {},
  "outside/c": { name: "@x/outside", scripts: { test: "vitest run" } },
};
const FIXTURE_GLOBS = ["apps/web", "apps/admin", "packages/*"];
const FIXTURE_MAP = {
  excluded: { "@x/web": "its own job" },
  shards: [
    { id: "a-1", packages: ["@x/a"], vitestShard: "1/2" },
    { id: "a-2", packages: ["@x/a"], vitestShard: "2/2" },
    { id: "rest", packages: ["@x/b", "@x/admin"] },
  ],
};

test("discovery follows pnpm-workspace.yaml: globs + package.json, nothing outside them", () => {
  const root = fixtureRepo(FIXTURE_GLOBS, FIXTURE_PACKAGES);
  try {
    const ws = loadWorkspace(root);
    assert.deepEqual([...ws.keys()].sort(), ["@x/a", "@x/admin", "@x/b", "@x/no-tests", "@x/web"]);
    assert.deepEqual(testablePackages(ws), ["@x/a", "@x/admin", "@x/b", "@x/web"]);
    assert.deepEqual(nextApps(ws), ["@x/admin", "@x/web"]);
    assert.deepEqual(validateShardMap(FIXTURE_MAP, ws), []);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
  // The real workspace: apps/mobile is not a member (not in the globs).
  assert.ok(!WORKSPACE.has("aivo-mobile"));
  assert.ok(WORKSPACE.has("@aivo/web") && WORKSPACE.has("@aivo/db") && WORKSPACE.has("@aivo/tutor-svc"));
});

test("discovery fails closed on a workspace glob it cannot expand", () => {
  for (const glob of ["packages/**", "!packages/x", "pkg-*"]) {
    const root = fixtureRepo([glob], {});
    try {
      assert.throws(() => loadWorkspace(root), /not supported/, glob);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
});

test("the committed shard map covers every workspace test suite exactly once", () => {
  assert.deepEqual(validateShardMap(MAP, WORKSPACE), []);
  const placed = new Set(MAP.shards.flatMap((s) => s.packages));
  const expected = testablePackages(WORKSPACE).filter((name) => !(name in MAP.excluded));
  assert.deepEqual([...placed].sort(), expected);
  assert.deepEqual(Object.keys(MAP.excluded), ["@aivo/web"]);
});

test("sabotage: every way of losing or doubling a suite is refused", () => {
  const ws = WORKSPACE;
  const cases = [
    [
      "a package with a test script is in no shard",
      (m) => {
        const s = m.shards.find((x) => x.packages.includes("@aivo/tutor-svc"));
        s.packages = s.packages.filter((p) => p !== "@aivo/tutor-svc");
        if (s.packages.length === 0) m.shards.splice(m.shards.indexOf(s), 1);
      },
      /@aivo\/tutor-svc has a test script but is in no shard/,
    ],
    ["a package is in two shards", (m) => m.shards.at(-1).packages.push(m.shards.find((x) => !x.vitestShard).packages[0]), /appears in 2 shards/],
    ["the map names a package that does not exist", (m) => m.shards.at(-1).packages.push("@aivo/no-such-package"), /@aivo\/no-such-package is not a workspace package/],
    ["the map names a package without a test script", (m) => m.shards.at(-1).packages.push("@aivo/sso"), /@aivo\/sso has no test script/],
    ["the excluded web suite is also sharded", (m) => m.shards.at(-1).packages.push("@aivo/web"), /@aivo\/web is excluded/],
    ["one part of a vitest split is dropped", (m) => m.shards.splice(m.shards.findIndex((x) => x.vitestShard === "2/3"), 1), /are not exactly 1\/M\.\.M\/M/],
    ["a split shard holds a second package", (m) => m.shards.find((x) => x.vitestShard).packages.push("@aivo/brand"), /must be the only package in its shard/],
    ["a non-vitest suite is split", (m) => (m.shards.find((x) => x.id === "tutor-svc").vitestShard = "1/1"), /cannot take --shard/],
    ["two shards share an id", (m) => (m.shards[1].id = m.shards[0].id), /is used twice/],
    ["a shard is overloaded", (m) => m.shards.find((x) => x.id === "misc-3").packages.push(...m.shards.find((x) => x.id === "billing-comms").packages.splice(0)) && m.shards.splice(m.shards.findIndex((x) => x.id === "billing-comms"), 1), /exceeds budgetMinutes/],
  ];
  for (const [label, mutate, expected] of cases) {
    const m = clone(MAP);
    mutate(m);
    const errors = validateShardMap(m, ws);
    assert.ok(errors.some((e) => expected.test(e)), `${label}: expected ${expected}, got ${JSON.stringify(errors)}`);
  }

  // A new workspace package with a test script that nobody added to the map.
  const root = fixtureRepo(FIXTURE_GLOBS, { ...FIXTURE_PACKAGES, "packages/new": { name: "@x/new", scripts: { test: "vitest run" } } }, FIXTURE_MAP);
  try {
    assert.deepEqual(validateShardMap(FIXTURE_MAP, loadWorkspace(root)), ["@x/new has a test script but is in no shard (its suite would never run)"]);
    // ...and the workflow's own entry point refuses to print arguments for ANY shard.
    assert.throws(() => main(["test-args", "rest"], root), /@x\/new has a test script but is in no shard/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the CLI prints the turbo arguments each matrix entry runs, and refuses unknown entries", () => {
  assert.deepEqual(testArgs(MAP, "lesson-shell-2"), ["--filter=@aivo/lesson-shell", "--", "--shard=2/3"]);
  assert.deepEqual(testArgs(MAP, "tutor-svc"), ["--filter=@aivo/tutor-svc"]);
  const out = spawnSync(process.execPath, [SCRIPT, "test-args", "identity-svc"], { encoding: "utf8" });
  assert.equal(out.status, 0, out.stderr);
  assert.equal(out.stdout, "--filter=@aivo/identity-svc\n--filter=@aivo/db\n");
  const bad = spawnSync(process.execPath, [SCRIPT, "test-args", "no-such-shard"], { encoding: "utf8" });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /unknown test shard/);
  const badBuild = spawnSync(process.execPath, [SCRIPT, "build-args", "@aivo/db"], { encoding: "utf8" });
  assert.equal(badBuild.status, 1);
  assert.match(badBuild.stderr, /unknown build target/);
  const apps = nextApps(WORKSPACE);
  assert.deepEqual(apps, ["@aivo/help-center", "@aivo/platform-admin", "@aivo/shop", "@aivo/web"]);
  assert.deepEqual(buildArgs(WORKSPACE, PACKAGES_TARGET), apps.map((a) => `--filter=!${a}`));
  assert.deepEqual(buildArgs(WORKSPACE, "@aivo/web"), ["--filter=@aivo/web..."]);
});

// ---------------------------------------------------------------------------
// Cross-workspace test imports: a shard must build everything its tests load.
// ---------------------------------------------------------------------------

test("import scanning sees runtime imports only (not `import type`, not comments)", () => {
  const text = [
    'import { a } from "../../x/src/a.js";',
    'import type { T } from "../../y/src/t.js";',
    'export type { U } from "../../y/src/u.js";',
    'export * from "../../z/src/z.js";',
    'import "../../side/src/effect.js";',
    'const m = await import("../../dyn/src/m.js");',
    'vi.mock("../../mocked/src/m.js");',
    '// import { gone } from "../../commented/src/x.js";',
    '/* import { gone2 } from "../../commented/src/y.js"; */',
    'import {\n  b,\n  type C,\n} from "@aivo/multi";',
  ].join("\n");
  assert.deepEqual(runtimeSpecifiers(text).sort(), ["../../dyn/src/m.js", "../../mocked/src/m.js", "../../side/src/effect.js", "../../x/src/a.js", "../../z/src/z.js", "@aivo/multi"].sort());
});

test("import scanning sees modules loaded through a computed file URL (learning-svc → apps/web, assessment-svc → item-bank)", () => {
  const text = [
    'const url = new URL("../../../apps/web/src/lib/tutor-stage/completionObservation.ts", import.meta.url);',
    "const web = await import(url.href);",
    'const v = await import(pathToFileURL(path.resolve(here, "../../../packages/item-bank/scripts/validate-bank-lib.mjs")).href);',
    'const w = await import(pathToFileURL(path.join(__dirname, "../../q/src/w.js")).href);',
    // Data and directories load no build and are not module edges.
    'const bank = JSON.parse(readFileSync(new URL("../../../packages/item-bank/data/bank.json", import.meta.url), "utf8"));',
    'const dir = path.resolve(here, "../../../packages/db/drizzle/");',
  ].join("\n");
  assert.deepEqual(
    runtimeSpecifiers(text).sort(),
    ["../../../apps/web/src/lib/tutor-stage/completionObservation.ts", "../../../packages/item-bank/scripts/validate-bank-lib.mjs", "../../q/src/w.js"].sort(),
  );
  // And in the real repository those edges are in the graph.
  const derived = deriveTestBuilds(REPO_ROOT, WORKSPACE, MAP);
  for (const [name, file, workspace] of [
    ["@aivo/learning-svc", "services/learning-svc/tests/completion-wire-body.test.ts", "@aivo/web"],
    ["@aivo/assessment-svc", "services/assessment-svc/test/validate-bank-twin.test.ts", "@aivo/item-bank"],
  ]) {
    assert.ok(derived.get(name).crossImports.some((e) => e.file === file && e.workspace === workspace), `${file} → ${workspace}`);
  }
});

test("a computed-URL import of another workspace's source that loads a missing dist is refused like a static one", () => {
  const root = fixtureRepo(
    ["services/*"],
    {
      "services/p": { name: "@x/p", scripts: { test: "node --test", build: "tsc" } },
      "services/q": { name: "@x/q", scripts: { build: "tsc" }, dependencies: { "@x/r": "workspace:*" } },
      "services/r": { name: "@x/r", scripts: { build: "tsc" }, exports: { ".": { import: "./dist/index.js" } } },
    },
    { shards: [{ id: "p", packages: ["@x/p"] }] },
    {
      "services/p/tests/dyn.test.ts": 'const m = await import(new URL("../../q/src/lib.ts", import.meta.url).href);\n',
      "services/q/src/lib.ts": 'export { audit } from "@x/r";\n',
    },
  );
  try {
    const ws = loadWorkspace(root);
    assert.deepEqual(deriveTestBuilds(root, ws, loadShardMap(root)).get("@x/p").builds, ["@x/r"]);
    assert.throws(() => main(["test-build-args", "p"], root), /add "@x\/r" to testBuilds\["@x\/p"\]/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the prepare-is-build exemption holds only while the shard's install runs lifecycle scripts", () => {
  // deriveTestBuilds exempts packages whose `prepare` is their `build`
  // because `pnpm install` compiles them on every runner. If the shard's
  // install stopped running scripts, those dist trees would vanish and the
  // exemption would hide exactly the failure this map exists to prevent.
  const install = JOBS["verify-test-shard"].steps.find((s) => /pnpm install/.test(String(s.run ?? "")));
  assert.ok(install, "verify-test-shard installs with pnpm");
  assert.doesNotMatch(install.run, /--ignore-scripts/);
  for (const rel of [".npmrc", "pnpm-workspace.yaml"]) {
    const p = path.join(REPO_ROOT, rel);
    if (fs.existsSync(p)) assert.doesNotMatch(fs.readFileSync(p, "utf8"), /^\s*ignore-scripts\s*[=:]\s*true/m, `${rel} turns lifecycle scripts off`);
  }
});

/** A workspace where @x/p's test imports @x/q's SOURCE, and q's source imports @x/r (compiled dist). */
function crossImportFixture({ rPrepare = false, declare } = {}) {
  const packages = {
    "services/p": { name: "@x/p", scripts: { test: "vitest run", build: "tsc" } },
    "services/q": { name: "@x/q", scripts: { test: "vitest run", build: "tsc" }, dependencies: { "@x/r": "workspace:*" }, exports: { ".": { import: "./src/index.ts" } } },
    "services/r": { name: "@x/r", scripts: { build: "tsc", ...(rPrepare ? { prepare: "tsc" } : {}) }, exports: { ".": { types: "./dist/index.d.ts", import: "./dist/index.js" } } },
  };
  const files = {
    "services/p/tests/uses-q.test.ts": 'import { serve } from "../../q/src/server.js";\nimport type { Only } from "../../r/src/types.js";\n',
    "services/q/src/server.ts": 'import { audit } from "@x/r";\nimport { helper } from "./helper.js";\nexport const serve = () => [audit, helper];\n',
    "services/q/src/helper.ts": "export const helper = 1;\n",
    "services/q/src/index.ts": 'export * from "./server.js";\n',
    "services/r/src/index.ts": "export const audit = 1;\n",
    "services/r/src/types.ts": "export type Only = 1;\n",
  };
  const map = { shards: [{ id: "p", packages: ["@x/p"] }, { id: "q", packages: ["@x/q"] }], ...(declare ? { testBuilds: declare } : {}) };
  return { root: fixtureRepo(["services/*"], packages, map, files), map };
}

test("a test importing another workspace's source needs that source's compiled dependencies, and the map must say so", () => {
  {
    const { root, map } = crossImportFixture();
    try {
      const ws = loadWorkspace(root);
      const derived = deriveTestBuilds(root, ws, map);
      assert.deepEqual(derived.get("@x/p").builds, ["@x/r"], "p's test loads q/src/server.ts → @x/r → services/r/dist");
      assert.deepEqual(derived.get("@x/p").crossImports.map((e) => [e.file, e.workspace]), [["services/p/tests/uses-q.test.ts", "@x/q"]], "the type-only import of r is not an edge");
      assert.deepEqual(derived.get("@x/q").builds, [], "q depends on r itself: its own turbo test task builds r");
      const errors = validateTestBuilds(map, ws, root);
      assert.equal(errors.length, 1, JSON.stringify(errors));
      assert.match(errors[0], /@x\/p: its tests load @x\/r's compiled output \(services\/q\/src\/server\.ts imports "@x\/r"\).*add "@x\/r" to testBuilds\["@x\/p"\]/);
      // The workflow entry points refuse to run ANY shard on a map that misses it.
      assert.throws(() => main(["test-args", "q"], root), /testBuilds does not match/);
      assert.throws(() => main(["test-build-args", "p"], root), /testBuilds does not match/);
      assert.throws(() => main(["check"], root), /add "@x\/r" to testBuilds/);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
  {
    const { root, map } = crossImportFixture({ declare: { "@x/p": ["@x/r"] } });
    try {
      const ws = loadWorkspace(root);
      assert.deepEqual(validateTestBuilds(map, ws, root), []);
      assert.deepEqual(testBuildArgs(map, "p"), ["--filter=@x/r"]);
      assert.deepEqual(testBuildArgs(map, "q"), []);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
  {
    // A relative import of compiled output that does not exist YET (a clean
    // checkout) still counts: that build is exactly what is missing.
    const root = fixtureRepo(
      ["services/*"],
      { "services/s": { name: "@x/s", scripts: { test: "vitest run", build: "tsc" } } },
      { shards: [{ id: "s", packages: ["@x/s"] }] },
      { "services/s/tests/dist.test.ts": 'import { a } from "../dist/index.js";\n' },
    );
    try {
      const ws = loadWorkspace(root);
      assert.ok(!fs.existsSync(path.join(root, "services/s/dist")));
      assert.deepEqual(deriveTestBuilds(root, ws, loadShardMap(root)).get("@x/s").builds, ["@x/s"]);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
  {
    // A stale or needless declaration is refused too (the list stays exact).
    const { root, map } = crossImportFixture({ rPrepare: true, declare: { "@x/p": ["@x/r"], "@x/q": ["@x/r"] } });
    try {
      const errors = validateTestBuilds(map, loadWorkspace(root), root);
      assert.ok(errors.some((e) => /@x\/p: testBuilds lists @x\/r, which its tests do not load/.test(e)), "r's prepare === build: pnpm install compiles it on every runner");
      assert.ok(errors.some((e) => /@x\/q: testBuilds lists @x\/r/.test(e)), JSON.stringify(errors));
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
});

test("the committed testBuilds is exactly what the import graph needs (problem-session-svc → @aivo/audit-svc)", () => {
  const derived = deriveTestBuilds(REPO_ROOT, WORKSPACE, MAP);
  assert.deepEqual(validateTestBuilds(MAP, WORKSPACE, REPO_ROOT, derived), []);
  const needing = Object.fromEntries([...derived].filter(([, v]) => v.builds.length > 0).map(([name, v]) => [name, v.builds]));
  assert.deepEqual(needing, { "@aivo/assessment-svc": ["@aivo/audit-svc"], "@aivo/learning-svc": ["@aivo/audit-svc"], "@aivo/tutor-svc": ["@aivo/audit-svc"] });
  for (const [name, file] of [
    ["@aivo/learning-svc", "services/learning-svc/tests/problem-session-ledger-service-auth.test.ts"],
    ["@aivo/tutor-svc", "services/tutor-svc/tests/e3-homework-problem-session-complete.test.ts"],
  ]) {
    assert.ok(derived.get(name).crossImports.some((e) => e.file === file && e.workspace === "@aivo/problem-session-svc"), `${file} → problem-session-svc`);
  }
  assert.deepEqual(testBuildArgs(MAP, "learning-svc"), ["--filter=@aivo/audit-svc"]);
  assert.deepEqual(testBuildArgs(MAP, "tutor-svc"), ["--filter=@aivo/audit-svc"]);
  assert.deepEqual(testBuildArgs(MAP, "misc-1"), []);
  // Sabotage: dropping any one declaration is refused with the import that needs it.
  for (const name of Object.keys(needing)) {
    const m = clone(MAP);
    delete m.testBuilds[name];
    const errors = validateTestBuilds(m, WORKSPACE, REPO_ROOT, derived);
    assert.ok(errors.some((e) => e.startsWith(`${name}: its tests load @aivo/audit-svc's compiled output`)), `${name}: ${JSON.stringify(errors)}`);
  }
});

const TURBO = path.join(REPO_ROOT, "node_modules", ".bin", process.platform === "win32" ? "turbo.cmd" : "turbo");

/**
 * `turbo run <task> --dry=json <args>` → Map(taskId → direct dependencies)
 * of the tasks that execute. Fails loudly when turbo cannot plan. A task
 * turbo lists with the command `<NONEXISTENT>` (a package without that
 * script) executes nothing: it is left out, and an edge through it is
 * replaced by its own dependencies (turbo still runs those).
 */
function turboPlan(task, args) {
  const res = spawnSync(TURBO, ["run", task, "--dry=json", ...args], { cwd: REPO_ROOT, encoding: "utf8", maxBuffer: 256 * 1024 * 1024, env: { ...process.env, TURBO_TELEMETRY_DISABLED: "1", DO_NOT_TRACK: "1" } });
  assert.equal(res.status, 0, `turbo run ${task} --dry=json ${args.join(" ")} failed: ${res.stderr}`);
  const plan = JSON.parse(res.stdout.slice(res.stdout.indexOf("{")));
  const all = new Map(plan.tasks.map((t) => [t.taskId, t]));
  const realDeps = (ids, seen = new Set()) =>
    ids.flatMap((id) => {
      if (seen.has(id)) return [];
      seen.add(id);
      const t = all.get(id);
      return t && t.command === "<NONEXISTENT>" ? realDeps(t.dependencies ?? [], seen) : [id];
    });
  return new Map(plan.tasks.filter((t) => t.command !== "<NONEXISTENT>").map((t) => [t.taskId, [...new Set(realDeps(t.dependencies ?? []))]]));
}

test("turbo dry-runs: the shards plan exactly the single-runner task set, and every shard plans every build its tests need", () => {
  assert.ok(fs.existsSync(TURBO), "turbo is not installed (run pnpm install first; verify-static installs it)");
  // The single-runner leg before the split: `pnpm turbo test --filter='!@aivo/web'`.
  const single = turboPlan("test", ["--filter=!@aivo/web"]);
  const closure = (graph, ids) => {
    const out = new Set();
    const stack = [...ids];
    while (stack.length > 0) {
      const id = stack.pop();
      for (const dep of graph.get(id) ?? []) if (!out.has(dep)) (out.add(dep), stack.push(dep));
    }
    return out;
  };
  const derived = deriveTestBuilds(REPO_ROOT, WORKSPACE, MAP);
  const union = new Set();
  const report = [];
  for (const shard of MAP.shards) {
    const filters = testArgs(MAP, shard.id).filter((a) => a.startsWith("--filter="));
    const testPlan = new Map(turboPlan("test", filters));
    const plan = new Map(testPlan);
    const extra = testBuildArgs(MAP, shard.id);
    if (extra.length > 0) for (const [id, deps] of turboPlan("build", extra)) plan.set(id, deps);
    for (const id of plan.keys()) union.add(id);
    for (const id of plan.keys()) assert.ok(id.endsWith("#test") || id.endsWith("#build"), `${shard.id}: unexpected task ${id}`);
    // Per test task: its own turbo dependencies AND the builds the import
    // graph says its files load (derived independently of testBuilds).
    for (const name of shard.packages) {
      const testTask = `${name}#test`;
      if (!single.has(testTask)) continue; // a package whose test task turbo does not schedule (none today)
      assert.ok(plan.has(testTask), `${shard.id}: ${testTask} is not in the shard's plan`);
      const needs = closure(single, [testTask]);
      for (const b of derived.get(name).builds) {
        const id = `${b}#build`;
        assert.ok(single.has(id), `${name}'s tests need ${id}, which the single-runner leg never ran either`);
        needs.add(id);
        for (const dep of closure(single, [id])) needs.add(dep);
      }
      const missing = [...needs].filter((id) => !plan.has(id));
      assert.deepEqual(missing, [], `${shard.id}: ${testTask} needs builds its shard never runs`);
      // A dist these tests load must not be rebuilt while they run. The
      // builds under builtByInstall are compiled by `pnpm install`, so the
      // tests find them; but when the same `turbo test` also plans that
      // build for another package, tsc rewrites the files while the test
      // imports them, unless the test task waits for the build (CI run
      // 46944356044: @aivo/lesson-media#test read
      // packages/tutor-surface-protocol/dist during its rebuild and failed
      // on an undefined export). The fix is a `<package>#test` entry in
      // turbo.json whose dependsOn names the build.
      const waitsFor = closure(testPlan, [testTask]);
      const racing = derived.get(name).builtByInstall.map((b) => `${b}#build`).filter((id) => testPlan.has(id) && !waitsFor.has(id));
      assert.deepEqual(racing, [], `${shard.id}: ${testTask} can run while a dist it loads is rebuilt; add these to its dependsOn in turbo.json`);
      if (derived.get(name).builds.length > 0) report.push(`${shard.id}: ${testTask} + ${derived.get(name).builds.map((b) => `${b}#build`).join(", ")}`);
    }
  }
  assert.deepEqual([...union].sort(), [...single.keys()].sort(), "the shards' test + build tasks must be exactly the single-runner leg's");
  // The fix is visible in the plans: the two shards that failed on
  // services/problem-session-svc/node_modules/@aivo/audit-svc/dist now build it.
  for (const id of ["learning-svc", "tutor-svc"]) {
    assert.ok(turboPlan("build", testBuildArgs(MAP, id)).has("@aivo/audit-svc#build"), `${id} plans @aivo/audit-svc#build`);
    assert.ok(!turboPlan("test", testArgs(MAP, id)).has("@aivo/audit-svc#build"), `${id}: its own test plan alone does not (why testBuilds exists)`);
  }
  assert.ok(report.length >= 3, report.join("\n"));
});

test("ci.yml verify-test-shard runs exactly the shard map, in parallel with the web shards, without a database", () => {
  const job = JOBS["verify-test-shard"];
  assert.ok(job, "verify-test-shard job missing");
  assert.deepEqual(job.strategy.matrix.shard, MAP.shards.map((s) => s.id), "matrix ids must equal scripts/ci/test-shards.json ids, in order");
  assert.equal(job.strategy["fail-fast"], false);
  assert.deepEqual(needsOf(job), [], "the workspace shards must not wait for verify-web-test");
  assert.equal(job.if, undefined);
  assert.equal(job["continue-on-error"], undefined);
  assert.ok(job.steps.every((s) => !s["continue-on-error"]));
  assert.equal(job.services, undefined, "no database service: DB-gated suites skip here as before");
  assert.doesNotMatch(JSON.stringify(job), /DATABASE_URL/);
  const run = runText(job);
  const prebuild = job.steps.find((s) => s.name === "Build what this shard's tests load from other workspaces");
  const testStep = job.steps.find((s) => /^Test \(workspace suites/.test(s.name ?? ""));
  assert.ok(prebuild && testStep && job.steps.indexOf(prebuild) < job.steps.indexOf(testStep), "the shard builds what its tests load BEFORE it tests");
  assert.equal(prebuild.env.SHARD, "${{ matrix.shard }}");
  assert.equal(prebuild.if, undefined);
  assert.match(prebuild.run, /set -euo pipefail/);
  assert.match(prebuild.run, /args_text="\$\(node scripts\/ci\/workspace-shards\.mjs test-build-args "\$\{SHARD\}"\)"/);
  assert.match(prebuild.run, /pnpm turbo build "\$\{args\[@\]\}"/);
  assert.match(run, /node scripts\/ci\/workspace-shards\.mjs test-args "\$\{SHARD\}"/);
  assert.match(run, /pnpm turbo test --continue=dependencies-successful "\$\{args\[@\]\}"/);
  assert.doesNotMatch(run, /\$\{\{/, "expressions reach run blocks through env only");
});

test("ci.yml verify-build-target builds every package once and each Next.js app on its own runner", () => {
  const job = JOBS["verify-build-target"];
  assert.ok(job, "verify-build-target job missing");
  assert.equal(job.strategy["fail-fast"], false);
  const include = job.strategy.matrix.include;
  assert.deepEqual(include.map((e) => e.target).sort(), buildTargets(WORKSPACE).sort());
  for (const entry of include) {
    if (entry.target === PACKAGES_TARGET) {
      assert.equal(entry["app-dir"], "");
    } else {
      assert.equal(entry["app-dir"], WORKSPACE.get(entry.target).dir, `${entry.target} app-dir`);
    }
    assert.ok(Number.isInteger(entry.timeout) && entry.timeout > 0 && entry.timeout <= 30, `${entry.target} timeout`);
  }
  assert.equal(job["timeout-minutes"], "${{ matrix.timeout }}");
  assert.equal(job["continue-on-error"], undefined);
  assert.ok(job.steps.every((s) => !s["continue-on-error"]));
  const build = job.steps.find((s) => s.name === "Build (compiles all /api route handlers)");
  // Memory: the runners have 7.9 GB. The web build peaked at 9.1 GB under an
  // 8 GB heap ceiling with webpack's on-disk cache and lost its runner twice
  // on main (CI run 43676636033). It fits at 5 GB with the cache off, the
  // setting the E2E and k6 builds measured (e2e-realinfra.yml). The ceiling
  // and the cache switch are per target and must reach `next build`.
  assert.equal(build.env.NODE_OPTIONS, "--max-old-space-size=${{ matrix.heap-mb }}");
  assert.equal(build.env.NEXT_BUILD_CACHE, "${{ matrix.next-build-cache }}");
  for (const entry of include) {
    assert.ok(Number.isInteger(entry["heap-mb"]) && entry["heap-mb"] >= 2048 && entry["heap-mb"] <= 8192, `${entry.target} heap-mb`);
    assert.ok(["on", "off"].includes(entry["next-build-cache"]), `${entry.target} next-build-cache`);
  }
  const web = include.find((e) => e.target === "@aivo/web");
  assert.ok(web["heap-mb"] <= 5120, "the web build's heap ceiling must leave room on a 7.9 GB runner");
  assert.equal(web["next-build-cache"], "off", "the web build must not keep webpack's on-disk cache in CI");
  const turbo = JSON.parse(fs.readFileSync(new URL("../../../turbo.json", import.meta.url), "utf8"));
  assert.ok(
    [...(turbo.tasks.build.passThroughEnv ?? []), ...(turbo.tasks.build.env ?? [])].includes("NEXT_BUILD_CACHE"),
    "turbo runs tasks in strict env mode: NEXT_BUILD_CACHE must be declared on the build task or next build never sees it",
  );
  assert.match(build.run, /free -m/, "the build step prints the runner's memory");
  assert.match(build.run, /largest process peaked at %M kB/, "the build step prints its peak");
  assert.equal(build.env.NEXT_SKIP_BUILD_CHECKS, "1");
  assert.match(build.run, /node scripts\/ci\/workspace-shards\.mjs build-args "\$\{TARGET\}"/);
  assert.match(build.run, /pnpm turbo build --concurrency=4 "\$\{args\[@\]\}"/);
  const openapi = job.steps.find((s) => s.name === "OpenAPI coverage gate (family-svc)");
  assert.equal(openapi.if, "${{ matrix.target == 'packages' }}");
  assert.ok(job.steps.indexOf(openapi) > job.steps.indexOf(build), "the OpenAPI gate runs after the build it needs");
  const apiCheck = job.steps.find((s) => s.name === "API client contract drift (api:check)");
  assert.ok(apiCheck, "the packages leg runs the api-client drift check");
  assert.equal(apiCheck.if, "${{ matrix.target == 'packages' }}");
  assert.equal(apiCheck.run, "pnpm --filter @aivo/api-client run api:check");
  assert.ok(job.steps.indexOf(apiCheck) > job.steps.indexOf(build), "api:check boots the services' dist/ the build compiles");
  const next = job.steps.find((s) => s.name === "Restore Next.js build cache");
  assert.equal(next.if, "${{ matrix.app-dir != '' && matrix.next-build-cache != 'off' }}");
  assert.equal(next.with.path, "${{ matrix.app-dir }}/.next/cache");
  assert.match(next.with.key, /hashFiles\('pnpm-lock\.yaml'\).*github\.sha/);
});

// The public enquiry browser journey used to boot apps/web as `next dev`,
// whose server reached 8,062,432 kB on its own (measured 2026-11-15) on a
// 7.9 GB runner; CI run 43681613449 lost its runner in that step. The web
// app is now built first, under the web build's measured settings, and the
// journey runs `next start` on that build.
test("ci.yml real-service-journeys builds the web app for the browser journey under the web build's memory contract", () => {
  const job = JOBS["real-service-journeys"];
  assert.ok(job, "real-service-journeys job missing");
  const names = job.steps.map((s) => s.name);
  const build = job.steps.find((s) => s.name === "Build the production web app for the public enquiry browser journey");
  const journey = job.steps.find((s) => s.name === "Public enquiry form → platform lead queue (real browsers and services; no skips)");
  assert.ok(build, "the job builds the web app before the browser journey");
  assert.ok(journey, "the browser journey step is still there");
  assert.ok(names.indexOf(build.name) < names.indexOf(journey.name), "the build runs before the journey, never beside it");
  // The same contract as verify-build-target's web leg.
  const heap = /^--max-old-space-size=(\d+)$/.exec(build.env.NODE_OPTIONS ?? "");
  assert.ok(heap, "the build sets a heap ceiling");
  assert.ok(Number(heap[1]) <= 5120, "the web build's heap ceiling must leave room on a 7.9 GB runner");
  assert.equal(build.env.NEXT_BUILD_CACHE, "off", "the web build must not keep webpack's on-disk cache in CI");
  assert.equal(build.env.NEXT_SKIP_BUILD_CHECKS, "1");
  assert.equal(build.env.NEXT_BUILD_TARGET, "server", "`next start` needs the server build, not the standalone copy");
  assert.match(build.run, /pnpm --filter @aivo\/web build/);
  assert.match(build.run, /free -m[\s\S]*largest process peaked at %M kB[\s\S]*free -m/, "the build prints memory before and after and its peak");
  // The journey runs on that build, never on a dev server.
  assert.ok(build.env.NEXT_DIST_DIR, "the build names its own dist directory");
  assert.equal(journey.env.E2E_PUBLIC_ENQUIRY_WEB_DIST_DIR, build.env.NEXT_DIST_DIR, "the journey starts the build this job made");
  assert.match(journey.env.E2E_PUBLIC_ENQUIRY_REDIS_URL ?? "", /^redis:\/\/127\.0\.0\.1:6379$/);
  assert.ok(job.services?.redis, "the production rate limiter's store runs as a service");
  assert.match(journey.run, /free -m[\s\S]*largest process peaked at %M kB[\s\S]*free -m/, "the journey prints memory before and after and its peak");
  assert.match(journey.run, /while sleep 15; do[\s\S]*free -m/, "the journey samples memory while it runs");
  // Same proof as before: no retries, two cases at least, no skips.
  assert.match(journey.run, /pnpm run test:public-enquiry/);
  assert.match(journey.run, /assert-journeys-ran\.mjs "\$\{JOURNEY_RESULTS_FILE\}" \\\s*\n\s*--min 2 --runner-exit "\$\{runner_exit\}"/);
  assert.doesNotMatch(journey.run, /--retries|\|\| true/);
  assert.equal(journey["continue-on-error"], undefined);
  assert.equal(build["continue-on-error"], undefined);
});

test("ci.yml verify-static's typecheck and every verify-web-test shard print their memory peak", () => {
  const typecheck = JOBS["verify-static"].steps.find((s) => s.name === "Typecheck (incl. the frozen contract schemas)");
  assert.equal(typecheck.env.NODE_OPTIONS, "--max-old-space-size=8192");
  assert.match(typecheck.run, /free -m[\s\S]*largest process peaked at %M kB[\s\S]*pnpm turbo typecheck --concurrency=2[\s\S]*free -m/);
  const web = JOBS["verify-web-test"].steps.find((s) => s.name === "Full web unit suite — shard ${{ matrix.shard }}/4");
  assert.match(web.run, /free -m[\s\S]*largest process peaked at %M kB[\s\S]*free -m/);
});

// infra-integration's event-chain step boots apps/web as Playwright's default
// webServer (`next dev --turbopack`, 6144 MB heap) on the same 7.9 GB runner;
// it prints its peak too, and the test's failure still fails the step.
test("ci.yml infra-integration's real-infra event chain prints its memory peak and keeps the test's exit status", () => {
  const step = JOBS["infra-integration"].steps.find((s) => s.name === "Real-infra event-chain E2E (web + JetStream, blocking)");
  assert.ok(step, "the real-infra event-chain step is still there");
  assert.match(step.run, /free -m[\s\S]*largest process peaked at %M kB[\s\S]*npx playwright test tests\/realinfra[\s\S]*free -m/);
  assert.match(step.run, /\|\| status=\$\?[\s\S]*exit "\$\{status\}"\s*$/, "the step exits with the test's status");
  assert.doesNotMatch(step.run, /--retries|\|\| true/);
  assert.equal(step["continue-on-error"], undefined);
});

test("verify-test and verify-build are fail-closed fan-ins over every shard, and verify still needs both", () => {
  const fanIns = { "verify-test": ["verify-web-test", "verify-test-shard"], "verify-build": ["verify-build-target"] };
  for (const [id, legs] of Object.entries(fanIns)) {
    const job = JOBS[id];
    assert.deepEqual(needsOf(job).sort(), [...legs].sort(), `${id} needs`);
    assert.equal(job.if, "${{ always() }}", `${id} must run even when a shard fails`);
    assert.equal(job["continue-on-error"], undefined);
    const enforce = job.steps.find((s) => /fail closed/.test(s.name ?? ""));
    assert.ok(enforce, `${id} has no fail-closed step`);
    assert.equal(enforce.env.RESULTS, "${{ toJson(needs) }}");
    assert.match(enforce.run, /if \[ "\$\{result\}" = "success" \]/);
    assert.match(enforce.run, /exit 1/);
    // jq inside `< <(...)` can fail without tripping set -e, leaving the loop
    // empty and the fan-in green: parse first, and refuse an empty verdict.
    assert.doesNotMatch(enforce.run, /<\s*<\(/, `${id} must not judge shards through a process substitution`);
    if (spawnSync("bash", ["-c", "command -v jq"]).status === 0) {
      const judge = (results) => spawnSync("bash", ["-c", enforce.run], { env: { ...process.env, RESULTS: results }, encoding: "utf8" }).status;
      const ok = Object.fromEntries(legs.map((leg) => [leg, { result: "success" }]));
      assert.equal(judge(JSON.stringify(ok)), 0, `${id}: every shard success passes`);
      for (const bad of ["failure", "cancelled", "skipped"]) {
        assert.equal(judge(JSON.stringify({ ...ok, [legs.at(-1)]: { result: bad } })), 1, `${id}: a ${bad} shard fails the fan-in`);
      }
      assert.equal(judge("{}"), 1, `${id}: no results at all fails the fan-in`);
      assert.notEqual(judge("not json"), 0, `${id}: unparseable results fail the fan-in`);
    }
    if (id === "verify-test") assert.equal(enforce.if, "${{ always() }}");
  }
  const unit = runText(JOBS["verify-test"]);
  assert.ok(unit.includes("pnpm coverage:gate"));
  assert.ok(unit.includes("pnpm --filter @aivo/web i18n:check -- --strict"));
  for (const id of ["verify-static", "verify-test", "verify-build"]) assert.ok(needsOf(JOBS.verify).includes(id), `verify needs ${id}`);
  assert.equal(JOBS.verify.if, "${{ always() }}");
});

test("billing integration runs the remaining learning suites and requires learning certification", () => {
  const matrix = JOBS["billing-integration-suites"];
  assert.equal(matrix.strategy.matrix.include.find(({ leg }) => leg === "learning").packages, "");
  const learning = matrix.steps.find((step) => step.if === "matrix.leg == 'learning'");
  assert.equal(learning.run, "pnpm --filter @aivo/learning-svc test");
  assert.equal(learning.env.AIVO_REQUIRE_REAL_DB, "1");
  assert.equal(learning.env.AIVO_LEARNING_EXCLUDE_DB_CERTIFICATION, "1");

  const fanIn = JOBS["billing-integration"];
  assert.deepEqual(needsOf(fanIn).sort(), ["billing-integration-suites", "db-certification-learning"]);
  assert.equal(fanIn.if, "always()");
  const [enforce] = fanIn.steps;
  assert.equal(enforce.env.LEARNING_RESULT, "${{ needs.db-certification-learning.result }}");
  const judge = (legs, cert) => spawnSync("bash", ["-c", enforce.run], {
    env: { ...process.env, LEGS_RESULT: legs, LEARNING_RESULT: cert },
    encoding: "utf8",
  }).status;
  assert.equal(judge("success", "success"), 0);
  for (const verdict of ["failure", "cancelled", "skipped", ""]) {
    assert.equal(judge(verdict, "success"), 1);
    assert.equal(judge("success", verdict), 1);
  }
});

// T12: the three older fan-ins (ci.yml verify and db-certification,
// security.yml security-gate) judged `needs` through `done < <(... | jq ...)`,
// which stays green when jq fails. Each script is executed here against
// success / failure / cancelled / skipped / empty / unparseable results.
test("verify, db-certification and security-gate judge their legs fail closed, never through a process substitution", () => {
  const SECURITY = loadWorkflow(".github/workflows/security.yml").jobs;
  const stepOf = (job, re) => {
    const step = (job?.steps ?? []).find((s) => re.test(s.name ?? ""));
    assert.ok(step, `no step matching ${re}`);
    return step;
  };
  const gates = [
    { id: "verify", job: JOBS.verify, step: stepOf(JOBS.verify, /fail closed/) },
    { id: "db-certification", job: JOBS["db-certification"], step: stepOf(JOBS["db-certification"], /^Combine and verify/) },
    { id: "security-gate", job: SECURITY["security-gate"], step: stepOf(SECURITY["security-gate"], /fail closed/) },
  ];
  for (const { id, job, step } of gates) {
    assert.equal(job.if, "${{ always() }}", `${id} must run even when a leg fails`);
    assert.equal(step.env.RESULTS, "${{ toJson(needs) }}", `${id} reads every needs result`);
    assert.doesNotMatch(step.run, /<\s*<\(/, `${id} must not judge legs through a process substitution`);
    assert.match(step.run, /set -euo pipefail/, `${id} runs under set -e`);
  }
  if (spawnSync("bash", ["-c", "command -v jq"]).status !== 0) {
    // The fan-ins run under jq on the runner; in CI the executed half must
    // never be skipped silently.
    assert.ok(!process.env.CI, "jq is missing: the fan-in scripts cannot be executed, and CI must execute them");
    return;
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fan-in-"));
  try {
    // db-certification also runs `node .../db-certification.mjs combine`: a
    // stub node isolates the needs judgement (exit 0) or proves combine still
    // counts on its own (exit 1).
    const shim = (code) => {
      const dir = path.join(tmp, `node-${code}`);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, "node"), `#!/usr/bin/env bash\nexit ${code}\n`, { mode: 0o755 });
      return dir;
    };
    const judge = (run, results, { event = "push", node = 0 } = {}) => {
      const script = run.replaceAll("${{ github.event_name }}", event);
      return spawnSync("bash", ["-c", script], {
        cwd: tmp,
        env: { ...process.env, PATH: `${shim(node)}:${process.env.PATH}`, RESULTS: results, EXPECT_SHA: "0".repeat(40), GITHUB_STEP_SUMMARY: path.join(tmp, "summary.md") },
        encoding: "utf8",
      }).status;
    };
    for (const { id, job, step } of gates) {
      const ok = Object.fromEntries(needsOf(job).map((leg) => [leg, { result: "success" }]));
      const last = needsOf(job).at(-1);
      assert.equal(judge(step.run, JSON.stringify(ok)), 0, `${id}: every leg success passes`);
      for (const bad of ["failure", "cancelled", "skipped"]) {
        assert.equal(judge(step.run, JSON.stringify({ ...ok, [last]: { result: bad } })), 1, `${id}: a ${bad} leg fails the fan-in`);
      }
      assert.equal(judge(step.run, "{}"), 1, `${id}: no results at all fails the fan-in`);
      assert.notEqual(judge(step.run, "not json"), 0, `${id}: unparseable results fail the fan-in`);
      if (id === "db-certification") assert.equal(judge(step.run, JSON.stringify(ok), { node: 1 }), 1, "db-certification: a failed combine still fails");
      if (id === "security-gate") {
        const skippedReview = JSON.stringify({ ...ok, "dependency-review": { result: "skipped" } });
        assert.equal(judge(step.run, skippedReview, { event: "push" }), 0, "security-gate: dependency-review may skip off-PR");
        assert.equal(judge(step.run, skippedReview, { event: "pull_request" }), 1, "security-gate: dependency-review may not skip on a PR");
      }
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("every turbo / Next cache in ci.yml has its own lineage (no two jobs save one key)", () => {
  const keys = [];
  for (const [id, job] of Object.entries(JOBS)) {
    const matrixKeyed = job.strategy?.matrix !== undefined;
    for (const step of job.steps ?? []) {
      if (!String(step.uses ?? "").startsWith("actions/cache@")) continue;
      const key = String(step.with.key);
      if (matrixKeyed) assert.match(key, /\$\{\{ matrix\.(shard|target) \}\}/, `${id}: a matrix job's cache key must carry the matrix entry`);
      keys.push(`${step.with.path} ${key}`);
    }
  }
  assert.equal(new Set(keys).size, keys.length, `duplicate cache keys: ${keys.join("\n")}`);
  // A shard id must not collide with the fan-in's own lineage.
  assert.ok(!MAP.shards.some((s) => s.id === "gates"));
});
