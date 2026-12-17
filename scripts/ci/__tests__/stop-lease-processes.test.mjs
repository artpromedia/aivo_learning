// A lease taken AFTER the job's release step is never released.
//
// Deploy — Staging run 1300 cancelled a scheduled Mobile E2E run. In its
// `ios-device-e2e (small-iphone)` job the smoke step ended cancelled at
// 07:43:17, the release step ran from 07:43:19 to 07:43:26, and
// `learner.alpha.progress` was taken at 07:43:38 by that same lane. It stood
// for its whole 135 minutes and the staging converge was refused.
//
// How a cancelled step takes a lease: GitHub signals the step's entry process
// only (the shell of a `run:` step): SIGINT, SIGTERM 7.5 s later, and a kill
// of the process tree only when that one process ignores both. The shell is
// waiting for its child, so it sits the SIGINT out and dies of the SIGTERM,
// and the runner stops there. The child (the PIN wrapper), the flow runner
// under it, the gate the runner started with spawnSync and the controller
// under the gate were never signalled. They go on waiting for the lease, and
// take it when a peer lane releases.
//
// These tests build that situation for real, with the repository's own flow
// runner and PIN wrapper, cancel the step the way GitHub does, and then run
// each release step of mobile-e2e.yml as GitHub would, taken from the workflow
// file and executed by bash. The two commands that would reach staging (the
// controller's cleanup and the family cleanup) are replaced by a recorder
// that frees a fake lease, which is the moment the leftover gate is waiting
// for. Nothing here opens a connection outside 127.0.0.1.
//
// Run: node --test scripts/ci/__tests__/stop-lease-processes.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const WORKFLOW = ".github/workflows/mobile-e2e.yml";
const STOP_SCRIPT = path.join(ROOT, "scripts/ci/stop-lease-processes.mjs");
const REGISTRY_MODULE = path.join(ROOT, "scripts/ci/lease-process-registry.mjs");
const FLOW_RUNNER = path.join(ROOT, "apps/mobile/scripts/run-maestro-flows.mjs");
const PIN_WRAPPER = path.join(ROOT, "scripts/ci/run-maestro-with-secure-pin.mjs");
const GATE = path.join(ROOT, "apps/mobile/scripts/e2e-exclusive-gate.mjs");

/** Every step of mobile-e2e.yml that releases fixture leases: [job, step name, its `if`]. */
const RELEASE_STEPS = [
  ["seed-preflight", "Release preflight leases (cancelled/failed converge)", "cancelled() || failure()"],
  [
    "seed-preflight",
    "Release the separate families' preflight leases (cancelled/failed converge)",
    "(cancelled() || failure()) && needs.plan.outputs.separate_families == 'true'",
  ],
  ["android-e2e", "Release mutable fixture lease (android)", "always()"],
  ["android-device-e2e", "Release this device lane's reader leases", "always()"],
  [
    "ios-e2e",
    "Release the shard's account-language reader lease",
    "always() && contains(format(',{0},', matrix.shard.sharedLeaseResources), ',parent.language-preferences,')",
  ],
  ["ios-e2e", "Release mutable fixture lease (ios)", "always()"],
  ["ios-device-e2e", "Release this device lane's reader leases", "always()"],
];
/** The device and shard lanes: the steps that must run on every outcome. */
const LANE_JOBS = new Set(["android-e2e", "android-device-e2e", "ios-e2e", "ios-device-e2e"]);

const RELEASE_COMMAND = /staging-fixture-controller\.mts cleanup|seed-fixture-families\.mjs cleanup/;
const STOP_COMMAND = "node scripts/ci/stop-lease-processes.mjs";

