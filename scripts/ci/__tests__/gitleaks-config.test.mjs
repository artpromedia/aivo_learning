// SEC-3 (red team 2026-11-04): .gitleaks.toml must load the default ruleset
// and allowlist only real test fixtures and named non-secret data.
//
// Run: node --test scripts/ci/__tests__/gitleaks-config.test.mjs
// With GITLEAKS_BIN=/path/to/gitleaks the canary scan below also runs the
// real binary against the committed config.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const CONFIG_PATH = join(ROOT, ".gitleaks.toml");
const CONFIG = readFileSync(CONFIG_PATH, "utf8");

/** The '''…''' literals of a TOML array named `key` in the [allowlist] table. */
function allowlistArray(key) {
  const table = CONFIG.slice(CONFIG.indexOf("[allowlist]"));
  const m = new RegExp(`\\n${key}\\s*=\\s*\\[([\\s\\S]*?)\\n\\]`).exec(table);
  assert.ok(m, `[allowlist] ${key} array present`);
  return [...m[1].matchAll(/'''([\s\S]*?)'''/g)].map((x) => x[1]);
}

const PATHS = allowlistArray("paths").map((p) => new RegExp(p));
const pathAllowed = (p) => PATHS.some((re) => re.test(p));

test("the default ruleset is loaded (a custom config without it has NO rules)", () => {
  assert.match(CONFIG, /\[extend\][^[]*useDefault\s*=\s*true/);
});

test("the old substring allowlist is gone", () => {
  assert.ok(!CONFIG.includes("(.*?)(test|spec|fixture|seed|demo)(.*?)"));
});

test("source files that merely CONTAIN test/spec/fixture/seed/demo are scanned", () => {
  for (const p of [
    "apps/web/src/lib/latest-release.ts",
    "services/identity-svc/src/routes/inspect.ts",
    "apps/web/src/components/contest/board.tsx",
    "docs/research/demographics.md",
    "packages/db/src/seed-demo.ts",
    "packages/db/src/seed.ts",
    "apps/web/src/server/db/seed.ts",
    "services/comms-svc/src/lib/attestation.ts",
    "infra/helm/aivo-service/values-production.yaml",
    "scripts/ops/vault-seed-paths.sh",
    "apps/mobile/eas.json",
    "/repo/services/billing-svc/src/stripe.ts",
  ]) {
    assert.equal(pathAllowed(p), false, `${p} must be scanned`);
  }
});

test("real test fixtures and the named data directories are allowlisted", () => {
  for (const p of [
    "services/billing-svc/tests/boot-env.test.ts",
    "apps/web/src/server/__tests__/bff-rate-limit-headers.test.ts",
    "apps/web/src/components/learner/home/missionAnalytics.test.ts",
    "e2e/tests/staging/canonical-host.spec.ts",
    "ml/tests/test_runpod_qualification.py",
    "services/ai-svc/tests/test_log_redaction.py",
    "/repo/scripts/ci/__tests__/db-certification.test.mjs",
    "docs/aivo-model-program/evidence/cc-14/retrieval-log.json",
    "packages/item-bank/data/assessment-bank-v2.json",
    "pnpm-lock.yaml",
  ]) {
    assert.equal(pathAllowed(p), true, `${p} is a test fixture / named data file`);
  }
});

test("value allowlist regexes do not swallow real credential shapes", () => {
  const regexes = allowlistArray("regexes").map((r) => new RegExp(r));
  const allowed = (v) => regexes.some((re) => re.test(v));
  for (const secret of [
    "sk_live_4eC39HqLyjWDarjtT1zdp7dcAbCd",
    "sk_test_4eC39HqLyjWDarjtT1zdp7dc",
    "ghp_0123456789abcdefghijABCDEFGHIJ012345",
    "AKIAQWERTYUIOPASDFGH",
    "whsec_8f2b1c9d4e7a605b3f1d2c8a9e4b7d61",
    "9f2c4e6a8b0d1f3e5a7c9e1b3d5f7a9c0e2b4d6f8a1c3e5b7d9f0a2c4e6b8d0f",
    "Demo123!x",
  ]) {
    assert.equal(allowed(secret), false, `${secret.slice(0, 8)}… must not be allowlisted`);
  }
  for (const v of ["pk_live_Y2xlcmsuYWl2b2xlYXJuaW5nLmNvbSQ", "aivo.focus.schedule.v1", "aivo-comms-unsubscribe-v1", '"redis-password"']) {
    assert.equal(allowed(v), true, v);
  }
});

const BIN = process.env.GITLEAKS_BIN;
test("canary: the committed config detects a secret outside the allowlist", { skip: !BIN && "GITLEAKS_BIN not set" }, () => {
  const dir = mkdtempSync(join(tmpdir(), "gitleaks-canary-"));
  try {
    // Assembled at runtime so this test file never carries a token itself.
    const token = ["ghp", "_", "R4nd0mCanaryT0ken", "x".repeat(19)].join("");
    const put = (rel, body) => {
      mkdirSync(dirname(join(dir, rel)), { recursive: true });
      writeFileSync(join(dir, rel), body);
    };
    put("apps/web/src/lib/latest-release.ts", `export const t = "${token}";\n`);
    put("services/x/tests/fixture.test.ts", `export const t = "${token}";\n`);
    const r = spawnSync(BIN, ["detect", "--no-git", "--source", dir, "--no-banner", "--redact", "-c", CONFIG_PATH, "-f", "json", "-r", join(dir, "report.json")], { encoding: "utf8" });
    assert.equal(r.status, 1, r.stderr);
    const files = JSON.parse(readFileSync(join(dir, "report.json"), "utf8")).map((f) => f.File);
    assert.ok(files.some((f) => f.endsWith("apps/web/src/lib/latest-release.ts")), "the previously-hidden source path is scanned");
    assert.ok(!files.some((f) => f.includes("/tests/")), "the test fixture stays allowlisted");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
