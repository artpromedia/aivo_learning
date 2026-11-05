// SEC-3 (red team 2026-11-04): CloudNativePG barman backups (WAL + base
// backups) request server-side encryption, and the module cannot be
// configured to write them unencrypted.
//
// Run: node --test scripts/ci/__tests__/cnpg-backup-encryption.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const read = (p) => readFileSync(join(ROOT, p), "utf8");
const MODULE_MAIN = read("infra/terraform/modules/postgres-cnpg/main.tf");
const MODULE_VARS = read("infra/terraform/modules/postgres-cnpg/variables.tf");

/** The `{ ... }` body that follows `name = {` (balanced braces). */
function block(src, name) {
  const at = src.search(new RegExp(`\\b${name}\\s*=\\s*\\{`));
  assert.ok(at >= 0, `${name} block present`);
  const open = src.indexOf("{", at);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}" && --depth === 0) return src.slice(open + 1, i);
  }
  throw new Error(`unbalanced ${name}`);
}

test("barmanObjectStore encrypts both WAL and data from var.backup.encryption", () => {
  const store = block(MODULE_MAIN, "barmanObjectStore");
  for (const part of ["wal", "data"]) {
    const body = block(store, part);
    assert.match(body, /\bencryption\s*=\s*var\.backup\.encryption\b/, `${part}.encryption`);
    assert.match(body, /\bcompression\s*=\s*"gzip"/, `${part}.compression kept`);
  }
});

test("backup.encryption defaults to AES256 and only accepts AES256 / aws:kms", () => {
  assert.match(MODULE_VARS, /encryption\s*=\s*optional\(string,\s*"AES256"\)/);
  const defaults = block(MODULE_VARS.slice(MODULE_VARS.indexOf('variable "backup"')), "default");
  assert.match(defaults, /encryption\s*=\s*"AES256"/);
  const validation = MODULE_VARS.slice(MODULE_VARS.indexOf('variable "backup"'));
  assert.match(validation, /contains\(\["AES256",\s*"aws:kms"\],\s*var\.backup\.encryption\)/);
  assert.doesNotMatch(validation, /"none"|""\s*\]/, "no unencrypted option");
});

test("both environments set backup encryption explicitly", () => {
  for (const env of ["production", "staging"]) {
    const main = read(`infra/terraform/envs/${env}/main.tf`);
    const backup = block(main.slice(main.indexOf('module "postgres"')), "backup");
    assert.match(backup, /enabled\s*=\s*true/, `${env} backups enabled`);
    assert.match(backup, /encryption\s*=\s*"(AES256|aws:kms)"/, `${env} backup encryption`);
  }
});

test("key management is documented", () => {
  const doc = read("docs/devops/backup-encryption.md");
  for (const heading of ["Who holds the keys", "Rotation", "Restore test", "Move off the single static object-storage key"]) {
    assert.ok(doc.includes(heading), heading);
  }
});
