/**
 * IEP lifecycle state machine (ADR 0010, Phase 2).
 *
 * The single authority for lifecycle moves: every state change anywhere in the
 * codebase goes through `transitionLifecycle()`, which
 *   1. validates the move against the central LEGAL_TRANSITIONS table,
 *   2. applies it with an optimistic-concurrency guard (the UPDATE is
 *      conditioned on the expected from-state, so two racing writers cannot
 *      both win),
 *   3. derives the legacy coarse `status` projection (never written elsewhere),
 *   4. appends an immutable iep_lifecycle_transitions row (tenant, learner,
 *      profile, version, actor, reason, evidence snapshot, correlation ids),
 *   5. publishes IEP_LIFECYCLE_TRANSITIONED on the event spine.
 *
 * Pure helpers (`canTransition`, `statusForLifecycle`) are exported for unit
 * tests and read-model rendering.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";

export const IEP_LIFECYCLE_STATES = [
  "evidence_collecting",
  "ready_for_generation",
  "generating",
  "generation_failed",
  "draft",
  "team_review",
  "changes_requested",
  "approval_pending",
  "signature_pending",
  "approved",
  "active",
  "amendment_proposed",
  "amendment_review",
  "superseded",
  "archived",
] as const;

export type IepLifecycleState = (typeof IEP_LIFECYCLE_STATES)[number];

export function isLifecycleState(v: string): v is IepLifecycleState {
  return (IEP_LIFECYCLE_STATES as readonly string[]).includes(v);
}

/**
 * Central legal-transition table. A move not listed here is rejected — there is
 * no bypass. `archived` is terminal; `superseded` may only be archived.
 */
export const LEGAL_TRANSITIONS: Record<IepLifecycleState, readonly IepLifecycleState[]> = {
  evidence_collecting: ["ready_for_generation", "archived"],
  ready_for_generation: ["generating", "evidence_collecting", "archived"],
  generating: ["draft", "generation_failed", "archived"],
  generation_failed: ["generating", "evidence_collecting", "archived"],
  draft: ["team_review", "evidence_collecting", "archived"],
  team_review: ["changes_requested", "approval_pending", "archived"],
  changes_requested: ["team_review", "evidence_collecting", "archived"],
  approval_pending: ["signature_pending", "changes_requested", "archived"],
  signature_pending: ["approved", "changes_requested", "archived"],
  approved: ["active", "changes_requested", "archived"],
  active: ["amendment_proposed", "superseded", "archived"],
  amendment_proposed: ["amendment_review", "active", "archived"],
  amendment_review: ["active", "amendment_proposed", "archived"],
  superseded: ["archived"],
  archived: [],
};

