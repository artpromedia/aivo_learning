// SEC-3 (red team 2026-11-04): the credential matrix, the services' boot
// contracts and the committed helm env must agree about production.
//
// Ported from 8e070a96d (scripts/env/) into scripts/ci/ (X18). That commit
// also made identity-svc and assessment-svc boot-require SURFACE_COOKIE_SECRET,
// WEBAUTHN_* and OCR_SVC_URL; those service changes are not on this branch,
// so the matrix records where those rows are enforced instead.
//
// Run: node --test scripts/ci/__tests__/boot-contract-parity.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  REPO_ROOT,
  checkParity,
  configMapDataKeys,
  helmEnvKeys,
  loadBootContracts,
  loadHelmEnv,
  parseContractSource,
  reexportedContractPath,
} from "../boot-contract-parity.mjs";

const MATRIX = JSON.parse(readFileSync(join(REPO_ROOT, "docs/devops/environment-credential-matrix.json"), "utf8"));
const clone = (v) => structuredClone(v);

test("the repository is consistent: matrix ⇔ boot contracts ⇔ helm env", () => {
  const { contracts, errors } = loadBootContracts();
  assert.deepEqual(errors, []);
  assert.ok(Object.keys(contracts).length >= 20, "found the service boot contracts");
  assert.deepEqual(checkParity(MATRIX, contracts, loadHelmEnv()), []);
});

test("SAFETY_MODERATOR_EMAIL is boot-required by comms-svc and mapped in the matrix", () => {
  const { contracts } = loadBootContracts();
  assert.ok(contracts["comms-svc"].required.has("SAFETY_MODERATOR_EMAIL"));
  const byName = (n) => MATRIX.credentials.find((r) => r.name === n);
  const row = byName("SAFETY_MODERATOR_EMAIL");
  assert.deepEqual(row.bootContracts, { "comms-svc": ["SAFETY_MODERATOR_EMAIL"] });
  assert.deepEqual([...row.requiredEnvironments].sort(), ["production", "staging"]);
  assert.equal(row.secret, false, "an address, delivered as a plain helm env value");
  const psk = byName("PLATFORM_SESSION_KEY");
  assert.ok(psk.requiredEnvironments.includes("production"));
  assert.match(psk.bootEnforcement, /platform-admin/);
  // Rows whose boot guard is not a boot-env.ts contract say where it is.
  for (const id of ["ID-010", "ID-026"]) {
    const r = MATRIX.credentials.find((c) => c.id === id);
    assert.equal(r.bootContracts, undefined, `${id}: identity-svc's boot-env.ts does not require it`);
    assert.ok(r.bootEnforcement, `${id} records its enforcement`);
  }
});

test("rule A: a contract-required variable missing from the matrix fails", () => {
  const { contracts } = loadBootContracts();
  const m = clone(MATRIX);
  const row = m.credentials.find((r) => r.name === "SAFETY_MODERATOR_EMAIL");
  m.credentials.splice(m.credentials.indexOf(row), 1);
  const problems = checkParity(m, contracts, loadHelmEnv());
  assert.ok(problems.some((p) => /^A comms-svc: .*requires SAFETY_MODERATOR_EMAIL/.test(p)), problems.join("\n"));
});

test("rule A: a mapped row that is not required in production fails", () => {
  const { contracts } = loadBootContracts();
  const m = clone(MATRIX);
  m.credentials.find((r) => r.name === "SAFETY_MODERATOR_EMAIL").status = { production: "optional", default: "present" };
  const problems = checkParity(m, contracts, loadHelmEnv());
  assert.ok(problems.some((p) => /^A COMM-011: maps to boot contracts but is not required in production/.test(p)), problems.join("\n"));
});

test("rule B: a matrix claim the contract does not back fails", () => {
  const { contracts } = loadBootContracts();
  const m = clone(MATRIX);
  m.credentials.find((r) => r.id === "COMM-007").bootContracts = { "comms-svc": ["FROM_EMAIL"] };
  m.credentials.find((r) => r.id === "ID-004").bootContracts["no-such-svc"] = ["INTERNAL_SERVICE_TOKEN"];
  const problems = checkParity(m, contracts, loadHelmEnv());
  assert.ok(problems.some((p) => /^B COMM-007: matrix says comms-svc refuses to boot without FROM_EMAIL/.test(p)), problems.join("\n"));
  assert.ok(problems.some((p) => /^B ID-004: bootContracts names no-such-svc/.test(p)), problems.join("\n"));
});

