import { test } from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { pgErrorFields } from "../src/routes/test-helpers.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

test("maps Drizzle-wrapped Postgres.js fields", () => {
  assert.deepEqual(
    pgErrorFields({
      message: "Failed query: ...",
      cause: {
        code: "23502",
        schema_name: "public",
        table_name: "classrooms",
        column_name: "tenant_id",
        constraint_name: "x",
        detail: "Failing row contains ...",
      },
    }),
    {
      pgCode: "23502",
      schema: "public",
      table: "classrooms",
      column: "tenant_id",
      constraint: "x",
      pgDetail: "Failing row contains ...",
    },
  );
});

test("maps bare and legacy Postgres.js fields", () => {
  assert.deepEqual(
    pgErrorFields({
      code: "23503",
      schema: "public",
      table: "classrooms",
      column: "school_id",
      constraint: "classrooms_school_id_schools_id_fk",
      detail: "Key is not present.",
    }),
    {
      pgCode: "23503",
      schema: "public",
      table: "classrooms",
      column: "school_id",
      constraint: "classrooms_school_id_schools_id_fk",
      pgDetail: "Key is not present.",
    },
  );
});

test("prefers native Postgres.js names over legacy aliases", () => {
  assert.deepEqual(
    pgErrorFields({
      table: "legacy_table",
      column: "legacy_column",
      constraint: "legacy_constraint",
      cause: {
        table_name: "native_table",
        column_name: "native_column",
        constraint_name: "native_constraint",
      },
    }),
    {
      table: "native_table",
      column: "native_column",
      constraint: "native_constraint",
    },
  );
});

test("ignores non-string fields and non-object errors", () => {
  assert.deepEqual(
    pgErrorFields({
      code: 23502,
      schema_name: null,
      table_name: { name: "classrooms" },
      column: undefined,
      cause: { constraint_name: 42, detail: false },
    }),
    {},
  );
  assert.deepEqual(pgErrorFields(null), {});
  assert.deepEqual(pgErrorFields(undefined), {});
  assert.deepEqual(pgErrorFields("database error"), {});
});

test(
  "extracts native fields from a real Postgres.js error",
  { skip: dbSuiteSkip() },
  async () => {
    const { closeDb, createDb, tenants } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const db = createDb(process.env.DATABASE_URL!);
    let tenantId: string | undefined;
    try {
      const [tenant] = await db
        .insert(tenants)
        .values({ name: `pg-error-fields-${Date.now()}`, type: "B2B_DISTRICT" } as any)
        .returning({ id: tenants.id });
      tenantId = tenant.id;
      await assert.rejects(
        () =>
          db.execute(
            sql`insert into classrooms (school_id, tenant_id, name) values (null, ${tenant.id}, 'pg-error-fields probe')`,
          ),
        (err: unknown) => {
          const fields = pgErrorFields(err);
          assert.equal(fields.pgCode, "23502");
          assert.equal(fields.schema, "public");
          assert.equal(fields.table, "classrooms");
          assert.equal(fields.column, "school_id");
          return true;
        },
      );
    } finally {
      if (tenantId) await db.delete(tenants).where(eq(tenants.id, tenantId));
      await closeDb(db);
    }
  },
);
