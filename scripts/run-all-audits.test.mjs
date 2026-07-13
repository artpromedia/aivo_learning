import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import test from "node:test";

const RUNNER = fileURLToPath(new URL("./run-all-audits.mjs", import.meta.url));

function runFixture(mode, { stale = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), "aivo-release-gate-"));
  const bin = join(root, "bin");
  const sweep = join(root, ".sweep");
  mkdirSync(bin, { recursive: true });
  mkdirSync(sweep, { recursive: true });
  const findings = join(sweep, "findings-fixture.json");
  if (stale) {
    writeFileSync(
      findings,
      JSON.stringify({ script: "fixture", findings: [], summary: { total: 0, p0: 0, p1: 0, p2: 0, p3: 0 } }),
    );
  }

  const fakePnpm = join(bin, "pnpm");
  writeFileSync(
    fakePnpm,
    `#!/usr/bin/env node
const fs = require("node:fs");
const path = require("node:path");
const output = path.join(process.env.RELEASE_GATE_TEST_ROOT, ".sweep", "findings-fixture.json");
const valid = { script: "fixture", findings: [], summary: { total: 0, p0: 0, p1: 0, p2: 0, p3: 0 } };
switch (process.env.FAKE_GATE_MODE) {
  case "pass":
    fs.writeFileSync(output, JSON.stringify(valid));
    process.exit(0);
  case "nonzero":
    fs.writeFileSync(output, JSON.stringify(valid));
    process.exit(7);
  case "malformed":
    fs.writeFileSync(output, "{ definitely-not-json");
    process.exit(0);
  case "invalid-schema":
    fs.writeFileSync(output, JSON.stringify({ findings: [] }));
    process.exit(0);
  case "p2":
    valid.findings.push({ severity: "P2", file: "fixture", line: 1, message: "unfinished" });
    valid.summary = { total: 1, p0: 0, p1: 0, p2: 1, p3: 0 };
    fs.writeFileSync(output, JSON.stringify(valid));
    process.exit(0);
  case "missing":
    process.exit(0);
  default:
    process.exit(9);
}
`,
  );
  chmodSync(fakePnpm, 0o755);

  return spawnSync(process.execPath, [RUNNER], {
    encoding: "utf8",
    env: {
      ...process.env,
      NODE_ENV: "test",
      FAKE_GATE_MODE: mode,
      RELEASE_GATE_TEST_ROOT: root,
      RELEASE_GATE_TEST_GATES: JSON.stringify([
        { key: "fixture", findings: ".sweep/findings-fixture.json" },
      ]),
      PATH: `${bin}${delimiter}${process.env.PATH ?? ""}`,
    },
  });
}

test("release gate accepts fresh schema-valid zero-finding evidence", () => {
  const result = runFixture("pass");
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

for (const [name, mode, options] of [
  ["non-zero child exit", "nonzero", {}],
  ["missing findings", "missing", {}],
  ["stale findings from a previous run", "missing", { stale: true }],
  ["malformed JSON", "malformed", {}],
  ["invalid findings schema", "invalid-schema", {}],
  ["unresolved P2 finding", "p2", {}],
]) {
  test(`release gate fails closed on ${name}`, () => {
    const result = runFixture(mode, options);
    assert.notEqual(result.status, 0, result.stdout + result.stderr);
  });
}