function loadWorkflow() {
  const res = spawnSync(
    "python3",
    ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", path.join(ROOT, WORKFLOW)],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  assert.equal(res.status, 0, res.stderr);
  return JSON.parse(res.stdout);
}

const WORKFLOW_DOC = loadWorkflow();

function releaseStep(job, name) {
  const step = (WORKFLOW_DOC.jobs[job]?.steps ?? []).find((s) => s.name === name);
  assert.ok(step, `${job} has the step "${name}"`);
  return step;
}

// ---------------------------------------------------------------------------
// Processes
// ---------------------------------------------------------------------------

function processTable() {
  const res = spawnSync("ps", ["-A", "-ww", "-o", "pid=", "-o", "ppid=", "-o", "stat=", "-o", "command="], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  assert.equal(res.status, 0, res.stderr);
  return res.stdout
    .split("\n")
    .map((line) => /^\s*(\d+)\s+(\d+)\s+(\S+)(?:\s+(.*))?$/.exec(line))
    .filter(Boolean)
    .map((m) => ({ pid: Number(m[1]), ppid: Number(m[2]), zombie: m[3].startsWith("Z"), command: m[4] ?? "" }));
}

/** Of `pids`, those that are still running (a zombie has stopped running). */
function running(pids) {
  const wanted = new Set(pids);
  return processTable()
    .filter((p) => wanted.has(p.pid) && !p.zombie)
    .map((p) => p.pid);
}

/** Every process started, directly or not, by `pid`. */
function descendantsOf(pid) {
  const table = processTable();
  const found = new Map();
  let grew = true;
  while (grew) {
    grew = false;
    for (const p of table) {
      if (found.has(p.pid) || p.zombie) continue;
      if (p.ppid === pid || found.has(p.ppid)) {
        found.set(p.pid, p);
        grew = true;
      }
    }
  }
  return [...found.values()];
}

async function until(check, { timeoutMs = 15_000, stepMs = 25 } = {}) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await check()) return true;
    if (Date.now() >= deadline) return false;
    await delay(stepMs);
  }
}

function killAll(pids) {
  for (const pid of pids) {
    try {
      process.kill(pid, "SIGKILL");
    } catch {
      // already gone
    }
  }
}

// ---------------------------------------------------------------------------
// One job: its temp folder, a fake lease, a fake gate, a stand-in for `node`
// ---------------------------------------------------------------------------

const FAKE_GATE = `
import fs from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
// The real gate writes itself into the job's registry when it starts
// (apps/mobile/scripts/e2e-exclusive-gate.mjs). Before the fix there was no
// registry to write into, and the gate ran exactly like this without it.
try {
  const { registerLeaseProcess } = await import(process.env.LEASE_REGISTRY_URL);
  registerLeaseProcess("exclusive-gate");
} catch {}
const lease = process.env.FAKE_LEASE_DIR;
if (process.argv[2] !== "acquire") process.exit(0);
fs.writeFileSync(path.join(lease, "gate.pid"), String(process.pid));
// The lease wait: poll until the lease is free, then take it.
while (!fs.existsSync(path.join(lease, "lease-free"))) await delay(20);
fs.writeFileSync(path.join(lease, "lease-taken"), String(process.pid));
process.exit(0);
`;

// What a release step runs in place of the controller's cleanup: it records
// the call and which watched processes were still running, then frees the
// lease. A gate that is still waiting takes the lease at that moment.
const FAKE_RELEASE = `
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
const lease = process.env.FAKE_LEASE_DIR;
const watched = new Set((process.env.WATCHED_PIDS ?? "").split(",").filter(Boolean).map(Number));
const ps = spawnSync("ps", ["-A", "-o", "pid=", "-o", "stat="], { encoding: "utf8" });
const alive = ps.stdout.split("\\n").map((l) => l.trim().split(/\\s+/)).filter(([pid, stat]) => watched.has(Number(pid)) && !String(stat).startsWith("Z")).map(([pid]) => Number(pid));
fs.appendFileSync(path.join(lease, "release-calls.jsonl"), JSON.stringify({ argv: process.argv.slice(2), alive }) + "\\n");
fs.writeFileSync(path.join(lease, "lease-free"), "");
`;

const NODE_SHIM = `#!/usr/bin/env bash
# Stands in for node while a release step runs: the commands that would talk
# to staging are recorded; everything else is the real node.
for arg in "$@"; do
  case "$arg" in
    *staging-fixture-controller.mts|*seed-fixture-families.mjs) exec "$REAL_NODE" "$FAKE_RELEASE" "$@" ;;
  esac
done
exec "$REAL_NODE" "$@"
`;

