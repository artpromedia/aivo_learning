/**
 * The Mobile E2E binary is reused from the Actions cache when its inputs are
 * unchanged (scripts/ci/mobile-binary-fingerprint.mjs). A wrong hit would put
 * another commit's binary under this commit's certification, so these tests
 * hold three things:
 *
 *   1. the fingerprint moves with every input and stays put for what is not
 *      one (a temporary repository, so the cases are exact);
 *   2. what the fingerprint leaves out really is not an input of THIS
 *      repository's build: no excluded directory holds a package the app can
 *      import, no source file reaches into one, and no build-only step names
 *      an excluded file;
 *   3. the workflow restores and saves under the same key, builds whenever
 *      there is no exact hit, and ships the stored binary's own identity.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CACHE_EPOCH, NON_INPUT_PREFIXES, WORKFLOW_PATH, environmentInputs, fingerprint, inputListing, workflowBuildSlice } from "../mobile-binary-fingerprint.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const isNonInput = (file) => file !== WORKFLOW_PATH && NON_INPUT_PREFIXES.some(([prefix]) => file.startsWith(prefix));

function loadWorkflow() {
  const parsed = spawnSync(
    "python3",
    ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", path.join(ROOT, WORKFLOW_PATH)],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  assert.equal(parsed.status, 0, parsed.stderr);
  return JSON.parse(parsed.stdout);
}

// ── 1. the fingerprint itself ────────────────────────────────────────────────

function scratchRepo() {
  const dir = mkdtempSync(path.join(tmpdir(), "binary-fingerprint-"));
  const git = (...args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" });
  const write = (file, content) => {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), content);
  };
  const commit = (message) => {
    git("add", "-A");
    git("-c", "user.email=test@example.test", "-c", "user.name=test", "commit", "-q", "--allow-empty", "-m", message);
  };
  git("init", "-q");
  write(WORKFLOW_PATH, "name: Mobile E2E\n");
  write("apps/mobile/App.tsx", "export default 1;\n");
  write("apps/mobile/scripts/gradle-maven-central-mirror.init.gradle", "// mirror\n");
  write("apps/mobile/scripts/e2e-plan.mjs", "export const plan = 1;\n");
  write("apps/mobile/.maestro/flows/login-parent.yaml", "appId: x\n---\n- launchApp\n");
  write("apps/mobile/src/__tests__/a.test.ts", "test\n");
  write("apps/web/src/lib/shared.ts", "export const shared = 1;\n");
  write("packages/lesson-shell/src/index.ts", "export const shell = 1;\n");
  write("services/learning-svc/src/index.ts", "export const svc = 1;\n");
  write("docs/readme.md", "# docs\n");
  write("scripts/ci/tool.mjs", "export {};\n");
  write(".github/workflows/ci.yml", "name: CI\n");
  write("package.json", "{}\n");
  write("pnpm-lock.yaml", "lockfileVersion: 9\n");
  commit("base");
  return { dir, write, commit };
}

const ENV = { EXPO_PUBLIC_API_URL: "https://staging.example.test", ImageOS: "ubuntu24", ImageVersion: "20261101.1" };
const keyOf = (dir, platform = "android", env = ENV) => fingerprint({ platform, repo: dir, env }).key;

test("the fingerprint moves with every input of the binary", () => {
  const repo = scratchRepo();
  try {
    let previous = keyOf(repo.dir);
    assert.match(previous, /^[0-9a-f]{40}$/);
    assert.equal(keyOf(repo.dir), previous, "the same commit and environment give the same key");
    const inputs = [
      ["apps/mobile/App.tsx", "export default 2;\n", "app source"],
      ["apps/web/src/lib/shared.ts", "export const shared = 2;\n", "the web data layer the bundle imports"],
      ["packages/lesson-shell/src/index.ts", "export const shell = 2;\n", "a workspace package the bundle imports"],
      ["apps/mobile/scripts/gradle-maven-central-mirror.init.gradle", "// mirror 2\n", "a script the Gradle build reads"],
      ["pnpm-lock.yaml", "lockfileVersion: 9\n# changed\n", "a lockfile"],
      ["package.json", "{ \"x\": 1 }\n", "a root manifest"],
      [WORKFLOW_PATH, "name: Mobile E2E\n# build flags changed\n", "the workflow that defines the build"],
      ["apps/mobile/assets/icon.png", "png", "a new file anywhere that is not excluded"],
      ["some-new-top-level-dir/file.txt", "new", "a new top-level directory (an input until excluded)"],
    ];
    for (const [file, content, what] of inputs) {
      repo.write(file, content);
      repo.commit(`change ${file}`);
      const next = keyOf(repo.dir);
      assert.notEqual(next, previous, `changing ${what} must change the key`);
      previous = next;
    }
  } finally {
    rmSync(repo.dir, { recursive: true, force: true });
  }
});

test("the fingerprint stays put for flows, the E2E harness, services, docs and tooling", () => {
  const repo = scratchRepo();
  try {
    const base = keyOf(repo.dir);
    const nonInputs = [
      ["apps/mobile/.maestro/flows/login-parent.yaml", "appId: x\n---\n- launchApp\n- tapOn: y\n"],
      ["apps/mobile/.maestro/helpers/new-helper.yaml", "appId: x\n---\n- back\n"],
      ["apps/mobile/scripts/e2e-plan.mjs", "export const plan = 2;\n"],
      ["apps/mobile/scripts/run-maestro-flows.mjs", "export {};\n"],
      ["apps/mobile/src/__tests__/a.test.ts", "test 2\n"],
      ["apps/mobile/store/en-US/description.txt", "listing copy\n"],
      ["apps/help-center/src/app/page.tsx", "export default null;\n"],
      ["apps/platform-admin/src/app/page.tsx", "export default null;\n"],
      ["apps/shop/src/app/page.tsx", "export default null;\n"],
      ["apps/web/src/app/api/health/route.ts", "export const GET = () => new Response('ok');\n"],
      ["apps/web/scripts/check.mjs", "export {};\n"],
      ["apps/web/src/test/setup.ts", "export {};\n"],
      ["services/learning-svc/src/index.ts", "export const svc = 2;\n"],
      ["docs/readme.md", "# docs 2\n"],
      ["scripts/ci/tool.mjs", "export const x = 1;\n"],
      [".github/workflows/ci.yml", "name: CI 2\n"],
      ["infra/k8s/base/cm.yaml", "a: b\n"],
      ["e2e/tests/x.spec.ts", "test\n"],
    ];
    for (const [file, content] of nonInputs) {
      repo.write(file, content);
      repo.commit(`change ${file}`);
      assert.equal(keyOf(repo.dir), base, `${file} is not an input of the binary`);
    }
  } finally {
    rmSync(repo.dir, { recursive: true, force: true });
  }
});

test("workflow hashing scopes mobile-e2e.yml to shared top-level build config and the platform's own build job", () => {
  const repo = scratchRepo();
  const renderWorkflow = ({
    topEnv = "NODE_OPTIONS: --max-old-space-size=4096",
    androidRun = "gradle assembleRelease",
    iosRun = "xcodebuild -scheme Aivo",
    e2eRun = "node run-maestro-flows.mjs --lease-wait-seconds 1800",
  } = {}) =>
    [
      "name: Mobile E2E",
      "on:",
      "  schedule:",
      "    - cron: '0 4 * * *'",
      "permissions:",
      "  contents: read",
      "defaults:",
      "  run:",
      "    shell: bash",
      "env:",
      `  ${topEnv}`,
      "jobs:",
      "  plan:",
      "    runs-on: ubuntu-latest",
      "    steps:",
      "      - run: node apps/mobile/scripts/e2e-plan.mjs",
      "  android-build:",
      "    runs-on: ubuntu-latest",
      "    steps:",
      `      - run: ${androidRun}`,
      "  android-e2e:",
      "    runs-on: ubuntu-latest",
      "    steps:",
      `      - run: ${e2eRun}`,
      "  ios-build:",
      "    runs-on: macos-15",
      "    steps:",
      `      - run: ${iosRun}`,
      "  ios-e2e:",
      "    runs-on: macos-15",
      "    steps:",
      `      - run: ${e2eRun}`,
      "",
    ].join("\n");
  try {
    repo.write(WORKFLOW_PATH, renderWorkflow());
    repo.commit("structured workflow");
    const baseAndroid = keyOf(repo.dir, "android");
    const baseIos = keyOf(repo.dir, "ios");

    // Changing shard/harness jobs leaves BOTH native binary keys untouched.
    repo.write(WORKFLOW_PATH, renderWorkflow({ e2eRun: "node run-maestro-flows.mjs --lease-wait-seconds 2400" }));
    repo.commit("change e2e jobs only");
    assert.equal(keyOf(repo.dir, "android"), baseAndroid, "E2E job edits must not invalidate Android binary cache");
    assert.equal(keyOf(repo.dir, "ios"), baseIos, "E2E job edits must not invalidate iOS binary cache");

    // Changing android-build moves ONLY android, leaving ios cached.
    repo.write(WORKFLOW_PATH, renderWorkflow({ androidRun: "gradle assembleRelease --info" }));
    repo.commit("change android-build only");
    const nextAndroid = keyOf(repo.dir, "android");
    assert.notEqual(nextAndroid, baseAndroid, "android-build edits must move Android key");
    assert.equal(keyOf(repo.dir, "ios"), baseIos, "android-build edits must not invalidate iOS binary cache");

    // Changing ios-build moves ONLY ios, leaving android cached.
    repo.write(WORKFLOW_PATH, renderWorkflow({ androidRun: "gradle assembleRelease --info", iosRun: "xcodebuild -scheme Aivo -quiet" }));
    repo.commit("change ios-build only");
    const nextIos = keyOf(repo.dir, "ios");
    assert.equal(keyOf(repo.dir, "android"), nextAndroid, "ios-build edits must not invalidate Android binary cache");
    assert.notEqual(nextIos, baseIos, "ios-build edits must move iOS key");

    // Changing top-level env moves BOTH platforms.
    repo.write(WORKFLOW_PATH, renderWorkflow({ topEnv: "NODE_OPTIONS: --max-old-space-size=6144", androidRun: "gradle assembleRelease --info", iosRun: "xcodebuild -scheme Aivo -quiet" }));
    repo.commit("change top-level env");
    assert.notEqual(keyOf(repo.dir, "android"), nextAndroid, "top-level env must move Android key");
    assert.notEqual(keyOf(repo.dir, "ios"), nextIos, "top-level env must move iOS key");

    // Verify against this repository's real mobile-e2e.yml via PyYAML.
    const realRaw = readFileSync(path.join(ROOT, WORKFLOW_PATH), "utf8");
    for (const platform of ["android", "ios"]) {
      const slice = workflowBuildSlice(realRaw, platform);
      assert.ok(slice.length < realRaw.length * 0.25, `${platform} slice should be <25% of mobile-e2e.yml`);
      const parsed = spawnSync("python3", ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(sys.stdin.read())))"], {
        input: slice,
        encoding: "utf8",
      });
      assert.equal(parsed.status, 0, parsed.stderr);
      const doc = JSON.parse(parsed.stdout);
      assert.deepEqual(Object.keys(doc.jobs), [`${platform}-build`], `${platform} slice keeps only ${platform}-build`);
      assert.ok(doc.defaults && doc.env, `${platform} slice preserves top-level defaults and env`);
    }
  } finally {
    rmSync(repo.dir, { recursive: true, force: true });
  }
});

test("the fingerprint covers the platform, what the build bakes in, the runner image and the epoch", () => {
  const repo = scratchRepo();
  try {
    const base = keyOf(repo.dir);
    assert.notEqual(keyOf(repo.dir, "ios"), base, "platform");
    assert.notEqual(keyOf(repo.dir, "android", { ...ENV, EXPO_PUBLIC_API_URL: "https://other.example.test" }), base, "a baked-in value");
    assert.notEqual(keyOf(repo.dir, "android", { ...ENV, EXPO_PUBLIC_AUTH_PROVIDER: "dual" }), base, "a new baked-in variable");
    assert.notEqual(keyOf(repo.dir, "android", { ...ENV, ImageVersion: "20261108.1" }), base, "the runner image version");
    assert.notEqual(keyOf(repo.dir, "android", { ...ENV, ImageOS: "macos15" }), base, "the runner image");
    assert.equal(keyOf(repo.dir, "android", { ...ENV, GITHUB_RUN_ID: "1", HOME: "/x", PATH: "/y" }), base, "unrelated environment");
    assert.deepEqual(environmentInputs({ EXPO_PUBLIC_B: "2", EXPO_PUBLIC_A: "1", OTHER: "x" }), ["EXPO_PUBLIC_A=1", "EXPO_PUBLIC_B=2", "ImageOS=", "ImageVersion="]);
    assert.throws(() => fingerprint({ platform: "windows", repo: repo.dir, env: ENV }), /android or ios/);
    assert.match(CACHE_EPOCH, /^\d+$/);
  } finally {
    rmSync(repo.dir, { recursive: true, force: true });
  }
});

test("a tree without the workflow is refused, never fingerprinted", () => {
  const repo = scratchRepo();
  try {
    rmSync(path.join(repo.dir, WORKFLOW_PATH));
    repo.commit("remove workflow");
    assert.throws(() => fingerprint({ platform: "android", repo: repo.dir, env: ENV }), /refusing to fingerprint/);
  } finally {
    rmSync(repo.dir, { recursive: true, force: true });
  }
});

// ── 2. the exclusions, against this repository ──────────────────────────────

function workspacePackages() {
  const byName = new Map();
  for (const group of ["packages", "services", "apps"]) {
    const base = path.join(ROOT, group);
    if (!existsSync(base)) continue;
    for (const entry of readdirSync(base)) {
      const manifest = path.join(base, entry, "package.json");
      if (!existsSync(manifest)) continue;
      const pkg = JSON.parse(readFileSync(manifest, "utf8"));
      if (pkg.name) byName.set(pkg.name, { dir: `${group}/${entry}/`, pkg });
    }
  }
  return byName;
}

function sourceFiles(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "dist" || entry.name === ".next" || entry.name.startsWith(".turbo")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) sourceFiles(full, out);
    else if (/\.(?:[cm]?[jt]sx?)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const IMPORT = /(?:from\s+|import\s*\(\s*|require\s*\(\s*|import\s+)["']([^"']+)["']/g;

test("every workspace package the app can import, directly or through another, is an input", () => {
  const packages = workspacePackages();
  const appFiles = sourceFiles(path.join(ROOT, "apps/mobile")).filter((file) => !isNonInput(path.relative(ROOT, file).split(path.sep).join("/")));
  const direct = new Set();
  for (const file of appFiles) {
    for (const match of readFileSync(file, "utf8").matchAll(IMPORT)) {
      const scoped = match[1].match(/^(@aivo\/[a-z0-9-]+)/);
      if (scoped) direct.add(scoped[1]);
    }
  }
  assert.ok(direct.size >= 10, `the app imports workspace packages (found ${direct.size})`);
  const closure = new Map();
  const walk = (name, via) => {
    if (closure.has(name)) return;
    const found = packages.get(name);
    assert.ok(found, `${name} (imported via ${via}) is not a workspace package this test can place`);
    closure.set(name, found.dir);
    for (const dep of Object.keys({ ...found.pkg.dependencies, ...found.pkg.peerDependencies, ...found.pkg.optionalDependencies })) {
      if (dep.startsWith("@aivo/")) walk(dep, name);
    }
  };
  for (const name of direct) walk(name, "apps/mobile");
  const excluded = [...closure].filter(([, dir]) => isNonInput(dir));
  assert.deepEqual(excluded, [], "a package the bundle can reach lives in a directory the fingerprint leaves out");
});

test("no source the bundle can reach imports a file from an excluded directory", () => {
  // The app, the web data layer it imports and every workspace package: a
  // relative import that lands under an excluded prefix would be bundled
  // without being fingerprinted.
  const roots = ["apps/mobile", "apps/web/src", "packages"].map((dir) => path.join(ROOT, dir));
  const offenders = [];
  for (const root of roots) {
    for (const file of sourceFiles(root)) {
      const rel = path.relative(ROOT, file).split(path.sep).join("/");
      if (isNonInput(rel)) continue; // the harness and tests are not bundled
      if (/(?:^|\/)(?:__tests__|tests?)\/|\.(?:test|spec)\.[cm]?[jt]sx?$/.test(rel)) continue;
      // A package's own tooling (packages/<name>/scripts/) is run by developers
      // and CI, never reached from the package's entry points.
      if (/^packages\/[^/]+\/scripts\//.test(rel)) continue;
      for (const match of readFileSync(file, "utf8").matchAll(IMPORT)) {
        const spec = match[1];
        let resolved = null;
        if (spec.startsWith(".")) {
          resolved = path.resolve(path.dirname(file), spec);
        } else if (spec.startsWith("@/")) {
          resolved = path.resolve(ROOT, "apps/web/src", spec.slice(2));
        }
        if (!resolved) continue;
        const target = path.relative(ROOT, resolved).split(path.sep).join("/");
        if (target.startsWith("..")) continue; // outside the repository: not ours to judge
        if (isNonInput(`${target}/`) || isNonInput(target)) offenders.push(`${rel} -> ${spec}`);
      }
    }
  }
  assert.deepEqual(offenders, []);
});

test("the build reads no excluded file: plugins, install hooks and every build-only step", () => {
  const app = JSON.parse(readFileSync(path.join(ROOT, "apps/mobile/app.json"), "utf8")).expo;
  for (const plugin of app.plugins ?? []) {
    const name = Array.isArray(plugin) ? plugin[0] : plugin;
    if (!String(name).startsWith(".")) continue;
    const rel = path.posix.join("apps/mobile", name);
    assert.ok(!isNonInput(rel), `config plugin ${name} is excluded from the fingerprint`);
  }
  // The Maven mirror init script is read by the Gradle step and lives beside the excluded harness scripts.
  assert.ok(!isNonInput("apps/mobile/scripts/gradle-maven-central-mirror.init.gradle"));
  for (const file of readdirSync(path.join(ROOT, "apps/mobile/scripts"))) {
    if (/\.(?:gradle|js|sh)$/.test(file) && !/^ios-driver-warmup\.sh$/.test(file)) {
      assert.ok(!isNonInput(`apps/mobile/scripts/${file}`), `apps/mobile/scripts/${file} may be read by the build and must stay an input`);
    }
  }
  const workflow = loadWorkflow();
  for (const jobName of ["android-build", "ios-build"]) {
    const buildOnly = workflow.jobs[jobName].steps.filter((step) => /steps\.binary-cache\.outputs\.cache-hit != 'true'/.test(step.if ?? ""));
    assert.ok(buildOnly.length >= 3, `${jobName} gates its build steps on a cache miss`);
    for (const step of buildOnly) {
      for (const match of String(step.run ?? "").matchAll(/(?:\$GITHUB_WORKSPACE\/|\.\.\/\.\.\/|^|[\s"'=])((?:apps|packages|scripts|services|infra|docs)\/[\w./-]+)/gm)) {
        assert.ok(!isNonInput(match[1]), `${jobName} step "${step.name}" reads ${match[1]}, which the fingerprint leaves out`);
      }
    }
  }
});

test("the listing of this repository holds the app, its packages, the web data layer and the workflow, and none of the harness", () => {
  const files = inputListing({ repo: ROOT }).map((line) => line.slice(line.indexOf("\t") + 1));
  for (const required of [
    WORKFLOW_PATH,
    "apps/mobile/App.tsx",
    "apps/mobile/app.json",
    "apps/mobile/package-lock.json",
    "apps/mobile/metro.config.js",
    "apps/mobile/scripts/gradle-maven-central-mirror.init.gradle",
    "packages/lesson-shell/package.json",
    "pnpm-lock.yaml",
    "package.json",
  ]) assert.ok(files.includes(required), `${required} is an input`);
  assert.ok(files.some((file) => file.startsWith("apps/web/src/")), "the web data layer is an input");
  assert.ok(files.some((file) => file.startsWith("apps/mobile/plugins/")), "config plugins are inputs");
  for (const file of files) {
    assert.ok(file === WORKFLOW_PATH || !file.startsWith(".github/"), `${file}: only this workflow comes from .github/`);
    assert.ok(!file.startsWith("apps/mobile/.maestro/") && !file.startsWith("services/") && !file.startsWith("docs/"), `${file} is not an input`);
  }
  // Every exclusion still names something real, so a renamed directory cannot leave a dead entry behind.
  const tracked = execFileSync("git", ["-C", ROOT, "ls-files"], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 }).split("\n");
  for (const [prefix, why] of NON_INPUT_PREFIXES) {
    assert.ok(tracked.some((file) => file.startsWith(prefix)), `exclusion "${prefix}" (${why}) matches no tracked file`);
  }
});

// ── 3. the workflow wiring ───────────────────────────────────────────────────

test("both build jobs restore and save one binary per fingerprint, and build whenever there is no exact hit", () => {
  const workflow = loadWorkflow();
  for (const [jobName, platform] of [["android-build", "android"], ["ios-build", "ios"]]) {
    const steps = workflow.jobs[jobName].steps;
    const at = (predicate, what) => {
      const index = steps.findIndex(predicate);
      assert.notEqual(index, -1, `${jobName}: ${what}`);
      return index;
    };
    const checkout = at((step) => String(step.uses ?? "").startsWith("actions/checkout@"), "checks out the release");
    const fp = at((step) => step.id === "binary", "fingerprints the inputs");
    const restore = at((step) => step.id === "binary-cache", "restores a stored binary");
    const save = at((step) => String(step.uses ?? "").startsWith("actions/cache/save@"), "saves the binary it built");
    const upload = at((step) => String(step.uses ?? "").startsWith("actions/upload-artifact@") && /-app-\$\{\{ github\.run_id \}\}/.test(step.with?.name ?? ""), "uploads the app artifact");
    assert.ok(checkout < fp && fp < restore && restore < save && save < upload, `${jobName}: checkout, fingerprint, restore, build, save, upload in that order`);

    assert.match(steps[fp].run, new RegExp(`mobile-binary-fingerprint\\.mjs --platform ${platform}\\b`));
    assert.match(String(steps[restore].uses), /^actions\/cache\/restore@v\d+$/);
    // An exact key only: a prefix match would hand back a binary of other inputs.
    assert.equal(steps[restore].with["restore-keys"], undefined, `${jobName}: no fallback keys`);
    assert.equal(steps[restore].with.key, `mobile-e2e-binary-${platform}-\${{ steps.binary.outputs.key }}`);
    assert.equal(steps[save].with.key, steps[restore].with.key, `${jobName}: saved under the key it is restored by`);
    assert.equal(steps[save].with.path, steps[restore].with.path);
    assert.equal(steps[save].if, "steps.binary-cache.outputs.cache-hit != 'true'", `${jobName}: only a binary built here is saved`);

    // The native build and everything that only serves it run on a miss, and only then.
    const buildOnly = steps.filter((step) => /steps\.binary-cache\.outputs\.cache-hit != 'true'/.test(step.if ?? ""));
    const names = buildOnly.map((step) => step.name ?? step.uses);
    assert.ok(names.some((name) => /expo prebuild/.test(name)), `${jobName}: prebuild is build-only (${names.join(" | ")})`);
    assert.ok(names.some((name) => /Build release APK|Build for the iOS simulator/.test(name)), `${jobName}: the native build is build-only`);
    // The stored binary carries the key it was built under, and a restore that does not match is a failure.
    const verify = at((step) => /binary-inputs\.key/.test(step.run ?? "") && step.if === "steps.binary-cache.outputs.cache-hit == 'true'", "verifies a restored binary's key");
    assert.ok(restore < verify && verify < upload);
    assert.match(steps[verify].run, /exit 1/);
  }
});
