#!/usr/bin/env node
// =============================================================================
// verify-audit-chain.mjs
// -----------------------------------------------------------------------------
// Content + linkage verification of a RESTORED `audit_events` hash chain.
// Called by the restore drill (infra/backup/verify-restore.sh, step 5) inside
// the backup-dr image, against the recovered database only. Node builtins
// only: it is baked into the image next to the drill script and runs with no
// network, no install step and no access to any other database.
//
// Why this exists (PR #443 review, discussion_r4570222292): a linkage-only
// check (each row's prev_hash equals the previous row's hash) passes a
// restored row whose CONTENT was altered while hash/prev_hash were left
// alone. This verifier recomputes every hashed row's hash from its content.
//
// The hash is the platform's canonical event hash:
//   packages/security/src/audit-chain.ts  computeAuditHash / canonicalize
//   packages/db/src/audit-append.ts       appendAudit (the only writer)
//     hash = sha256( prevHash || canonicalJSON(payload) ), genesis prevHash ""
// `canonicalize` / `computeAuditHash` below are a line-for-line mirror of that
// implementation (the image carries no workspace packages). The mirror is
// pinned to the canonical one by
// packages/db/src/__tests__/restore-audit-chain-verifier.db.test.ts, which
// builds chains with the REAL appendAudit in real PostgreSQL and requires
// this file to verify them, and by the known-answer vectors in `self-test`
// (run at image build time).
//
// Which keys are hashed — DERIVED, not a fixed profile. appendAudit hashes
// `Object.keys(row)` of whatever the caller passed, and the callers do not
// agree on one key set (8 keys, 9 with onBehalfOfId, 6 without
// ipAddress/userAgent, 5 without tenantId, some without details …). A single
// fixed profile would report genuine rows as altered. For every row the key
// set is derived the way the append produced it:
//   - a column holding anything other than what an OMITTED key stores (NULL;
//     `{}` for `details`, the column default) was passed by the writer and is
//     ALWAYS hashed with its stored value;
//   - a column holding exactly the omitted-key value was either omitted or
//     passed explicitly as that value (null / {}) — both store the same row,
//     so both are tried.
// A row verifies iff SOME such key set reproduces the stored hash, i.e. iff
// the canonical append, given a row with those keys, would have written
// exactly this content and this hash. Changing any hashed value (to another
// value, to NULL, or from NULL) can not be reproduced by any derived set.
//
// One spelling the database normalises is modelled as well: the hash covers
// the value the WRITER passed, while a uuid column stores PostgreSQL's
// canonical lower-case form of it. A writer that passed a uuid in upper case
// (an id echoed from a client that upper-cases uuids) therefore hashed a
// spelling the table no longer holds. Only when no key set matches the stored
// spelling, the upper-case spelling of each uuid column is tried too. That
// accepts nothing a changed row could use — the stored uuid is the same uuid
// either way — and such rows are counted (`upperCaseUuidRows`). Other
// non-canonical uuid spellings (mixed case, braces, no hyphens) and values of
// a type the column does not hold (a number passed for a varchar column) are
// NOT modelled: such a row is reported as `content-hash`.
//
// Shape: this verifier understands exactly ONE table shape — the platform
// services' `audit_events` (packages/db/src/schema/audit.ts: one table-wide
// chain ordered by the bigserial `seq`, genesis ""). That is the shape of the
// database the drill restores (RECOVERY_DB=aivo). The web BFF keeps a
// differently shaped `audit_events` in its OWN database (apps/web: per-tenant
// chain, integer per-tenant seq, 'GENESIS' seed, a different hash); that
// shape — and any other — is REFUSED by the default `check-shape`, never
// mis-verified. The web chain has its own profile (`--profile aivo_web`,
// P8; see "profile aivo_web" below).
//
// Not detectable by any unanchored chain (unchanged limitation, stated so it
// is not mistaken for coverage): removal of rows from the TAIL of the chain,
// and a rewrite of a row together with every later row's hash.
//
// Output discipline: stdout carries ONE JSON summary (counts, seq numbers,
// row ids, check names, hashed key NAMES). Diagnostics on stderr carry the
// same. No row content, tenant/user identifier, address, user agent or hash
// value is ever written anywhere, including on malformed input.
//
// CLI:
//   verify-audit-chain.mjs export-sql
//       print the row-export query the drill must pipe into `verify`
//   verify-audit-chain.mjs check-shape        < "column:data_type" lines
//       exit 0 when the table is the understood shape, 3 otherwise
//   verify-audit-chain.mjs verify --expect-rows N [--max-failures M]  < rows
//       exit 0 intact · 1 corruption found · 2 could not verify (fail closed)
//   verify-audit-chain.mjs self-test
//       known-answer vectors + tamper detection; exit 0 only when all hold
// =============================================================================

import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

// ── canonical event hash (mirror of packages/security/src/audit-chain.ts) ────

/** Stable canonical JSON: keys sorted, undefined dropped, no whitespace. */
export function canonicalize(value) {
  return JSON.stringify(sortValue(value));
}

function sortValue(v) {
  if (Array.isArray(v)) return v.map(sortValue);
  if (v && typeof v === "object" && !(v instanceof Date)) {
    const out = {};
    for (const k of Object.keys(v).sort()) {
      if (v[k] === undefined) continue;
      out[k] = sortValue(v[k]);
    }
    return out;
  }
  if (v instanceof Date) return v.toISOString();
  return v;
}

/** sha256(prevHash || canonicalJSON(payload)); prevHash "" for the genesis row. */
export function computeAuditHash(prevHash, payload) {
  const prev = prevHash ?? "";
  const body = canonicalize(payload);
  return createHash("sha256").update(prev).update(body).digest("hex");
}

// ── the one table shape this verifier understands ────────────────────────────

/**
 * packages/db `audit_events` (drizzle 0000 + 0005_audit_immutability), as
 * information_schema.columns reports it. A value is the list of accepted
 * data types. `created_at` is neither hashed nor read, so both timestamp
 * flavours are accepted; every other column is exact.
 */
