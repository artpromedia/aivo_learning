/**
 * CC-09 — direct-DB attack tests for the model_deployment_bindings
 * invariants (migration 0248_model_binding_invariants).
 *
 * Runs against THROWAWAY PostgreSQL databases it creates itself
 * (aivo_cc09_bindings, aivo_cc09_bindings_legacy) from the admin URL in
 * AIVO_CC09_PG_ADMIN_URL (default: the local superuser). Applies 0201, 0215,
 * 0248, 0263, 0277 and 0477 in order — each migration inside ONE transaction, exactly
 * as the drizzle migrator does — then:
 *
 *   1. replays every `db`-layer case of the golden corpus
 *      (packages/aivo-intelligence-contracts/schemas/golden/binding-invariants.json)
 *      as a raw INSERT / UPDATE / DELETE by a database client and asserts the
 *      database accepts/rejects exactly what the Zod, JSON Schema and Python
 *      layers do — including attacks on the REFERENCED rollback-target row
 *      (delete / rename / model move / receipt downgrade) that never touch the
 *      production binding itself;
 *   2. proves the per-learner/tenant/adapter dimension is UNREPRESENTABLE
 *      (no such column);
 *   3. proves the legacy preflight: an unexplained invalid legacy row makes
 *      0248 fail and roll back completely; an explained row is quarantined,
 *      the violated constraint stays NOT VALID yet still refuses every write;
 *   4. proves the hand-written down migration reverses 0248 and that re-applying
 *      it is idempotent (on the clean registry AND on the legacy one);
 *   5. proves an unprivileged application role is bound by the same rules;
 *   6. planted defect: with either trigger DISABLED the self-referential FK
 *      still refuses a dangling target and the deletion/rename of a referenced
 *      target — the two lines are independent.
 *
 * Skips (loudly, with the reason) only when no PostgreSQL is reachable —
 * the house convention of the RLS and schema-parity suites.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres, { type Sql } from "postgres";
import { splitSqlStatements } from "../sql-statements.js";

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Binding = Record<string, Json>;
interface GoldenCase {
  id: string;
  expect: "accept" | "reject";
  layers: string[];
  layerNotes?: Record<string, string>;
  set: Record<string, Json>;
  unset: string[];
  db?: {
    receiptStatus?: string;
    active?: boolean;
    op?: "insert" | "update" | "delete";
    target?: string;
    assignments?: Record<string, Json>;
  };
  dbUnrepresentableColumn?: string;
  violations?: Record<string, string[]>;
}

const here = path.dirname(fileURLToPath(import.meta.url));
const DRIZZLE = path.resolve(here, "..", "..", "drizzle");
const JOURNAL = path.join(DRIZZLE, "meta", "_journal.json");
const CORPUS_PATH = path.resolve(
  here,
  "..",
  "..",
  "..",
  "aivo-intelligence-contracts",
  "schemas",
  "golden",
  "binding-invariants.json",
);
const corpus = JSON.parse(fs.readFileSync(CORPUS_PATH, "utf8")) as {
  base: Binding;
  dbSeed: { rows: Array<Binding & { db?: { receiptStatus?: string; active?: boolean } }> };
  cases: GoldenCase[];
};

const ADMIN_URL =
  process.env.AIVO_CC09_PG_ADMIN_URL ?? "postgres://postgres:postgres@127.0.0.1:5432/postgres";
const DB_MAIN = "aivo_cc09_bindings";
const DB_LEGACY = "aivo_cc09_bindings_legacy";
const APP_ROLE = "aivo_cc09_app";
const MIGRATIONS = ["0201_model_deployment_bindings", "0215_binding_receipt_gate"];
const M0248 = "0248_model_binding_invariants";
// ADR 0024 / CC-38: widens the family CHECK + predicate to the full 14-id family (applied on top of 0248).
const M0263 = "0263_model_family_dual_pools";
// F02: placeholder pins (all-zero digest, PLACEHOLDER deployment id) become unrepresentable.
const M0277 = "0277_model_binding_placeholder_refusal";
const M0504 = "0504_model_binding_media_families";
const FK = "model_deployment_bindings_rollback_target_fk";
const TRIGGERS = ["model_binding_rollback_target_guard", "model_binding_rollback_target_referenced_guard"];
const CHECKS = [
  "model_deployment_bindings_stage_ck",
  "model_deployment_bindings_model_family_ck",
  "model_deployment_bindings_ids_nonempty_ck",
  "model_deployment_bindings_artifact_digest_ck",
  "model_deployment_bindings_gateway_route_ck",
  "model_deployment_bindings_scorecard_keys_ck",
  "model_deployment_bindings_scorecard_origin_ck",
  "model_deployment_bindings_scorecard_describes_model_ck",
  "model_deployment_bindings_traffic_real_data_ck",
  "model_deployment_bindings_traffic_rollback_ck",
  "model_deployment_bindings_traffic_verified_receipt_ck",
  "model_deployment_bindings_rollback_not_self_ck",
  "model_deployment_bindings_artifact_digest_not_placeholder_ck",
  "model_deployment_bindings_deployment_id_not_placeholder_ck",
];

const quiet = { max: 1, onnotice: () => {} } as const;
let admin: Sql | null = null;
let main: Sql | null = null;
let skipReason = "";

function statementsOf(tag: string, dir = DRIZZLE): string[] {
  return fs
    .readFileSync(path.join(dir, `${tag}.sql`), "utf8")
    .split(/^--> statement-breakpoint\s*$/m)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** One transaction per migration file — the drizzle migrator's behaviour. */
