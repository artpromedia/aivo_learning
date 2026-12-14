import { and, eq, sql } from "drizzle-orm";
import { learners, parentNotifications } from "@aivo/db";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatSupportLabel(token: string): string {
  return token.replace(/_/g, " ");
}

function planKindLabel(source: string): "504" | "IEP" {
  return source === "section_504" ? "504" : "IEP";
}

function rowsOf<T>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  return ((result as { rows?: T[] } | null)?.rows ?? []) as T[];
}

/**
 * D8 parent notification when a case manager confirms an IEP/504 accommodation
 * on a plan that is already in force (and whose active version holds the wording).
 *
 * Never notifies for a parent's own item, never notifies on a repeat confirmation
 * of an already-confirmed item, and never notifies before the plan is in force.
 */
export async function notifyParentAccommodationAppliedOnConfirmation(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tx: any,
  input: {
    tenantId: string;
    learnerId: string;
    parentId: string | null;
    planId: string | null | undefined;
    source: "iep" | "section_504" | "parent";
    accommodationText: string;
    supportToken: string;
    wasAlreadyConfirmed: boolean;
    now: Date;
  },
): Promise<boolean> {
  if (input.source === "parent" || !input.planId || !input.parentId || input.wasAlreadyConfirmed) {
    return false;
  }
  const today = input.now.toISOString().slice(0, 10);
  const matched = rowsOf<{ ok: number }>(
    await tx.execute(sql`
      SELECT 1 AS ok
      FROM sped_iep_plans p
      JOIN sped_iep_versions v
        ON v.plan_id = p.id
       AND (
         (p.active_version_id IS NOT NULL AND v.id = p.active_version_id)
         OR (p.active_version_id IS NULL AND v.state = 'active')
       )
      JOIN sped_accommodations a
        ON a.version_id = v.id
       AND a.tenant_id = ${input.tenantId}::uuid
       AND a.learner_id = ${input.learnerId}::uuid
       AND (
         lower(btrim(a.name)) = lower(btrim(${input.accommodationText}))
         OR lower(btrim(a.description)) = lower(btrim(${input.accommodationText}))
       )
      WHERE p.id = ${input.planId}::uuid
        AND p.tenant_id = ${input.tenantId}::uuid
        AND p.learner_id = ${input.learnerId}::uuid
        AND p.lifecycle_state NOT IN ('archived', 'superseded')
        AND v.state = 'active'
        AND (v.effective_start IS NULL OR v.effective_start <= ${today}::date)
        AND (v.effective_end IS NULL OR v.effective_end >= ${today}::date)
      LIMIT 1
    `),
  );
  if (matched.length === 0) return false;

  const label = formatSupportLabel(input.supportToken);
  const planLabel = planKindLabel(input.source);
  await tx.insert(parentNotifications).values({
    parentId: input.parentId,
    learnerId: input.learnerId,
    type: "iep_accommodation_applied",
    title: `Your child's ${planLabel} support (${label}) now applies in lessons`,
    body: `The school team confirmed "${input.accommodationText}" from your child's ${planLabel} plan, so ${label} now applies in lessons. Ask the case manager if you have questions.`,
    urgency: "normal",
  });
  return true;
}

/**
 * D8 parent notification when an IEP or 504 plan version activates and brings
 * confirmed accommodations into force for the first time (excluding supports
 * that were already in force on the prior active version).
 */
export async function notifyParentAccommodationsAppliedOnActivation(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tx: any,
  input: {
    tenantId: string;
    learnerId: string;
    planId: string;
    planType: string;
    versionId: string;
    priorActiveVersionId: string | null;
    effectiveStart: string | null;
    effectiveEnd: string | null;
    now: Date;
  },
): Promise<boolean> {
  if (input.planType !== "iep" && input.planType !== "section_504") return false;
  if (!UUID_RE.test(input.tenantId)) return false;

  const today = input.now.toISOString().slice(0, 10);
  if (input.effectiveStart && input.effectiveStart > today) return false;
  if (input.effectiveEnd && input.effectiveEnd < today) return false;

  await tx.execute(sql.raw(`SET LOCAL app.tenant_id = '${input.tenantId}'`));

  const activeRows = rowsOf<{ supportToken: string }>(
    await tx.execute(sql`
      SELECT DISTINCT c.support_token AS "supportToken"
      FROM sped_accommodation_confirmations c
      JOIN sped_accommodations a
        ON a.version_id = ${input.versionId}::uuid
       AND a.tenant_id = c.tenant_id
       AND a.learner_id = c.learner_id
       AND (
         lower(btrim(a.name)) = lower(btrim(c.accommodation_text))
         OR lower(btrim(a.description)) = lower(btrim(c.accommodation_text))
       )
      WHERE c.tenant_id = ${input.tenantId}::uuid
        AND c.learner_id = ${input.learnerId}::uuid
        AND c.plan_id = ${input.planId}::uuid
        AND c.source = ${input.planType}
        AND c.superseded_at IS NULL
        AND c.decision = 'confirmed'
      ORDER BY c.support_token
    `),
  );
  if (activeRows.length === 0) return false;

  let priorTokens = new Set<string>();
  if (input.priorActiveVersionId) {
    const priorRows = rowsOf<{ supportToken: string }>(
      await tx.execute(sql`
        SELECT DISTINCT c.support_token AS "supportToken"
        FROM sped_accommodation_confirmations c
        JOIN sped_accommodations a
          ON a.version_id = ${input.priorActiveVersionId}::uuid
         AND a.tenant_id = c.tenant_id
         AND a.learner_id = c.learner_id
         AND (
           lower(btrim(a.name)) = lower(btrim(c.accommodation_text))
           OR lower(btrim(a.description)) = lower(btrim(c.accommodation_text))
         )
        WHERE c.tenant_id = ${input.tenantId}::uuid
          AND c.learner_id = ${input.learnerId}::uuid
          AND c.plan_id = ${input.planId}::uuid
          AND c.source = ${input.planType}
          AND c.superseded_at IS NULL
          AND c.decision = 'confirmed'
      `),
    );
    priorTokens = new Set(priorRows.map((r) => r.supportToken));
  }

  const newlyApplied = activeRows.map((r) => r.supportToken).filter((t) => !priorTokens.has(t));
  if (newlyApplied.length === 0) return false;

  const [owner] = await tx
    .select({ parentId: learners.parentId })
    .from(learners)
    .where(and(eq(learners.id, input.learnerId), eq(learners.tenantId, input.tenantId)))
    .limit(1);
  if (!owner?.parentId) return false;

  const planLabel = planKindLabel(input.planType);
  const labels = newlyApplied.map(formatSupportLabel).join(", ");
  await tx.insert(parentNotifications).values({
    parentId: owner.parentId,
    learnerId: input.learnerId,
    type: "iep_accommodation_applied",
    title:
      newlyApplied.length === 1
        ? `Your child's ${planLabel} support (${labels}) now applies in lessons`
        : `Your child's ${planLabel} supports now apply in lessons`,
    body: `Your child's ${planLabel} plan is now active and these confirmed supports apply in lessons: ${labels}. Ask the case manager if you have questions.`,
    urgency: "normal",
  });
  return true;
}
