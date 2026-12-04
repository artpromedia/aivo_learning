/**
 * Creates a learner's first canonical plan head in `evidence_collecting`,
 * emits `IEP_PLAN_CREATED` and reconciles pre-plan evidence onto it — the
 * exact first-plan path the case-manager bootstrap takes. Shared by
 * `routes/case-manager.ts` and the E2E fixture (`routes/test-helpers.ts`)
 * so both write the same rows. `tx` must be a caller-owned transaction.
 */
import { spedIepPlans } from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { enqueueOutboxEvent } from "./outbox.js";
import { reconcilePrePlanEvidence } from "./pre-plan-evidence.js";

export async function createEvidenceCollectingPlanHead(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tx: any,
  input: {
    tenantId: string;
    schoolId: string;
    learnerId: string;
    createdBy: string;
    correlationId?: string;
    createdVia: string;
  },
): Promise<typeof spedIepPlans.$inferSelect> {
  const [head] = await tx
    .insert(spedIepPlans)
    .values({
      tenantId: input.tenantId,
      districtId: input.tenantId,
      schoolId: input.schoolId,
      learnerId: input.learnerId,
      lifecycleState: "evidence_collecting",
      createdBy: input.createdBy,
      source: "human_entry",
    })
    .returning();
  await enqueueOutboxEvent(tx, {
    eventType: EVENTS.IEP_PLAN_CREATED,
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    correlationId: input.correlationId,
    payload: { planId: head.id, learnerId: input.learnerId, lifecycleState: head.lifecycleState, createdVia: input.createdVia },
  });
  await reconcilePrePlanEvidence(tx, {
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    planId: head.id,
    correlationId: input.correlationId,
  });
  return head;
}