export const AUDIT_EVENTS_SHAPE = Object.freeze({
  id: ["uuid"],
  seq: ["bigint"],
  tenant_id: ["uuid"],
  user_id: ["uuid"],
  on_behalf_of_id: ["uuid"],
  event_type: ["character varying"],
  resource_type: ["character varying"],
  resource_id: ["character varying"],
  details: ["jsonb"],
  ip_address: ["character varying"],
  user_agent: ["text"],
  prev_hash: ["character varying"],
  hash: ["character varying"],
  created_at: ["timestamp without time zone", "timestamp with time zone"],
});

/**
 * Hashable columns: the drizzle field name the writers pass to appendAudit
 * (the key that is hashed) and the column that stores it. `event_type` is
 * NOT NULL without a default, so every writer passed it.
 */
export const HASHED_COLUMNS = Object.freeze([
  { key: "tenantId", column: "tenant_id" },
  { key: "userId", column: "user_id" },
  { key: "onBehalfOfId", column: "on_behalf_of_id" },
  { key: "eventType", column: "event_type" },
  { key: "resourceType", column: "resource_type" },
  { key: "resourceId", column: "resource_id" },
  { key: "details", column: "details" },
  { key: "ipAddress", column: "ip_address" },
  { key: "userAgent", column: "user_agent" },
]);

const BIT = Object.freeze(Object.fromEntries(HASHED_COLUMNS.map((c, i) => [c.key, 1 << i])));
const ALL_KEYS_MASK = (1 << HASHED_COLUMNS.length) - 1;
const maskOf = (keys) => keys.reduce((m, k) => m | BIT[k], 0);

/**
 * Key sets the audit writers on main actually pass, most frequent first.
 * This is ONLY a search order: every derived key set is tried (see header),
 * so a writer that is not listed here still verifies — just a few hashes
 * later. Nothing is accepted because of this list.
 */
const SEARCH_ORDER = Object.freeze([
  ALL_KEYS_MASK & ~BIT.onBehalfOfId,
  ALL_KEYS_MASK,
  maskOf(["tenantId", "userId", "eventType", "resourceType", "resourceId", "details"]),
  maskOf(["userId", "eventType", "resourceType", "resourceId", "details"]),
  maskOf(["tenantId", "userId", "eventType", "resourceType", "resourceId"]),
  maskOf(["tenantId", "userId", "onBehalfOfId", "eventType", "resourceType", "resourceId", "details"]),
  maskOf(["tenantId", "userId", "eventType", "resourceType", "resourceId", "ipAddress", "userAgent"]),
]);

/**
 * uuid-typed hashed columns. PostgreSQL stores a uuid in its canonical
 * lower-case form whatever spelling the writer passed (and hashed).
 */
const UUID_COLUMNS = Object.freeze(["tenant_id", "user_id", "on_behalf_of_id"]);

/** Columns the export query emits, in order. */
const ROW_KEYS = Object.freeze(["seq", "id", ...HASHED_COLUMNS.map((c) => c.column), "prev_hash", "hash"]);

/**
 * The row-export query. One JSON object per row, ordered by the chain order
 * `(seq, id)` on the real bigint/uuid columns. seq and the uuid columns are
 * emitted as text (no numeric precision loss, no client-side formatting);
 * `details` is embedded as the stored jsonb. It must start with SELECT so
 * psql's FETCH_COUNT streams it through a cursor instead of buffering the
 * whole table.
 */
export const EXPORT_SQL =
  "SELECT json_build_object(" +
  "'seq', e.seq::text, 'id', e.id::text, " +
  "'tenant_id', e.tenant_id::text, 'user_id', e.user_id::text, 'on_behalf_of_id', e.on_behalf_of_id::text, " +
  "'event_type', e.event_type, 'resource_type', e.resource_type, 'resource_id', e.resource_id, " +
  "'details', e.details, 'ip_address', e.ip_address, 'user_agent', e.user_agent, " +
  "'prev_hash', e.prev_hash, 'hash', e.hash)::text " +
  "FROM audit_events e ORDER BY e.seq, e.id;";

const HEX64 = /^[0-9a-f]{64}$/;
const SEQ_RE = /^[0-9]{1,19}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const IDENT_RE = /^[a-z_][a-z0-9_]{0,62}$/;
const TYPE_RE = /^[a-z][a-z ]{0,48}$/;
export const DEFAULT_MAX_FAILURES = 1000;
const SAMPLE_LIMIT = 20;

export const CHECKS = Object.freeze([
  "content-hash", // stored hash is not the canonical hash of the row's content
  "prev-hash-link", // prev_hash is not the previous hashed row's hash (removed / relinked / re-hashed row)
  "chain-head", // the first hashed row does not start from the genesis ""
  "unhashed-after-chain-start", // a row without a hash inside the chain
  "malformed-hash", // hash / prev_hash is not a sha256 hex digest (or a prev_hash without a hash)
  "duplicate-seq", // two rows share a chain position
]);

/** Thrown for input this verifier refuses to judge. The message never carries row content. */
export class CannotVerify extends Error {
  constructor(reason) {
    super(reason);
    this.name = "CannotVerify";
  }
}

// ── shape check ──────────────────────────────────────────────────────────────

const safeIdent = (v) => (typeof v === "string" && IDENT_RE.test(v) ? v : "<non-identifier>");
const safeType = (v) => (typeof v === "string" && TYPE_RE.test(v) ? v : "<type>");
const capList = (items) => (items.length > 12 ? `${items.slice(0, 12).join(", ")}, … (${items.length} total)` : items.join(", "));

/**
 * Compare the live column list with the understood shape.
 * `columns`: Map / object of column name → information_schema data_type.
 * Returns { ok: true } or { ok: false, problems: [text…] } (schema names only).
 */
export function checkShape(columns) {
  const live = columns instanceof Map ? columns : new Map(Object.entries(columns));
  const missing = [];
  const mistyped = [];
  const unexpected = [];
  for (const [name, accepted] of Object.entries(AUDIT_EVENTS_SHAPE)) {
    if (!live.has(name)) missing.push(name);
    else if (!accepted.includes(live.get(name))) mistyped.push(`${name} is ${safeType(live.get(name))} (expected ${accepted.join(" or ")})`);
  }
  for (const name of live.keys()) {
    if (!Object.hasOwn(AUDIT_EVENTS_SHAPE, name)) unexpected.push(safeIdent(name));
  }
  const problems = [];
  if (missing.length) problems.push(`missing column(s): ${capList(missing)}`);
  if (unexpected.length) problems.push(`unexpected column(s): ${capList(unexpected.sort())}`);
  if (mistyped.length) problems.push(`type mismatch: ${capList(mistyped)}`);
  return problems.length ? { ok: false, problems } : { ok: true };
}

