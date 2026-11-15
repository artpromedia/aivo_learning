// =============================================================================
// audit-chain-fixture.mjs — TEST-ONLY builders for `audit_events` hash chains.
// -----------------------------------------------------------------------------
// Shared by the restore-drill suites (Node builtins only — the release-gate job
// that runs them installs no workspace packages):
//   verify-audit-chain.test.mjs            the verifier on its own
//   verify-restore-fake.test.mjs           the drill script over a fake psql
//   verify-restore-real-postgres.test.mjs  the drill script over a real restore
//
// `eventHash` is a SEPARATE statement of the platform's canonical event hash
// (packages/security/src/audit-chain.ts: sha256(prevHash || canonicalJSON),
// keys sorted, undefined dropped, null kept, genesis ""). It is deliberately
// not imported from infra/backup/verify-audit-chain.mjs: a fixture hashed by
// the code under test would agree with it by construction. Chains built by the
// REAL appendAudit are exercised in
// packages/db/src/__tests__/restore-audit-chain-verifier.db.test.ts.
//
// All data here is synthetic.
// =============================================================================

import { createHash, randomUUID } from "node:crypto";

const sortKeys = (v) => {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === "object") {
    const out = {};
    for (const k of Object.keys(v).sort()) if (v[k] !== undefined) out[k] = sortKeys(v[k]);
    return out;
  }
  return v;
};

/** sha256(prev || canonical JSON of payload) — the canonical event hash. */
export function eventHash(prev, payload) {
  return createHash("sha256")
    .update(prev ?? "")
    .update(JSON.stringify(sortKeys(payload)))
    .digest("hex");
}

/** drizzle field name (the hashed key) → column. */
export const COLUMN_OF = Object.freeze({
  tenantId: "tenant_id",
  userId: "user_id",
  onBehalfOfId: "on_behalf_of_id",
  eventType: "event_type",
  resourceType: "resource_type",
  resourceId: "resource_id",
  details: "details",
  ipAddress: "ip_address",
  userAgent: "user_agent",
});

/** Column order of the canonical packages/db `audit_events` insert. */
export const INSERT_COLUMNS = Object.freeze(["id", "seq", "tenant_id", "user_id", "on_behalf_of_id", "event_type", "resource_type", "resource_id", "details", "ip_address", "user_agent", "prev_hash", "hash"]);

/**
 * The key sets the audit writers on main pass to appendAudit (the hash covers
 * exactly the keys passed). `f` is a bag of values; a shape decides which
 * keys exist and which are explicit nulls.
 */
export const WRITER_SHAPES = Object.freeze({
  // identity-svc / most services: 8 keys, nulls explicit, no onBehalfOfId
  eightKey: (f) => ({ tenantId: f.tenantId ?? null, userId: f.userId ?? null, eventType: f.eventType, resourceType: f.resourceType ?? null, resourceId: f.resourceId ?? null, details: f.details ?? {}, ipAddress: f.ipAddress ?? null, userAgent: f.userAgent ?? null }),
  // learning-svc lib/audit.ts: 9 keys, onBehalfOfId explicit (usually null)
  nineKey: (f) => ({ tenantId: f.tenantId ?? null, userId: f.userId ?? null, onBehalfOfId: f.onBehalfOfId ?? null, eventType: f.eventType, resourceType: f.resourceType ?? null, resourceId: f.resourceId ?? null, details: f.details ?? {}, ipAddress: f.ipAddress ?? null, userAgent: f.userAgent ?? null }),
  // integration-svc / billing-svc: 6 keys, no ipAddress / userAgent
  sixKey: (f) => ({ tenantId: f.tenantId ?? null, userId: f.userId ?? null, eventType: f.eventType, resourceType: f.resourceType ?? null, resourceId: f.resourceId ?? null, details: f.details ?? {} }),
  // identity-svc impersonation wiring: 5 keys, no tenantId
  fiveKeyNoTenant: (f) => ({ userId: f.userId ?? null, eventType: f.eventType, resourceType: f.resourceType ?? null, resourceId: f.resourceId ?? null, details: f.details ?? {} }),
  // identity-svc auth.ts: no details (the column default `{}` is stored)
  noDetails: (f) => ({ tenantId: f.tenantId ?? null, userId: f.userId ?? null, eventType: f.eventType, resourceType: f.resourceType ?? null, resourceId: f.resourceId ?? null }),
});

/**
 * Builds rows exactly as the canonical append stores them, in the shape the
 * verifier's export query emits (seq as text, snake_case columns).
 */
