#!/usr/bin/env node
// =============================================================================
// check-governance-export-secrets — no credential may reach a privacy export
// =============================================================================
// GL-F03: identity-svc's governance export selected whole `users` and
// `sessions` rows into a downloadable portability bundle. The identity schema
// carries password_hash, totp_secret_encrypted and refresh_token, so a routine
// DSAR download could contain credential material. billing-svc did the same
// for google_purchase_token and integration-svc for an encrypted vendor API
// key.
//
// The runtime fix is allowlisted, query-projected DTOs at each data owner plus
// a name-shaped refusal in the shared subscriber and before artifact storage.
// This guard is the STATIC half: it fails CI when a table read by a governance
// export gains a credential-shaped column that the owner's export does not
// explicitly project away. A schema change is where the regression starts, and
// this catches it there rather than in a customer's download.
//
// Usage: node scripts/check-governance-export-secrets.mjs [--self-test]
import { readdirSync, readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const SCHEMA_DIR = join(ROOT, "packages/db/src/schema");
const SERVICES_DIR = join(ROOT, "services");
const SCRIPT_NAME = "check-governance-export-secrets";
const FINDINGS_FILE = join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

// Kept in sync with SENSITIVE_FIELD_PATTERNS in
// packages/enterprise-core/src/governance-export-dto.ts.
const SENSITIVE = [
  /password/i, /passwd/i, /pin_?hash/i, /\bhash\b/i, /totp/i, /mfa_?secret/i,
  /recovery_?code/i, /refresh_?token/i, /access_?token/i, /id_?token/i,
  /session_?token/i, /bearer/i, /api_?key/i, /secret/i, /private_?key/i,
  /signing_?key/i, /encryption_?key/i, /credential/i, /purchase_?token/i,
  /webhook_?secret/i, /client_?secret/i, /\bsalt\b/i, /\bnonce\b/i, /otp/i,
];
// Kept in sync with SENSITIVE_FIELD_EXCEPTIONS (see that file for the reasons).
const EXCEPTIONS = new Set(["passwordchangedat", "mustchangepassword", "hash", "prevhash"]);

const normalize = (s) => s.toLowerCase().replace(/_/g, "");
const isSensitive = (name) =>
  !EXCEPTIONS.has(normalize(name)) && SENSITIVE.some((p) => p.test(name));

/** Parse `export const X = pgTable("y", { ... })` blocks by brace balance. */
function parseTables(source) {
  const tables = {};
  const re = /export const (\w+) = pgTable\(\s*\n?\s*"([^"]+)",\s*\{/g;
  let m;
  while ((m = re.exec(source))) {
    const start = m.index + m[0].length - 1;
    let depth = 0;
    let end = start;
    for (let i = start; i < source.length; i += 1) {
      if (source[i] === "{") depth += 1;
      else if (source[i] === "}") {
        depth -= 1;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    const body = source.slice(start, end);
    const cols = [
      ...body.matchAll(
        /^\s+(\w+):\s*(?:uuid|varchar|text|boolean|timestamp|integer|bigint|jsonb|json|numeric|real|serial|date|time)\(/gm,
      ),
    ].map((c) => c[1]);
    tables[m[1]] = cols;
  }
  return tables;
}

function loadSchema() {
  let tables = {};
  for (const f of readdirSync(SCHEMA_DIR)) {
    if (!f.endsWith(".ts")) continue;
    tables = { ...tables, ...parseTables(readFileSync(join(SCHEMA_DIR, f), "utf8")) };
  }
  return tables;
}

/**
 * A table read inside an export handler is "projected" when the handler
 * selects an explicit projection for it rather than select-all. Both
 * `db.select(exportProjection(tbl, ...))` and a literal `db.select({ ... })`
 * count; a bare `db.select()` does not.
 */
function auditService(svcName, source, tables) {
  const findings = [];
  const exportStart = source.indexOf("async export(");
  if (exportStart < 0) return findings;
  const exportBody = source.slice(exportStart);
  const selectAll = new Set(
    [...exportBody.matchAll(/\.select\(\)\s*\n?\s*\.from\((\w+)\)/g)].map((m) => m[1]),
  );
  // Also catch the single-line spelling.
  for (const m of exportBody.matchAll(/db\s*\.?\s*select\(\)\.from\((\w+)\)/g)) {
    selectAll.add(m[1]);
  }
  for (const table of selectAll) {
    const cols = tables[table];
    if (!cols) continue;
    for (const col of cols) {
      if (isSensitive(col)) {
        findings.push({
          svc: svcName,
          why:
            `governance export select-all reads ${table}.${col}, which is credential-shaped. ` +
            "Project an explicit allowlist with exportProjection(), or add a justified " +
            "entry to SENSITIVE_FIELD_EXCEPTIONS.",
        });
      }
    }
  }
  return findings;
}

function run() {
  const tables = loadSchema();
  const findings = [];
  for (const name of readdirSync(SERVICES_DIR)) {
    const file = join(SERVICES_DIR, name, "src/routes/governance.ts");
    if (!existsSync(file)) continue;
    findings.push(...auditService(name, readFileSync(file, "utf8"), tables));
  }
  return { tables, findings };
}

if (process.argv.includes("--self-test")) {
  // The guard must FIND a planted credential and must NOT flag the
  // documented exceptions.
  const fixtureTables = {
    widgets: ["id", "name", "apiKeyEncrypted", "passwordChangedAt", "hash"],
  };
  const planted = auditService(
    "fixture-svc",
    'async export(req) { db.select().from(widgets); }',
    fixtureTables,
  );
  const keys = planted.map((f) => f.why);
  const caughtSecret = keys.some((w) => w.includes("widgets.apiKeyEncrypted"));
  const falsePositives = keys.filter(
    (w) => w.includes("passwordChangedAt") || w.includes("widgets.hash"),
  );
  const projected = auditService(
    "fixture-svc",
    'async export(req) { db.select(exportProjection(widgets, F)).from(widgets); }',
    fixtureTables,
  );
  const problems = [];
  if (!caughtSecret) problems.push("self-test: planted apiKeyEncrypted was NOT caught");
  if (falsePositives.length > 0) {
    problems.push(`self-test: documented exceptions were flagged: ${falsePositives.join("; ")}`);
  }
  if (projected.length !== 0) {
    problems.push("self-test: an explicitly projected table was flagged");
  }
  if (problems.length > 0) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  console.log("check-governance-export-secrets self-test: PASS");
  process.exit(0);
}

const { findings } = run();
mkdirSync(join(ROOT, ".sweep"), { recursive: true });
writeFileSync(
  FINDINGS_FILE,
  JSON.stringify(
    {
      script: SCRIPT_NAME,
      ran_at: null,
      findings: findings.map((f) => ({ severity: "P0", svc: f.svc, why: f.why })),
      summary: { total: findings.length },
    },
    null,
    2,
  ) + "\n",
);
if (findings.length > 0) {
  console.error(`${SCRIPT_NAME}: FAIL — ${findings.length} credential-shaped column(s) exported\n`);
  for (const f of findings) console.error(`  [${f.svc}] ${f.why}`);
  process.exit(1);
}
console.log(`${SCRIPT_NAME}: PASS — no credential-shaped column is exported`);
