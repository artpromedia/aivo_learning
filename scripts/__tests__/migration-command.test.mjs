import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const commandRunner = path.join(root, "scripts/migrations/run-command.sh");
const backupVerifier = path.join(root, "scripts/migrations/verify-backup-marker.sh");

test("migration commands execute argv without interpreting shell syntax", () => {
  const ok = spawnSync("bash", [commandRunner, "printf %s abc"], { encoding: "utf8" });
  assert.equal(ok.status, 0);
  assert.equal(ok.stdout, "abc");

  for (const command of ["printf %s a;id", "printf %s $(id)", "printf %s x | id", "printf 'quoted value'", "printf x\nid"]) {
    const result = spawnSync("bash", [commandRunner, command], { encoding: "utf8" });
    assert.notEqual(result.status, 0, command);
    assert.equal(result.stdout, "");
  }
});

test("backup verification fails closed on stale, missing and failed reads", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "migration-backup-test-"));
  try {
    writeFileSync(path.join(dir, "psql"), "#!/bin/sh\nprintf '%s\\n' \"$MOCK_RESULT\"\nexit \"${MOCK_STATUS:-0}\"\n", { mode: 0o755 });
    for (const [result, status, expected] of [["fresh", "0", 0], ["stale", "0", 1], ["", "0", 1], ["fresh", "1", 1]]) {
      const run = spawnSync("bash", [backupVerifier], {
        env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, DATABASE_URL: "postgres://test", MOCK_RESULT: result, MOCK_STATUS: status },
        encoding: "utf8",
      });
      assert.equal(run.status, expected, `result=${result} status=${status}`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
