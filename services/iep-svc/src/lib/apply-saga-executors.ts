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
import { and, eq, inArray, max } from "drizzle-orm";
import {
  spedIepPlans,
  spedIepVersions,
  spedImplementationResponsibilities,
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
import { commitVersionActivation } from "./activation.js";
import { LIVE_RESPONSIBILITY_STATES } from "./implementation.js";
import { evaluateSignerPolicy } from "./signer-policy.js";

export interface ApplySagaExecutorCtx {
  tx: AmendmentDbLike;
  recommendation: SpedRecommendationRow;
  decision: SpedRecommendationDecisionRow;
  plan: SpedIepPlanRow;
  effectivePatches: IepPatch[];
  correlationId?: string;
  now: () => Date;
}

/** Lifecycle states an amendment may be activated from: the plan is in force, with or without the amendment states recorded. */
const AMENDMENT_ACTIVATABLE_STATES = ["active", "amendment_proposed", "amendment_review"] as const;

type ActivationOutcome = { activated: true; detail: string } | { activated: false; detail: string };

/**
 * Activate the amendment through the ONE activation operation
 * (`lib/activation.ts`) — the same exact-content, plan-head, signer-policy
 * and duty-coverage checks the activation gate commits under, and the same
 * atomic writes: old version superseded with its duties, unchanged duties
 * carried forward, named providers materialized, pointer + events. A refusal
 * writes nothing; the saga then WAITS (it never activates around a gap).
 */
async function activateVersion(ctx: ApplySagaExecutorCtx, versionId: string, signatures: "required" | "not_required"): Promise<ActivationOutcome> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tx = ctx.tx as any;
  const [version] = await tx.select({ contentHash: spedIepVersions.contentHash }).from(spedIepVersions).where(eq(spedIepVersions.id, versionId));
  const result = await commitVersionActivation(tx, {
    plan: ctx.plan,
    versionId,
    expectedContentHash: version?.contentHash ?? "",
    allowedPlanStates: AMENDMENT_ACTIVATABLE_STATES,
    // The amendment replaces exactly the version it was drafted against. A
    // competing amendment that activated first moved the head: this one is
    // refused rather than silently superseding content it never saw.
    expectedActiveVersionId: ctx.recommendation.baseVersionId,
    signatures,
    actorId: ctx.decision.decidedBy,
    correlationId: ctx.correlationId,
    reason: `Amendment applied from recommendation ${ctx.recommendation.id}.`,
    now: ctx.now(),
  });
  if (result.ok) {
    return { activated: true, detail: `version activated; ${result.carriedForward.length} duty(ies) carried forward, ${result.responsibilitiesDelivered} live` };
  }
  if (result.conflict === "plan_head_changed" || result.conflict === "content_changed") {
    // Not recoverable by waiting: the base moved or the amendment's content
    // is not what was validated. Fail the step so the saga compensates.
    throw new Error(`amendment cannot be activated (${result.conflict}): ${result.detail}`);
  }
  if (result.conflict === "responsibilities_uncovered") {
    // Tell the case manager exactly what needs an implementer; assigning it
    // re-triggers this saga (routes/responsibilities.ts).
    const managers: { personId: string }[] = await tx
      .select({ personId: spedTeamMemberships.personId })
      .from(spedTeamMemberships)
      .where(and(eq(spedTeamMemberships.planId, ctx.plan.id), eq(spedTeamMemberships.state, "active"), eq(spedTeamMemberships.role, "case_manager")));
    for (const m of managers) {
      await tx
        .insert(spedTasks)
        .values({
          tenantId: ctx.plan.tenantId,
          districtId: ctx.plan.districtId,
          schoolId: ctx.plan.schoolId,
          learnerId: ctx.plan.learnerId,
          planId: ctx.plan.id,
          kind: "amendment_responsibility_required",
          title: "Assign who implements the amended IEP",
          description: `The approved amendment (recommendation ${ctx.recommendation.id}) cannot take effect until every item that needs an implementer has one.`,
          deepLink: `/iep/versions/${versionId}/responsibilities`,
          assigneeId: m.personId,
          dedupeKey: `amendment-duties:${versionId}:${m.personId}`,
          payload: { versionId, recommendationId: ctx.recommendation.id, uncovered: (result.uncovered ?? []).map((u) => ({ subjectKind: u.subjectKind, subjectId: u.subjectId })) },
        })
        .onConflictDoNothing({ target: [spedTasks.tenantId, spedTasks.dedupeKey] });
    }
  }
  return { activated: false, detail: result.detail };
}

/**
 * Undo `activateVersion`: void the amendment, restore the prior active
 * version, the plan pointer AND the duties that activation moved — the
 * amendment's live duties are closed and the restored version's duties that
 * were superseded by this activation are reopened in the state they held.
 * A no-op on the pointer when the amendment never became active.
 */
