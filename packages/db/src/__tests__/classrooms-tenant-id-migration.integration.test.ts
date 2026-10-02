import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres, { type Sql } from "postgres";
import { splitSqlStatements } from "../sql-statements.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DB_ROOT = path.resolve(HERE, "..", "..");
const UP_SQL = readFileSync(path.join(DB_ROOT, "drizzle/0304_classrooms_tenant_id.sql"), "utf8");
const DOWN_SQL = readFileSync(path.join(DB_ROOT, "drizzle/down/0304_classrooms_tenant_id.down.sql"), "utf8");
const NOT_NULL_SQL = readFileSync(path.join(DB_ROOT, "drizzle/0305_classrooms_tenant_not_null.sql"), "utf8");

let client: Sql | null = null;
let admin: Sql | null = null;
let stopContainer: (() => Promise<void>) | null = null;
let databaseName = "";
let skipReason = "";

function withDatabase(url: string, database: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  return parsed.toString();
}

async function resolveBaseUrl(): Promise<string | null> {
  if (process.env.AIVO_TEST_DATABASE_URL) return process.env.AIVO_TEST_DATABASE_URL;
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  try {
    const { PostgreSqlContainer } = await import("@testcontainers/postgresql");
    const container = await new PostgreSqlContainer("postgres:16").start();
    stopContainer = async () => {
      await container.stop();
    };
    return container.getConnectionUri();
  } catch {
    return null;
  }
}

async function runScript(db: Sql, content: string): Promise<void> {
  await runStatements(db, splitSqlStatements(content));
}

async function runStatements(db: Sql, statements: string[]): Promise<void> {
  await db.begin(async (tx) => {
    for (const statement of statements) {
      await tx.unsafe(statement);
    }
  });
}

async function resetTables(db: Sql): Promise<void> {
  await db.unsafe("DROP TABLE IF EXISTS public.classrooms, public.schools, public.users, public.tenants CASCADE");
  await db.unsafe("CREATE TABLE public.tenants (id uuid PRIMARY KEY)");
  await db.unsafe(
    "CREATE TABLE public.users (id uuid PRIMARY KEY, tenant_id uuid NOT NULL REFERENCES public.tenants(id))",
  );
  await db.unsafe(
    "CREATE TABLE public.schools (id uuid PRIMARY KEY, tenant_id uuid NOT NULL REFERENCES public.tenants(id))",
  );
}

async function createLegacyShape(db: Sql): Promise<void> {
  await db.unsafe(`
    CREATE TABLE public.classrooms (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      tenant_id uuid NOT NULL,
      school_id uuid REFERENCES public.schools(id),
      teacher_id uuid REFERENCES public.users(id),
      name varchar(255) NOT NULL,
      grade_level varchar(50),
      subject varchar(100),
      academic_year varchar(20),
      status varchar(20) DEFAULT 'active',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      capacity integer
    )
  `);
}

async function createRepoShape(db: Sql): Promise<void> {
  await db.unsafe(`
    CREATE TABLE public.classrooms (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      school_id uuid NOT NULL,
      name varchar(255) NOT NULL,
      grade_level varchar(20),
      subject varchar(100),
      teacher_id uuid,
      capacity integer,
      created_at timestamp DEFAULT now() NOT NULL
    )
  `);
}

async function seedSchool(db: Sql): Promise<{ tenantId: string; schoolId: string }> {
  const tenantId = randomUUID();
  const schoolId = randomUUID();
  await db`INSERT INTO public.tenants (id) VALUES (${tenantId})`;
  await db`INSERT INTO public.schools (id, tenant_id) VALUES (${schoolId}, ${tenantId})`;
  return { tenantId, schoolId };
}

async function columns(db: Sql): Promise<
  Map<string, { notNull: boolean; formattedType: string; defaultValue: string | null }>
> {
  const rows = await db<
    { attname: string; attnotnull: boolean; formatted_type: string; default_value: string | null }[]
  >`
    SELECT att.attname,
           att.attnotnull,
           format_type(att.atttypid, att.atttypmod) AS formatted_type,
           pg_get_expr(def.adbin, def.adrelid) AS default_value
      FROM pg_attribute AS att
      LEFT JOIN pg_attrdef AS def
        ON def.adrelid = att.attrelid AND def.adnum = att.attnum
     WHERE att.attrelid = 'public.classrooms'::regclass
       AND att.attnum > 0
       AND NOT att.attisdropped
     ORDER BY att.attnum
  `;
  return new Map(
    rows.map((row) => [
      row.attname,
      { notNull: row.attnotnull, formattedType: row.formatted_type, defaultValue: row.default_value },
    ]),
  );
}

