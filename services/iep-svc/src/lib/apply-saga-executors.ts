/**
 * DB-backed `StepExecutor`s for `domain/apply-saga.ts#runApplySaga`.
 *
 * Activation timing: `create_amendment` only creates and patches the DRAFT
 * amendment version — it never flips the plan's active pointer. Activation
 * happens in `signature_wait`'s "done" branch (immediately for `minor`
 * recommendations, which skip re-signature; once every required signer has
 * signed the new content hash for `material` ones). This ordering is what
 * lets `signature_wait.compensate` cleanly undo activation before
 * `create_amendment.compensate` voids the amendment version — reverse-order
 * compensation always runs `signature_wait` before `create_amendment`.
 *
 * `create_amendment` also runs `voidOpenSignaturesForPlan` for MATERIAL
 * recommendations: once a material amendment is approved, previously
 * collected signatures on the plan no longer represent the team's agreement
 * to the plan going forward and must be re-collected against the new
 * content. (Flagged in the wave-2 report: whether invalidation should fire
 * at approval vs. at the new version's actual activation is a legal-review
 * question upstream of this implementation; approval-time is the safer,
 * more conservative default.)
 */
import { and, eq, max } from "drizzle-orm";
import {
  spedIepPlans,
  spedIepVersions,
  spedSignatures,
  spedTasks,
  spedTeamMemberships,
  type SpedIepPlanRow,
  type SpedRecommendationDecisionRow,
  type SpedRecommendationRow,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import type { IepPatch } from "@aivo/iep-contracts";
import type { SagaStep, StepContext, StepExecutor } from "../domain/apply-saga.js";
import { applyPatches, copyVersionContentForward, type AmendmentDbLike, type AmendmentScope } from "./amendment.js";
import { computeVersionContentHash } from "./version-content.js";
import { enqueueOutboxEvent } from "./outbox.js";
import { voidOpenSignaturesForPlan } from "./signatures.js";

export interface ApplySagaExecutorCtx {
  tx: AmendmentDbLike;
  recommendation: SpedRecommendationRow;
  decision: SpedRecommendationDecisionRow;
  plan: SpedIepPlanRow;
  effectivePatches: IepPatch[];
  correlationId?: string;
  now: () => Date;
}

/** Activate `versionId` as the plan's active version, superseding whatever was active. */
async function activateVersion(ctx: ApplySagaExecutorCtx, versionId: string): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tx = ctx.tx as any;
  const [priorActive] = await tx
    .select()
    .from(spedIepVersions)
    .where(and(eq(spedIepVersions.planId, ctx.plan.id), eq(spedIepVersions.state, "active")));
  if (priorActive) {
    await tx
      .update(spedIepVersions)
      .set({ state: "superseded", supersededAt: ctx.now() })
      .where(eq(spedIepVersions.id, priorActive.id));
  }
  await tx.update(spedIepVersions).set({ state: "active", activatedAt: ctx.now() }).where(eq(spedIepVersions.id, versionId));
  await tx
    .update(spedIepPlans)
    .set({ activeVersionId: versionId, lifecycleState: "active", updatedAt: ctx.now() })
    .where(eq(spedIepPlans.id, ctx.plan.id));
}

/** Undo `activateVersion`: restore the prior active version and the plan pointer. */
async function deactivateVersion(ctx: ApplySagaExecutorCtx, versionId: string, restoreVersionId: string | null): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tx = ctx.tx as any;
  await tx.update(spedIepVersions).set({ state: "voided" }).where(eq(spedIepVersions.id, versionId));
  if (restoreVersionId) {
    await tx.update(spedIepVersions).set({ state: "active", supersededAt: null }).where(eq(spedIepVersions.id, restoreVersionId));
  }
  await tx
    .update(spedIepPlans)
    .set({ activeVersionId: restoreVersionId, updatedAt: ctx.now() })
    .where(eq(spedIepPlans.id, ctx.plan.id));
}

