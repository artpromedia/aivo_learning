/**
 * F2 — commit / compensate executors.
 *
 * A commit is a list of EFFECTS derived from the transition kind and its
 * stored preview. Every effect:
 *   - has a deterministic receipt key `<transitionId>:<effectKind>:<target>`;
 *   - runs in its own transaction with its receipt written in that same
 *     transaction (an effect either applied-and-receipted or did nothing);
 *   - is skipped (`skipped_already_applied`) when its receipt already says
 *     `applied` / `not_compensable`, so a re-POST after a crash or a
 *     `failed` run resumes and finishes exactly once;
 *   - on failure writes a `failed` receipt and stops the run: the transition
 *     becomes `failed` (resumable — the next commit retries from there).
 *
 * External effects go through the injectable transport; "unavailable"
 * answers are recorded as `not_compensable` receipts with `detail.status =
 * "unavailable"` and an explicit reason — nothing is faked, nothing is
 * written on another service's behalf.
 *
 * Compensation walks the APPLIED receipts in reverse and undoes what THIS
 * transition created (links it created are ended, grants it created are
 * revoked, a moved parent_id is restored); anything it did not create is
 * untouched, and external disclosures are `not_compensable`.
 */
import { and, eq, inArray } from "drizzle-orm";
import {
  accessRevocations,
  learnerAccessGrants,
  learnerContinuityReceipts,
  learnerDuplicateCandidates,
  learnerParents,
  learnerRecordLinks,
  learners,
  withTenantContext,
  type LearnerContinuityTransition,
} from "@aivo/db";
import { defaultPermissionsForRelationship, type RelationshipKind } from "@aivo/security";
import { recordStatusChange, setPermissionsOnGrant } from "../../routes/access-grants.js";
import { publishRelationshipEvent } from "../../lib/relationship-events.js";
import { mirrorRelationshipLifecycle, toLifecycleRole } from "../../lib/relationship-outbox.js";
import { reconcileCoParentMembership } from "../../lib/co-parent-membership.js";
import type { ContinuityPreview } from "./preview.js";
import type { ContinuityTransport } from "./transport.js";
import type { Db, LearnerSummary, TransitionContext } from "./context.js";
import { effectKey } from "./state.js";

export type ReceiptOutcome = "applied" | "skipped_already_applied" | "compensated" | "not_compensable" | "failed";

export interface ReceiptView {
  id: string;
  transitionId: string;
  effectKey: string;
  effectKind: string;
  outcome: ReceiptOutcome;
  targetKind: string | null;
  targetId: string | null;
  detail: Record<string, unknown>;
  createdAt: Date;
}

type Receipt = typeof learnerContinuityReceipts.$inferSelect;

type EffectResult =
  | { outcome: "applied" | "not_compensable"; detail: Record<string, unknown> }
  | { outcome: "failed"; detail: Record<string, unknown>; error: string; retryable: boolean };

interface Effect {
  kind: string;
  targetKind: string;
  targetId: string;
  /** Runs inside the receipt's transaction (tx) — DB-only effects. */
  runInTx?: (tx: Db) => Promise<EffectResult>;
  /** Runs OUTSIDE a transaction (external call); the receipt is written after. */
  runExternal?: () => Promise<EffectResult>;
  /** Best-effort side effects after the receipt committed (bus publishes). */
  afterCommit?: (detail: Record<string, unknown>) => Promise<void>;
}

export interface ExecutorInput {
  db: Db;
  transport: ContinuityTransport;
  transition: LearnerContinuityTransition;
  ctx: TransitionContext;
  preview: ContinuityPreview;
  candidateLearner: LearnerSummary | null;
  /** The user whose request runs the effects (recorded as grantedBy / revokedBy / actor). */
  actor: { userId: string; role: string };
  /** The destination admin who approved (grantedBy for programme grants); falls back to the actor. */
  grantIssuerUserId: string;
}

export interface ExecutorOutcome {
  status: "committed" | "failed";
  lastError: string | null;
  /** Outcome of every effect for THIS run (skips included), in execution order. */
  receipts: ReceiptView[];
}

function view(row: Receipt, outcome?: ReceiptOutcome): ReceiptView {
  return {
    id: row.id,
    transitionId: row.transitionId,
    effectKey: row.effectKey,
    effectKind: row.effectKind,
    outcome: (outcome ?? row.outcome) as ReceiptOutcome,
    targetKind: row.targetKind ?? null,
    targetId: row.targetId ?? null,
    detail: (row.detail ?? {}) as Record<string, unknown>,
    createdAt: row.createdAt,
  };
}