export class ChainBuilder {
  constructor() {
    this.prev = "";
    this.seq = 0;
    this.rows = [];
  }

  /** A rolled-back insert consumed `n` seq values: a lawful numeric gap. */
  rolledBack(n = 1) {
    this.seq += n;
    return this;
  }

  #blank() {
    this.seq += 1;
    return { seq: String(this.seq), id: randomUUID(), tenant_id: null, user_id: null, on_behalf_of_id: null, event_type: "legacy.event", resource_type: null, resource_id: null, details: {}, ip_address: null, user_agent: null, prev_hash: null, hash: null };
  }

  /** A row written before the chain existed: no hash, no prev_hash. */
  preChain(stored = {}) {
    const row = { ...this.#blank(), ...stored };
    this.rows.push(row);
    return row;
  }

  /** appendAudit(payload): hash over exactly the keys of `payload`. */
  append(payload) {
    const row = this.#blank();
    for (const [key, value] of Object.entries(payload)) {
      if (!Object.hasOwn(COLUMN_OF, key)) throw new Error(`not an audit_events field: ${key}`);
      if (value !== undefined) row[COLUMN_OF[key]] = value;
    }
    row.prev_hash = this.prev;
    row.hash = eventHash(this.prev, payload);
    this.prev = row.hash;
    this.rows.push(row);
    return row;
  }
}

/** Deep copy, so a test can tamper without touching the intact chain. */
export const cloneRows = (rows) => rows.map((r) => structuredClone(r));

/** The verifier's stdin: one JSON object per line. */
export const ndjson = (rows) => rows.map((r) => `${JSON.stringify(r)}\n`).join("");

const lit = (v) => (v === null || v === undefined ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);

/**
 * INSERT statements (one per row) for a real canonical-shaped table. With
 * `assignSeq: true` the seq column is left to the table's bigserial, as the
 * append does.
 */
export function insertSql(rows, { assignSeq = false } = {}) {
  const cols = assignSeq ? INSERT_COLUMNS.filter((c) => c !== "seq") : INSERT_COLUMNS;
  return rows
    .map((r) => {
      const values = cols.map((c) => {
        if (c === "seq") return String(r.seq);
        if (c === "details") return r.details === null ? "NULL" : `${lit(JSON.stringify(r.details))}::jsonb`;
        return lit(r[c]);
      });
      return `INSERT INTO audit_events(${cols.join(", ")}) VALUES (${values.join(", ")});`;
    })
    .join("\n");
}

/**
 * SQL that creates the canonical table and writes `rows` the way the append
 * does: seq comes from the bigserial, and wherever the chain's seq jumps a
 * REAL insert is rolled back (a rolled-back insert consumes the value).
 */
export function chainSql(rows) {
  const out = [CANONICAL_AUDIT_EVENTS_DDL];
  let next = 1;
  for (const row of rows) {
    for (; next < Number(row.seq); next += 1) out.push("BEGIN;\nINSERT INTO audit_events(event_type) VALUES ('rolled.back');\nROLLBACK;");
    out.push(insertSql([row], { assignSeq: true }));
    next += 1;
  }
  return `${out.join("\n")}\n`;
}

/** DDL of the canonical packages/db `audit_events` (drizzle 0000 + 0005). */
export const CANONICAL_AUDIT_EVENTS_DDL = `CREATE TABLE audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid,
  user_id uuid,
  event_type varchar(100) NOT NULL,
  resource_type varchar(100),
  resource_id varchar(255),
  details jsonb DEFAULT '{}'::jsonb,
  ip_address varchar(45),
  user_agent text,
  created_at timestamp DEFAULT now() NOT NULL
);
ALTER TABLE audit_events ADD COLUMN IF NOT EXISTS seq bigserial;
ALTER TABLE audit_events ADD COLUMN IF NOT EXISTS on_behalf_of_id uuid;
ALTER TABLE audit_events ADD COLUMN IF NOT EXISTS prev_hash varchar(64);
ALTER TABLE audit_events ADD COLUMN IF NOT EXISTS hash varchar(64);`;

/** `column:data_type` lines of the canonical shape, as the drill's query returns them. */
export const CANONICAL_SHAPE_LINES = [
  "id:uuid",
  "tenant_id:uuid",
  "user_id:uuid",
  "event_type:character varying",
  "resource_type:character varying",
  "resource_id:character varying",
  "details:jsonb",
  "ip_address:character varying",
  "user_agent:text",
  "created_at:timestamp without time zone",
  "seq:bigint",
  "on_behalf_of_id:uuid",
  "prev_hash:character varying",
  "hash:character varying",
];

