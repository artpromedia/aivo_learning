/**
 * Tests for the no-hosted-SDK / no-runtime-URL gate
 * (scripts/check-no-hosted-sdk-imports.mjs, CC-06).
 *
 * Four layers, mirroring the other gate meta-tests:
 *   1. the gate must PASS on the real tree (a red gate on main is real drift);
 *   2. --self-test must pass and prove every finding class can fire;
 *   3. a planted violation in a scratch repo must FAIL with the right code
 *      (the gate is not just green-by-construction);
 *   4. a repo with none of the scan roots must FAIL CLOSED — inability to
 *      look is never a pass;
 *   5. the widened scope (packages/, ml/) is mutation-proof: a planted SDK
 *      import in a shared package and a runtime URL in ml/ are caught, while
 *      ml/build/ output and test files are not application code.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const GATE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "check-no-hosted-sdk-imports.mjs");
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

function runGate(args) {
  try {
    const stdout = execFileSync(process.execPath, [GATE, ...args], { encoding: "utf8" });
    return { status: 0, stdout };
  } catch (err) {
    return { status: err.status ?? 1, stdout: String(err.stdout ?? "") + String(err.stderr ?? "") };
  }
}

test("gate passes on the current tree", () => {
  const { status, stdout } = runGate(["--repo", REPO_ROOT]);
  assert.equal(status, 0, `gate should pass on the committed tree, output:\n${stdout}`);
  assert.match(stdout, /PASS: total=0/);
});

test("gate emits schema-shaped JSON evidence with zero findings on the current tree", () => {
  const { status, stdout } = runGate(["--repo", REPO_ROOT, "--json"]);
  assert.equal(status, 0);
  const doc = JSON.parse(stdout);
  assert.equal(doc.script, "check-no-hosted-sdk-imports");
  assert.equal(doc.summary.total, 0);
  assert.ok(Array.isArray(doc.findings));
});

test("--self-test proves every finding class can fire", () => {
  const { status, stdout } = runGate(["--self-test"]);
  assert.equal(status, 0, `self-test should pass, output:\n${stdout}`);
  assert.match(stdout, /SELF-TEST PASS/);
  for (const code of [
    "HOSTED-SDK-IMPORT",
    "HOSTED-RUNTIME-URL",
    "MODEL-RUNTIME-URL",
    "HOSTED-SDK-DEPENDENCY",
    "ALLOWLIST-STALE",
    "AUDIT-SCOPE-MISSING",
  ]) {
    assert.match(stdout, new RegExp(`${code} caught`), `self-test no longer proves "${code}" can fire`);
  }
});

test("a planted direct-SDK import and adapter runtime call in a scratch repo fail the gate", () => {
  const scratch = mkdtempSync(path.join(tmpdir(), "no-hosted-sdk-planted-"));
  try {
    mkdirSync(path.join(scratch, "apps/web/src/server/brain"), { recursive: true });
    mkdirSync(path.join(scratch, "services"), { recursive: true });
    writeFileSync(
      path.join(scratch, "apps/web/src/server/brain/llm.ts"),
      'const { default: Anthropic } = await import("@anthropic-ai/sdk");\nconst client = new Anthropic();\n' +
        "await fetch(`${servingUrl}/v1/chat/completions`);\n",
    );
    // A test file with the same content must NOT count.
    mkdirSync(path.join(scratch, "apps/web/src/server/__tests__"), { recursive: true });
    writeFileSync(path.join(scratch, "apps/web/src/server/__tests__/llm.test.ts"), 'import Anthropic from "@anthropic-ai/sdk";\n');
    const { status, stdout } = runGate(["--repo", scratch, "--json"]);
    assert.equal(status, 1, "a planted violation must fail the gate");
    const doc = JSON.parse(stdout);
    const codes = doc.findings.map((f) => `${f.code}@${f.file}:${f.line}`);
    assert.ok(codes.includes("HOSTED-SDK-IMPORT@apps/web/src/server/brain/llm.ts:1"), codes.join("\n"));
    assert.ok(codes.includes("MODEL-RUNTIME-URL@apps/web/src/server/brain/llm.ts:3"), codes.join("\n"));
    assert.ok(!doc.findings.some((f) => f.file.includes("__tests__")), "test files are not application code");
    // The scratch repo has none of the allowlisted files: pendingRemoval/optional entries are quiet,
    // every other stale exemption is a finding (fail closed on stale allowlists).
    assert.ok(doc.findings.some((f) => f.code === "ALLOWLIST-STALE"));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test("a hosted SDK in a shared package and a runtime URL in ml/ are caught; ml/build and tests are not", () => {
  const scratch = mkdtempSync(path.join(tmpdir(), "no-hosted-sdk-scope-"));
  try {
    mkdirSync(path.join(scratch, "packages/shared-llm/src"), { recursive: true });
    mkdirSync(path.join(scratch, "ml/src/aivo_ml"), { recursive: true });
    mkdirSync(path.join(scratch, "ml/build/lib/aivo_ml"), { recursive: true });
    mkdirSync(path.join(scratch, "ml/tests"), { recursive: true });
    writeFileSync(path.join(scratch, "packages/shared-llm/src/client.ts"), 'import OpenAI from "openai";\nexport const c = new OpenAI();\n');
    writeFileSync(path.join(scratch, "packages/shared-llm/package.json"), JSON.stringify({ name: "@aivo/shared-llm", dependencies: { openai: "^5.0.0" } }));
    writeFileSync(path.join(scratch, "ml/src/aivo_ml/serve_direct.py"), 'URL = f"{host}/v1/chat/completions"\n');
    writeFileSync(path.join(scratch, "ml/requirements.txt"), "torch==2.14\nanthropic>=0.5\n");
    // Build output and tests must NOT count.
    writeFileSync(path.join(scratch, "ml/build/lib/aivo_ml/harness.py"), 'URL = f"{host}/v1/chat/completions"\n');
    writeFileSync(path.join(scratch, "ml/tests/test_serve.py"), 'assert endpoint == "/v1/chat/completions"\nimport openai\n');
    const { status, stdout } = runGate(["--repo", scratch, "--json"]);
    assert.equal(status, 1, "planted violations under packages/ and ml/ must fail the gate");
    const doc = JSON.parse(stdout);
    const codes = doc.findings.map((f) => `${f.code}@${f.file}:${f.line}`);
    assert.ok(codes.includes("HOSTED-SDK-IMPORT@packages/shared-llm/src/client.ts:1"), codes.join("\n"));
    assert.ok(codes.includes("HOSTED-SDK-DEPENDENCY@packages/shared-llm/package.json:0"), codes.join("\n"));
    assert.ok(codes.includes("MODEL-RUNTIME-URL@ml/src/aivo_ml/serve_direct.py:1"), codes.join("\n"));
    assert.ok(codes.includes("HOSTED-SDK-DEPENDENCY@ml/requirements.txt:0"), codes.join("\n"));
    assert.ok(!doc.findings.some((f) => f.file.startsWith("ml/build/")), "build output is not application code");
    assert.ok(!doc.findings.some((f) => f.file.startsWith("ml/tests/")), "tests are not application code");
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test("gate fails closed on a repo with none of the scan roots", () => {
  const empty = mkdtempSync(path.join(tmpdir(), "no-hosted-sdk-empty-"));
  try {
    const { status, stdout } = runGate(["--repo", empty, "--quiet"]);
    assert.equal(status, 1, "an empty repo must fail the gate, never pass by absence");
    assert.match(stdout, /AUDIT-SCOPE-MISSING/);
    assert.match(stdout, /FAIL: total=/);
  } finally {
    rmSync(empty, { recursive: true, force: true });
  }
});