export async function listReceipts(db: Db, transitionId: string): Promise<ReceiptView[]> {
  const rows: Receipt[] = await db
    .select()
    .from(learnerContinuityReceipts)
    .where(eq(learnerContinuityReceipts.transitionId, transitionId));
  return rows
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .map((r) => view(r));
}

async function upsertReceipt(
  tx: Db,
  transitionId: string,
  key: string,
  effect: Pick<Effect, "kind" | "targetKind" | "targetId">,
  outcome: ReceiptOutcome,
  detail: Record<string, unknown>,
  existing: Receipt | undefined,
): Promise<Receipt> {
  if (existing) {
    const [row] = await tx
      .update(learnerContinuityReceipts)
      .set({ outcome, detail: { ...detail, attempts: Number((existing.detail as any)?.attempts ?? 1) + 1 } })
      .where(eq(learnerContinuityReceipts.id, existing.id))
      .returning();
    return row;
  }
  const [row] = await tx
    .insert(learnerContinuityReceipts)
    .values({
      transitionId,
      effectKey: key,
      effectKind: effect.kind,
      outcome,
      targetKind: effect.targetKind,
      targetId: effect.targetId,
      detail: { ...detail, attempts: 1 },
    })
    .returning();
  return row;
}

// ── grant primitives (reuse the access-grants helpers) ─────────────────────

async function createProgrammeGrantInTx(
  tx: Db,
  args: {
    tenantId: string;
    learnerId: string;
    userId: string;
    relationship: RelationshipKind;
    grantedBy: string;
    schoolId: string | null;
    organizationId: string | null;
  },
): Promise<{ grantId: string; createdByTransition: boolean }> {
  const [existing] = await tx
    .select({ id: learnerAccessGrants.id })
    .from(learnerAccessGrants)
    .where(
      and(
        eq(learnerAccessGrants.userId, args.userId),
        eq(learnerAccessGrants.learnerId, args.learnerId),
        eq(learnerAccessGrants.relationship, args.relationship),
        eq(learnerAccessGrants.invitationSource, "district"),
        inArray(learnerAccessGrants.status, ["PENDING", "ACCEPTED", "SUSPENDED"]),
      ),
    )
    .limit(1);
  if (existing) return { grantId: existing.id, createdByTransition: false };
  const now = new Date();
  const [g] = await tx
    .insert(learnerAccessGrants)
    .values({
      tenantId: args.tenantId,
      learnerId: args.learnerId,
      grantedBy: args.grantedBy,
      userId: args.userId,
      relationship: args.relationship,
      invitationSource: "district",
      status: "ACCEPTED",
      preset: null,
      organizationId: args.organizationId,
      schoolId: args.schoolId,
      effectiveAt: now,
      expiresAt: null,
    })
    .returning();
  await setPermissionsOnGrant(tx, g.id, defaultPermissionsForRelationship(args.relationship), args.grantedBy);
  await recordStatusChange(tx, args.tenantId, g.id, null, "ACCEPTED", args.grantedBy, "continuity_link");
  await mirrorRelationshipLifecycle(tx, {
    tenantId: args.tenantId,
    learnerId: args.learnerId,
    relationshipId: g.id,
    role: toLifecycleRole(args.relationship),
    userId: args.userId,
    kind: "accepted",
    reason: "continuity_link",
  });
  return { grantId: g.id, createdByTransition: true };
}

async function revokeGrantInTx(
  tx: Db,
  grantId: string,
  actorUserId: string,
  reason: string,
): Promise<{ revoked: boolean; grant: { userId: string; learnerId: string; relationship: string; tenantId: string } | null }> {
  const [grant] = await tx
    .select()
    .from(learnerAccessGrants)
    .where(eq(learnerAccessGrants.id, grantId))
    .for("update");
  if (!grant) return { revoked: false, grant: null };
  const summary = {
    userId: grant.userId,
    learnerId: grant.learnerId,
    relationship: grant.relationship,
    tenantId: grant.tenantId,
  };
  if (!["PENDING", "ACCEPTED", "SUSPENDED"].includes(grant.status)) {
    return { revoked: false, grant: summary };
  }
  const now = new Date();
  await tx
    .update(learnerAccessGrants)
    .set({ status: "REVOKED", statusReason: reason, revokedAt: now, revokedBy: actorUserId, updatedAt: now })
    .where(eq(learnerAccessGrants.id, grantId));
  await recordStatusChange(tx, grant.tenantId, grantId, grant.status, "REVOKED", actorUserId, reason);
  await tx.insert(accessRevocations).values({
    tenantId: grant.tenantId,
    grantId,
    kind: "revoke",
    actorUserId,
    reason,
  });
  await mirrorRelationshipLifecycle(tx, {
    tenantId: grant.tenantId,
    learnerId: grant.learnerId,
    relationshipId: grantId,
    role: toLifecycleRole(grant.relationship),
    userId: grant.userId,
    kind: "revoked",
    reason,
  });
  return { revoked: true, grant: summary };
}