async function applyMigration(sql: Sql, tag: string): Promise<void> {
  await sql.begin(async (tx) => {
    for (const st of statementsOf(tag)) await tx.unsafe(st);
  });
}
async function applyDown(sql: Sql, tag: string): Promise<void> {
  const text = fs.readFileSync(path.join(DRIZZLE, "down", `${tag}.down.sql`), "utf8");
  await sql.begin(async (tx) => {
    // The same dollar-quote-aware splitter migrate-down.ts uses in production,
    // so a down file with a DO block or a function body is exercised exactly
    // as the runner would execute it.
    for (const st of splitSqlStatements(text)) await tx.unsafe(st);
  });
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
function setPath(target: Binding, dotted: string, value: Json): void {
  const parts = dotted.split(".");
  let cur: Binding = target;
  for (const p of parts.slice(0, -1)) {
    if (typeof cur[p] !== "object" || cur[p] === null || Array.isArray(cur[p])) cur[p] = {};
    cur = cur[p] as Binding;
  }
  cur[parts[parts.length - 1]] = value;
}
function unsetPath(target: Binding, dotted: string): void {
  const parts = dotted.split(".");
  let cur: Binding = target;
  for (const p of parts.slice(0, -1)) cur = cur[p] as Binding;
  delete cur[parts[parts.length - 1]];
}
function buildBinding(c: GoldenCase): Binding {
  const b = clone(corpus.base);
  for (const [k, v] of Object.entries(c.set)) setPath(b, k, v);
  for (const k of c.unset) unsetPath(b, k);
  return b;
}

const KNOWN = new Set([
  "deploymentId", "modelId", "modelVersion", "artifactDigest", "stage", "scorecard",
  "gatewayRoute", "activatedAt", "rollbackDeploymentId", "db",
]);
const RECEIPT_DIGEST = "sha256:" + "1".repeat(64);

/** Raw INSERT as a database client would issue it. NOTE: postgres.js JSON-encodes a
 * parameter carrying an explicit ::jsonb cast, so OBJECTS are passed via sql.json (a pre-stringified
 * document would arrive double-encoded as a JSON string and fail scorecard_keys_ck).
 * activated_at goes through ::text so PostgreSQL — not the client library — parses it. */
async function insertBinding(sql: Sql, b: Binding, db: { receiptStatus?: string; active?: boolean } = {}) {
  const unknown = Object.keys(b).filter((k) => !KNOWN.has(k));
  if (unknown.length) throw new Error(`unrepresentable columns: ${unknown.join(",")}`);
  const status = db.receiptStatus ?? "verified";
  const verified = status === "verified";
  await sql`
    INSERT INTO model_deployment_bindings
      (deployment_id, model_id, model_version, artifact_digest, stage, scorecard, gateway_route,
       activated_at, rollback_deployment_id, active, receipt, receipt_digest, receipt_status)
    VALUES
      (${b.deploymentId as string}, ${b.modelId as string}, ${b.modelVersion as string},
       ${b.artifactDigest as string}, ${b.stage as string}, ${sql.json(b.scorecard as never)}::jsonb,
       ${b.gatewayRoute as string}, (${b.activatedAt as string}::text)::timestamp,
       ${(b.rollbackDeploymentId as string | undefined) ?? null}, ${db.active ?? true},
       ${verified ? sql.json({ test: "cc09" }) : null}::jsonb,
       ${verified ? RECEIPT_DIGEST : null}, ${status})`;
}

async function deleteBinding(sql: Sql, target: string) {
  await sql`DELETE FROM model_deployment_bindings WHERE deployment_id = ${target}`;
}

async function updateBinding(sql: Sql, target: string, assignments: Record<string, Json>) {
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [col, val] of Object.entries(assignments)) {
    if (!/^[a-z_]+$/.test(col)) throw new Error(`bad column ${col}`);
    if (val && typeof val === "object" && !Array.isArray(val) && "$jsonbSet" in val) {
      const [key, value] = (val as { $jsonbSet: [string, string] }).$jsonbSet;
      params.push([key], value);
      sets.push(`${col} = jsonb_set(${col}, $${params.length - 1}::text[], to_jsonb($${params.length}::text))`);
    } else if (val === null) {
      sets.push(`${col} = NULL`);
    } else {
      params.push(val);
      sets.push(`${col} = $${params.length}`);
    }
  }
  params.push(target);
  await sql.unsafe(`UPDATE model_deployment_bindings SET ${sets.join(", ")} WHERE deployment_id = $${params.length}`, params as never);
}

