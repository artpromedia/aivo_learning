#!/usr/bin/env node
/**
 * check-persistence-stubs.mjs
 *
 * Hunts persistence-stub patterns in production service / BFF routes that
 * fake durability — visible behaviors that ACK a write but never reach a
 * database. These are the most common shape of "looks done in dev but loses
 * data on the first restart" defect we've been finding (e.g. reports-svc
 * in-memory Map; data-governance deletion-requests STORE; status-page-svc
 * components/incidents/maintenances stored in process Maps).
 *
 * Scope:
 *   services/<svc>/src/**       — fastify / node service routes
 *   apps/web/src/app/api/**     — Next.js API route handlers (BFF)
 *   apps/{platform-admin,help-center,shop}/src/app/** /route.ts — their route handlers
 *
 * What we look for:
 *   (A) Module-level `const STORE = new Map()` / `new Set()` / `[]` / `{}` used
 *       as the SOLE storage for a route file (the same file mutates the store
 *       but never calls `db.*` / `await db` / drizzle insert/update/delete).
 *       Excludes read-only enums (Set of literal strings, never written to).
 *   (B) Mutating endpoints (POST/PUT/PATCH/DELETE) that return literal success
 *       objects (`{ ok: true }`, `{ success: true }`, `{ status: "queued" }`,
 *       `{ id: Date.now() ... }`, `{ status: "dev_mode" }`) without any
 *       preceding `db.*` / `await store` / `await ...repo/svc` call in scope.
 *   (C) `throw new Error("Not implemented")` / `NotImplementedError` / explicit
 *       501 returns in a production route file.
 *   (D) Read-only handler bodies that return empty `[]` / `{}` / `null` with no
 *       db lookup or store iteration (heuristic: function body >3 lines without
 *       any persistence/iteration call).
 *   (E) Imports from a "fixtures" / "mock" / "sample-data" / "sampleData"
 *       module from a route file in production scope.
 *   (F) `queueMicrotask` / `setImmediate` / `setTimeout(..., 0)` used to fake
 *       background work in a route handler (no queue.add / outbox call nearby).
 *   (G) `:memory:` SQLite / PGlite memory connection strings or
 *       `new PGlite()` (no path arg) used outside tests.
 *
 * Severity:
 *   P0 — mutating endpoint returns fake-success literal with no persistence
 *        in scope; OR a route file's only mutable storage is a process-local
 *        Map/Set/array (case A applied to a non-cache file).
 *   P1 — stub_501 / NotImplementedError in a production route; OR a read
 *        endpoint returns an empty literal as its entire body with no db call.
 *   P1 — production route imports from a fixtures/mock/sample-data module.
 *   P1 — in-memory Drizzle / better-sqlite3 :memory: / PGlite() default ctor
 *        used in a non-test code path.
 *   P2 — queueMicrotask / setImmediate / setTimeout(_, 0) used to fake async
 *        background work inside a route handler with no real queue call.
 *
 * Output:
 *   - Human:  "[P0] path:line  message" with optional "    > evidence" line.
 *   - JSON:   .sweep/findings-persistence-stubs.json (ran_at always null).
 *
 * Flags:
 *   --json        emit machine-readable JSON to stdout instead of human format
 *   --quiet       suppress the leading scan banner
 *   --repo <dir>  audit the tree rooted at <dir> (default: this checkout).
 *                 Findings paths and the .sweep/ report are relative to it.
 *                 The mutation tests plant their probes in a scratch root and
 *                 point the auditor there, so no probe exists in the checkout.
 *
 * Exit: 1 if any P0/P1 findings, 0 otherwise; 2 if --repo is not a directory.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  findNextRouteHandlers,
  NEXT_ROUTE_FILE_RE,
  NEXT_ROUTE_SCAN_ROOTS,
  nextRouteHandlerMethods,
} from "./release/next-route-handlers.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT = path.resolve(__dirname, "..");

const SCRIPT_NAME = "check-persistence-stubs";

// Only a direct invocation (CI) reads flags. When imported (mutation tests)
// the argv belongs to the importer, so the root stays this checkout.
const INVOKED_DIRECTLY =
  Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const argv = INVOKED_DIRECTLY ? process.argv.slice(2) : [];
const args = new Set(argv);
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");

// --repo <dir>. A missing or non-directory value is a usage error, never a
// fallback: a scan of nothing would report PASS.
const repoIdx = argv.indexOf("--repo");
const ROOT = repoIdx >= 0 ? path.resolve(argv[repoIdx + 1] ?? "") : DEFAULT_ROOT;
if (repoIdx >= 0 && !(argv[repoIdx + 1] && fs.statSync(ROOT, { throwIfNoEntry: false })?.isDirectory())) {
  console.error(`${SCRIPT_NAME}: --repo needs an existing directory, got ${JSON.stringify(argv[repoIdx + 1] ?? null)}`);
  process.exit(2);
}

const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-persistence-stubs.json`);

// ---------------------------------------------------------------------------
// Allowlist — keep tight. Each entry needs a comment justifying why it's safe.
// Do NOT add suspect.json findings here; those are real defects we WANT flagged.
// ---------------------------------------------------------------------------

// Whole-file path allowlisting is DELIBERATELY EMPTY. Exempting an entire file
// also hides any NEW real durability stub added to that file later — the exact
// blind spot we want to close. Instead, the scanners below recognize the
// specific safe SHAPES *structurally* (see the "Structural exemptions"
// recognizers): an env-gated test seam, a live-connection/stream registry, a
// write-through cache backed by a durable persist(db, …), an enum-style Set of
// string literals, and a name/comment-marked TTL cache. Only the proven-safe
// pattern is skipped; a genuine stub sharing the same file is STILL flagged
// (see the mutation tests in scripts/__tests__/check-persistence-stubs.test.mjs).
const ALLOW_PATH_SUBSTRINGS = [];

// Specific line evidence substrings to ignore when matched in scope.
// (none today — patterns are precise enough)
const ALLOW_LINE_SUBSTRINGS = [];

// ---------------------------------------------------------------------------
// Scope.
// ---------------------------------------------------------------------------
const SCAN_ROOTS = [
  "services",                     // services/<name>/src/**
  "apps/web/src/app/api",         // Next.js BFF routes
];

// The route files (route.ts only) of the other Next apps: platform-admin,
// help-center and shop (scripts/release/next-route-handlers.mjs).
const ROUTE_FILE_ROOTS = NEXT_ROUTE_SCAN_ROOTS.filter(({ app }) => app !== "web").map(({ root }) => root);

const SCAN_EXTS = new Set([".ts", ".tsx", ".js", ".mjs"]);

const EXCLUDE_SUBPATHS = [
  "/node_modules/",
  "/.venv/",
  "/venv/",
  "/site-packages/",
  "/.next/",
  "/.turbo/",
  "/dist/",
  "/build/",
  "/.git/",
  "/coverage/",
  "/__tests__/",
  "/__mocks__/",
  "/tests/",
  "/test/",
  "/e2e/",
  "/docs/",
  "/design_handoff_aivo_lms/",
  "/infra/k8s/",
  "/ops/",
  "/.github/",
  "/.storybook/",
  "/.sweep/",
];

const EXCLUDE_FILE_SUFFIXES = [
  ".test.ts",
  ".test.tsx",
  ".test.js",
  ".spec.ts",
  ".spec.tsx",
  ".spec.js",
  ".stories.tsx",
  ".stories.ts",
  ".d.ts",
];

// Service trees we restrict to <svc>/src — anything under <svc>/tests/ or
// <svc>/scripts/ is skipped via EXCLUDE_SUBPATHS / EXCLUDE_FILE_SUFFIXES.
const SERVICE_SRC_RE = /\/services\/[^/]+\/src\//;

// scripts/ inside packages or services and the top-level scripts/check-* are
// not production code; they are tools.
const SCRIPTS_DIR_RE = /(^|\/)(?:apps|packages|services)\/[^/]+\/scripts\//;
const TOP_SCRIPTS_CHECK_RE = /(^|\/)scripts\/check-[^/]+\.(mjs|ts|js)$/;

// Migration directories ship raw SQL DDL — not stubs themselves; they are
// excluded so we don't false-positive on schema definition files.
const MIGRATIONS_RE = /\/(migrations|drizzle)\//;

// ---------------------------------------------------------------------------
// Walker — single shared, memoized.
// ---------------------------------------------------------------------------
const walkCache = new Map();
const readCache = new Map();

function relativize(file) {
  return path.relative(ROOT, file).split(path.sep).join("/");
}

function isExcluded(filePath) {
  const slashed = filePath.split(path.sep).join("/");
  if (EXCLUDE_SUBPATHS.some((s) => slashed.includes(s))) return true;
  if (EXCLUDE_FILE_SUFFIXES.some((s) => slashed.endsWith(s))) return true;
  if (SCRIPTS_DIR_RE.test(slashed)) return true;
  if (TOP_SCRIPTS_CHECK_RE.test(slashed)) return true;
  if (MIGRATIONS_RE.test(slashed)) return true;
  if (slashed.includes("/services/") && !SERVICE_SRC_RE.test(slashed)) return true;
  for (const allow of ALLOW_PATH_SUBSTRINGS) {
    if (slashed.endsWith(allow)) return true;
  }
  return false;
}

function walk(dir) {
  if (walkCache.has(dir)) return walkCache.get(dir);
  const out = [];
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    walkCache.set(dir, out);
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const slashed = (full + (entry.isDirectory() ? "/" : "")).split(path.sep).join("/");
    if (entry.isDirectory()) {
      if (EXCLUDE_SUBPATHS.some((s) => slashed.includes(s))) continue;
      if (MIGRATIONS_RE.test(slashed)) continue;
      out.push(...walk(full));
    } else if (entry.isFile()) {
      if (!SCAN_EXTS.has(path.extname(entry.name))) continue;
      if (isExcluded(full)) continue;
      out.push(full);
    }
  }
  walkCache.set(dir, out);
  return out;
}

function readFile(file) {
  if (readCache.has(file)) return readCache.get(file);
  let text = "";
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    text = "";
  }
  readCache.set(file, text);
  return text;
}

function gatherSourceFiles() {
  const out = [];
  for (const sub of SCAN_ROOTS) {
    const full = path.join(ROOT, sub);
    if (!fs.existsSync(full)) continue;
    out.push(...walk(full));
  }
  for (const sub of ROUTE_FILE_ROOTS) {
    const full = path.join(ROOT, sub);
    if (!fs.existsSync(full)) continue;
    for (const f of walk(full)) {
      if (NEXT_ROUTE_FILE_RE.test("/" + path.relative(ROOT, f).split(path.sep).join("/"))) out.push(f);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Heuristics.
// ---------------------------------------------------------------------------

function classify(text, file) {
  const hasFastifyRoute = /\bapp\.(get|post|put|patch|delete|head|options|all)\s*[<(]/.test(text);
  // Every export form (scripts/release/next-route-handlers.mjs), not only
  // `export async function`; with an absolute path, `export * from` too.
  const nextMethods = nextRouteHandlerMethods(text, file && path.isAbsolute(file) ? { filePath: file } : {});
  const hasNextRoute = nextMethods.length > 0;
  const hasFastifyMutate = /\bapp\.(post|put|patch|delete)\s*[<(]/.test(text);
  const hasNextMutate = nextMethods.some((m) => /^(POST|PUT|PATCH|DELETE)$/.test(m));
  return {
    hasFastifyRoute,
    hasNextRoute,
    hasRoutes: hasFastifyRoute || hasNextRoute,
    hasMutating: hasFastifyMutate || hasNextMutate,
  };
}

// Does this slice of source contain ANY identifiable persistence call?
// Accepts:
//   - drizzle: `db.insert(...)`, `db.update(...)`, `db.delete(...)`, `db.select(...)`,
//     `db.execute(...)`, `db.transaction(...)`, `db.query.*`
//   - `await db.*`, `await getDb()`, `await drizzle(...)`
//   - generic `await <ident>.(insert|update|delete|create|save|append|put|upsert|push|publish|enqueue|send|persist|store|saveJob|saveRecord|finalize|trigger|triggerOnce|run|exec|execute)(...)`
//   - `await store.<X>(...)` for any X
//   - `await fetch(...)`, `await http.<verb>(...)`, downstream service calls
//   - audited / outbox helpers
function hasPersistenceCall(text) {
  if (
    /\bdb\.\s*(?:insert|update|delete|select|execute|transaction|query)\b/.test(text) ||
    /\bawait\s+db\b/.test(text) ||
    /\bgetDb\s*\(/.test(text) ||
    /\bdrizzle\s*\(/.test(text)
  ) return true;
  // generic await <ident>.<persistence-ish>(...)
  // Verbs are matched as prefixes — e.g. `writeFile`, `sendEmail`, `processChunk`
  // all qualify.
  if (
    /\bawait\s+[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*\.(?:insert|update|delete|create|save|append|put|upsert|push|publish|enqueue|send|persist|store|finalize|trigger|run|exec|execute|cancel|approve|reject|complete|process|consume|emit|write|upload|deliver|notify|invite|register|provision|deactivate|activate|grant|revoke|invalidate|request|fetch|call|invoke|forward|relay|sync|reconcile|materialize|backfill|ingest|broadcast|record|mark|destroy|remove|add|attach|detach|claim|release|commit|mkdir|rmdir|unlink)\w*\s*\(/.test(
      text,
    )
  ) return true;
  // `await store.X(...)`, `await repo.X(...)`, `await svc.X(...)`, etc.
  if (
    /\bawait\s+(?:store|repo|repository|svc|service|client|api|handler|handle|outbox|queue|bus|publisher|driver|adapter|emitter)\.\s*\w+\s*\(/.test(
      text,
    )
  ) return true;
  // `await fetch(...)`, `await http.X(...)`
  if (/\bawait\s+(?:fetch|http|got|axios)\s*\.?\w*\s*\(/.test(text)) return true;
  // Note: emitAuditEvent / emitStatusAudit / publishAudit are audit-LOGGING
  // helpers — they persist to a SEPARATE audit-events table, NOT the entity
  // the route is supposed to durably write. We deliberately do NOT count them
  // as persistence of the route's primary entity, so a handler that does
  // `STORE.set(id, x); void emitAuditEvent({...})` is still flagged.
  // Helpers calling out to a service-layer module pattern:
  //   `await <something>Pipeline(...)`, `await <something>Job(...)`,
  //   `await <something>Email(...)`, `await run<Word>(...)`
  if (
    /\bawait\s+[a-zA-Z_$][\w$]*(?:Pipeline|Job|Workflow|Service|Adapter|Email|Notification|Report|Provision|Apply|Sync|Import|Export|Webhook|Ingest|Dispatch|Resolve|Process|Persist|Forward|Relay)\s*\(/.test(
      text,
    )
  ) return true;
  // `await runX(...)`, `await processX(...)`, `await sendX(...)`,
  // `await deliverX(...)`, `await applyX(...)`, `await discoverX(...)`,
  // `await fetchX(...)`, `await callX(...)`, `await ingestX(...)`,
  // `await recordX(...)`, etc.
  if (
    /\bawait\s+(?:run|process|send|deliver|apply|persist|emit|push|publish|enqueue|dispatch|store|save|append|put|upsert|register|finalize|broadcast|notify|handle|trigger|invoke|execute|invalidate|discover|fetch|call|ingest|sync|reconcile|materialize|forward|relay|provision|deprovision|claim|release|grant|revoke|approve|reject|finalize|complete|abort|record|insert|update|delete|create|destroy|remove|add|sign|verify|provision|attach|detach|claim|mark|set|get|load|read|write|commit)[A-Z]\w*\s*\(/.test(
      text,
    )
  ) return true;
  // CATCH-ALL for any `await <camelCaseIdentifier>(arg...)` call where the
  // identifier isn't a known pure formatter/logger. This is intentionally
  // permissive — we want to err on the side of NOT flagging.
  const awaitCallRe = /\bawait\s+([A-Za-z_$][\w$]*)\s*\(/g;
  // Known pure-helpers that do NOT persist (don't count these as persistence
  // calls). Anything else awaited is treated as a probable downstream/store op.
  const PURE_HELPERS = new Set([
    "Promise", "JSON", "sleep", "wait", "delay", "setTimeout", "import",
    "parse", "stringify", "format", "render", "renderTemplate", "compile",
    "hash", "encode", "decode", "encrypt", "decrypt", "verify", "sign",
    "validate", "normalize", "sanitize", "transform", "translate", "match",
    "test", "exec", "log", "logger", "console", "trace", "debug",
  ]);
  awaitCallRe.lastIndex = 0;
  let m;
  while ((m = awaitCallRe.exec(text)) !== null) {
    if (!PURE_HELPERS.has(m[1])) return true;
  }
  return false;
}

function lineNoFor(text, idx) {
  let n = 1;
  for (let i = 0; i < idx; i++) if (text.charCodeAt(i) === 10) n++;
  return n;
}

function isCommentLine(line) {
  const trimmed = line.trimStart();
  return (
    trimmed.startsWith("//") ||
    trimmed.startsWith("*") ||
    trimmed.startsWith("/*")
  );
}

// ---------------------------------------------------------------------------
// Structural exemptions — replace whole-file allowlisting.
//
// Each recognizer matches a specific SAFE SHAPE, so a genuine stub in the same
// file is still caught. They are intentionally STRICT (multiple co-required
// signals) so a real production route can never trip them by accident.
// ---------------------------------------------------------------------------

// (i) Env-gated test seam. A module whose routes/handlers register ONLY when a
//     *_TEST_MODE env is set AND the process is not production, and which
//     early-returns from its registrar (or serves under /api/__test__/*) when
//     test mode is off. A `{ ok: true }` from such a handler is a fixture that
//     does not exist in a deploy at all — not a production durability stub.
//     Requires ALL THREE signals so a real route cannot match by accident.
export function isEnvGatedTestSeam(text) {
  const hasTestModeEnv = /process\.env\.[A-Z][A-Z0-9_]*TEST_MODE\b/.test(text);
  const hasProdGuard =
    /NODE_ENV\s*!==\s*['"]production['"]/.test(text) ||
    /NODE_ENV\s*===\s*['"]production['"]/.test(text);
  const registersUnderGuard =
    /if\s*\(\s*!\s*\w*[Tt]est\w*[Ee]nabled\s*\(\s*\)\s*\)\s*return/.test(text) ||
    /\/api\/__test__\//.test(text);
  return hasTestModeEnv && hasProdGuard && registersUnderGuard;
}

// (ii) Live-connection / stream registry. A Map/Set whose VALUES are live
//      connection/stream/channel handles (SSE, WebSocket, EventEmitter). You
//      cannot persist an open connection, so such a registry is inherently
//      process-local and is NOT a durability stub. Matched on the declaration's
//      value type or an adjacent SSE/live-connection doc line.
const CONNECTION_TYPE_RE =
  /\b(?:LiveChannel|Channel|Stream|Connection|Socket|WebSocket|Subscriber|Subscription|Emitter|Writable|SSE|EventStream|ServerResponse|ResponseStream)\b/;
export function declIsConnectionRegistry(declContext) {
  return (
    CONNECTION_TYPE_RE.test(declContext) ||
    /text\/event-stream|server-sent|\blive (?:channel|connection|stream)s?\b|\bSSE\b/i.test(declContext)
  );
}

// (iii) Write-through cache. A store-named Map that coexists with a durable
//       write-through call `persist…(db, …)` / `save…(db, …)` for the same
//       entity — the Map is a read/write-through cache and the DB is the source
//       of truth, not a memory-only store.
export function hasWriteThroughToDb(text) {
  return /\b(?:persist|save|upsert|write|store|flush|sync)\w*\s*\(\s*db\b/.test(text);
}

// ---------------------------------------------------------------------------
// (A) Module-level in-memory STORE used as the sole storage.
//
// Detection strategy:
//   1. Find module-level (no leading indent) declarations of `new Map()`,
//      `new Set()`, `[]`, or `{}` whose identifier name looks store-like
//      (STORE, store, sessions, records, registry, queue, ...) OR is ALL_CAPS.
//   2. Confirm that the file MUTATES the collection somewhere
//      (`.set(`, `.push(`, `.delete(`, `.clear(`, `.add(` excluding
//      `.add` on a Set of strings used as enum check). Read-only enums never
//      have `.set(` / `.push(`.
//   3. Confirm the file has NO real persistence call anywhere.
//   4. Skip files explicitly marked as caches (filename or comment hint).
// ---------------------------------------------------------------------------

// Module-level (column-0) variable declarations of mutable collections.
const MODULE_DECL_RE =
  /^(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::\s*[^=;]+)?\s*=\s*(new\s+(?:Map|Set|WeakMap|WeakSet)\s*[<(]|\[\s*\]\s*;?\s*$|\{\s*\}\s*;?\s*$)/gm;

// Identifier-name heuristics: store-like names get flagged even when small.
const STORE_NAMEY_RE =
  /(?:^|[A-Z_])(?:STORE|Store|store|MAP|REGISTRY|Registry|registry|STATE|State|state|RECORDS|Records|records|ROWS|Rows|rows|ITEMS|Items|items|SESSIONS|Sessions|sessions|JOBS|Jobs|jobs|EVENTS|Events|events|REQUESTS|Requests|requests|QUEUE|Queue|queue|BUFFER|Buffer|buffer|PENDING|Pending|pending|OUTBOX|Outbox|outbox)/;

// Identifier-name heuristics: obvious caches / locks / nonces / buckets
// — never flag these as stores even if mutated.
const NEVER_STORE_RE =
  /^(?:_?(?:[A-Z]+_)?(?:[A-Z]+_)?(?:CACHE|cache|CACHES|caches|TTL|ttl|BUCKETS?|buckets?|NONCES?|nonces?|LOCKS?|locks?|HANDLERS?|handlers?|LISTENERS?|listeners?|SUBSCRIBERS?|subscribers?|CLIENTS?|clients?|TIMERS?|timers?|INFLIGHT|inflight|CONNECTIONS?|connections?|SOCKETS?|sockets?|CTX|ctx|CONTEXTS?|contexts?|FAULTS?|faults?|SEED|seed|SEEDS|seeds|DEDUPE|dedupe|DEDUPER|deduper))/;

// Lines that mutate the collection — limited to method calls. `.add(` is
// included but we further check that the collection is not a Set of string
// literals (those are sets-as-enum-check).
const COLLECTION_MUTATE_VERBS = ["set", "push", "delete", "clear", "splice", "unshift", "pop", "shift"];

function fileMutatesCollection(text, name) {
  for (const v of COLLECTION_MUTATE_VERBS) {
    const re = new RegExp(`\\b${name}\\.\\s*${v}\\s*\\(`);
    if (re.test(text)) return true;
  }
  // `.add(` is OK only if the file ALSO does `.delete(` (otherwise it's likely
  // a one-time built-up set).
  return false;
}

// Detect "the right-hand side is just a Set/Map literal of strings/numbers" —
// used as enum lookup, never mutated.
function looksLikeEnumInitializer(text, declStartIdx) {
  // Examine the next ~600 chars starting from the open paren of new Set(/Map(.
  const slice = text.slice(declStartIdx, declStartIdx + 600);
  // Match new Set(<...>) with everything inside being string/number literals.
  const m = slice.match(/new\s+(?:Set|Map)\s*(?:<[^>]+>)?\s*\(\s*(\[[\s\S]*?\])\s*\)/);
  if (!m) return false;
  const body = m[1];
  // Strip whitespace/newlines/`as` casts.
  const cleaned = body.replace(/\s+/g, " ").replace(/\s+as\s+[A-Za-z0-9_$<>\[\]]+/g, "");
  // Pure list of "..." / '...' / `...` / number / true/false separated by commas.
  return /^\[\s*(?:(?:"[^"]*"|'[^']*'|`[^`]*`|-?\d+(?:\.\d+)?|true|false)\s*(?:,\s*)?)*\]$/.test(
    cleaned,
  );
}

function scanModuleStores(file, text, findings) {
  if (!/(new\s+(?:Map|Set|WeakMap|WeakSet))|=\s*\[\s*\]|=\s*\{\s*\}/.test(text)) return;

  const rel = relativize(file);
  // Files self-describing as caches/registries — skip.
  const lowerName = rel.toLowerCase();
  if (
    lowerName.includes("/cache") ||
    lowerName.endsWith("cache.ts") ||
    lowerName.endsWith("cache.js") ||
    lowerName.endsWith("/dedupe.ts") ||
    lowerName.endsWith("rate-limit.ts") ||
    lowerName.endsWith("ratelimit.ts") ||
    lowerName.endsWith("/registry.ts") ||
    lowerName.endsWith("/redaction.ts")
  ) return;

  const lines = text.split("\n");
  const filePersists = hasPersistenceCall(text);

  MODULE_DECL_RE.lastIndex = 0;
  let m;
  while ((m = MODULE_DECL_RE.exec(text)) !== null) {
    const at = m.index;
    const name = m[1];
    const lineNo = lineNoFor(text, at);
    const lineText = lines[lineNo - 1] || "";
    if (isCommentLine(lineText)) continue;
    if (NEVER_STORE_RE.test(name)) continue;

    // Require the name be store-like OR ALL_CAPS_AND_LONG (e.g. STORE, SESSIONS).
    const looksStoreNamey = STORE_NAMEY_RE.test(name);
    const allCapsLong = /^[A-Z][A-Z0-9_]{2,}$/.test(name);
    if (!looksStoreNamey && !allCapsLong) continue;

    // Check 4-line "cache"/"TTL" context above the declaration.
    const above = lines.slice(Math.max(0, lineNo - 5), lineNo - 1).join("\n").toLowerCase();
    if (
      /\bcache\b|\bttl\b|\bdebounce\b|\bbucket\b|\brate[\s-]?limit\b|\bephemeral\b|\bsingleton\b|\bnonces?\b|\bdedupe\b|\bin-(?:process|memory) cache\b/.test(
        above,
      )
    ) continue;

    // Determine the RHS shape (Set/Map/array/object). Only Map and array shapes
    // count as "mutable storage". A Set of literal strings is enum-style.
    const rhs = m[2];
    const isSetLike = /^new\s+(?:Set|WeakSet)\b/.test(rhs);
    const isMapLike = /^new\s+(?:Map|WeakMap)\b/.test(rhs);
    const isArrayLit = /^\[\s*\]/.test(rhs);
    const isObjectLit = /^\{\s*\}/.test(rhs);

    // Skip enum-style Set of literals.
    if (isSetLike && looksLikeEnumInitializer(text, at + m[0].indexOf(rhs))) {
      continue;
    }

    // Require the file to actually MUTATE this collection.
    const mutated = fileMutatesCollection(text, name);
    if (!mutated) continue;

    // Structural exemptions (narrow, shape-based — NOT whole-file):
    // (ii) a live-connection/stream/channel registry cannot be persisted.
    const declContext = lines.slice(Math.max(0, lineNo - 4), lineNo + 1).join("\n");
    if (declIsConnectionRegistry(declContext)) continue;

    // If the file has a real persistence call somewhere, treat this as a
    // possible secondary cache — but only emit at P2 when the name is
    // overtly store-like.
    if (filePersists) {
      // (iii) a write-through cache backed by a durable persist(db, …) is a
      // cache, not duplicated state — the DB is the source of truth.
      if (hasWriteThroughToDb(text)) continue;
      if (looksStoreNamey) {
        findings.push({
          severity: "P2",
          file: rel,
          line: lineNo,
          message: `module-level mutable collection '${name}' coexists with a real DB call — verify it is a cache, not duplicated state`,
          evidence: lineText.trim().slice(0, 200),
        });
      }
      continue;
    }

    findings.push({
      severity: "P0",
      file: rel,
      line: lineNo,
      message: `module-level in-memory store '${name}' is the sole persistence in this file (no db.* / getDb() / drizzle / await store call found)`,
      evidence: lineText.trim().slice(0, 200),
    });

    // Suppress; do not emit a second-level finding for the same name.
    void isMapLike; void isArrayLit; void isObjectLit; void isSetLike;
  }
}

// ---------------------------------------------------------------------------
// (A2) Store-module singletons — a separate file whose JOB is to hold the
// in-memory state for a whole service (e.g. status-page-svc/statuspage/store.ts,
// reports-svc/store.ts). Pattern: top-level `let singleton: <X> | null = null`
// or `let <name>: <X> | null = null` and a factory `create<X>` that returns an
// object literal containing one or more `new Map()` / `new Set()`s, AND the file
// has no `db.*` / `getDb` / drizzle call.
// ---------------------------------------------------------------------------
const SINGLETON_DECL_RE =
  /^let\s+(singleton|store|state|registry|cache|memory|sessions|records)(?:\s*:\s*[^=;]+)?\s*=\s*null\s*;?\s*$/m;
const FACTORY_FN_RE =
  /^(?:export\s+)?function\s+(create\w*|build\w*|initialize\w*|init\w*|empty\w*)\s*\([^)]*\)\s*(?::\s*[A-Za-z0-9_$<>,\s\[\]]+)?\s*\{/m;

// A DB-ish module specifier: the workspace drizzle package, drizzle-orm
// itself, or a service-local db module/directory.
const DB_SPECIFIER_RE = /^@aivo\/db$|drizzle-orm|\/db\/|(?:^|\/)\.\.?\/db(?:\.js|\.ts)?$/;

/**
 * Does the file import a DB module AT RUNTIME?
 *
 * Type-only imports (`import type … from "@aivo/db"`), empty import clauses
 * (`import type {} from "@aivo/db"`), and all-inline-type clauses
 * (`import { type x } from "@aivo/db"`) are erased by the compiler — they
 * prove nothing about runtime persistence and do NOT satisfy the DB-backed
 * check. (reports-svc and status-page-svc previously used exactly such bare
 * type-only imports to slip past this scan while keeping all entity state in
 * process-local Maps.) A runtime binding import, a side-effect import, or a
 * dynamic import()/require of a DB module qualifies.
 */