export function canTransition(from: IepLifecycleState, to: IepLifecycleState): boolean {
  return LEGAL_TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * Canonical mapping lifecycle → legacy coarse `status` (ADR 0010). The legacy
 * column stays readable for pre-lifecycle consumers but is always DERIVED.
 */
export function statusForLifecycle(state: IepLifecycleState): "draft" | "active" | "archived" {
  switch (state) {
    case "active":
    case "amendment_proposed":
    case "amendment_review":
      return "active";
    case "superseded":
    case "archived":
      return "archived";
    default:
      return "draft";
  }
}

/** System principals recorded as transition actors when no human drove the move. */
export const SYSTEM_PRINCIPALS = {
  readiness: "system:readiness-engine",
  orchestrator: "system:generation-orchestrator",
  recommender: "system:main-brain-recommender",
  saga: "system:apply-saga",
  expiry: "system:expiry-sweep",
} as const;

export interface TransitionContext {
  actorId: string;
  actorRole?: string;
  reason: string;
  versionId?: string;
  evidenceSnapshotId?: string;
  correlationId?: string;
  causationId?: string;
  sourceEvent?: string;
  metadata?: Record<string, unknown>;
}

export class IepLifecycleError extends Error {
  readonly code: "invalid_transition" | "profile_not_found" | "conflict";
  constructor(code: "invalid_transition" | "profile_not_found" | "conflict", message: string) {
    super(message);
    this.name = "IepLifecycleError";
    this.code = code;
  }
}

export interface TransitionResult {
  profileId: string;
  learnerId: string;
  from: IepLifecycleState;
  to: IepLifecycleState;
  transitionId: string;
}

/**
 * Perform a lifecycle transition. Throws IepLifecycleError on an illegal move,
 * a missing profile, or a concurrent conflicting transition. `expectedFrom`
 * (optional) makes the caller's precondition explicit — the transition fails
 * with `conflict` when the profile has moved since the caller read it.
 */
export async function transitionLifecycle(
  db: Db,
  tenantId: string,
  profileId: string,
  to: IepLifecycleState,
  ctx: TransitionContext,
  expectedFrom?: IepLifecycleState,
): Promise<TransitionResult> {
  const [profile] = await db
    .select()
    .from(s.iepProfiles)
    .where(and(eq(s.iepProfiles.tenantId, tenantId), eq(s.iepProfiles.id, profileId)));
  if (!profile) throw new IepLifecycleError("profile_not_found", `iep profile ${profileId} not found`);

  const from = (isLifecycleState(profile.lifecycleState) ? profile.lifecycleState : "draft") as IepLifecycleState;
  if (expectedFrom && from !== expectedFrom) {
    throw new IepLifecycleError("conflict", `expected ${expectedFrom} but profile is in ${from}`);
  }
  if (!canTransition(from, to)) {
    throw new IepLifecycleError("invalid_transition", `illegal IEP lifecycle transition ${from} → ${to}`);
  }

  // Optimistic concurrency: the UPDATE only wins if the state is still `from`.
  const updated = await db
    .update(s.iepProfiles)
    .set({ lifecycleState: to, status: statusForLifecycle(to), updatedAt: new Date() })
    .where(
      and(
        eq(s.iepProfiles.tenantId, tenantId),
        eq(s.iepProfiles.id, profileId),
        eq(s.iepProfiles.lifecycleState, from),
      ),
    )
    .returning({ id: s.iepProfiles.id });
  if (updated.length === 0) {
    throw new IepLifecycleError("conflict", `concurrent transition beat ${from} → ${to} for ${profileId}`);
  }

  const [transition] = await db
    .insert(s.iepLifecycleTransitions)
    .values({
      tenantId,
      learnerId: profile.learnerId,
      profileId,
      versionId: ctx.versionId ?? "",
      fromState: from,
      toState: to,
      actorId: ctx.actorId,
      actorRole: ctx.actorRole ?? "system",
      reason: ctx.reason,
      evidenceSnapshotId: ctx.evidenceSnapshotId ?? "",
      correlationId: ctx.correlationId ?? "",
      causationId: ctx.causationId ?? "",
      sourceEvent: ctx.sourceEvent ?? "",
      metadata: ctx.metadata ?? {},
    })
    .returning({ id: s.iepLifecycleTransitions.id });

  await publish(db, {
    type: EVENTS.IEP_LIFECYCLE_TRANSITIONED,
    tenantId,
    subjectId: profile.learnerId,
    source: "iep-lifecycle",
    payload: {
      profileId,
      learnerId: profile.learnerId,
      from,
      to,
      actorId: ctx.actorId,
      reason: ctx.reason,
      versionId: ctx.versionId ?? "",
      evidenceSnapshotId: ctx.evidenceSnapshotId ?? "",
      correlationId: ctx.correlationId ?? "",
      transitionId: transition.id,
    },
  });

  return { profileId, learnerId: profile.learnerId, from, to, transitionId: transition.id };
}

/** The profile's current lifecycle state (canonical read). */
export async function getLifecycleState(db: Db, tenantId: string, profileId: string): Promise<IepLifecycleState | null> {
  const [profile] = await db
    .select({ lifecycleState: s.iepProfiles.lifecycleState })
    .from(s.iepProfiles)
    .where(and(eq(s.iepProfiles.tenantId, tenantId), eq(s.iepProfiles.id, profileId)));
  if (!profile) return null;
  return isLifecycleState(profile.lifecycleState) ? profile.lifecycleState : "draft";
}

/** Transition history for the timeline surfaces (newest first). */
export async function listTransitions(db: Db, tenantId: string, profileId: string) {
  const rows = await db
    .select()
    .from(s.iepLifecycleTransitions)
    .where(and(eq(s.iepLifecycleTransitions.tenantId, tenantId), eq(s.iepLifecycleTransitions.profileId, profileId)));
  return rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}
