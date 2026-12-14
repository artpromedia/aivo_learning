import { and, eq, sql } from "drizzle-orm";
import { learners, loadEffectiveIepVersion, parentNotifications, spedAccommodations } from "@aivo/db";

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
  const selection = await loadEffectiveIepVersion(tx, {
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    asOf: input.now,
  });
  if (selection.status !== "in_force" || !selection.plan || !selection.version || selection.plan.id !== input.planId) {
    return false;
  }
  const versionAccommodations: Array<{ name?: unknown; description?: unknown }> = await tx
    .select({ name: spedAccommodations.name, description: spedAccommodations.description })
    .from(spedAccommodations)
    .where(
      and(
        eq(spedAccommodations.tenantId, input.tenantId),
        eq(spedAccommodations.learnerId, input.learnerId),
        eq(spedAccommodations.versionId, selection.version.id),
      ),
    );
  const needle = input.accommodationText.trim().toLowerCase();
  const hasWording = versionAccommodations.some(
    (a) =>
      (typeof a.name === "string" && a.name.trim().toLowerCase() === needle) ||
      (typeof a.description === "string" && a.description.trim().toLowerCase() === needle),
  );
  if (!hasWording) return false;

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
  if (input.effectiveEnd && input.effectiveEnd < today) return false;
  const scheduledStart = input.effectiveStart && input.effectiveStart > today ? input.effectiveStart : null;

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
  const title = scheduledStart
    ? newlyApplied.length === 1
      ? `Your child's ${planLabel} support (${labels}) will apply in lessons starting ${scheduledStart}`
      : `Your child's ${planLabel} supports will apply in lessons starting ${scheduledStart}`
    : newlyApplied.length === 1
      ? `Your child's ${planLabel} support (${labels}) now applies in lessons`
      : `Your child's ${planLabel} supports now apply in lessons`;
  const body = scheduledStart
    ? `Your child's ${planLabel} plan is active and these confirmed supports will apply in lessons starting ${scheduledStart}: ${labels}. Ask the case manager if you have questions.`
    : `Your child's ${planLabel} plan is now active and these confirmed supports apply in lessons: ${labels}. Ask the case manager if you have questions.`;
  await tx.insert(parentNotifications).values({
    parentId: owner.parentId,
    learnerId: input.learnerId,
    type: "iep_accommodation_applied",
    title,
    body,
    urgency: "normal",
  });
  return true;
}