/** Parse `column:data_type` lines (the drill's information_schema query). */
export function parseShapeLines(text) {
  const columns = new Map();
  for (const raw of String(text).split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const at = line.indexOf(":");
    if (at <= 0) throw new CannotVerify("shape input is not `column:data_type` lines");
    const name = line.slice(0, at);
    if (columns.has(name)) throw new CannotVerify("shape input names a column twice");
    columns.set(name, line.slice(at + 1));
  }
  if (columns.size === 0) throw new CannotVerify("shape input is empty — audit_events has no columns in the inspected schema");
  return columns;
}

// ── row verification ─────────────────────────────────────────────────────────

function isOmittedValue(key, value) {
  if (key === "eventType") return false; // NOT NULL, no default: always passed
  if (key === "details") {
    // The column default. An explicit NULL is NOT the default: a writer that
    // omitted `details` stored `{}`.
    return value !== null && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 0;
  }
  return value === null;
}

function payloadFor(mask, row) {
  const payload = {};
  for (let i = 0; i < HASHED_COLUMNS.length; i += 1) {
    if (mask & (1 << i)) payload[HASHED_COLUMNS[i].key] = row[HASHED_COLUMNS[i].column];
  }
  return payload;
}

/**
 * Find a derived key set whose canonical hash equals the stored one.
 * Returns the key-set bit mask, or -1 when no derived set reproduces it.
 */
export function matchKeySet(row, prevHash) {
  let required = 0;
  let optional = 0;
  for (let i = 0; i < HASHED_COLUMNS.length; i += 1) {
    const { key, column } = HASHED_COLUMNS[i];
    if (isOmittedValue(key, row[column])) optional |= 1 << i;
    else required |= 1 << i;
  }
  const admissible = (mask) => (mask & required) === required && (mask & ~(required | optional)) === 0;
  for (const mask of SEARCH_ORDER) {
    if (admissible(mask) && computeAuditHash(prevHash, payloadFor(mask, row)) === row.hash) return mask;
  }
  // Every other subset of the omitted-or-explicit columns.
  let sub = optional;
  for (;;) {
    const mask = required | sub;
    if (!SEARCH_ORDER.includes(mask) && computeAuditHash(prevHash, payloadFor(mask, row)) === row.hash) return mask;
    if (sub === 0) break;
    sub = (sub - 1) & optional;
  }
  return -1;
}

/**
 * Match a row against its stored spelling first, then — only if that fails —
 * against the upper-case spelling of its uuid columns (see header).
 * Returns { mask, upperCaseUuid } or null when nothing reproduces the hash.
 */
export function matchRow(row, prevHash) {
  const mask = matchKeySet(row, prevHash);
  if (mask >= 0) return { mask, upperCaseUuid: false };
  const cased = UUID_COLUMNS.filter((c) => typeof row[c] === "string" && UUID_RE.test(row[c]) && row[c] !== row[c].toUpperCase());
  for (let sub = 1; sub < 1 << cased.length; sub += 1) {
    const variant = { ...row };
    for (let i = 0; i < cased.length; i += 1) {
      if (sub & (1 << i)) variant[cased[i]] = row[cased[i]].toUpperCase();
    }
    const m = matchKeySet(variant, prevHash);
    if (m >= 0) return { mask: m, upperCaseUuid: true };
  }
  return null;
}

const keySetName = (mask) =>
  HASHED_COLUMNS.filter((_, i) => mask & (1 << i))
    .map((c) => c.key)
    .join(",");

function validateRowObject(row, lineNo) {
  const where = `row ${lineNo}`;
  if (row === null || typeof row !== "object" || Array.isArray(row)) throw new CannotVerify(`${where} is not a JSON object`);
  const keys = Object.keys(row);
  if (keys.length !== ROW_KEYS.length || !ROW_KEYS.every((k) => Object.hasOwn(row, k))) {
    throw new CannotVerify(`${where} does not carry exactly the exported columns — not the output of the export query`);
  }
  if (typeof row.seq !== "string" || !SEQ_RE.test(row.seq)) throw new CannotVerify(`${where} has no decimal seq`);
  if (typeof row.id !== "string") throw new CannotVerify(`${where} has no id`);
  if (typeof row.event_type !== "string") throw new CannotVerify(`${where} has no event_type (NOT NULL in the understood shape)`);
  for (const k of ["tenant_id", "user_id", "on_behalf_of_id", "resource_type", "resource_id", "ip_address", "user_agent", "prev_hash", "hash"]) {
    if (row[k] !== null && typeof row[k] !== "string") throw new CannotVerify(`${where}: column ${k} is neither text nor NULL`);
  }
}

/** Streaming chain walker: push rows in `(seq, id)` order, then finish(). */
export class ChainWalker {
  constructor({ maxFailures = DEFAULT_MAX_FAILURES } = {}) {
    this.maxFailures = maxFailures;
    this.rows = 0;
    this.hashedRows = 0;
    this.preChainUnhashedRows = 0;
    this.seqGaps = 0;
    this.upperCaseUuidRows = 0;
    this.firstSeq = null;
    this.lastSeq = null;
    this.failures = Object.fromEntries(CHECKS.map((c) => [c, 0]));
    this.failureTotal = 0;
    this.failedRows = 0;
    this.sample = [];
    this.keySets = new Map();
    this.truncated = false;
    this._started = false;
    this._prev = "";
    this._afterUnhashed = false;
    this._lastSeqBig = null;
    this._rowFailed = false;
  }

  _fail(check, row) {
    this.failures[check] += 1;
    this.failureTotal += 1;
    if (!this._rowFailed) {
      this._rowFailed = true;
      this.failedRows += 1;
    }
    if (this.sample.length < SAMPLE_LIMIT) {
      this.sample.push({ seq: row.seq, id: UUID_RE.test(row.id) ? row.id : null, check });
    }
    if (this.failureTotal >= this.maxFailures) this.truncated = true;
  }

