/**
 * Memory telemetry in the workflows must be readable from the end of a job
 * log. Each step that measures a peak with /usr/bin/time (and each [memory]
 * sampler) also appends its line to $RUNNER_TEMP/memory-peaks.log, and every
 * job that records one ends with a step, run on every outcome, that prints
 * the recorded peaks again. Before this, verify-static's typecheck peak sat
 * hundreds of lines above the tail of its log, and e2e-realinfra.yml ran
 * `next dev --turbopack` (6144 MB heap) with no telemetry at all.
 *
 * Run: node --test scripts/__tests__/workflow-memory-peaks.test.mjs
 * (also run by release:gate:meta)
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const WF_DIR = join(ROOT, ".github", "workflows");
const PYTHON = process.platform === "win32" ? "python" : "python3";
const PEAKS = '"${RUNNER_TEMP}/memory-peaks.log"';
const FINAL_STEP = "Memory peaks recorded by this job";

function loadWorkflow(file) {
  const res = spawnSync(
    PYTHON,
    ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", join(WF_DIR, file)],
    { encoding: "utf8" },
  );
  assert.equal(res.status, 0, `${file}: ${res.stderr}`);
  return JSON.parse(res.stdout);
}

const workflows = readdirSync(WF_DIR)
  .filter((f) => /\.ya?ml$/.test(f))
  .sort()
  .map((f) => ({ file: f, wf: loadWorkflow(f) }));

/** Steps whose run script measures a peak in the ci.yml style (`-f '... peaked at %M kB'`) or samples memory. */
function measuringLines(run) {
  return String(run ?? "")
    .split("\n")
    .filter((l) => /\/usr\/bin\/time\b.*-f .*peaked at %M kB/.test(l) || /echo "\[memory\]/.test(l));
}

test("every peak and [memory] sample in a workflow is also appended to memory-peaks.log", () => {
  const problems = [];
  let measured = 0;
  for (const { file, wf } of workflows) {
    for (const [jobName, job] of Object.entries(wf.jobs ?? {})) {
      for (const step of job.steps ?? []) {
        for (const line of measuringLines(step.run)) {
          measured += 1;
          const ok = /\/usr\/bin\/time\b/.test(line)
            ? line.trimEnd().endsWith(`-o >(tee -a ${PEAKS} >&2) \\`)
            : line.trimEnd().endsWith(`| tee -a ${PEAKS}`);
          if (!ok) problems.push(`${file} ${jobName} "${step.name}": ${line.trim()}`);
        }
      }
    }
  }
  assert.ok(measured >= 10, `found the measured steps (${measured})`);
  assert.deepEqual(problems, []);
});

test("every job that records a peak ends with the always-run peak summary", () => {
  const problems = [];
  const jobs = [];
  for (const { file, wf } of workflows) {
    for (const [jobName, job] of Object.entries(wf.jobs ?? {})) {
      const steps = job.steps ?? [];
      if (!steps.some((s) => measuringLines(s.run).length > 0)) continue;
      jobs.push(`${file}:${jobName}`);
      const last = steps[steps.length - 1];
      if (last?.name !== FINAL_STEP) problems.push(`${file} ${jobName}: last step is "${last?.name}", not "${FINAL_STEP}"`);
      else if (last.if !== "always()") problems.push(`${file} ${jobName}: "${FINAL_STEP}" must run if: always()`);
    }
  }
  for (const expected of [
    "ci.yml:verify-static",
    "ci.yml:verify-web-test",
    "ci.yml:verify-build-target",
    "ci.yml:infra-integration",
    "ci.yml:real-service-journeys",
    "e2e.yml:authority-stacks",
    "e2e-realinfra.yml:realinfra",
  ]) {
    assert.ok(jobs.includes(expected), `${expected} records a peak`);
  }
  assert.deepEqual(problems, []);
});

test("e2e-realinfra.yml measures the next dev event-chain step", () => {
  const steps = workflows.find((w) => w.file === "e2e-realinfra.yml").wf.jobs.realinfra.steps;
  const step = steps.find((s) => s.name === "Run real-infra event-chain E2E");
  const run = String(step.run);
  assert.match(run, /free -m[\s\S]*npx playwright test tests\/realinfra[\s\S]*free -m/);
  assert.match(run, /\/usr\/bin\/time .*peaked at %M kB/);
  assert.match(run, /echo "\[memory\]/);
  assert.match(run, /exit "\$\{status\}"/, "the Playwright exit status is the step's");
});

test("the summary step prints every recorded peak and the highest sample", () => {
  const steps = workflows.find((w) => w.file === "ci.yml").wf.jobs["verify-static"].steps;
  const script = steps[steps.length - 1].run;
  const dir = mkdtempSync(join(tmpdir(), "memory-peaks-test-"));
  try {
    writeFileSync(
      join(dir, "memory-peaks.log"),
      [
        "typecheck: 301.22 s; its largest process peaked at 5794784 kB",
        "[memory] 10:00:15 used=3000MB available=4800MB swap-used=0MB largest: node 2900000 kB",
        "[memory] 10:00:30 used=6100MB available=1700MB swap-used=12MB largest: node 5900000 kB",
        "[memory] 10:00:45 used=5000MB available=2800MB swap-used=12MB largest: node 4800000 kB",
        "Command exited with non-zero status 1",
        "web build: 223.10 s; its largest process peaked at 5600000 kB",
        "",
      ].join("\n"),
    );
    const res = spawnSync("bash", ["-eo", "pipefail", "-c", script], { encoding: "utf8", env: { ...process.env, RUNNER_TEMP: dir } });
    assert.equal(res.status, 0, res.stderr);
    assert.deepEqual(res.stdout.trim().split("\n"), [
      "typecheck: 301.22 s; its largest process peaked at 5794784 kB",
      "web build: 223.10 s; its largest process peaked at 5600000 kB",
      "highest [memory] sample: [memory] 10:00:30 used=6100MB available=1700MB swap-used=12MB largest: node 5900000 kB",
    ]);

    const empty = mkdtempSync(join(tmpdir(), "memory-peaks-empty-"));
    const none = spawnSync("bash", ["-eo", "pipefail", "-c", script], { encoding: "utf8", env: { ...process.env, RUNNER_TEMP: empty } });
    rmSync(empty, { recursive: true, force: true });
    assert.equal(none.status, 0);
    assert.match(none.stdout, /no memory peak was recorded/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
