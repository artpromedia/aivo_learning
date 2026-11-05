/**
 * SEC-3 slice 1 (migration 0382) — tenant row-level security for the
 * non-owner `app_runtime` role on the child-data tables the slice list
 * names (packages/db/rls/runtime-role-slices.json).
 *
 * Applies the FULL journal to a real Postgres (AIVO_TEST_DATABASE_URL, else
 * DATABASE_URL; CI's infra job provides one), then proves:
 *
 *   1. every slice table has row level security with a tenant policy keyed
 *      on app.tenant_id and compared as a uuid (USING and WITH CHECK), and
 *      FORCE exactly as the slice list pins it;
 *   2. app_runtime is no superuser, has no BYPASSRLS, owns none of them and
 *      holds DML only (TRUNCATE would bypass row security);
 *   3. for each table 0382 protects for the first time, as app_runtime with
 *      tenant A set: tenant B's row is invisible, an INSERT or a re-tenanting
 *      UPDATE carrying B's id is refused by row security (42501), B's row
 *      cannot be updated or deleted; with no tenant set nothing is visible.
 *
 * Every probe runs in a transaction that is rolled back. The certification
 * legs prove the same on ALL slice tables (scripts/ci/db-certification.mjs,
 * runtimeRole.isolation); this suite pins the migration itself. Skips with no
 * database on ordinary runs; under AIVO_REQUIRE_DB_CERTIFICATION=1 a missing
 * database FAILS instead of skipping.
 */
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set — the SEC-3 slice 1 RLS suite must execute, not skip",
  );
}

const here = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS = path.resolve(here, "..", "..", "drizzle");

interface SliceTable {
  table: string;
  slice: number;
  force: boolean;
  key?: { column: string; value: string };
  insert: string;
}
interface SliceSpec {
  role: string;
  fixture: { ids: string[]; setup: string[] };
  tables: SliceTable[];
}
const SPEC: SliceSpec = JSON.parse(fs.readFileSync(path.resolve(here, "..", "..", "rls", "runtime-role-slices.json"), "utf8"));
/** The tables 0382 gives a tenant policy for the first time (the rest already had one: 0106, 0222, 0381). */
const NEW_IN_0382 = ["learner_profile_acknowledgements", "tenant_student_data_consent", "iep_evaluations"];
const TENANT_EXPR = /^\(?tenant_id = \(NULLIF\(current_setting\('app\.tenant_id'::text, true\), ''::text\)\)::uuid\)?$/;

type Values = Record<string, string>;
const fill = (text: string, values: Values) =>
  text.replace(/\{\{([a-z_]+)\}\}/g, (_, name: string) => {
    const v = values[name];
    if (v === undefined || !/^[A-Za-z0-9@._-]+$/.test(v)) throw new Error(`no safe value for {{${name}}}`);
    return `'${v}'`;
  });
const identity = (tag: string): Values => {
  const suffix = randomUUID().slice(0, 8);
  return {
    ...Object.fromEntries(SPEC.fixture.ids.map((n) => [n, randomUUID()])),
    label: `slice1-${tag}-${suffix}`,
    email: `slice1-${tag}-${suffix}@rls-isolation.invalid`,
  };
};