test("rule C: a production-required runtime row must say how it is enforced", () => {
  const { contracts } = loadBootContracts();
  const m = clone(MATRIX);
  delete m.credentials.find((r) => r.id === "SEC-001").bootEnforcement;
  m.credentials.push({ id: "NEW-001", name: "BRAND_NEW_REQUIRED", requiredEnvironments: ["production"], runtime: true, status: "missing", secret: false });
  const problems = checkParity(m, contracts, loadHelmEnv());
  assert.ok(problems.some((p) => p.startsWith("C SEC-001")), problems.join("\n"));
  assert.ok(problems.some((p) => p.startsWith("C NEW-001")), problems.join("\n"));
});

test("rule D: a non-secret boot requirement absent from a helm values file fails", () => {
  const { contracts } = loadBootContracts();
  const helm = loadHelmEnv();
  helm.staging.shared.delete("SAFETY_MODERATOR_EMAIL");
  const problems = checkParity(MATRIX, contracts, helm);
  assert.ok(
    problems.some((p) => /^D comms-svc: requires non-secret SAFETY_MODERATOR_EMAIL .*values-staging\.yaml/.test(p)),
    problems.join("\n"),
  );
});

test("contract parsing: required/optional entries, identifiers, EnvRule and tutor shapes", () => {
  const contract = parseContractSource(
    "x-svc",
    `import type { BootEnvContract } from "@aivo/security";
     const PEER_ENV = "PEER_URL";
     export const bootEnvContract: BootEnvContract = {
       service: "x-svc",
       vars: [
         // { name: "COMMENTED_OUT", kind: "url" },
         { name: "DATABASE_URL", kind: "postgres-url" },
         { name: "OPTIONAL_URL", kind: "url", required: false },
         {
           name: "PEM",
           kind: "string",
           validate: (v) => (v.includes("{") ? null : "x"),
         },
         { name: PEER_ENV, kind: "url" },
       ],
     };`,
  );
  assert.deepEqual(contract.required, ["DATABASE_URL", "PEM", "PEER_URL"]);
  assert.deepEqual(contract.optional, ["OPTIONAL_URL"]);
  assert.deepEqual(contract.errors, []);

  const unresolved = parseContractSource("y-svc", `const c: BootEnvContract = { service: "y", vars: [ { name: SOMEWHERE_ELSE, kind: "url" } ] };`);
  assert.match(unresolved.errors[0], /unresolved identifier SOMEWHERE_ELSE/);

  const rules = parseContractSource(
    "integration-svc",
    `export const RULES: EnvRule[] = [
       { name: "A", kind: "url", requiredIn: "production" },
       { name: "B", kind: "url", requiredIn: "optional" },
       { name: "C", kind: "url", requiredIn: "always" },
       { name: "D", kind: "url" },
     ];`,
  );
  assert.deepEqual(rules.required, ["A", "C", "D"]);
  assert.deepEqual(rules.optional, ["B"]);

  const tutor = parseContractSource(
    "tutor-svc",
    `export const GUARDRAIL_FLAG_ENV = "AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS";
     export function assertTutorBootEnv(env) {}`,
  );
  assert.deepEqual(tutor.required, ["AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS"]);
});

test("helm/ConfigMap readers ignore empty values (the chart skips empty env)", () => {
  const keys = helmEnvKeys(`image:\n  tag: ""\nenv:\n  SET: "x"\n  EMPTY: ""\n  BARE:\n  # COMMENTED: "y"\n  QUOTED_EMPTY: ''\nreplicaCount: 3\n  NOT_ENV: "z"\n`);
  assert.deepEqual([...keys], ["SET"]);
  const cm = configMapDataKeys(`kind: ConfigMap\ndata:\n  FLAG_ON: "true"\n  FLAG_EMPTY: ""\nother: 1\n`);
  assert.deepEqual([...cm], ["FLAG_ON"]);
});

test("a boot-env.ts that re-exports the contract is read where the contract is defined", () => {
  assert.equal(
    reexportedContractPath('export {\n  bootEnvContract,\n  other,\n} from "./lib/boot-env.js";\n'),
    "lib/boot-env.ts",
  );
  // Only a same-package relative re-export of bootEnvContract counts.
  assert.equal(reexportedContractPath('export { other } from "./lib/boot-env.js";'), null);
  assert.equal(reexportedContractPath('export { bootEnvContract } from "../shared/boot-env.js";'), null);
  assert.equal(reexportedContractPath('export { bootEnvContract } from "@aivo/boot-env";'), null);
  // learning-svc keeps its contract in src/lib/boot-env.ts; it must be loaded, not skipped.
  const { contracts } = loadBootContracts();
  assert.equal(contracts["learning-svc"]?.file, "services/learning-svc/src/lib/boot-env.ts");
  assert.equal(contracts["learning-svc"].required.has("DATABASE_URL") || contracts["learning-svc"].optional.has("DATABASE_URL"), true);
});
