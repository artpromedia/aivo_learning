import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "..", "check-focus-scope-decision.mjs");
const TEMP_DIR = mkdtempSync(join(tmpdir(), "focus-scope-decision-check-"));

after(() => {
  rmSync(TEMP_DIR, { recursive: true, force: true });
});

function writeFixture(name, content) {
  const filePath = join(TEMP_DIR, name);
  writeFileSync(filePath, typeof content === "string" ? content : JSON.stringify(content, null, 2));
  return filePath;
}

function runCheck(targetPath) {
  return spawnSync(process.execPath, [SCRIPT, targetPath], { encoding: "utf8" });
}

function validRecord(overrides = {}) {
  return {
    schema: "aivo.focus-scope-decision/v1",
    decision: "focus-out-of-scope",
    approvers: {
      product: "Product Owner Fixture",
      legal: "Legal Owner Fixture",
      accessibility: "Accessibility Owner Fixture",
    },
    approvalRef: "https://example.invalid/records/focus-scope-approval",
    approvedAt: "2026-12-01",
    ...overrides,
  };
}

describe("check-focus-scope-decision.mjs", () => {
  it("prints complete and exits 0 for a complete record", () => {
    const file = writeFixture("complete.json", validRecord());
    const res = runCheck(file);
    assert.equal(res.status, 0);
    assert.equal(res.stdout.trim(), "complete");
  });

  it("exits 1 when the legal approver is missing", () => {
    const rec = validRecord();
    delete rec.approvers.legal;
    const file = writeFixture("missing-legal.json", rec);
    const res = runCheck(file);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /approvers\.legal/);
  });

  it("exits 1 when the accessibility approver is blank", () => {
    const rec = validRecord();
    rec.approvers.accessibility = "   ";
    const file = writeFixture("blank-accessibility.json", rec);
    const res = runCheck(file);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /approvers\.accessibility/);
  });

  it("exits 1 when approvalRef is missing", () => {
    const rec = validRecord();
    delete rec.approvalRef;
    const file = writeFixture("missing-ref.json", rec);
    const res = runCheck(file);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /approvalRef/);
  });

  it("exits 1 when approvedAt is in the future", () => {
    const file = writeFixture("future-date.json", validRecord({ approvedAt: "2099-01-01" }));
    const res = runCheck(file);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /approvedAt.*future/);
  });

  it("exits 1 when schema is wrong", () => {
    const file = writeFixture("wrong-schema.json", validRecord({ schema: "aivo.focus-scope-decision/v0" }));
    const res = runCheck(file);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /schema must be aivo\.focus-scope-decision\/v1/);
  });

  it("exits 1 on invalid JSON", () => {
    const file = writeFixture("invalid.json", "{ not valid json");
    const res = runCheck(file);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /Invalid JSON/i);
  });

  it("exits 2 with an owner-creation message when the file is missing", () => {
    const missing = join(TEMP_DIR, "does-not-exist.json");
    const res = runCheck(missing);
    assert.equal(res.status, 2);
    assert.match(res.stderr, /does not exist/i);
    assert.match(res.stderr, /release owner supplies/i);
  });

  it("resolves the default record path from the repository root, not the working directory", () => {
    const res = spawnSync(process.execPath, [SCRIPT], { encoding: "utf8", cwd: TEMP_DIR });
    // The record is not committed yet, so the default path reports it missing
    // by its repository-relative name. An exit of 1 here would mean the
    // script looked under TEMP_DIR instead.
    assert.equal(res.status, 2);
    assert.match(res.stderr, /docs\/release\/focus-scope-decision\.json does not exist/);
  });
});
