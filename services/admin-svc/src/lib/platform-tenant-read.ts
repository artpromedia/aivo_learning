import {
  platformTenantSectionFor,
  type PlatformTenantParams,
  type PlatformTenantQuery,
  type PlatformTenantSection,
} from "@aivo/admin-contracts";
import type { Database } from "@aivo/db";
import { sql } from "drizzle-orm";

export type ContractPage = { after: string | null; next: (id: string) => string };
type Section = PlatformTenantQuery["section"];

// Every statement starts with a single tenant. No fleet read, remote directory
// proxy, billing credentials, school contacts or individual learner projection.
export function tenantStatement(tenantId: string, query: PlatformTenantQuery, after: string | null) {
  switch (query.section) {
    case "overview":
      return sql`SELECT t.id, t.name, t.type, t.licensing_tier AS "licensingTier", t.status
        FROM tenants t WHERE t.id = ${tenantId}::uuid`;
    case "seats":
      // Same population and precedence as GET /seats. A release ends occupancy.
      return sql`SELECT
          (SELECT count(*)::int FROM learners l
           WHERE l.tenant_id = t.id AND l.district_released_at IS NULL) AS used,
          sp.allocated, COALESCE(t.seat_limit, sp.total) AS cap,
          CASE WHEN COALESCE(t.seat_limit, sp.total) IS NULL THEN 'unlimited' ELSE 'limited' END AS "capMode"
        FROM tenants t LEFT JOIN seat_pools sp ON sp.tenant_id = t.id
        WHERE t.id = ${tenantId}::uuid AND t.type <> 'B2C_FAMILY'`;
    case "billing":
      // A pool is a real account even without a subscription. Never infer the
      // billing plan from licensing_tier, or payment from a missing status.
      return sql`SELECT s.id AS "subscriptionId", s.plan, s.payment_status AS "paymentStatus",
          COALESCE(s.stripe_status, s.status::text) AS status
        FROM tenants t
        LEFT JOIN LATERAL (
          SELECT id, plan, payment_status, stripe_status, status FROM subscriptions
          WHERE tenant_id = t.id
          ORDER BY updated_at DESC, created_at DESC, id DESC LIMIT 1
        ) s ON true
        WHERE t.id = ${tenantId}::uuid AND
          (s.id IS NOT NULL OR EXISTS (SELECT 1 FROM seat_pools p WHERE p.tenant_id = t.id))`;
    case "contracts":
      return sql`SELECT id, status FROM enterprise_contracts
        WHERE tenant_id = ${tenantId}::uuid ${after ? sql`AND id > ${after}::uuid` : sql``}
        ORDER BY id ASC LIMIT ${query.limit + 1}`;
  }
}

export function tenantProjection(
  params: PlatformTenantParams, query: PlatformTenantQuery, rows: Record<string, unknown>[],
  sourceAsOf: string, page: ContractPage,
): PlatformTenantSection {
  let data: unknown = rows[0] ?? null;
  if (query.section === "contracts") {
    if (rows.length > query.limit + 1) throw new Error("contract_page_invalid");
    const items = rows.slice(0, query.limit);
    if (rows.some(({ id }, index) => typeof id !== "string" ||
      (index > 0 ? String(rows[index - 1].id) : page.after ?? "") >= id)) {
      throw new Error("contract_order_invalid");
    }
    data = { items, nextCursor: rows.length > query.limit ? page.next(String(items[items.length - 1].id)) : null };
  } else if (rows.length > 1) {
    throw new Error("ambiguous_tenant_source");
  }
  return platformTenantSectionFor(params, query).parse({
    section: query.section,
    result: {
      state: rows.length ? "ok" : "empty", source: sourceFor(query.section),
      sourceAsOf, readAt: new Date().toISOString(), missingSources: [], reasonCode: null, data,
    },
  });
}

export function sourceFor(section: Section) {
  return "admin-svc.tenant." + section;
}

export async function readTenantSection(
  db: Database, params: PlatformTenantParams, query: PlatformTenantQuery, page: ContractPage, expires: number,
): Promise<PlatformTenantSection> {
  return db.transaction(async tx => {
    if (Date.now() >= expires) throw new Error("deadline_elapsed");
    await tx.execute(sql`SET LOCAL statement_timeout = '1000ms'`);
    if (Date.now() >= expires) throw new Error("deadline_elapsed");
    // This is a live single-statement snapshot. Capture the sample and
    // response clocks separately, independent of historical creation dates.
    const started = new Date().toISOString();
    const rows = await tx.execute(tenantStatement(params.tenantId, query, page.after));
    return tenantProjection(params, query, Array.from(rows), started, page);
  }, { accessMode: "read only" });
}