async function deactivateVersion(ctx: ApplySagaExecutorCtx, versionId: string, restoreVersionId: string | null): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tx = ctx.tx as any;
  const [amendment] = await tx.select({ state: spedIepVersions.state, activatedAt: spedIepVersions.activatedAt }).from(spedIepVersions).where(eq(spedIepVersions.id, versionId)).for("update");
  const wasActive = amendment?.state === "active";
  await tx.update(spedIepVersions).set({ state: "voided" }).where(eq(spedIepVersions.id, versionId));
  if (!wasActive) return;
  const now = ctx.now();
  const closed: { id: string; personId: string }[] = await tx
    .update(spedImplementationResponsibilities)
    .set({ state: "superseded", supersededAt: now, updatedAt: now })
    .where(and(eq(spedImplementationResponsibilities.versionId, versionId), inArray(spedImplementationResponsibilities.state, [...LIVE_RESPONSIBILITY_STATES])))
    .returning({ id: spedImplementationResponsibilities.id, personId: spedImplementationResponsibilities.personId });
  if (closed.length > 0) {
    await enqueueOutboxEvent(ctx.tx, {
      eventType: "iep.responsibility.superseded",
      tenantId: ctx.plan.tenantId,
      learnerId: ctx.plan.learnerId,
      correlationId: ctx.correlationId,
      payload: { versionId, supersededByVersionId: restoreVersionId, responsibilityIds: closed.map((r) => r.id), assigneeIds: [...new Set(closed.map((r) => r.personId))] },
    });
  }
  if (restoreVersionId) {
    await tx.update(spedIepVersions).set({ state: "active", supersededAt: null }).where(eq(spedIepVersions.id, restoreVersionId));
    // Reopen exactly the duties this activation closed (same supersession
    // instant), in the state their own record shows.
    if (amendment?.activatedAt) {
      const reopen: { id: string; acknowledgedAt: Date | null }[] = await tx
        .select({ id: spedImplementationResponsibilities.id, acknowledgedAt: spedImplementationResponsibilities.acknowledgedAt })
        .from(spedImplementationResponsibilities)
        .where(and(eq(spedImplementationResponsibilities.versionId, restoreVersionId), eq(spedImplementationResponsibilities.state, "superseded"), eq(spedImplementationResponsibilities.supersededAt, amendment.activatedAt)));
      for (const r of reopen) {
        await tx
          .update(spedImplementationResponsibilities)
          .set({ state: r.acknowledgedAt ? "acknowledged" : "pending_ack", supersededAt: null, updatedAt: now })
          .where(eq(spedImplementationResponsibilities.id, r.id));
      }
    }
  }
  await tx
    .update(spedIepPlans)
    .set({ activeVersionId: restoreVersionId, updatedAt: now })
    .where(eq(spedIepPlans.id, ctx.plan.id));
  if (restoreVersionId) {
    // The restored version is the plan head again: say so. Before, only the
    // supersession of the amendment was published, so a consumer driven by
    // events alone stayed on the voided amendment. `headChangedAt` orders
    // head changes; version numbers cannot (the restored one is lower).
    const [restored] = await tx
      .select({ versionNumber: spedIepVersions.versionNumber, contentHash: spedIepVersions.contentHash, effectiveStart: spedIepVersions.effectiveStart })
      .from(spedIepVersions)
      .where(eq(spedIepVersions.id, restoreVersionId));
    await enqueueOutboxEvent(ctx.tx, {
      eventType: EVENTS.IEP_VERSION_ACTIVATED,
      tenantId: ctx.plan.tenantId,
      learnerId: ctx.plan.learnerId,
      correlationId: ctx.correlationId,
      payload: {
        versionId: restoreVersionId,
        planId: ctx.plan.id,
        versionNumber: restored?.versionNumber ?? null,
        contentHash: restored?.contentHash ?? null,
        effectiveStart: restored?.effectiveStart ?? null,
        priorActiveVersionId: versionId,
        causeCode: "amendment_compensated",
        headChangedAt: now.toISOString(),
      },
    });
  }
  await enqueueOutboxEvent(ctx.tx, {
    eventType: "iep.access.superseded",
    tenantId: ctx.plan.tenantId,
    learnerId: ctx.plan.learnerId,
    correlationId: ctx.correlationId,
    payload: { subjectId: versionId, subjectKind: "version", causeCode: "amendment_compensated", supersededByVersionId: restoreVersionId },
  });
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
      // The amendment carries the base version's effective window: before, it
      // had none, so an amendment silently extended the plan past its annual
      // end. A `set_effective_start` patch may then move the start later.
      const [base] = await tx
        .select({ effectiveStart: spedIepVersions.effectiveStart, effectiveEnd: spedIepVersions.effectiveEnd })
        .from(spedIepVersions)
        .where(eq(spedIepVersions.id, ctx.recommendation.baseVersionId));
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
          effectiveStart: base?.effectiveStart ?? null,
          effectiveEnd: base?.effectiveEnd ?? null,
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
        const outcome = await activateVersion(ctx, versionId, "not_required");
        if (!outcome.activated) return { outcome: "waiting" as const, detail: outcome.detail };
        return { outcome: "skipped" as const, detail: `minor change — no re-signature required; ${outcome.detail}` };
      }
      // The shared signer policy (`lib/signer-policy.ts`): every required
      // signer on the ACTIVE roster, on the amendment's exact content hash,
      // in the role they still hold.
      const [version] = await tx.select({ contentHash: spedIepVersions.contentHash }).from(spedIepVersions).where(eq(spedIepVersions.id, versionId));
      const policy = await evaluateSignerPolicy(tx, { planId: ctx.plan.id, versionId, contentHash: version?.contentHash ?? "" });
      const missing = policy.required.filter((r) => !r.signed);
      if (missing.length === 0) {
        // No required signer left unsigned. `commitVersionActivation`
        // re-reads the policy under its locks; a roster with no required
        // signer at all (nothing to wait for) activates as the chain allows.
        const outcome = await activateVersion(ctx, versionId, policy.required.length > 0 ? "required" : "not_required");
        if (!outcome.activated) return { outcome: "waiting" as const, detail: outcome.detail };
        return { outcome: "done" as const, detail: `all required re-signatures collected; ${outcome.detail}` };
      }
      // Open (dedup-safe) review tasks for every outstanding required signer.
      for (const m of missing) {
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
