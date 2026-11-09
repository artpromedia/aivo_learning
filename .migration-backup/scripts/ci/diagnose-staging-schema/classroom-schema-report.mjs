/**
 * Staging classroom-schema report. This file is sent to a family-svc pod on
 * stdin, so it intentionally carries its own postgres-driver resolver.
 *
 * The report is independent of Mobile E2E. It selects the same connection as
 * the fixture route (SEED_DATABASE_URL, then DATABASE_URL), runs every query
 * in a read-only transaction, and prints catalog metadata and aggregate
 * counts only — never credentials or application row data.
 */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import * as fs from "node:fs";
import * as path from "node:path";

function resolvePostgres() {
  const roots = [...new Set([process.cwd(), "/app"])];
  for (const r of roots) {
    try {
      return createRequire(path.join(r, "package.json")).resolve("postgres");
    } catch {
      /* next strategy */
    }
  }
  for (const r of roots) {
    const store = path.join(r, "node_modules", ".pnpm");
    let entries = [];
    try {
      entries = fs.readdirSync(store);
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.startsWith("postgres@")) continue;
      try {
        return createRequire(path.join(store, entry, "node_modules", "_resolve_anchor.js")).resolve("postgres");
      } catch {
        /* keep scanning */
      }
    }
  }
  const queue = roots.slice();
  let visited = 0;
  while (queue.length > 0 && visited < 4000) {
    const dir = queue.shift();
    visited++;
    const direct = path.join(dir, "node_modules", "postgres", "package.json");
    if (fs.existsSync(direct)) {
      return createRequire(path.join(dir, "node_modules", "_resolve_anchor.js")).resolve("postgres");
    }
    let children = [];
    try {
      children = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const child of children) {
      if (child.isDirectory() && !child.isSymbolicLink() && child.name !== ".git" && child.name !== "dist") {
        queue.push(path.join(dir, child.name));
      }
    }
  }
  const hint = (dir) => {
    try {
      return fs.readdirSync(dir).slice(0, 40).join(", ");
    } catch (err) {
      return `<unreadable: ${err?.message ?? err}>`;
    }
  };
  throw new Error(
    `cannot locate the postgres driver.\n  layout hints:\n  cwd=${process.cwd()}\n  /app: ${hint("/app")}\n  /app/node_modules: ${hint("/app/node_modules")}`,
  );
}

const errorMessage = (err) => {
  const message = err && typeof err === "object" && typeof err.message === "string" ? err.message : String(err);
  return message.replace(/postgres(?:ql)?:\/\/\S+/gi, "<redacted-url>");
};

