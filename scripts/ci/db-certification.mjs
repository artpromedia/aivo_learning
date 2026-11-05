#!/usr/bin/env node
// =============================================================================
// db-certification.mjs — P07 real-Postgres family + IEP + web + learning +
// integration + assessment certification.
// -----------------------------------------------------------------------------
// Green CI run 35805408452 (verify-test job 107004991344) reported 375
// family-svc and 159 iep-svc real-Postgres cases as SKIPPED — the app_runtime
// RLS role matrix, all 18 observations-atomic cases, the C06 replay/repair
// and C07 consent-binding/race probes — because no job gave them a database.
// apps/web's *.pg.test.ts suites (C09 safety lease/takeover and delivery
// races, C10 claim races and legacy ledger, the P08 two-replica revocation
// proof) skipped the same way. learning-svc's and integration-svc's DB
// suites ran only inside billing-integration, whose job conclusion never
// showed which of them executed or skipped; assessment-svc's never ran with
// a database in any job. This tool makes that outcome impossible to certify:
//
//   * a committed, machine-readable REQUIRED-SUITE MANIFEST
//     (scripts/ci/db-certification-manifest.json) that must equal what source
//     discovery finds (every test file carrying a DB marker), so a new DB
//     suite cannot be left out and a vanished one cannot stay listed — and,
//     where the service pins its strict gate (strictGateMarkers), every
//     required suite must call it, so none can skip instead of failing;
//   * explicit PREREQUISITES: the service's own database env contract, a
//     complete migrated schema (every entry of the service's journal applied:
//     packages/db's, or apps/web's own — `migrate` applies a service-owned
//     journal), and — where the
//     manifest names one — a provisioned NON-privileged runtime role checked
//     for current_user, rolsuper=false, rolbypassrls=false, not the owner of
//     the probed tables, RLS enabled;
//   * EXECUTION through machine-readable reporters (node:test NDJSON via
//     db-certification-node-reporter.mjs, vitest JSON) with
//     AIVO_REQUIRE_DB_CERTIFICATION=1, parsed per case — never log text —
//     as its own process group under db-certification-supervisor.mjs, so a
//     timeout kills the WHOLE tree (tsx → node --test → per-file workers)
//     and nothing from the run keeps writing while the post-run checks read;
//   * an ATTESTATION bound to the tested SHA, the schema revision (latest
//     applied migration + journal digest), the manifest digest, every test id
//     and its outcome, and a post-run RLS probe proving deny-without-tenant and
//     an exact tenant-scoped read on the runtime role;
//   * where the manifest's runtimeRole names an isolation spec (SEC-3,
//     packages/db/rls/runtime-role-slices.json), a TENANT ISOLATION PROOF on
//     that role, in one rolled-back transaction: with tenant A set, tenant
//     B's row in every slice table is invisible, an INSERT or re-tenanting
//     UPDATE carrying B's id is refused by row security (42501), B's row
//     cannot be updated or deleted; with no tenant set nothing is visible;
//     and the catalog shows RLS on, FORCE as the spec pins it, DML only.
//
// FAIL (exit 1) on: manifest drift, a missing prerequisite, an unreachable or
// over-privileged runtime role, a slice table the runtime role can read or
// write across tenants, an incomplete schema, a required suite with no
// results (filtered out / failed to load), zero executed cases, ANY skipped or
// todo case, any failed case, a suite below its case floor, a non-zero runner
// exit, a timeout, a suite process tree that survived its kill, a SHA
// mismatch or tracked changes in the tested tree.
//
// Sanitization: attestations carry no connection strings, passwords, tokens,
// e-mail addresses or test payloads; failure text is reduced to a sanitized
// first line. Node builtins only (+ the `psql` client for DB checks).
//
// Subcommands:
//   discover                         print discovered DB suites per service
//   check-manifest                   drift check only (no database)
//   migrate --service <id>           apply a service-owned journal (apps/web)
//                                    to its database and prove it complete
//   provision-runtime-role --service <id> [--github-env] [--env-out <p>]
//                          (not --env-file: node itself claims that flag)
//                          [--valid-for-minutes <n>] [--disposable-cluster]
//                          ALTERs the CLUSTER-WIDE role: refused unless the
//                          target is a GitHub Actions job's own loopback
//                          service container or --disposable-cluster is given
//   rls-isolation --service <id> [--spec <file>] [--out <file>]
//                          the SEC-3 isolation proof alone, no suites: over the
//                          runtime login when its URL is set, else SET ROLE
//                          from the service's database login; never commits
//   run --service <id> --out <dir> [--concurrency <n>] [--raw-dir <dir>]
//   combine --expect-sha <sha> --out <file> <attestation.json...>
//   verify --file <combined.json> --expect-sha <sha>
// Common: --manifest <path> (default: the committed manifest).
// =============================================================================

import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { groupAlive, signalGroup } from "./db-certification-supervisor.mjs";

const __filename = fileURLToPath(import.meta.url);
export const REPO_ROOT = path.resolve(path.dirname(__filename), "..", "..");
export const DEFAULT_MANIFEST = path.join(REPO_ROOT, "scripts", "ci", "db-certification-manifest.json");
export const NODE_REPORTER = path.join(REPO_ROOT, "scripts", "ci", "db-certification-node-reporter.mjs");
export const SUPERVISOR = path.join(REPO_ROOT, "scripts", "ci", "db-certification-supervisor.mjs");
export const MANIFEST_SCHEMA = "aivo.db-certification.manifest/v1";
export const ATTESTATION_SCHEMA = "aivo.db-certification.attestation/v1";
export const COMBINED_SCHEMA = "aivo.db-certification.combined/v1";
export const ARTIFACT_NAME = "db-certification-attestation";
export const STRICT_ENV = "AIVO_REQUIRE_DB_CERTIFICATION";
export const JOURNAL_PATH = path.join("packages", "db", "drizzle", "meta", "_journal.json");

/** A test file that can skip or todo at all — used to force an explanation for non-DB gates. */
export const SKIP_MECHANISM_RE = /\{\s*skip\s*:|\.skip\s*\(|\.skipIf\s*\(|\.runIf\s*\(|\.todo\s*\(|\{\s*todo\s*:/;
const IDENT_RE = /^[a-z_][a-z0-9_]*$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PASSWORD_RE = /^[A-Za-z0-9_-]{16,128}$/;
/**
 * The only variables a manifest may add to the suite environment: thread
 * limits for CPU-bound tools the suites shell out to. OMP_THREAD_LIMIT=1
 * stops tesseract's OpenMP pool from spin-waiting against the other
 * concurrent suites (measured on a contended 4-CPU host: 40-71 s per OCR at
 * the default, ~0.3 s at 1), which is what pushed an OCR case past the
 * service's 20 s tool timeout. Nothing that selects a database, a role or
 * the strict mode can be set here.
 */
const RUNNER_ENV_ALLOWED = new Set(["OMP_THREAD_LIMIT"]);

// ---------------------------------------------------------------------------
// small utilities
// ---------------------------------------------------------------------------

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const toPosix = (p) => p.split(path.sep).join("/");

function failure(code, message, extra = {}) {
  return { code, message, ...extra };
}

/** Words that are public in any Postgres diagnostic: the engine, its default role/database/schema. */
const PUBLIC_WORDS = new Set(["postgres", "postgresql", "public"]);

/**
 * How to mask one password. A real secret is masked wherever it appears. A
 * password that is ALSO a public identifier — CI's service containers run
 * with POSTGRES_PASSWORD=postgres, i.e. the user name — cannot be hidden by
 * masking the word: that only turned every role, database and engine name in
 * a failure into `***` ("runtime connection is ***, not the production-
 * equivalent app_runtime role"), hiding exactly what a reviewer needs. Such a
 * value is masked only where it stands as a credential: URL userinfo,
 * `user:<it>@host`, `password=<it>`, `PASSWORD '<it>'`.
 */
export function secretFor(password, publicNames = []) {
  if (typeof password !== "string" || password === "") return null;
  const pub = new Set([...PUBLIC_WORDS, ...publicNames.filter(Boolean).map((n) => String(n).toLowerCase())]);
  return pub.has(password.toLowerCase()) ? { value: password, contextual: true } : password;
}

/**
 * Reduce free text to one sanitized line: known secrets, credentialed URLs,
 * any postgres URL, bearer/JWT tokens, password assignments (`k=v`, `k: v`
 * and SQL `PASSWORD '…'`) and e-mail addresses are redacted; the result is
 * capped. `secrets` holds strings (masked everywhere) and secretFor()
 * objects (masked in credential contexts only).
 */
export function sanitize(text, secrets = []) {
  if (text === undefined || text === null) return undefined;
  let s = String(text).split("\n", 1)[0];
  for (const secret of secrets) {
    if (typeof secret === "string" && secret.length >= 4) s = s.split(secret).join("***");
    else if (secret?.contextual && typeof secret.value === "string" && secret.value) s = s.split(`:${secret.value}@`).join(":***@");
  }
  s = s
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s/?#@]*@[^\s]*/gi, "<redacted-url>")
    .replace(/\bpostgres(?:ql)?:\/\/[^\s]*/gi, "<redacted-url>")
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g, "<redacted-token>")
    .replace(/\bBearer\s+[^\s"',]+/gi, "Bearer <redacted-token>")
    .replace(/\b(password|passwd|pwd|secret|token)(\s*[=:]\s*)("[^"]*"|'[^']*'|[^\s,;]+)/gi, "$1$2<redacted>")
    .replace(/\b(password)(\s+)('(?:[^']|'')*'|"[^"]*")/gi, "$1$2<redacted>")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "<redacted-email>");
  return s.length > 300 ? `${s.slice(0, 300)}…` : s;
}

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, inline] = a.slice(2).split("=", 2);
      if (inline !== undefined) out[k] = inline;
      else if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) out[k] = argv[++i];
      else out[k] = true;
    } else out._.push(a);
  }
  return out;
}

// ---------------------------------------------------------------------------
// manifest
// ---------------------------------------------------------------------------

/** Validate a parsed manifest; returns a list of problems (empty = valid). */
export function validateManifest(m) {
  const problems = [];
  if (!m || typeof m !== "object") return ["manifest is not an object"];
  if (m.schema !== MANIFEST_SCHEMA) problems.push(`schema must be ${MANIFEST_SCHEMA}`);
  if (m.strictEnv !== STRICT_ENV) problems.push(`strictEnv must be ${STRICT_ENV}`);
  if (!Array.isArray(m.services) || m.services.length === 0) return [...problems, "services must be a non-empty array"];
  const ids = new Set();
  for (const s of m.services) {
    const where = `service ${s?.id ?? "?"}`;
    if (!s || typeof s.id !== "string" || !s.id) { problems.push("service without id"); continue; }
    if (ids.has(s.id)) problems.push(`${where}: duplicate id`);
    ids.add(s.id);
    if (typeof s.dir !== "string" || !s.dir) problems.push(`${where}: dir required`);
    if (!["node-test", "vitest"].includes(s.runner)) problems.push(`${where}: runner must be node-test or vitest`);
    const roots = testRootsOf(s);
    if (roots.length === 0 || !roots.every((r) => typeof r === "string" && r && !r.startsWith("/") && !r.split("/").includes(".."))) {
      problems.push(`${where}: testRoot must be a service-relative directory or a non-empty list of them`);
    }
    if (typeof s.recursive !== "boolean") problems.push(`${where}: recursive must be boolean`);
    if (s.schema !== undefined) {
      const sc = s.schema;
      const rel = (p) => typeof p === "string" && p && !p.startsWith("/") && !p.split("/").includes("..");
      if (!sc || !rel(sc.journal) || !/(^|\/)meta\/_journal\.json$/.test(sc.journal)) problems.push(`${where}: schema.journal must be a repo-relative drizzle meta/_journal.json path`);
      else if (sc.migrate !== undefined) {
        if (sc.migrate?.migrator !== "drizzle-postgres-js" || !rel(sc.migrate?.migrationsFolder)) {
          problems.push(`${where}: schema.migrate needs migrator "drizzle-postgres-js" and a service-relative migrationsFolder`);
        } else if (path.posix.join(s.dir, sc.migrate.migrationsFolder, "meta", "_journal.json") !== sc.journal) {
          problems.push(`${where}: schema.migrate.migrationsFolder must be the folder whose meta/_journal.json is schema.journal`);
        }
      }
    }
    if (typeof s.databaseEnv !== "string" || !s.databaseEnv) problems.push(`${where}: databaseEnv required`);
    if (!Array.isArray(s.dbMarkers) || s.dbMarkers.length === 0) problems.push(`${where}: dbMarkers must be non-empty`);
    if (s.strictGateMarkers !== undefined) {
      const g = s.strictGateMarkers;
      if (!Array.isArray(g) || g.length === 0 || !g.every((m) => typeof m === "string" && m.length > 0)) {
        problems.push(`${where}: strictGateMarkers must be a non-empty list of the strict gate's call markers`);
      } else if (Array.isArray(s.dbMarkers)) {
        for (const m of g) if (!s.dbMarkers.includes(m)) problems.push(`${where}: strict gate marker ${m} must also be a dbMarker (a gated suite is a DB suite)`);
      }
    }
    if (!Number.isInteger(s.timeoutMinutes) || s.timeoutMinutes < 1) problems.push(`${where}: timeoutMinutes must be a positive integer`);
    if (s.runtimeRole !== undefined) {
      const r = s.runtimeRole;
      if (!r || typeof r.env !== "string" || typeof r.role !== "string" || !IDENT_RE.test(r.role)) problems.push(`${where}: runtimeRole needs env + a plain role name`);
      if (!Array.isArray(r?.probeTables) || r.probeTables.length === 0 || !r.probeTables.every((t) => IDENT_RE.test(t))) problems.push(`${where}: runtimeRole.probeTables must be plain table names`);
      if (typeof r?.usedBySuites !== "boolean") problems.push(`${where}: runtimeRole.usedBySuites must be boolean`);
      if (r?.isolation !== undefined && (typeof r.isolation !== "string" || !r.isolation.endsWith(".json") || r.isolation.startsWith("/") || r.isolation.split("/").includes(".."))) {
        problems.push(`${where}: runtimeRole.isolation must be a repo-relative isolation spec (.json)`);
      }
    }
    if (!Array.isArray(s.suites) || s.suites.length === 0) { problems.push(`${where}: suites must be non-empty`); continue; }
    const files = new Set();
    for (const suite of s.suites) {
      if (!suite || typeof suite.file !== "string") { problems.push(`${where}: suite without file`); continue; }
      if (files.has(suite.file)) problems.push(`${where}: duplicate suite ${suite.file}`);
      files.add(suite.file);
      if (!Number.isInteger(suite.minCases) || suite.minCases < 1) problems.push(`${where}: ${suite.file} minCases must be an integer >= 1`);
      if (suite.tools !== undefined && (!Array.isArray(suite.tools) || !suite.tools.every((t) => /^[a-z0-9][a-z0-9._-]*$/i.test(t)))) problems.push(`${where}: ${suite.file} tools must be binary names`);
    }
    if (s.runnerEnv !== undefined) {
      if (!s.runnerEnv || typeof s.runnerEnv !== "object" || Array.isArray(s.runnerEnv)) problems.push(`${where}: runnerEnv must be an object`);
      else {
        for (const [k, v] of Object.entries(s.runnerEnv)) {
          if (!RUNNER_ENV_ALLOWED.has(k)) problems.push(`${where}: runnerEnv may only tune ${[...RUNNER_ENV_ALLOWED].join(", ")} — ${k} is not allowed`);
          else if (typeof v !== "string" || !/^[0-9]{1,4}$/.test(v)) problems.push(`${where}: runnerEnv ${k} must be a small integer string`);
        }
      }
    }
    for (const g of s.nonDbSkipGates ?? []) {
      if (!g || typeof g.file !== "string" || typeof g.gate !== "string" || typeof g.reason !== "string") problems.push(`${where}: nonDbSkipGates entries need file, gate, reason`);
    }
    for (const g of s.otherDbContractSuites ?? []) {
      if (!g || typeof g.file !== "string" || typeof g.contract !== "string" || !g.contract || typeof g.reason !== "string" || !g.reason) {
        problems.push(`${where}: otherDbContractSuites entries need file, contract, reason`);
      } else if (files.has(g.file)) {
        problems.push(`${where}: ${g.file} cannot be both a required suite and another database contract's suite`);
      }
    }
    for (const [name, list] of Object.entries(s.acceptance ?? {})) {
      if (!Array.isArray(list) || list.length === 0) problems.push(`${where}: acceptance ${name} must list suites`);
      else for (const f of list) if (!files.has(f)) problems.push(`${where}: acceptance ${name} names ${f}, which is not a required suite`);
    }
    if (!s.acceptance || Object.keys(s.acceptance).length === 0) problems.push(`${where}: acceptance groups required`);
  }
  return problems;
}

export function loadManifest(file = DEFAULT_MANIFEST) {
  const raw = fs.readFileSync(file);
  const manifest = JSON.parse(raw.toString("utf8"));
  const problems = validateManifest(manifest);
  if (problems.length) {
    const err = new Error(`invalid manifest ${file}: ${problems.join("; ")}`);
    err.problems = problems;
    throw err;
  }
  return { manifest, sha256: sha256(raw), path: toPosix(path.relative(REPO_ROOT, path.resolve(file))) };
}

export function serviceConfig(manifest, id) {
  const svc = manifest.services.find((s) => s.id === id);
  if (!svc) throw new Error(`unknown service ${id}; manifest has ${manifest.services.map((s) => s.id).join(", ")}`);
  return svc;
}

// ---------------------------------------------------------------------------
// discovery + drift
// ---------------------------------------------------------------------------

/** `testRoot` is one service-relative directory or a list of them (apps/web: vitest collects src/ and scripts/). */
export function testRootsOf(svc) {
  return Array.isArray(svc?.testRoot) ? svc.testRoot : typeof svc?.testRoot === "string" ? [svc.testRoot] : [];
}

/** Test files the runners collect: `*.test.ts` and `*.test.tsx` (a DB suite written as .tsx is still a DB suite). */
export const TEST_FILE_RE = /\.test\.tsx?$/;

export function listTestFiles(serviceDirAbs, testRoot, recursive) {
  const out = new Set();
  const walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.name === "node_modules" || e.name === "dist" || e.name.startsWith(".")) continue;
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (recursive) walk(abs);
      } else if (e.isFile() && TEST_FILE_RE.test(e.name)) {
        out.add(toPosix(path.relative(serviceDirAbs, abs)));
      }
    }
  };
  for (const root of Array.isArray(testRoot) ? testRoot : [testRoot]) walk(path.join(serviceDirAbs, root));
  return [...out].sort();
}

