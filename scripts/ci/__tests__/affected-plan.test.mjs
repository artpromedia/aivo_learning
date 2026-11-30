import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { test } from "node:test";
import { canonicalJson, classifyPath, createPlan, laneMap, sha256Hex } from "../affected-plan.mjs";
import { ciPlanDigest } from "../candidate-evidence-core.mjs";
import { loadWorkspace } from "../workspace-shards.mjs";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const CLI = join(ROOT, "scripts", "ci", "affected-plan.mjs");
const PYTHON = process.platform === "win32" ? "python" : "python3";
const WORKFLOWS = ["ci", "e2e"];
const ORCHESTRATION_JOBS = new Set(["plan", "evidence-carry-forward"]);
const DOC = "docs/affected-plan-example.md";
const LEARNING_SOURCE = "services/learning-svc/src/index.ts";
const HIGH_FANOUT_SOURCE = "packages/security/src/index.ts";
const TURBO_ENV = {
  ...process.env,
  PATH: [join(ROOT, "node_modules", ".bin"), process.env.PATH].filter(Boolean).join(delimiter),
  TURBO_TELEMETRY_DISABLED: "1",
};
const UNIT_DEPENDENCIES = {
  listWorkspaces: async () => [],
  runTurbo: async () => ({ packages: [] }),
};