export function buildApplySagaExecutors(ctx: ApplySagaExecutorCtx): Record<SagaStep, StepExecutor> {
  const material = ctx.recommendation.materiality === "material";
  const scope: AmendmentScope = {
    tenantId: ctx.recommendation.tenantId,
    districtId: ctx.recommendation.districtId,
    schoolId: ctx.recommendation.schoolId,
    learnerId: ctx.recommendation.learnerId,
    planId: ctx.plan.id,
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tx = ctx.tx as any;

  const staleness_check: StepExecutor = {
    async run() {
      const [active] = await tx
        .select({ id: spedIepVersions.id, contentHash: spedIepVersions.contentHash })
        .from(spedIepVersions)
        .where(and(eq(spedIepVersions.planId, ctx.plan.id), eq(spedIepVersions.state, "active")));
      if (!active || active.id !== ctx.recommendation.baseVersionId || active.contentHash !== ctx.recommendation.baseVersionHash) {
        throw new Error(`base version is stale: active is ${active?.id ?? "none"}, recommendation was based on ${ctx.recommendation.baseVersionId}`);
      }
      return { outcome: "done" as const, detail: "base version still active and unchanged" };
    },
    async compensate() {
      /* nothing to undo — a pure check */
    },
  };

  const before_snapshot: StepExecutor = {
    async run() {
      return { outcome: "done" as const, detail: `anchor=${ctx.recommendation.baseVersionHash}` };
    },
    async compensate() {
      /* nothing to undo — a recorded pointer only */
    },
  };

  const create_amendment: StepExecutor = {
    async run() {
      const [maxRow] = await tx.select({ max: max(spedIepVersions.versionNumber) }).from(spedIepVersions).where(eq(spedIepVersions.planId, ctx.plan.id));
      const versionNumber = (maxRow?.max ?? 0) + 1;
      const newVersionId = crypto.randomUUID();
      const [newVersion] = await tx
        .insert(spedIepVersions)
        .values({
          id: newVersionId,
          tenantId: ctx.plan.tenantId,
          districtId: ctx.plan.districtId,
          schoolId: ctx.plan.schoolId,
          learnerId: ctx.plan.learnerId,
          planId: ctx.plan.id,
          versionNumber,
          state: "draft",
          contentHash: "pending",
          amendmentOfVersionId: ctx.recommendation.baseVersionId,
          reason: "amendment",
          createdBy: ctx.decision.decidedBy,
          source: "applied_recommendation",
        })
        .returning();

      const copy = await copyVersionContentForward(ctx.tx, scope, ctx.recommendation.baseVersionId, newVersionId, ctx.decision.decidedBy);
      await applyPatches(ctx.tx, scope, newVersionId, copy, ctx.effectivePatches, ctx.decision.decidedBy, new Date(ctx.decision.decidedAt));
      const contentHash = await computeVersionContentHash(ctx.tx, newVersionId);
      await tx.update(spedIepVersions).set({ contentHash }).where(eq(spedIepVersions.id, newVersionId));

      if (material) {
        await voidOpenSignaturesForPlan(ctx.tx, ctx.plan.id, "material amendment approved — signatures must be recollected against the amended content", {
          tenantId: ctx.plan.tenantId,
          learnerId: ctx.plan.learnerId,
          correlationId: ctx.correlationId,
        });
      }

      return { outcome: "done" as const, resultingVersionId: newVersion!.id, detail: `version ${newVersionId} (v${versionNumber}) created and patched` };
    },
    async compensate(stepCtx: StepContext) {
      const versionId = stepCtx.resultingVersionId;
      if (!versionId) return;
      await tx.update(spedIepVersions).set({ state: "voided" }).where(eq(spedIepVersions.id, versionId));
    },
  };

  const signature_wait: StepExecutor = {
    async run(stepCtx: StepContext) {
      const versionId = stepCtx.resultingVersionId!;
      if (!material) {
        await activateVersion(ctx, versionId);
        return { outcome: "skipped" as const, detail: "minor change — no re-signature required; activated immediately" };
      }
      const [required, signatures] = await Promise.all([
        tx
          .select({ personId: spedTeamMemberships.personId })
          .from(spedTeamMemberships)
          .where(and(eq(spedTeamMemberships.planId, ctx.plan.id), eq(spedTeamMemberships.state, "active"), eq(spedTeamMemberships.signatureRequired, true))),
        tx.select().from(spedSignatures).where(and(eq(spedSignatures.versionId, versionId), eq(spedSignatures.validity, "valid"))),
      ]);
      const signedPersonIds = new Set(signatures.map((s: { signerPersonId: string }) => s.signerPersonId));
      const missing = required.filter((r: { personId: string }) => !signedPersonIds.has(r.personId));
      if (missing.length === 0) {
        await activateVersion(ctx, versionId);
        return { outcome: "done" as const, detail: "all required re-signatures collected; version activated" };
      }
      // Open (dedup-safe) review tasks for every outstanding required signer.
      for (const m of missing as { personId: string }[]) {
        await tx
          .insert(spedTasks)
          .values({
            tenantId: ctx.plan.tenantId,
            districtId: ctx.plan.districtId,
            schoolId: ctx.plan.schoolId,
            learnerId: ctx.plan.learnerId,
            planId: ctx.plan.id,
            kind: "amendment_resignature_required",
            title: "Re-sign the amended IEP",
            description: `A material amendment was approved (recommendation ${ctx.recommendation.id}); your signature on the amended content is required.`,
            deepLink: `/iep/versions/${versionId}/signatures`,
            assigneeId: m.personId,
            dedupeKey: `resign:${versionId}:${m.personId}`,
            payload: { versionId, recommendationId: ctx.recommendation.id },
          })
          .onConflictDoNothing({ target: [spedTasks.tenantId, spedTasks.dedupeKey] });
      }
      return { outcome: "waiting" as const, detail: `awaiting ${missing.length} re-signature(s)` };
    },
    async compensate(stepCtx: StepContext) {
      const versionId = stepCtx.resultingVersionId;
      if (!versionId) return;
      await deactivateVersion(ctx, versionId, ctx.recommendation.baseVersionId);
    },
  };

  const project_tables: StepExecutor = {
    async run() {
      return { outcome: "skipped" as const, detail: "version rows are the projection (wave-1 version-content model); already written in create_amendment" };
    },
    async compensate() {
      /* nothing to undo — no-op step */
    },
  };

  const rebuild_read_models: StepExecutor = {
    async run() {
      return { outcome: "skipped" as const, detail: "no dedicated read-model tables in this wave" };
    },
    async compensate() {
      /* nothing to undo — no-op step */
    },
  };

  const publish_events: StepExecutor = {
    async run(stepCtx: StepContext) {
      const versionId = stepCtx.resultingVersionId!;
      await enqueueOutboxEvent(ctx.tx, {
        eventType: EVENTS.IEP_VERSION_CREATED,
        tenantId: ctx.plan.tenantId,
        learnerId: ctx.plan.learnerId,
        correlationId: ctx.correlationId,
        payload: { versionId, planId: ctx.plan.id, reason: "amendment" },
      });
      await enqueueOutboxEvent(ctx.tx, {
        eventType: EVENTS.IEP_AMENDMENT_APPLIED,
        tenantId: ctx.plan.tenantId,
        learnerId: ctx.plan.learnerId,
        correlationId: ctx.correlationId,
        payload: { recommendationId: ctx.recommendation.id, decisionId: ctx.decision.id, versionId, planId: ctx.plan.id },
      });
      return { outcome: "done" as const };
    },
    async compensate() {
      /* events already published are not retracted; downstream consumers see the eventual compensation event instead */
    },
  };

  const notify: StepExecutor = {
    async run(stepCtx: StepContext) {
      const versionId = stepCtx.resultingVersionId;
      const members = await tx
        .select({ personId: spedTeamMemberships.personId, role: spedTeamMemberships.role })
        .from(spedTeamMemberships)
        .where(and(eq(spedTeamMemberships.planId, ctx.plan.id), eq(spedTeamMemberships.state, "active"), eq(spedTeamMemberships.role, "case_manager")));
      for (const m of members as { personId: string }[]) {
        await tx
          .insert(spedTasks)
          .values({
            tenantId: ctx.plan.tenantId,
            districtId: ctx.plan.districtId,
            schoolId: ctx.plan.schoolId,
            learnerId: ctx.plan.learnerId,
            planId: ctx.plan.id,
            kind: "amendment_applied_review",
            title: "Amendment applied",
            description: `Recommendation ${ctx.recommendation.id} was applied; version ${versionId} is now in force.`,
            deepLink: `/iep/plans/${ctx.plan.id}/versions/${versionId}`,
            assigneeId: m.personId,
            dedupeKey: `amendment-applied:${ctx.recommendation.id}:${m.personId}`,
            payload: { recommendationId: ctx.recommendation.id, versionId },
          })
          .onConflictDoNothing({ target: [spedTasks.tenantId, spedTasks.dedupeKey] });
      }
      return { outcome: "done" as const };
    },
    async compensate() {
      /* tasks already created stay — they are advisory, not part of the legal record */
    },
  };

  return { staleness_check, before_snapshot, create_amendment, signature_wait, project_tables, rebuild_read_models, publish_events, notify };
}