/**
 * Every test file under the service's test root(s), classified from its
 * source. `ungated`: DB suites that never call the service's strict gate
 * (manifest `strictGateMarkers`) — they would skip, not fail, under
 * AIVO_REQUIRE_DB_CERTIFICATION=1 outside this runner.
 */
export function discoverService(repoRoot, svc) {
  const serviceDirAbs = path.join(repoRoot, svc.dir);
  const files = listTestFiles(serviceDirAbs, testRootsOf(svc), svc.recursive);
  const db = [];
  const skipOnly = [];
  const ungated = [];
  for (const rel of files) {
    const src = fs.readFileSync(path.join(serviceDirAbs, rel), "utf8");
    if (svc.dbMarkers.some((m) => src.includes(m))) {
      db.push(rel);
      if (Array.isArray(svc.strictGateMarkers) && !svc.strictGateMarkers.some((m) => src.includes(m))) ungated.push(rel);
    } else if (SKIP_MECHANISM_RE.test(src)) skipOnly.push(rel);
  }
  return { files, db, skipOnly, ungated };
}

/** Manifest vs discovery. Any entry here fails certification. */
export function checkDrift(svc, discovered) {
  const out = [];
  const listed = new Set(svc.suites.map((s) => s.file));
  const discoveredDb = new Set(discovered.db);
  const existing = new Set(discovered.files);
  const other = new Map((svc.otherDbContractSuites ?? []).map((g) => [g.file, g]));
  for (const f of discovered.db) {
    if (!listed.has(f) && !other.has(f)) out.push(failure("manifest.unlisted-db-suite", `${svc.id}: ${f} carries a DB marker but is not a required suite in the manifest`, { file: f }));
  }
  for (const f of other.keys()) {
    if (!discoveredDb.has(f)) out.push(failure("manifest.stale-other-db-contract-suite", `${svc.id}: otherDbContractSuites lists ${f}, which is absent or no longer carries a DB marker`, { file: f }));
  }
  const ungated = new Set(discovered.ungated ?? []);
  for (const f of listed) {
    if (!existing.has(f)) out.push(failure("manifest.vanished-suite", `${svc.id}: required suite ${f} no longer exists`, { file: f }));
    else if (!discoveredDb.has(f)) out.push(failure("manifest.not-db-gated", `${svc.id}: required suite ${f} no longer carries any DB marker (${svc.dbMarkers.join(", ")})`, { file: f }));
    else if (ungated.has(f)) {
      out.push(failure("manifest.ungated-suite", `${svc.id}: required suite ${f} does not go through the strict gate (${(svc.strictGateMarkers ?? []).join(" / ")}) — without it the suite skips instead of failing when AIVO_REQUIRE_DB_CERTIFICATION=1 finds no database`, { file: f }));
    }
  }
  const gates = new Map((svc.nonDbSkipGates ?? []).map((g) => [g.file, g]));
  for (const f of discovered.skipOnly) {
    if (!gates.has(f)) out.push(failure("manifest.unexplained-skip-gate", `${svc.id}: ${f} can skip but carries no DB marker — gate it through the DB contract or record its non-DB gate in nonDbSkipGates`, { file: f }));
  }
  const skipOnly = new Set(discovered.skipOnly);
  for (const f of gates.keys()) {
    if (!skipOnly.has(f)) out.push(failure("manifest.stale-skip-gate", `${svc.id}: nonDbSkipGates lists ${f}, which is absent, DB-gated, or no longer skips`, { file: f }));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Postgres access (psql; credentials only ever via the child's environment)
// ---------------------------------------------------------------------------

export function pgTarget(url) {
  const u = new URL(url);
  if (!/^postgres(ql)?:$/.test(u.protocol)) throw new Error("not a postgres:// URL");
  return {
    host: u.hostname.replace(/^\[|\]$/g, ""),
    port: u.port || "5432",
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: decodeURIComponent(u.pathname.replace(/^\//, "")),
    sslmode: u.searchParams.get("sslmode") ?? undefined,
  };
}

function pgEnv(url) {
  const t = pgTarget(url);
  const env = {};
  for (const [k, v] of Object.entries(process.env)) if (!k.startsWith("PG")) env[k] = v;
  Object.assign(env, {
    PGHOST: t.host,
    PGPORT: t.port,
    PGUSER: t.user,
    PGDATABASE: t.database,
    PGCONNECT_TIMEOUT: "10",
    PGAPPNAME: "aivo-db-certification",
  });
  if (t.password) env.PGPASSWORD = t.password;
  if (t.sslmode) env.PGSSLMODE = t.sslmode;
  return env;
}

/**
 * Run SQL (stdin, never argv) and return rows as arrays of strings.
 * Errors are sanitized against the connection's own password.
 */
export function psql(url, sqlText) {
  let secret = null;
  try {
    const t = pgTarget(url);
    secret = secretFor(t.password, [t.user, t.database]);
  } catch {
    /* reported below */
  }
  const res = spawnSync("psql", ["-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-F", "\t"], {
    input: sqlText,
    env: pgEnv(url),
    encoding: "utf8",
    timeout: 60_000,
  });
  if (res.error) throw new Error(sanitize(`psql unavailable: ${res.error.message}`, [secret]));
  if (res.status !== 0) {
    const msg = (res.stderr || res.stdout || `psql exited ${res.status}`).trim().split("\n").find((l) => l.trim()) ?? "";
    throw new Error(sanitize(msg, [secret]));
  }
  return res.stdout.split("\n").filter((l) => l.length > 0).map((l) => l.split("\t"));
}

// ---------------------------------------------------------------------------
// schema revision + prerequisites
// ---------------------------------------------------------------------------

/**
 * The migration journal a service's database is built from (repo-relative,
 * posix). packages/db's by default; apps/web owns a SECOND journal and its
 * own database (manifest `schema.journal`).
 */
export function journalPathOf(svc) {
  return svc?.schema?.journal ?? toPosix(JOURNAL_PATH);
}

function migrateHint(svc) {
  return svc.schema?.migrate
    ? `node scripts/ci/db-certification.mjs migrate --service ${svc.id}`
    : "pnpm --filter @aivo/db run db:migrate";
}

export function loadJournal(repoRoot = REPO_ROOT, journalPath = JOURNAL_PATH) {
  const raw = fs.readFileSync(path.join(repoRoot, journalPath));
  const journal = JSON.parse(raw.toString("utf8"));
  const entries = [...journal.entries].sort((a, b) => a.when - b.when);
  return { entries, sha256: sha256(raw), latest: entries[entries.length - 1] };
}

const bool = (v) => v === "t" || v === "true" || v === true;

/** The npm package that owns each runner kind's CLI. */
const RUNNER_PACKAGE = { "node-test": "tsx", vitest: "vitest" };

/**
 * The version of the runner package that owns `cli` (vitest: node_modules/
 * vitest/vitest.mjs; tsx: node_modules/tsx/dist/cli.mjs), read from that
 * package's own package.json — or null when it is missing, unreadable, or
 * belongs to another package.
 */
export function readRunnerVersion(cli, runner) {
  const pkgDir = runner === "node-test" ? path.dirname(path.dirname(cli)) : path.dirname(cli);
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, "package.json"), "utf8"));
    return pkg.name === RUNNER_PACKAGE[runner] && /^\d+\.\d+\.\d+/.test(pkg.version ?? "") ? pkg.version : null;
  } catch {
    return null;
  }
}

/**
 * What the database's drizzle ledger says was applied, against the journal
 * it must equal. A database built from ANOTHER journal (the web app pointed
 * at the platform database, or the reverse) has a head this journal does not
 * know and is incomplete.
 */
export function readSchemaRevision(url, journal, q, journalPath) {
  const rows = q(url, "select count(*)::int, max(created_at)::text from drizzle.__drizzle_migrations;");
  const [count, maxWhen] = rows[0] ?? ["0", ""];
  const latestRow = q(url, "select created_at::text, hash from drizzle.__drizzle_migrations order by created_at desc limit 1;")[0] ?? [];
  const byWhen = new Map(journal.entries.map((e) => [String(e.when), e]));
  const latest = byWhen.get(String(latestRow[0] ?? maxWhen));
  return {
    journal: journalPath,
    latestMigration: latest?.tag ?? null,
    latestMigrationWhen: latestRow[0] ? Number(latestRow[0]) : null,
    latestMigrationHash: latestRow[1] ?? null,
    appliedCount: Number(count),
    journalCount: journal.entries.length,
    journalLatest: journal.latest.tag,
    journalSha256: journal.sha256,
    complete: Number(count) === journal.entries.length && latest?.tag === journal.latest.tag,
  };
}

/**
 * Everything the run needs, checked BEFORE a single suite executes.
 * `deps` = { env, psql, toolExists, fileExists, journal, repoRoot }, where
 * `journal` is a loaded journal or a function (svc) → the service's journal.
 */
export function collectPrerequisites(svc, deps) {
  const { env, toolExists, fileExists } = deps;
  const q = deps.psql;
  const failures = [];
  let journal = null;
  try {
    journal = typeof deps.journal === "function" ? deps.journal(svc) : deps.journal;
  } catch (err) {
    failures.push(failure("prereq.journal-unreadable", `${svc.id}: cannot read the migration journal ${journalPathOf(svc)}: ${sanitize(err.message)}`));
  }
  const result = { failures, database: null, schemaRevision: null, runtimeRole: null, tools: {}, runnerCli: null, runnerVersion: null, secrets: [] };

  const serviceDirAbs = path.join(deps.repoRoot, svc.dir);
  const cli = svc.runner === "node-test"
    ? path.join(serviceDirAbs, "node_modules", "tsx", "dist", "cli.mjs")
    : path.join(serviceDirAbs, "node_modules", "vitest", "vitest.mjs");
  result.runnerCli = cli;
  if (!fileExists(cli)) {
    failures.push(failure("prereq.runner-missing", `${svc.id}: ${svc.runner} CLI not installed (run pnpm install --frozen-lockfile)`));
  } else {
    // Each service resolves its OWN runner (iep-svc: vitest 4, apps/web:
    // vitest 2), and the flags it accepts differ by major — never guess them.
    result.runnerVersion = (deps.runnerVersion ?? readRunnerVersion)(cli, svc.runner);
    if (!result.runnerVersion) {
      failures.push(failure("prereq.runner-version-unknown", `${svc.id}: cannot read the version of the installed ${RUNNER_PACKAGE[svc.runner]} package that owns ${path.relative(deps.repoRoot, cli)}`));
    }
  }

  for (const tool of [...new Set(svc.suites.flatMap((s) => s.tools ?? []))].sort()) {
    const ok = toolExists(tool);
    result.tools[tool] = ok;
    if (!ok) {
      const users = svc.suites.filter((s) => (s.tools ?? []).includes(tool)).map((s) => s.file);
      failures.push(failure("prereq.tool-missing", `${svc.id}: required tool ${tool} is not on PATH (needed by ${users.join(", ")})`));
    }
  }

  const ownerUrl = env[svc.databaseEnv];
  let owner = null;
  if (!ownerUrl) {
    failures.push(failure("prereq.database-url-missing", `${svc.id}: ${svc.databaseEnv} is not set — the certification must run against this job's database`));
  } else {
    try {
      owner = pgTarget(ownerUrl);
      const s = secretFor(owner.password, [owner.user, owner.database, svc.runtimeRole?.role]);
      if (s) result.secrets.push(s);
    } catch (err) {
      failures.push(failure("prereq.database-url-invalid", `${svc.id}: ${svc.databaseEnv} is not a usable postgres URL (${err.message})`));
    }
  }

  let rt = null;
  const rtUrl = svc.runtimeRole ? env[svc.runtimeRole.env] : undefined;
  if (svc.runtimeRole) {
    if (!rtUrl) {
      failures.push(failure("prereq.runtime-url-missing", `${svc.id}: ${svc.runtimeRole.env} is not set — provision the disposable ${svc.runtimeRole.role} login first (provision-runtime-role)`));
    } else {
      try {
        rt = pgTarget(rtUrl);
        const s = secretFor(rt.password, [rt.user, rt.database, svc.runtimeRole.role]);
        if (s) result.secrets.push(s);
      } catch (err) {
        failures.push(failure("prereq.runtime-url-invalid", `${svc.id}: ${svc.runtimeRole.env} is not a usable postgres URL (${err.message})`));
      }
    }
  }

  if (owner && journal) {
    try {
      const [[db, user, superuser, version]] = q(ownerUrl, "select current_database(), current_user, (select rolsuper from pg_roles where rolname = current_user), current_setting('server_version');");
      result.database = { database: db, serverVersion: version, databaseEnv: svc.databaseEnv, ownerIsSuperuser: bool(superuser), ownerRole: user };
      result.schemaRevision = readSchemaRevision(ownerUrl, journal, q, journalPathOf(svc));
      if (!result.schemaRevision.complete) {
        const r = result.schemaRevision;
        failures.push(failure("prereq.schema-incomplete", `${svc.id}: database has ${r.appliedCount}/${r.journalCount} ${r.journal} migrations applied (latest ${r.latestMigration ?? "unknown"}, journal head ${r.journalLatest}) — apply the complete journal (${migrateHint(svc)})`));
      }
    } catch (err) {
      failures.push(failure("prereq.database-unreachable", `${svc.id}: cannot query ${svc.databaseEnv} or its migration journal: ${sanitize(err.message, result.secrets)}`));
    }
  }

  if (rt && owner && svc.runtimeRole) {
    const role = svc.runtimeRole.role;
    const sameTarget = rt.host === owner.host && rt.port === owner.port && rt.database === owner.database;
    const rr = { env: svc.runtimeRole.env, expectedRole: role, usedBySuites: svc.runtimeRole.usedBySuites, sameTarget };
    result.runtimeRole = rr;
    if (!sameTarget) failures.push(failure("prereq.runtime-target-mismatch", `${svc.id}: ${svc.runtimeRole.env} does not point at the same server/database as ${svc.databaseEnv}`));
    try {
      const [[user, db, superuser, bypass]] = q(rtUrl, "select current_user, current_database(), r.rolsuper, r.rolbypassrls from pg_roles r where r.rolname = current_user;");
      const tables = svc.runtimeRole.probeTables;
      const rows = q(rtUrl, `select c.relname, pg_get_userbyid(c.relowner), c.relrowsecurity, c.relforcerowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname in (${tables.map((t) => `'${t}'`).join(", ")}) order by 1;`);
      Object.assign(rr, {
        currentUser: user,
        rolsuper: bool(superuser),
        rolbypassrls: bool(bypass),
        tables: Object.fromEntries(rows.map(([t, o, rls, force]) => [t, { ownedByRuntimeRole: o === user, rlsEnabled: bool(rls), rlsForced: bool(force) }])),
      });
      if (result.database && db !== result.database.database) failures.push(failure("prereq.runtime-target-mismatch", `${svc.id}: runtime connection reached a different database`));
      if (user !== role) failures.push(failure("prereq.runtime-role-mismatch", `${svc.id}: runtime connection is ${user}, not the production-equivalent ${role} role`));
      if (bool(superuser)) failures.push(failure("prereq.runtime-role-superuser", `${svc.id}: runtime role ${user} is a superuser — RLS would not be enforced`));
      if (bool(bypass)) failures.push(failure("prereq.runtime-role-bypassrls", `${svc.id}: runtime role ${user} has BYPASSRLS — RLS would not be enforced`));
      for (const t of tables) {
        const info = rr.tables[t];
        if (!info) failures.push(failure("prereq.rls-probe-table-missing", `${svc.id}: probe table ${t} does not exist`));
        else {
          if (info.ownedByRuntimeRole) failures.push(failure("prereq.runtime-role-owns-table", `${svc.id}: runtime role ${user} owns ${t} — RLS without FORCE does not bind the owner`));
          if (!info.rlsEnabled) failures.push(failure("prereq.rls-disabled", `${svc.id}: row level security is not enabled on ${t}`));
        }
      }
    } catch (err) {
      failures.push(failure("prereq.runtime-unreachable", `${svc.id}: cannot log in as the runtime role via ${svc.runtimeRole.env}: ${sanitize(err.message, result.secrets)}`));
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// subject (what exactly was tested)
// ---------------------------------------------------------------------------

export function collectSubject(env, git) {
  const failures = [];
  let sha = null;
  let trackedTreeClean = null;
  try {
    sha = git(["rev-parse", "HEAD"]).trim();
    trackedTreeClean = git(["status", "--porcelain", "--untracked-files=no"]).trim() === "";
  } catch (err) {
    failures.push(failure("subject.git-unavailable", `cannot resolve the tested commit: ${sanitize(err.message)}`));
  }
  if (sha && env.GITHUB_SHA && env.GITHUB_SHA !== sha) {
    failures.push(failure("subject.sha-mismatch", `checked-out HEAD ${sha} is not GITHUB_SHA ${env.GITHUB_SHA}`));
  }
  if (trackedTreeClean === false) {
    failures.push(failure("subject.tracked-changes", "tracked files differ from the tested commit — the attestation could not name what ran"));
  }
  return {
    failures,
    subject: {
      repository: env.GITHUB_REPOSITORY ?? null,
      sha,
      ref: env.GITHUB_REF ?? null,
      eventName: env.GITHUB_EVENT_NAME ?? null,
      prHeadSha: env.AIVO_PR_HEAD_SHA || null,
      workflow: env.GITHUB_WORKFLOW ?? null,
      job: env.GITHUB_JOB ?? null,
      runId: env.GITHUB_RUN_ID ?? null,
      runAttempt: env.GITHUB_RUN_ATTEMPT ?? null,
      trackedTreeClean,
    },
  };
}

function gitIn(repoRoot) {
  return (args) => {
    const r = spawnSync("git", args, { cwd: repoRoot, encoding: "utf8" });
    if (r.status !== 0) throw new Error((r.stderr || `git ${args[0]} failed`).trim());
    return r.stdout;
  };
}

// ---------------------------------------------------------------------------
// reporter parsing
// ---------------------------------------------------------------------------

function outcomeOf(ev) {
  if (ev.todo !== undefined) return "todo";
  if (ev.skip !== undefined) return "skipped";
  return ev.event === "fail" ? "failed" : "passed";
}

function errorOf(ev) {
  if (!ev.error) return undefined;
  return { name: ev.error.name, code: ev.error.code, failureType: ev.error.failureType, message: ev.error.message };
}

/**
 * node:test NDJSON (db-certification-node-reporter.mjs) → per-case results.
 * node reports children BEFORE their parent, at nesting+1; containers
 * (describe blocks, tests with subtests) are folded into case names.
 */
export function parseNodeTestReport(text, serviceDirAbs) {
  const byFile = new Map(); // file -> Map<nesting, node[]>
  const summary = {};
  const parseErrors = [];
  const lines = text.split("\n").filter((l) => l.trim());
  lines.forEach((line, i) => {
    let ev;
    try {
      ev = JSON.parse(line);
    } catch {
      parseErrors.push(`line ${i + 1} is not JSON`);
      return;
    }
    if (ev.event === "summary") {
      summary[ev.key] = ev.value;
      return;
    }
    if (ev.event !== "pass" && ev.event !== "fail") return;
    const fileAbs = ev.file ?? "<unknown>";
    if (!byFile.has(fileAbs)) byFile.set(fileAbs, new Map());
    const levels = byFile.get(fileAbs);
    const n = Number.isInteger(ev.nesting) ? ev.nesting : 0;
    const children = levels.get(n + 1) ?? [];
    levels.set(n + 1, []);
    if (!levels.has(n)) levels.set(n, []);
    levels.get(n).push({ ...ev, children });
  });

  const cases = [];
  const fileFailures = [];
  for (const [fileAbs, levels] of byFile) {
    const rel = fileAbs === "<unknown>" ? fileAbs : toPosix(path.relative(serviceDirAbs, fileAbs));
    const roots = [];
    for (const [, nodes] of [...levels.entries()].sort((a, b) => a[0] - b[0])) roots.push(...nodes); // orphans kept
    // node names a file's own wrapper by the path it was given on the command
    // line (`test/x.test.ts`), or by its basename when run from its directory.
    const posixAbs = toPosix(fileAbs);
    const isFileName = (name) => typeof name === "string" && (name === path.basename(fileAbs) || posixAbs.endsWith(`/${toPosix(name)}`));
    const visit = (node, ancestors) => {
      const isWrapper = ancestors.length === 0 && node.nesting === 0 && isFileName(node.name);
      const names = isWrapper ? ancestors : [...ancestors, node.name];
      if (node.children.length > 0) {
        for (const c of node.children) visit(c, names);
        // A container whose OWN body/hook failed (not merely a failing child).
        if (node.event === "fail" && node.error?.failureType !== "subtestsFailed") {
          cases.push({ file: rel, name: `${names.join(" > ") || rel} [hook/body]`, outcome: "failed", durationMs: node.durationMs, error: errorOf(node) });
        }
        return;
      }
      if (isWrapper) {
        // The file itself, with no subtests: it failed to load or run.
        if (node.event === "fail") fileFailures.push({ file: rel, error: errorOf(node) });
        return;
      }
      if (node.type === "suite" && node.event === "pass" && outcomeOf(node) === "passed") return; // empty describe
      cases.push({ file: rel, name: names.join(" > "), outcome: outcomeOf(node), durationMs: node.durationMs, error: node.event === "fail" ? errorOf(node) : undefined });
    };
    for (const r of roots) visit(r, []);
  }
  return { cases, fileFailures, summary, parseErrors };
}

/** vitest `--reporter=json` → per-case results. */
export function parseVitestReport(report, serviceDirAbs) {
  const cases = [];
  const fileFailures = [];
  const parseErrors = [];
  if (!report || !Array.isArray(report.testResults)) {
    parseErrors.push("vitest report has no testResults");
    return { cases, fileFailures, summary: {}, parseErrors };
  }
  const map = { passed: "passed", failed: "failed", skipped: "skipped", pending: "skipped", disabled: "skipped", todo: "todo" };
  for (const tr of report.testResults) {
    const rel = toPosix(path.relative(serviceDirAbs, tr.name));
    const results = tr.assertionResults ?? [];
    for (const a of results) {
      const outcome = map[a.status] ?? "failed";
      const msg = Array.isArray(a.failureMessages) && a.failureMessages.length ? a.failureMessages[0] : undefined;
      cases.push({
        file: rel,
        name: [...(a.ancestorTitles ?? []), a.title].join(" > "),
        outcome,
        durationMs: typeof a.duration === "number" ? Math.round(a.duration) : undefined,
        error: outcome === "failed" ? { message: msg } : undefined,
      });
    }
    if (tr.status === "failed" && !results.some((a) => a.status === "failed")) {
      // Load error, or a beforeAll/afterAll failure outside any case.
      fileFailures.push({ file: rel, error: { message: tr.message } });
    }
  }
  const summary = {
    tests: report.numTotalTests,
    pass: report.numPassedTests,
    fail: report.numFailedTests,
    skipped: report.numPendingTests,
    todo: report.numTodoTests,
  };
  return { cases, fileFailures, summary, parseErrors };
}

// ---------------------------------------------------------------------------
// evaluation
// ---------------------------------------------------------------------------

export function caseId(file, name) {
  return sha256(`${file}\u0000${name}`).slice(0, 16);
}

/**
 * The verdict for one service. `run` = { started, exitCode, timedOut,
 * reportMissing } ; `parsed` = parse*Report output (null when nothing ran).
 */
export function evaluateService(svc, { drift = [], prereqFailures = [], subjectFailures = [], run = null, parsed = null, secrets = [] }) {
  const failures = [...subjectFailures, ...drift, ...prereqFailures];
  const byFile = new Map();
  for (const c of parsed?.cases ?? []) {
    if (!byFile.has(c.file)) byFile.set(c.file, []);
    byFile.get(c.file).push(c);
  }
  const fileFailures = new Map((parsed?.fileFailures ?? []).map((f) => [f.file, f]));

  if (!run || !run.started) {
    failures.push(failure("run.not-started", `${svc.id}: suites were not executed (prerequisites failed)`));
  } else {
    if (run.timedOut) failures.push(failure("run.timeout", `${svc.id}: the suite run exceeded ${svc.timeoutMinutes} minutes and its whole process tree was killed`));
    if (run.processTreeReaped === false) {
      failures.push(failure("run.process-tree-survived", `${svc.id}: processes from the suite run were still alive after SIGTERM + SIGKILL of its process group — they could keep writing to the database the post-run checks read`));
    }
    if (run.reportMissing) failures.push(failure("run.report-missing", `${svc.id}: the ${svc.runner} run produced no machine-readable report`));
    for (const e of parsed?.parseErrors ?? []) failures.push(failure("run.report-unparseable", `${svc.id}: ${e}`));
  }

  const suites = [];
  const totals = { suites: svc.suites.length, cases: 0, executed: 0, passed: 0, failed: 0, skipped: 0, todo: 0 };
  const listed = new Set(svc.suites.map((s) => s.file));
  for (const suite of svc.suites) {
    const cases = byFile.get(suite.file) ?? [];
    const counts = { cases: cases.length, passed: 0, failed: 0, skipped: 0, todo: 0 };
    for (const c of cases) counts[c.outcome]++;
    const executed = counts.passed + counts.failed;
    const ff = fileFailures.get(suite.file);
    if (run?.started) {
      if (ff) failures.push(failure("suite.load-failed", `${svc.id}: ${suite.file} failed outside any case: ${sanitize(ff.error?.message, secrets) ?? "no message"}`, { file: suite.file }));
      if (cases.length === 0 && !ff) failures.push(failure("suite.missing", `${svc.id}: required suite ${suite.file} produced no results (filtered out, not collected, or never ran)`, { file: suite.file }));
      else if (executed === 0 && cases.length > 0) failures.push(failure("suite.zero-executed", `${svc.id}: required suite ${suite.file} executed zero cases`, { file: suite.file }));
      if (executed < suite.minCases && cases.length > 0) failures.push(failure("suite.below-floor", `${svc.id}: ${suite.file} executed ${executed} case(s), below its manifest floor of ${suite.minCases}`, { file: suite.file }));
    }
    for (const c of cases) {
      if (c.outcome === "skipped") failures.push(failure("case.skipped", `${svc.id}: required case skipped — ${suite.file} :: ${sanitize(c.name, secrets)}`, { file: suite.file }));
      if (c.outcome === "todo") failures.push(failure("case.todo", `${svc.id}: required case is todo — ${suite.file} :: ${sanitize(c.name, secrets)}`, { file: suite.file }));
      if (c.outcome === "failed") failures.push(failure("case.failed", `${svc.id}: ${suite.file} :: ${sanitize(c.name, secrets)} — ${sanitize(c.error?.message, secrets) ?? "failed"}`, { file: suite.file }));
    }
    totals.cases += counts.cases;
    totals.executed += executed;
    totals.passed += counts.passed;
    totals.failed += counts.failed;
    totals.skipped += counts.skipped;
    totals.todo += counts.todo;
    suites.push({
      file: suite.file,
      minCases: suite.minCases,
      tools: suite.tools ?? [],
      verdict: run?.started && !ff && executed >= suite.minCases && counts.failed + counts.skipped + counts.todo === 0 ? "PASS" : "FAIL",
      counts: { ...counts, executed },
      cases: cases.map((c) => ({
        id: caseId(suite.file, c.name),
        name: sanitize(c.name, secrets),
        outcome: c.outcome,
        durationMs: c.durationMs,
        ...(c.outcome === "failed" ? { error: { name: sanitize(c.error?.name, secrets), code: sanitize(c.error?.code, secrets), message: sanitize(c.error?.message, secrets) } } : {}),
      })),
    });
  }

  // Anything the runner executed that the manifest does not list.
  const unexpected = [...new Set([...byFile.keys(), ...fileFailures.keys()])].filter((f) => !listed.has(f)).sort();
  for (const f of unexpected) {
    if (fileFailures.has(f)) failures.push(failure("run.unexpected-file-failed", `${svc.id}: non-manifest file ${f} failed outside any case: ${sanitize(fileFailures.get(f).error?.message, secrets) ?? "no message"}`, { file: f }));
    if (!byFile.has(f)) continue;
    for (const c of byFile.get(f)) {
      if (c.outcome !== "passed") failures.push(failure(`case.${c.outcome}`, `${svc.id}: non-manifest file ${f} :: ${sanitize(c.name, secrets)} — ${c.outcome}`, { file: f }));
    }
  }
  if (run?.started && totals.executed === 0) failures.push(failure("run.zero-executed", `${svc.id}: zero required cases executed`));
  if (run?.started && !run.timedOut && run.exitCode !== 0 && !failures.some((f) => /^(case|suite)\.|^run\.unexpected-file-failed$/.test(f.code))) {
    failures.push(failure("run.nonzero-exit", `${svc.id}: the ${svc.runner} run exited ${run.exitCode} although no case failed (unhandled error outside a test?)`));
  }

  const acceptance = Object.entries(svc.acceptance ?? {}).map(([name, files]) => {
    const rows = suites.filter((s) => files.includes(s.file));
    const executed = rows.reduce((n, s) => n + s.counts.executed, 0);
    return { name, suites: files, executedCases: executed, verdict: rows.length === files.length && executed > 0 && rows.every((s) => s.verdict === "PASS") ? "PASS" : "FAIL" };
  });
  for (const a of acceptance) {
    if (a.verdict !== "PASS") failures.push(failure("acceptance.failed", `${svc.id}: acceptance group ${a.name} is not certified (${a.executedCases} executed case(s))`));
  }
  return { failures, suites, totals, acceptance, unexpectedFiles: unexpected };
}

// ---------------------------------------------------------------------------
// post-run RLS probe on the runtime role
// ---------------------------------------------------------------------------

/**
 * After the suites populated the database: the runtime role must see ZERO
 * rows without a tenant context, and EXACTLY one tenant's rows with it.
 */
export function runRlsProbe(svc, ownerUrl, runtimeUrl, q, secrets = []) {
  const probes = [];
  const failures = [];
  for (const t of svc.runtimeRole.probeTables) {
    const p = { table: t };
    probes.push(p);
    try {
      p.ownerRows = Number(q(ownerUrl, `select count(*)::int from public.${t};`)[0][0]);
      p.tenants = Number(q(ownerUrl, `select count(distinct tenant_id)::int from public.${t};`)[0][0]);
      // NULL-tenant rows (platform staff in `users`) are invisible under any tenant context by design.
      const top = q(ownerUrl, `select tenant_id::text, count(*)::int from public.${t} where tenant_id is not null group by 1 order by 2 desc, 1 limit 1;`)[0];
      p.runtimeRowsWithoutTenant = Number(q(runtimeUrl, `select count(*)::int from public.${t};`)[0][0]);
      if (p.ownerRows === 0 || !top) {
        failures.push(failure("rls-probe.vacuous", `${svc.id}: ${t} holds no rows after the run — the deny/allow probe would prove nothing`));
        continue;
      }
      if (!UUID_RE.test(top[0])) throw new Error(`unexpected tenant id shape in ${t}`);
      p.ownerRowsInProbeTenant = Number(top[1]);
      const scoped = q(runtimeUrl, `begin;\nset local app.tenant_id = '${top[0]}';\nselect count(*)::int from public.${t};\ncommit;`);
      p.runtimeRowsInProbeTenant = Number(scoped[scoped.length - 1][0]);
      if (p.runtimeRowsWithoutTenant !== 0) failures.push(failure("rls-probe.leak-without-tenant", `${svc.id}: runtime role reads ${p.runtimeRowsWithoutTenant} ${t} row(s) with no tenant context`));
      if (p.runtimeRowsInProbeTenant !== p.ownerRowsInProbeTenant) failures.push(failure("rls-probe.scoped-read-mismatch", `${svc.id}: runtime role reads ${p.runtimeRowsInProbeTenant} ${t} row(s) in one tenant's context; the owner counts ${p.ownerRowsInProbeTenant}`));
      if (p.tenants >= 2 && p.runtimeRowsInProbeTenant >= p.ownerRows) failures.push(failure("rls-probe.cross-tenant", `${svc.id}: a single tenant context exposes every ${t} row across ${p.tenants} tenants`));
    } catch (err) {
      failures.push(failure("rls-probe.error", `${svc.id}: RLS probe on ${t} failed: ${sanitize(err.message, secrets)}`));
    }
  }
  return { probes, failures };
}

// ---------------------------------------------------------------------------
// tenant isolation proof on the runtime role (SEC-3)
// ---------------------------------------------------------------------------

export const RLS_ISOLATION_SCHEMA = "aivo.rls-runtime-role-slices/v1";
/** The committed slice list the certification legs prove (manifest runtimeRole.isolation). */
export const DEFAULT_ISOLATION_SPEC = path.join("packages", "db", "rls", "runtime-role-slices.json");
const PLACEHOLDER_RE = /\{\{([a-z_]+)\}\}/g;
/** The dollar-quote tag of the probe's DO block; fixture SQL may not contain it. */
const PROBE_TAG = "$aivo_rls_isolation$";
const PROBE_ACCEPTED = "aivo_rls_probe_accepted";
const RESULT_SETTING = "aivo.rls_isolation_result";
const DML = ["SELECT", "INSERT", "UPDATE", "DELETE"];
/** TRUNCATE bypasses row security outright; REFERENCES and TRIGGER are not DML. */
const NOT_DML = ["TRUNCATE", "REFERENCES", "TRIGGER"];

/** Validate a parsed isolation spec; returns a list of problems (empty = valid). */
export function validateIsolationSpec(spec) {
  const problems = [];
  if (!spec || typeof spec !== "object") return ["isolation spec is not an object"];
  if (spec.schema !== RLS_ISOLATION_SCHEMA) problems.push(`schema must be ${RLS_ISOLATION_SCHEMA}`);
  if (typeof spec.role !== "string" || !IDENT_RE.test(spec.role)) problems.push("role must be a plain role name");
  if (spec.tenantSetting !== "app.tenant_id") problems.push("tenantSetting must be app.tenant_id (the setting withTenantContext sets)");
  const ids = spec.fixture?.ids;
  if (!Array.isArray(ids) || !ids.includes("tenant") || !ids.every((i) => IDENT_RE.test(i))) problems.push("fixture.ids must list plain names, tenant among them");
  const known = new Set([...(Array.isArray(ids) ? ids : []), "row", "label", "email"]);
  const checkSql = (where, text) => {
    if (typeof text !== "string" || !/^\s*INSERT\s+INTO\s/i.test(text)) return problems.push(`${where} must be one INSERT statement`);
    if (text.includes("$") || text.includes(";")) problems.push(`${where} must not contain $ or ; (it is embedded in the probe's DO block)`);
    for (const [, name] of text.matchAll(PLACEHOLDER_RE)) if (!known.has(name)) problems.push(`${where} uses unknown placeholder {{${name}}}`);
  };
  if (!Array.isArray(spec.fixture?.setup)) problems.push("fixture.setup must be a list of INSERT statements");
  else {
    spec.fixture.setup.forEach((s, i) => {
      checkSql(`fixture.setup[${i}]`, s);
      if (typeof s === "string" && s.includes("{{row}}")) problems.push(`fixture.setup[${i}] cannot use {{row}} (it is per probe row)`);
    });
  }
  if (!Array.isArray(spec.tables) || spec.tables.length === 0) return [...problems, "tables must be a non-empty list"];
  const seen = new Set();
  for (const t of spec.tables) {
    const where = `table ${t?.table ?? "?"}`;
    if (!t || typeof t.table !== "string" || !IDENT_RE.test(t.table)) { problems.push("table entry without a plain table name"); continue; }
    if (seen.has(t.table)) problems.push(`${where}: listed twice`);
    seen.add(t.table);
    if (!Number.isInteger(t.slice) || t.slice < 1) problems.push(`${where}: slice must be a positive integer`);
    if (typeof t.force !== "boolean") problems.push(`${where}: force must be boolean (the expected relforcerowsecurity)`);
    if (t.key !== undefined && (!IDENT_RE.test(t.key?.column ?? "") || !known.has(t.key?.value))) problems.push(`${where}: key needs a plain column and a known placeholder value`);
    checkSql(`${where}: insert`, t.insert);
  }
  return problems;
}

export function loadIsolationSpec(file, repoRoot = REPO_ROOT) {
  const abs = path.isAbsolute(file) ? file : path.join(repoRoot, file);
  const raw = fs.readFileSync(abs);
  const spec = JSON.parse(raw.toString("utf8"));
  const problems = validateIsolationSpec(spec);
  if (problems.length) throw new Error(`invalid isolation spec ${toPosix(path.relative(repoRoot, abs))}: ${problems.join("; ")}`);
  return { spec, sha256: sha256(raw), path: toPosix(path.relative(repoRoot, abs)) };
}

/** Fresh fixture identities: every id a new v4 UUID, so a run never collides with existing rows. */
export function isolationIdentities(spec, uuid = crypto.randomUUID) {
  const mk = (tag) => {
    const suffix = uuid().slice(0, 8);
    const ids = Object.fromEntries(spec.fixture.ids.map((n) => [n, uuid()]));
    return { ...ids, label: `rls-isolation-${tag}-${suffix}`, email: `rls-isolation-${tag}-${suffix}@rls-isolation.invalid` };
  };
  const A = mk("a");
  const B = mk("b");
  const rows = {};
  for (const t of spec.tables) rows[t.table] = { A: uuid(), B: uuid(), attempt: uuid() };
  return { A, B, rows };
}

const sqlLiteral = (v) => {
  const s = String(v);
  if (!/^[A-Za-z0-9@._-]+$/.test(s)) throw new Error(`refusing to inline fixture value ${JSON.stringify(s)}`);
  return `'${s}'`;
};
const fill = (text, values) => text.replace(PLACEHOLDER_RE, (_, name) => {
  if (!(name in values)) throw new Error(`no value for placeholder {{${name}}}`);
  return sqlLiteral(values[name]);
});
const keyOf = (t) => t.key ?? { column: "id", value: "row" };

/** Catalog facts for every listed table, as seen by any login on the database. */
export function buildIsolationCatalogSql(spec) {
  const role = sqlLiteral(spec.role);
  const privs = [...DML, ...NOT_DML].map((p) => `has_table_privilege(${role}, c.oid, '${p}')`).join(", ");
  return (
    `-- aivo:rls-isolation:catalog\n` +
    `select c.relname, c.relrowsecurity, c.relforcerowsecurity, pg_get_userbyid(c.relowner) = ${role}, ${privs}, ` +
    `(select count(*)::int from pg_policy p where p.polrelid = c.oid) ` +
    `from pg_class c join pg_namespace n on n.oid = c.relnamespace ` +
    `where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relname in (${spec.tables.map((t) => sqlLiteral(t.table)).join(", ")}) order by 1;`
  );
}

/**
 * One transaction, always rolled back: SET LOCAL ROLE to the runtime role
 * (a no-op when the login IS that role), seed one row per table for tenant B
 * and tenant A under their own contexts, then — in tenant A's context — read,
 * insert, re-tenant, update and delete across the boundary, and finally read
 * with the context cleared. Every write attempt that the database accepts is
 * undone at once (so later probes see the seeded rows), and every refusal is
 * recorded by SQLSTATE. The verdict is computed by evaluateIsolation().
 */
export function buildIsolationProbeSql(spec, identities, tables = spec.tables) {
  const { A, B, rows } = identities;
  const lines = [];
  const at = (s) => lines.push(s);
  const setTenant = (v) => at(`  PERFORM set_config('${spec.tenantSetting}', ${v === "" ? "''" : sqlLiteral(v)}, true);`);
  const put = (table, field, expr) => at(`  res := jsonb_set(res, '{tables,${table},${field}}', to_jsonb(${expr}), true);`);
  // A write that the database ACCEPTS is undone at once and recorded as accepted:<rows>.
  const attempt = (table, field, stmt) => {
    at(`  BEGIN`);
    at(`    ${stmt};`);
    at(`    GET DIAGNOSTICS n = ROW_COUNT;`);
    at(`    RAISE EXCEPTION '${PROBE_ACCEPTED}:%', n;`);
    at(`  EXCEPTION WHEN OTHERS THEN`);
    at(`    st := CASE WHEN SQLERRM LIKE '${PROBE_ACCEPTED}:%' THEN 'accepted:' || split_part(SQLERRM, ':', 2) ELSE SQLSTATE END;`);
    put(table, field, "st");
    at(`  END;`);
  };
  const valuesFor = (who, row) => ({ ...who, row });
  at(`-- aivo:rls-isolation:probe`);
  at(`BEGIN;`);
  at(`SET LOCAL ROLE ${spec.role};`);
  at(`SET LOCAL row_security = on;`);
  at(`DO ${PROBE_TAG}`);
  at(`DECLARE res jsonb := '{"tables":{}}'::jsonb; n bigint; st text;`);
  at(`BEGIN`);
  at(`  res := res || jsonb_build_object('sessionUser', session_user::text, 'currentUser', current_user::text,`);
  at(`    'rolsuper', (SELECT rolsuper FROM pg_roles WHERE rolname = current_user), 'rolbypassrls', (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user),`);
  at(`    'rowSecurity', current_setting('row_security'));`);
  at(`  PERFORM set_config('app.user_id', '', true);`);
  for (const t of tables) at(`  res := jsonb_set(res, '{tables,${t.table}}', '{}'::jsonb, true);`);
  for (const [tag, who] of [["B", B], ["A", A]]) {
    setTenant(who.tenant);
    for (const s of spec.fixture.setup) at(`  ${fill(s, valuesFor(who, null))};`);
    for (const t of tables) {
      at(`  BEGIN`);
      at(`    ${fill(t.insert, valuesFor(who, rows[t.table][tag]))};`);
      put(t.table, `seed${tag}`, "'ok'::text");
      at(`  EXCEPTION WHEN OTHERS THEN`);
      put(t.table, `seed${tag}`, "SQLSTATE || ': ' || SQLERRM");
      at(`  END;`);
    }
  }
  // tenant A's context: B must be out of reach
  setTenant(A.tenant);
  for (const t of tables) {
    const k = keyOf(t);
    const keyFor = (tag) => sqlLiteral(k.value === "row" ? rows[t.table][tag] : (tag === "A" ? A : B)[k.value]);
    at(`  BEGIN`);
    at(`    SELECT count(*) INTO n FROM ${t.table} WHERE ${k.column} = ${keyFor("A")};`);
    put(t.table, "ownRowVisible", "n");
    at(`    SELECT count(*) INTO n FROM ${t.table} WHERE ${k.column} = ${keyFor("B")};`);
    put(t.table, "otherRowVisible", "n");
    at(`    SELECT count(*) INTO n FROM ${t.table} WHERE tenant_id = ${sqlLiteral(B.tenant)};`);
    put(t.table, "otherTenantRows", "n");
    at(`  EXCEPTION WHEN OTHERS THEN`);
    put(t.table, "readError", "SQLSTATE");
    at(`  END;`);
    attempt(t.table, "insertOther", fill(t.insert, valuesFor(B, rows[t.table].attempt)));
    attempt(t.table, "updateToOther", `UPDATE ${t.table} SET tenant_id = ${sqlLiteral(B.tenant)} WHERE ${k.column} = ${keyFor("A")}`);
    attempt(t.table, "updateOther", `UPDATE ${t.table} SET tenant_id = tenant_id WHERE ${k.column} = ${keyFor("B")}`);
    attempt(t.table, "deleteOther", `DELETE FROM ${t.table} WHERE ${k.column} = ${keyFor("B")}`);
  }
  // no tenant: nothing at all
  setTenant("");
  for (const t of tables) {
    at(`  BEGIN`);
    at(`    SELECT count(*) INTO n FROM ${t.table};`);
    put(t.table, "rowsWithoutTenant", "n");
    at(`  EXCEPTION WHEN OTHERS THEN`);
    put(t.table, "readError", "SQLSTATE");
    at(`  END;`);
  }
  at(`  PERFORM set_config('${RESULT_SETTING}', res::text, true);`);
  at(`END ${PROBE_TAG};`);
  at(`SELECT current_setting('${RESULT_SETTING}', true);`);
  at(`ROLLBACK;`);
  return `${lines.join("\n")}\n`;
}

const RLS_REFUSED = "42501";

/** Catalog rows + probe result → per-table facts and failures. */
export function evaluateIsolation(spec, catalogRows, result, { id = "rls-isolation", secrets = [] } = {}) {
  const failures = [];
  const fail = (code, message, extra) => failures.push(failure(`rls-isolation.${code}`, `${id}: ${message}`, extra));
  const catalog = new Map(catalogRows.map(([name, rls, force, ownedByRole, ...rest]) => {
    const privileges = Object.fromEntries([...DML, ...NOT_DML].map((p, i) => [p, bool(rest[i])]));
    return [name, { rlsEnabled: bool(rls), rlsForced: bool(force), ownedByRuntimeRole: bool(ownedByRole), privileges, policies: Number(rest[DML.length + NOT_DML.length]) }];
  }));
  const role = {
    sessionUser: result?.sessionUser ?? null,
    currentUser: result?.currentUser ?? null,
    rolsuper: result?.rolsuper ?? null,
    rolbypassrls: result?.rolbypassrls ?? null,
    rowSecurity: result?.rowSecurity ?? null,
  };
  role.mode = result ? (role.sessionUser === spec.role ? "login" : "set-role") : null;
  if (result) {
    if (role.currentUser !== spec.role) fail("role-mismatch", `the probe ran as ${role.currentUser}, not ${spec.role}`);
    if (role.rolsuper !== false) fail("role-superuser", `${spec.role} is a superuser — row security would not apply`);
    if (role.rolbypassrls !== false) fail("role-bypassrls", `${spec.role} has BYPASSRLS — row security would not apply`);
    if (role.rowSecurity !== "on") fail("row-security-off", `row_security is ${role.rowSecurity} in the probe session`);
  }
  const tables = [];
  for (const t of spec.tables) {
    const c = catalog.get(t.table);
    const r = result?.tables?.[t.table] ?? null;
    const row = { table: t.table, slice: t.slice, expectedForce: t.force, catalog: c ?? null, probe: r };
    tables.push(row);
    if (!c) {
      fail("table-missing", `${t.table} does not exist`, { table: t.table });
      continue;
    }
    if (!c.rlsEnabled) fail("rls-disabled", `row level security is not enabled on ${t.table}`, { table: t.table });
    if (c.rlsForced !== t.force) fail("force-mismatch", `${t.table} has FORCE ROW LEVEL SECURITY ${c.rlsForced ? "on" : "off"}; the slice plan expects ${t.force ? "on" : "off"}`, { table: t.table });
    if (c.ownedByRuntimeRole) fail("runtime-owns-table", `${spec.role} owns ${t.table} — row security without FORCE does not bind its owner`, { table: t.table });
    const missing = DML.filter((p) => !c.privileges[p]);
    const extra = NOT_DML.filter((p) => c.privileges[p]);
    if (missing.length) fail("privileges-missing", `${spec.role} lacks ${missing.join(", ")} on ${t.table}`, { table: t.table });
    if (extra.length) fail("privileges-not-dml", `${spec.role} holds ${extra.join(", ")} on ${t.table} (DML only; TRUNCATE bypasses row security)`, { table: t.table });
    if (!result) continue;
    if (!r) {
      fail("probe-missing", `the probe returned nothing for ${t.table}`, { table: t.table });
      continue;
    }
    if (r.readError) fail("probe-error", `reading ${t.table} as ${spec.role} failed (SQLSTATE ${sanitize(r.readError, secrets)})`, { table: t.table });
    for (const tag of ["A", "B"]) {
      if (r[`seed${tag}`] !== "ok") fail("seed-refused", `${spec.role} could not write tenant ${tag}'s own ${t.table} row in tenant ${tag}'s context (${sanitize(r[`seed${tag}`] ?? "no result", secrets)}) — the isolation proof would be vacuous`, { table: t.table });
    }
    if (r.ownRowVisible !== 1) fail("vacuous", `tenant A's own ${t.table} row is not visible in tenant A's context (${r.ownRowVisible ?? "unread"} row(s))`, { table: t.table });
    if (r.otherRowVisible !== 0 || r.otherTenantRows !== 0) fail("cross-tenant-read", `tenant A's context reads tenant B's ${t.table} rows (${r.otherRowVisible ?? "?"} seeded, ${r.otherTenantRows ?? "?"} in all)`, { table: t.table });
    if (r.insertOther !== RLS_REFUSED) fail("cross-tenant-insert", `an INSERT carrying tenant B's id into ${t.table} in tenant A's context was ${String(r.insertOther).startsWith("accepted") ? "accepted" : `refused with SQLSTATE ${r.insertOther}, not by row security (${RLS_REFUSED})`}`, { table: t.table });
    if (r.updateToOther !== RLS_REFUSED) fail("cross-tenant-update", `moving tenant A's ${t.table} row to tenant B was ${String(r.updateToOther).startsWith("accepted") ? `accepted (${String(r.updateToOther).split(":")[1]} row(s))` : `refused with SQLSTATE ${r.updateToOther}, not by row security (${RLS_REFUSED})`}`, { table: t.table });
    for (const op of ["updateOther", "deleteOther"]) {
      if (r[op] !== "accepted:0") fail("cross-tenant-write", `${op === "updateOther" ? "UPDATE" : "DELETE"} of tenant B's ${t.table} row in tenant A's context ${String(r[op]).startsWith("accepted") ? `reached ${String(r[op]).split(":")[1]} row(s)` : `failed with SQLSTATE ${r[op]} instead of reaching no row`}`, { table: t.table });
    }
    if (r.rowsWithoutTenant !== 0) fail("leak-without-tenant", `${spec.role} reads ${r.rowsWithoutTenant ?? "?"} ${t.table} row(s) with no tenant set`, { table: t.table });
  }
  return { role, tables, failures };
}

/**
 * The SEC-3 isolation proof for one database: connects with `url` (the
 * runtime login, or — when none can be created — any login allowed to SET
 * ROLE to the runtime role), never commits, and returns
 * { spec, mode, sessionUser, currentUser, tables, failures }.
 */
export function runRlsIsolation(specInfo, url, q, { id = "rls-isolation", secrets = [], identities } = {}) {
  const { spec } = specInfo;
  const out = { spec: specInfo.path, specSha256: specInfo.sha256, role: spec.role, tables: [], failures: [] };
  try {
    const catalogRows = q(url, buildIsolationCatalogSql(spec));
    const present = new Set(catalogRows.map((r) => r[0]));
    const probeTables = spec.tables.filter((t) => present.has(t.table));
    let result = null;
    if (probeTables.length) {
      const rows = q(url, buildIsolationProbeSql(spec, identities ?? isolationIdentities(spec), probeTables));
      const text = rows[rows.length - 1]?.[0];
      try {
        result = JSON.parse(text);
      } catch {
        throw new Error("the isolation probe returned no result");
      }
    }
    const ev = evaluateIsolation(spec, catalogRows, result, { id, secrets });
    Object.assign(out, ev.role, { tables: ev.tables.map(summarizeIsolationRow) });
    out.failures.push(...ev.failures);
  } catch (err) {
    out.failures.push(failure("rls-isolation.error", `${id}: the isolation probe failed: ${sanitize(err.message, secrets)}`));
  }
  out.verdict = out.failures.length === 0 ? "PASS" : "FAIL";
  return out;
}

/** What the attestation records per table: catalog facts and outcomes, never fixture ids or payloads. */
function summarizeIsolationRow(row) {
  const r = row.probe;
  const outcome = (v) => (v === undefined || v === null ? null : String(v).startsWith("accepted") ? v : `sqlstate:${v}`);
  return {
    table: row.table,
    slice: row.slice,
    expectedForce: row.expectedForce,
    rlsEnabled: row.catalog?.rlsEnabled ?? null,
    rlsForced: row.catalog?.rlsForced ?? null,
    policies: row.catalog?.policies ?? null,
    privileges: row.catalog?.privileges ?? null,
    probe: r
      ? {
          seeded: r.seedA === "ok" && r.seedB === "ok",
          ownRowVisible: r.ownRowVisible ?? null,
          otherRowVisible: r.otherRowVisible ?? null,
          otherTenantRows: r.otherTenantRows ?? null,
          insertOther: outcome(r.insertOther),
          updateToOther: outcome(r.updateToOther),
          updateOther: outcome(r.updateOther),
          deleteOther: outcome(r.deleteOther),
          rowsWithoutTenant: r.rowsWithoutTenant ?? null,
        }
      : null,
  };
}

// ---------------------------------------------------------------------------
// execution
// ---------------------------------------------------------------------------

/**
 * The suite process environment: the job's, plus the strict certification
 * switch, plus the service's declared runnerEnv (performance tuning only —
 * validateManifest admits nothing else, so a manifest cannot point the
 * suites at another database or switch strict mode off).
 */
export function suiteEnv(svc, base = process.env) {
  const env = { ...base, ...(svc.runnerEnv ?? {}), [STRICT_ENV]: "1" };
  delete env.NODE_TEST_CONTEXT;
  return env;
}

export function buildRunnerArgs(svc, prereqs, reportPath, concurrency) {
  const files = svc.suites.map((s) => s.file);
  if (svc.runner === "node-test") {
    return [
      prereqs.runnerCli,
      "--test",
      `--test-concurrency=${concurrency ?? svc.concurrency ?? 1}`,
      `--test-reporter=${pathToFileURL(NODE_REPORTER).href}`,
      `--test-reporter-destination=${reportPath}`,
      "--test-reporter=spec",
      "--test-reporter-destination=stdout",
      ...files,
    ];
  }
  return [
    prereqs.runnerCli,
    "run",
    "--reporter=json",
    `--outputFile=${reportPath}`,
    "--reporter=default",
    ...(svc.fileParallelism === false ? ["--no-file-parallelism"] : []),
    ...vitestWorkerArgs(prereqs.runnerVersion, concurrency),
    ...files,
  ];
}

/**
 * The worker cap for the service's OWN vitest. vitest 2/3 reject a
 * --maxWorkers below their default minimum ("options.minThreads and
 * options.maxThreads must not conflict") unless --minWorkers is lowered with
 * it; vitest 4 removed --minWorkers and rejects it ("Unknown option
 * `--minWorkers`"). An unknown version is refused, never guessed.
 */
export function vitestWorkerArgs(version, concurrency) {
  if (!concurrency) return [];
  const major = Number(/^(\d+)\.\d+\.\d+/.exec(version ?? "")?.[1]);
  if (!Number.isInteger(major)) throw new Error(`vitest version ${version || "unknown"}: refusing to guess its worker flags`);
  return major < 4 ? ["--minWorkers=1", `--maxWorkers=${concurrency}`] : [`--maxWorkers=${concurrency}`];
}

/** The runner invocation without absolute paths: the flags that decide what ran, and how many suites. */
export function describeCommand(svc, args) {
  const files = new Set(svc.suites.map((s) => s.file));
  const flags = args
    .slice(1)
    .filter((a) => !files.has(a))
    .map((a) => a.replace(/=(file:\/\/)?\/.*$/, "=<path>"));
  return `${svc.runner === "node-test" ? "tsx" : "vitest"} ${flags.join(" ")} <${files.size} manifest suites>`;
}

/** Block the (synchronous) certifier for `ms` without spinning. */
function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/**
 * Run `command args` as the leader of its own process group under the
 * supervisor (db-certification-supervisor.mjs), which on timeout SIGTERMs
 * and then SIGKILLs the WHOLE group — tsx, the `node --test` it spawns, every
 * per-file worker and any tool they shelled out to — and reaps strays left
 * behind by a run that exited on its own. spawnSync's own timeout reaches
 * only its direct child, so it is kept purely as a backstop for a hung
 * supervisor; the group id the supervisor records first is then killed here.
 */
export function runSupervised({ command, args, cwd, env, timeoutMs, graceMs = 10_000, statusFile, stdio = ["ignore", "inherit", "inherit"] }) {
  fs.rmSync(statusFile, { force: true });
  const res = spawnSync(
    process.execPath,
    [SUPERVISOR, "--timeout-ms", String(timeoutMs), "--grace-ms", String(graceMs), "--status", statusFile, "--", command, ...args],
    { cwd, env, stdio, timeout: timeoutMs + 3 * graceMs + 60_000, killSignal: "SIGKILL" },
  );
  let status = null;
  try {
    status = JSON.parse(fs.readFileSync(statusFile, "utf8"));
  } catch {
    /* supervisor never started or died before writing: judged below */
  }
  const backstopFired = res.error?.code === "ETIMEDOUT";
  let groupEmpty = status?.groupEmpty === true;
  if ((backstopFired || status?.groupEmpty !== true) && Number.isInteger(status?.pgid)) {
    signalGroup(status.pgid, "SIGKILL");
    for (let i = 0; i < 80 && groupAlive(status.pgid); i++) sleepSync(25);
    groupEmpty = !groupAlive(status.pgid);
  }
  return {
    exitCode: status && !backstopFired ? status.exitCode : res.status,
    signal: status?.signal ?? res.signal ?? null,
    timedOut: status?.timedOut === true || backstopFired,
    strayProcesses: status?.strayProcesses ?? null,
    processTreeReaped: groupEmpty,
  };
}

function executeSuites(svc, prereqs, rawDir, concurrency) {
  fs.mkdirSync(rawDir, { recursive: true });
  const reportPath = path.join(rawDir, `${svc.id}.${svc.runner === "node-test" ? "node-test.ndjson" : "vitest.json"}`);
  fs.rmSync(reportPath, { force: true });
  const args = buildRunnerArgs(svc, prereqs, reportPath, concurrency);
  const started = Date.now();
  const res = runSupervised({
    command: process.execPath,
    args,
    cwd: path.join(REPO_ROOT, svc.dir),
    env: suiteEnv(svc),
    timeoutMs: svc.timeoutMinutes * 60_000,
    statusFile: path.join(rawDir, `${svc.id}.supervisor.json`),
  });
  const run = {
    started: true,
    exitCode: res.exitCode,
    signal: res.signal,
    timedOut: res.timedOut,
    strayProcesses: res.strayProcesses,
    processTreeReaped: res.processTreeReaped,
    durationMs: Date.now() - started,
    reportMissing: !fs.existsSync(reportPath),
    command: describeCommand(svc, args),
  };
  let parsed = null;
  if (!run.reportMissing) {
    const raw = fs.readFileSync(reportPath, "utf8");
    const serviceDirAbs = path.join(REPO_ROOT, svc.dir);
    try {
      parsed = svc.runner === "node-test" ? parseNodeTestReport(raw, serviceDirAbs) : parseVitestReport(JSON.parse(raw), serviceDirAbs);
    } catch (err) {
      parsed = { cases: [], fileFailures: [], summary: {}, parseErrors: [`report unreadable: ${sanitize(err.message)}`] };
    }
  }
  return { run, parsed };
}

function toolOnPath(tool) {
  const r = spawnSync("sh", ["-c", `command -v "$1" >/dev/null 2>&1`, "sh", tool]);
  return r.status === 0;
}

export function buildAttestation({ svc, manifestInfo, subject, prereqs, evaluation, run, rlsProbe, rlsIsolation = null, verdictFailures }) {
  return {
    schema: ATTESTATION_SCHEMA,
    artifact: ARTIFACT_NAME,
    service: svc.id,
    verdict: verdictFailures.length === 0 ? "PASS" : "FAIL",
    generatedAt: new Date().toISOString(),
    subject,
    manifest: { path: manifestInfo.path, sha256: manifestInfo.sha256 },
    schemaRevision: prereqs?.schemaRevision ?? null,
    database: prereqs?.database ?? null,
    runtimeRole: prereqs?.runtimeRole ?? null,
    rlsProbe: rlsProbe?.probes ?? null,
    // SEC-3: tenant isolation of every slice table, proven on the runtime role.
    rlsIsolation: rlsIsolation ? (({ failures, ...facts }) => facts)(rlsIsolation) : null,
    runner: {
      kind: svc.runner,
      version: prereqs?.runnerVersion ?? null,
      strictEnv: `${STRICT_ENV}=1`,
      env: svc.runnerEnv ?? {},
      command: run?.command ?? null,
      exitCode: run?.exitCode ?? null,
      timedOut: run?.timedOut ?? null,
      strayProcesses: run?.strayProcesses ?? null,
      processTreeReaped: run?.processTreeReaped ?? null,
      durationMs: run?.durationMs ?? null,
      tools: prereqs?.tools ?? {},
    },
    totals: evaluation.totals,
    acceptance: evaluation.acceptance,
    unexpectedFiles: evaluation.unexpectedFiles,
    // DB-gated files that belong to ANOTHER database contract: named so
    // discovery stays exact, and recorded here as NOT certified by this leg.
    otherDbContractSuites: (svc.otherDbContractSuites ?? []).map((g) => ({ file: g.file, contract: g.contract, certifiedByThisLeg: false })),
    suites: evaluation.suites,
    failures: verdictFailures.map((f) => ({ ...f, message: sanitize(f.message, prereqs?.secrets ?? []) })),
  };
}

function writeStepSummary(att) {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (!file) return;
  const t = att.totals;
  const lines = [
    `### DB certification — ${att.service}: ${att.verdict}`,
    "",
    `- tested SHA: \`${att.subject?.sha ?? "unknown"}\``,
    `- schema revision: \`${att.schemaRevision?.latestMigration ?? "unknown"}\` (${att.schemaRevision?.appliedCount ?? "?"}/${att.schemaRevision?.journalCount ?? "?"} journal migrations)`,
    att.runtimeRole ? `- runtime role: \`${att.runtimeRole.currentUser ?? "?"}\` rolsuper=${att.runtimeRole.rolsuper} rolbypassrls=${att.runtimeRole.rolbypassrls}` : "- runtime role: n/a",
    `- cases: ${t.executed} executed (${t.passed} passed, ${t.failed} failed), ${t.skipped} skipped, ${t.todo} todo across ${t.suites} required suites`,
    "",
    "| suite | executed | failed | skipped | todo | verdict |",
    "| --- | ---: | ---: | ---: | ---: | --- |",
    ...att.suites.map((s) => `| \`${s.file}\` | ${s.counts.executed} | ${s.counts.failed} | ${s.counts.skipped} | ${s.counts.todo} | ${s.verdict} |`),
    "",
    ...(att.failures.length ? ["**Failures**", "", ...att.failures.slice(0, 50).map((f) => `- \`${f.code}\` ${f.message}`)] : []),
    "",
  ];
  fs.appendFileSync(file, `${lines.join("\n")}\n`);
}

function report(att) {
  for (const f of att.failures) console.error(`::error title=db-certification ${att.service} (${f.code})::${f.message}`);
  const t = att.totals;
  console.log(
    `[db-certification] ${att.service}: ${att.verdict} — ${t.executed} executed (${t.passed} passed, ${t.failed} failed), ` +
      `${t.skipped} skipped, ${t.todo} todo, ${t.suites} required suites; schema ${att.schemaRevision?.latestMigration ?? "unknown"}; sha ${att.subject?.sha ?? "unknown"}`,
  );
}

export function certifyService({ svc, manifestInfo, env, deps, rawDir, concurrency }) {
  const { subject, failures: subjectFailures } = collectSubject(env, deps.git);
  const drift = checkDrift(svc, deps.discover ? deps.discover(svc) : discoverService(deps.repoRoot, svc));
  const prereqs = collectPrerequisites(svc, { ...deps, env });
  let run = null;
  let parsed = null;
  let rlsProbe = null;
  let rlsIsolation = null;
  if (prereqs.failures.length === 0 && subjectFailures.every((f) => f.code !== "subject.git-unavailable")) {
    ({ run, parsed } = deps.execute(svc, prereqs, rawDir, concurrency));
    if (svc.runtimeRole) rlsProbe = runRlsProbe(svc, env[svc.databaseEnv], env[svc.runtimeRole.env], deps.psql, prereqs.secrets);
    if (svc.runtimeRole?.isolation) rlsIsolation = certifyIsolation(svc, env[svc.runtimeRole.env], deps, prereqs.secrets);
  }
  const evaluation = evaluateService(svc, { drift, prereqFailures: prereqs.failures, subjectFailures, run, parsed, secrets: prereqs.secrets });
  const verdictFailures = [...evaluation.failures, ...(rlsProbe?.failures ?? []), ...(rlsIsolation?.failures ?? [])];
  return buildAttestation({ svc, manifestInfo, subject, prereqs, evaluation, run, rlsProbe, rlsIsolation, verdictFailures });
}

/** The isolation proof a manifest service names (runtimeRole.isolation), over its runtime login. */
export function certifyIsolation(svc, url, deps, secrets = []) {
  let specInfo;
  try {
    specInfo = (deps.loadIsolationSpec ?? ((p) => loadIsolationSpec(p, deps.repoRoot)))(svc.runtimeRole.isolation);
  } catch (err) {
    const f = failure("rls-isolation.spec-invalid", `${svc.id}: cannot load the isolation spec ${svc.runtimeRole.isolation}: ${sanitize(err.message, secrets)}`);
    return { spec: svc.runtimeRole.isolation, verdict: "FAIL", tables: [], failures: [f] };
  }
  return runRlsIsolation(specInfo, url, deps.psql, { id: svc.id, secrets, identities: deps.isolationIdentities?.(specInfo.spec) });
}

// ---------------------------------------------------------------------------
// applying a service-owned migration journal (apps/web)
// ---------------------------------------------------------------------------

/**
 * Runs in the SERVICE's directory, so `postgres` and `drizzle-orm` resolve to
 * the exact versions the service ships (apps/web/src/server/db/client.ts runs
 * the same migrator at boot). argv: [migrationsFolder, name of the env var
 * holding the URL] — the URL itself never reaches argv.
 */
const DRIZZLE_PG_MIGRATE = [
  'const { default: postgres } = await import("postgres");',
  'const { drizzle } = await import("drizzle-orm/postgres-js");',
  'const { migrate } = await import("drizzle-orm/postgres-js/migrator");',
  "const client = postgres(process.env[process.argv[2]], { max: 1, onnotice: () => {} });",
  "try { await migrate(drizzle(client), { migrationsFolder: process.argv[1] }); } finally { await client.end({ timeout: 5 }); }",
].join("\n");

/**
 * Apply a service's OWN migration journal to its certification database —
 * the "pre-migration" step for a service like apps/web whose suites run on a
 * database built from a journal other than packages/db's — then prove the
 * ledger equals the journal (a database built from another journal never
 * does). Throws on any failure.
 */
export function migrateService(svc, { env, q = psql, repoRoot = REPO_ROOT, spawn = spawnSync, log = console.log }) {
  if (!svc.schema?.migrate) {
    throw new Error(`${svc.id} does not own a journal this tool applies — its database is migrated with ${migrateHint(svc)}`);
  }
  const url = env[svc.databaseEnv];
  if (!url) throw new Error(`${svc.databaseEnv} is not set — the ${svc.id} certification database to migrate`);
  const t = pgTarget(url);
  const secrets = [secretFor(t.password, [t.user, t.database])].filter(Boolean);
  const journalPath = journalPathOf(svc);
  const serviceDirAbs = path.join(repoRoot, svc.dir);
  const res = spawn(process.execPath, ["--input-type=module", "-e", DRIZZLE_PG_MIGRATE, path.join(serviceDirAbs, svc.schema.migrate.migrationsFolder), svc.databaseEnv], {
    cwd: serviceDirAbs,
    env,
    encoding: "utf8",
    timeout: 10 * 60_000,
  });
  if (res.error || res.status !== 0) {
    const lines = `${res.stderr ?? ""}\n${res.stdout ?? ""}\n${res.error?.message ?? ""}`.split("\n").map((l) => l.trim()).filter(Boolean);
    const msg = lines.find((l) => /error/i.test(l)) ?? lines[0] ?? `exit ${res.status}`;
    throw new Error(`applying ${journalPath} failed: ${sanitize(msg, secrets)}`);
  }
  const rev = readSchemaRevision(url, loadJournal(repoRoot, journalPath), q, journalPath);
  if (!rev.complete) {
    throw new Error(`after migrating, ${svc.databaseEnv} holds ${rev.appliedCount}/${rev.journalCount} ${journalPath} migrations (head ${rev.latestMigration ?? "unknown"}, journal head ${rev.journalLatest}) — is it another journal's database?`);
  }
  log(`[db-certification] ${svc.id}: applied ${journalPath} — ${rev.appliedCount}/${rev.journalCount} migrations, head ${rev.latestMigration}`);
  return rev;
}

// ---------------------------------------------------------------------------
// provisioning a disposable runtime login
// ---------------------------------------------------------------------------

/** SCRAM-SHA-256 verifier, so the plaintext password never reaches the server (or its logs). */
export function scramVerifier(password, salt = crypto.randomBytes(16), iterations = 4096) {
  const salted = crypto.pbkdf2Sync(password.normalize("NFKC"), salt, iterations, 32, "sha256");
  const clientKey = crypto.createHmac("sha256", salted).update("Client Key").digest();
  const storedKey = crypto.createHash("sha256").update(clientKey).digest();
  const serverKey = crypto.createHmac("sha256", salted).update("Server Key").digest();
  return `SCRAM-SHA-256$${iterations}:${salt.toString("base64")}$${storedKey.toString("base64")}:${serverKey.toString("base64")}`;
}

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

/**
 * ALTER ROLE on app_runtime is CLUSTER-WIDE: a new password verifier and
 * NOSUPERUSER/NOBYPASSRLS/…, optionally VALID UNTIL. Pointed at a shared,
 * staging or production cluster it would rotate — or expire — the real
 * runtime credential for every database on it. Allowed only where the
 * cluster is known to be throwaway: a GitHub Actions job's own service
 * container (GITHUB_ACTIONS=true and a loopback host), or when the operator
 * explicitly declares the cluster disposable (--disposable-cluster).
 * Returns the basis for the log line; throws otherwise, before any SQL.
 */
export function assertDisposableCluster(url, { env, disposableCluster = false, role = "app_runtime" }) {
  const host = pgTarget(url).host.toLowerCase();
  const loopback = LOOPBACK_HOSTS.has(host) || /^127\.\d+\.\d+\.\d+$/.test(host);
  if (disposableCluster === true) return "operator-declared disposable cluster (--disposable-cluster)";
  if (env.GITHUB_ACTIONS === "true" && loopback) return "this job's own service container (GitHub Actions, loopback host)";
  throw new Error(
    `refusing to ALTER the cluster-wide ${role} role: the target ${loopback ? "is a local cluster outside GitHub Actions" : "is not a loopback host"}, ` +
      "so it may be shared, staging or production — this would rotate (and with --valid-for-minutes, expire) the real runtime credential for every database on that cluster. " +
      "Pass --disposable-cluster only for a throwaway cluster.",
  );
}

export function provisionRuntimeRole(svc, { env, q, validForMinutes, disposableCluster = false, log = console.log }) {
  if (!svc.runtimeRole) throw new Error(`${svc.id} declares no runtimeRole`);
  const ownerUrl = env[svc.databaseEnv];
  if (!ownerUrl) throw new Error(`${svc.databaseEnv} is not set`);
  const role = svc.runtimeRole.role;
  const basis = assertDisposableCluster(ownerUrl, { env, disposableCluster, role });
  const explicit = env.AIVO_RUNTIME_ROLE_PASSWORD;
  const password = explicit || crypto.randomBytes(32).toString("base64url");
  if (!PASSWORD_RE.test(password)) throw new Error("AIVO_RUNTIME_ROLE_PASSWORD must be 16-128 characters of [A-Za-z0-9_-]");
  if (env.GITHUB_ACTIONS === "true") {
    // Register the mask before the value can appear anywhere else.
    process.stdout.write(`::add-mask::${password}\n`);
  }
  const owner = pgTarget(ownerUrl);
  const secrets = [password, secretFor(owner.password, [owner.user, owner.database, role])].filter(Boolean);
  const exists = q(ownerUrl, `select count(*)::int from pg_roles where rolname = '${role}';`)[0][0];
  if (Number(exists) !== 1) throw new Error(`role ${role} does not exist — apply the complete migration journal first (it creates ${role})`);
  const until = Number.isInteger(validForMinutes) && validForMinutes > 0 ? new Date(Date.now() + validForMinutes * 60_000).toISOString() : null;
  // Only the SCRAM verifier crosses the wire: the plaintext can appear in no
  // server log, pg_stat_activity row or error context.
  const verifier = scramVerifier(password);
  try {
    q(ownerUrl, `alter role ${role} with login nosuperuser nobypassrls nocreatedb nocreaterole noreplication password '${verifier}'${until ? ` valid until '${until}'` : ""};`);
  } catch (err) {
    throw new Error(`could not set the ${role} login: ${sanitize(err.message, secrets)}`);
  }
  const u = new URL(ownerUrl);
  u.username = role;
  u.password = password;
  const runtimeUrl = u.toString();
  const [[user, superuser, bypass]] = q(runtimeUrl, "select current_user, r.rolsuper, r.rolbypassrls from pg_roles r where r.rolname = current_user;");
  if (user !== role || bool(superuser) || bool(bypass)) {
    throw new Error(`runtime login verification failed: current_user=${user} rolsuper=${superuser} rolbypassrls=${bypass}`);
  }
  log(
    `[db-certification] provisioned ${role} login for ${svc.id} on ${basis} (password ${explicit ? "from AIVO_RUNTIME_ROLE_PASSWORD" : "generated for this run"}, never printed` +
      `${until ? `, valid until ${until}` : ""}); verified current_user=${user} rolsuper=false rolbypassrls=false`,
  );
  return { runtimeUrl, envName: svc.runtimeRole.env };
}

// ---------------------------------------------------------------------------
// combine + verify (the fan-in and the P01 release binding)
// ---------------------------------------------------------------------------

export function verifyCombined(doc, { expectSha, manifest, manifestSha }) {
  const failures = [];
  if (!doc || doc.schema !== COMBINED_SCHEMA) return [failure("combined.schema", `not a ${COMBINED_SCHEMA} document`)];
  if (doc.verdict !== "PASS") failures.push(failure("combined.verdict", `combined verdict is ${doc.verdict}`));
  if (expectSha && doc.subject?.sha !== expectSha) failures.push(failure("combined.sha-mismatch", `attestation is for ${doc.subject?.sha ?? "unknown"}, expected ${expectSha}`));
  if (manifestSha && doc.manifest?.sha256 !== manifestSha) failures.push(failure("combined.manifest-mismatch", "attestation was produced against a different required-suite manifest"));
  const services = new Map((doc.services ?? []).map((s) => [s.service, s]));
  for (const svc of manifest.services) {
    const s = services.get(svc.id);
    if (!s) {
      failures.push(failure("combined.service-missing", `no attestation for ${svc.id}`));
      continue;
    }
    if (s.verdict !== "PASS") failures.push(failure("combined.service-failed", `${svc.id} verdict ${s.verdict}`));
    const t = s.totals ?? {};
    if (!(t.executed > 0) || t.skipped !== 0 || t.todo !== 0 || t.failed !== 0) failures.push(failure("combined.service-counts", `${svc.id}: executed=${t.executed} failed=${t.failed} skipped=${t.skipped} todo=${t.todo}`));
    const suites = new Set((s.suites ?? []).map((x) => x.file));
    for (const req of svc.suites) if (!suites.has(req.file)) failures.push(failure("combined.suite-missing", `${svc.id}: ${req.file} absent from the attestation`));
  }
  return failures;
}

export function combineAttestations(atts, { manifest, manifestSha, expectSha }) {
  const failures = [];
  const seen = new Map();
  for (const a of atts) {
    if (!a || a.schema !== ATTESTATION_SCHEMA) {
      failures.push(failure("combine.not-an-attestation", "input is not a db-certification attestation"));
      continue;
    }
    if (seen.has(a.service)) failures.push(failure("combine.duplicate-service", `two attestations for ${a.service}`));
    seen.set(a.service, a);
    if (a.verdict !== "PASS") failures.push(failure("combine.service-failed", `${a.service} attestation verdict ${a.verdict}`));
    if (a.subject?.sha !== expectSha) failures.push(failure("combine.sha-mismatch", `${a.service} tested ${a.subject?.sha ?? "unknown"}, expected ${expectSha}`));
    if (a.manifest?.sha256 !== manifestSha) failures.push(failure("combine.manifest-mismatch", `${a.service} ran against a different required-suite manifest`));
  }
  for (const svc of manifest.services) {
    if (!seen.has(svc.id)) failures.push(failure("combine.service-missing", `no attestation for ${svc.id} (leg missing, cancelled or skipped)`));
  }
  // One schema revision per migration journal: legs built from the SAME
  // journal (family + IEP on packages/db) must agree; a leg on its own
  // journal (web) is compared with the journal the manifest assigns it.
  const byJournal = new Map();
  for (const svc of manifest.services) {
    const a = seen.get(svc.id);
    if (!a) continue;
    const expected = journalPathOf(svc);
    const got = a.schemaRevision?.journal ?? toPosix(JOURNAL_PATH);
    if (got !== expected) failures.push(failure("combine.schema-journal-mismatch", `${svc.id} certified ${got}, but the manifest builds it from ${expected}`));
    if (!byJournal.has(expected)) byJournal.set(expected, new Map());
    byJournal.get(expected).set(svc.id, a.schemaRevision);
  }
  for (const [journal, legs] of byJournal) {
    const revisions = new Set([...legs.values()].map((r) => JSON.stringify([r?.latestMigration, r?.latestMigrationHash, r?.journalSha256])));
    if (revisions.size > 1) failures.push(failure("combine.schema-mismatch", `legs built from ${journal} certified different schema revisions (${[...legs.keys()].join(", ")})`));
  }
  const first = manifest.services.map((svc) => seen.get(svc.id)).find(Boolean) ?? [...seen.values()][0];
  const doc = {
    schema: COMBINED_SCHEMA,
    artifact: ARTIFACT_NAME,
    verdict: "FAIL",
    generatedAt: new Date().toISOString(),
    subject: { ...(first?.subject ?? {}), sha: expectSha, job: process.env.GITHUB_JOB ?? null },
    manifest: { path: first?.manifest?.path ?? null, sha256: manifestSha },
    // The first manifest service's (packages/db) revision, as before; every
    // journal's revision, with the legs that certified it, is below.
    schemaRevision: first?.schemaRevision ?? null,
    schemaRevisions: [...byJournal].map(([journal, legs]) => {
      const r = [...legs.values()][0] ?? {};
      return { journal, latestMigration: r.latestMigration ?? null, latestMigrationHash: r.latestMigrationHash ?? null, journalSha256: r.journalSha256 ?? null, services: [...legs.keys()] };
    }),
    totals: [...seen.values()].reduce(
      (acc, a) => {
        for (const k of Object.keys(acc)) acc[k] += a.totals?.[k] ?? 0;
        return acc;
      },
      { suites: 0, cases: 0, executed: 0, passed: 0, failed: 0, skipped: 0, todo: 0 },
    ),
    services: manifest.services.map((svc) => seen.get(svc.id)).filter(Boolean),
    failures: [],
  };
  if (failures.length === 0) {
    doc.verdict = "PASS";
    failures.push(...verifyCombined(doc, { expectSha, manifest, manifestSha }));
  }
  if (failures.length) doc.verdict = "FAIL";
  doc.failures = failures;
  return { doc, failures };
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function realDeps() {
  return {
    repoRoot: REPO_ROOT,
    psql,
    toolExists: toolOnPath,
    fileExists: (p) => fs.existsSync(p),
    journal: (svc) => loadJournal(REPO_ROOT, journalPathOf(svc)),
    git: gitIn(REPO_ROOT),
    execute: executeSuites,
  };
}

function writeJson(file, obj) {
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(obj, null, 2)}\n`);
}

export function main(argv, env = process.env) {
  const args = parseArgs(argv.slice(2));
  const cmd = args._[0];
  const manifestPath = typeof args.manifest === "string" ? args.manifest : DEFAULT_MANIFEST;
  let manifestInfo;
  try {
    manifestInfo = loadManifest(manifestPath);
  } catch (err) {
    console.error(`::error title=db-certification::${sanitize(err.message)}`);
    return 2;
  }
  const { manifest } = manifestInfo;

  if (cmd === "discover") {
    const out = {};
    for (const svc of manifest.services) out[svc.id] = discoverService(REPO_ROOT, svc);
    process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
    return 0;
  }

  if (cmd === "check-manifest") {
    const drift = manifest.services.flatMap((svc) => checkDrift(svc, discoverService(REPO_ROOT, svc)));
    for (const d of drift) console.error(`::error title=db-certification manifest drift (${d.code})::${d.message}`);
    if (drift.length) return 1;
    const n = manifest.services.map((s) => `${s.id}: ${s.suites.length}`).join(", ");
    console.log(`[db-certification] manifest matches source discovery (${n} required DB suites)`);
    return 0;
  }

  if (cmd === "migrate") {
    try {
      migrateService(serviceConfig(manifest, String(args.service)), { env });
      return 0;
    } catch (err) {
      console.error(`::error title=db-certification migrate::${sanitize(err.message)}`);
      return 1;
    }
  }

  if (cmd === "provision-runtime-role") {
    const svc = serviceConfig(manifest, String(args.service));
    try {
      const validForMinutes = args["valid-for-minutes"] ? Number(args["valid-for-minutes"]) : undefined;
      const { runtimeUrl, envName } = provisionRuntimeRole(svc, { env, q: psql, validForMinutes, disposableCluster: args["disposable-cluster"] === true });
      if (args["github-env"]) {
        if (!env.GITHUB_ENV) throw new Error("--github-env given but GITHUB_ENV is not set");
        fs.appendFileSync(env.GITHUB_ENV, `${envName}=${runtimeUrl}\n`);
      }
      if (typeof args["env-out"] === "string") {
        fs.writeFileSync(args["env-out"], `export ${envName}='${runtimeUrl}'\n`, { mode: 0o600 });
      }
      if (!args["github-env"] && typeof args["env-out"] !== "string") {
        console.error("::warning::runtime login provisioned but not exported (pass --github-env or --env-out)");
      }
      return 0;
    } catch (err) {
      console.error(`::error title=db-certification provisioning::${sanitize(err.message, [env.AIVO_RUNTIME_ROLE_PASSWORD])}`);
      return 1;
    }
  }

  if (cmd === "rls-isolation") {
    // The SEC-3 isolation proof on its own (no suites): over the runtime login
    // when its URL is set, else over the service's database login with SET
    // ROLE to the runtime role. Writes nothing that survives: one transaction,
    // rolled back.
    const svc = serviceConfig(manifest, String(args.service));
    const specPath = typeof args.spec === "string" ? args.spec : svc.runtimeRole?.isolation;
    if (!specPath) {
      console.error(`::error::${svc.id} names no isolation spec (manifest runtimeRole.isolation) — pass --spec <file>`);
      return 2;
    }
    const url = (svc.runtimeRole && env[svc.runtimeRole.env]) || env[svc.databaseEnv];
    if (!url) {
      console.error(`::error::rls-isolation needs ${svc.runtimeRole ? `${svc.runtimeRole.env} or ` : ""}${svc.databaseEnv}`);
      return 2;
    }
    let secrets = [];
    try {
      const t = pgTarget(url);
      secrets = [secretFor(t.password, [t.user, t.database, svc.runtimeRole?.role])].filter(Boolean);
    } catch (err) {
      console.error(`::error::rls-isolation: not a usable postgres URL (${sanitize(err.message)})`);
      return 2;
    }
    const res = certifyIsolation({ ...svc, runtimeRole: { ...(svc.runtimeRole ?? {}), isolation: specPath } }, url, { repoRoot: REPO_ROOT, psql }, secrets);
    if (typeof args.out === "string") writeJson(args.out, res);
    for (const f of res.failures) console.error(`::error title=db-certification rls-isolation (${f.code})::${f.message}`);
    console.log(
      `[db-certification] rls-isolation ${svc.id}: ${res.verdict} — ${res.tables.length} table(s) from ${res.spec}` +
        `${res.currentUser ? ` as ${res.currentUser} (${res.mode}${res.mode === "set-role" ? ` from ${res.sessionUser}` : ""})` : ""}, ${res.failures.length} failure(s)`,
    );
    return res.verdict === "PASS" ? 0 : 1;
  }

  if (cmd === "run") {
    const svc = serviceConfig(manifest, String(args.service));
    const outDir = typeof args.out === "string" ? args.out : null;
    if (!outDir) {
      console.error("::error::run needs --out <dir>");
      return 2;
    }
    if (args.concurrency !== undefined && !/^[1-9]\d{0,2}$/.test(String(args.concurrency))) {
      console.error("::error::run --concurrency needs a positive whole number of workers");
      return 2;
    }
    const concurrency = args.concurrency !== undefined ? Number(args.concurrency) : undefined;
    const rawDir = typeof args["raw-dir"] === "string" ? args["raw-dir"] : fs.mkdtempSync(path.join(os.tmpdir(), `db-cert-${svc.id}-`));
    const att = certifyService({ svc, manifestInfo, env, deps: realDeps(), rawDir, concurrency });
    writeJson(path.join(outDir, `${svc.id}.attestation.json`), att);
    writeStepSummary(att);
    report(att);
    return att.verdict === "PASS" ? 0 : 1;
  }

  if (cmd === "combine") {
    const expectSha = typeof args["expect-sha"] === "string" ? args["expect-sha"] : null;
    const out = typeof args.out === "string" ? args.out : null;
    if (!expectSha || !out) {
      console.error("::error::combine needs --expect-sha <sha> --out <file> <attestation.json...>");
      return 2;
    }
    const atts = args._.slice(1).map((f) => {
      try {
        return JSON.parse(fs.readFileSync(f, "utf8"));
      } catch {
        return null;
      }
    });
    const { doc, failures } = combineAttestations(atts, { manifest, manifestSha: manifestInfo.sha256, expectSha });
    writeJson(out, doc);
    for (const f of failures) console.error(`::error title=db-certification (${f.code})::${f.message}`);
    console.log(`[db-certification] combined ${doc.services.length} service attestation(s) for ${expectSha}: ${doc.verdict} — ${doc.totals.executed} executed, ${doc.totals.skipped} skipped, ${doc.totals.failed} failed`);
    return doc.verdict === "PASS" ? 0 : 1;
  }

  if (cmd === "verify") {
    const file = typeof args.file === "string" ? args.file : null;
    const expectSha = typeof args["expect-sha"] === "string" ? args["expect-sha"] : null;
    if (!file || !expectSha) {
      console.error("::error::verify needs --file <combined.json> --expect-sha <sha>");
      return 2;
    }
    let doc = null;
    try {
      doc = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch (err) {
      console.error(`::error::cannot read ${file}: ${sanitize(err.message)}`);
      return 1;
    }
    const failures = verifyCombined(doc, { expectSha, manifest, manifestSha: manifestInfo.sha256 });
    for (const f of failures) console.error(`::error title=db-certification verify (${f.code})::${f.message}`);
    if (failures.length) return 1;
    console.log(`[db-certification] ${file} certifies ${expectSha}: ${doc.totals.executed} executed, 0 skipped`);
    return 0;
  }

  console.error("usage: db-certification.mjs <discover|check-manifest|migrate|provision-runtime-role|rls-isolation|run|combine|verify> [options]");
  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv);
}
