/**
 * Schema read for the diagnostics workflow. Runs INSIDE a service pod, fed on
 * stdin (`kubectl exec -i deploy/<svc> -- node --input-type=module -`), with
 * the pod's own database connection, in a READ ONLY transaction.
 *
 * Prints, for each table of the service's set, its columns (name, type, nullable, default),
 * triggers and indexes: schema metadata only, never a row. It exists because a NOT NULL
 * failure on a column the code leaves to its database default cannot be told
 * from the service log, which carries neither the column nor the bound values.
 */
// The tables mastery-svc's startup `create_all` can create on a database the
// migrations have not reached yet. A table it created carries the ORM's
// column types and none of the migrations' database defaults.
const MASTERY_TABLES = [
  "learner_skill_mastery",
  "learner_skill_memory",
  "mastery_observations",
  "mastery_observation_intake",
  "mastery_observation_adjudications",
  "learner_skill_mastery_recomputes",
];
// The four team relationship tables family-svc writes an invitation to. An
// invitation insert failed on staging on a unique index no migration creates.
const TEAM_TABLES = ["learner_teachers", "learner_caregivers", "learner_therapists", "learner_parents"];
const TABLES = process.env.DIAG_SERVICE === "family-svc" ? TEAM_TABLES : MASTERY_TABLES;
const { createDb } = await import("@aivo/db");
const { sql } = await import("drizzle-orm");
const db = createDb(process.env.DATABASE_URL ?? "");
const rowsOf = (result) => (Array.isArray(result) ? result : (result?.rows ?? []));
let code = 0;
try {
  await db.transaction(
    async (tx) => {
      for (const table of TABLES) {
        const columns = rowsOf(
          await tx.execute(sql`
            select column_name, data_type, is_nullable, column_default
            from information_schema.columns
            where table_schema = current_schema() and table_name = ${table}
            order by column_name`),
        );
        console.log(`== ${table}: ${columns.length} columns (name | type | nullable | default) ==`);
        for (const c of columns) {
          console.log(`  ${table}.${c.column_name} | ${c.data_type} | ${c.is_nullable} | ${c.column_default ?? "<none>"}`);
        }
        const triggers = rowsOf(
          await tx.execute(sql`
            select pg_get_triggerdef(t.oid) as def
            from pg_trigger t join pg_class c on c.oid = t.tgrelid
            where c.relname = ${table} and c.relnamespace = current_schema()::regnamespace and not t.tgisinternal
            order by t.tgname`),
        );
        for (const t of triggers) console.log(`  trigger: ${t.def}`);
        const indexes = rowsOf(
          await tx.execute(sql`
            select indexdef from pg_indexes
            where schemaname = current_schema() and tablename = ${table} order by indexname`),
        );
        for (const i of indexes) console.log(`  index: ${i.indexdef}`);
      }
    },
    { accessMode: "read only" },
  );
} catch (err) {
  code = 1;
  console.log(`schema read failed: ${err?.cause?.code ?? err?.code ?? "?"} ${String(err?.cause?.message ?? err?.message ?? err).slice(0, 300)}`);
}
process.exit(code);