const formatValue = (value) => {
  if (value === null || value === undefined) return "<null>";
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return JSON.stringify(value);
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

const printRows = (rows, columns) => {
  if (!rows.length) {
    console.log("  (none)");
    return;
  }
  for (const row of rows) {
    console.log(`  ${columns.map((column) => `${column}=${formatValue(row[column])}`).join(" ")}`);
  }
};

const tableNames = ["classrooms", "classroom_enrollments", "schools"];
const databaseUrl = process.env.DATABASE_URL ?? "";
const seedDatabaseUrl = process.env.SEED_DATABASE_URL ?? "";
const selectedUrl = seedDatabaseUrl || databaseUrl;

console.log(`DATABASE_URL set: ${databaseUrl ? "yes" : "no"}`);
console.log(`SEED_DATABASE_URL set: ${seedDatabaseUrl ? "yes" : "no"}`);
console.log(`same URL: ${databaseUrl && seedDatabaseUrl && databaseUrl === seedDatabaseUrl ? "yes" : "no"}`);

const printUrlMetadata = (name, value) => {
  if (!value) return;
  try {
    const parsed = new URL(value);
    const database = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
    console.log(`${name}: hostname=${parsed.hostname} port=${parsed.port || "<default>"} database=${database || "<none>"}`);
  } catch {
    console.log(`${name}: invalid URL`);
  }
};

printUrlMetadata("DATABASE_URL", databaseUrl);
printUrlMetadata("SEED_DATABASE_URL", seedDatabaseUrl);

if (!selectedUrl) {
  console.error("ERROR: neither DATABASE_URL nor SEED_DATABASE_URL is set");
  process.exitCode = 1;
} else {
  const { default: postgres } = await import(pathToFileURL(resolvePostgres()).href);
  const sql = postgres(selectedUrl, {
    max: 1,
    connect_timeout: 10,
    idle_timeout: 3,
    connection: {
      default_transaction_read_only: "on",
      statement_timeout: 15000,
      application_name: "aivo-staging-schema-diagnose",
    },
  });

  const section = async (title, fn) => {
    console.log(`\n== ${title} ==`);
    try {
      await sql.begin("read only", fn);
      return true;
    } catch (err) {
      console.log(`ERROR: ${errorMessage(err)}`);
      return false;
    }
  };

  let connected = false;
  try {
    try {
      await sql.begin("read only", (tx) => tx`SELECT 1 AS connected`);
      connected = true;
    } catch (err) {
      console.error(`ERROR: unable to connect to the selected database: ${errorMessage(err)}`);
      process.exitCode = 1;
    }

    if (connected) {
      await section("identity", async (tx) => {
        const rows = await tx`
          SELECT current_database() AS database,
                 inet_server_addr()::text AS server_address,
                 inet_server_port() AS server_port,
                 current_user,
                 session_user,
                 current_setting('search_path') AS search_path,
                 current_schemas(true) AS current_schemas,
                 current_setting('server_version') AS server_version,
                 pg_is_in_recovery() AS in_recovery,
                 role.rolsuper,
                 role.rolbypassrls
            FROM pg_roles AS role
           WHERE role.rolname = current_user
        `;
        printRows(rows, [
          "database",
          "server_address",
          "server_port",
          "current_user",
          "session_user",
          "search_path",
          "current_schemas",
          "server_version",
          "in_recovery",
          "rolsuper",
          "rolbypassrls",
        ]);
      });

      let relations = [];
      await section("relations", async (tx) => {
        relations = await tx`
          SELECT target.name AS requested_name,
                 namespace.nspname AS schema,
                 relation.relname AS table,
                 relation.relkind,
                 relation.reltuples AS estimated_rows,
                 to_regclass(relation.relname)::text AS resolved_by_search_path
            FROM unnest(${tableNames}::text[]) AS target(name)
            JOIN pg_class AS relation ON relation.relname = target.name
            JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
           ORDER BY target.name, namespace.nspname, relation.relkind
        `;
        printRows(relations, ["requested_name", "schema", "table", "relkind", "estimated_rows", "resolved_by_search_path"]);
        const found = new Set(relations.map((row) => row.requested_name));
        for (const table of tableNames) {
          if (!found.has(table)) console.log(`  requested_name=${table} (no matching relation)`);
        }
      });

      const targets = relations.map((row) => ({ schema: String(row.schema), table: String(row.table) }));
      for (const target of targets) {
        const qualified = `${target.schema}.${target.table}`;
        await section(`columns: ${qualified}`, async (tx) => {
          const rows = await tx`
            SELECT attribute.attnum,
                   attribute.attname,
                   format_type(attribute.atttypid, attribute.atttypmod) AS type,
                   attribute.attnotnull,
                   pg_get_expr(defaults.adbin, defaults.adrelid) AS default_expression,
                   attribute.attidentity,
                   attribute.attgenerated
              FROM pg_attribute AS attribute
              JOIN pg_class AS relation ON relation.oid = attribute.attrelid
              JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
              LEFT JOIN pg_attrdef AS defaults
                ON defaults.adrelid = attribute.attrelid
               AND defaults.adnum = attribute.attnum
             WHERE namespace.nspname = ${target.schema}
               AND relation.relname = ${target.table}
               AND attribute.attnum > 0
               AND NOT attribute.attisdropped
             ORDER BY attribute.attnum
          `;
          printRows(rows, ["attnum", "attname", "type", "attnotnull", "default_expression", "attidentity", "attgenerated"]);
        });

        await section(`constraints: ${qualified}`, async (tx) => {
          const constraints = await tx`
            SELECT constraint_info.conname,
                   constraint_info.contype,
                   constraint_info.convalidated,
                   pg_get_constraintdef(constraint_info.oid) AS definition
              FROM pg_constraint AS constraint_info
              JOIN pg_class AS relation ON relation.oid = constraint_info.conrelid
              JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
             WHERE namespace.nspname = ${target.schema}
               AND relation.relname = ${target.table}
             ORDER BY constraint_info.conname
          `;
          console.log("  table constraints:");
          printRows(constraints, ["conname", "contype", "convalidated", "definition"]);
          const foreignKeys = await tx`
            SELECT (constraint_info.conrelid::regclass)::text AS referencing_table,
                   constraint_info.conname,
                   constraint_info.convalidated,
                   pg_get_constraintdef(constraint_info.oid) AS definition
              FROM pg_constraint AS constraint_info
             WHERE constraint_info.contype = 'f'
               AND constraint_info.confrelid = (
                 SELECT relation.oid
                   FROM pg_class AS relation
                   JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
                  WHERE namespace.nspname = ${target.schema}
                    AND relation.relname = ${target.table}
               )
             ORDER BY referencing_table, constraint_info.conname
          `;
          console.log("  foreign keys referencing this table:");
          printRows(foreignKeys, ["referencing_table", "conname", "convalidated", "definition"]);
        });

        await section(`indexes: ${qualified}`, async (tx) => {
          const rows = await tx`
            SELECT indexname, indexdef
              FROM pg_indexes
             WHERE schemaname = ${target.schema}
               AND tablename = ${target.table}
             ORDER BY indexname
          `;
          printRows(rows, ["indexname", "indexdef"]);
        });

        await section(`rls: ${qualified}`, async (tx) => {
          const relationRows = await tx`
            SELECT relation.relrowsecurity,
                   relation.relforcerowsecurity,
                   owner.rolname AS owner
              FROM pg_class AS relation
              JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
              JOIN pg_roles AS owner ON owner.oid = relation.relowner
             WHERE namespace.nspname = ${target.schema}
               AND relation.relname = ${target.table}
          `;
          printRows(relationRows, ["relrowsecurity", "relforcerowsecurity", "owner"]);
          const policies = await tx`
            SELECT policyname, permissive, roles, cmd, qual, with_check
              FROM pg_policies
             WHERE schemaname = ${target.schema}
               AND tablename = ${target.table}
             ORDER BY policyname
          `;
          console.log("  policies:");
          printRows(policies, ["policyname", "permissive", "roles", "cmd", "qual", "with_check"]);
        });

        await section(`triggers: ${qualified}`, async (tx) => {
          const rows = await tx`
            SELECT trigger_info.tgname,
                   trigger_info.tgenabled,
                   pg_get_triggerdef(trigger_info.oid) AS definition
              FROM pg_trigger AS trigger_info
              JOIN pg_class AS relation ON relation.oid = trigger_info.tgrelid
              JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
             WHERE namespace.nspname = ${target.schema}
               AND relation.relname = ${target.table}
               AND NOT trigger_info.tgisinternal
             ORDER BY trigger_info.tgname
          `;
          printRows(rows, ["tgname", "tgenabled", "definition"]);
        });

        await section(`dependent views: ${qualified}`, async (tx) => {
          const rows = await tx`
            SELECT namespace.nspname AS schema,
                   view_relation.relname AS view_name,
                   view_relation.relkind,
                   (namespace.nspname || '.' || view_relation.relname) AS view_relation
              FROM pg_depend AS dependency
              JOIN pg_rewrite AS rewrite ON rewrite.oid = dependency.objid
              JOIN pg_class AS view_relation ON view_relation.oid = rewrite.ev_class
              JOIN pg_namespace AS namespace ON namespace.oid = view_relation.relnamespace
             WHERE dependency.refobjid = (
                 SELECT relation.oid
                   FROM pg_class AS relation
                   JOIN pg_namespace AS target_namespace ON target_namespace.oid = relation.relnamespace
                  WHERE target_namespace.nspname = ${target.schema}
                    AND relation.relname = ${target.table}
               )
               AND view_relation.relkind IN ('v', 'm')
             ORDER BY namespace.nspname, view_relation.relname
          `;
          printRows(rows, ["schema", "view_name", "relkind", "view_relation"]);
        });
      }

      const hasColumn = async (tx, table, column) => {
        const [{ present }] = await tx`
          SELECT EXISTS (
            SELECT 1
              FROM information_schema.columns
             WHERE table_schema = 'public'
               AND table_name = ${table}
               AND column_name = ${column}
          ) AS present
        `;
        return present;
      };

      await section("classroom data (aggregate counts only)", async (tx) => {
        const rows = await tx`
          SELECT count(*)::bigint AS total,
                 count(*) FILTER (WHERE classroom.school_id IS NULL)::bigint AS null_school_id,
                 count(*) FILTER (WHERE classroom.school_id IS NOT NULL AND school.id IS NULL)::bigint AS orphan_school_id,
                 count(*) FILTER (WHERE classroom.teacher_id IS NULL)::bigint AS null_teacher_id,
                 count(*) FILTER (WHERE classroom.name = 'E2E Fixture Classroom')::bigint AS e2e_fixture_named,
                 count(*) FILTER (WHERE char_length(classroom.grade_level) > 20)::bigint AS grade_level_over_20
            FROM public.classrooms AS classroom
            LEFT JOIN public.schools AS school ON school.id = classroom.school_id
        `;
        printRows(rows, ["total", "null_school_id", "orphan_school_id", "null_teacher_id", "e2e_fixture_named", "grade_level_over_20"]);
      });

      await section("classroom tenant consistency (aggregate counts only)", async (tx) => {
        if (!(await hasColumn(tx, "classrooms", "tenant_id"))) {
          console.log("  classrooms.tenant_id: not present");
          return;
        }
        const rows = await tx`
          SELECT count(*) FILTER (WHERE classroom.tenant_id IS NULL)::bigint AS null_tenant_id,
                 count(DISTINCT classroom.tenant_id)::bigint AS distinct_tenant_ids,
                 count(*) FILTER (WHERE classroom.tenant_id IS NOT NULL AND tenant.id IS NULL)::bigint AS tenant_id_not_in_tenants,
                 count(*) FILTER (WHERE school.id IS NOT NULL AND classroom.tenant_id IS DISTINCT FROM school.tenant_id)::bigint AS tenant_differs_from_school,
                 count(*) FILTER (WHERE classroom.school_id IS NULL AND classroom.tenant_id IS NOT NULL)::bigint AS tenant_without_school,
                 count(*) FILTER (WHERE teacher.id IS NOT NULL AND classroom.tenant_id IS DISTINCT FROM teacher.tenant_id)::bigint AS tenant_differs_from_teacher
            FROM public.classrooms AS classroom
            LEFT JOIN public.schools AS school ON school.id = classroom.school_id
            LEFT JOIN public.tenants AS tenant ON tenant.id = classroom.tenant_id
            LEFT JOIN public.users AS teacher ON teacher.id = classroom.teacher_id
        `;
        printRows(rows, ["null_tenant_id", "distinct_tenant_ids", "tenant_id_not_in_tenants", "tenant_differs_from_school", "tenant_without_school", "tenant_differs_from_teacher"]);
      });

      await section("classroom legacy columns (aggregate counts only)", async (tx) => {
        if (await hasColumn(tx, "classrooms", "academic_year")) {
          const [{ count }] = await tx`
            SELECT count(*)::bigint AS count FROM public.classrooms WHERE academic_year IS NOT NULL
          `;
          console.log(`  academic_year non_null=${count}`);
        } else {
          console.log("  academic_year: not present");
        }
        if (await hasColumn(tx, "classrooms", "status")) {
          const rows = await tx`
            SELECT coalesce(status, '<null>') AS status, count(*)::bigint AS count
              FROM public.classrooms
             GROUP BY 1
             ORDER BY 2 DESC, 1
             LIMIT 10
          `;
          console.log("  status distribution:");
          printRows(rows, ["status", "count"]);
        } else {
          console.log("  status: not present");
        }
        if (await hasColumn(tx, "classrooms", "updated_at")) {
          const [{ count }] = await tx`
            SELECT count(*)::bigint AS count FROM public.classrooms WHERE updated_at IS DISTINCT FROM created_at
          `;
          console.log(`  updated_at differs_from_created_at=${count}`);
        } else {
          console.log("  updated_at: not present");
        }
      });

      for (const [table, column] of [
        ["classroom_enrollments", "classroom_id"],
        ["teacher_parent_invites", "classroom_id"],
        ["external_course_mappings", "aivo_class_id"],
        ["learner_teachers", "classroom_id"],
      ]) {
        await section(`classroom references: public.${table}.${column} (aggregate counts only)`, async (tx) => {
          if (!(await hasColumn(tx, table, column))) {
            console.log(`  ${table}.${column}: not present`);
            return;
          }
          const [{ column_type: columnType }] = await tx`
            SELECT format_type(att.atttypid, att.atttypmod) AS column_type
              FROM pg_attribute AS att
             WHERE att.attrelid = to_regclass(${`public.${table}`})
               AND att.attname = ${column}
               AND att.attnum > 0
               AND NOT att.attisdropped
          `;
          const [{ fk_count: fkCount }] = await tx`
            SELECT count(*)::bigint AS fk_count
              FROM pg_constraint
             WHERE contype = 'f'
               AND conrelid = to_regclass(${`public.${table}`})
               AND confrelid = 'public.classrooms'::regclass
          `;
          const rows = await tx`
            SELECT count(*)::bigint AS total,
                   count(*) FILTER (WHERE ref.${tx(column)} IS NOT NULL)::bigint AS referencing,
                   count(*) FILTER (WHERE ref.${tx(column)} IS NOT NULL AND classroom.id IS NULL)::bigint AS dangling,
                   count(*) FILTER (WHERE classroom.id IS NOT NULL AND classroom.school_id IS NULL)::bigint AS referencing_null_school_classroom
              FROM public.${tx(table)} AS ref
              LEFT JOIN public.classrooms AS classroom ON classroom.id::text = ref.${tx(column)}::text
          `;
          console.log(`  column_type=${columnType}`);
          console.log(`  fk_to_classrooms=${fkCount}`);
          printRows(rows, ["total", "referencing", "dangling", "referencing_null_school_classroom"]);
        });
      }

      await section("migration history", async (tx) => {
        const [{ relation }] = await tx`
          SELECT to_regclass('drizzle.__drizzle_migrations')::text AS relation
        `;
        if (!relation) {
          console.log("  drizzle.__drizzle_migrations: not present");
        } else {
          const [{ count }] = await tx`SELECT count(*)::bigint AS count FROM drizzle.__drizzle_migrations`;
          console.log(`  drizzle.__drizzle_migrations count=${count}`);
          const latest = await tx`
            SELECT id, hash, created_at
              FROM drizzle.__drizzle_migrations
             ORDER BY created_at DESC
             LIMIT 10
          `;
          console.log("  latest migrations:");
          printRows(latest, ["id", "hash", "created_at"]);

          if (process.env.REPO_JOURNAL) {
            const journal = process.env.REPO_JOURNAL.split(",")
              .map((entry) => {
                const separator = entry.indexOf(":");
                return separator > 0
                  ? { when: entry.slice(0, separator), tag: entry.slice(separator + 1) }
                  : null;
              })
              .filter((entry) => entry && /^\d+$/.test(entry.when));
            const recorded = await tx`
              SELECT id, created_at
                FROM drizzle.__drizzle_migrations
               ORDER BY created_at
            `;
            const recordedTimes = new Set(recorded.map((row) => String(row.created_at)));
            const missing = journal.filter((entry) => !recordedTimes.has(entry.when));
            console.log("  repo tags with no matching created_at:");
            if (!missing.length) console.log("    (none)");
            for (const entry of missing) console.log(`    tag=${entry.tag} when=${entry.when}`);
            const journalTimes = new Set(journal.map((entry) => entry.when));
            const extra = recorded.filter((row) => !journalTimes.has(String(row.created_at)));
            console.log(`  recorded rows absent from repo journal: count=${extra.length}`);
            if (!extra.length) console.log("    created_at=(none)");
            for (const row of extra) console.log(`    created_at=${formatValue(row.created_at)}`);
          } else {
            console.log("  REPO_JOURNAL absent; migration comparison skipped");
          }
        }

        const migrationTables = await tx`
          SELECT namespace.nspname AS schema,
                 relation.relname AS table,
                 relation.reltuples AS estimated_rows
            FROM pg_class AS relation
            JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
           WHERE relation.relkind IN ('r', 'p', 'v', 'm', 'f')
             AND relation.relname ILIKE '%migration%'
           ORDER BY namespace.nspname, relation.relname
        `;
        console.log("  tables with migration-like names:");
        printRows(migrationTables, ["schema", "table", "estimated_rows"]);
      });
    }
  } finally {
    await sql.end({ timeout: 3 });
  }
}
