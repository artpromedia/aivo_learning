/**
 * Schema read for the diagnostics workflow. Runs INSIDE a service pod, fed on
 * stdin (`kubectl exec -i deploy/<svc> -- node --input-type=module -`), with
 * the pod's own database connection, in a READ ONLY transaction.
 *
 * Prints one table's columns (name, type, nullable, default), its triggers and
 * its indexes: schema metadata only, never a row. It exists because a NOT NULL
 * failure on a column the code leaves to its database default cannot be told
 * from the service log, which carries neither the column nor the bound values.
 */
const TABLE = "learner_skill_mastery";
const { createDb } = await import("@aivo/db");
const { sql } = await import("drizzle-orm");
const db = createDb(process.env.DATABASE_URL ?? "");
const rowsOf = (result) => (Array.isArray(result) ? result : (result?.rows ?? []));
let code = 0;
try {
  await db.transaction(
    async (tx) => {
      const columns = rowsOf(
        await tx.execute(sql`
          select column_name, data_type, is_nullable, column_default
          from information_schema.columns
          where table_schema = current_schema() and table_name = ${TABLE}
          order by ordinal_position`),
      );
      console.log(`== ${TABLE}: ${columns.length} columns (name | type | nullable | default) ==`);
      for (const c of columns) {
        console.log(`  ${c.column_name} | ${c.data_type} | ${c.is_nullable} | ${c.column_default ?? "<none>"}`);
      }
      const triggers = rowsOf(
        await tx.execute(sql`
          select t.tgname as name, pg_get_triggerdef(t.oid) as def
          from pg_trigger t join pg_class c on c.oid = t.tgrelid
          where c.relname = ${TABLE} and c.relnamespace = current_schema()::regnamespace and not t.tgisinternal
          order by t.tgname`),
      );
      console.log(`== triggers: ${triggers.length} ==`);
      for (const t of triggers) console.log(`  ${t.def}`);
      const indexes = rowsOf(
        await tx.execute(sql`
          select indexdef from pg_indexes
          where schemaname = current_schema() and tablename = ${TABLE} order by indexname`),
      );
      console.log(`== indexes: ${indexes.length} ==`);
      for (const i of indexes) console.log(`  ${i.indexdef}`);
    },
    { accessMode: "read only" },
  );
} catch (err) {
  code = 1;
  console.log(`schema read failed: ${err?.cause?.code ?? err?.code ?? "?"} ${String(err?.cause?.message ?? err?.message ?? err).slice(0, 300)}`);
}
process.exit(code);
