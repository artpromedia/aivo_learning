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

// The scrubber skips text that cannot contain the value instead of parsing
// it (5-6 minutes per iOS job otherwise). That shortcut must never change a
// byte of what the full pass would have produced, so it is held against the
// full pass itself on a fuzzed corpus: JSON, JSONL, log lines, digits spelt
// as \u003X escapes, the value glued to identifiers and numbers.
const SCRUB_EQUIVALENCE_DRIVER = String.raw`
import json, random, re, sys

source = sys.stdin.read()
start = source.index("JSON_STRING = ")
end = source.index("PIN_ENV = ")
namespace = {"json": json, "re": re}
exec(source[start:end], namespace)
fast = namespace["scrub_numeric"]
assert "ESCAPED_DIGIT" in namespace, "the scrubber under test has no fast path"

JSON_STRING = re.compile(r'"(?:[^"\\]|\\.)*"')
def full(text, value):
    """The full pass, with no shortcut: the reference."""
    token = re.compile(r'(?<![\w.+-])' + re.escape(value) + r'(?![\w.+-])')
    try:
        structured = isinstance(json.loads(text), (dict, list))
    except (ValueError, TypeError):
        structured = False
    if structured:
        def scrub_string(match):
            original = match.group()
            decoded = json.loads(original)
            cleaned = token.sub("[scrubbed]", decoded)
            return original if cleaned == decoded else json.dumps(cleaned, ensure_ascii=False)
        return JSON_STRING.sub(scrub_string, text)
    lines = text.splitlines(keepends=True)
    if len(lines) > 1:
        return "".join(full(line, value) for line in lines)
    return token.sub("[scrubbed]", text)

rng = random.Random(20261111)
def escaped(value):
    return "".join("\\u%04x" % ord(ch) for ch in value)
def fragment(value):
    return rng.choice([
        value, " " + value + " ", "pin " + value, value + "!", "x" + value, value + "x", value + ".5", "1" + value,
        "-" + value, value[:2] + " " + value[2:], value[::-1], "id-" + value + "-z", "Inputting text: " + value,
        "bounds [0," + value + "]", str(rng.randrange(10 ** 9)), "", "tap", "über " + value, "q\"" + value + "\"q",
    ])
def json_value(value, depth=0):
    kind = rng.randrange(8 if depth < 3 else 5)
    if kind == 0: return fragment(value)
    if kind == 1: return int(value) if rng.random() < 0.5 else rng.randrange(10 ** 6)
    if kind == 2: return rng.choice([None, True, False, 1.5, float(value) + 0.25])
    if kind == 3: return fragment(value) + "\n" + fragment(value)
    if kind == 4: return "\\u003" + fragment(value)
    if kind in (5, 6): return {fragment(value) or "k": json_value(value, depth + 1) for _ in range(rng.randrange(4))}
    return [json_value(value, depth + 1) for _ in range(rng.randrange(4))]
def document(value):
    doc = json.dumps(json_value(value, 0) if rng.random() < 0.8 else [json_value(value)], ensure_ascii=rng.random() < 0.5,
                     indent=rng.choice([None, None, 2]))
    if rng.random() < 0.3:
        # Spell the value's digits as escapes inside a string: only decoding reveals it.
        doc = doc.replace('"' + value + '"', '"' + escaped(value) + '"').replace(" " + value + " ", " " + escaped(value) + " ")
    return doc
def sample(value):
    kind = rng.randrange(7)
    if kind == 0: return document(value)
    if kind == 1: return "\n".join(document(value).replace("\n", " ") for _ in range(rng.randrange(1, 5))) + rng.choice(["", "\n"])
    if kind == 2: return "\n".join(fragment(value) for _ in range(rng.randrange(1, 6))) + rng.choice(["", "\n", "\r\n"])
    if kind == 3: return fragment(value)
    if kind == 4: return document(value) + "\n" + fragment(value) + "\n" + document(value).replace("\n", " ")
    if kind == 5: return "MAESTRO_LEARNER_PIN=" + value + "\nnote \\u0034 " + escaped(value) + " " + fragment(value)
    return "{" + fragment(value)  # not JSON after all

cases = differed = touched = 0
for value in ["4821", "0007", "1234", "9999", "31337"]:
    for _ in range(4000):
        text = sample(value)
        want = full(text, value)
        got = fast(text, value)
        cases += 1
        touched += want != text
        if got != want:
            differed += 1
            if differed <= 3:
                print("DIFF value=%r\ntext=%r\nfull=%r\nfast=%r" % (value, text, want, got))
print(json.dumps({"cases": cases, "differed": differed, "touched": touched}))
`;