class Rollback extends Error {
  constructor(public outcome: { accepted: boolean; message: string }) {
    super("rollback");
  }
}
/** Run `op` in a transaction that is ALWAYS rolled back; report its outcome. */
async function attempt(sql: Sql, op: (tx: Sql) => Promise<void>): Promise<{ accepted: boolean; message: string }> {
  try {
    await sql.begin(async (tx) => {
      let outcome: { accepted: boolean; message: string };
      try {
        await op(tx as unknown as Sql);
        outcome = { accepted: true, message: "" };
      } catch (e) {
        outcome = { accepted: false, message: (e as Error).message };
      }
      throw new Rollback(outcome);
    });
  } catch (e) {
    if (e instanceof Rollback) return e.outcome;
    throw e;
  }
  throw new Error("unreachable");
}

async function constraintState(sql: Sql): Promise<Map<string, boolean>> {
  const rows = await sql<{ conname: string; convalidated: boolean }[]>`
    SELECT conname, convalidated FROM pg_constraint
    WHERE conrelid = 'model_deployment_bindings'::regclass`;
  return new Map(rows.map((r) => [r.conname, r.convalidated]));
}

async function seed(sql: Sql) {
  for (const row of corpus.dbSeed.rows) {
    const { db, ...wire } = row;
    await insertBinding(sql, wire as Binding, db ?? {});
  }
}

function dbUrl(name: string): string {
  const u = new URL(ADMIN_URL);
  u.pathname = `/${name}`;
  return u.toString();
}

beforeAll(async () => {
  try {
    admin = postgres(ADMIN_URL, quiet);
    await admin`SELECT 1`;
  } catch (e) {
    skipReason = `no PostgreSQL reachable at the admin URL (${(e as Error).message}); set AIVO_CC09_PG_ADMIN_URL`;
    admin = null;
    return;
  }
  for (const name of [DB_MAIN, DB_LEGACY]) {
    await admin.unsafe(`DROP DATABASE IF EXISTS ${name}`);
    await admin.unsafe(`CREATE DATABASE ${name}`);
  }
  main = postgres(dbUrl(DB_MAIN), quiet);
  for (const tag of MIGRATIONS) await applyMigration(main, tag);
  await applyMigration(main, M0248);
  await applyMigration(main, M0263);
  await applyMigration(main, M0277);
  await applyMigration(main, M0504);
  await seed(main);
}, 120_000);

afterAll(async () => {
  await main?.end({ timeout: 5 });
  if (admin && process.env.AIVO_CC09_KEEP_DB !== "1") {
    for (const name of [DB_MAIN, DB_LEGACY]) await admin.unsafe(`DROP DATABASE IF EXISTS ${name}`);
  }
  await admin?.end({ timeout: 5 });
}, 60_000);

