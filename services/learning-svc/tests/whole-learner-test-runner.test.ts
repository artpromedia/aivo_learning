import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

for (const [testStatus, cleanupStatus, expectedStatus] of [
  [0, 0, 0],
  [17, 0, 17],
  [0, 1, 1],
  [17, 1, 1],
] as const) {
  test(`test runner preserves test status ${testStatus} and reports cleanup status ${cleanupStatus}`, () => {
    const dir = mkdtempSync(join(tmpdir(), "learning-test-runner-"));
    try {
      const log = join(dir, "calls");
      writeFileSync(join(dir, "tsx"), '#!/bin/sh\nprintf "test:%s\\n" "$*" >> "$CALL_LOG"\nexit "$TEST_STATUS"\n', { mode: 0o755 });
      writeFileSync(join(dir, "pnpm"), '#!/bin/sh\nprintf "cleanup:%s\\n" "$*" >> "$CALL_LOG"\nexit "$CLEANUP_STATUS"\n', { mode: 0o755 });
      const result = spawnSync("bash", [resolve("tests/run-tests.sh"), "tests/example.test.ts"], {
        env: {
          ...process.env,
          PATH: `${dir}${delimiter}${process.env.PATH ?? ""}`,
          CALL_LOG: log,
          TEST_STATUS: String(testStatus),
          CLEANUP_STATUS: String(cleanupStatus),
        },
        encoding: "utf8",
      });
      assert.ifError(result.error);
      assert.equal(result.status, expectedStatus, result.stderr);
      assert.deepEqual(readFileSync(log, "utf8").trim().split("\n"), [
        "test:--test tests/example.test.ts",
        "cleanup:exec tsx tests/helpers/cleanup-whole-learner-policy-seed.ts",
      ]);
      if (cleanupStatus !== 0) assert.match(result.stderr, /Failed to clean up/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

for (const explainerStatus of [0, 17]) {
  test(`the explainer suite runs separately (status ${explainerStatus})`, () => {
    const dir = mkdtempSync(join(tmpdir(), "learning-test-runner-"));
    try {
      const log = join(dir, "calls");
      writeFileSync(join(dir, "tsx"), '#!/bin/sh\nprintf "test:%s\\n" "$*" >> "$CALL_LOG"\n[ "$2" != "tests/lesson-explainer.test.ts" ] || exit "$EXPLAINER_STATUS"\n', { mode: 0o755 });
      writeFileSync(join(dir, "pnpm"), '#!/bin/sh\nprintf "cleanup:%s\\n" "$*" >> "$CALL_LOG"\n', { mode: 0o755 });
      const result = spawnSync("bash", [
        resolve("tests/run-tests.sh"), "tests/other.test.ts", "tests/lesson-explainer.test.ts",
      ], {
        env: { ...process.env, PATH: `${dir}${delimiter}${process.env.PATH ?? ""}`, CALL_LOG: log, EXPLAINER_STATUS: String(explainerStatus) },
        encoding: "utf8",
      });
      assert.ifError(result.error);
      assert.equal(result.status, explainerStatus, result.stderr);
      assert.deepEqual(readFileSync(log, "utf8").trim().split("\n"), [
        "test:--test tests/lesson-explainer.test.ts",
        "test:--test tests/other.test.ts",
        "cleanup:exec tsx tests/helpers/cleanup-whole-learner-policy-seed.ts",
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
