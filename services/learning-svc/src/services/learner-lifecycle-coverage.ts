import * as schema from "@aivo/db";
import { LEARNER_LIFECYCLE_INVENTORY } from "@aivo/db";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";

/** How many table probes share one SELECT. ~240 probes in a single UNION
 * exceeded the 5 s statement timeout on a populated database (B07/G-028);
 * each batch now runs as its own statement under its own timeout, so the
 * guard always reaches a definite answer instead of timing out. */
export const COVERAGE_PROBE_BATCH_SIZE = 25;

/** An unclassified populated class keeps this owner pending; no guessed
 * retention policy or silent omission can produce a completed receipt.
 * A table whose inventory disposition names ANOTHER owner service (e.g.
 * `engagement-svc/export+erase`) is that owner's responsibility — the
 * orchestrator requires its receipt — so it is not probed here. */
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
  for (const [key, name, columns, disposition] of LEARNER_LIFECYCLE_INVENTORY) {
    if (covered.has(name)) continue;
    if (["iep_source_documents", "iep_ingestions"].includes(name)) continue; // assessment-svc confirms separately
    // Classified to another governance owner: that owner erases/exports it
    // and the DSAR cannot complete without its receipt (subscribers.ts).
    if (disposition !== "review_required" && !disposition.startsWith("learning-svc/")) continue;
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
  const found: any[] = [];
  for (let i = 0; i < probes.length; i += COVERAGE_PROBE_BATCH_SIZE) {
    const batch = probes.slice(i, i + COVERAGE_PROBE_BATCH_SIZE);
    await db.execute(sql`SET LOCAL statement_timeout = 5000`);
    const result = await db.execute(
      sql.join(
        batch.map((p) => sql`(${p})`),
        sql` UNION ALL `,
      ),
    );
    const rows = Array.isArray(result) ? result : result.rows;
    found.push(...rows);
  }
  if (found.length)
    throw new Error(
      "learner_lifecycle_owner_review_required:" +
        found.map((r: any) => r.data_class).join(","),
    );
}
