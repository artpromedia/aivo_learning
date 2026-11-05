// SEC-3 (red team 2026-11-04): `pnpm env:check:production` must agree with
// what production actually requires — the matrix rows the boot contracts and
// helm enforce — and read rows with the same semantics as the preflight.
//
// Run: node --test scripts/env/__tests__/check-env.test.mjs
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const SCRIPT = join(ROOT, "scripts/env/check-env.mjs");
const MATRIX = JSON.parse(readFileSync(join(ROOT, "docs/devops/environment-credential-matrix.json"), "utf8"));
const tmp = mkdtempSync(join(tmpdir(), "check-env-test-"));
after(() => rmSync(tmp, { recursive: true, force: true }));

function run(args, extraEnv = {}) {
  const r = spawnSync(process.execPath, [SCRIPT, ...args, "--json"], {
    env: { PATH: process.env.PATH, ...extraEnv },
    encoding: "utf8",
  });
  assert.ok(r.stdout, r.stderr);
  return JSON.parse(r.stdout);
}

const requiredNames = (out) => new Set(out.results.filter((r) => r.required).map((r) => r.name));

test("production view requires SAFETY_MODERATOR_EMAIL, OCR_SVC_URL and PLATFORM_SESSION_KEY", () => {
  const names = requiredNames(run(["--env", "production"]));
  for (const n of ["SAFETY_MODERATOR_EMAIL", "OCR_SVC_URL", "PLATFORM_SESSION_KEY"]) assert.ok(names.has(n), n);
});

test("every variable a boot contract requires is in the production view", () => {
  const names = requiredNames(run(["--env", "production"]));
  const mapped = new Set();
  for (const row of MATRIX.credentials) for (const vars of Object.values(row.bootContracts || {})) for (const v of vars) mapped.add(v);
  assert.ok(mapped.size > 20);
  for (const v of mapped) assert.ok(names.has(v), `${v} is boot-required but check-env --env production does not require it`);
});

test("bundled display names expand through the preflight overrides", () => {
  const out = run(["--env", "production"]);
  const id015 = out.results.filter((r) => r.id === "ID-015").map((r) => r.name).sort();
  assert.deepEqual(id015, ["CLASSLINK_CLIENT_ID", "CLASSLINK_CLIENT_SECRET", "CLEVER_CLIENT_ID", "CLEVER_CLIENT_SECRET"]);
});

test("OCR_SVC_URL accepts the explicit disabled decision and rejects other shapes", () => {
  const ok = run(["--env", "production"], { OCR_SVC_URL: "disabled" }).results.find((r) => r.name === "OCR_SVC_URL");
  assert.equal(ok.status, "FOUND");
  const bad = run(["--env", "production"], { OCR_SVC_URL: "ftp://ocr" }).results.find((r) => r.name === "OCR_SVC_URL");
  assert.equal(bad.status, "INVALID FORMAT");
  const badEmail = run(["--env", "production"], { SAFETY_MODERATOR_EMAIL: "nobody" }).results.find((r) => r.name === "SAFETY_MODERATOR_EMAIL");
  assert.equal(badEmail.status, "INVALID FORMAT");
});

test("per-environment status objects, deprecated and conditional rows follow the preflight semantics", () => {
  const rows = [
    { id: "T-001", name: "PROD_OPTIONAL", category: "t", requiredEnvironments: ["production"], status: { production: "optional", default: "missing" } },
    { id: "T-002", name: "PROD_MISSING", category: "t", requiredEnvironments: ["production"], status: { production: "missing", default: "present" } },
    { id: "T-003", name: "OLD_THING", category: "t", requiredEnvironments: ["production"], status: "deprecated" },
    { id: "T-004", name: "ALT_PAY_KEY", category: "t", requiredEnvironments: ["production"], status: "present", conditionalOn: { env: "AIVO_ALT_PAYMENTS", notEquals: "disabled" } },
  ];
  const file = join(tmp, "matrix.json");
  writeFileSync(file, JSON.stringify({ credentials: rows }));
  const out = run(["--env", "production", "--matrix", file]);
  const req = (n) => out.results.find((r) => r.name === n).required;
  assert.equal(req("PROD_OPTIONAL"), false, "production: optional is not required");
  assert.equal(req("PROD_MISSING"), true);
  assert.equal(req("OLD_THING"), false, "deprecated rows are not required");
  assert.equal(req("ALT_PAY_KEY"), true, "conditional row is required while its condition holds");
  assert.ok(out.strictFailureDetails.some((f) => f.id === "T-002" && f.reason === "missing_status"), "strict gate reads the production status");

  const attested = run(["--env", "production", "--matrix", file], { AIVO_ALT_PAYMENTS: "disabled" });
  assert.equal(attested.results.find((r) => r.name === "ALT_PAY_KEY").required, false, "attested-off condition releases the row");
});
