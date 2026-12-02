#!/usr/bin/env node
/**
 * Guard: `identity_links` rows are created ONLY by the sanctioned trust
 * paths.
 *
 * The Clerk migration runbook (docs/auth/clerk-migration-runbook.md §7b) is
 * explicit: "no SQL inserts into `identity_links` — ever". Every sanctioned
 * insert runs the same trust rules — verified-identifier match, cross-link
 * conflict refusals, `clerk_migration_ledger` row, audit event — and a raw
 * insert (or a new code path added in a hurry) silently skips all of them,
 * minting an authentication bypass. Until now that rule lived only in prose
 * (red-team WS-R3.5); this gate makes it structural for the codebase side:
 *
 *   FAIL (exit 1):
 *     - any raw SQL string containing INSERT INTO identity_links, anywhere
 *       (migrations create the table; nothing may seed rows by SQL)
 *     - any drizzle `.insert(identityLinks)` outside the ALLOWED_INSERTERS
 *       list below
 *
 * Adding a new inserter is a deliberate act: extend ALLOWED_INSERTERS in the
 * same PR and say in the PR body which trust rules the new path enforces.
 *
 * Usage:
 *   node scripts/ci/check-identity-links-writes.mjs        # exit 1 on a hit
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readListedDir, readListedFile } from "./listed-files.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** The sanctioned inserters — each runs the full trust/ledger/audit rules. */
const ALLOWED_INSERTERS = new Set([
  // Resolution hierarchy: link-on-verify, invitation, migration ledger paths.
  "services/identity-svc/src/services/clerk-account-resolution.ts",
  // Clerk-authenticated invitation acceptance (single-use, server-validated).
  "services/identity-svc/src/routes/clerk-exchange.ts",
  // Authenticated self-service account linking (verified identifier only).
  "services/identity-svc/src/routes/account-links.ts",
  // The sanctioned operator CLI (pnpm auth:migrate:clerk) — dry-run default,
  // --privileged-evidence for non-parent roles, ledger + audit writes.
  "services/identity-svc/scripts/clerk-migrate.ts",
  // Staging/e2e fixture control plane — never mounted in production.
  "services/identity-svc/src/routes/test-helpers.ts",
]);

const SCAN_ROOTS = ["apps", "packages", "services", "scripts", "e2e", "ops", "infra"];
const SOURCE_RE = /\.(ts|tsx|mts|cts|js|mjs|jsx|sql|sh|ps1|py)$/;
const EXCLUDED_DIR_RE = /(^|\/)(node_modules|dist|build|coverage|\.next|\.expo)(\/|$)/;
const TEST_FILE_RE = /(\.test\.|\.spec\.|(^|\/)__tests__\/|(^|\/)tests\/)/;

// The caller checks each root exists. A directory below it came from a
// listing and may have been removed since (listed-files.mjs).
function* walk(dir, list = fs.readdirSync) {
  for (const entry of list(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(repoRoot, full).replace(/\\/g, "/");
    if (EXCLUDED_DIR_RE.test(rel)) continue;
    if (entry.isDirectory()) yield* walk(full, readListedDir);
    else if (entry.isFile() && SOURCE_RE.test(entry.name)) yield { full, rel };
  }
}

const RAW_SQL_RE = /insert\s+into\s+["'`]?identity_links\b/i;
const DRIZZLE_INSERT_RE = /\.insert\(\s*identityLinks\s*[),]/;

const SELF = "scripts/ci/check-identity-links-writes.mjs";

const offenders = [];
for (const root of SCAN_ROOTS) {
  const abs = path.join(repoRoot, root);
  if (!fs.existsSync(abs)) continue;
  for (const { full, rel } of walk(abs)) {
    if (rel === SELF) continue;
    const text = readListedFile(full);
    if (text === null) continue; // listed, then removed: nothing to scan
    const lines = text.split("\n");
    lines.forEach((line, i) => {
      if (RAW_SQL_RE.test(line)) {
        offenders.push(`${rel}:${i + 1}: raw SQL insert — never allowed: ${line.trim()}`);
        return;
      }
      if (DRIZZLE_INSERT_RE.test(line) && !ALLOWED_INSERTERS.has(rel) && !TEST_FILE_RE.test(rel)) {
        offenders.push(`${rel}:${i + 1}: unsanctioned identityLinks insert: ${line.trim()}`);
      }
    });
  }
}

if (offenders.length > 0) {
  console.error(
    "identity_links may only be written by the sanctioned trust paths" +
      " (docs/auth/clerk-migration-runbook.md — no SQL inserts, ever).\n" +
      "If this is a genuinely new sanctioned path, add it to ALLOWED_INSERTERS" +
      " in scripts/ci/check-identity-links-writes.mjs and justify it in the PR.\n",
  );
  for (const o of offenders) console.error(`  ${o}`);
  process.exit(1);
}
console.log("check-identity-links-writes: only sanctioned identity_links writers found.");
