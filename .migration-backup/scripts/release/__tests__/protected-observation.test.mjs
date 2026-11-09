import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { importFocusCertification } from "../import-focus-certification.mjs";
import { protectedObservationProblems } from "../protected-observation-core.mjs";

test("Focus importer requires both immutable identities and invokes the real verifier", () => {
  const evidence = fileURLToPath(
    new URL(
      "../../../docs/release/focus-certification-evidence.json",
      import.meta.url,
    ),
  );
  // Committed pending human rows are not a passing certificate.
  const doc = JSON.parse(readFileSync(evidence));
  const sha = "a".repeat(40),
    manifestSha256 = "b".repeat(64);
  assert.throws(() => importFocusCertification({ evidence, sha }), /SHA-256/);
  const result = importFocusCertification({ evidence, sha, manifestSha256 });
  assert.deepEqual(result.args, { sha, manifestSha256 });
  assert.match(result.evidenceSha256, /^[a-f0-9]{64}$/);
  assert.notEqual(result.exitCode, 0, JSON.stringify(doc));
});

test("pending, wrong-candidate and missing runtime observations never qualify", () => {
  for (const doc of [
    null,
    {},
    {
      schema: "aivo.protected-launch-observation/v1",
      kind: "enrollment-runtime",
      payload: { workers: [], routeExecutions: [] },
    },
  ]) {
    assert.ok(
      protectedObservationProblems(doc, {
        kind: "enrollment-runtime",
        candidate: { sha: "a".repeat(40) },
      }).length,
    );
  }
});

test("malformed runtime records HOLD rather than crashing evaluation", () => {
  for (const payload of [
    { workers: {}, inventory: [], routeExecutions: [] },
    { workers: [null], inventory: [], routeExecutions: [] },
    { workers: [], inventory: [null], routeExecutions: [] },
    { workers: [], inventory: [], routeExecutions: {} },
  ])
    assert.ok(
      protectedObservationProblems(
        { payload },
        { kind: "enrollment-runtime", candidate: {} },
      ).length,
    );
});
