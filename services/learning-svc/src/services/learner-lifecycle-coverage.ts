import * as schema from "@aivo/db";
import { LEARNER_LIFECYCLE_INVENTORY } from "@aivo/db";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";

/** An unclassified populated class keeps this owner pending; no guessed
 * retention policy or silent omission can produce a completed receipt. */
export async function assertLearnerLifecycleCoverage(
  db: any,
  aliases: string[],
  tenantId: string,
  covered: Set<string>,
) {
  const tables = schema as unknown as Record<string, any>;
  const aliasArray = sql`ARRAY[${sql.join(
    aliases.map((a) => sql`${a}`),
    sql`, `,
  )}]::text[]`;
  const probes = [];
  for (const [key, name, columns] of LEARNER_LIFECYCLE_INVENTORY) {
    if (covered.has(name) || name === "account_deletion_requests") continue; // governance retains request receipts
    if (["iep_source_documents", "iep_ingestions"].includes(name)) continue; // assessment-svc confirms separately
    const table = tables[key];
    if (!table) throw new Error("learner_lifecycle_schema_unclassified");
    const config = getTableConfig(table);
    const predicates = columns.map((name) => {
      const column = config.columns.find((c) => c.name === name)!;
      return name === "learner_ids"
        ? sql`to_jsonb(${column}) ?| ${aliasArray}`
        : inArray(column, aliases);
    });
    probes.push(
      sql`SELECT ${name}::text AS data_class FROM ${table} WHERE ${and(or(...predicates), table.tenantId ? eq(table.tenantId, tenantId) : undefined)} LIMIT 1`,
    );
  }
  if (!probes.length) return;
  await db.execute(sql`SET LOCAL statement_timeout = 5000`);
  const result = await db.execute(
    sql.join(
      probes.map((p) => sql`(${p})`),
      sql` UNION ALL `,
    ),
  );
  const found = Array.isArray(result) ? result : result.rows;
  if (found.length)
    throw new Error(
      "learner_lifecycle_owner_review_required:" +
        found.map((r: any) => r.data_class).join(","),
    );
}