const DB_CASES = corpus.cases.filter((c) => c.layers.includes("db"));
const UNREPRESENTABLE = corpus.cases.filter((c) => c.dbUnrepresentableColumn);

describe("0248 applies on a clean registry", () => {
  it("adds every CHECK (validated), the self-referential rollback-target FK (validated, RESTRICT both ways) and both rollback-target triggers", async (ctx) => {
    if (!main) return ctx.skip(skipReason);
    const state = await constraintState(main);
    for (const name of CHECKS) expect(state.get(name), name).toBe(true);
    expect(state.get(FK), FK).toBe(true);
    const [fk] = await main<{ def: string }[]>`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = ${FK}`;
    expect(fk.def).toMatch(/FOREIGN KEY \(rollback_deployment_id\) REFERENCES model_deployment_bindings\(deployment_id\) ON UPDATE RESTRICT ON DELETE RESTRICT/);
    const trig = await main<{ tgname: string }[]>`
      SELECT tgname FROM pg_trigger WHERE tgrelid = 'model_deployment_bindings'::regclass AND NOT tgisinternal`;
    for (const name of TRIGGERS) expect(trig.map((t) => t.tgname), name).toContain(name);
    const seeded = await main<{ n: number }[]>`SELECT count(*)::int AS n FROM model_deployment_bindings`;
    expect(seeded[0].n).toBe(corpus.dbSeed.rows.length);
  });

  it("the gateway-route CHECK carries the exact twin pattern of the contract", async (ctx) => {
    if (!main) return ctx.skip(skipReason);
    const [row] = await main<{ def: string }[]>`
      SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
      WHERE conname = 'model_deployment_bindings_gateway_route_ck'`;
    const corpusPattern = JSON.parse(
      fs.readFileSync(path.resolve(CORPUS_PATH, "..", "..", "ModelDeploymentBinding.schema.json"), "utf8"),
    ).definitions.ModelDeploymentBinding.properties.gatewayRoute.pattern as string;
    expect(row.def).toContain(corpusPattern);
  });

  it("journal entry (orchestrator-owned) is either pending or exactly idx 248 / tag 0248", () => {
    const journal = JSON.parse(fs.readFileSync(JOURNAL, "utf8")) as { entries: Array<{ idx: number; tag: string; version: string }> };
    const entry = journal.entries.find((e) => e.tag === M0248);
    if (!entry) {
      console.warn(`[cc-09] ${M0248} is not journaled yet — orchestrator action pending (idx 248, version 7)`);
      return;
    }
    expect(entry.idx).toBe(248);
    expect(entry.version).toBe("7");
  });
});