function command(binary, args, { cwd = ROOT, env = process.env } = {}) {
  const result = spawnSync(binary, args, { cwd, env, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, `${binary} ${args.join(" ")}: ${result.stderr}`);
  return result.stdout;
}

function git(cwd, ...args) {
  return command("git", args, { cwd }).trim();
}

function tempDir(t) {
  const cwd = mkdtempSync(join(tmpdir(), "affected-plan-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  return cwd;
}

function workspaceInventory() {
  return [...loadWorkspace(ROOT)].map(([name, { dir }]) => ({ name, path: dir }));
}

function writeFiles(cwd, changes) {
  for (const file of changes) {
    const target = join(cwd, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, "changed\n");
  }
}

function commit(cwd, message) {
  git(cwd, "add", "--all");
  git(cwd, "commit", "--quiet", "--no-gpg-sign", "-m", message);
  return git(cwd, "rev-parse", "HEAD");
}

function gitFixture(t, changes, { workspaces = false } = {}) {
  const cwd = tempDir(t);
  git(cwd, "init", "--quiet");
  git(cwd, "config", "user.name", "Affected Plan Test");
  git(cwd, "config", "user.email", "affected-plan@example.invalid");
  if (workspaces) {
    const files = [
      "package.json",
      "pnpm-lock.yaml",
      "pnpm-workspace.yaml",
      "turbo.json",
      ...workspaceInventory().map(({ path }) => `${path}/package.json`),
    ];
    for (const file of files) {
      const target = join(cwd, file);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(join(ROOT, file), target);
    }
  } else {
    writeFileSync(join(cwd, "README.md"), "base\n");
  }
  const base = commit(cwd, "base");
  writeFiles(cwd, changes);
  const head = commit(cwd, "head");
  return { cwd, base, head };
}

function options({ base, head }, overrides = {}) {
  return { workflow: "ci", event: "pull_request", base, head, ...overrides };
}

function selected(plan) {
  return Object.keys(plan.lanes).filter((id) => plan.lanes[id].selected).sort();
}

function assertFull(plan, reason) {
  assert.equal(plan.mode, "full", plan.reasons.join("; "));
  assert.match(plan.reasons.join("\n"), reason);
  assert.deepEqual(selected(plan), Object.keys(laneMap.workflows[plan.workflow].lanes).sort());
}

test("every tracked path resolves to mapped lanes or a full reason in both workflows", () => {
  const workspaces = workspaceInventory();
  const tracked = command("git", ["ls-files", "-z"]).split("\0").filter(Boolean);
  assert.ok(tracked.length > 300);
  for (const workflow of WORKFLOWS) {
    const lanes = laneMap.workflows[workflow].lanes;
    let targeted = 0;
    let full = 0;
    for (const file of tracked) {
      const { fullReason, workspace, lanes: matched } = classifyPath(file, workflow, workspaces);
      assert.ok(fullReason === null || (typeof fullReason === "string" && fullReason.length > 0), file);
      assert.ok(workspace === null || workspaces.some(({ name }) => name === workspace), file);
      assert.ok(Array.isArray(matched) && matched.every((id) => Object.hasOwn(lanes, id)), file);
      if (fullReason) {
        assert.deepEqual(matched, [], file);
        full += 1;
      } else if (matched.length > 0) {
        targeted += 1;
      }
    }
    assert.ok(targeted > 0, `${workflow}: no paths mapped to targeted lanes`);
    assert.ok(full > 0, `${workflow}: no paths selected the full workflow`);
  }
});

for (const workflow of WORKFLOWS) {
  test(`${workflow} map covers exactly the YAML workflow job ids`, () => {
    const path = join(ROOT, ".github", "workflows", `${workflow}.yml`);
    const jobs = JSON.parse(command(PYTHON, [
      "-c",
      "import json,sys,yaml; print(json.dumps(list(yaml.safe_load(open(sys.argv[1], encoding='utf-8'))['jobs'])))",
      path,
    ])).filter((id) => !ORCHESTRATION_JOBS.has(id));
    assert.deepEqual(Object.keys(laneMap.workflows[workflow].lanes).sort(), jobs.sort());
  });
}

test("an event outside pull requests and pull request reviews selects the full workflow", async (t) => {
  const { cwd, ...fixture } = gitFixture(t, [DOC]);
  const plan = await createPlan(options(fixture, { event: "push" }), { cwd, ...UNIT_DEPENDENCIES });
  assertFull(plan, /event|push/i);
});

test("the ci:full label from the REST API takes priority over draft mode", async (t) => {
  const { cwd, ...fixture } = gitFixture(t, [DOC]);
  const requests = [];
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url, "http://localhost");
    requests.push([request.method, pathname]);
    const labels = [{ name: "ci:full" }];
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify(pathname.endsWith("/labels") ? labels : { labels }));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const env = {
    ...process.env,
    GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`,
    GITHUB_REPOSITORY: "test/planner",
    GH_TOKEN: "local-test-token",
  };
  const plan = await createPlan(options(fixture, { pr: 42, draft: true }), {
    cwd, env, ...UNIT_DEPENDENCIES,
  });
  assertFull(plan, /ci:full/);
  assert.equal(requests.length, 1);
  assert.equal(requests[0][0], "GET");
  assert.match(requests[0][1], /^\/repos\/test\/planner\/(pulls\/42|issues\/42\/labels)$/);
});

test("a failed PR label lookup selects the full workflow", async (t) => {
  const { cwd, ...fixture } = gitFixture(t, [DOC]);
  const plan = await createPlan(options(fixture, { pr: 42 }), {
    cwd,
    ...UNIT_DEPENDENCIES,
    readPullRequestLabels: async () => { throw new Error("REST returned 403"); },
  });
  assertFull(plan, /label|REST/i);
});

for (const file of [
  "pnpm-lock.yaml",
  "package.json",
  "pnpm-workspace.yaml",
  "turbo.json",
  "tsconfig.base.json",
  ".npmrc",
  ".nvmrc",
  "packages/db/migrations/9999_fixture.sql",
  "packages/db/drizzle/9999_fixture.sql",
  "apps/web/src/server/db/migrations/9999_fixture.sql",
  "services/learning-svc/migrations/9999_fixture.sql",
  "scripts/ci/affected-plan.mjs",
  "scripts/ci/affected-lanes.json",
]) {
  test(`${file} is a full-workflow input`, async (t) => {
    const { cwd, ...fixture } = gitFixture(t, [file]);
    const plan = await createPlan(options(fixture), { cwd, ...UNIT_DEPENDENCIES });
    assertFull(plan, new RegExp(file.replaceAll(".", "\\.")));
  });
}

for (const workflow of WORKFLOWS) {
  test(`editing ${workflow}.yml selects the full ${workflow} workflow`, async (t) => {
    const { cwd, ...fixture } = gitFixture(t, [`.github/workflows/${workflow}.yml`]);
    const plan = await createPlan(options(fixture, { workflow }), { cwd, ...UNIT_DEPENDENCIES });
    assertFull(plan, new RegExp(`${workflow} workflow definition`, "i"));
  });
}

test("a hidden file under the CI workflow directory selects full CI", async (t) => {
  const { cwd, ...fixture } = gitFixture(t, [".github/workflows/ci/.job.yml"]);
  const plan = await createPlan(options(fixture), { cwd, ...UNIT_DEPENDENCIES });
  assertFull(plan, /CI workflow (definition|file)/i);
});

test("a changed shared package with high transitive fanout selects the full workflow", async (t) => {
  const { cwd, ...fixture } = gitFixture(t, [HIGH_FANOUT_SOURCE], { workspaces: true });
  const plan = await createPlan(options(fixture), { cwd, env: TURBO_ENV });
  assertFull(plan, /fan.?out|dependents/i);
  assert.match(plan.reasons.join("\n"), /@aivo\/security/);
});

test("an unclassified file selects the full workflow", async (t) => {
  const { cwd, ...fixture } = gitFixture(t, ["unmapped-affected-plan/file.txt"]);
  const plan = await createPlan(options(fixture), { cwd, ...UNIT_DEPENDENCIES });
  assertFull(plan, /unclassified.*unmapped-affected-plan/i);
});

test("a rename preserves the Git file count and still classifies the source path", async (t) => {
  const source = "unmapped-affected-plan/rename.txt";
  const { cwd, head: base } = gitFixture(t, [DOC, source]);
  git(cwd, "config", "diff.renames", "true");
  git(cwd, "mv", source, "docs/renamed.txt");
  const head = commit(cwd, "rename");
  const plan = await createPlan(options({ base, head }), { cwd, ...UNIT_DEPENDENCIES });
  assertFull(plan, /unclassified.*unmapped-affected-plan/i);
  assert.equal(plan.changedFileCount, 1);
});

test("301 changed files select the full workflow", async (t) => {
  const changes = Array.from({ length: 301 }, (_, i) => `docs/affected-plan/${i}.md`);
  const { cwd, ...fixture } = gitFixture(t, changes);
  const plan = await createPlan(options(fixture), { cwd, ...UNIT_DEPENDENCIES });
  assertFull(plan, /300|301/);
  assert.equal(plan.changedFileCount, changes.length);
});

test("a failed Turbo affected build selects the full workflow", async (t) => {
  const { cwd, ...fixture } = gitFixture(t, [LEARNING_SOURCE]);
  const plan = await createPlan(options(fixture), {
    cwd,
    listWorkspaces: async () => [{ name: "@aivo/learning-svc", path: "services/learning-svc" }],
    runTurbo: async () => { throw new Error("Turbo executable failed"); },
  });
  assertFull(plan, /turbo/i);
});

test("a missing base SHA selects the full workflow", async (t) => {
  const { cwd, ...fixture } = gitFixture(t, [DOC]);
  const plan = await createPlan(options(fixture, { base: "f".repeat(40) }), { cwd, ...UNIT_DEPENDENCIES });
  assertFull(plan, /merge.base/i);
  assert.equal(plan.mergeBase, null);
});

test("a shallow clone with no merge base selects the full workflow", async (t) => {
  const fixture = gitFixture(t, [DOC]);
  const cwd = join(tempDir(t), "shallow");
  git(ROOT, "clone", "--quiet", "--depth", "1", pathToFileURL(fixture.cwd).href, cwd);
  assert.equal(git(cwd, "rev-parse", "--is-shallow-repository"), "true");
  const plan = await createPlan(options(fixture), { cwd, ...UNIT_DEPENDENCIES });
  assertFull(plan, /merge.base/i);
  assert.equal(plan.mergeBase, null);
});

test("the pull request change list starts at the merge base", async (t) => {
  const { cwd, base: ancestor, head } = gitFixture(t, [DOC]);
  git(cwd, "checkout", "--quiet", "--detach", ancestor);
  writeFiles(cwd, ["pnpm-lock.yaml"]);
  const base = commit(cwd, "base advances independently");
  const plan = await createPlan(options({ base, head }), { cwd, ...UNIT_DEPENDENCIES });
  assert.equal(plan.mode, "affected", plan.reasons.join("; "));
  assert.equal(plan.mergeBase, ancestor);
  assert.equal(plan.changedFileCount, 1);
});

test("a draft pull request selects only static lanes and a review uses normal affected selection", async (t) => {
  const { cwd, ...fixture } = gitFixture(t, [DOC]);
  for (const workflow of WORKFLOWS) {
    const draft = await createPlan(options(fixture, { workflow, draft: true }), { cwd, ...UNIT_DEPENDENCIES });
    const review = await createPlan(options(fixture, { workflow, draft: true, event: "pull_request_review" }), {
      cwd, ...UNIT_DEPENDENCIES,
    });
    assert.equal(draft.mode, "draft");
    assert.deepEqual(selected(draft), Object.entries(laneMap.workflows[workflow].lanes)
      .filter(([, lane]) => lane === "static")
      .map(([id]) => id)
      .sort());
    assert.equal(review.mode, "affected", review.reasons.join("; "));
  }
});

test("a learning-svc-only change selects its Turbo graph lanes and the unconditional lanes", async (t) => {
  const { cwd, base, head } = gitFixture(t, [LEARNING_SOURCE], { workspaces: true });
  const { packages } = JSON.parse(command("turbo", ["run", "build", "--affected", "--dry=json"], {
    cwd,
    env: { ...TURBO_ENV, TURBO_SCM_BASE: base, TURBO_SCM_HEAD: head },
  }));
  const learningWorkspace = workspaceInventory().find(({ path }) => LEARNING_SOURCE.startsWith(`${path}/`));
  assert.ok(learningWorkspace);
  assert.ok(packages.includes(learningWorkspace.name));
  for (const workflow of WORKFLOWS) {
    const entries = Object.entries(laneMap.workflows[workflow].lanes);
    const graphLanes = entries.filter(([, lane]) => lane.workspaces?.some((name) =>
      name === "*" || packages.includes(name)));
    assert.ok(graphLanes.length > 0, `${workflow} has no lanes for the learning-svc graph`);
    const expected = [
      ...entries.filter(([, lane]) => lane === "static" || lane === "always"),
      ...graphLanes,
    ].map(([id]) => id).sort();
    const plan = await createPlan(options({ base, head }, { workflow }), { cwd, env: TURBO_ENV });
    assert.equal(plan.mode, "affected", plan.reasons.join("; "));
    assert.equal(plan.changedFileCount, 1);
    assert.deepEqual(plan.affectedWorkspaces, [...packages].sort());
    assert.deepEqual(selected(plan), expected);
    assert.ok(expected.length < entries.length, `${workflow} should omit unrelated lanes`);
  }
});

test("a low-fanout shared package change includes transitive workspace dependents", async (t) => {
  const { cwd, ...fixture } = gitFixture(t, ["packages/events/src/index.ts"], { workspaces: true });
  const plan = await createPlan(options(fixture), { cwd, env: TURBO_ENV });
  assert.equal(plan.mode, "affected", plan.reasons.join("; "));
  assert.ok(plan.affectedWorkspaces.includes("@aivo/events"));
  assert.ok(plan.affectedWorkspaces.includes("@aivo/learning-svc"));
});

test("the CLI writes deterministic, digest-verified JSON and appends GitHub outputs", (t) => {
  const { cwd, base, head } = gitFixture(t, [DOC]);
  const out = join(cwd, "plan.json");
  const githubOutput = join(cwd, "github-output.txt");
  const githubSummary = join(cwd, "github-summary.md");
  writeFileSync(githubOutput, "previous=entry\n");
  const args = [CLI, "--workflow", "ci", "--event", "push", "--base", base, "--head", head, "--out", out];
  command(process.execPath, args, {
    cwd,
    env: { ...process.env, GITHUB_OUTPUT: githubOutput, GITHUB_STEP_SUMMARY: githubSummary },
  });
  const first = readFileSync(out, "utf8");
  const plan = JSON.parse(first);
  const { digest, ...unsigned } = plan;
  assert.equal(plan.schema, 1);
  assert.equal(plan.workflow, "ci");
  assert.equal(plan.base, base);
  assert.equal(plan.head, head);
  assert.match(digest, /^sha256:[a-f0-9]{64}$/);
  assert.equal(digest, `sha256:${sha256Hex(canonicalJson(unsigned))}`);
  assert.equal(digest, ciPlanDigest(plan));
  assert.equal(first, `${canonicalJson(plan)}\n`);
  const [previous, ...lines] = readFileSync(githubOutput, "utf8").trimEnd().split("\n");
  assert.equal(previous, "previous=entry");
  assert.deepEqual(lines.sort(), [
    `digest=${digest}`,
    "mode=full",
    ...Object.keys(plan.lanes).map((id) => `${id}=${plan.lanes[id].selected}`),
  ].sort());
  const summaryText = readFileSync(githubSummary, "utf8");
  assert.match(summaryText, /## Affected plan \(ci\)/);
  assert.match(summaryText, new RegExp(digest));
  const env = { ...process.env };
  delete env.GITHUB_OUTPUT;
  delete env.GITHUB_STEP_SUMMARY;
  command(process.execPath, args, { cwd, env });
  assert.equal(readFileSync(out, "utf8"), first);
});

test("the CLI emits false outputs for non-static draft lanes", (t) => {
  const { cwd, base, head } = gitFixture(t, [LEARNING_SOURCE], { workspaces: true });
  const out = join(cwd, "plan.json");
  const githubOutput = join(cwd, "github-output.txt");
  const githubSummary = join(cwd, "github-summary.md");
  command(process.execPath, [
    CLI, "--workflow", "e2e", "--event", "pull_request", "--base", base, "--head", head,
    "--draft", "true", "--out", out,
  ], { cwd, env: { ...TURBO_ENV, GITHUB_OUTPUT: githubOutput, GITHUB_STEP_SUMMARY: githubSummary } });
  const plan = JSON.parse(readFileSync(out, "utf8"));
  const outputs = readFileSync(githubOutput, "utf8").trimEnd().split("\n");
  assert.deepEqual(outputs.sort(), [
    `digest=${plan.digest}`,
    "mode=draft",
    ...Object.entries(laneMap.workflows.e2e.lanes).map(([id, lane]) => `${id}=${lane === "static"}`),
  ].sort());
  assert.match(readFileSync(githubSummary, "utf8"), /not selected: Draft pull request/);
});
