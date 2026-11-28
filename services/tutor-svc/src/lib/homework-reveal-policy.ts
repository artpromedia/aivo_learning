/**
 * homework-reveal-policy/1 (decision LJ-D3, HW-03): whether the worked
 * solution reveal is ON for one learner. Off by default. A parent or a
 * linked teacher can turn it on; a learner token can never set it. When it
 * is on, a reveal still needs the learner's own attempt with work shown and
 * a solution checked to the operator's requirement
 * (`AIVO_HOMEWORK_REVEAL_REQUIRE_VERIFICATION`, ground truth by default),
 * and every reveal is recorded and shown to adults.
 *
 * Storage is the database lane's migration (`homework_reveal_policies`, one
 * row per learner; columns in `HomeworkRevealPolicyRow`). Until that table
 * exists, a read finds nothing and every learner reads as OFF, and a write
 * answers 503 `reveal_policy_storage_unavailable` (nothing is pretended).
 */
import { sql } from "drizzle-orm";
import { isTenantContextId, withTenantContext } from "@aivo/db";
import { createLogger } from "@aivo/observability";
import {
  HOMEWORK_REVEAL_POLICY_CONTRACT,
  HOMEWORK_REVEAL_POLICY_TABLE,
  type HomeworkRevealPolicySetter,
  type HomeworkRevealPolicyView,
  type HomeworkRevealVerificationLevel,
} from "./homework-contracts.js";

const logger = createLogger("tutor-svc.homework-reveal-policy");

export interface HomeworkRevealPolicy {
  enabled: boolean;
  source: "default" | "adult";
  setByRole: HomeworkRevealPolicySetter | null;
  updatedAt: string | null;
}

export const DEFAULT_REVEAL_POLICY: HomeworkRevealPolicy = Object.freeze({
  enabled: false,
  source: "default",
  setByRole: null,
  updatedAt: null,
});

type PolicyReader = (learnerId: string) => Promise<HomeworkRevealPolicy | null>;
let readerOverride: PolicyReader | null = null;

/** Tests only: answer policy reads from this function (null restores the database read). */
export function setHomeworkRevealPolicyReaderForTests(reader: PolicyReader | null): void {
  readerOverride = reader;
}

const rowsOf = (result: unknown): Record<string, unknown>[] => {
  if (Array.isArray(result)) return result as Record<string, unknown>[];
  const rows = (result as { rows?: unknown } | null)?.rows;
  return Array.isArray(rows) ? (rows as Record<string, unknown>[]) : [];
};

/** Postgres "relation does not exist": the migration has not landed yet. */
const missingTable = (err: unknown): boolean => {
  const e = err as { code?: unknown; cause?: { code?: unknown } } | null;
  return e?.code === "42P01" || e?.cause?.code === "42P01";
};

let warnedMissing = false;

function readRow(row: Record<string, unknown> | undefined): HomeworkRevealPolicy {
  return row ? { enabled: row.enabled === true, ...policyMeta(row) } : DEFAULT_REVEAL_POLICY;
}

function policyMeta(row: Record<string, unknown>): Omit<HomeworkRevealPolicy, "enabled"> {
  const role = row.set_by_role === "parent" || row.set_by_role === "teacher" ? row.set_by_role : null;
  const at = row.updated_at instanceof Date ? row.updated_at.toISOString() : typeof row.updated_at === "string" ? row.updated_at : null;
  return { source: role ? "adult" : "default", setByRole: role, updatedAt: at };
}

/**
 * The learner's policy. Never throws: a missing table, a missing row or an
 * unreadable store is OFF.
 */
export async function loadHomeworkRevealPolicy(db: any, input: { learnerId: string; tenantId?: string | null }): Promise<HomeworkRevealPolicy> {
  try {
    if (readerOverride) return (await readerOverride(input.learnerId)) ?? DEFAULT_REVEAL_POLICY;
    const query = (q: any) =>
      q.execute(
        sql`select enabled, set_by_role, updated_at from ${sql.identifier(HOMEWORK_REVEAL_POLICY_TABLE)} where learner_id = ${input.learnerId} limit 1`,
      );
    const result = isTenantContextId(input.tenantId) ? await withTenantContext(db, input.tenantId, query) : await query(db);
    return readRow(rowsOf(result)[0]);
  } catch (err) {
    if (missingTable(err)) {
      if (!warnedMissing) {
        warnedMissing = true;
        logger.warn("homework reveal policy table is not there yet; every learner reads as off", { table: HOMEWORK_REVEAL_POLICY_TABLE });
      }
    } else {
      logger.warn("homework reveal policy could not be read; read as off", { err: String((err as Error)?.message ?? err) });
    }
    return DEFAULT_REVEAL_POLICY;
  }
}

export type RevealPolicyWrite =
  | { ok: true; policy: HomeworkRevealPolicy }
  | { ok: false; reason: "storage_unavailable" };

/** Set the learner's policy (an adult's write; the route decides who may). */
export async function writeHomeworkRevealPolicy(
  db: any,
  input: { learnerId: string; tenantId: string; enabled: boolean; setByUserId: string; setByRole: HomeworkRevealPolicySetter; now?: Date },
): Promise<RevealPolicyWrite> {
  const at = (input.now ?? new Date()).toISOString();
  try {
    const upsert = (q: any) =>
      q.execute(
        sql`insert into ${sql.identifier(HOMEWORK_REVEAL_POLICY_TABLE)} (learner_id, tenant_id, enabled, set_by_user_id, set_by_role, updated_at)
            values (${input.learnerId}, ${input.tenantId}, ${input.enabled}, ${input.setByUserId}, ${input.setByRole}, ${at})
            on conflict (learner_id) do update set enabled = excluded.enabled, set_by_user_id = excluded.set_by_user_id,
              set_by_role = excluded.set_by_role, updated_at = excluded.updated_at`,
      );
    if (isTenantContextId(input.tenantId)) await withTenantContext(db, input.tenantId, upsert);
    else await upsert(db);
    return { ok: true, policy: { enabled: input.enabled, source: "adult", setByRole: input.setByRole, updatedAt: at } };
  } catch (err) {
    logger.warn("homework reveal policy could not be written", { missingTable: missingTable(err) });
    return { ok: false, reason: "storage_unavailable" };
  }
}

/** What a client is told. A learner token sees whether it is on, never who set it. */
export function homeworkRevealPolicyView(
  policy: HomeworkRevealPolicy,
  solutionVerification: HomeworkRevealVerificationLevel,
  opts: { forLearner?: boolean } = {},
): HomeworkRevealPolicyView {
  return {
    contract: HOMEWORK_REVEAL_POLICY_CONTRACT,
    enabled: policy.enabled,
    source: policy.source,
    setByRole: opts.forLearner ? null : policy.setByRole,
    updatedAt: opts.forLearner ? null : policy.updatedAt,
    requiresVerifiedAttempt: true,
    solutionVerification,
  };
}