describe("golden corpus — database layer (direct INSERT/UPDATE/DELETE as a client)", () => {
  it("covers both sides of the rollback-target rule (referencing row AND referenced target)", () => {
    const ids = DB_CASES.map((c) => c.id);
    for (const needle of [
      "reject-db-rollback-target-missing",
      "reject-db-rollback-target-other-model",
      "reject-db-delete-referenced-rollback-target",
      "reject-db-rename-referenced-rollback-target",
      "reject-db-downgrade-referenced-rollback-target-receipt",
      "reject-db-move-referenced-rollback-target-to-other-model",
      "reject-db-reactivate-row-whose-rollback-target-is-invalid",
      "accept-db-delete-unreferenced-binding",
    ]) expect(ids, needle).toContain(needle);
    expect(DB_CASES.filter((c) => c.db?.op === "delete").length).toBeGreaterThanOrEqual(2);
  });

  for (const c of DB_CASES) {
    it(`${c.id} → ${c.expect}`, async (ctx) => {
      if (!main) return ctx.skip(skipReason);
      const outcome = await attempt(main, async (tx) => {
        if (c.db?.op === "update") {
          await updateBinding(tx, c.db.target!, c.db.assignments ?? {});
        } else if (c.db?.op === "delete") {
          await deleteBinding(tx, c.db.target!);
        } else {
          await insertBinding(tx, buildBinding(c), c.db ?? {});
        }
      });
      expect(outcome.accepted, outcome.message).toBe(c.expect === "accept");
      const expectedMessages = c.violations?.db ?? [];
      if (c.expect === "reject" && expectedMessages.length) {
        expect(
          expectedMessages.some((m) => outcome.message.includes(m)),
          `${c.id}: expected one of ${JSON.stringify(expectedMessages)} in "${outcome.message}"`,
        ).toBe(true);
      }
    });
  }

  for (const c of UNREPRESENTABLE) {
    it(`${c.id} → unrepresentable (no column ${c.dbUnrepresentableColumn})`, async (ctx) => {
      if (!main) return ctx.skip(skipReason);
      const cols = await main<{ column_name: string }[]>`
        SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'model_deployment_bindings'`;
      const names = cols.map((r) => r.column_name);
      expect(names).not.toContain(c.dbUnrepresentableColumn);
      expect(names.some((n) => /learner|tenant|adapter|school|district|family/.test(n))).toBe(false);
    });
  }

  it("an unprivileged application role is bound by the same constraints", async (ctx) => {
    if (!main) return ctx.skip(skipReason);
    await main.unsafe(`DROP ROLE IF EXISTS ${APP_ROLE}`);
    await main.unsafe(`CREATE ROLE ${APP_ROLE} LOGIN PASSWORD 'cc09-app'`);
    await main.unsafe(`GRANT SELECT, INSERT, UPDATE, DELETE ON model_deployment_bindings TO ${APP_ROLE}`);
    const u = new URL(dbUrl(DB_MAIN));
    u.username = APP_ROLE;
    u.password = "cc09-app";
    const app = postgres(u.toString(), quiet);
    try {
      const synthetic = buildBinding(corpus.cases.find((c) => c.id === "reject-production-synthetic-scorecard")!);
      const refused = await attempt(app, (tx) => insertBinding(tx, synthetic));
      expect(refused.accepted).toBe(false);
      expect(refused.message).toContain("model_deployment_bindings_traffic_real_data_ck");
      // Deleting a referenced rollback target is refused for the role too.
      const del = await attempt(app, (tx) => deleteBinding(tx, "dep-aivo-kt-0.9.0-staging"));
      expect(del.accepted).toBe(false);
      expect(del.message).toMatch(/is the rollback target of|violates foreign key constraint/);
      // The role cannot remove any guard either.
      await expect(app.unsafe(`ALTER TABLE model_deployment_bindings DROP CONSTRAINT model_deployment_bindings_traffic_real_data_ck`)).rejects.toThrow(/must be owner|permission denied/);
      await expect(app.unsafe(`ALTER TABLE model_deployment_bindings DROP CONSTRAINT ${FK}`)).rejects.toThrow(/must be owner|permission denied/);
      for (const name of TRIGGERS) {
        await expect(app.unsafe(`ALTER TABLE model_deployment_bindings DISABLE TRIGGER ${name}`)).rejects.toThrow(/must be owner|permission denied/);
      }
    } finally {
      await app.end({ timeout: 5 });
    }
  });

  it("planted defect: with a trigger DISABLED the self-referential FK still holds (the two lines are independent)", async (ctx) => {
    if (!main) return ctx.skip(skipReason);
    // Referencing side: the FK refuses a dangling target even without the trigger.
    const dangling = buildBinding(corpus.cases.find((c) => c.id === "reject-db-rollback-target-missing")!);
    const noRefGuard = await attempt(main, async (tx) => {
      await tx.unsafe(`ALTER TABLE model_deployment_bindings DISABLE TRIGGER model_binding_rollback_target_guard`);
      await insertBinding(tx, dangling);
    });
    expect(noRefGuard.accepted).toBe(false);
    expect(noRefGuard.message).toContain("violates foreign key constraint");
    // Target side: the FK refuses deleting / renaming a referenced target even without the trigger.
    for (const op of [
      (tx: Sql) => deleteBinding(tx, "dep-aivo-kt-0.9.0-staging"),
      (tx: Sql) => updateBinding(tx, "dep-aivo-kt-0.9.0-staging", { deployment_id: "dep-aivo-kt-0.9.0-staging-renamed" }),
    ]) {
      const noTargetGuard = await attempt(main, async (tx) => {
        await tx.unsafe(`ALTER TABLE model_deployment_bindings DISABLE TRIGGER model_binding_rollback_target_referenced_guard`);
        await op(tx);
      });
      expect(noTargetGuard.accepted).toBe(false);
      expect(noTargetGuard.message).toContain("violates foreign key constraint");
    }
    // Every ALTER above ran inside a rolled-back transaction: both triggers are still enabled.
    const enabled = await main<{ tgname: string; tgenabled: string }[]>`
      SELECT tgname, tgenabled FROM pg_trigger WHERE tgrelid = 'model_deployment_bindings'::regclass AND NOT tgisinternal`;
    for (const name of TRIGGERS) expect(enabled.find((t) => t.tgname === name)?.tgenabled, name).toBe("O");
  });
});

