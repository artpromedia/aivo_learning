import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import {
  configureEnrollmentPolicy,
  enrollmentObserverAuthorized,
  enrollmentRuntimeSnapshot,
  installEnrollmentPolicy,
} from "../src/qualification.js";

test("observer requires a provisioned non-short bearer secret", () => {
  const token = "a".repeat(32);
  assert.equal(
    enrollmentObserverAuthorized(`Bearer ${token}`, {
      AIVO_ENROLLMENT_OBSERVER_TOKEN: token,
    }),
    true,
  );
  for (const supplied of [undefined, "", "Bearer wrong", `Basic ${token}`])
    assert.equal(
      enrollmentObserverAuthorized(supplied, {
        AIVO_ENROLLMENT_OBSERVER_TOKEN: token,
      }),
      false,
    );
  assert.equal(enrollmentObserverAuthorized(`Bearer ${token}`, {}), false);
  assert.equal(
    enrollmentObserverAuthorized("Bearer short", {
      AIVO_ENROLLMENT_OBSERVER_TOKEN: "short",
    }),
    false,
  );
});

test("observes the serving DB's installed canonical policy; legacy and diagnostic/test installs are not ACTIVE", async () => {
  const db = {};
  assert.equal((await enrollmentRuntimeSnapshot(db)).state, "LEGACY");
  const restore = installEnrollmentPolicy(db, {
    authorize: () => ({ allowed: true }),
    resolveInput: async () => ({}),
  });
  assert.equal((await enrollmentRuntimeSnapshot(db)).state, "LEGACY");
  restore();
  const dir = await mkdtemp(join(tmpdir(), "enrollment-runtime-fixture-"));
  try {
    const env = {
      AIVO_ENROLLMENT_POLICY_ROOT: resolve("../../scripts/release"),
      AIVO_ENROLLMENT_READER_MODULE: resolve(
        "../../scripts/release/launch-enrollment-reader.mjs",
      ),
      AIVO_RELEASE_SHA: "a".repeat(40),
      AIVO_RELEASE_ENVIRONMENT: "test",
      AIVO_RELEASE_REPOSITORY: "fixture/repo",
      AIVO_P11_MAX_AGE_HOURS: "24",
      AIVO_OFFER_BINDINGS_HMAC_KEY: "fixture-only",
      PRODUCTION_CERTIFICATE_HMAC_KEY: "fixture-only",
      AIVO_P11_CERTIFICATE: join(dir, "certificate.json"),
      AIVO_OFFER_BINDINGS: join(dir, "offers.json"),
      AIVO_RELEASE_REQUIREMENTS: join(dir, "requirements.json"),
      AIVO_RELEASE_MATRIX: join(dir, "matrix.json"),
    };
    for (const file of [
      env.AIVO_P11_CERTIFICATE,
      env.AIVO_OFFER_BINDINGS,
      env.AIVO_RELEASE_REQUIREMENTS,
      env.AIVO_RELEASE_MATRIX,
    ])
      await writeFile(file, "{}");
    assert.equal(await configureEnrollmentPolicy(db, env), true);
    const first = await enrollmentRuntimeSnapshot(db);
    assert.equal(first.state, "ACTIVE");
    if (first.state !== "ACTIVE")
      throw new Error("serving fixture policy did not install");
    assert.ok(first.workerId);
    assert.equal(first.candidateSha, env.AIVO_RELEASE_SHA);
    assert.equal(first.configSha256, first.currentConfigSha256);
    assert.equal((await enrollmentRuntimeSnapshot({})).state, "LEGACY");
    await writeFile(env.AIVO_OFFER_BINDINGS, '{"tampered":true}');
    assert.equal((await enrollmentRuntimeSnapshot(db)).state, "STALE");
    await rm(env.AIVO_P11_CERTIFICATE);
    assert.equal((await enrollmentRuntimeSnapshot(db)).state, "STALE");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
