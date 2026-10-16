/**
 * Deployed capability preflight: every named gate the staging run 38675319380
 * failure class can hit, plus the committed staging inventory itself.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { evaluatePreflight, loadExpectation, DEFAULT_INVENTORY } from "../deployed-capability-preflight.mjs";

const ALL = ["email_code", "password", "phone_code", "google", "apple", "microsoft"];
const expectation = { requireVerifiedManifest: true, requiredAvailable: ALL };
const available = Object.fromEntries([...ALL, "passkey", "enterprise_sso"].map((m) => [m, "available"]));
const valid = { status: "valid", digest: "sha256:aaaa", generatedAt: "2026-10-14T00:00:00Z", ageHours: 24, maxAgeHours: 168 };
const obs = (over = {}) => ({
  pod: "web-learner-1",
  sha: "abc",
  capabilities: { methods: available, providerOutage: false },
  manifest: valid,
  ...over,
});

test("staging inventory promises phone_code and all three social providers", () => {
  const exp = loadExpectation(JSON.parse(readFileSync(DEFAULT_INVENTORY, "utf8")), "staging");
  for (const m of ["phone_code", "google", "apple", "microsoft", "email_code", "password"]) {
    assert.ok(exp.requiredAvailable.includes(m), m);
  }
  assert.equal(exp.requireVerifiedManifest, true);
  assert.throws(() => loadExpectation({ environments: {} }, "staging"), /no auth-method inventory/);
});

test("valid manifest + every promised method available passes", () => {
  assert.deepEqual(evaluatePreflight([obs(), obs({ pod: "web-learner-2" })], expectation, { expectedSha: "abc" }), []);
});

test("run 38675319380 posture: stale certification fails on the manifest gate AND names each withdrawn method", () => {
  const stale = Object.fromEntries(ALL.map((m) => [m, ["email_code", "password"].includes(m) ? "available" : "stale_certification"]));
  const f = evaluatePreflight(
    [obs({ capabilities: { methods: stale }, manifest: { ...valid, status: "expired", ageHours: 980, generatedAt: "2026-09-04T11:39:45Z" } })],
    expectation,
  );
  assert.match(f[0], /^manifest_expired: pod web-learner-1 \(generatedAt 2026-09-04T11:39:45Z, age 980h > limit 168h\)/);
  for (const m of ["phone_code", "google", "apple", "microsoft"]) {
    assert.ok(f.some((x) => x === `method_not_available: ${m}=stale_certification on pod web-learner-1`), m);
  }
});

test("absent, malformed, invalid timestamp, future-dated and wrong-instance manifests each fail by name", () => {
  for (const [status, re] of [
    ["absent", /^manifest_absent/],
    ["malformed", /^manifest_malformed/],
    ["invalid_timestamp", /^manifest_invalid_timestamp/],
    ["future_dated", /^manifest_future_dated.*clock skew/],
    ["wrong_instance", /^manifest_wrong_instance.*certified clerk\.aivolearning\.com/],
  ]) {
    const f = evaluatePreflight(
      [obs({ manifest: { ...valid, status, frontendApi: "clerk.aivolearning.com", expectedFrontendApi: "clerk.staging.aivolearning.com" } })],
      expectation,
    );
    assert.equal(f.length, 1, status);
    assert.match(f[0], re);
  }
});

test("a stale replica behind the Service is caught even when another replica is fresh", () => {
  const f = evaluatePreflight([obs(), obs({ pod: "web-learner-2", manifest: { ...valid, digest: "sha256:bbbb" } })], expectation);
  assert.equal(f.length, 1);
  assert.match(f[0], /^replica_divergence: .*web-learner-1.*web-learner-2/);
});

test("wrong build, provider outage, missing method and no responses are named", () => {
  assert.match(evaluatePreflight([obs({ sha: "old" })], expectation, { expectedSha: "abc" })[0], /^sha_mismatch: pod web-learner-1 serves old/);
  assert.match(
    evaluatePreflight([obs({ capabilities: { methods: available, providerOutage: true } })], expectation)[0],
    /^provider_outage/,
  );
  const { google, ...noGoogle } = available;
  void google;
  assert.deepEqual(evaluatePreflight([obs({ capabilities: { methods: noGoogle } })], expectation), [
    "method_not_available: google=missing on pod web-learner-1",
  ]);
  assert.match(evaluatePreflight([], expectation)[0], /^endpoint_unreachable/);
});