test("every scrubber's shortcut is byte-identical to the full pass", () => {
  const workflow = loadWorkflow();
  const scrubSteps = getScrubSteps(workflow);
  assert.equal(scrubSteps.length, 4);
  for (const { jobName, step } of scrubSteps) {
    const script = step.run.match(/^python3 - <<'EOF'\n([\s\S]*?)\nEOF(?:\n|$)/);
    assert.ok(script, `${jobName} scrub step must contain the Python scrubber`);
    const output = execFileSync("python3", ["-c", SCRUB_EQUIVALENCE_DRIVER], { input: script[1], encoding: "utf8" });
    const result = JSON.parse(output.trim().split("\n").at(-1));
    assert.equal(result.cases, 20000, jobName);
    assert.equal(result.differed, 0, `${jobName}: ${output.slice(0, 1500)}`);
    // The corpus must exercise the scrub itself, not only text it leaves alone.
    assert.ok(result.touched > 2000, `${jobName}: only ${result.touched} of ${result.cases} cases were scrubbed`);
  }
});

// The whole scrubber, end to end, against a reference that scans every file
// with every pattern and no shortcut: same files in, same bytes out.
const SCRUB_PIPELINE_DRIVER = String.raw`
import json, os, pathlib, random, re, subprocess, sys, tempfile

script = sys.stdin.read()
EMAIL, PASSWORD, PIN = "parent.fixture@example.test", "Corr3ct-Horse!", "4821"

JSON_STRING = re.compile(r'"(?:[^"\\]|\\.)*"')
PIN_JSON = re.compile(r'("MAESTRO_LEARNER_PIN(?:_D[1-4])?"\s*[:=]\s*)(?:"(?:[^"\\]|\\.)*"|[^\s,}\]]+)')
PIN_ENV = re.compile(r'^(MAESTRO_LEARNER_PIN(?:_D[1-4])?=).*$', re.M)
PIN_INPUT = re.compile(r'(Inputting text:?\s*)["\']?\d["\']?\s*$', re.M)
PIN_KV = re.compile(r'(\bMAESTRO_LEARNER_PIN(?:_D[1-4])?\s*=\s*)[^\s,}\])"\']+')
def full_numeric(text, value):
    token = re.compile(r'(?<![\w.+-])' + re.escape(value) + r'(?![\w.+-])')
    try:
        structured = isinstance(json.loads(text), (dict, list))
    except (ValueError, TypeError):
        structured = False
    if structured:
        def scrub_string(match):
            original = match.group()
            decoded = json.loads(original)
            cleaned = token.sub("[scrubbed]", decoded)
            return original if cleaned == decoded else json.dumps(cleaned, ensure_ascii=False)
        return JSON_STRING.sub(scrub_string, text)
    lines = text.splitlines(keepends=True)
    if len(lines) > 1:
        return "".join(full_numeric(line, value) for line in lines)
    return token.sub("[scrubbed]", text)
def reference(text):
    out = text
    for v in [EMAIL, PASSWORD, PIN]:
        out = full_numeric(out, v) if v.isdigit() else out.replace(v, "[scrubbed]")
    out = PIN_JSON.sub(r'\1"[scrubbed]"', out)
    out = PIN_ENV.sub(r'\1[scrubbed]', out)
    out = PIN_INPUT.sub(r'\1[scrubbed]', out)
    out = PIN_KV.sub(r'\1[scrubbed]', out)
    return out

rng = random.Random(4821)
PIECES = [
    "12:00:01.123 [INFO] Tap on id: lesson-next COMPLETED", "Inputting text: 4", "Inputting text 8", 'Inputting text: "2"',
    "Inputting text: " + EMAIL, "Inputting text: " + PASSWORD, "typed " + PASSWORD + " into field", "pin " + PIN, "id-" + PIN + "-x",
    "MAESTRO_LEARNER_PIN=" + PIN, "MAESTRO_LEARNER_PIN_D3=2", "export MAESTRO_LEARNER_PIN_D1=4 # note",
    "DefineVariablesCommand(env={MAESTRO_A=b, MAESTRO_LEARNER_PIN_D1=4, MAESTRO_LEARNER_PIN=" + PIN + "})",
    json.dumps({"env": {"MAESTRO_LEARNER_PIN": PIN, "MAESTRO_LEARNER_PIN_D2": "8", "MAESTRO_PARENT_EMAIL": EMAIL}}),
    json.dumps({"bounds": "[0," + PIN + "]", "text": "code " + PIN, "n": int(PIN), "sha": "ab" + PIN + "cd"}),
    '{"text": "\\u0034\\u0038\\u0032\\u0031", "other": "\\u0034 8 2 1"}', "2026-11-11 06:16:29 SpringBoard[" + PIN + "] launch",
    "kernel: nothing to see here", "", "MAESTRO_LEARNER_PINS=many", "Inputting texts: 4", "über " + PIN + " ünïcode",
]
def sample():
    kind = rng.randrange(5)
    if kind == 0:
        return json.dumps([json.loads(p) if p.startswith("{") and "\\u" not in p else p for p in rng.sample(PIECES, rng.randrange(1, 6))],
                          indent=rng.choice([None, 2]), ensure_ascii=rng.random() < 0.5)
    lines = [rng.choice(PIECES) for _ in range(rng.randrange(1, 9))]
    return rng.choice(["\n", "\r\n"]).join(lines) + rng.choice(["", "\n"])

root = pathlib.Path(tempfile.mkdtemp(prefix="scrub-pipeline-"))
home_tests = root / "home" / ".maestro" / "tests"
report = root / "runner-temp" / "maestro-report"
expected = {}
for i in range(1500):
    base = home_tests if i % 3 else report
    path = base / ("run-%d" % (i % 7)) / ("flow-%d" % (i % 11)) / ("%s-%d.%s" % (rng.choice(["maestro", "device-simulator", "commands"]), i, rng.choice(["log", "json", "txt"])))
    path.parent.mkdir(parents=True, exist_ok=True)
    text = sample()
    path.write_text(text, errors="surrogateescape", newline="")
    # The scrubber reads in text mode (line endings arrive as LF) and only
    # rewrites a file it changed; an untouched file keeps its own bytes.
    seen = text.replace("\r\n", "\n").replace("\r", "\n")
    want = reference(seen)
    expected[path] = (want, want != seen) if want != seen else (text, False)
(home_tests / "run-0" / "screen.png").write_bytes(b"\x89PNG " + PIN.encode())

env = dict(os.environ, HOME=str(root / "home"), RUNNER_TEMP=str(root / "runner-temp"), SCRUB_VALUES="\n".join([EMAIL, PASSWORD, PIN]))
for name in ("SCRUB_PARENT_EMAIL", "SCRUB_PARENT_PASSWORD"):
    env.pop(name, None)
done = subprocess.run([sys.executable, "-"], input=script, env=env, capture_output=True, text=True)
assert done.returncode == 0, done.stderr[-800:]
differed = touched = 0
for path, (want, changed) in expected.items():
    got = path.read_text(errors="surrogateescape", newline="")
    touched += changed
    if got != want:
        differed += 1
        if differed <= 3:
            print("DIFF %s\nwant=%r\n got=%r" % (path.name, want, got))
png = (home_tests / "run-0" / "screen.png").read_bytes()
print(json.dumps({"files": len(expected), "differed": differed, "touched": touched, "pngUntouched": png.endswith(PIN.encode()), "stdout": done.stdout.strip()}))
`;

test("every scrubber, end to end, writes exactly what a scan of every file with every pattern writes", () => {
  const workflow = loadWorkflow();
  const scrubSteps = getScrubSteps(workflow);
  assert.equal(scrubSteps.length, 4);
  for (const { jobName, step } of scrubSteps) {
    const script = step.run.match(/^python3 - <<'EOF'\n([\s\S]*?)\nEOF(?:\n|$)/);
    assert.ok(script, `${jobName} scrub step must contain the Python scrubber`);
    const output = execFileSync("python3", ["-c", SCRUB_PIPELINE_DRIVER], { input: script[1], encoding: "utf8" });
    const result = JSON.parse(output.trim().split("\n").at(-1));
    assert.equal(result.files, 1500, jobName);
    assert.equal(result.differed, 0, `${jobName}: ${output.slice(0, 1500)}`);
    assert.ok(result.touched > 500, `${jobName}: only ${result.touched} files needed scrubbing`);
    assert.equal(result.pngUntouched, true, `${jobName}: an image was rewritten`);
  }
});