describe("legacy preflight (throwaway database with a pre-existing invalid row)", () => {
  it("refuses an unexplained invalid legacy row and leaves nothing behind; quarantines an explained one (incl. a dangling rollback target: FK stays NOT VALID yet enforces); re-apply is a no-op", async (ctx) => {
    if (!admin) return ctx.skip(skipReason);
    const legacy = postgres(dbUrl(DB_LEGACY), quiet);
    try {
      for (const tag of MIGRATIONS) await applyMigration(legacy, tag);
      // A synthetic-justified, rollback-less, unverified PRODUCTION row written before any guard existed.
      await legacy`
        INSERT INTO model_deployment_bindings
          (deployment_id, model_id, model_version, artifact_digest, stage, scorecard, gateway_route, receipt_status, active)
        VALUES ('legacy-prod-1', 'aivo-educore', '0.1.0', ${"sha256:" + "9".repeat(64)}, 'production',
                ${legacy.json({ scorecardId: "s", modelId: "aivo-educore", modelVersion: "0.1.0", evaluatedAt: "2025-01-01T00:00:00Z", dataOrigin: "synthetic", datasetManifestIds: ["m"] })}::jsonb,
                'model-serving-svc:/v1/aivo-educore/invoke', 'unverified_legacy', true)`;
      // A valid legacy row must not be disturbed.
      await legacy`
        INSERT INTO model_deployment_bindings
          (deployment_id, model_id, model_version, artifact_digest, stage, scorecard, gateway_route, receipt_status, active)
        VALUES ('legacy-offline-ok', 'aivo-kt', '0.1.0', ${"sha256:" + "8".repeat(64)}, 'offline',
                ${legacy.json({ scorecardId: "s2", modelId: "aivo-kt", modelVersion: "0.1.0", evaluatedAt: "2025-01-01T00:00:00Z", dataOrigin: "synthetic", datasetManifestIds: ["m"] })}::jsonb,
                'model-serving-svc:/v1/aivo-kt/invoke', 'unverified_legacy', true)`;
      // A row-level-VALID canary whose rollback target was deleted before any guard existed (cross-row violation only).
      await legacy`
        INSERT INTO model_deployment_bindings
          (deployment_id, model_id, model_version, artifact_digest, stage, scorecard, gateway_route, rollback_deployment_id, receipt, receipt_digest, receipt_status, active)
        VALUES ('legacy-canary-dangling', 'aivo-kt', '0.2.0', ${"sha256:" + "7".repeat(64)}, 'canary',
                ${legacy.json({ scorecardId: "s3", modelId: "aivo-kt", modelVersion: "0.2.0", evaluatedAt: "2025-02-01T00:00:00Z", dataOrigin: "real", datasetManifestIds: ["m"] })}::jsonb,
                'model-serving-svc:/v1/aivo-kt/invoke', 'legacy-gone', ${legacy.json({ test: "cc09" })}::jsonb, ${RECEIPT_DIGEST}, 'verified', true)`;

      // 1. Unexplained → the whole migration fails and rolls back (both offenders named).
      await expect(applyMigration(legacy, M0248)).rejects.toThrow(/unexplained legacy row.*legacy-canary-dangling, legacy-prod-1/);
      const after = await constraintState(legacy);
      for (const name of CHECKS) expect(after.has(name), `${name} must not exist after a refused preflight`).toBe(false);
      const tables = await legacy<{ table_name: string }[]>`
        SELECT table_name FROM information_schema.tables WHERE table_name = 'model_binding_invariant_exceptions'`;
      expect(tables.length).toBe(0);

      // 2. Operator explains the row (the ledger DDL is the migration's own first statement).
      await legacy.unsafe(statementsOf(M0248)[0]);
      await expect(
        legacy`INSERT INTO model_binding_invariant_exceptions (deployment_id, reason, recorded_by) VALUES ('legacy-prod-1', 'too short', 'ops')`,
      ).rejects.toThrow(/model_binding_invariant_exceptions_reason_ck/);
      await legacy`
        INSERT INTO model_binding_invariant_exceptions (deployment_id, reason, recorded_by, ticket)
        VALUES ('legacy-prod-1', 'pre-ADR-0018 synthetic production binding; never served traffic; kept for audit', 'cc09-test-operator', 'AIVO-CC09'),
               ('legacy-canary-dangling', 'canary whose rollback target row was removed before 0248; parked for audit', 'cc09-test-operator', 'AIVO-CC09')`;
      await applyMigration(legacy, M0248);

      // 3. Quarantined, never active again; the violated constraints stay NOT VALID but enforce every write.
      const [row] = await legacy<{ active: boolean; stage: string }[]>`SELECT active, stage FROM model_deployment_bindings WHERE deployment_id = 'legacy-prod-1'`;
      expect(row.active).toBe(false);
      expect(row.stage).toBe("production");
      const [ok] = await legacy<{ active: boolean }[]>`SELECT active FROM model_deployment_bindings WHERE deployment_id = 'legacy-offline-ok'`;
      expect(ok.active).toBe(true);
      const [ledger] = await legacy<{ quarantined_at: Date | null }[]>`SELECT quarantined_at FROM model_binding_invariant_exceptions WHERE deployment_id = 'legacy-prod-1'`;
      expect(ledger.quarantined_at).not.toBeNull();
      const state = await constraintState(legacy);
      expect(state.get("model_deployment_bindings_traffic_real_data_ck")).toBe(false);
      expect(state.get("model_deployment_bindings_traffic_rollback_ck")).toBe(false);
      expect(state.get("model_deployment_bindings_traffic_verified_receipt_ck")).toBe(false);
      expect(state.get("model_deployment_bindings_stage_ck")).toBe(true);
      expect(state.get("model_deployment_bindings_gateway_route_ck")).toBe(true);
      const reactivate = await attempt(legacy, (tx) => tx`UPDATE model_deployment_bindings SET active = true WHERE deployment_id = 'legacy-prod-1'`.then(() => undefined));
      expect(reactivate.accepted).toBe(false);
      expect(reactivate.message).toMatch(/model_deployment_bindings_traffic_(real_data|rollback|verified_receipt)_ck/);
      const fresh = await attempt(legacy, (tx) => insertBinding(tx, { ...clone(corpus.base), deploymentId: "legacy-prod-2", scorecard: { ...(corpus.base.scorecard as Binding), dataOrigin: "synthetic" } }, { receiptStatus: "unverified_legacy" }));
      expect(fresh.accepted).toBe(false);

      // 4. The dangling-target row: quarantined; the FK is left NOT VALID (historical row survives) but
      //    still enforces every new write and every delete/rename of a referenced target; the parked
      //    row can never be re-activated (activation re-runs the referencing-side check).
      const [dangling] = await legacy<{ active: boolean }[]>`SELECT active FROM model_deployment_bindings WHERE deployment_id = 'legacy-canary-dangling'`;
      expect(dangling.active).toBe(false);
      expect(state.get(FK), "FK stays NOT VALID for the explained dangling row").toBe(false);
      const reactivateDangling = await attempt(legacy, (tx) => tx`UPDATE model_deployment_bindings SET active = true WHERE deployment_id = 'legacy-canary-dangling'`.then(() => undefined));
      expect(reactivateDangling.accepted).toBe(false);
      expect(reactivateDangling.message).toContain("rollback target legacy-gone does not exist");
      const danglingInsert = await attempt(legacy, async (tx) => {
        await tx.unsafe(`ALTER TABLE model_deployment_bindings DISABLE TRIGGER model_binding_rollback_target_guard`);
        await insertBinding(tx, { ...clone(corpus.base), deploymentId: "legacy-prod-3", rollbackDeploymentId: "legacy-gone-too" });
      });
      expect(danglingInsert.accepted, "NOT VALID FK still refuses a new dangling reference").toBe(false);
      expect(danglingInsert.message).toContain("violates foreign key constraint");

      // 5. Re-applying the migration on the legacy registry is a no-op (idempotent): the quarantined rows
      //    are not re-touched (a NOT VALID CHECK would refuse that UPDATE) and nothing changes.
      const rowsBeforeReapply = await legacy<{ deployment_id: string; active: boolean }[]>`SELECT deployment_id, active FROM model_deployment_bindings ORDER BY 1`;
      await applyMigration(legacy, M0248);
      const rowsAfterReapply = await legacy<{ deployment_id: string; active: boolean }[]>`SELECT deployment_id, active FROM model_deployment_bindings ORDER BY 1`;
      expect(rowsAfterReapply).toEqual(rowsBeforeReapply);
      const again = await constraintState(legacy);
      expect([...again.entries()].sort()).toEqual([...state.entries()].sort());
    } finally {
      await legacy.end({ timeout: 5 });
    }
  }, 120_000);
});

