import { and, eq, isNotNull, sql } from "drizzle-orm";
import { retentionPolicies } from "./schema/data-governance.js";

export const HANDWRITING_RETENTION_MAX_MONTHS = 12;

export const HANDWRITING_DATA_CLASSES = {
  turnedInWork: "handwriting_turned_in_work",
  homeworkInk: "homework_ink",
} as const;

const HANDWRITING_RETENTION_MAX_DAYS = 365;

export function handwritingRetentionMonths(env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env): number {
  const raw = env.HANDWRITING_RETENTION_MONTHS?.trim();
  if (!raw || !/^\d+$/.test(raw)) return HANDWRITING_RETENTION_MAX_MONTHS;
  const months = Number(raw);
  if (!Number.isSafeInteger(months) || months < 1) return HANDWRITING_RETENTION_MAX_MONTHS;
  return Math.min(months, HANDWRITING_RETENTION_MAX_MONTHS);
}

export async function loadTenantHandwritingRetention(
  db: any,
  dataClass: (typeof HANDWRITING_DATA_CLASSES)[keyof typeof HANDWRITING_DATA_CLASSES],
): Promise<{ shorterDays: Map<string, number>; heldTenants: Set<string> }> {
  const rows = (await db
    .select({
      tenantId: retentionPolicies.tenantId,
      retentionDays: retentionPolicies.retentionDays,
      legalHold: retentionPolicies.legalHold,
    })
    .from(retentionPolicies)
    .where(and(eq(retentionPolicies.dataClass, dataClass), isNotNull(retentionPolicies.tenantId)))) as Array<{
    tenantId: string | null;
    retentionDays: number | null;
    legalHold: boolean;
  }>;

  const shorterDays = new Map<string, number>();
  const heldTenants = new Set<string>();
  for (const row of rows) {
    if (!row.tenantId) continue;
    if (row.legalHold) {
      heldTenants.add(row.tenantId);
      continue;
    }
    if (row.retentionDays !== null && Number.isInteger(row.retentionDays) && row.retentionDays > 0) {
      shorterDays.set(row.tenantId, Math.min(row.retentionDays, HANDWRITING_RETENTION_MAX_DAYS));
    }
  }
  return { shorterDays, heldTenants };
}

export async function handwritingLegalHoldActive(
  tx: any,
  { tenantId, learnerId }: { tenantId: string; learnerId: string },
): Promise<boolean> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended('privacy-hold:' || ${tenantId}::text, 0))`);
  const rows = (await tx.execute(sql`
    SELECT EXISTS (
      SELECT 1
      FROM legal_holds h
      LEFT JOIN learners l ON l.id = ${learnerId}::uuid AND l.tenant_id = ${tenantId}::uuid
      WHERE h.tenant_id = ${tenantId}::uuid
        AND h.released_at IS NULL
        AND (h.expires_at IS NULL OR h.expires_at > now())
        AND (
          (h.scope_type = 'tenant' AND h.scope_id = ${tenantId})
          OR (h.scope_type = 'learner' AND h.scope_id = ${learnerId})
          OR (h.scope_type = 'district' AND h.scope_id = l.district_id)
        )
    ) AS held
  `)) as Array<{ held: boolean }>;
  return rows[0]?.held === true;
}
