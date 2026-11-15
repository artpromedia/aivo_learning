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
  loadShardMap,
  loadWorkspace,
  main,
  nextApps,
  testArgs,
  testablePackages,
  validateShardMap,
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

/** A throwaway workspace: { "<dir>": package.json object } under the given globs. */
function fixtureRepo(globs, packages, shardMap) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "workspace-shards-"));
  fs.writeFileSync(path.join(root, "pnpm-workspace.yaml"), `packages:\n${globs.map((g) => `  - "${g}"`).join("\n")}\n\noverrides:\n  x: "1"\n`);
  for (const [dir, pkg] of Object.entries(packages)) {
    fs.mkdirSync(path.join(root, dir), { recursive: true });
    fs.writeFileSync(path.join(root, dir, "package.json"), JSON.stringify(pkg));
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
  assert.equal(build.env.NODE_OPTIONS, "--max-old-space-size=8192");
  assert.equal(build.env.NEXT_SKIP_BUILD_CHECKS, "1");
  assert.match(build.run, /node scripts\/ci\/workspace-shards\.mjs build-args "\$\{TARGET\}"/);
  assert.match(build.run, /pnpm turbo build --concurrency=4 "\$\{args\[@\]\}"/);
  const openapi = job.steps.find((s) => s.name === "OpenAPI coverage gate (family-svc)");
  assert.equal(openapi.if, "${{ matrix.target == 'packages' }}");
  assert.ok(job.steps.indexOf(openapi) > job.steps.indexOf(build), "the OpenAPI gate runs after the build it needs");
  const next = job.steps.find((s) => s.name === "Restore Next.js build cache");
  assert.equal(next.with.path, "${{ matrix.app-dir }}/.next/cache");
  assert.match(next.with.key, /hashFiles\('pnpm-lock\.yaml'\).*github\.sha/);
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