function makeJob(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lease-stop-"));
  const job = {
    dir,
    temp: path.join(dir, "temp"),
    lease: path.join(dir, "lease"),
    bin: path.join(dir, "bin"),
    watched: [],
  };
  for (const d of [job.temp, job.lease, job.bin, path.join(dir, "flows")]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(dir, "flows", "gated.yaml"), "appId: test\n---\n");
  fs.writeFileSync(path.join(dir, "fake-gate.mjs"), FAKE_GATE);
  fs.writeFileSync(path.join(dir, "fake-release.mjs"), FAKE_RELEASE);
  fs.writeFileSync(path.join(dir, "fake-maestro"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  fs.writeFileSync(path.join(job.bin, "node"), NODE_SHIM, { mode: 0o755 });
  job.env = {
    ...process.env,
    RUNNER_TEMP: job.temp,
    GITHUB_WORKSPACE: ROOT,
    FAKE_LEASE_DIR: job.lease,
    LEASE_REGISTRY_URL: pathToFileURL(REGISTRY_MODULE).href,
  };
  delete job.env.FIXTURE_LEASE_PROCESS_DIR;
  delete job.env.MAESTRO_LEARNER_PIN;
  t.after(() => {
    // Whatever a failed test left behind, with what it started in turn.
    killAll([...job.watched, ...job.watched.flatMap((pid) => descendantsOf(pid).map((p) => p.pid))]);
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return job;
}

/**
 * Start the lane's flow step as GitHub does (`bash -e <script>`), with one
 * gated flow, so the runner goes straight to its gate and waits there. Then
 * cancel the step as GitHub does. Returns the pids the step left running.
 */
async function leaveACancelledFlowStepBehind(job) {
  const script = path.join(job.dir, "flow-step.sh");
  fs.writeFileSync(
    script,
    [
      "MRC=0",
      `node "${PIN_WRAPPER}" -- \\`,
      `  node "${FLOW_RUNNER}" \\`,
      `  --flows gated.yaml --flows-dir "${path.join(job.dir, "flows")}" \\`,
      `  --report-dir "${path.join(job.temp, "maestro-report")}" \\`,
      `  --exclusive-flows gated.yaml \\`,
      `  --gate-cmd "node ${path.join(job.dir, "fake-gate.mjs")}" \\`,
      `  --gate-wait-seconds 8250 \\`,
      `  --maestro-bin "${path.join(job.dir, "fake-maestro")}" \\`,
      "  || MRC=$?",
      "exit $MRC",
      "",
    ].join("\n"),
  );
  const shell = spawn("bash", ["-e", script], { cwd: ROOT, env: job.env, stdio: "ignore" });
  const exited = new Promise((resolve) => shell.once("exit", resolve));
  job.watched.push(shell.pid);

  const gatePidFile = path.join(job.lease, "gate.pid");
  assert.ok(await until(() => fs.existsSync(gatePidFile)), "the flow runner reached its gate");
  const gatePid = Number(fs.readFileSync(gatePidFile, "utf8"));
  const left = descendantsOf(shell.pid);
  job.watched.push(...left.map((p) => p.pid));
  const runner = left.find((p) => p.command.includes("run-maestro-flows.mjs"));
  assert.ok(runner, "the flow runner is a child of the step");
  assert.ok(left.some((p) => p.pid === gatePid), "the gate is a child of the step");

  // GitHub's cancellation: SIGINT to the step's shell and to nothing else,
  // SIGTERM to the same pid when it is still there (7.5 s later on a runner).
  process.kill(shell.pid, "SIGINT");
  await delay(300);
  if (shell.exitCode === null && shell.signalCode === null) process.kill(shell.pid, "SIGTERM");
  await exited;

  // The defect's precondition, on any version of the code: the step is over
  // and what it started is not.
  assert.deepEqual(
    running([runner.pid, gatePid]).sort(),
    [runner.pid, gatePid].sort(),
    "the flow runner and its waiting gate outlive the cancelled step",
  );
  // The PIN wrapper above the runner takes no lease and ends by itself when
  // the runner does; everything from the runner down can reach the gate.
  const below = (pid) => left.filter((p) => p.ppid === pid).flatMap((p) => [p.pid, ...below(p.pid)]);
  return { pids: left.map((p) => p.pid), canTakeALease: [runner.pid, ...below(runner.pid)] };
}

/** Execute a workflow step's `run:` block the way GitHub does, in `cwd`. */
function runStep(step, job, { cwd = ROOT, watched = [] } = {}) {
  const script = step.run
    .replace(/\$\{\{\s*github\.run_(?:id|attempt)\s*\}\}/g, "1")
    .replace(/\$\{\{\s*matrix\.device\.label\s*\}\}/g, "small-iphone");
  assert.doesNotMatch(script, /\$\{\{/, "the step uses an expression this test does not fill in");
  const file = path.join(job.dir, "release-step.sh");
  fs.writeFileSync(file, script);
  return spawnSync("bash", ["-e", file], {
    cwd,
    encoding: "utf8",
    timeout: 120_000,
    env: {
      ...job.env,
      PATH: `${job.bin}${path.delimiter}${process.env.PATH}`,
      REAL_NODE: process.execPath,
      FAKE_RELEASE: path.join(job.dir, "fake-release.mjs"),
      WATCHED_PIDS: watched.join(","),
      // What the plan and the secret store give these steps.
      FIXTURE_AUTH_TOKEN: "fixture-token-for-the-test",
      FIXTURE_BASE: "http://127.0.0.1:9",
      RELEASE_SHA: "a".repeat(40),
      SHARD_ID: "2",
      LEASE_EXCLUSIVE: "parent.billing",
      LEASE_SHARED: "parent.language-preferences",
      LEASE_GATE: "learner.alpha.progress,tenant.entitlements",
      SHARED: "parent.language-preferences",
      GATED: "learner.alpha.progress,tenant.entitlements",
      SUITE: "smoke",
      RUN_ANDROID: "true",
      RUN_IOS: "true",
      ANDROID_SELECTED_FLOWS: "",
      IOS_SELECTED_FLOWS: "",
      RUN_FAMILY: "shared",
    },
  });
}

function releaseCalls(job) {
  const file = path.join(job.lease, "release-calls.jsonl");
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

// ---------------------------------------------------------------------------
// The workflow
// ---------------------------------------------------------------------------

test("mobile-e2e.yml: every step that releases leases stops leftover processes first, and keeps its condition", () => {
  const found = [];
  for (const [job, def] of Object.entries(WORKFLOW_DOC.jobs)) {
    for (const step of def.steps ?? []) {
      if (typeof step.run === "string" && RELEASE_COMMAND.test(step.run)) found.push([job, step.name]);
    }
  }
  assert.deepEqual(
    found,
    RELEASE_STEPS.map(([job, name]) => [job, name]),
    "the steps that release leases are exactly the ones these tests run",
  );
  for (const [job, name, condition] of RELEASE_STEPS) {
    const step = releaseStep(job, name);
    assert.equal(step.if, condition, `${job} / ${name}: the condition is unchanged`);
    if (LANE_JOBS.has(job)) assert.match(step.if, /^always\(\)/, `${job} / ${name} runs on every outcome`);
    assert.notEqual(step["continue-on-error"], true);
    const lines = step.run.split("\n").map((line) => line.trim());
    const code = lines.filter((line) => line && !line.startsWith("#"));
    const stop = code.findIndex((line) => line.startsWith(STOP_COMMAND));
    assert.ok(stop >= 0, `${job} / ${name} runs ${STOP_COMMAND}`);
    const release = code.findIndex((line) => RELEASE_COMMAND.test(line));
    assert.ok(stop < release, `${job} / ${name} stops leftover processes before it releases`);
    // Nothing before the stop can end the step early: a lane with no token
    // or no leased domain still has a flow runner to stop.
    assert.deepEqual(
      code.slice(0, stop).filter((line) => line !== "set -euo pipefail"),
      ["if [ -f scripts/ci/stop-lease-processes.mjs ]; then"],
      `${job} / ${name}: the stop is the first thing the step does`,
    );
  }
});

for (const [jobName, stepName] of RELEASE_STEPS) {
  test(`${jobName} / ${stepName}: nothing left by a cancelled step can take a lease after the release`, async (t) => {
    const job = makeJob(t);
    const left = await leaveACancelledFlowStepBehind(job);

    assert.ok(left.canTakeALease.length >= 2, "the runner and its gate");
    const res = runStep(releaseStep(jobName, stepName), job, { watched: left.canTakeALease });
    assert.equal(res.status, 0, `the release step passes\n${res.stdout}\n${res.stderr}`);

    const calls = releaseCalls(job);
    assert.equal(calls.length, 1, `the step released once\n${res.stdout}\n${res.stderr}`);
    assert.ok(calls[0].argv.includes("cleanup"), "the release is the cleanup verb");

    // The release freed the lease. A gate that was still waiting has had 20 ms
    // polls ever since: give it far longer than that.
    await delay(500);
    assert.equal(
      fs.existsSync(path.join(job.lease, "lease-taken")),
      false,
      "a process the cancelled step left running took the lease after the release step",
    );
    assert.deepEqual(calls[0].alive, [], "nothing the cancelled step started was running when the release ran");
    assert.ok(await until(() => running(left.pids).length === 0), "nothing the cancelled step started is running now");
    assert.match(res.stdout, /::notice title=Stopped processes a cancelled step left running::/);
  });
}

for (const [jobName, stepName] of RELEASE_STEPS) {
  test(`${jobName} / ${stepName}: still releases when no earlier step left anything running`, (t) => {
    const job = makeJob(t);
    const res = runStep(releaseStep(jobName, stepName), job);
    assert.equal(res.status, 0, `${res.stdout}\n${res.stderr}`);
    const calls = releaseCalls(job);
    assert.equal(calls.length, 1, `the step released once\n${res.stdout}\n${res.stderr}`);
    assert.ok(calls[0].argv.includes("cleanup"));
    assert.doesNotMatch(res.stdout, /::(?:warning|error)/);
  });
}

// A lane dispatched for a release takes its workflow from main and its
// scripts from the release it certifies, which can be a commit that has no
// stop script yet.
for (const [jobName, stepName] of RELEASE_STEPS.filter(([job]) => LANE_JOBS.has(job))) {
  test(`${jobName} / ${stepName}: releases as before on a checkout that predates the stop script`, (t) => {
    const job = makeJob(t);
    const oldCheckout = path.join(job.dir, "old-checkout");
    fs.mkdirSync(oldCheckout);
    const res = runStep(releaseStep(jobName, stepName), job, { cwd: oldCheckout });
    assert.equal(res.status, 0, `${res.stdout}\n${res.stderr}`);
    assert.equal(releaseCalls(job).length, 1, "the step released once");
  });
}

// ---------------------------------------------------------------------------
// The real gate and the real controller
// ---------------------------------------------------------------------------

test("the real flow runner, gate and controller write themselves into the job's registry, and the stop ends them", async (t) => {
  const job = makeJob(t);
  // A fixture base that accepts the sign-in and never answers: the controller
  // waits on it, as it waits on a held lease.
  const sockets = new Set();
  const server = http.createServer(() => {});
  server.on("connection", (socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    for (const socket of sockets) socket.destroy();
    server.close();
  });

  const runner = spawn(
    process.execPath,
    [
      FLOW_RUNNER,
      "--flows", "gated.yaml",
      "--flows-dir", path.join(job.dir, "flows"),
      "--report-dir", path.join(job.temp, "maestro-report"),
      "--exclusive-flows", "gated.yaml",
      "--gate-cmd", `node ${GATE}`,
      "--gate-wait-seconds", "8250",
      "--maestro-bin", path.join(job.dir, "fake-maestro"),
    ],
    {
      cwd: ROOT,
      stdio: "ignore",
      env: {
        ...job.env,
        GATE_RESOURCES: "learner.alpha.progress,tenant.entitlements",
        GATE_SHARED_RESOURCES: "parent.language-preferences",
        GATE_LANE: "ios-device-small-iphone",
        GATE_NAMESPACE: "mobile-1-1-ios-d-small-iphone",
        GATE_PLATFORM: "ios",
        FIXTURE_BASE: `http://127.0.0.1:${server.address().port}`,
        FIXTURE_AUTH_TOKEN: "fixture-token-for-the-test",
        E2E_STAGING_PARENT_EMAIL: "parent@example.test",
        E2E_STAGING_PARENT_PASSWORD: "not-a-real-password",
        GITHUB_REPOSITORY: "example/repo",
        GITHUB_RUN_ID: "1",
        GITHUB_RUN_ATTEMPT: "1",
      },
    },
  );
  job.watched.push(runner.pid);

  const registry = path.join(job.temp, "fixture-lease-processes");
  // Only whole `<pid>.json` entries count; anything else is not registered yet.
  const entries = () =>
    fs.existsSync(registry)
      ? fs.readdirSync(registry).flatMap((name) => {
          if (!/^\d+\.json$/.test(name)) return [];
          try {
            return [JSON.parse(fs.readFileSync(path.join(registry, name), "utf8"))];
          } catch {
            return [];
          }
        })
      : [];
  const roles = () => entries().map((e) => e.role).sort();
  const expected = ["exclusive-gate", "fixture-controller", "flow-runner"];
  assert.ok(
    await until(() => JSON.stringify(roles()) === JSON.stringify(expected)),
    `the registry names the runner, its gate and the gate's controller (got ${JSON.stringify(roles())})`,
  );
  const registered = entries();
  job.watched.push(...registered.map((e) => e.pid));
  assert.equal(registered.find((e) => e.role === "flow-runner").pid, runner.pid);
  const chain = [runner.pid, ...descendantsOf(runner.pid).map((p) => p.pid)];
  job.watched.push(...chain);
  for (const entry of registered) assert.ok(chain.includes(entry.pid), `${entry.role} belongs to the runner's process tree`);

  const res = spawnSync(process.execPath, [STOP_SCRIPT], { env: job.env, encoding: "utf8", timeout: 60_000 });
  assert.equal(res.status, 0, `${res.stdout}\n${res.stderr}`);
  assert.deepEqual(running(chain), [], "the runner, the gate, the controller and the shell between them are gone");
  assert.deepEqual(entries(), [], "their registry entries are gone with them");
  for (const role of expected) assert.match(res.stdout, new RegExp(`\\(${role}\\)`));
});

// ---------------------------------------------------------------------------
// What the stop touches, and what it never does
// ---------------------------------------------------------------------------

/** A node process that only sleeps, started the way a script would be. */
function sleeper(job, name) {
  const script = path.join(job.dir, name);
  fs.writeFileSync(script, "setInterval(() => {}, 1000);\n");
  const child = spawn(process.execPath, [script], { stdio: "ignore" });
  job.watched.push(child.pid);
  return child;
}

function writeEntry(dir, entry) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${entry.pid}.json`), JSON.stringify(entry));
}

test("the stop kills only what this job registered: not another job's gate, and not a pid that now runs something else", async (t) => {
  const { stopLeaseProcesses } = await import(pathToFileURL(STOP_SCRIPT).href);
  const job = makeJob(t);
  const registry = path.join(job.temp, "fixture-lease-processes");

  const ours = sleeper(job, "e2e-exclusive-gate.mjs");
  // The same script, started by something that is not this job.
  const otherJobs = sleeper(job, "e2e-exclusive-gate.mjs");
  // A pid this job registered as its controller, since given to another program.
  const reused = sleeper(job, "something-else.mjs");
  assert.ok(await until(() => running([ours.pid, otherJobs.pid, reused.pid]).length === 3));
  writeEntry(registry, { pid: ours.pid, role: "exclusive-gate", marker: "e2e-exclusive-gate.mjs" });
  writeEntry(registry, { pid: reused.pid, role: "fixture-controller", marker: "staging-fixture-controller.mts" });
  // An entry for a process that exited long ago.
  writeEntry(registry, { pid: 2 ** 22 + 12345, role: "flow-runner", marker: "run-maestro-flows.mjs" });

  const result = await stopLeaseProcesses({ dir: registry });
  assert.deepEqual(result.stopped, [{ pid: ours.pid, role: "exclusive-gate" }]);
  assert.deepEqual(result.survivors, []);
  assert.deepEqual(result.skipped.map((s) => s.pid), [reused.pid]);
  assert.deepEqual(running([ours.pid, otherJobs.pid, reused.pid]).sort(), [otherJobs.pid, reused.pid].sort());
  assert.deepEqual(fs.readdirSync(registry), [], "entries that name no live process of this job are removed");
});

test("the stop freezes the whole tree before it kills, so a child started in between is not missed", async () => {
  const { stopLeaseProcesses } = await import(pathToFileURL(STOP_SCRIPT).href);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lease-stop-table-"));
  try {
    writeEntry(dir, { pid: 100, role: "flow-runner", marker: "run-maestro-flows.mjs" });
    // The stop script itself (pid 900) is run by a shell (800) that a
    // registered process (700) started: neither may be touched.
    writeEntry(dir, { pid: 700, role: "fixture-family-seed", marker: "seed-fixture-families.mjs" });
    const row = (pid, ppid, command, stat = "S") => ({ pid, ppid, zombie: stat.startsWith("Z"), command });
    const base = [
      row(1, 0, "init"),
      row(100, 1, "node apps/mobile/scripts/run-maestro-flows.mjs --flows a.yaml"),
      row(101, 100, "/bin/sh -c node e2e-exclusive-gate.mjs acquire"),
      row(102, 101, "node e2e-exclusive-gate.mjs acquire"),
      row(300, 1, "node unrelated.mjs"),
      row(301, 300, "node child-of-unrelated.mjs"),
      row(700, 1, "node scripts/ci/seed-fixture-families.mjs cleanup"),
      row(800, 700, "bash -e step.sh"),
      row(900, 800, "node scripts/ci/stop-lease-processes.mjs"),
    ];
    const signals = [];
    const dead = new Set();
    let lists = 0;
    const list = () => {
      lists += 1;
      // The gate (102) started its controller (103) after the first listing
      // and before its own SIGSTOP landed.
      const table = lists === 1 ? base : [...base, row(103, 102, "node --experimental-strip-types staging-fixture-controller.mts preflight")];
      return table.filter((p) => !dead.has(p.pid));
    };
    const kill = (pid, signal) => {
      signals.push([pid, signal]);
      if (signal === "SIGKILL") dead.add(pid);
    };
    const result = await stopLeaseProcesses({ dir, selfPid: 900, list, kill, pollMs: 1 });

    assert.deepEqual(
      result.stopped.map((s) => s.pid),
      [100, 101, 102, 103],
    );
    assert.deepEqual(result.survivors, []);
    const firstKill = signals.findIndex(([, signal]) => signal === "SIGKILL");
    assert.deepEqual(
      signals.slice(0, firstKill).map(([pid, signal]) => `${signal} ${pid}`),
      ["SIGSTOP 100", "SIGSTOP 101", "SIGSTOP 102", "SIGSTOP 103"],
      "everything is frozen before anything is killed",
    );
    assert.deepEqual(
      [...new Set(signals.map(([pid]) => pid))].sort((a, b) => a - b),
      [100, 101, 102, 103],
      "no other process is signalled: not an unrelated tree, not this step's own ancestors",
    );
    assert.deepEqual(result.skipped.map((s) => s.pid), [700]);
    assert.deepEqual(fs.readdirSync(dir), ["700.json"], "the entry of the process that started this step stays");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("the stop reports a process it could not end and keeps its entry", async () => {
  const { stopLeaseProcesses } = await import(pathToFileURL(STOP_SCRIPT).href);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lease-stop-table-"));
  try {
    writeEntry(dir, { pid: 100, role: "fixture-controller", marker: "staging-fixture-controller.mts" });
    const list = () => [{ pid: 100, ppid: 1, zombie: false, command: "node staging-fixture-controller.mts preflight" }];
    const result = await stopLeaseProcesses({ dir, selfPid: 900, list, kill: () => {}, waitMs: 30, pollMs: 5 });
    assert.deepEqual(result.stopped, []);
    assert.deepEqual(result.survivors, [100]);
    assert.deepEqual(fs.readdirSync(dir), ["100.json"], "a survivor stays registered for the next release step");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("the registry writes nothing outside a CI job, and an entry goes when its process exits", async () => {
  const { leaseProcessRegistryDir, registerLeaseProcess } = await import(pathToFileURL(REGISTRY_MODULE).href);
  assert.equal(leaseProcessRegistryDir({}), null);
  assert.equal(registerLeaseProcess("flow-runner", { env: {} }), null);
  assert.equal(leaseProcessRegistryDir({ RUNNER_TEMP: "/runner/temp" }), path.join("/runner/temp", "fixture-lease-processes"));

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lease-registry-"));
  try {
    const script = path.join(dir, "registers.mjs");
    fs.writeFileSync(
      script,
      `import { registerLeaseProcess } from ${JSON.stringify(pathToFileURL(REGISTRY_MODULE).href)};\n` +
        `import fs from "node:fs";\n` +
        `const file = registerLeaseProcess("flow-runner");\n` +
        `console.log(JSON.stringify({ file, entry: JSON.parse(fs.readFileSync(file, "utf8")), pid: process.pid }));\n`,
    );
    const res = spawnSync(process.execPath, [script], { encoding: "utf8", env: { ...process.env, RUNNER_TEMP: dir } });
    assert.equal(res.status, 0, res.stderr);
    const { file, entry, pid } = JSON.parse(res.stdout);
    assert.equal(file, path.join(dir, "fixture-lease-processes", `${pid}.json`));
    assert.equal(entry.pid, pid);
    assert.equal(entry.role, "flow-runner");
    assert.equal(entry.marker, "registers.mjs");
    assert.equal(fs.existsSync(file), false, "the entry is removed when the process exits");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