  push(row) {
    this.rows += 1;
    validateRowObject(row, this.rows);
    this._rowFailed = false;
    const seq = BigInt(row.seq);
    if (this._lastSeqBig !== null) {
      if (seq < this._lastSeqBig) throw new CannotVerify(`row ${this.rows} is out of (seq, id) order — not the output of the export query`);
      if (seq === this._lastSeqBig) {
        if (!this.truncated) this._fail("duplicate-seq", row);
      } else if (seq - this._lastSeqBig > 1n) {
        // Lawful: a rolled-back insert consumes a seq value. Counted, never a failure.
        this.seqGaps += 1;
      }
    } else {
      this.firstSeq = row.seq;
    }
    this._lastSeqBig = seq;
    this.lastSeq = row.seq;
    if (this.truncated) {
      // Past the failure cap: keep counting rows (the row-count guard still
      // applies) without spending work on a table already known to be corrupt.
      if (row.hash !== null) this.hashedRows += 1;
      return;
    }

    if (row.hash === null) {
      if (row.prev_hash !== null) this._fail("malformed-hash", row);
      else if (this._started) this._fail("unhashed-after-chain-start", row);
      else this.preChainUnhashedRows += 1;
      if (this._started) this._afterUnhashed = true;
      return;
    }

    this.hashedRows += 1;
    const claimedPrev = row.prev_hash ?? "";
    if (!HEX64.test(row.hash) || !(claimedPrev === "" || HEX64.test(claimedPrev))) {
      this._fail("malformed-hash", row);
      this._prev = row.hash;
      this._started = true;
      this._afterUnhashed = false;
      return;
    }
    if (!this._started) {
      if (claimedPrev !== "") this._fail("chain-head", row);
    } else if (claimedPrev !== this._prev) {
      // appendAudit restarts from "" after a row without a hash; that row was
      // already reported, so do not report its successor a second time.
      if (!(this._afterUnhashed && claimedPrev === "")) this._fail("prev-hash-link", row);
    }
    this._afterUnhashed = false;

    const match = matchRow(row, claimedPrev);
    if (match === null) this._fail("content-hash", row);
    else {
      this.keySets.set(match.mask, (this.keySets.get(match.mask) ?? 0) + 1);
      if (match.upperCaseUuid) this.upperCaseUuidRows += 1;
    }

    this._prev = row.hash;
    this._started = true;
  }

  summary(extra = {}) {
    const first = this.sample[0] ?? null;
    return {
      kind: "aivo-audit-chain-verification",
      schemaVersion: 1,
      mode: "hash-chain",
      ok: this.failureTotal === 0,
      rows: this.rows,
      hashedRows: this.hashedRows,
      preChainUnhashedRows: this.preChainUnhashedRows,
      firstSeq: this.firstSeq,
      lastSeq: this.lastSeq,
      seqGaps: this.seqGaps,
      upperCaseUuidRows: this.upperCaseUuidRows,
      failures: { total: this.failureTotal, rows: this.failedRows, ...this.failures },
      firstFailure: first,
      failureSample: this.sample,
      truncated: this.truncated,
      keySets: Object.fromEntries([...this.keySets.entries()].sort((a, b) => b[1] - a[1]).map(([mask, n]) => [keySetName(mask), n])),
      ...extra,
    };
  }
}

/** Verify an in-memory, ordered list of exported row objects. */
export function verifyRows(rows, options = {}) {
  const walker = new ChainWalker(options);
  for (const row of rows) walker.push(row);
  return walker.summary();
}

// ── profile aivo_web: the web BFF's per-tenant chain (P8) ────────────────────
//
// Owner-accepted default (2026-11-15, P8): the restore drill also verifies the
// web BFF database (`aivo_web`) audit chain, from a start point after the X20
// fix (053f522e6: appendAudit serialises appends per tenant, so the chain can
// no longer fork). Rows written before the fix may legitimately be forked and
// are NOT verified; the start point is an operator fact (when that fix reached
// production), so it is REQUIRED (`--verify-from <RFC3339 UTC>`), never
// defaulted.
//
// The hash mirrors apps/web/src/server/core/audit.ts line for line:
//   hash = sha256( prevHash || "\x00" || canonical(payload) ), genesis "GENESIS"
//   payload = { tenantId, seq, actorId, actorRole, action, resource,
//               subjectId, outcome, details }   (ip is stored, not hashed)
// One chain per tenant, ordered by its integer `seq`, which appendAudit
// assigns as max+1 under the tenant's advisory lock: after the start point a
// tenant's seqs are consecutive (a gap is a removed row) and unique (a
// repeated seq is a fork). The first verified row of a tenant is the anchor:
// its stored prev_hash is taken as given (its predecessor is before the start
// point), and its content is still recomputed.

export const PROFILES = Object.freeze(["aivo", "aivo_web"]);
export const WEB_GENESIS = "GENESIS";

/** Mirror of apps/web/src/server/core/audit.ts `canonical`. */
export function webCanonical(payload) {
  const seen = (obj) => {
    if (Array.isArray(obj)) return obj.map(seen);
    if (obj && typeof obj === "object") {
      return Object.keys(obj)
        .sort()
        .reduce((acc, k) => {
          acc[k] = seen(obj[k]);
          return acc;
        }, {});
    }
    return obj;
  };
  return JSON.stringify(seen(payload));
}

/** Mirror of apps/web/src/server/core/audit.ts `computeAuditHash`. */
export function computeWebAuditHash(prevHash, payload) {
  return createHash("sha256").update(prevHash).update("\x00").update(webCanonical(payload)).digest("hex");
}

/** apps/web `audit_events` (migrations 0000_init + 0010_audit_worm), as information_schema reports it. */
export const WEB_AUDIT_EVENTS_SHAPE = Object.freeze({
  id: ["text"],
  tenant_id: ["text"],
  seq: ["integer"],
  occurred_at: ["timestamp with time zone"],
  actor_id: ["text"],
  actor_role: ["text"],
  action: ["text"],
  resource: ["text"],
  subject_id: ["text"],
  outcome: ["text"],
  details: ["jsonb"],
  ip: ["text"],
  prev_hash: ["text"],
  hash: ["text"],
  created_at: ["timestamp with time zone"],
});