function hasRuntimeDbImport(text) {
  const importRe = /import\s+(type\s+)?([^'";]*?\s+from\s+)?['"]([^'"]+)['"]/g;
  let m;
  while ((m = importRe.exec(text)) !== null) {
    const typeOnly = Boolean(m[1]);
    const clause = m[2];
    const spec = m[3];
    if (!DB_SPECIFIER_RE.test(spec)) continue;
    if (typeOnly) continue; // `import type … from` — erased at compile time
    if (clause === undefined) return true; // side-effect import runs the module
    const trimmed = clause.replace(/\s+from\s+$/, "").trim();
    if (trimmed.startsWith("{")) {
      const inner = trimmed.replace(/^\{/, "").replace(/\}$/, "").trim();
      if (inner === "") continue; // `import {} from` — no runtime binding
      const specifiers = inner.split(",").map((s) => s.trim()).filter(Boolean);
      if (specifiers.every((s) => /^type\s/.test(s))) continue; // all inline-type
    }
    return true;
  }
  const dynamicRe = /(?:\bimport\s*\(|\brequire\s*\()\s*['"]([^'"]+)['"]\s*\)/g;
  while ((m = dynamicRe.exec(text)) !== null) {
    if (DB_SPECIFIER_RE.test(m[1])) return true;
  }
  return false;
}

function scanStoreModules(file, text, findings) {
  if (!/let\s+(singleton|store|state|registry|memory|sessions|records)\b/.test(text)) return;
  if (!SINGLETON_DECL_RE.test(text)) return;
  // The file must NOT call into a real DB anywhere.
  if (hasPersistenceCall(text)) return;
  // The file must also contain a factory that returns new Map()/new Set() in
  // its object literal — to avoid flagging files that wire injected stores.
  if (!FACTORY_FN_RE.test(text)) return;
  if (!/new\s+Map\s*\(\s*\)|new\s+Set\s*\(\s*\)/.test(text)) return;
  // Skip files where the factory returns a thing that's clearly a cache.
  if (/\/cache\.|\bdeduper?\b|\bnonce\b/i.test(relativize(file))) return;
  // Allow store modules that import a service-level adapter at RUNTIME (i.e.
  // when a DB-backed impl exists side-by-side and the in-memory factory is
  // for tests only). Type-only / empty imports deliberately do not count —
  // see hasRuntimeDbImport.
  if (hasRuntimeDbImport(text)) return;
  const lines = text.split("\n");
  // Find the singleton decl line for the finding location.
  const m = text.match(SINGLETON_DECL_RE);
  if (!m) return;
  const idx = text.indexOf(m[0]);
  const lineNo = lineNoFor(text, idx);
  const rel = relativize(file);
  findings.push({
    severity: "P0",
    file: rel,
    line: lineNo,
    message: `service singleton store '${m[1]}' has no DB import — entity persistence is process-local Maps; restarts wipe state`,
    evidence: (lines[lineNo - 1] || "").trim().slice(0, 200),
  });
}

// ---------------------------------------------------------------------------
// (B) Mutating endpoint returns fake-success without a preceding persistence
// call in scope. Per-handler walk; brace-balanced extraction.
// ---------------------------------------------------------------------------
const FAKE_SUCCESS_LITERAL_RE =
  /return\s+(?:reply\s*\.\s*(?:send|code\s*\(\s*\d+\s*\)\s*\.\s*send)\s*\(\s*)?\{\s*(?:ok\s*:\s*true|success\s*:\s*true|status\s*:\s*['"](?:queued|dev_mode|pending|accepted|scheduled|ok)['"]|id\s*:\s*(?:Date\.now\s*\(\)|`[^`]*\$\{Date\.now)|messageId\s*:\s*['"][^'"]*['"]\s*,\s*status\s*:\s*['"][^'"]+['"])/;

// File-level prod-guard recognizers. These patterns mean the surrounding file
// has chosen — at module init — to make any `dev_mode` shortcut unreachable in
// production. Recognized today:
//   - `function assertEmailConfiguredInProd()` invoked from the route
//     registrar: throws on `NODE_ENV === 'production' && !isConfigured()`,
//     so the service cannot even boot with email fail-open.
//   - per-handler `emailProviderUnconfigured(reply)` helper that returns a
//     503 in production (so the subsequent `return { status: 'dev_mode' }`
//     is dead code in prod) — checked at handler scope below.
// When the file declares the startup assertion AND uses the per-handler
// guard, treat `{ status: 'dev_mode' }` returns as intentional dev-only.
const FILE_PROD_GUARD_ASSERTION_RE =
  /\bassertEmailConfiguredInProd\s*\(\s*\)/;
const FILE_PROD_GUARD_HELPER_DECL_RE =
  /function\s+emailProviderUnconfigured\s*\([^)]*\)\s*(?::\s*[^{]+)?\{\s*[\s\S]{0,400}?process\.env\.NODE_ENV[^=]{0,8}===\s*['"]production['"][\s\S]{0,200}?reply\s*\.\s*code\s*\(\s*5\d\d\s*\)\s*\.\s*send/;

function fileHasProductionEmailGuard(text) {
  // Both must be present: the boot assertion (refuses to start without
  // POSTMARK in prod) AND the per-handler 503 helper (defends against
  // mid-run regressions). This is the comms-svc shape; other services
  // following the same convention will also be recognized.
  return (
    FILE_PROD_GUARD_ASSERTION_RE.test(text) &&
    FILE_PROD_GUARD_HELPER_DECL_RE.test(text)
  );
}

// Per-handler guard recognizer — the canonical shape is
//   `const blocked = emailProviderUnconfigured(reply); if (blocked) return blocked;`
// followed (optionally) by `return { status: 'dev_mode', ... }`. When this
// guard appears in the handler scope before the dev_mode return, the dev_mode
// branch cannot be reached in production.
const HANDLER_PROD_GUARD_RE =
  /\bemailProviderUnconfigured\s*\(\s*reply\s*\)[\s\S]{0,200}?if\s*\(\s*blocked\s*\)\s*return\s+blocked\s*;?/;

// Fastify mutations and async arrows. Next.js POST/PUT/PATCH/DELETE handlers
// come from scripts/release/next-route-handlers.mjs in every export form
// (this used to match only `export async function METHOD`).
const HANDLER_BODY_OPEN_RE =
  /\b(?:app\.(?:post|put|patch|delete)\s*[<(][^{]*\{|async\s+\([^)]*\)\s*=>\s*\{)/g;

/** A Next handler's block body: a function body, or an arrow's `{ ... }`. */
function nextHandlerBlock(slice) {
  const arrow = /^\s*(?:async\s*)?\([^)]*\)\s*(?::[^=]+)?=>\s*\{/.exec(slice);
  if (arrow && slice.trimEnd().endsWith("}")) return slice.slice(arrow[0].length, slice.trimEnd().length - 1);
  return slice;
}

/**
 * Next handlers whose body lives in ANOTHER module (`export { POST } from
 * "./impl"`, `export * from "@/lib/x"`): { exportIdx, handlerSrc }. Their
 * findings are reported at the route file's export line.
 */
function externalNextBodies(text, file, methodRe) {
  if (!file || !path.isAbsolute(file)) return [];
  const out = [];
  for (const h of findNextRouteHandlers(text, { filePath: file })) {
    if (!h.sourceFile || !methodRe.test(h.method) || !h.handlerSlice) continue;
    out.push({ exportIdx: h.index, handlerSrc: nextHandlerBlock(h.handlerSlice) });
  }
  return out;
}

/**
 * Mutating handler bodies in the file, each once: { openIdx, handlerSrc } for
 * a body in this file, { exportIdx, handlerSrc, external: true } for a Next
 * handler re-exported from another module.
 */
function mutatingHandlerBodies(text, file) {
  const bodies = [];
  const seen = new Set();
  HANDLER_BODY_OPEN_RE.lastIndex = 0;
  let handlerMatch;
  while ((handlerMatch = HANDLER_BODY_OPEN_RE.exec(text)) !== null) {
    const openIdx = text.indexOf("{", handlerMatch.index + handlerMatch[0].length - 1);
    if (openIdx === -1) continue;
    const closeIdx = balanceBraces(text, openIdx);
    if (closeIdx === -1) continue;
    seen.add(openIdx + 1);
    bodies.push({ openIdx, handlerSrc: text.slice(openIdx + 1, closeIdx) });
  }
  for (const h of findNextRouteHandlers(text)) {
    if (!/^(POST|PUT|PATCH|DELETE)$/.test(h.method) || !h.handlerSlice) continue;
    const src = nextHandlerBlock(h.handlerSlice);
    const at = text.indexOf(src);
    if (at === -1 || seen.has(at)) continue;
    seen.add(at);
    bodies.push({ openIdx: at - 1, handlerSrc: src });
  }
  for (const b of externalNextBodies(text, file, /^(POST|PUT|PATCH|DELETE)$/)) bodies.push({ ...b, external: true });
  return bodies;
}

function balanceBraces(text, openBraceIdx, maxBytes = 16384) {
  let depth = 1;
  let i = openBraceIdx + 1;
  const max = Math.min(text.length, openBraceIdx + maxBytes);
  let inStr = null;
  while (i < max && depth > 0) {
    const c = text[i];
    if (inStr) {
      if (c === "\\") { i += 2; continue; }
      if (c === inStr) inStr = null;
    } else if (c === '"' || c === "'" || c === "`") {
      inStr = c;
    } else if (c === "/" && text[i + 1] === "/") {
      const nl = text.indexOf("\n", i);
      i = nl === -1 ? max : nl;
      continue;
    } else if (c === "/" && text[i + 1] === "*") {
      const close = text.indexOf("*/", i + 2);
      i = close === -1 ? max : close + 2;
      continue;
    } else if (c === "{") depth++;
    else if (c === "}") { depth--; if (depth === 0) break; }
    i++;
  }
  return depth === 0 ? i : -1;
}

function scanMutatingFakeSuccess(file, text, findings, klass) {
  if (!klass.hasMutating) return;
  // Structural exemption (not whole-file): an env-gated test seam's handlers do
  // not exist in a deploy, so their `{ ok: true }` fixtures are not prod stubs.
  if (isEnvGatedTestSeam(text)) return;
  const bodies = mutatingHandlerBodies(text, file);
  // A re-exported handler's body lives in another module: prefilter on it too.
  const scanned = [text, ...bodies.filter((b) => b.external).map((b) => b.handlerSrc)].join("\n");
  if (
    !/\{\s*(?:ok|success)\s*:\s*true|status\s*:\s*['"](?:queued|dev_mode|pending|accepted|scheduled)['"]|id\s*:\s*Date\.now\b/.test(
      scanned,
    )
  ) return;

  // Whole-file recognizer: if the file declares both a boot-time
  // `assertEmailConfiguredInProd()` assertion AND a per-handler
  // `emailProviderUnconfigured(reply)` 503 helper, every `dev_mode` shortcut
  // in this file is unreachable in production by construction. This is the
  // comms-svc shape — confirmed safe.
  const fileGuardedForDevMode = fileHasProductionEmailGuard(text);

  const lines = text.split("\n");
  for (const { openIdx, exportIdx, external, handlerSrc } of bodies) {
    const reGlobal = new RegExp(FAKE_SUCCESS_LITERAL_RE.source, "g");
    let rm;
    while ((rm = reGlobal.exec(handlerSrc)) !== null) {
      const matchAt = rm.index;
      const before = handlerSrc.slice(0, matchAt);
      if (hasPersistenceCall(before)) continue;
      // A re-exported body is reported at this file's export line, with the
      // matched line of the module it comes from as evidence.
      const absLine = external ? lineNoFor(text, exportIdx) : lineNoFor(text, openIdx + 1 + matchAt);
      const lineText = external
        ? handlerSrc.split("\n")[lineNoFor(handlerSrc, matchAt) - 1] || ""
        : lines[absLine - 1] || "";
      if (isCommentLine(lineText)) continue;

      // Recognize the per-handler prod guard: when the same handler scope
      // calls `emailProviderUnconfigured(reply)` and short-circuits in
      // production, any subsequent `return { status: 'dev_mode', ... }` is
      // dead code in production. Combined with the file-level boot
      // assertion, this is the verified comms-svc pattern and is NOT a
      // stub.
      const isDevMode = /dev_mode/.test(rm[0]);
      if (isDevMode && fileGuardedForDevMode && HANDLER_PROD_GUARD_RE.test(before)) {
        continue;
      }

      // dev_mode returns gated on `!isConfigured()` / `if (process.env.NODE_ENV !== 'production')`
      // are STILL real defects (visible in non-production deploys), but bump to P1
      // if the SAME handler has a downstream persistence call after this return —
      // that means this is the "dev shortcut" branch only.
      const after = handlerSrc.slice(matchAt + rm[0].length);
      let severity = "P0";
      if (isDevMode && hasPersistenceCall(after)) {
        severity = "P1";
      }

      findings.push({
        severity,
        file: relativize(file),
        line: absLine,
        message: "mutating endpoint returns fake-success literal with no preceding persistence call (db / store / queue / downstream fetch)",
        evidence: lineText.trim().slice(0, 200),
      });
    }
  }
}

// ---------------------------------------------------------------------------
// (C) Stub markers.
// ---------------------------------------------------------------------------
const NOT_IMPL_RE =
  /throw\s+new\s+Error\s*\(\s*['"`](?:Not\s+implemented|TODO[: ]|FIXME[: ]|stub|Unimplemented|NOT[_\s]IMPLEMENTED)/i;
const NOT_IMPL_ERR_RE = /\bNotImplementedError\b/;
const STATUS_501_RE =
  /\b(?:reply|res|response)\s*\.\s*(?:code|status)\s*\(\s*501\s*\)|\b501\s*,\s*['"]Not\s+Implemented['"]|status:\s*501\b|statusCode:\s*501\b/;

function scanStubMarkers(file, text, findings) {
  const lines = text.split("\n");
  for (const [re, msg] of [
    [NOT_IMPL_RE, "production code throws 'Not implemented' / stub error"],
    [NOT_IMPL_ERR_RE, "production code references NotImplementedError"],
    [STATUS_501_RE, "production route returns 501 Not Implemented"],
  ]) {
    const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
    g.lastIndex = 0;
    let m;
    while ((m = g.exec(text)) !== null) {
      const lineNo = lineNoFor(text, m.index);
      const lineText = lines[lineNo - 1] || "";
      if (isCommentLine(lineText)) continue;
      findings.push({
        severity: "P1",
        file: relativize(file),
        line: lineNo,
        message: msg,
        evidence: lineText.trim().slice(0, 200),
      });
    }
  }
}

// ---------------------------------------------------------------------------
// (D) Read endpoint whose body is essentially `return [] / {} / null`.
// ---------------------------------------------------------------------------
// Fastify `app.get(... {`. Next.js GET handlers come from
// scripts/release/next-route-handlers.mjs, in every export form (this used to
// match only `export async function GET`).
const READ_HANDLER_OPEN_RE = /\bapp\.get\s*[<(][^{]*\{/g;

function readHandlerBodies(text, file) {
  const bodies = [];
  READ_HANDLER_OPEN_RE.lastIndex = 0;
  let handlerMatch;
  while ((handlerMatch = READ_HANDLER_OPEN_RE.exec(text)) !== null) {
    const openIdx = text.indexOf("{", handlerMatch.index + handlerMatch[0].length - 1);
    if (openIdx === -1) continue;
    const closeIdx = balanceBraces(text, openIdx);
    if (closeIdx === -1) continue;
    bodies.push({ openIdx, handlerSrc: text.slice(openIdx + 1, closeIdx) });
  }
  for (const h of findNextRouteHandlers(text)) {
    if (h.method !== "GET" || !h.handlerSlice) continue;
    const src = nextHandlerBlock(h.handlerSlice);
    const at = text.indexOf(src);
    bodies.push({ openIdx: (at === -1 ? h.index : at) - 1, handlerSrc: src });
  }
  for (const b of externalNextBodies(text, file, /^GET$/)) bodies.push({ ...b, external: true });
  return bodies;
}

function scanEmptyReadHandlers(file, text, findings, klass) {
  if (!klass.hasRoutes) return;
  if (isEnvGatedTestSeam(text)) return;
  const bodies = readHandlerBodies(text, file);
  // A re-exported handler's body lives in another module: prefilter on it too.
  const scanned = [text, ...bodies.filter((b) => b.external).map((b) => b.handlerSrc)].join("\n");
  // (`\b` after `]` / `}` never matches before `;`: only `null` used to pass.)
  if (!/return\s+(?:\[\s*\]|\{\s*\}|null\b)/.test(scanned)) return;
  const lines = text.split("\n");
  for (const { openIdx, exportIdx, external, handlerSrc } of bodies) {
    const stripped = handlerSrc
      .replace(/\/\/[^\n]*/g, "")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .trim();
    const stmts = (stripped.match(/;/g) || []).length;
    const rawLines = handlerSrc.split("\n").length;
    if (rawLines <= 3) continue;
    if (hasPersistenceCall(handlerSrc)) continue;
    if (/\bstore\.|\bfetch\(|\bclient\.|\bsvc\.|\bapi\.|\bservice\.|\brepo\.|\bregistry\./.test(stripped))
      continue;
    const m = stripped.match(/return\s+(\[\s*\]|\{\s*\}|null)\s*;?\s*$/);
    if (!m) continue;
    if (stmts > 3) continue;
    const absLine = external ? lineNoFor(text, exportIdx) : lineNoFor(text, openIdx + 1 + (handlerSrc.length - 1));
    const lineText = external ? `${m[0].trim()}` : lines[absLine - 1] || "";
    findings.push({
      severity: "P1",
      file: relativize(file),
      line: absLine,
      message: `read endpoint returns empty literal '${m[1].replace(/\s+/g, "")}' as its entire body with no persistence call`,
      evidence: lineText.trim().slice(0, 200),
    });
  }
}

// ---------------------------------------------------------------------------
// (E) Fixtures / mock / sample-data imports inside a route file.
// ---------------------------------------------------------------------------
const FIXTURES_IMPORT_RE =
  /\bimport\s+(?:[\w*\s,{}]+\s+from\s+)?["'`]([^"'`]*(?:\/|^)(?:fixtures?|mocks?|sample-data|sampleData|seed-demo|seedDemo|fakeData|stub-data)(?:\.[a-z]+)?(?:\/[^"'`]*)?|@\/[^"'`]*(?:fixtures?|mocks?))["'`]/g;

function scanFixturesImports(file, text, findings) {
  if (!/(?:fixtures?|mocks?|sample-?data|stub-data|seed-?demo|fakeData)/i.test(text)) return;
  const lines = text.split("\n");
  FIXTURES_IMPORT_RE.lastIndex = 0;
  let m;
  while ((m = FIXTURES_IMPORT_RE.exec(text)) !== null) {
    const lineNo = lineNoFor(text, m.index);
    const lineText = lines[lineNo - 1] || "";
    if (isCommentLine(lineText)) continue;
    findings.push({
      severity: "P1",
      file: relativize(file),
      line: lineNo,
      message: `production route imports from a fixtures/mock/sample-data module ('${m[1]}')`,
      evidence: lineText.trim().slice(0, 200),
    });
  }
}

// ---------------------------------------------------------------------------
// (F) queueMicrotask / setImmediate / setTimeout(_,0) used to fake background
// work inside a route handler.
// ---------------------------------------------------------------------------
const FAKE_ASYNC_RE =
  /\b(queueMicrotask|setImmediate|setTimeout)\s*\(/g;

function scanFakeAsync(file, text, findings, klass) {
  if (!klass.hasRoutes) return;
  if (!/queueMicrotask|setImmediate|setTimeout/.test(text)) return;
  const lines = text.split("\n");
  FAKE_ASYNC_RE.lastIndex = 0;
  let m;
  while ((m = FAKE_ASYNC_RE.exec(text)) !== null) {
    const name = m[1];
    // For setTimeout, only flag when the delay is 0 or omitted.
    if (name === "setTimeout") {
      // Find the closing paren or the second arg.
      const sliceAhead = text.slice(m.index, m.index + 240);
      // Match setTimeout(<fn>, 0)
      if (!/setTimeout\s*\([^,]+,\s*0\s*\)/.test(sliceAhead)) continue;
    }
    const lineNo = lineNoFor(text, m.index);
    const lineText = lines[lineNo - 1] || "";
    if (isCommentLine(lineText)) continue;

    // Forgive if a queue.add / publish / enqueue / outbox call appears in same
    // handler scope (within +-600 chars).
    const around = text.slice(Math.max(0, m.index - 500), m.index + 600);
    if (
      /\b(?:queue\.add|publishEvent|enqueue|outbox\.append|publishMessage|sendMessage|store\.\w+\s*\(|repo\.\w+\s*\(|svc\.\w+\s*\(|writeRows?\s*\(|persist\w+\s*\(|saveJob\b|upsertLearners\b)/.test(
        around,
      )
    ) continue;
    // Forgive if there's an "await ... store/db" call after setImmediate
    // (the timer is just to defer; the body still does real work).
    if (
      /setImmediate\s*\(\s*\(\s*\)\s*=>\s*\{\s*[\s\S]{0,2500}?await\s+\w+\.\s*(?:upsert|save|insert|update|delete|persist|store|run|execute|process|finalize|trigger|sendEmail|publish|enqueue|add)\s*\(/.test(
        text.slice(m.index, m.index + 3500),
      )
    ) continue;
    findings.push({
      severity: "P2",
      file: relativize(file),
      line: lineNo,
      message: `'${name}' used inside a route file to fake background work — no real queue/outbox call nearby`,
      evidence: lineText.trim().slice(0, 200),
    });
  }
}

// ---------------------------------------------------------------------------
// (G) In-memory SQLite / PGlite outside tests.
// ---------------------------------------------------------------------------
const IN_MEMORY_DB_RE =
  /\bbetter-sqlite3\b|['"`]:memory:['"`]|\bnew\s+PGlite\s*\(\s*\)|\bcreatePglite\s*\(\s*\)/g;

function scanInMemoryDb(file, text, findings) {
  if (!/better-sqlite3|:memory:|PGlite|pglite/.test(text)) return;
  const lines = text.split("\n");
  IN_MEMORY_DB_RE.lastIndex = 0;
  let m;
  while ((m = IN_MEMORY_DB_RE.exec(text)) !== null) {
    const lineNo = lineNoFor(text, m.index);
    const lineText = lines[lineNo - 1] || "";
    if (isCommentLine(lineText)) continue;
    // Suppress matches in conditional / dev-only blocks where another arm
    // wires the real DB. Look up ~6 lines: if we see `process.env.DATABASE_URL`
    // or `NODE_ENV` in the immediate context, skip (the literal is gated).
    const above = lines.slice(Math.max(0, lineNo - 8), lineNo - 1).join("\n");
    if (/process\.env\.(?:DATABASE_URL|NODE_ENV|PGLITE_DATA_DIR)/.test(above)) continue;
    findings.push({
      severity: "P1",
      file: relativize(file),
      line: lineNo,
      message: "in-memory database backing detected in production scope (better-sqlite3 / :memory: / new PGlite())",
      evidence: lineText.trim().slice(0, 200),
    });
  }
}

// ---------------------------------------------------------------------------
// Drive.
// ---------------------------------------------------------------------------
const findings = [];

function dedupeAndSort(arr) {
  const seen = new Set();
  const out = [];
  for (const f of arr) {
    const key = `${f.severity}|${f.file}|${f.line}|${f.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    let dropped = false;
    for (const a of ALLOW_LINE_SUBSTRINGS) {
      if (f.evidence && f.evidence.includes(a)) { dropped = true; break; }
    }
    if (dropped) continue;
    out.push(f);
  }
  out.sort((a, b) => {
    const sev = { P0: 0, P1: 1, P2: 2, P3: 3 };
    if (sev[a.severity] !== sev[b.severity]) return sev[a.severity] - sev[b.severity];
    if (a.file !== b.file) return a.file < b.file ? -1 : 1;
    return a.line - b.line;
  });
  return out;
}

function scanFile(file) {
  const text = readFile(file);
  if (!text) return;
  const klass = classify(text, file);
  scanModuleStores(file, text, findings);
  scanStoreModules(file, text, findings);
  scanMutatingFakeSuccess(file, text, findings, klass);
  scanStubMarkers(file, text, findings);
  scanEmptyReadHandlers(file, text, findings, klass);
  scanFixturesImports(file, text, findings);
  scanFakeAsync(file, text, findings, klass);
  scanInMemoryDb(file, text, findings);
}

/**
 * Scan a single file's TEXT and return its findings — the same pipeline
 * scanFile runs, but pure (no shared state, no disk). `file` is a path used
 * only to derive the reported relative path / name heuristics; pass a path
 * UNDER the repo root (e.g. `${ROOT}/services/x/src/routes/foo.ts`). Exported
 * for the mutation tests in scripts/__tests__/.
 */
export function scanText(file, text) {
  const out = [];
  const klass = classify(text, file);
  scanModuleStores(file, text, out);
  scanStoreModules(file, text, out);
  scanMutatingFakeSuccess(file, text, out, klass);
  scanStubMarkers(file, text, out);
  scanEmptyReadHandlers(file, text, out, klass);
  scanFixturesImports(file, text, out);
  scanFakeAsync(file, text, out, klass);
  scanInMemoryDb(file, text, out);
  return out;
}

/**
 * The audited root — exported so tests can build fixture paths under it. On
 * import this is always the checkout; --repo applies to a direct run only.
 */
export const REPO_ROOT = ROOT;

function run() {
  const files = gatherSourceFiles();
  for (const file of files) scanFile(file);

  const deduped = dedupeAndSort(findings);
  const summary = { total: deduped.length, p0: 0, p1: 0, p2: 0, p3: 0 };
  for (const f of deduped) summary[f.severity.toLowerCase()]++;

  const report = { script: SCRIPT_NAME, ran_at: null, findings: deduped, summary };

  try { fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true }); } catch {}
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(report, null, 2) + "\n", "utf8");

  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else {
    if (!QUIET) {
      console.log(`check-persistence-stubs — scanning ${files.length} route/service files`);
    }
    for (const f of report.findings) {
      console.log(`[${f.severity}] ${f.file}:${f.line}  ${f.message}`);
      if (f.evidence) console.log(`    > ${f.evidence}`);
    }
    const fail = summary.p0 + summary.p1 > 0;
    const verdict = fail ? "FAIL" : "PASS";
    console.log(
      `${verdict}: total=${summary.total} P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3}`,
    );
  }

  process.exit(summary.p0 + summary.p1 > 0 ? 1 : 0);
}

// Only scan + exit when invoked directly (CI). When imported (mutation tests)
// the module exposes scanText / recognizers without running or exiting.
if (INVOKED_DIRECTLY) {
  run();
}
