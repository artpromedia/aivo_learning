/**
 * The restore drill's audit-chain verifier against chains written by the REAL
 * `appendAudit` in REAL PostgreSQL.
 *
 * infra/backup/verify-audit-chain.mjs recomputes every restored
 * `audit_events` row's hash from its content (PR #443 review,
 * discussion_r4570222292: linkage alone passes a row whose content was
 * altered while hash/prev_hash were left alone). It runs inside the backup
 * image, which carries no workspace packages, so it MIRRORS the canonical
 * event hash instead of importing it. This suite is what pins the mirror to
 * the canonical implementation:
 *
 *   - the table is created from the repository's own migrations (drizzle
 *     0000 + 0005_audit_immutability, append-only trigger included) and the
 *     verifier must recognise that shape — through the drill's own schema
 *     queries, read out of infra/backup/verify-restore.sh;
 *   - rows are written by `appendAudit` in every key set the audit writers
 *     on main pass, with real rolled-back inserts (lawful seq gaps) and
 *     concurrent appends — and with a uuid passed in upper case, which
 *     PostgreSQL stores in lower case;
 *   - the rows are exported with the verifier's own query and judged by the
 *     verifier's own CLI — also through the drill's exact `psql | node`
 *     pipeline when psql is installed;
 *   - every corruption class must fail: content altered, hash altered or
 *     removed, a row removed, removed and relinked;
 *   - diagnostics carry ids, seq and the failed check — never row content.
 *
 * Needs PostgreSQL (AIVO_TEST_DATABASE_URL, then DATABASE_URL) and the right
 * to create a database: every test runs in its own throwaway database
 * (`aivo_restore_chain_test_<random>`), dropped afterwards. Skips without a
 * database; fails under AIVO_REQUIRE_DB_CERTIFICATION=1. Synthetic data only.
 */
import { spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { canonicalize, computeAuditHash } from "@aivo/security";
import { appendAudit } from "../audit-append.js";
import { auditEvents } from "../schema/audit.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..", "..", "..", "..");
const VERIFIER = path.join(REPO, "infra", "backup", "verify-audit-chain.mjs");
const DRILL = path.join(REPO, "infra", "backup", "verify-restore.sh");
const MIGRATIONS = path.join(REPO, "packages", "db", "drizzle");

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
const REQUIRED = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";
if (!url && REQUIRED) {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set — the restore audit-chain suite must execute, not skip",
  );
}

/** The drill's own SQL, read from the drill script so the two cannot drift. */
function drillSql(marker: string): string {
  const script = readFileSync(DRILL, "utf8");
  const line = script.split("\n").find((l) => l.includes(marker) && l.includes('<<<"SELECT '));
  if (!line) throw new Error(`verify-restore.sh no longer carries the query marked by: ${marker}`);
  const start = line.indexOf('<<<"') + 4;
  const end = line.lastIndexOf('")"');
  return line.slice(start, end).replace(/\\"/g, '"');
}
const PROBE_SQL = drillSql("hash_cols=");
const SHAPE_SQL = drillSql("shape=");

/** audit_events exactly as the repository's migrations create it. */
function migrationDdl(): string[] {
  const init = readFileSync(path.join(MIGRATIONS, "0000_perpetual_maximus.sql"), "utf8");
  const immut = readFileSync(path.join(MIGRATIONS, "0005_audit_immutability.sql"), "utf8");
  const create = init.match(/CREATE TABLE "audit_events" \([\s\S]*?\n\);/);
  const alters = immut.match(/^ALTER TABLE audit_events ADD COLUMN IF NOT EXISTS [^;]+;$/gm);
  const fn = immut.match(/CREATE OR REPLACE FUNCTION audit_no_mutate\(\)[\s\S]*?\$\$ LANGUAGE plpgsql;/);
  const trigger = immut.match(/CREATE TRIGGER audit_events_no_mutate[\s\S]*?;/);
  if (!create || !alters || alters.length !== 4 || !fn || !trigger) {
    throw new Error("the audit_events migrations (0000 / 0005) no longer have the statements this suite extracts — update it together with infra/backup/verify-audit-chain.mjs");
  }
  return [create[0], ...alters, fn[0], trigger[0]];
}

interface Verdict {
  status: number | null;
  stdout: string;
  stderr: string;
  summary: any;
}

function runVerifier(args: string[], input: string): Verdict {
  const r = spawnSync(process.execPath, [VERIFIER, ...args], { encoding: "utf8", input });
  let summary: any = null;
  try {
    summary = JSON.parse(r.stdout);
  } catch {
    /* check-shape prints no JSON */
  }
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, summary };
}