const WEB_ROW_KEYS = Object.freeze(["tenant_id", "seq", "id", "actor_id", "actor_role", "action", "resource", "subject_id", "outcome", "details", "prev_hash", "hash"]);
const VERIFY_FROM_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,6})?Z$/;

/** The start point, validated: an RFC3339 UTC instant ("…Z"). Throws CannotVerify otherwise. */
export function parseVerifyFrom(value) {
  if (typeof value !== "string" || !VERIFY_FROM_RE.test(value) || !Number.isFinite(Date.parse(value))) {
    throw new CannotVerify("--verify-from needs an RFC3339 UTC instant (YYYY-MM-DDTHH:MM:SSZ) after the X20 fix reached production");
  }
  return value;
}

/** Compare a live column list with the web BFF shape (schema names only). */
export function checkWebShape(columns) {
  const live = columns instanceof Map ? columns : new Map(Object.entries(columns));
  const missing = [];
  const mistyped = [];
  const unexpected = [];
  for (const [name, accepted] of Object.entries(WEB_AUDIT_EVENTS_SHAPE)) {
    if (!live.has(name)) missing.push(name);
    else if (!accepted.includes(live.get(name))) mistyped.push(`${name} is ${safeType(live.get(name))} (expected ${accepted.join(" or ")})`);
  }
  for (const name of live.keys()) if (!Object.hasOwn(WEB_AUDIT_EVENTS_SHAPE, name)) unexpected.push(safeIdent(name));
  const problems = [];
  if (missing.length) problems.push(`missing column(s): ${capList(missing)}`);
  if (unexpected.length) problems.push(`unexpected column(s): ${capList(unexpected.sort())}`);
  if (mistyped.length) problems.push(`type mismatch: ${capList(mistyped)}`);
  return problems.length ? { ok: false, problems } : { ok: true };
}

/**
 * Each tenant's first chain position at or after the start point. The start
 * point picks a SEQ per tenant, not a set of rows by timestamp: created_at is
 * now() of the transaction the append ran in (appendAudit is a savepoint
 * inside the caller's transaction), so a later seq can carry an EARLIER
 * created_at than the seq before it. Filtering rows by created_at would drop
 * such a row at the boundary and report an intact chain as a seq gap and a
 * broken link; every row from the tenant's first post-start seq on is read.
 */
function webStartCte(from) {
  return (
    "WITH start AS (SELECT tenant_id, min(seq) AS first_seq FROM audit_events " +
    `WHERE created_at >= '${from}'::timestamptz GROUP BY tenant_id) `
  );
}

/**
 * The web row-export query for every row from each tenant's first seq at or
 * after the start point, ordered by chain order (tenant, seq, id).
 * `verifyFrom` is validated before it is embedded, so it can only be an
 * RFC3339 literal.
 */
export function webExportSql(verifyFrom) {
  const from = parseVerifyFrom(verifyFrom);
  return (
    webStartCte(from) +
    "SELECT json_build_object(" +
    "'tenant_id', e.tenant_id, 'seq', e.seq::text, 'id', e.id, " +
    "'actor_id', e.actor_id, 'actor_role', e.actor_role, 'action', e.action, 'resource', e.resource, " +
    "'subject_id', e.subject_id, 'outcome', e.outcome, 'details', e.details, " +
    "'prev_hash', e.prev_hash, 'hash', e.hash)::text " +
    "FROM audit_events e JOIN start s ON s.tenant_id = e.tenant_id WHERE e.seq >= s.first_seq " +
    'ORDER BY e.tenant_id COLLATE "C", e.seq, e.id COLLATE "C";'
  );
}

/** Row count the web export must carry (same predicate as the export). */
export function webCountSql(verifyFrom) {
  const from = parseVerifyFrom(verifyFrom);
  return (
    webStartCte(from) +
    "SELECT count(*) AS audit_chain_rows FROM audit_events e JOIN start s ON s.tenant_id = e.tenant_id WHERE e.seq >= s.first_seq;"
  );
}

export const WEB_CHECKS = Object.freeze([
  "content-hash", // stored hash is not the web hash of the row's content
  "prev-hash-link", // prev_hash is not the previous row's hash in the tenant's chain
  "malformed-hash", // hash / prev_hash is not a sha256 hex digest (or GENESIS)
  "duplicate-seq", // two rows share a tenant chain position (a fork)
  "seq-gap", // a tenant's seq skips a value after the start point (a removed row)
]);

function validateWebRow(row, lineNo) {
  const where = `row ${lineNo}`;
  if (row === null || typeof row !== "object" || Array.isArray(row)) throw new CannotVerify(`${where} is not a JSON object`);
  const keys = Object.keys(row);
  if (keys.length !== WEB_ROW_KEYS.length || !WEB_ROW_KEYS.every((k) => Object.hasOwn(row, k))) {
    throw new CannotVerify(`${where} does not carry exactly the exported columns — not the output of the web export query`);
  }
  if (typeof row.seq !== "string" || !/^[0-9]{1,10}$/.test(row.seq)) throw new CannotVerify(`${where} has no decimal seq`);
  for (const k of ["tenant_id", "id", "actor_id", "actor_role", "action", "resource", "subject_id", "outcome", "prev_hash", "hash"]) {
    if (typeof row[k] !== "string") throw new CannotVerify(`${where}: column ${k} is not text (NOT NULL in the web shape)`);
  }
}

/** Streaming walker for the web BFF chains: push rows in (tenant, seq, id) order. */
export class WebChainWalker {
  constructor({ maxFailures = DEFAULT_MAX_FAILURES, verifyFrom } = {}) {
    this.verifyFrom = parseVerifyFrom(verifyFrom);
    this.maxFailures = maxFailures;
    this.rows = 0;
    this.hashedRows = 0;
    this.tenants = 0;
    this.failures = Object.fromEntries(WEB_CHECKS.map((c) => [c, 0]));
    this.failureTotal = 0;
    this.failedRows = 0;
    this.sample = [];
    this.truncated = false;
    this._tenant = null;
    this._seenTenants = new Set();
    this._prev = null;
    this._seq = null;
    this._rowFailed = false;
  }