async function publishRevocation(
  grantId: string,
  grant: { userId: string; learnerId: string; relationship: string; tenantId: string },
  reason: string,
): Promise<void> {
  await publishRelationshipEvent({
    kind: "revoked",
    learnerId: grant.learnerId,
    memberId: grantId,
    userId: grant.userId,
    role: toLifecycleRole(grant.relationship),
    reason,
    tenantId: grant.tenantId,
  });
}

async function createLinkInTx(
  tx: Db,
  args: {
    learnerId: string;
    tenantId: string;
    linkedTenantId: string;
    linkedSchoolId: string | null;
    scope: string[];
    transitionId: string;
    provenance: Record<string, unknown>;
  },
): Promise<{ linkId: string; createdByTransition: boolean }> {
  const [existing] = await tx
    .select({ id: learnerRecordLinks.id })
    .from(learnerRecordLinks)
    .where(
      and(
        eq(learnerRecordLinks.learnerId, args.learnerId),
        eq(learnerRecordLinks.linkedTenantId, args.linkedTenantId),
        eq(learnerRecordLinks.status, "active"),
      ),
    )
    .limit(1);
  if (existing) return { linkId: existing.id, createdByTransition: false };
  const [row] = await tx
    .insert(learnerRecordLinks)
    .values({
      learnerId: args.learnerId,
      tenantId: args.tenantId,
      linkedTenantId: args.linkedTenantId,
      linkedSchoolId: args.linkedSchoolId,
      scope: args.scope,
      status: "active",
      sourceTransitionId: args.transitionId,
      provenance: args.provenance,
    })
    .returning();
  return { linkId: row.id, createdByTransition: true };
}

async function endLinkInTx(tx: Db, linkId: string, transitionId: string): Promise<{ ended: boolean; previousStatus: string | null }> {
  const [row] = await tx
    .select({ status: learnerRecordLinks.status })
    .from(learnerRecordLinks)
    .where(eq(learnerRecordLinks.id, linkId))
    .for("update");
  if (!row) return { ended: false, previousStatus: null };
  if (row.status !== "active") return { ended: false, previousStatus: row.status };
  const now = new Date();
  await tx
    .update(learnerRecordLinks)
    .set({ status: "ended", endedAt: now, endedTransitionId: transitionId, updatedAt: now })
    .where(eq(learnerRecordLinks.id, linkId));
  return { ended: true, previousStatus: "active" };
}

function provenanceOf(ctx: TransitionContext): Record<string, unknown> {
  return {
    curriculumFramework: ctx.learner.curriculumFramework,
    destinationFramework: ctx.destinationTenant?.curriculumFramework ?? null,
    schoolId: ctx.learner.schoolId,
    linkedAt: new Date().toISOString(),
  };
}

// ── effect planning per kind ──────────────────────────────────────────────