describe("down migration", () => {
  it("removes every 0248 guard, drops the exceptions ledger (exported first by migrate-down), and re-applying is idempotent", async (ctx) => {
    if (!main) return ctx.skip(skipReason);
    await applyDown(main, M0504);
    await applyDown(main, M0277);
    await applyDown(main, M0263);
    await applyDown(main, M0248);
    const down = await constraintState(main);
    for (const name of CHECKS) expect(down.has(name), name).toBe(false);
    expect(down.has(FK)).toBe(false);
    const trig = await main<{ tgname: string }[]>`SELECT tgname FROM pg_trigger WHERE tgrelid = 'model_deployment_bindings'::regclass AND NOT tgisinternal`;
    expect(trig.length).toBe(0);
    // The 0215 receipt gate is untouched by the 0248 down.
    expect(down.get("model_deployment_bindings_receipt_status_ck")).toBe(true);
    // The ledger is dropped so the schema returns exactly to the pre-0248 shape (reversibility harness);
    // src/migrate-down.ts exports its rows first because it is registered in destructive-exports.json.
    const ledger = await main<{ table_name: string }[]>`SELECT table_name FROM information_schema.tables WHERE table_name = 'model_binding_invariant_exceptions'`;
    expect(ledger.length).toBe(0);
    const exports = JSON.parse(fs.readFileSync(path.resolve(__dirname, "..", "..", "drizzle", "down", "destructive-exports.json"), "utf8")) as Record<string, Array<{ table: string }>>;
    expect((exports[M0248] ?? []).map((e) => e.table)).toContain("model_binding_invariant_exceptions");
    // Without the guard the database accepts the attack again (proves the guard was load-bearing)...
    const synthetic = buildBinding(corpus.cases.find((c) => c.id === "reject-production-synthetic-scorecard")!);
    expect((await attempt(main, (tx) => insertBinding(tx, synthetic))).accepted).toBe(true);
    // ...including deleting a referenced rollback target (proves the target-side guard + FK were load-bearing)...
    expect((await attempt(main, (tx) => deleteBinding(tx, "dep-aivo-kt-0.9.0-staging"))).accepted).toBe(true);
    // ...and re-applying restores every guard.
    await applyMigration(main, M0248);
    await applyMigration(main, M0263);
    await applyMigration(main, M0277);
    await applyMigration(main, M0504);
    const up = await constraintState(main);
    for (const name of CHECKS) expect(up.get(name), name).toBe(true);
    expect(up.get(FK)).toBe(true);
    const trigUp = await main<{ tgname: string }[]>`SELECT tgname FROM pg_trigger WHERE tgrelid = 'model_deployment_bindings'::regclass AND NOT tgisinternal`;
    expect(trigUp.map((t) => t.tgname).sort()).toEqual([...TRIGGERS].sort());
    expect((await attempt(main, (tx) => insertBinding(tx, synthetic))).accepted).toBe(false);
    const delAgain = await attempt(main, (tx) => deleteBinding(tx, "dep-aivo-kt-0.9.0-staging"));
    expect(delAgain.accepted).toBe(false);
    expect(delAgain.message).toContain("is the rollback target of");
  }, 60_000);
});