describe.runIf(!!url)("SEC-3 slice 1 (0382) — tenant RLS for app_runtime on the child-data tables", () => {
  let sql: postgres.Sql;

  beforeAll(async () => {
    const client = postgres(url!, { max: 1, onnotice: () => {} });
    await migrate(drizzle(client), { migrationsFolder: MIGRATIONS });
    await client.end({ timeout: 5 });
    sql = postgres(url!, { max: 2, onnotice: () => {} });
  }, 180_000);

  afterAll(async () => {
    await sql?.end({ timeout: 5 });
  });

  it("every slice table: RLS on, a uuid tenant policy for USING and WITH CHECK, FORCE as the slice list pins it", async () => {
    for (const t of SPEC.tables) {
      const [c] = await sql<{ rls: boolean; force: boolean }[]>`
        SELECT relrowsecurity AS rls, relforcerowsecurity AS force FROM pg_class WHERE oid = ${`public.${t.table}`}::regclass`;
      expect({ table: t.table, rls: c.rls, force: c.force }).toEqual({ table: t.table, rls: true, force: t.force });
      const policies = await sql<{ name: string; cmd: string; qual: string | null; check: string | null }[]>`
        SELECT polname AS name, polcmd AS cmd, pg_get_expr(polqual, polrelid) AS qual, pg_get_expr(polwithcheck, polrelid) AS check
          FROM pg_policy WHERE polrelid = ${`public.${t.table}`}::regclass`;
      const tenant = policies.find((p) => p.cmd === "*" && TENANT_EXPR.test(p.qual ?? "") && TENANT_EXPR.test(p.check ?? ""));
      expect(tenant, `${t.table} carries a FOR ALL tenant policy: ${JSON.stringify(policies)}`).toBeTruthy();
    }
  });

  it("whole_learner_share_requests compares tenant_id as a uuid, no longer tenant_id::text", async () => {
    const [p] = await sql<{ qual: string }[]>`
      SELECT pg_get_expr(polqual, polrelid) AS qual FROM pg_policy
       WHERE polrelid = 'public.whole_learner_share_requests'::regclass AND polname = 'whole_learner_share_requests_tenant'`;
    expect(p.qual).toMatch(TENANT_EXPR);
    expect(p.qual).not.toMatch(/tenant_id\)?::text/);
  });

  it("app_runtime: not a superuser, no BYPASSRLS, owns no slice table, DML only on each", async () => {
    const [r] = await sql<{ rolsuper: boolean; rolbypassrls: boolean }[]>`SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = ${SPEC.role}`;
    expect(r).toEqual({ rolsuper: false, rolbypassrls: false });
    for (const t of SPEC.tables) {
      const [p] = await sql<Record<string, boolean>[]>`
        SELECT pg_get_userbyid(relowner) = ${SPEC.role} AS owner,
               has_table_privilege(${SPEC.role}, oid, 'SELECT') AS select, has_table_privilege(${SPEC.role}, oid, 'INSERT') AS insert,
               has_table_privilege(${SPEC.role}, oid, 'UPDATE') AS update, has_table_privilege(${SPEC.role}, oid, 'DELETE') AS delete,
               has_table_privilege(${SPEC.role}, oid, 'TRUNCATE') AS truncate, has_table_privilege(${SPEC.role}, oid, 'REFERENCES') AS references,
               has_table_privilege(${SPEC.role}, oid, 'TRIGGER') AS trigger
          FROM pg_class WHERE oid = ${`public.${t.table}`}::regclass`;
      expect({ table: t.table, ...p }).toEqual({
        table: t.table, owner: false, select: true, insert: true, update: true, delete: true, truncate: false, references: false, trigger: false,
      });
    }
  });

  for (const name of NEW_IN_0382) {
    it(`${name}: tenant B is out of reach from tenant A's context, and nothing is visible without a tenant`, async () => {
      const t = SPEC.tables.find((x) => x.table === name)!;
      expect(t, `${name} is in the slice list`).toBeTruthy();
      const A = identity("a");
      const B = identity("b");
      const rowA = randomUUID();
      const rowB = randomUUID();
      const key = t.key ?? { column: "id", value: "row" };
      const keyA = key.value === "row" ? rowA : A[key.value];
      const keyB = key.value === "row" ? rowB : B[key.value];
      const tx = await sql.reserve();
      const refusal = async (stmt: string): Promise<string> => {
        await tx.unsafe("SAVEPOINT probe");
        try {
          const res = await tx.unsafe(stmt);
          await tx.unsafe("ROLLBACK TO SAVEPOINT probe");
          return `accepted:${res.count}`;
        } catch (err) {
          await tx.unsafe("ROLLBACK TO SAVEPOINT probe");
          return String((err as { code?: string }).code);
        }
      };
      const count = async (where = "") =>
        Number((await tx.unsafe(`SELECT count(*)::int AS n FROM ${name} ${where}`))[0].n);
      try {
        await tx.unsafe("BEGIN");
        await tx.unsafe(`SET LOCAL ROLE ${SPEC.role}`);
        await tx.unsafe("SET LOCAL row_security = on");
        // Each tenant writes its own rows in its own context — the policy must admit that.
        for (const [who, row] of [[B, rowB], [A, rowA]] as const) {
          await tx.unsafe(`SELECT set_config('app.tenant_id', '${who.tenant}', true)`);
          for (const s of SPEC.fixture.setup) await tx.unsafe(fill(s, who));
          await tx.unsafe(fill(t.insert, { ...who, row }));
        }
        // Tenant A's context.
        await tx.unsafe(`SELECT set_config('app.tenant_id', '${A.tenant}', true)`);
        expect(await count(`WHERE ${key.column} = '${keyA}'`)).toBe(1);
        expect(await count(`WHERE ${key.column} = '${keyB}'`)).toBe(0);
        expect(await count(`WHERE tenant_id = '${B.tenant}'`)).toBe(0);
        expect(await refusal(fill(t.insert, { ...B, row: randomUUID() }))).toBe("42501");
        expect(await refusal(`UPDATE ${name} SET tenant_id = '${B.tenant}' WHERE ${key.column} = '${keyA}'`)).toBe("42501");
        expect(await refusal(`UPDATE ${name} SET tenant_id = tenant_id WHERE ${key.column} = '${keyB}'`)).toBe("accepted:0");
        expect(await refusal(`DELETE FROM ${name} WHERE ${key.column} = '${keyB}'`)).toBe("accepted:0");
        // No tenant: nothing at all (the pooled-connection '' case).
        await tx.unsafe("SELECT set_config('app.tenant_id', '', true)");
        expect(await count()).toBe(0);
      } finally {
        await tx.unsafe("ROLLBACK");
        tx.release();
      }
    });
  }
});