function planEffects(input: ExecutorInput): Effect[] {
  const { transition: t, ctx, preview, transport } = input;
  const request = (t.request ?? {}) as Record<string, unknown>;
  const learnerId = ctx.learner.id;
  const effects: Effect[] = [];
  const revokeReason = `continuity_${t.kind}`;

  const linkEffect = (linkedTenantId: string, linkedSchoolId: string | null, scope: string[]): Effect => ({
    kind: "record_link_created",
    targetKind: "learner_record_link",
    targetId: `${learnerId}:${linkedTenantId}`,
    runInTx: async (tx) => {
      const r = await createLinkInTx(tx, {
        learnerId,
        tenantId: ctx.learner.tenantId,
        linkedTenantId,
        linkedSchoolId,
        scope,
        transitionId: t.id,
        provenance: provenanceOf(ctx),
      });
      return { outcome: "applied", detail: { linkId: r.linkId, createdByTransition: r.createdByTransition, scope } };
    },
  });
  const endLinkEffect = (linkId: string): Effect => ({
    kind: "record_link_ended",
    targetKind: "learner_record_link",
    targetId: linkId,
    runInTx: async (tx) => {
      const r = await endLinkInTx(tx, linkId, t.id);
      return { outcome: "applied", detail: { linkId, ended: r.ended, previousStatus: r.previousStatus } };
    },
  });
  const revokeEffects = (grantIds: string[]): Effect[] =>
    grantIds.map((grantId) => ({
      kind: "access_grant_revoked",
      targetKind: "learner_access_grant",
      targetId: grantId,
      runInTx: async (tx) => {
        const r = await revokeGrantInTx(tx, grantId, input.actor.userId, revokeReason);
        return { outcome: "applied", detail: { grantId, revoked: r.revoked, grant: r.grant } };
      },
      afterCommit: async (detail) => {
        const g = detail.grant as { userId: string; learnerId: string; relationship: string; tenantId: string } | null;
        if (detail.revoked && g) await publishRevocation(grantId, g, revokeReason);
      },
    }));
  const reauthorizeEffect = (grantIds: string[]): Effect => ({
    kind: "realtime_reauthorized",
    targetKind: "learner",
    targetId: learnerId,
    runInTx: async () => ({ outcome: "applied", detail: { revokedGrantIds: grantIds, subjects: ["learner_relationship.revoked"] } }),
  });
  const unavailableOrFailed = (r: Awaited<ReturnType<ContinuityTransport["payerTransition"]>>): EffectResult =>
    r.ok
      ? { outcome: "applied", detail: r.detail }
      : r.status === "unavailable"
        ? { outcome: "not_compensable", detail: { status: "unavailable", reason: r.reason } }
        : { outcome: "failed", detail: { status: "failed", ...(r.detail ?? {}) }, error: r.error, retryable: r.retryable };
  const affiliationEffect = (schoolId: string | null | undefined, externalSchool: { name: string } | null = null): Effect => ({
    kind: "affiliation_updated",
    targetKind: "learner",
    targetId: learnerId,
    runExternal: async () =>
      unavailableOrFailed(
        await transport.updateAffiliation({
          transitionId: t.id,
          learnerId,
          tenantId: ctx.learner.tenantId,
          ...(schoolId === undefined ? {} : { schoolId }),
          externalSchool,
        }),
      ),
  });
  const reassessmentEffect = (): Effect => ({
    kind: "reassessment_routed",
    targetKind: "learner",
    targetId: learnerId,
    runExternal: async () =>
      unavailableOrFailed(
        await transport.routeReassessment({
          transitionId: t.id,
          learnerId,
          tenantId: ctx.learner.tenantId,
          fromFramework: preview.framework.source,
          toFramework: preview.framework.destination,
        }),
      ),
  });

  switch (t.kind) {
    case "family_to_school_link": {
      const destTenantId = t.destinationTenantId as string;
      effects.push(linkEffect(destTenantId, t.destinationSchoolId ?? null, preview.willLink));
      for (const g of preview.willGrant) {
        effects.push({
          kind: "access_grant_created",
          targetKind: "learner_access_grant",
          targetId: g.userId,
          runInTx: async (tx) => {
            const r = await createProgrammeGrantInTx(tx, {
              tenantId: destTenantId,
              learnerId,
              userId: g.userId,
              relationship: g.relationship as RelationshipKind,
              grantedBy: input.grantIssuerUserId,
              schoolId: t.destinationSchoolId ?? null,
              organizationId: destTenantId,
            });
            return {
              outcome: "applied",
              detail: { grantId: r.grantId, userId: g.userId, relationship: g.relationship, createdByTransition: r.createdByTransition },
            };
          },
        });
      }
      // Linking a programme does not transfer the learner out of their
      // home school. A selected foreign campus is an external description;
      // only a school within the home tenant can be its canonical schoolId.
      if (ctx.destinationSchool && ctx.destinationSchool.id === t.destinationSchoolId && ctx.destinationSchool.tenantId === destTenantId) {
        effects.push(destTenantId === ctx.learner.tenantId
          ? affiliationEffect(ctx.destinationSchool.id)
          : affiliationEffect(undefined, { name: ctx.destinationSchool.name }));
      }
      if (preview.reassessmentRouted) effects.push(reassessmentEffect());
      break;
    }
    case "school_programme_exit": {
      for (const linkId of preview.willEnd) effects.push(endLinkEffect(linkId));
      effects.push(...revokeEffects(preview.willRevoke));
      effects.push(reauthorizeEffect(preview.willRevoke));
      break;
    }
    case "school_change": {
      const destTenantId = t.destinationTenantId as string;
      if (destTenantId === ctx.learner.tenantId) {
        effects.push(affiliationEffect(t.destinationSchoolId ?? null));
      } else {
        effects.push(linkEffect(destTenantId, t.destinationSchoolId ?? null, preview.willLink));
        for (const linkId of preview.willEnd) effects.push(endLinkEffect(linkId));
        effects.push(...revokeEffects(preview.willRevoke));
        if (preview.willRevoke.length > 0) effects.push(reauthorizeEffect(preview.willRevoke));
        // This is an approved change of school, not an additional programme
        // link. Clear the previous local binding even if no campus was named.
        effects.push(affiliationEffect(null, ctx.destinationSchool ? { name: ctx.destinationSchool.name } : null));
      }
      if (preview.reassessmentRouted) effects.push(reassessmentEffect());
      break;
    }
    case "payer_change": {
      effects.push({
        kind: "plan_assignment_transitioned",
        targetKind: "learner",
        targetId: learnerId,
        runExternal: async () =>
          unavailableOrFailed(
            await transport.payerTransition({
              transitionId: t.id,
              learnerId,
              tenantId: ctx.learner.tenantId,
              toProviderOwnership: String(request.toProviderOwnership ?? ""),
            }),
          ),
      });
      break;
    }
    case "duplicate_review": {
      const candidateId = String(request.candidateId ?? "");
      const other = input.candidateLearner;
      effects.push({
        kind: "duplicate_linked",
        targetKind: "learner_duplicate_candidate",
        targetId: candidateId,
        runInTx: async (tx) => {
          if (!other) return { outcome: "failed", detail: {}, error: "candidate_learner_missing", retryable: false };
          const scope = preview.willLink;
          const a = await createLinkInTx(tx, {
            learnerId,
            tenantId: ctx.learner.tenantId,
            linkedTenantId: other.tenantId,
            linkedSchoolId: null,
            scope,
            transitionId: t.id,
            provenance: { ...provenanceOf(ctx), duplicateCandidateId: candidateId, counterpartLearnerId: other.id },
          });
          const b = await createLinkInTx(tx, {
            learnerId: other.id,
            tenantId: other.tenantId,
            linkedTenantId: ctx.learner.tenantId,
            linkedSchoolId: null,
            scope,
            transitionId: t.id,
            provenance: {
              curriculumFramework: other.curriculumFramework,
              destinationFramework: ctx.learner.curriculumFramework,
              duplicateCandidateId: candidateId,
              counterpartLearnerId: learnerId,
              linkedAt: new Date().toISOString(),
            },
          });
          const now = new Date();
          await tx
            .update(learnerDuplicateCandidates)
            .set({
              status: "linked",
              resolvedTransitionId: t.id,
              resolvedBy: input.actor.userId,
              resolvedAt: now,
              updatedAt: now,
            })
            .where(and(eq(learnerDuplicateCandidates.id, candidateId), eq(learnerDuplicateCandidates.status, "open")));
          return {
            outcome: "applied",
            detail: {
              links: [
                { linkId: a.linkId, learnerId, createdByTransition: a.createdByTransition },
                { linkId: b.linkId, learnerId: other.id, createdByTransition: b.createdByTransition },
              ],
              scope,
              merged: false,
            },
          };
        },
      });
      break;
    }
    case "account_manager_recovery": {
      const newManagerUserId = String(request.newManagerUserId ?? "");
      effects.push({
        kind: "manager_recovered",
        targetKind: "learner",
        targetId: learnerId,
        runInTx: async (tx) => {
          const [row] = await tx
            .select({ parentId: learners.parentId, tenantId: learners.tenantId })
            .from(learners)
            .where(eq(learners.id, learnerId))
            .for("update");
          if (!row) return { outcome: "failed", detail: {}, error: "learner_missing", retryable: false };
          const now = new Date();
          const seats = await tx
            .select()
            .from(learnerParents)
            .where(
              and(
                eq(learnerParents.learnerId, learnerId),
                inArray(learnerParents.status, ["PENDING", "ACCEPTED", "ACTIVE", "SUSPENDED"]),
              ),
            );
          const oldPrimary = seats.find((s: any) => s.isPrimary) ?? null;
          const newSeat = seats.find((s: any) => s.userId === newManagerUserId && !s.isPrimary) ?? null;
          if (oldPrimary) {
            await tx
              .update(learnerParents)
              .set({ status: "REMOVED", isPrimary: false, revokedAt: now, updatedAt: now })
              .where(eq(learnerParents.id, oldPrimary.id));
          }
          let newSeatId: string;
          if (newSeat) {
            await tx
              .update(learnerParents)
              .set({ isPrimary: true, status: "ACTIVE", source: "primary_parent", updatedAt: now })
              .where(eq(learnerParents.id, newSeat.id));
            newSeatId = newSeat.id;
          } else {
            const [created] = await tx
              .insert(learnerParents)
              .values({
                tenantId: row.tenantId,
                learnerId,
                userId: newManagerUserId,
                isPrimary: true,
                source: "primary_parent",
                status: "ACTIVE",
                invitedBy: input.actor.userId,
                acceptedAt: now,
              })
              .returning({ id: learnerParents.id });
            newSeatId = created.id;
          }
          await tx.update(learners).set({ parentId: newManagerUserId, updatedAt: now }).where(eq(learners.id, learnerId));
          // The removed primary may lose (and the new manager gain) a
          // cross-tenant PARENT membership — same tx as the seat writes.
          if (oldPrimary?.userId) {
            await reconcileCoParentMembership(tx, {
              userId: oldPrimary.userId,
              tenantId: oldPrimary.tenantId,
              actorId: input.actor.userId,
            });
          }
          await reconcileCoParentMembership(tx, {
            userId: newManagerUserId,
            tenantId: newSeat?.tenantId ?? row.tenantId,
            actorId: input.actor.userId,
          });
          return {
            outcome: "applied",
            detail: {
              previousParentId: row.parentId,
              newParentId: newManagerUserId,
              previousSeat: oldPrimary ? { id: oldPrimary.id, status: oldPrimary.status } : null,
              newSeat: { id: newSeatId, created: !newSeat, previousStatus: newSeat?.status ?? null },
            },
          };
        },
      });
      break;
    }
  }
  return effects;
}