  _fail(check, row) {
    this.failures[check] += 1;
    this.failureTotal += 1;
    if (!this._rowFailed) {
      this._rowFailed = true;
      this.failedRows += 1;
    }
    // Tenant ids are never reported: seq and the row's own id only.
    if (this.sample.length < SAMPLE_LIMIT) this.sample.push({ seq: row.seq, id: UUID_RE.test(row.id) ? row.id : null, check });
    if (this.failureTotal >= this.maxFailures) this.truncated = true;
  }

  push(row) {
    this.rows += 1;
    validateWebRow(row, this.rows);
    this._rowFailed = false;
    const seq = Number(row.seq);
    if (row.tenant_id !== this._tenant) {
      if (this._seenTenants.has(row.tenant_id)) throw new CannotVerify(`row ${this.rows} is out of (tenant, seq, id) order — not the output of the web export query`);
      this._seenTenants.add(row.tenant_id);
      this._tenant = row.tenant_id;
      this.tenants += 1;
      this._prev = null;
      this._seq = null;
    } else if (seq < this._seq) {
      throw new CannotVerify(`row ${this.rows} is out of (tenant, seq, id) order — not the output of the web export query`);
    }
    this.hashedRows += 1;
    if (this.truncated) return;
    const prev = row.prev_hash;
    if (!HEX64.test(row.hash) || !(prev === WEB_GENESIS || HEX64.test(prev))) {
      this._fail("malformed-hash", row);
    } else {
      if (this._seq !== null) {
        if (seq === this._seq) this._fail("duplicate-seq", row);
        else if (seq !== this._seq + 1) this._fail("seq-gap", row);
        if (prev !== this._prev) this._fail("prev-hash-link", row);
      } else if (seq === 1 && prev !== WEB_GENESIS) {
        this._fail("prev-hash-link", row);
      }
      const payload = {
        tenantId: row.tenant_id, seq, actorId: row.actor_id, actorRole: row.actor_role,
        action: row.action, resource: row.resource, subjectId: row.subject_id, outcome: row.outcome,
        details: row.details,
      };
      if (computeWebAuditHash(prev, payload) !== row.hash) this._fail("content-hash", row);
    }
    this._prev = row.hash;
    this._seq = seq;
  }

  summary(extra = {}) {
    return {
      kind: "aivo-audit-chain-verification",
      schemaVersion: 1,
      profile: "aivo_web",
      mode: "hash-chain",
      verifyFrom: this.verifyFrom,
      ok: this.failureTotal === 0,
      rows: this.rows,
      hashedRows: this.hashedRows,
      tenants: this.tenants,
      failures: { total: this.failureTotal, rows: this.failedRows, ...this.failures },
      firstFailure: this.sample[0] ?? null,
      failureSample: this.sample,
      truncated: this.truncated,
      ...extra,
    };
  }
}

/** Verify an in-memory, ordered list of exported web rows. */
export function verifyWebRows(rows, options) {
  const walker = new WebChainWalker(options);
  for (const row of rows) walker.push(row);
  return walker.summary();
}

// ── CLI ──────────────────────────────────────────────────────────────────────

const say = (line) => process.stderr.write(`audit-chain: ${line}\n`);

async function readAll(stream) {
  let text = "";
  stream.setEncoding("utf8");
  for await (const chunk of stream) text += chunk;
  return text;
}

/** `--profile aivo|aivo_web` and `--verify-from` out of an argument list; the rest is returned. */
function takeProfileArgs(args) {
  let profile = "aivo";
  let verifyFrom = null;
  const rest = [];
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--profile") {
      profile = args[(i += 1)];
      if (!PROFILES.includes(profile)) throw new CannotVerify(`--profile must be one of ${PROFILES.join(", ")}`);
    } else if (args[i] === "--verify-from") verifyFrom = parseVerifyFrom(args[(i += 1)]);
    else rest.push(args[i]);
  }
  if (profile === "aivo" && verifyFrom !== null) throw new CannotVerify("--verify-from applies to --profile aivo_web only");
  return { profile, verifyFrom, rest };
}

async function cliCheckShape(args = []) {
  let columns;
  let profile;
  try {
    ({ profile } = takeProfileArgs(args));
    columns = parseShapeLines(await readAll(process.stdin));
  } catch (err) {
    say(`unsupported audit_events shape: ${err instanceof CannotVerify ? err.message : "unreadable shape input"}`);
    return 3;
  }
  const result = profile === "aivo_web" ? checkWebShape(columns) : checkShape(columns);
  if (!result.ok) {
    say(`unsupported audit_events shape: ${result.problems.join("; ")}`);
    return 3;
  }
  process.stdout.write("hash-chain\n");
  return 0;
}

function parseCount(flag, value) {
  if (typeof value !== "string" || !/^[0-9]{1,15}$/.test(value)) throw new CannotVerify(`${flag} needs a whole number`);
  return Number(value);
}