async function pgError(
  run: () => Promise<unknown>,
): Promise<{ code?: string; message?: string; constraint_name?: string; column_name?: string }> {
  try {
    await run();
  } catch (err) {
    return err as { code?: string; message?: string; constraint_name?: string; column_name?: string };
  }
  throw new Error("expected the database to reject the statement");
}

beforeAll(async () => {
  const baseUrl = await resolveBaseUrl();
  if (!baseUrl) {
    skipReason = "no Docker/Postgres reachable (set AIVO_TEST_DATABASE_URL or DATABASE_URL)";
    return;
  }

  databaseName = `classrooms_migration_${randomUUID().replaceAll("-", "")}`;
  admin = postgres(withDatabase(baseUrl, "postgres"), { max: 1 });
  await admin.unsafe(`CREATE DATABASE "${databaseName}"`);
  client = postgres(withDatabase(baseUrl, databaseName), { max: 1, onnotice: () => {} });
}, 180_000);

afterAll(async () => {
  await client?.end({ timeout: 5 });
  if (admin && databaseName) {
    await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
  }
  await admin?.end({ timeout: 5 });
  await stopContainer?.();
});

describe("0304_classrooms_tenant_id migration", () => {
  it("adopts the empty 12-column staging shape and enforces school/tenant constraints", async (ctx) => {
    if (!client) return ctx.skip(skipReason);
    const db = client;
    await resetTables(db);
    await createLegacyShape(db);

    await runScript(db, UP_SQL);

    const columnMap = await columns(db);
    expect(columnMap.get("school_id")?.notNull).toBe(true);
    expect(columnMap.get("tenant_id")?.notNull).toBe(true);
    expect(columnMap.get("academic_year")?.formattedType).toBe("character varying(20)");
    expect(columnMap.get("status")?.formattedType).toBe("character varying(20)");
    expect(columnMap.get("status")?.defaultValue).toBe("'active'::character varying");
    expect(columnMap.get("updated_at")?.formattedType).toBe("timestamp without time zone");

    const constraints = await db<{ conname: string; contype: string }[]>`
      SELECT conname, contype
        FROM pg_constraint
       WHERE conrelid IN ('public.classrooms'::regclass, 'public.schools'::regclass)
    `;
    expect(constraints).toContainEqual({ conname: "schools_id_tenant_id_unique", contype: "u" });
    expect(constraints).toContainEqual({ conname: "classrooms_school_tenant_fk", contype: "f" });
    const [{ index_name: indexName }] = await db<{ index_name: string | null }[]>`
      SELECT to_regclass('public.idx_classrooms_tenant')::text AS index_name
    `;
    expect(indexName).toBe("idx_classrooms_tenant");

    const school = await seedSchool(db);
    await db`
      INSERT INTO public.classrooms (school_id, tenant_id, name)
      VALUES (${school.schoolId}, ${school.tenantId}, 'matching tenant')
    `;

    const otherSchoolTenant = await seedSchool(db);
    const mismatch = await pgError(
      () => db`
        INSERT INTO public.classrooms (school_id, tenant_id, name)
        VALUES (${school.schoolId}, ${otherSchoolTenant.tenantId}, 'mismatched tenant')
      `,
    );
    expect(mismatch.code).toBe("23503");
    expect(mismatch.constraint_name).toBe("classrooms_school_tenant_fk");

    const missingTenant = await pgError(
      () => db`
        INSERT INTO public.classrooms (school_id, name)
        VALUES (${school.schoolId}, 'missing tenant')
      `,
    );
    expect(missingTenant.code).toBe("23502");
    expect(missingTenant.column_name).toBe("tenant_id");
  });

  it("adds and backfills tenant_id on the 0002 eight-column shape with existing rows", async (ctx) => {
    if (!client) return ctx.skip(skipReason);
    const db = client;
    await resetTables(db);
    await createRepoShape(db);
    const firstSchool = await seedSchool(db);
    const secondSchool = await seedSchool(db);
    await db`INSERT INTO public.classrooms (school_id, name) VALUES (${firstSchool.schoolId}, 'first room')`;
    await db`INSERT INTO public.classrooms (school_id, name) VALUES (${secondSchool.schoolId}, 'second room')`;

    await runScript(db, UP_SQL);

    const rows = await db<{ tenant_id: string; school_tenant_id: string }[]>`
      SELECT c.tenant_id, s.tenant_id AS school_tenant_id
        FROM public.classrooms AS c
        JOIN public.schools AS s ON s.id = c.school_id
       ORDER BY s.id
    `;
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.tenant_id === row.school_tenant_id)).toBe(true);
    const columnMap = await columns(db);
    expect(columnMap.get("tenant_id")?.notNull).toBe(true);
    expect(columnMap.get("school_id")?.notNull).toBe(true);
  });

  it("fails closed on a tenant mismatch and rolls back every schema/data change", async (ctx) => {
    if (!client) return ctx.skip(skipReason);
    const db = client;
    await resetTables(db);
    await createLegacyShape(db);
    const school = await seedSchool(db);
    const otherTenant = randomUUID();
    await db`INSERT INTO public.tenants (id) VALUES (${otherTenant})`;
    const [row] = await db<{ id: string }[]>`
      INSERT INTO public.classrooms (school_id, tenant_id, name)
      VALUES (${school.schoolId}, ${otherTenant}, 'mismatch')
      RETURNING id
    `;
    const columnsBefore = await columns(db);

    const error = await pgError(() => runScript(db, UP_SQL));

    expect(error.code).toBe("P0001");
    expect(error.message).toContain("classrooms tenant reconciliation required");
    expect(error.message).toContain("tenant_differs_from_school=1");
    expect(await columns(db)).toEqual(columnsBefore);
    const rowsAfter = await db<{ id: string; tenant_id: string; school_id: string }[]>`
      SELECT id, tenant_id, school_id FROM public.classrooms
    `;
    expect(rowsAfter).toEqual([{ id: row.id, tenant_id: otherTenant, school_id: school.schoolId }]);
  });

  it("fails closed on a null school_id and rolls back every schema/data change", async (ctx) => {
    if (!client) return ctx.skip(skipReason);
    const db = client;
    await resetTables(db);
    await createLegacyShape(db);
    const school = await seedSchool(db);
    const [row] = await db<{ id: string }[]>`
      INSERT INTO public.classrooms (school_id, tenant_id, name)
      VALUES (NULL, ${school.tenantId}, 'null school')
      RETURNING id
    `;
    const columnsBefore = await columns(db);

    const error = await pgError(() => runScript(db, UP_SQL));

    expect(error.code).toBe("P0001");
    expect(error.message).toContain("classrooms tenant reconciliation required");
    expect(error.message).toContain("null_school_id=1");
    expect(await columns(db)).toEqual(columnsBefore);
    const rowsAfter = await db<{ id: string; tenant_id: string; school_id: string | null }[]>`
      SELECT id, tenant_id, school_id FROM public.classrooms
    `;
    expect(rowsAfter).toEqual([{ id: row.id, tenant_id: school.tenantId, school_id: null }]);
  });

  it("is idempotent when applied twice", async (ctx) => {
    if (!client) return ctx.skip(skipReason);
    const db = client;
    await resetTables(db);
    await createLegacyShape(db);
    await runScript(db, UP_SQL);
    const constraintsBefore = await db<{ conname: string }[]>`
      SELECT conname
        FROM pg_constraint
       WHERE conrelid IN ('public.classrooms'::regclass, 'public.schools'::regclass)
         AND conname IN ('schools_id_tenant_id_unique', 'classrooms_school_tenant_fk')
       ORDER BY conname
    `;
    const indexesBefore = await db<{ indexname: string }[]>`
      SELECT indexname FROM pg_indexes
       WHERE schemaname = 'public' AND tablename = 'classrooms'
       ORDER BY indexname
    `;

    await runScript(db, UP_SQL);

    expect(
      await db<{ conname: string }[]>`
        SELECT conname
          FROM pg_constraint
         WHERE conrelid IN ('public.classrooms'::regclass, 'public.schools'::regclass)
           AND conname IN ('schools_id_tenant_id_unique', 'classrooms_school_tenant_fk')
         ORDER BY conname
      `,
    ).toEqual(constraintsBefore);
    expect(
      await db<{ indexname: string }[]>`
        SELECT indexname FROM pg_indexes
         WHERE schemaname = 'public' AND tablename = 'classrooms'
         ORDER BY indexname
      `,
    ).toEqual(indexesBefore);
  });

  it("round-trips down then up on the repo shape", async (ctx) => {
    if (!client) return ctx.skip(skipReason);
    const db = client;
    await resetTables(db);
    await createRepoShape(db);
    const school = await seedSchool(db);
    await db`INSERT INTO public.classrooms (school_id, name) VALUES (${school.schoolId}, 'round-trip room')`;

    await runScript(db, UP_SQL);
    await runScript(db, DOWN_SQL);
    expect((await columns(db)).has("tenant_id")).toBe(false);

    await runScript(db, UP_SQL);

    const rows = await db<{ tenant_id: string; school_tenant_id: string; tenant_not_null: boolean }[]>`
      SELECT c.tenant_id,
             s.tenant_id AS school_tenant_id,
             a.attnotnull AS tenant_not_null
        FROM public.classrooms AS c
        JOIN public.schools AS s ON s.id = c.school_id
        JOIN pg_attribute AS a
          ON a.attrelid = 'public.classrooms'::regclass
         AND a.attname = 'tenant_id'
       `;
    expect(rows).toEqual([
      { tenant_id: school.tenantId, school_tenant_id: school.tenantId, tenant_not_null: true },
    ]);
  });
});