// ── commit ────────────────────────────────────────────────────────────────

export async function executeCommit(input: ExecutorInput): Promise<ExecutorOutcome> {
  const { db, transition } = input;
  const effects = planEffects(input);
  const existingRows: Receipt[] = await db
    .select()
    .from(learnerContinuityReceipts)
    .where(eq(learnerContinuityReceipts.transitionId, transition.id));
  const byKey = new Map(existingRows.map((r) => [r.effectKey, r]));
  const out: ReceiptView[] = [];

  for (const effect of effects) {
    const key = effectKey(transition.id, effect.kind, effect.targetId);
    const existing = byKey.get(key);
    if (existing && existing.outcome !== "failed") {
      out.push(view(existing, "skipped_already_applied"));
      continue;
    }
    let result: EffectResult;
    let row: Receipt;
    try {
      if (effect.runExternal) {
        result = await effect.runExternal();
        if (result.outcome === "failed") throw new EffectFailed(result);
        row = await db.transaction((tx: Db) =>
          upsertReceipt(tx, transition.id, key, effect, result.outcome, result.detail, existing),
        );
      } else {
        const tenantId = input.ctx.learner.tenantId;
        row = await withTenantContext(db, tenantId, async (tx: Db) => {
          result = await effect.runInTx!(tx);
          if (result.outcome === "failed") {
            // Nothing from this effect may persist except its failed receipt.
            throw new EffectFailed(result);
          }
          return upsertReceipt(tx, transition.id, key, effect, result.outcome, result.detail, existing);
        });
      }
    } catch (err) {
      const failure: EffectResult =
        err instanceof EffectFailed
          ? err.result
          : {
              outcome: "failed",
              detail: { status: "failed" },
              error: err instanceof Error ? err.message : String(err),
              retryable: true,
            };
      const failedRow: Receipt = await db.transaction((tx: Db) =>
        upsertReceipt(
          tx,
          transition.id,
          key,
          effect,
          "failed",
          { ...failure.detail, error: (failure as { error?: string }).error ?? "effect_failed" },
          existing,
        ),
      );
      out.push(view(failedRow));
      return {
        status: "failed",
        lastError: `${effect.kind}:${effect.targetId}: ${(failure as { error?: string }).error ?? "effect_failed"}`,
        receipts: out,
      };
    }
    out.push(view(row));
    if (effect.afterCommit && result!.outcome === "applied") {
      try {
        await effect.afterCommit(result!.detail);
      } catch {
        /* best-effort fan-out; the DB state and the outbox mirror already committed */
      }
    }
  }
  return { status: "committed", lastError: null, receipts: out };
}

