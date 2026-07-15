import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveCorsOrigins, corsPluginOptions, CorsConfigError } from "../src/cors-origins.js";

test("production with no configuration denies all origins", () => {
  const result = resolveCorsOrigins({ env: "production", corsOrigins: undefined, appUrl: undefined });
  assert.deepEqual(result, []);
});

test("staging with no configuration denies all origins", () => {
  assert.deepEqual(resolveCorsOrigins({ env: "staging", corsOrigins: undefined, appUrl: undefined }), []);
});

test("production returns the explicit allowlist", () => {
  const result = resolveCorsOrigins({
    env: "production",
    corsOrigins: "https://app.aivolearning.com, https://admin.aivolearning.com",
    appUrl: undefined,
  });
  assert.deepEqual(result, ["https://app.aivolearning.com", "https://admin.aivolearning.com"]);
});

test("production rejects wildcard entries", () => {
  assert.throws(
    () => resolveCorsOrigins({ env: "production", corsOrigins: "*", appUrl: undefined }),
    CorsConfigError
  );
  assert.throws(
    () =>
      resolveCorsOrigins({ env: "production", corsOrigins: "https://*.aivolearning.com", appUrl: undefined }),
    CorsConfigError
  );
});

test("production rejects localhost and dev origins", () => {
  for (const bad of [
    "http://localhost:3000",
    "https://localhost",
    "http://127.0.0.1:8080",
    "https://myapp.local",
  ]) {
    assert.throws(
      () => resolveCorsOrigins({ env: "production", corsOrigins: bad, appUrl: undefined }),
      CorsConfigError,
      `expected rejection for ${bad}`
    );
  }
});

test("production rejects non-TLS origins", () => {
  assert.throws(
    () => resolveCorsOrigins({ env: "production", corsOrigins: "http://app.aivolearning.com", appUrl: undefined }),
    CorsConfigError
  );
});

test("production rejects origins with paths", () => {
  assert.throws(
    () =>
      resolveCorsOrigins({ env: "production", corsOrigins: "https://app.aivolearning.com/app", appUrl: undefined }),
    CorsConfigError
  );
});

test("production falls back to APP_URL when CORS_ORIGINS unset", () => {
  const result = resolveCorsOrigins({
    env: "production",
    corsOrigins: undefined,
    appUrl: "https://app.aivolearning.com",
  });
  assert.deepEqual(result, ["https://app.aivolearning.com"]);
});

test("development with no config reflects (dev ergonomics)", () => {
  assert.equal(resolveCorsOrigins({ env: "development", corsOrigins: undefined, appUrl: undefined }), true);
  assert.equal(resolveCorsOrigins({ env: undefined, corsOrigins: undefined, appUrl: undefined }), true);
});

test("development with config uses it verbatim (localhost allowed)", () => {
  assert.deepEqual(
    resolveCorsOrigins({ env: "development", corsOrigins: "http://localhost:3000", appUrl: undefined }),
    ["http://localhost:3000"]
  );
});

test("trailing slashes are normalized", () => {
  assert.deepEqual(
    resolveCorsOrigins({ env: "production", corsOrigins: "https://app.aivolearning.com/", appUrl: undefined }),
    ["https://app.aivolearning.com"]
  );
});

test("corsPluginOptions always sets credentials with the resolved allowlist", () => {
  const opts = corsPluginOptions({ env: "production", corsOrigins: "https://app.aivolearning.com", appUrl: undefined });
  assert.deepEqual(opts, { origin: ["https://app.aivolearning.com"], credentials: true });
});