/** The web BFF's differently shaped audit_events (apps/web/src/server/db/schema/audit.ts). */
export const WEB_BFF_SHAPE_LINES = [
  "id:text",
  "tenant_id:text",
  "seq:integer",
  "occurred_at:timestamp with time zone",
  "actor_id:text",
  "actor_role:text",
  "action:text",
  "resource:text",
  "subject_id:text",
  "outcome:text",
  "details:jsonb",
  "ip:text",
  "prev_hash:text",
  "hash:text",
  "created_at:timestamp with time zone",
];

/**
 * A representative intact chain: two pre-chain rows, every writer shape,
 * a rolled-back insert in the middle, nested / unicode details. Returns the
 * builder (rows in `.rows`) plus the synthetic values tests look for.
 */
export function representativeChain() {
  const tenantA = randomUUID();
  const tenantB = randomUUID();
  const user = randomUUID();
  const admin = randomUUID();
  const b = new ChainBuilder();
  b.preChain({ event_type: "legacy.import", tenant_id: tenantA });
  b.preChain({ event_type: "legacy.import" });
  b.append(WRITER_SHAPES.eightKey({ tenantId: tenantA, userId: user, eventType: "auth.login", resourceType: "session", resourceId: "s-1", details: { method: "password", nested: { z: [3, 2, 1], a: null }, name: "Zoë — 学生" }, ipAddress: "203.0.113.7", userAgent: "synthetic-agent/1.0" }));
  b.append(WRITER_SHAPES.eightKey({ userId: user, eventType: "auth.logout" }));
  b.rolledBack(1); // an insert that rolled back took seq 5
  b.append(WRITER_SHAPES.nineKey({ tenantId: tenantB, userId: user, onBehalfOfId: admin, eventType: "learner.viewed", resourceType: "learner", resourceId: "l-9", details: { 10: "ten", 9: "nine", ratio: 0.1, big: 1e21 } }));
  b.append(WRITER_SHAPES.nineKey({ tenantId: tenantB, userId: user, eventType: "learner.updated", resourceType: "learner", resourceId: "l-9" }));
  b.append(WRITER_SHAPES.sixKey({ tenantId: tenantA, userId: user, eventType: "integration.connected", resourceType: "integration", resourceId: "i-1", details: { provider: "synthetic" } }));
  b.rolledBack(2);
  b.append(WRITER_SHAPES.fiveKeyNoTenant({ userId: admin, eventType: "impersonation.started", resourceType: "user", resourceId: user, details: { reason: "support" } }));
  b.append(WRITER_SHAPES.noDetails({ tenantId: tenantA, userId: user, eventType: "auth.token_refreshed", resourceType: "session", resourceId: "s-1" }));
  b.append({ tenantId: tenantA, userId: null, eventType: "system.note", resourceType: null, resourceId: null, details: null, ipAddress: "", userAgent: "" });
  return { builder: b, tenantA, tenantB, user, admin };
}

// ── the web BFF's per-tenant chain (P8) ──────────────────────────────────────
// A SEPARATE statement of apps/web/src/server/core/audit.ts computeAuditHash:
// sha256(prev || "\x00" || sorted-key JSON of the payload), genesis "GENESIS".
const webSortKeys = (v) => (Array.isArray(v) ? v.map(webSortKeys) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, webSortKeys(v[k])])) : v);
export function webEventHash(prev, payload) {
  return createHash("sha256").update(prev).update("\x00").update(JSON.stringify(webSortKeys(payload))).digest("hex");
}

/** Exported rows (the aivo_web export query's shape) of one tenant's chain. */
export function webTenantRows(tenant, n, { startSeq = 1, anchorPrev = "GENESIS" } = {}) {
  const rows = [];
  let prev = startSeq === 1 ? "GENESIS" : anchorPrev;
  for (let seq = startSeq; seq < startSeq + n; seq += 1) {
    const payload = { tenantId: tenant, seq, actorId: `actor-${seq}`, actorRole: "PARENT", action: "learner.update", resource: "learner", subjectId: `subject-${seq}`, outcome: "OK", details: { n: seq } };
    const hash = webEventHash(prev, payload);
    rows.push({ tenant_id: tenant, seq: String(seq), id: randomUUID(), actor_id: payload.actorId, actor_role: payload.actorRole, action: payload.action, resource: payload.resource, subject_id: payload.subjectId, outcome: payload.outcome, details: payload.details, prev_hash: prev, hash });
    prev = hash;
  }
  return rows;
}