class Rollback extends Error {}

// Every case spawns the verifier CLI (several times for the tamper matrices):
// generous timeouts keep a loaded CI runner from turning that into a flake.
describe.runIf(!!url)("restore drill audit-chain verifier × canonical appendAudit (live Postgres)", { timeout: 120_000 }, () => {
  const dbName = `aivo_restore_chain_test_${randomBytes(6).toString("hex")}`;
  let admin: ReturnType<typeof postgres>;
  let client: ReturnType<typeof postgres>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let db: any;
  let chainUrl: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let verifier: any;
  let exportSql: string;

  const tenantA = randomUUID();
  const tenantB = randomUUID();
  const user = randomUUID();
  const adminUser = randomUUID();
  const SECRET = "SENTINEL-AUDIT-PAYLOAD-NEVER-PRINT";

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const append = (row: Record<string, unknown>, on: any = db) => appendAudit(on, "audit_events", auditEvents, row as any);

  /** Export with the verifier's own query and judge with the verifier's own CLI. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function judge(on: any = client): Promise<Verdict> {
    const [{ n }] = await on.unsafe("SELECT count(*)::int AS n FROM audit_events");
    const out = await on.unsafe(exportSql);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const lines = out.map((r: any) => String(Object.values(r)[0]));
    return runVerifier(["verify", "--expect-rows", String(n)], lines.map((l: string) => `${l}\n`).join(""));
  }

  /**
   * Tamper the way someone with owner rights (or a doctored backup) would —
   * the append-only trigger is disabled — judge, and roll everything back so
   * every case starts from the same intact chain.
   */
  async function judgeTampered(tamperSql: string): Promise<Verdict> {
    let verdict: Verdict | null = null;
    await client
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .begin(async (tx: any) => {
        await tx.unsafe("ALTER TABLE audit_events DISABLE TRIGGER audit_events_no_mutate");
        await tx.unsafe(tamperSql);
        verdict = await judge(tx);
        throw new Rollback();
      })
      .catch((err: unknown) => {
        if (!(err instanceof Rollback)) throw err;
      });
    return verdict!;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rowsBySeq = async (): Promise<any[]> => client.unsafe("SELECT e.id::text AS id, e.seq::text AS seq, e.event_type, e.hash, e.prev_hash FROM audit_events e ORDER BY e.seq");

  beforeAll(async () => {
    verifier = await import(/* @vite-ignore */ pathToFileURL(VERIFIER).href);
    exportSql = verifier.EXPORT_SQL;
    admin = postgres(url!, { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE "${dbName}"`);
    const u = new URL(url!);
    u.pathname = `/${dbName}`;
    chainUrl = u.toString();
    client = postgres(chainUrl, { max: 6, onnotice: () => {} });
    db = drizzle(client);
    for (const statement of migrationDdl()) await client.unsafe(statement);

    // ── the audit history, written by the real append ──────────────────────
    // Two rows that predate the chain (migration 0005 added the hash columns
    // to existing rows): no hash, no prev_hash.
    await client.unsafe(`INSERT INTO audit_events(tenant_id, event_type) VALUES ('${tenantA}', 'legacy.import'), (NULL, 'legacy.import')`);
    // 8 keys, nulls explicit (identity-svc and most services)
    await append({ tenantId: tenantA, userId: user, eventType: "auth.login", resourceType: "session", resourceId: "s-1", details: { method: "password", nested: { z: [3, 2, 1], a: null }, name: "Zoë — 学生", note: SECRET, at: new Date("2026-11-14T10:00:00.000Z") }, ipAddress: "203.0.113.7", userAgent: `synthetic-agent/1.0 ${SECRET}` });
    await append({ tenantId: null, userId: user, eventType: "auth.logout", resourceType: null, resourceId: null, details: {}, ipAddress: null, userAgent: null });
    // an insert that rolls back consumes a seq value
    await db
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .transaction(async (tx: any) => {
        await append({ tenantId: tenantA, userId: user, eventType: "rolled.back", resourceType: null, resourceId: null, details: {}, ipAddress: null, userAgent: null }, tx);
        throw new Rollback();
      })
      .catch((err: unknown) => {
        if (!(err instanceof Rollback)) throw err;
      });
    // 9 keys with onBehalfOfId (learning-svc lib/audit.ts)
    await append({ tenantId: tenantB, userId: user, onBehalfOfId: adminUser, eventType: "learner.viewed", resourceType: "learner", resourceId: "l-9", details: { 10: "ten", 9: "nine", ratio: 0.1, big: 1e21, list: [1, [2, [3]]], flag: false }, ipAddress: "198.51.100.4", userAgent: "synthetic-agent/2.0" });
    await append({ tenantId: tenantB, userId: user, onBehalfOfId: null, eventType: "learner.updated", resourceType: "learner", resourceId: "l-9", details: {}, ipAddress: null, userAgent: null });
    // 6 keys, no ipAddress / userAgent (integration-svc, billing-svc)
    await append({ tenantId: tenantA, userId: user, eventType: "integration.connected", resourceType: "integration", resourceId: "i-1", details: { provider: "synthetic" } });
    // 5 keys, no tenantId (identity-svc impersonation wiring)
    await append({ userId: adminUser, eventType: "impersonation.started", resourceType: "user", resourceId: user, details: { reason: "support" } });
    // no details: the column default `{}` is stored (identity-svc auth.ts)
    await append({ tenantId: tenantA, userId: user, eventType: "auth.token_refreshed", resourceType: "session", resourceId: "s-1" });
    // keys present but undefined are dropped by the canonical JSON
    await append({ tenantId: undefined, userId: user, eventType: "auth.mfa", resourceType: undefined, resourceId: "m-1", details: undefined, ipAddress: undefined, userAgent: "" });
    // an explicit NULL details, empty strings, 7 keys with onBehalfOfId (family-svc)
    await append({ tenantId: tenantA, userId: null, eventType: "system.note", resourceType: null, resourceId: null, details: null, ipAddress: "", userAgent: "" });
    await append({ tenantId: tenantA, userId: user, onBehalfOfId: adminUser, eventType: "care.evidence", resourceType: "evidence", resourceId: "e-1", details: { ok: true } });
    await db
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .transaction(async (tx: any) => {
        await append({ tenantId: tenantA, userId: user, eventType: "rolled.back", resourceType: "x", resourceId: "y", details: {} }, tx);
        await append({ tenantId: tenantA, userId: user, eventType: "rolled.back", resourceType: "x", resourceId: "z", details: {} }, tx);
        throw new Rollback();
      })
      .catch((err: unknown) => {
        if (!(err instanceof Rollback)) throw err;
      });
    // concurrent appends: the advisory lock keeps one linear chain
    await Promise.all(
      Array.from({ length: 6 }, (_, i) => append({ tenantId: i % 2 ? tenantA : tenantB, userId: user, eventType: `burst.${i}`, resourceType: "burst", resourceId: String(i), details: { i }, ipAddress: null, userAgent: null })),
    );
  }, 120_000);

  afterAll(async () => {
    await client?.end({ timeout: 5 });
    if (admin) {
      await admin.unsafe(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
      await admin.end({ timeout: 5 });
    }
  }, 60_000);

  it("mirrors the canonical event hash exactly (@aivo/security computeAuditHash / canonicalize)", () => {
    const payloads: unknown[] = [
      {},
      { z: 1, a: { y: [3, { b: null, a: undefined }], x: 'é\n"q"' }, m: null },
      { details: { 10: "ten", 9: "nine", big: 1e21, small: 1e-7, neg: -0, f: 0.1 }, tenantId: null },
      { when: new Date("2026-01-02T03:04:05.678Z"), list: [new Date(0), undefined, null] },
      { tenantId: tenantA, userId: user, eventType: "auth.login", resourceType: null, resourceId: null, details: { deep: { deeper: [{ k: "v" }] } }, ipAddress: "::1", userAgent: "" },
    ];
    for (const prev of ["", null, undefined, "ab".repeat(32)]) {
      for (const p of payloads) {
        expect(verifier.canonicalize(p)).toBe(canonicalize(p));
        expect(verifier.computeAuditHash(prev, p)).toBe(computeAuditHash(prev, p));
      }
    }
  });

  it("recognises the table the repository's migrations create — through the drill's own schema queries", async () => {
    expect((await client.unsafe(PROBE_SQL))[0]).toEqual({ coalesce: "hash,prev_hash" });
    const shape = (await client.unsafe(SHAPE_SQL)).map((r: Record<string, unknown>) => String(Object.values(r)[0])).join("\n");
    const ok = runVerifier(["check-shape"], `${shape}\n`);
    expect(ok.stderr).toBe("");
    expect(ok.status).toBe(0);
    expect(ok.stdout.trim()).toBe("hash-chain");
  });

  it("an intact chain written by appendAudit — every writer key set, rolled-back inserts, concurrent appends — verifies", async () => {
    const v = await judge();
    expect(v.stderr).toMatch(/^audit-chain: OK 18 row\(s\): 16 hashed row\(s\) recomputed and linked, 2 pre-chain row\(s\) without a hash, 2 lawful seq gap\(s\)\n$/);
    expect(v.status).toBe(0);
    expect(v.summary).toMatchObject({ ok: true, rows: 18, hashedRows: 16, preChainUnhashedRows: 2, seqGaps: 2, truncated: false });
    expect(v.summary.failures.total).toBe(0);
    // The seq values really do have holes where the inserts rolled back.
    const seqs = (await rowsBySeq()).map((r) => Number(r.seq));
    expect(seqs.length).toBe(18);
    expect(seqs[seqs.length - 1] - seqs[0] + 1).toBe(21);
    // Every hashed row was matched by a key set derived from the row itself.
    expect(Object.values(v.summary.keySets as Record<string, number>).reduce((a, b) => a + b, 0)).toBe(16);
  });

  it("the drill's exact `psql | node verify` pipeline reaches the same verdict (when psql is installed)", async (ctx) => {
    if (spawnSync("psql", ["--version"], { encoding: "utf8" }).status !== 0) return ctx.skip();
    const u = new URL(chainUrl);
    const env = { ...process.env, PGHOST: u.hostname, PGPORT: u.port || "5432", PGUSER: decodeURIComponent(u.username), PGPASSWORD: decodeURIComponent(u.password), PGDATABASE: dbName, PGCLIENTENCODING: "UTF8", SQL: exportSql, VERIFIER, NODE: process.execPath };
    const pipeline = 'set -o pipefail; psql -X -q -v ON_ERROR_STOP=1 -tA -v FETCH_COUNT=3 <<<"$SQL" | "$NODE" "$VERIFIER" verify --expect-rows "$1"';
    const r = spawnSync("bash", ["-c", pipeline, "bash", "18"], { encoding: "utf8", env });
    expect(r.stderr).toMatch(/audit-chain: OK 18 row\(s\): 16 hashed row\(s\)/);
    expect(r.status).toBe(0);
    const viaPsql = JSON.parse(r.stdout);
    const direct = (await judge()).summary;
    expect(viaPsql).toEqual(direct);
    // A wrong row count (the stream is not the whole table) is refused.
    const short = spawnSync("bash", ["-c", pipeline, "bash", "19"], { encoding: "utf8", env });
    expect(short.status).toBe(2);
  });

  it("a uuid the writer passed in upper case — PostgreSQL stores it lower-case — verifies, and that row is still tamper-evident", async () => {
    // appendAudit hashes the value it is given; the uuid column holds the
    // canonical lower-case form. Without modelling that spelling the verifier
    // reports this genuine row as content-hash.
    const upperTenant = tenantB.toUpperCase();
    const upperAdmin = adminUser.toUpperCase();
    expect(upperTenant).not.toBe(tenantB);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const judgeIn = async (tx: any): Promise<Verdict> => {
      const [{ n }] = await tx.execute(sql.raw("SELECT count(*)::int AS n FROM audit_events"));
      const out = await tx.execute(sql.raw(exportSql));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const lines = out.map((r: any) => String(Object.values(r)[0]));
      return runVerifier(["verify", "--expect-rows", String(n)], lines.map((l: string) => `${l}\n`).join(""));
    };
    let intact: Verdict | null = null;
    let tampered: Verdict | null = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let stored: any = null;
    await db
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .transaction(async (tx: any) => {
        const written = await append({ tenantId: upperTenant, userId: user, onBehalfOfId: upperAdmin, eventType: "tenant.viewed", resourceType: "tenant", resourceId: upperTenant, details: {}, ipAddress: null, userAgent: null }, tx);
        [stored] = await tx.execute(sql.raw(`SELECT e.id::text AS id, e.seq::text AS seq, e.tenant_id::text AS tenant_id, e.on_behalf_of_id::text AS on_behalf_of_id, e.resource_id FROM audit_events e WHERE e.hash = '${written.hash}'`));
        intact = await judgeIn(tx);
        await tx.execute(sql.raw("ALTER TABLE audit_events DISABLE TRIGGER audit_events_no_mutate"));
        await tx.execute(sql.raw(`UPDATE audit_events SET tenant_id = '${tenantA}' WHERE id = '${stored.id}'`));
        tampered = await judgeIn(tx);
        throw new Rollback();
      })
      .catch((err: unknown) => {
        if (!(err instanceof Rollback)) throw err;
      });
    // the table held the lower-case uuids; the varchar column kept its spelling
    expect(stored).toMatchObject({ tenant_id: tenantB, on_behalf_of_id: adminUser, resource_id: upperTenant });
    expect(intact!.stderr).toMatch(/^audit-chain: OK 19 row\(s\): 17 hashed row\(s\) recomputed and linked, 2 pre-chain row\(s\) without a hash, 2 lawful seq gap\(s\), 1 row\(s\) whose writer spelled a uuid in upper case\n$/);
    expect(intact!.status).toBe(0);
    expect(intact!.summary).toMatchObject({ ok: true, rows: 19, hashedRows: 17, upperCaseUuidRows: 1 });
    // another tenant written over that row is still a content-hash failure
    expect(tampered!.status).toBe(1);
    expect(tampered!.summary.failures).toMatchObject({ total: 1, "content-hash": 1 });
    expect(tampered!.summary.firstFailure).toEqual({ seq: stored.seq, id: stored.id, check: "content-hash" });
    // rolled back: the committed chain is as it was, and needs no fallback
    const after = await judge();
    expect(after.status).toBe(0);
    expect(after.summary).toMatchObject({ rows: 18, upperCaseUuidRows: 0 });
  });

  it("content altered with hash and prev_hash untouched FAILS as content-hash — every hashed column (the #443 review case)", async () => {
    const rows = await rowsBySeq();
    const login = rows.find((r) => r.event_type === "auth.login")!;
    const logout = rows.find((r) => r.event_type === "auth.logout")!;
    const integration = rows.find((r) => r.event_type === "integration.connected")!; // writer omitted ipAddress / userAgent
    const refreshed = rows.find((r) => r.event_type === "auth.token_refreshed")!; // writer omitted details
    const cases: [string, string, typeof login][] = [
      ["event_type", `UPDATE audit_events SET event_type = 'auth.login_failed' WHERE id = '${login.id}'`, login],
      ["tenant_id", `UPDATE audit_events SET tenant_id = '${tenantB}' WHERE id = '${login.id}'`, login],
      ["user_id", `UPDATE audit_events SET user_id = '${adminUser}' WHERE id = '${login.id}'`, login],
      ["resource_type", `UPDATE audit_events SET resource_type = 'account' WHERE id = '${login.id}'`, login],
      ["resource_id", `UPDATE audit_events SET resource_id = 's-2' WHERE id = '${login.id}'`, login],
      ["ip_address", `UPDATE audit_events SET ip_address = '198.51.100.99' WHERE id = '${login.id}'`, login],
      ["user_agent", `UPDATE audit_events SET user_agent = 'other-agent' WHERE id = '${login.id}'`, login],
      ["details (nested value)", `UPDATE audit_events SET details = jsonb_set(details, '{nested,z,0}', '4') WHERE id = '${login.id}'`, login],
      ["details (key removed)", `UPDATE audit_events SET details = details - 'method' WHERE id = '${login.id}'`, login],
      ["details emptied", `UPDATE audit_events SET details = '{}'::jsonb WHERE id = '${login.id}'`, login],
      ["a value blanked to NULL", `UPDATE audit_events SET ip_address = NULL WHERE id = '${login.id}'`, login],
      ["a NULL column filled in", `UPDATE audit_events SET tenant_id = '${tenantA}' WHERE id = '${logout.id}'`, logout],
      ["on_behalf_of_id injected", `UPDATE audit_events SET on_behalf_of_id = '${adminUser}' WHERE id = '${logout.id}'`, logout],
      ["details filled in", `UPDATE audit_events SET details = '{"injected":1}'::jsonb WHERE id = '${logout.id}'`, logout],
      ["details {} replaced by NULL", `UPDATE audit_events SET details = NULL WHERE id = '${logout.id}'`, logout],
      // columns the writer never passed are not free to change either
      ["ip_address filled in where the writer omitted it", `UPDATE audit_events SET ip_address = '198.51.100.9' WHERE id = '${integration.id}'`, integration],
      ["details filled in where the writer omitted it", `UPDATE audit_events SET details = '{"injected":1}'::jsonb WHERE id = '${refreshed.id}'`, refreshed],
      ["details NULLed where the writer omitted it", `UPDATE audit_events SET details = NULL WHERE id = '${refreshed.id}'`, refreshed],
    ];
    for (const [label, tamper, row] of cases) {
      const v = await judgeTampered(tamper);
      expect(v.status, label).toBe(1);
      expect(v.summary.failures, label).toMatchObject({ total: 1, rows: 1, "content-hash": 1, "prev-hash-link": 0 });
      expect(v.summary.firstFailure, label).toEqual({ seq: row.seq, id: row.id, check: "content-hash" });
    }
    // …and the chain is intact again after every rolled-back tamper.
    expect((await judge()).status).toBe(0);
  });

  it("hash altered, hash removed, a row removed, and a removed row relinked each FAIL", async () => {
    const rows = (await rowsBySeq()).filter((r) => r.hash);
    const [, second, third, fourth] = rows;

    let v = await judgeTampered(`UPDATE audit_events SET hash = repeat('e', 64) WHERE id = '${second.id}'`);
    expect(v.status).toBe(1);
    expect(v.summary.failures).toMatchObject({ total: 2, "content-hash": 1, "prev-hash-link": 1 });

    v = await judgeTampered(`UPDATE audit_events SET hash = NULL WHERE id = '${second.id}'`);
    expect(v.status).toBe(1);
    expect(v.summary.failures["malformed-hash"]).toBe(1);

    v = await judgeTampered(`UPDATE audit_events SET hash = NULL, prev_hash = NULL WHERE id = '${second.id}'`);
    expect(v.status).toBe(1);
    expect(v.summary.failures["unhashed-after-chain-start"]).toBe(1);

    v = await judgeTampered(`DELETE FROM audit_events WHERE id = '${third.id}'`);
    expect(v.status).toBe(1);
    expect(v.summary.failures).toMatchObject({ total: 1, "prev-hash-link": 1, "content-hash": 0 });
    expect(v.summary.firstFailure).toEqual({ seq: fourth.seq, id: fourth.id, check: "prev-hash-link" });

    // Relinked to hide the removal: the link holds, the content hash (which
    // covers prev_hash) does not. A linkage-only check passes this.
    v = await judgeTampered(`DELETE FROM audit_events WHERE id = '${third.id}'; UPDATE audit_events SET prev_hash = '${third.prev_hash}' WHERE id = '${fourth.id}'`);
    expect(v.status).toBe(1);
    expect(v.summary.failures).toMatchObject({ total: 1, "prev-hash-link": 0, "content-hash": 1 });

    // The first hashed row removed: the chain no longer starts at the genesis.
    v = await judgeTampered(`DELETE FROM audit_events WHERE id = '${rows[0].id}'`);
    expect(v.status).toBe(1);
    expect(v.summary.failures["chain-head"]).toBe(1);

    // Every hash stripped: refused (exit 2), never "18 pre-chain rows".
    v = await judgeTampered("UPDATE audit_events SET hash = NULL, prev_hash = NULL");
    expect(v.status).toBe(2);
    expect(v.stderr).toMatch(/none of its 18 row\(s\) carries a hash — nothing could be verified/);
  });

  it("diagnostics are redacted: row id, seq and the failed check — never payload, tenant/user ids, addresses or hashes", async () => {
    const rows = await rowsBySeq();
    const login = rows.find((r) => r.event_type === "auth.login")!;
    const v = await judgeTampered(`UPDATE audit_events SET details = jsonb_set(details, '{note}', '"${SECRET}-altered"') WHERE id = '${login.id}'; UPDATE audit_events SET prev_hash = repeat('0', 64) WHERE event_type = 'learner.viewed'`);
    expect(v.status).toBe(1);
    expect(v.stderr).toContain(`audit-chain: FAIL check=content-hash seq=${login.seq} id=${login.id}`);
    const everything = v.stdout + v.stderr;
    for (const needle of [SECRET, tenantA, tenantB, user, adminUser, "203.0.113.7", "198.51.100.4", "synthetic-agent", ...rows.flatMap((r) => [r.hash, r.prev_hash]).filter(Boolean)]) {
      expect(everything.includes(needle), `leaked ${String(needle).slice(0, 12)}…`).toBe(false);
    }
    // the intact verdict is as quiet
    const ok = await judge();
    for (const needle of [SECRET, tenantA, user, "203.0.113.7"]) expect((ok.stdout + ok.stderr).includes(needle)).toBe(false);
  });

  it("the drill's schema probe tells the hash-chain, legacy and HALF schemas apart; the verifier refuses every shape but the first", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const probeAfter = async (ddl: string): Promise<{ probe: string; shape: Verdict }> => {
      let out: { probe: string; shape: Verdict } | null = null;
      await client
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .begin(async (tx: any) => {
          await tx.unsafe(ddl);
          const probe = String(Object.values((await tx.unsafe(PROBE_SQL))[0])[0]);
          const lines = (await tx.unsafe(SHAPE_SQL)).map((r: Record<string, unknown>) => String(Object.values(r)[0])).join("\n");
          out = { probe, shape: runVerifier(["check-shape"], `${lines}\n`) };
          throw new Rollback();
        })
        .catch((err: unknown) => {
          if (!(err instanceof Rollback)) throw err;
        });
      return out!;
    };

    // legacy: neither column — the drill takes the sequence check without the verifier
    let r = await probeAfter("ALTER TABLE audit_events DROP COLUMN hash, DROP COLUMN prev_hash");
    expect(r.probe).toBe("none");
    expect(r.shape.status).toBe(3);

    // half schemas: the drill fails closed on these answers
    r = await probeAfter("ALTER TABLE audit_events DROP COLUMN hash");
    expect(r.probe).toBe("prev_hash");
    expect(r.shape.status).toBe(3);
    expect(r.shape.stderr).toMatch(/missing column\(s\): hash\b/);
    r = await probeAfter("ALTER TABLE audit_events DROP COLUMN prev_hash");
    expect(r.probe).toBe("hash");
    expect(r.shape.status).toBe(3);

    // the web BFF's audit_events (apps/web: per-tenant chain, integer seq, 'GENESIS' seed)
    r = await probeAfter(
      `CREATE SCHEMA web_bff; SET LOCAL search_path = web_bff;
       CREATE TABLE audit_events(id text PRIMARY KEY, tenant_id text NOT NULL, seq integer NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now(), actor_id text NOT NULL DEFAULT '', actor_role text NOT NULL DEFAULT '', action text NOT NULL, resource text NOT NULL, subject_id text NOT NULL DEFAULT '', outcome text NOT NULL DEFAULT 'OK', details jsonb NOT NULL DEFAULT '{}'::jsonb, ip text NOT NULL DEFAULT '', prev_hash text NOT NULL, hash text NOT NULL, created_at timestamptz NOT NULL DEFAULT now())`,
    );
    expect(r.probe).toBe("hash,prev_hash");
    expect(r.shape.status).toBe(3);
    expect(r.shape.stdout).toBe("");
    expect(r.shape.stderr).toMatch(/unsupported audit_events shape: missing column\(s\): user_id, on_behalf_of_id, event_type/);
    expect(r.shape.stderr).toMatch(/seq is integer \(expected bigint\)/);

    // a column the verifier does not model
    r = await probeAfter("ALTER TABLE audit_events ADD COLUMN actor_role text");
    expect(r.probe).toBe("hash,prev_hash");
    expect(r.shape.status).toBe(3);
    expect(r.shape.stderr).toMatch(/unexpected column\(s\): actor_role/);
  });

  it("the migrated platform database carries the shape the verifier understands (when the configured database is migrated)", async (ctx) => {
    const [{ present }] = await admin.unsafe("SELECT to_regclass('public.audit_events') IS NOT NULL AS present");
    if (!present) {
      if (REQUIRED) throw new Error("AIVO_REQUIRE_DB_CERTIFICATION=1 but the configured database has no audit_events — it is not the migrated platform database");
      return ctx.skip();
    }
    const shape = (await admin.unsafe(SHAPE_SQL)).map((r: Record<string, unknown>) => String(Object.values(r)[0])).join("\n");
    const v = runVerifier(["check-shape"], `${shape}\n`);
    expect(v.stderr).toBe("");
    expect(v.status).toBe(0);
    expect((await admin.unsafe(PROBE_SQL))[0]).toEqual({ coalesce: "hash,prev_hash" });
  });
});
