/**
 * Mutation tests for scripts/check-mobile-store-identity.mjs.
 *
 * Strategy: NEVER touch the working tree. Each test copies the real target
 * file to a temp path, flips exactly one identity value, re-points the
 * auditor at the mutated copy via its AIVO_STORE_IDENTITY_<KEY> test seam,
 * and asserts the auditor reports a P0/P1 finding for that canonical target.
 * A paired control run with the UNMUTATED temp copy asserts the finding is
 * caused by the mutation, not by the copy mechanics.
 *
 * Assertions are per-target (findings for the canonical repo path), not
 * whole-tree exit codes, so these tests stay valid while parallel
 * workstreams are still landing their own identity fixes elsewhere.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadStoreContract } from "../check-mobile-store-identity.mjs";
import { validateFindingsSchema } from "../run-all-audits.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const AUDITOR = path.join(ROOT, "scripts", "check-mobile-store-identity.mjs");
const FINDINGS = path.join(ROOT, ".sweep", "findings-check-mobile-store-identity.json");
const CONTRACT = loadStoreContract(ROOT);

function runAuditor(envOverrides = {}) {
  let code = 0;
  let stdout = "";
  try {
    stdout = execFileSync("node", [AUDITOR], {
      cwd: ROOT,
      encoding: "utf8",
      env: { ...process.env, ...envOverrides },
    });
  } catch (err) {
    code = err.status ?? 1;
    stdout = `${err.stdout ?? ""}${err.stderr ?? ""}`;
  }
  const doc = JSON.parse(fs.readFileSync(FINDINGS, "utf8"));
  return { code, stdout, doc };
}

function findingsFor(doc, canonicalPath) {
  return doc.findings.filter((f) => f.file === canonicalPath);
}

/** Copy <repoRel> to a temp file, apply mutate(text), return the temp path. */
function mutatedCopy(repoRel, mutate) {
  const src = fs.readFileSync(path.join(ROOT, repoRel), "utf8");
  const out = mutate ? mutate(src) : src;
  assert.notEqual(out, null, `mutation produced no change for ${repoRel}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "store-identity-"));
  const p = path.join(dir, path.basename(repoRel));
  fs.writeFileSync(p, out);
  return p;
}

/** Assert: clean copy -> no findings for target; mutated copy -> P0/P1 finding.
 * `sanitize` (optional) is applied to BOTH copies first — used where the real
 * tree still carries a known drift owned by a parallel workstream, so this
 * suite stays deterministic regardless of landing order. */
function assertMutationCaught({ envKey, repoRel, canonicalPath, mutate, expectMessage, sanitize }) {
  const base = sanitize ?? ((s) => s);
  const cleanPath = mutatedCopy(repoRel, base);
  const clean = runAuditor({ [`AIVO_STORE_IDENTITY_${envKey}`]: cleanPath });
  assert.equal(
    findingsFor(clean.doc, canonicalPath).length,
    0,
    `control run must be clean for ${canonicalPath}: ${JSON.stringify(findingsFor(clean.doc, canonicalPath))}`,
  );

  const mutatedPath = mutatedCopy(repoRel, (s) => mutate(base(s)));
  const mutated = runAuditor({ [`AIVO_STORE_IDENTITY_${envKey}`]: mutatedPath });
  const hits = findingsFor(mutated.doc, canonicalPath);
  assert.ok(hits.length > 0, `mutated ${canonicalPath} must produce a finding`);
  assert.ok(
    hits.every((f) => f.severity === "P0" || f.severity === "P1"),
    `drift findings must be release-blocking (P0/P1): ${JSON.stringify(hits)}`,
  );
  if (expectMessage) {
    assert.ok(
      hits.some((f) => f.message.includes(expectMessage)),
      `expected a finding mentioning "${expectMessage}": ${JSON.stringify(hits)}`,
    );
  }
  assert.notEqual(mutated.code, 0, "auditor must exit non-zero on P0/P1 drift");
}

test("findings document is always written and schema-valid", () => {
  const { doc } = runAuditor();
  assert.equal(doc.script, "check-mobile-store-identity");
  assert.deepEqual(validateFindingsSchema(doc), [], "findings doc must satisfy the release-gate schema");
});

test("google.ts absence is a skip-with-note, never a finding", () => {
  const missing = path.join(os.tmpdir(), `no-such-google-${process.pid}.ts`);
  const { doc, stdout } = runAuditor({ AIVO_STORE_IDENTITY_GOOGLE_TS: missing });
  assert.equal(findingsFor(doc, "services/billing-svc/src/lib/google.ts").length, 0);
  assert.match(stdout, /google\.ts not present yet/);
});

test("google.ts drift IS caught once the file exists", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "store-identity-"));
  const p = path.join(dir, "google.ts");
  fs.writeFileSync(
    p,
    `export const GOOGLE_PRODUCT_TO_PLAN = { "${CONTRACT.androidPackage}.pro.monthly": "pro", "${CONTRACT.googleProducts.premium}": "premium" };\n`,
  );
  const { doc } = runAuditor({ AIVO_STORE_IDENTITY_GOOGLE_TS: p });
  const hits = findingsFor(doc, "services/billing-svc/src/lib/google.ts");
  assert.ok(hits.length > 0, "package-prefixed Play product id must be flagged");
  assert.ok(hits.some((f) => f.severity === "P0"));
});

test("app.json: flipped ios.bundleIdentifier is a P0", () => {
  assertMutationCaught({
    envKey: "APP_JSON",
    repoRel: "apps/mobile/app.json",
    canonicalPath: "apps/mobile/app.json",
    mutate: (s) => s.replace(`"bundleIdentifier": "${CONTRACT.iosBundleId}"`, '"bundleIdentifier": "com.aivo.mobile"'),
    expectMessage: "ios.bundleIdentifier",
  });
});

test("app.json: flipped EAS projectId is a P0", () => {
  assertMutationCaught({
    envKey: "APP_JSON",
    repoRel: "apps/mobile/app.json",
    canonicalPath: "apps/mobile/app.json",
    mutate: (s) => s.replaceAll(CONTRACT.easProjectId, "6e49f707-4aec-471a-ad49-9039f277963f"),
    expectMessage: "projectId",
  });
});

test("eas.json: reintroduced ascApiKeyPath (path-style ASC creds) is flagged", () => {
  assertMutationCaught({
    envKey: "EAS_JSON",
    repoRel: "apps/mobile/eas.json",
    canonicalPath: "apps/mobile/eas.json",
    mutate: (s) =>
      s.replace('"ascAppId": "$ASC_APP_ID",', '"ascAppId": "$ASC_APP_ID",\n        "ascApiKeyPath": "$ASC_API_KEY_PATH",'),
    expectMessage: "ascApiKeyPath",
  });
});

test("eas.json: dropped EXPO_PUBLIC_DISTRIBUTION on production is flagged", () => {
  assertMutationCaught({
    envKey: "EAS_JSON",
    repoRel: "apps/mobile/eas.json",
    canonicalPath: "apps/mobile/eas.json",
    mutate: (s) => {
      const eas = JSON.parse(s);
      delete eas.build.production.env.EXPO_PUBLIC_DISTRIBUTION;
      return JSON.stringify(eas, null, 2);
    },
    expectMessage: "EXPO_PUBLIC_DISTRIBUTION",
  });
});

test("app-links.ts: flipped IOS_BUNDLE_ID is a P0", () => {
  assertMutationCaught({
    envKey: "APP_LINKS",
    repoRel: "apps/web/src/app/.well-known/app-links.ts",
    canonicalPath: "apps/web/src/app/.well-known/app-links.ts",
    mutate: (s) =>
      s.replace(`export const IOS_BUNDLE_ID = "${CONTRACT.iosBundleId}"`, 'export const IOS_BUNDLE_ID = "com.aivo.mobile"'),
    expectMessage: "IOS_BUNDLE_ID",
  });
});

test("helm production values: package-prefixed APPLE_PRODUCT_PRO is a P0", () => {
  assertMutationCaught({
    envKey: "HELM_PRODUCTION",
    repoRel: "infra/helm/aivo-service/values-production.yaml",
    canonicalPath: "infra/helm/aivo-service/values-production.yaml",
    mutate: (s) =>
      s.replace(
        `APPLE_PRODUCT_PRO: "${CONTRACT.appleProducts.pro}"`,
        'APPLE_PRODUCT_PRO: "com.aivo.mobile.pro.monthly"',
      ),
    expectMessage: "APPLE_PRODUCT_PRO",
  });
});

test("helm staging values: android package as APPLE_BUNDLE_ID is a P0", () => {
  assertMutationCaught({
    envKey: "HELM_STAGING",
    repoRel: "infra/helm/aivo-service/values-staging.yaml",
    canonicalPath: "infra/helm/aivo-service/values-staging.yaml",
    mutate: (s) => s.replace(`APPLE_BUNDLE_ID: "${CONTRACT.iosBundleId}"`, 'APPLE_BUNDLE_ID: "com.aivo.mobile"'),
    expectMessage: "APPLE_BUNDLE_ID",
  });
});

test("billing .env.example: android package as APPLE_BUNDLE_ID is flagged", () => {
  assertMutationCaught({
    envKey: "ENV_BILLING",
    repoRel: "services/billing-svc/.env.example",
    canonicalPath: "services/billing-svc/.env.example",
    mutate: (s) => s.replace(`APPLE_BUNDLE_ID=${CONTRACT.iosBundleId}`, "APPLE_BUNDLE_ID=com.aivo.mobile"),
    expectMessage: "APPLE_BUNDLE_ID",
  });
});

test("secret-preflight-live.mjs: reverted APNs fallback topic is flagged", () => {
  assertMutationCaught({
    envKey: "PREFLIGHT",
    repoRel: "scripts/ci/secret-preflight-live.mjs",
    canonicalPath: "scripts/ci/secret-preflight-live.mjs",
    mutate: (s) =>
      s.replace(`env.APNS_BUNDLE_ID || "${CONTRACT.iosBundleId}"`, 'env.APNS_BUNDLE_ID || "com.aivo.mobile"'),
    expectMessage: "fallback topic",
  });
});

test("credential matrix json: stale EAS project id is flagged", () => {
  assertMutationCaught({
    envKey: "MATRIX_JSON",
    repoRel: "docs/devops/environment-credential-matrix.json",
    canonicalPath: "docs/devops/environment-credential-matrix.json",
    mutate: (s) => s.replace(CONTRACT.easProjectId, "6e49f707-4aec-471a-ad49-9039f277963f"),
    expectMessage: "EAS project id",
  });
});

test("apple.ts: a non-contract APPLE_PRODUCT_TO_PLAN key is a P0", () => {
  assertMutationCaught({
    envKey: "APPLE_TS",
    repoRel: "services/billing-svc/src/lib/apple.ts",
    canonicalPath: "services/billing-svc/src/lib/apple.ts",
    // The bundle-doc-header identity fix in apple.ts is owned by the billing
    // workstream; sanitize any remaining android-package doc mention so this
    // test pins ONLY the product-registry drift (no-op once that fix lands).
    sanitize: (s) => s.replaceAll(CONTRACT.androidPackage, CONTRACT.iosBundleId),
    mutate: (s) =>
      s.replace(`"${CONTRACT.appleProducts.pro}": "pro"`, '"com.aivo.mobile.pro.monthly": "pro"'),
    expectMessage: "APPLE_PRODUCT_TO_PLAN",
  });
});

test("maestro flows: a non-Android appId is a P0", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "store-identity-maestro-"));
  fs.mkdirSync(path.join(dir, "flows"), { recursive: true });
  fs.writeFileSync(path.join(dir, "flows", "good.yaml"), `appId: ${CONTRACT.androidPackage}\n---\n- launchApp\n`);
  const clean = runAuditor({ AIVO_STORE_IDENTITY_MAESTRO_DIR: dir });
  assert.equal(
    clean.doc.findings.filter((f) => f.file.startsWith("apps/mobile/.maestro")).length,
    0,
    "control maestro dir must be clean",
  );
  fs.writeFileSync(path.join(dir, "flows", "bad.yaml"), `appId: ${CONTRACT.iosBundleId}\n---\n- launchApp\n`);
  const mutated = runAuditor({ AIVO_STORE_IDENTITY_MAESTRO_DIR: dir });
  const hits = mutated.doc.findings.filter((f) => f.file.startsWith("apps/mobile/.maestro"));
  assert.ok(hits.length > 0, "iOS bundle id as Maestro appId must be flagged");
  assert.ok(hits.every((f) => f.severity === "P0"));
});