async function cliVerify(argv) {
  let expectRows = null;
  let maxFailures = DEFAULT_MAX_FAILURES;
  let walker = null;
  let profile = "aivo";
  const emit = (summary) => process.stdout.write(`${JSON.stringify(summary)}\n`);
  try {
    const parsed = takeProfileArgs(argv);
    profile = parsed.profile;
    const args = parsed.rest;
    if (profile === "aivo_web" && parsed.verifyFrom === null) throw new CannotVerify("--profile aivo_web needs --verify-from (a start point after the X20 fix)");
    for (let i = 0; i < args.length; i += 1) {
      if (args[i] === "--expect-rows") expectRows = parseCount("--expect-rows", args[(i += 1)]);
      else if (args[i] === "--max-failures") maxFailures = Math.max(1, parseCount("--max-failures", args[(i += 1)]));
      else throw new CannotVerify("unknown argument");
    }
    // A truncated stream (psql died, pipe closed) must never verify: the
    // caller states how many rows the table holds.
    if (expectRows === null) throw new CannotVerify("--expect-rows is required");
    walker = profile === "aivo_web" ? new WebChainWalker({ maxFailures, verifyFrom: parsed.verifyFrom }) : new ChainWalker({ maxFailures });
    const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
    let lineNo = 0;
    for await (const line of lines) {
      lineNo += 1;
      if (line === "") continue;
      let row;
      try {
        row = JSON.parse(line);
      } catch {
        throw new CannotVerify(`input line ${lineNo} is not JSON`);
      }
      walker.push(row);
    }
    if (walker.rows !== expectRows) {
      throw new CannotVerify(`row stream carried ${walker.rows} row(s) but the table holds ${expectRows} — truncated or changed while it was read`);
    }
    // Stripping hash AND prev_hash from every row would otherwise turn the
    // whole table into "pre-chain rows" and pass with nothing verified.
    if (walker.rows > 0 && walker.hashedRows === 0) {
      throw new CannotVerify(`the table has hash-chain columns but none of its ${walker.rows} row(s) carries a hash — nothing could be verified`);
    }
  } catch (err) {
    // Never echo the offending input: CannotVerify messages are built from
    // positions and column names only; anything else is reported by class.
    const reason = err instanceof CannotVerify ? err.message : `internal error (${err?.name ?? "Error"})`;
    say(`CANNOT VERIFY: ${reason}`);
    emit({ ...(walker ? walker.summary() : { kind: "aivo-audit-chain-verification", schemaVersion: 1, ...(profile === "aivo_web" ? { profile } : {}), mode: "hash-chain" }), ok: false, cannotVerify: reason });
    // Stop reading: the exporter sees a closed pipe instead of this process
    // holding the drill open on input it has already refused.
    process.stdin.destroy();
    return 2;
  }
  const summary = walker.summary();
  emit(summary);
  if (summary.ok && profile === "aivo_web") {
    say(`OK ${summary.rows} web row(s) since ${summary.verifyFrom} in ${summary.tenants} tenant chain(s): every row recomputed and linked`);
    return 0;
  }
  if (summary.ok) {
    say(
      `OK ${summary.rows} row(s): ${summary.hashedRows} hashed row(s) recomputed and linked, ${summary.preChainUnhashedRows} pre-chain row(s) without a hash, ${summary.seqGaps} lawful seq gap(s)` +
        (summary.upperCaseUuidRows > 0 ? `, ${summary.upperCaseUuidRows} row(s) whose writer spelled a uuid in upper case` : ""),
    );
    return 0;
  }
  for (const f of summary.failureSample) say(`FAIL check=${f.check} seq=${f.seq} id=${f.id ?? "<not-a-uuid>"}`);
  const parts = (profile === "aivo_web" ? WEB_CHECKS : CHECKS).filter((c) => summary.failures[c] > 0).map((c) => `${c}=${summary.failures[c]}`);
  say(`FAILED ${summary.failures.total} check(s) on ${summary.failures.rows} row(s) (${parts.join(", ")})${summary.truncated ? ` — stopped recomputing after ${maxFailures} failures` : ""}`);
  return 1;
}

// Known answers computed with the canonical @aivo/security computeAuditHash.
const SELF_TEST_VECTORS = Object.freeze([
  {
    prev: "",
    payload: { tenantId: null, userId: "u-1", eventType: "auth.login", resourceType: null, resourceId: null, details: { b: 2, a: [1, { z: null, y: "é" }] }, ipAddress: "203.0.113.7", userAgent: null },
    canonical:
      '{"details":{"a":[1,{"y":"é","z":null}],"b":2},"eventType":"auth.login","ipAddress":"203.0.113.7","resourceId":null,"resourceType":null,"tenantId":null,"userAgent":null,"userId":"u-1"}',
    hash: "04a257fdf5747ecfbb3c18f70d7e5c6638e82b85f154012332e3043fc0e696d6",
  },
  {
    // integer-like keys enumerate numerically ("9" before "10"), 1e21 prints
    // as 1e+21, -0 as 0: the engine behaviours the writers' hashes carry.
    prev: "ab".repeat(32),
    payload: { userId: null, eventType: "x.y", resourceType: "r", resourceId: "42", details: { 10: "ten", 9: "nine", n: 1e21, f: 0.1, neg: -0, s: 'line\nbreak "q"' } },
    canonical: '{"details":{"9":"nine","10":"ten","f":0.1,"n":1e+21,"neg":0,"s":"line\\nbreak \\"q\\""},"eventType":"x.y","resourceId":"42","resourceType":"r","userId":null}',
    hash: "bc64b9ed00af2448c7524f992377cb3db497bbd0543c2d14a18b153c0e0c003e",
  },
]);

// Known answers computed with the REAL apps/web/src/server/core/audit.ts
// computeAuditHash (tsx, 2026-11-15): a two-row tenant chain from GENESIS.
const WEB_SELF_TEST_VECTORS = Object.freeze([
  {
    prev: "GENESIS",
    payload: { tenantId: "t-1", seq: 1, actorId: "u-1", actorRole: "PARENT", action: "learner.create", resource: "learner", subjectId: "l-1", outcome: "OK", details: { b: 2, a: [1, { z: null, y: "é" }] } },
    hash: "6ee10766b7bd96d2e3d5ccc0542c11872f0459c7ca65e594648169f8e039c76f",
  },
  {
    prev: "6ee10766b7bd96d2e3d5ccc0542c11872f0459c7ca65e594648169f8e039c76f",
    payload: { tenantId: "t-1", seq: 2, actorId: "", actorRole: "", action: "x.y", resource: "r", subjectId: "", outcome: "Blocked", details: { 10: "ten", 9: "nine", n: 1e21, f: 0.1, s: 'line\nbreak "q"' } },
    hash: "ea0faf81dc02f6acda4932760e5dd2250ec3562b7d3bac471e9a396d75f1c857",
  },
]);

