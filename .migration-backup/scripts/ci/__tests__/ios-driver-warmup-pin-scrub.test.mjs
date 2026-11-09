import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { scanArtifacts } from "../check-pin-exposure.mjs";

const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const WORKFLOW_PATH = path.join(REPO_ROOT, ".github", "workflows", "mobile-e2e.yml");
const WARMUP_SCRIPT = path.join(REPO_ROOT, "apps", "mobile", "scripts", "ios-driver-warmup.sh");
const SCRUB_STEP_NAME = "Scrub credentials from Maestro debug output";

function loadWorkflow() {
  const json = execFileSync(
    "python3",
    [
      "-c",
      "import json,sys,yaml; print(json.dumps(yaml.safe_load(open(sys.argv[1], encoding='utf-8'))))",
      WORKFLOW_PATH,
    ],
    { encoding: "utf8" },
  );
  return JSON.parse(json);
}

function getScrubSteps(workflow) {
  return Object.entries(workflow.jobs).flatMap(([jobName, job]) =>
    (job.steps ?? [])
      .filter((step) => step.name === SCRUB_STEP_NAME)
      .map((step) => ({ jobName, job, step })),
  );
}

test("iOS driver warm-up removes flow variables but retains Maestro CLI and driver config", () => {
  const temp = mkdtempSync(path.join(tmpdir(), "maestro-warmup-pin-"));
  try {
    const bin = path.join(temp, "bin");
    const runnerTemp = path.join(temp, "runner-temp");
    const capture = path.join(temp, "maestro-env.txt");
    mkdirSync(bin, { recursive: true });
    mkdirSync(runnerTemp, { recursive: true });
    writeFileSync(
      path.join(bin, "maestro"),
      '#!/usr/bin/env bash\nset -euo pipefail\nprintenv | sort > "$CAPTURE_FILE"\n',
      { mode: 0o755 },
    );

    execFileSync("bash", [WARMUP_SCRIPT, "1"], {
      cwd: REPO_ROOT,
      env: {
        ...process.env,
        PATH: `${bin}${path.delimiter}${process.env.PATH ?? ""}`,
        RUNNER_TEMP: runnerTemp,
        CAPTURE_FILE: capture,
        MAESTRO_LEARNER_PIN_D1: "5",
        MAESTRO_LEARNER_PIN: "1234",
        MAESTRO_PARENT_PASSWORD: "x",
        MAESTRO_CLI_NO_ANALYTICS: "1",
        MAESTRO_DRIVER_STARTUP_TIMEOUT: "1",
      },
      encoding: "utf8",
    });

    const captured = readFileSync(capture, "utf8");
    assert.doesNotMatch(captured, /^MAESTRO_(?!CLI_|DRIVER_)/m);
    assert.match(captured, /^MAESTRO_CLI_NO_ANALYTICS=1$/m);
    assert.match(captured, /^MAESTRO_DRIVER_STARTUP_TIMEOUT=1$/m);
    assert.doesNotMatch(captured, /^MAESTRO_LEARNER_PIN(?:_D[1-4])?=/m);
    assert.doesNotMatch(captured, /^MAESTRO_PARENT_PASSWORD=/m);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

test("both iOS simulator log collectors bound capture and preserve partial logs on failure", () => {
  const workflow = loadWorkflow();
  const collectors = Object.values(workflow.jobs).flatMap((job) =>
    (job.steps ?? []).filter((step) => step.name === "Collect simulator diagnostics (success and failure)"),
  );
  assert.equal(collectors.length, 2);

  for (const step of collectors) {
    assert.equal(step.if, "always()");
    execFileSync("bash", ["-n"], { input: step.run });
    const script = step.run.match(/python3 - "\$SIM_UDID" "\$RUNNER_TEMP\/simulator-log.txt" <<'PY'\n([\s\S]*?)\nPY(?:\n|$)/);
    assert.ok(script, "collector must contain the bounded Python log capture");

    for (const outcome of ["success", "timeout", "nonzero", "oserror"]) {
      const temp = mkdtempSync(path.join(tmpdir(), "ios-simulator-log-"));
      try {
        const outputPath = path.join(temp, "simulator-log.txt");
        const output = execFileSync("python3", ["-", "test-udid", outputPath], {
          encoding: "utf8",
          input: `
import subprocess
from unittest.mock import patch

def capture(args, **kwargs):
    assert args == ["xcrun", "simctl", "spawn", "test-udid", "log", "show", "--style", "compact", "--last", "45m"]
    assert kwargs["timeout"] == 90
    kwargs["stdout"].write(b"captured simulator output\\n")
    if ${JSON.stringify(outcome)} == "timeout":
        raise subprocess.TimeoutExpired(args, kwargs["timeout"])
    if ${JSON.stringify(outcome)} == "oserror":
        raise OSError("simulator unavailable")
    return subprocess.CompletedProcess(args, 3 if ${JSON.stringify(outcome)} == "nonzero" else 0)

with patch("subprocess.run", side_effect=capture) as run:
    exec(${JSON.stringify(script[1])})
    assert run.call_count == 1
`,
        });
        assert.equal(readFileSync(outputPath, "utf8"), "captured simulator output\n");
        if (outcome === "success") {
          assert.equal(output, "");
        } else {
          assert.match(output, /^::warning title=Simulator diagnostics /);
          if (outcome === "timeout") assert.match(output, /Saved partial simulator log after 90 seconds/);
          if (outcome === "nonzero") assert.match(output, /exited with status 3/);
          if (outcome === "oserror") assert.match(output, /unavailable::OSError/);
        }
      } finally {
        rmSync(temp, { recursive: true, force: true });
      }
    }
  }
});

test("all four scrubbers remove PIN values in Maestro command maps before artifact uploads", () => {
  const workflow = loadWorkflow();
  const scrubSteps = getScrubSteps(workflow);
  assert.equal(scrubSteps.length, 4);

  const original =
    "DefineVariablesCommand(env={MAESTRO_A=b, MAESTRO_LEARNER_PIN_D1=5, MAESTRO_LEARNER_PIN_D2=7})\n";
  const expected =
    "DefineVariablesCommand(env={MAESTRO_A=b, MAESTRO_LEARNER_PIN_D1=[scrubbed], MAESTRO_LEARNER_PIN_D2=[scrubbed]})\n";

  for (const { jobName, job, step } of scrubSteps) {
    assert.equal(step.if, "always()", `${jobName} scrub step must run on every outcome`);
    const script = step.run.match(/^python3 - <<'EOF'\n([\s\S]*?)\nEOF(?:\n|$)/);
    assert.ok(script, `${jobName} scrub step must contain the Python scrubber`);

    const temp = mkdtempSync(path.join(tmpdir(), "maestro-map-scrub-"));
    try {
      const home = path.join(temp, "home");
      const runnerTemp = path.join(temp, "runner-temp");
      const homeLogs = path.join(home, ".maestro", "tests", "run-1");
      const reportLogs = path.join(runnerTemp, "maestro-report");
      mkdirSync(homeLogs, { recursive: true });
      mkdirSync(reportLogs, { recursive: true });
      const homeLog = path.join(homeLogs, "maestro.log");
      const reportLog = path.join(reportLogs, "maestro.log");
      writeFileSync(homeLog, original);
      writeFileSync(reportLog, original);

      execFileSync("python3", ["-"], {
        input: script[1],
        env: {
          ...process.env,
          HOME: home,
          RUNNER_TEMP: runnerTemp,
          SCRUB_VALUES: "",
        },
        encoding: "utf8",
      });

      assert.equal(readFileSync(homeLog, "utf8"), expected);
      assert.equal(readFileSync(reportLog, "utf8"), expected);
      assert.deepEqual(scanArtifacts(path.join(home, ".maestro", "tests")), []);
      assert.deepEqual(scanArtifacts(path.join(runnerTemp, "maestro-report")), []);
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }

    const steps = job.steps ?? [];
    const scrubIndex = steps.findIndex((candidate) => candidate.id === "scrub-artifacts");
    assert.notEqual(scrubIndex, -1, `${jobName} scrub step must have id scrub-artifacts`);
    for (const [index, candidate] of steps.entries()) {
      if (/e2e-lane-result\.mjs|generate-e2e-certification\.mjs|verify-lesson-completion-ledger\.mjs/.test(candidate.run ?? "")) {
        assert.ok(index < scrubIndex, `${jobName} scrub cannot precede its journal or certification consumer`);
      }

      if (index <= scrubIndex || !String(candidate.uses ?? "").startsWith("actions/upload-artifact@")) continue;
      const artifactPath = Array.isArray(candidate.with?.path)
        ? candidate.with.path.join("\n")
        : String(candidate.with?.path ?? "");
      if (!/(?:maestro-report|\.maestro\/tests)/.test(artifactPath)) continue;
      assert.match(
        candidate.if ?? "",
        /steps\.scrub-artifacts\.outcome\s*==\s*['"]success['"]/,
        `${jobName} sensitive upload must require successful scrubbing`,
      );
    }
  }

  let sensitiveUploads = 0;
  for (const [jobName, job] of Object.entries(workflow.jobs)) {
    const steps = job.steps ?? [];
    const scrubIndex = steps.findIndex((step) => step.id === "scrub-artifacts");
    for (const [index, step] of steps.entries()) {
      if (!String(step.uses ?? "").startsWith("actions/upload-artifact@")) continue;
      const artifactPath = Array.isArray(step.with?.path)
        ? step.with.path.join("\n")
        : String(step.with?.path ?? "");
      if (!/(?:maestro-report|\.maestro\/tests)/.test(artifactPath)) continue;
      sensitiveUploads += 1;
      assert.ok(scrubIndex >= 0, `${jobName} has a sensitive upload but no scrub step`);
      assert.ok(index > scrubIndex, `${jobName} sensitive upload must follow scrubbing`);
      assert.match(
        step.if ?? "",
        /steps\.scrub-artifacts\.outcome\s*==\s*['"]success['"]/,
        `${jobName} sensitive upload must require successful scrubbing`,
      );
    }
  }
  assert.ok(sensitiveUploads > 0, "workflow must contain Maestro report/debug uploads");
});

test("all four scrubbers preserve JSON/JSONL evidence identities containing PIN digits", () => {
  const workflow = loadWorkflow();
  const scrubSteps = getScrubSteps(workflow);
  assert.equal(scrubSteps.length, 4);

  const journal = {
    kind: "flow-final",
    flow: "language-preauth-persist.yaml",
    status: "passed",
    durationMs: 1642,
    exitCode: 0,
    startedAt: "1642-10-13T14:40:16.420Z",
    attempt: 1642,
    learnerId: "learner1642a",
    learnerUuid: "55d4e91e-1642-4462-b2c3-ac5f97964142",
    unicodeId: "متعلم1642أ",
    evidenceSha256: "abcdef1642abcdef".repeat(4),
  };
  const journalLine = JSON.stringify(journal);

  for (const { jobName, step } of scrubSteps) {
    const script = step.run.match(
      /^python3 - <<'EOF'\n([\s\S]*?)\nEOF(?:\n|$)/,
    );
    assert.ok(script, `${jobName} scrub step must contain the Python scrubber`);

    const temp = mkdtempSync(path.join(tmpdir(), "maestro-journal-scrub-"));
    try {
      const home = path.join(temp, "home");
      const runnerTemp = path.join(temp, "runner-temp");
      const reportDir = path.join(runnerTemp, "maestro-report");
      mkdirSync(reportDir, { recursive: true });
      const journalPath = path.join(reportDir, "journal.jsonl");
      const logPath = path.join(reportDir, "maestro.log");
      const evidencePath = path.join(reportDir, "evidence.json");
      writeFileSync(journalPath, `${journalLine}\n${journalLine}\n`);
      writeFileSync(evidencePath, JSON.stringify(journal, null, 2));
      writeFileSync(
        logPath,
        "pin=1642 code 1642, PIN:1642 Inputting text:1642\n",
      );
      const secretsPath = path.join(reportDir, "commands.json");
      writeFileSync(
        secretsPath,
        '{"MAESTRO_LEARNER_PIN":1642,"text":"\\u0031\\u0036\\u0034\\u0032"}',
      );

      execFileSync("python3", ["-"], {
        input: script[1],
        env: {
          ...process.env,
          HOME: home,
          RUNNER_TEMP: runnerTemp,
          SCRUB_VALUES: "1642",
          MAESTRO_LEARNER_PIN: "1642",
          SCRUB_PARENT_EMAIL: "",
          SCRUB_PARENT_PASSWORD: "",
        },
        encoding: "utf8",
      });

      const journalLines = readFileSync(journalPath, "utf8")
        .trim()
        .split(/\r?\n/);
      assert.equal(journalLines.length, 2);
      for (const line of journalLines) {
        assert.deepEqual(JSON.parse(line), journal);
      }
      assert.deepEqual(JSON.parse(readFileSync(evidencePath, "utf8")), journal);
      assert.equal(
        readFileSync(evidencePath, "utf8"),
        JSON.stringify(journal, null, 2),
      );
      assert.equal(
        readFileSync(journalPath, "utf8"),
        `${journalLine}\n${journalLine}\n`,
      );
      assert.deepEqual(JSON.parse(readFileSync(secretsPath, "utf8")), {
        MAESTRO_LEARNER_PIN: "[scrubbed]",
        text: "[scrubbed]",
      });
      assert.equal(
        readFileSync(logPath, "utf8"),
        "pin=[scrubbed] code [scrubbed], PIN:[scrubbed] Inputting text:[scrubbed]\n",
      );
      assert.deepEqual(scanArtifacts(reportDir, "1642"), []);
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  }
});