describe("0305_classrooms_tenant_not_null migration", () => {
  it("completes the partially healed legacy shape and makes school_id NOT NULL", async (ctx) => {
    if (!client) return ctx.skip(skipReason);
    const db = client;
    await resetTables(db);
    await createLegacyShape(db);

    const missingProbeUnits = splitSqlStatements(UP_SQL).filter(
      (statement) =>
        statement.includes('ADD CONSTRAINT "schools_id_tenant_id_unique"') ||
        statement.includes('CREATE INDEX IF NOT EXISTS "idx_classrooms_tenant"'),
    );
    expect(missingProbeUnits).toHaveLength(2);
    await runStatements(db, missingProbeUnits);

    const partiallyHealedColumns = await columns(db);
    expect(partiallyHealedColumns.get("tenant_id")?.notNull).toBe(true);
    expect(partiallyHealedColumns.get("school_id")?.notNull).toBe(false);

    const constraints = await db<{ conname: string; contype: string }[]>`
      SELECT conname, contype
        FROM pg_constraint
       WHERE conrelid IN ('public.classrooms'::regclass, 'public.schools'::regclass)
         AND conname IN ('schools_id_tenant_id_unique', 'classrooms_school_tenant_fk')
    `;
    expect(constraints).toContainEqual({ conname: "schools_id_tenant_id_unique", contype: "u" });
    expect(constraints).toContainEqual({ conname: "classrooms_school_tenant_fk", contype: "f" });
    const [{ index_name: indexName }] = await db<{ index_name: string | null }[]>`
      SELECT to_regclass('public.idx_classrooms_tenant')::text AS index_name
    `;
    expect(indexName).toBe("idx_classrooms_tenant");

    await runScript(db, NOT_NULL_SQL);

    expect((await columns(db)).get("school_id")?.notNull).toBe(true);
  });

  it("fails closed when a classroom has a NULL school_id", async (ctx) => {
    if (!client) return ctx.skip(skipReason);
    const db = client;
    await resetTables(db);
    await createLegacyShape(db);
    const school = await seedSchool(db);
    await db`
      INSERT INTO public.classrooms (school_id, tenant_id, name)
      VALUES (NULL, ${school.tenantId}, 'null school')
    `;

    const error = await pgError(() => runScript(db, NOT_NULL_SQL));

    expect(error.code).toBe("P0001");
    expect(error.message).toContain("classrooms tenant reconciliation required");
    expect(error.message).toContain("null_school_id=1");
    expect((await columns(db)).get("school_id")?.notNull).toBe(false);
  });

  it("is a no-op after 0304 has fully applied", async (ctx) => {
    if (!client) return ctx.skip(skipReason);
    const db = client;
    await resetTables(db);
    await createLegacyShape(db);
    await runScript(db, UP_SQL);
    const columnsBefore = await columns(db);

    await runScript(db, NOT_NULL_SQL);

    expect(await columns(db)).toEqual(columnsBefore);
    expect((await columns(db)).get("school_id")?.notNull).toBe(true);
    expect((await columns(db)).get("tenant_id")?.notNull).toBe(true);
  });
});