function cliSelfTest() {
  const problems = [];
  for (const [i, v] of SELF_TEST_VECTORS.entries()) {
    if (canonicalize(v.payload) !== v.canonical) problems.push(`vector ${i}: canonical JSON differs`);
    if (computeAuditHash(v.prev, v.payload) !== v.hash) problems.push(`vector ${i}: hash differs`);
  }
  // A three-row chain in three writer shapes verifies; each tamper is caught.
  const build = () => {
    const rows = [];
    let prev = "";
    const add = (seq, payload, stored) => {
      const hash = computeAuditHash(prev, payload);
      rows.push({ seq: String(seq), id: `00000000-0000-4000-8000-00000000000${seq}`, tenant_id: null, user_id: null, on_behalf_of_id: null, event_type: "e", resource_type: null, resource_id: null, details: {}, ip_address: null, user_agent: null, ...stored, prev_hash: prev, hash });
      prev = hash;
    };
    add(1, { tenantId: null, userId: null, eventType: "e", resourceType: "r", resourceId: "1", details: { n: 1 }, ipAddress: null, userAgent: null }, { resource_type: "r", resource_id: "1", details: { n: 1 } });
    add(3, { userId: null, eventType: "e", resourceType: "r", resourceId: "2", details: {} }, { resource_type: "r", resource_id: "2" });
    add(4, { tenantId: null, userId: null, eventType: "e", resourceType: "r", resourceId: null }, { resource_type: "r" });
    return rows;
  };
  if (!verifyRows(build()).ok) problems.push("an intact chain with a seq gap did not verify");
  const tampered = build();
  tampered[1].resource_id = "9";
  const t = verifyRows(tampered);
  if (t.ok || t.failures["content-hash"] !== 1 || t.failures.total !== 1) problems.push("altered content was not reported as exactly one content-hash failure");
  const removed = build();
  removed.splice(1, 1);
  const r = verifyRows(removed);
  if (r.ok || r.failures["prev-hash-link"] !== 1) problems.push("a removed row was not reported as a broken link");
  // A writer that passed a uuid in upper case: the table holds the lower-case form.
  const spelled = build();
  const tenant = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
  spelled[2].tenant_id = tenant;
  spelled[2].hash = computeAuditHash(spelled[2].prev_hash, { tenantId: tenant.toUpperCase(), userId: null, eventType: "e", resourceType: "r", resourceId: null });
  const u = verifyRows(spelled);
  if (!u.ok || u.upperCaseUuidRows !== 1) problems.push("a row whose writer spelled a uuid in upper case did not verify");
  spelled[2].tenant_id = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4e";
  if (verifyRows(spelled).failures["content-hash"] !== 1) problems.push("a changed uuid on an upper-case-spelled row was not reported");
  if (checkShape(Object.fromEntries(Object.entries(AUDIT_EVENTS_SHAPE).map(([k, v]) => [k, v[0]]))).ok !== true) problems.push("the understood shape was refused");
  if (checkShape({ id: "uuid", seq: "integer", prev_hash: "text", hash: "text" }).ok !== false) problems.push("a foreign shape was accepted");
  // aivo_web profile (P8): known answers from the REAL apps/web computeAuditHash.
  for (const [i, v] of WEB_SELF_TEST_VECTORS.entries()) {
    if (computeWebAuditHash(v.prev, v.payload) !== v.hash) problems.push(`web vector ${i}: hash differs`);
  }
  const webRow = (v) => ({
    tenant_id: v.payload.tenantId, seq: String(v.payload.seq), id: `00000000-0000-4000-8000-00000000000${v.payload.seq}`,
    actor_id: v.payload.actorId, actor_role: v.payload.actorRole, action: v.payload.action, resource: v.payload.resource,
    subject_id: v.payload.subjectId, outcome: v.payload.outcome, details: v.payload.details, prev_hash: v.prev, hash: v.hash,
  });
  const webChain = () => WEB_SELF_TEST_VECTORS.map(webRow);
  const from = "2026-11-16T00:00:00Z";
  if (!verifyWebRows(webChain(), { verifyFrom: from }).ok) problems.push("an intact web chain did not verify");
  const webAltered = webChain();
  webAltered[1].action = "x.z";
  if (verifyWebRows(webAltered, { verifyFrom: from }).failures["content-hash"] !== 1) problems.push("altered web content was not reported");
  const webForked = webChain();
  webForked.splice(1, 0, { ...webForked[0], id: "00000000-0000-4000-8000-000000000009" });
  if (verifyWebRows(webForked, { verifyFrom: from }).failures["duplicate-seq"] !== 1) problems.push("a forked web seq was not reported");
  if (checkWebShape(Object.fromEntries(Object.entries(WEB_AUDIT_EVENTS_SHAPE).map(([k, v]) => [k, v[0]]))).ok !== true) problems.push("the web shape was refused");
  if (checkWebShape(Object.fromEntries(Object.entries(AUDIT_EVENTS_SHAPE).map(([k, v]) => [k, v[0]]))).ok !== false) problems.push("the platform shape was accepted as the web shape");
  if (problems.length) {
    for (const p of problems) say(`self-test FAILED: ${p}`);
    return 1;
  }
  process.stdout.write("audit-chain verifier self-test ok\n");
  return 0;
}

async function main(argv) {
  const [command, ...rest] = argv;
  switch (command) {
    case "export-sql":
    case "count-sql": {
      let parsed;
      try {
        parsed = takeProfileArgs(rest);
        if (parsed.rest.length) throw new CannotVerify("unknown argument");
        if (parsed.profile === "aivo_web" && parsed.verifyFrom === null) throw new CannotVerify("--profile aivo_web needs --verify-from (a start point after the X20 fix)");
        if (command === "count-sql" && parsed.profile !== "aivo_web") throw new CannotVerify("count-sql applies to --profile aivo_web only");
      } catch (err) {
        say(`CANNOT VERIFY: ${err instanceof CannotVerify ? err.message : "bad arguments"}`);
        return 2;
      }
      const text = parsed.profile === "aivo_web"
        ? (command === "count-sql" ? webCountSql(parsed.verifyFrom) : webExportSql(parsed.verifyFrom))
        : EXPORT_SQL;
      process.stdout.write(`${text}\n`);
      return 0;
    }
    case "check-shape":
      return cliCheckShape(rest);
    case "verify":
      return cliVerify(rest);
    case "self-test":
      return cliSelfTest();
    default:
      say("usage: verify-audit-chain.mjs export-sql | check-shape | verify --expect-rows N [--max-failures M] | self-test   (each but self-test also takes --profile aivo_web --verify-from <RFC3339Z>; count-sql is aivo_web only)");
      return 2;
  }
}

const invokedDirectly = (() => {
  try {
    return Boolean(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (invokedDirectly) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    () => {
      // Fail closed without echoing anything that might quote input.
      say("CANNOT VERIFY: internal error");
      process.exitCode = 2;
    },
  );
}
