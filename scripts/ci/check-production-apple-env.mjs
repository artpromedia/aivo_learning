#!/usr/bin/env node
/**
 * Boot-time / pre-deploy check for required production Apple release values
 * (PR1 / B6): APPLE_APP_APPLE_ID, ASC_APP_ID, NEXT_PUBLIC_APPLE_TEAM_ID.
 *
 * Usage:
 *   node scripts/ci/check-production-apple-env.mjs
 *   node scripts/ci/check-production-apple-env.mjs --self-test
 */
import assert from "node:assert/strict";

const REQUIRED_VARS = [
  {
    name: "APPLE_APP_APPLE_ID",
    re: /^\d{6,15}$/,
    hint: "6-15 digit numeric App Store Connect app id (required by billing-svc StoreKit production verifier)",
  },
  {
    name: "ASC_APP_ID",
    re: /^\d{6,15}$/,
    hint: "6-15 digit numeric App Store Connect app id (required by EAS production submit)",
  },
  {
    name: "NEXT_PUBLIC_APPLE_TEAM_ID",
    re: /^[A-Z0-9]{10}$/,
    hint: "10-character uppercase alphanumeric Apple Developer Team ID (required by web AASA Universal Links)",
  },
];

export function checkProductionAppleEnv(env = process.env) {
  const issues = [];
  for (const spec of REQUIRED_VARS) {
    const val = String(env[spec.name] ?? "").trim();
    if (!val) {
      issues.push(`${spec.name}: missing or empty — ${spec.hint}`);
    } else if (!spec.re.test(val) || val.includes("PLACEHOLDER")) {
      issues.push(`${spec.name}: invalid value "${val}" — expected ${spec.hint}`);
    }
  }
  const appleId = String(env.APPLE_APP_APPLE_ID ?? "").trim();
  const ascId = String(env.ASC_APP_ID ?? "").trim();
  if (appleId && ascId && /^\d{6,15}$/.test(appleId) && /^\d{6,15}$/.test(ascId) && appleId !== ascId) {
    issues.push(`APPLE_APP_APPLE_ID (${appleId}) must match ASC_APP_ID (${ascId})`);
  }
  return issues;
}

if (process.argv.includes("--self-test")) {
  const missing = checkProductionAppleEnv({});
  assert.equal(missing.length, 3);
  assert.ok(missing.some((m) => m.includes("APPLE_APP_APPLE_ID")));
  assert.ok(missing.some((m) => m.includes("ASC_APP_ID")));
  assert.ok(missing.some((m) => m.includes("NEXT_PUBLIC_APPLE_TEAM_ID")));

  const ok = checkProductionAppleEnv({
    APPLE_APP_APPLE_ID: "6740001234",
    ASC_APP_ID: "6740001234",
    NEXT_PUBLIC_APPLE_TEAM_ID: "AB12CD34EF",
  });
  assert.deepEqual(ok, []);

  const mismatch = checkProductionAppleEnv({
    APPLE_APP_APPLE_ID: "6740001234",
    ASC_APP_ID: "6740009999",
    NEXT_PUBLIC_APPLE_TEAM_ID: "AB12CD34EF",
  });
  assert.equal(mismatch.length, 1);
  console.log("check-production-apple-env: self-test passed");
  process.exit(0);
}

const issues = checkProductionAppleEnv(process.env);
if (issues.length > 0) {
  console.error("Production Apple release environment check FAILED (PR1 / B6):");
  for (const issue of issues) console.error(`  - ${issue}`);
  process.exit(1);
}
console.log("check-production-apple-env: PASS (APPLE_APP_APPLE_ID, ASC_APP_ID, NEXT_PUBLIC_APPLE_TEAM_ID configured)");
