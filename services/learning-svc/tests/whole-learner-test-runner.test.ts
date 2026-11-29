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

test("billing certification filtering stays in the outer runner", () => {
  const dir = mkdtempSync(join(tmpdir(), "learning-test-runner-"));
  try {
    const manifest = JSON.parse(readFileSync("../../scripts/ci/db-certification-manifest.json", "utf8")) as {
      services: { id: string; suites: { file: string }[] }[];
    };
    const learning = manifest.services.find(({ id }) => id === "learning-svc");
    assert.ok(learning?.suites.length);

    const log = join(dir, "calls");
    const outerSuite = "tests/whole-learner-test-runner.test.ts";
    writeFileSync(join(dir, "tsx"), `#!/bin/sh
if [ "$*" = "--test ${outerSuite}" ]; then
  exec bash tests/run-tests.sh tests/example.test.ts
fi
printf '%s\\n' "$*" >> "$CALL_LOG"
`, { mode: 0o755 });
    writeFileSync(join(dir, "pnpm"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });

    const result = spawnSync("bash", [
      "tests/run-tests.sh", ...learning.suites.map(({ file }) => file), outerSuite,
    ], {
      env: {
        ...process.env,
        PATH: `${dir}${delimiter}${process.env.PATH ?? ""}`,
        CALL_LOG: log,
        AIVO_LEARNING_EXCLUDE_DB_CERTIFICATION: "1",
      },
      encoding: "utf8",
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(readFileSync(log, "utf8").trim(), "--test tests/example.test.ts");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
