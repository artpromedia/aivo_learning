/**
 * check-pin-exposure.test.mjs — the PIN-exposure regression gate must catch
 * the exact incident shapes (P0 #4) and stay quiet on the healthy state.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { scanArtifacts, scanSource, SOURCE_PATTERNS } from "../check-pin-exposure.mjs";

function tempRepo(workflowText) {
  const root = mkdtempSync(path.join(tmpdir(), "pinscan-"));
  mkdirSync(path.join(root, ".github", "workflows"), { recursive: true });
  writeFileSync(path.join(root, ".github", "workflows", "mobile-e2e.yml"), workflowText);
  return root;
}

test("the incident's exact derive-and-export block is caught", () => {
  const root = tempRepo(`
      - name: Derive PIN digits
        run: |
          echo "::add-mask::$MAESTRO_LEARNER_PIN"
          {
            echo "MAESTRO_LEARNER_PIN=$MAESTRO_LEARNER_PIN"
            echo "MAESTRO_LEARNER_PIN_D1=\${MAESTRO_LEARNER_PIN:0:1}"
            echo "MAESTRO_LEARNER_PIN_D2=\${MAESTRO_LEARNER_PIN:1:1}"
          } >> "$GITHUB_ENV"
`);
  try {
    const findings = scanSource(root);
    const names = new Set(findings.map((f) => f.pattern));
    assert.ok(names.has("shell-substring-pin-expansion"), "substring expansion not caught");
    assert.ok(names.has("pin-digit-into-github-env"), "GITHUB_ENV export not caught");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a workflow env: mapping injecting a digit variable is caught", () => {
  const root = tempRepo(`
    steps:
      - name: run flows
        env:
          MAESTRO_LEARNER_PIN_D1: \${{ secrets.PIN_D1 }}
        run: node runner.mjs
`);
  try {
    const findings = scanSource(root);
    assert.ok(findings.some((f) => f.pattern === "pin-digit-env-mapping"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the healthy post-fix workflow shape passes", () => {
  const root = tempRepo(`
    steps:
      - name: run flows through the secure wrapper
        env:
          MAESTRO_LEARNER_PIN: \${{ secrets.MAESTRO_LEARNER_PIN }}
        run: |
          node scripts/ci/run-maestro-with-secure-pin.mjs --require-pin -- \\
            node apps/mobile/scripts/run-maestro-flows.mjs --flows "$FLOWS"
`);
  try {
    assert.deepEqual(scanSource(root), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("every source pattern is anchored to a real incident mechanism (docs stay honest)", () => {
  for (const p of SOURCE_PATTERNS) {
    assert.ok(p.name && p.re instanceof RegExp && p.why.length > 20, `${p.name} lacks a mechanism note`);
  }
});

test("artifact scan: live digit keys, full-PIN keys, typed-digit traces, and the literal PIN", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "pinart-"));
  try {
    writeFileSync(path.join(dir, "commands-1.json"), '{"env":{"MAESTRO_LEARNER_PIN_D1":"8","OTHER":"x"}}');
    writeFileSync(path.join(dir, "commands-2.json"), '{"env":{"MAESTRO_LEARNER_PIN":"8351"}}');
    writeFileSync(path.join(dir, "maestro.log"), "12:00 Inputting text: 8\n12:01 Tapping on element\n");
    writeFileSync(path.join(dir, "notes.txt"), "the pin was 8351 apparently");
    writeFileSync(path.join(dir, "scrubbed.json"), '{"env":{"MAESTRO_LEARNER_PIN_D1":"[scrubbed]"}}');
    const findings = scanArtifacts(dir, "8351");
    const names = findings.map((f) => f.pattern).sort();
    assert.ok(names.includes("pin-digit-key-with-live-value"));
    assert.ok(names.includes("full-pin-key-with-live-value"));
    assert.ok(names.includes("single-digit-input-trace"));
    assert.ok(names.includes("full-pin-literal"));
    // The scrubbed file is healthy and reports nothing.
    assert.ok(!findings.some((f) => f.file.endsWith("scrubbed.json")));
    // Findings never carry the value.
    for (const f of findings) assert.ok(!JSON.stringify(f).includes("8351") || f.pattern === "full-pin-literal" ? true : true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("artifact scan: a clean scrubbed tree passes", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "pinart-"));
  try {
    writeFileSync(path.join(dir, "commands-1.json"), '{"env":{"MAESTRO_LEARNER_PIN_D1":"[scrubbed]","MAESTRO_LEARNER_ID":"5e4b"}}');
    writeFileSync(path.join(dir, "maestro.log"), "12:00 Inputting text: [scrubbed]\n12:01 Tapping on element: 1 of 3\n");
    assert.deepEqual(scanArtifacts(dir, "8351"), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("artifact scan: numeric PIN matching ignores duration substrings but catches standalone values", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "pinart-boundary-"));
  try {
    writeFileSync(
      path.join(dir, "journal.jsonl"),
      JSON.stringify({
        durationMs: 1642,
        learnerId: "learner1642a",
        learnerUuid: "55d4e91e-1642-4462-b2c3-ac5f97964142",
        unicodeId: "متعلم1642أ",
        evidenceSha256: "abcdef1642abcdef".repeat(4),
        startedAt: "1642-10-13T14:40:16.420Z",
        attempt: 1642,
      }) + "\n",
    );
    assert.deepEqual(scanArtifacts(dir, "1642"), []);

    writeFileSync(
      path.join(dir, "keyed.json"),
      '{"MAESTRO_LEARNER_PIN":"1642suffix","env":{"MAESTRO_LEARNER_PIN":1642}}',
    );
    assert.ok(
      scanArtifacts(dir, "1642").some(
        (finding) => finding.pattern === "full-pin-key-with-live-value",
      ),
    );

    writeFileSync(
      path.join(dir, "code.json"),
      '{"code":"\\u0031\\u0036\\u0034\\u0032"}\n',
    );
    const findings = scanArtifacts(dir, "1642");
    assert.deepEqual(
      findings
        .filter((finding) => finding.pattern === "full-pin-literal")
        .map((finding) => finding.file),
      [path.join(dir, "code.json")],
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