class EffectFailed extends Error {
  constructor(public readonly result: EffectResult) {
    super("effect_failed");
  }
}

// ── compensate ────────────────────────────────────────────────────────────

export async function executeCompensation(input: ExecutorInput & { reason: string }): Promise<{
  receipts: ReceiptView[];
}> {
  const { db, transition, preview } = input;
  const applied: Receipt[] = await db
    .select()
    .from(learnerContinuityReceipts)
    .where(eq(learnerContinuityReceipts.transitionId, transition.id));
  const sorted = applied
    .filter((r) => !r.effectKey.includes(":compensate:"))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const existingComp = new Map(
    applied.filter((r) => r.effectKey.includes(":compensate:")).map((r) => [r.effectKey, r]),
  );
  const out: ReceiptView[] = [];
  const reason = `continuity_compensate:${transition.kind}`;

  const record = async (
    kind: string,
    targetKind: string,
    targetId: string,
    run: (tx: Db) => Promise<{ outcome: "compensated" | "not_compensable"; detail: Record<string, unknown>; after?: () => Promise<void> }>,
  ) => {
    const key = `${transition.id}:compensate:${kind}:${targetId}`;
    const existing = existingComp.get(key);
    if (existing) {
      out.push(view(existing, "skipped_already_applied"));
      return;
    }
    let after: (() => Promise<void>) | undefined;
    const row: Receipt = await withTenantContext(db, input.ctx.learner.tenantId, async (tx: Db) => {
      const r = await run(tx);
      after = r.after;
      return upsertReceipt(tx, transition.id, key, { kind, targetKind, targetId }, r.outcome, r.detail, undefined);
    });
    out.push(view(row));
    if (after) {
      try {
        await after();
      } catch {
        /* best-effort */
      }
    }
  };

  for (const r of sorted) {
    const detail = (r.detail ?? {}) as Record<string, unknown>;
    if (r.outcome !== "applied") {
      await record(r.effectKind, r.targetKind ?? "unknown", r.targetId ?? r.effectKey, async () => ({
        outcome: "not_compensable",
        detail: { reason: `original effect was ${r.outcome}; nothing to undo`, originalReceiptId: r.id },
      }));
      continue;
    }
    switch (r.effectKind) {
      case "record_link_created": {
        const linkId = String(detail.linkId ?? "");
        await record("record_link_ended", "learner_record_link", linkId, async (tx) => {
          if (!detail.createdByTransition) {
            return { outcome: "not_compensable", detail: { reason: "link existed before this transition; untouched", linkId } };
          }
          const e = await endLinkInTx(tx, linkId, transition.id);
          return { outcome: "compensated", detail: { linkId, ended: e.ended } };
        });
        break;
      }
      case "duplicate_linked": {
        const links = (detail.links as Array<{ linkId: string; createdByTransition: boolean }>) ?? [];
        for (const l of links) {
          await record("record_link_ended", "learner_record_link", l.linkId, async (tx) => {
            if (!l.createdByTransition) {
              return { outcome: "not_compensable", detail: { reason: "link existed before this transition; untouched", linkId: l.linkId } };
            }
            const e = await endLinkInTx(tx, l.linkId, transition.id);
            return { outcome: "compensated", detail: { linkId: l.linkId, ended: e.ended } };
          });
        }
        await record("duplicate_dismissed", "learner_duplicate_candidate", r.targetId ?? "", async (tx) => {
          const now = new Date();
          await tx
            .update(learnerDuplicateCandidates)
            .set({ status: "dismissed", resolutionReason: input.reason, resolvedAt: now, resolvedBy: input.actor.userId, updatedAt: now })
            .where(eq(learnerDuplicateCandidates.id, r.targetId ?? ""));
          return { outcome: "compensated", detail: { candidateId: r.targetId, merged: false } };
        });
        break;
      }
      case "access_grant_created": {
        const grantId = String(detail.grantId ?? "");
        await record("access_grant_revoked", "learner_access_grant", grantId, async (tx) => {
          if (!detail.createdByTransition) {
            return { outcome: "not_compensable", detail: { reason: "grant existed before this transition; untouched", grantId } };
          }
          const rv = await revokeGrantInTx(tx, grantId, input.actor.userId, reason);
          return {
            outcome: "compensated",
            detail: { grantId, revoked: rv.revoked },
            after: rv.revoked && rv.grant ? () => publishRevocation(grantId, rv.grant!, reason) : undefined,
          };
        });
        break;
      }
      case "record_link_ended": {
        const linkId = String(detail.linkId ?? "");
        await record("record_link_created", "learner_record_link", linkId, async (tx) => {
          if (!detail.ended) {
            return { outcome: "not_compensable", detail: { reason: "link was not ended by this transition", linkId } };
          }
          try {
            await tx
              .update(learnerRecordLinks)
              .set({ status: "active", endedAt: null, endedTransitionId: null, updatedAt: new Date() })
              .where(eq(learnerRecordLinks.id, linkId));
            return { outcome: "compensated", detail: { linkId, reactivated: true } };
          } catch (err) {
            return {
              outcome: "not_compensable",
              detail: { reason: `could not reactivate: ${err instanceof Error ? err.message : String(err)}`, linkId },
            };
          }
        });
        break;
      }
      case "access_grant_revoked":
      case "realtime_reauthorized":
        await record(r.effectKind, r.targetKind ?? "unknown", r.targetId ?? "", async () => ({
          outcome: "not_compensable",
          detail: { reason: "revocation already fanned out to realtime channels and the readiness mirror; re-grant through a new transition" },
        }));
        break;
      case "plan_assignment_transitioned":
        await record(r.effectKind, "learner", r.targetId ?? "", async () => ({
          outcome: "not_compensable",
          detail: { reason: "billing-svc provider transition is external; reverse it with a new payer_change" },
        }));
        break;
      case "manager_recovered": {
        await record("manager_recovered", "learner", r.targetId ?? "", async (tx) => {
          const previousParentId = String(detail.previousParentId ?? "");
          const previousSeat = detail.previousSeat as { id: string; status: string } | null;
          const newSeat = detail.newSeat as { id: string; created: boolean; previousStatus: string | null } | null;
          const now = new Date();
          const touched: Array<{ userId: string | null; tenantId: string }> = [];
          const seatOwner = { userId: learnerParents.userId, tenantId: learnerParents.tenantId };
          if (newSeat) {
            if (newSeat.created) {
              touched.push(
                ...(await tx
                  .update(learnerParents)
                  .set({ status: "REMOVED", isPrimary: false, revokedAt: now, updatedAt: now })
                  .where(eq(learnerParents.id, newSeat.id))
                  .returning(seatOwner)),
              );
            } else {
              touched.push(
                ...(await tx
                  .update(learnerParents)
                  .set({ isPrimary: false, status: newSeat.previousStatus ?? "ACCEPTED", source: "family_invitation", updatedAt: now })
                  .where(eq(learnerParents.id, newSeat.id))
                  .returning(seatOwner)),
              );
            }
          }
          if (previousSeat) {
            touched.push(
              ...(await tx
                .update(learnerParents)
                .set({ status: previousSeat.status, isPrimary: true, revokedAt: null, updatedAt: now })
                .where(eq(learnerParents.id, previousSeat.id))
                .returning(seatOwner)),
            );
          }
          await tx.update(learners).set({ parentId: previousParentId, updatedAt: now }).where(eq(learners.id, input.ctx.learner.id));
          for (const seat of touched) {
            await reconcileCoParentMembership(tx, { userId: seat.userId, tenantId: seat.tenantId });
          }
          return { outcome: "compensated", detail: { restoredParentId: previousParentId } };
        });
        break;
      }
      default:
        await record(r.effectKind, r.targetKind ?? "unknown", r.targetId ?? "", async () => ({
          outcome: "not_compensable",
          detail: { reason: "no compensation defined for this effect kind" },
        }));
    }
  }
  for (const ext of preview.irreversibleExternal ?? []) {
    await record("external_disclosure", "external", ext, async () => ({
      outcome: "not_compensable",
      detail: { reason: "already disclosed outside the platform (e-mailed invitation); cannot be recalled" },
    }));
  }
  return { receipts: out };
}
