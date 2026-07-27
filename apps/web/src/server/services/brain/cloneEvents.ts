/**
 * brain.cloned chain — the INITIAL instantiation of a per-learner Brain Clone (pre parent-review).
 *
 * This is the clone-CREATION seam, distinct from the review-gate moves in clone.ts (regenerate /
 * approve only UPDATE an existing brain_states row). When discovery has produced enough evidence a
 * fresh Brain Clone is instantiated: a brain_states row is inserted (status pending_parent_review —
 * it may NOT teach yet), an append-only `initial_clone` snapshot is written, the action is audited
 * (FERPA), and `brain.cloned` is announced on the spine. Downstream engines react via the durable
 * consumer below — never by polling.
 *
 *   • createBrainClone        — the real instantiation flow (insert + initial snapshot + audit +
 *                               publishBrainCloned). The publisher seam.
 *   • publishBrainCloned      — typed publish() of EVENTS.BRAIN_CLONED / BrainClonedPayload.
 *   • registerBrainClonedConsumer — durable, idempotent subscriber ("brain-cloned-initializer") that
 *                               seeds the downstream the new clone needs: a FERPA audit entry AND a
 *                               unified decision-trace recording the instantiation (the data behind
 *                               StandardsProgress's trace tab), then announces a follow-on
 *                               DECISION_TRACED event. Exactly-once via event_consumer_offsets.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { subscribeDurable } from "../../events/durable";
import { EVENTS, type BrainClonedPayload } from "../../events/types";
import { cloneFieldsFromRevision, fetchApprovedProfileRevision } from "./profileRevision";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";

/** Stable trace id for a learner's initial-clone decision trace — keeps the seed idempotent. */
export function initialCloneTraceId(learnerId: string): string {
  return `initial-clone:${learnerId}`;
}

export interface CreateBrainCloneInput {
  tenantId: string;
  learnerId: string;
  functioningLevel?: string;
  masteryLevels?: Record<string, number>;
  accommodations?: unknown[];
  activeTutors?: string[];
  sensoryProfile?: Record<string, unknown>;
  /** Who/what triggered the build (for the audit + event source). */
  source?: string;
  actorId?: string;
  actorRole?: string;
  // ── Provenance (nullable, additive) — recorded on the brain_states row.
  /** learner_baselines id the profile was derived from (discovery quiz). */
  sourceBaselineId?: string | null;
  /** learner_assessments ids (submitted multi-rater instrument rows). */
  sourceAssessmentIds?: string[] | null;
  /** 0..1 evidence coverage at build time (see resolveCloneProvenance). */
  confidence?: number | null;
  // ── ADR 0009 §6 — the approved profile revision this clone consumed.
  learningProfileRevisionId?: string | null;
  learningProfileVersion?: number | null;
  bundleSnapshotId?: string | null;
}

export interface BrainCloneCreated {
  brainStateId: string;
  snapshotId: string;
  version: number;
  functioningLevel: string;
  approvalStatus: string;
}

export interface BuildCloneIfReadyInput {
  tenantId: string;
  learnerId: string;
  functioningLevel?: string;
  masteryLevels?: Record<string, number>;
  source?: string;
  /** learner_baselines id the trigger derived from (provenance; optional). */
  sourceBaselineId?: string | null;
}

/**
 * Provenance for a clone build: the submitted learner_assessments ids for the
 * learner. Deterministic and re-derivable; never fabricated.
 *
 * NOTE (ADR 0009 §2): the old `(baseline present + any assessment)/2`
 * coverage score is RETIRED — a binary presence average is not confidence.
 * Confidence now comes from the approved profile revision's per-domain
 * evidence sufficiency (profileRevision.ts#cloneFieldsFromRevision) and is
 * null when no revision exists — unknown, not fabricated.
 */
async function resolveCloneProvenance(
  db: Db,
  input: { tenantId: string; learnerId: string },
): Promise<{ sourceAssessmentIds: string[] }> {
  const rows = await db
    .select({ id: s.learnerAssessments.id })
    .from(s.learnerAssessments)
    .where(
      and(
        eq(s.learnerAssessments.tenantId, input.tenantId),
        eq(s.learnerAssessments.learnerId, input.learnerId),
        eq(s.learnerAssessments.submitted, true),
      ),
    );
  return { sourceAssessmentIds: rows.map((r) => r.id) };
}

/**
 * The PRODUCTION trigger for clone instantiation. Called from BOTH ends of the ordering seam —
 * (1) the discovery-baseline completion flow (services/assessment/baselineEvents.ts) and
 * (2) the COPPA consent grant (compliance/consent.ts → baselineEvents.buildCloneForConsentedLearner),
 * because in the real onboarding order the baseline completes BEFORE consent exists (consent is
 * granted at brain-review). Re-running the same gate at whichever moment arrives last guarantees the
 * build eventually happens for every consented learner with a completed baseline. It is the only
 * production path into createBrainClone, and it instantiates AT MOST one clone per learner, gated by
 * two hard preconditions:
 *
 *   1. No brain_states row exists yet for the learner (idempotent — a redelivered baseline event, a
 *      re-submitted baseline, or a clone already built by another path never double-builds).
 *   2. An ACTIVE COPPA consent exists for the learner (db/schema/compliance.ts#consents). Per repo
 *      policy "no child-facing AI may run without an active consent" — so we never instantiate a
 *      Brain for a child before a guardian has consented. (The clone is still born
 *      pending_parent_review and cannot teach until separately approved.)
 *
 * Returns the created clone, or null when a precondition is not met (the common, non-error case).
 */
export async function buildCloneIfReady(db: Db, input: BuildCloneIfReadyInput): Promise<BrainCloneCreated | null> {
  const [existing] = await db
    .select({ id: s.brainStates.id })
    .from(s.brainStates)
    .where(and(eq(s.brainStates.tenantId, input.tenantId), eq(s.brainStates.learnerId, input.learnerId)));
  if (existing) return null; // already has a Brain — never double-build

  const [consent] = await db
    .select({ id: s.consents.id })
    .from(s.consents)
    .where(
      and(
        eq(s.consents.tenantId, input.tenantId),
        eq(s.consents.learnerId, input.learnerId),
        eq(s.consents.status, "active"),
      ),
    );
  if (!consent) return null; // COPPA gate: no active consent → do not instantiate a child's Brain

  const provenance = await resolveCloneProvenance(db, input);

  // ADR 0009 §6 — the PRIMARY clone input is the approved profile revision:
  // synthesized contents (access profile, required accommodations, regulation
  // supports) with field-level provenance. Falls back to legacy local inputs
  // when assessment-svc is unconfigured or no revision is approved yet.
  const revision = await fetchApprovedProfileRevision(input.learnerId);
  const revisionFields = revision ? cloneFieldsFromRevision(revision) : null;

  return createBrainClone(db, {
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    functioningLevel: input.functioningLevel,
    masteryLevels: input.masteryLevels,
    accommodations: revisionFields?.accommodations,
    sensoryProfile: revisionFields?.sensoryProfile,
    source: input.source ?? "baseline-readiness",
    sourceBaselineId: input.sourceBaselineId ?? null,
    sourceAssessmentIds: provenance.sourceAssessmentIds,
    confidence: revisionFields?.confidence ?? null,
    learningProfileRevisionId: revisionFields?.learningProfileRevisionId ?? null,
    learningProfileVersion: revisionFields?.learningProfileVersion ?? null,
    bundleSnapshotId: revisionFields?.bundleSnapshotId ?? null,
  });
}

/**
 * Instantiate a per-learner Brain Clone (pre parent-review). Inserts the durable brain_states row,
 * writes the append-only `initial_clone` snapshot, audits the instantiation (FERPA), and publishes
 * EVENTS.BRAIN_CLONED so downstream engines (learning-path seeding, decision traces) can react.
 *
 * The clone is born in `pending_parent_review`: the teach gate is CLOSED until a human approves it
 * (clone.ts#approveBrainClone). This function never makes a clone teach-ready.
 */
export async function createBrainClone(db: Db, input: CreateBrainCloneInput): Promise<BrainCloneCreated> {
  const functioningLevel = input.functioningLevel ?? "STANDARD";
  const approvalStatus = "pending_parent_review"; // pre-review: gate closed until parent approves

  const [state] = await db
    .insert(s.brainStates)
    .values({
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      version: 1,
      functioningLevel,
      masteryLevels: input.masteryLevels ?? {},
      accommodations: input.accommodations ?? [],
      activeTutors: input.activeTutors ?? [],
      sensoryProfile: input.sensoryProfile ?? {},
      approvalStatus,
      // Provenance (nullable): which evidence this clone was derived from.
      sourceBaselineId: input.sourceBaselineId ?? null,
      sourceAssessmentIds: input.sourceAssessmentIds ?? null,
      confidence: input.confidence ?? null,
      // ADR 0009 §6 — pin the approved profile revision the clone consumed.
      learningProfileRevisionId: input.learningProfileRevisionId ?? null,
      learningProfileVersion: input.learningProfileVersion ?? null,
      bundleSnapshotId: input.bundleSnapshotId ?? null,
    })
    .returning();

  const [snapshot] = await db
    .insert(s.brainStateSnapshots)
    .values({
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      trigger: "initial_clone",
      snapshot: { ...state },
    })
    .returning();

  await appendAudit(db, {
    tenantId: input.tenantId,
    actorId: input.actorId ?? "brain-builder",
    actorRole: input.actorRole ?? "system",
    action: "create_brain_clone",
    resource: `brain/${input.learnerId}`,
    subjectId: input.learnerId,
    details: { brainStateId: state.id, snapshotId: snapshot.id, functioningLevel, approvalStatus },
  });

  await publishBrainCloned(db, {
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    brainStateId: state.id,
    snapshotId: snapshot.id,
    version: state.version,
    functioningLevel,
    approvalStatus,
    source: input.source ?? "brain",
  });

  return { brainStateId: state.id, snapshotId: snapshot.id, version: state.version, functioningLevel, approvalStatus };
}

export interface PublishBrainClonedInput {
  tenantId: string;
  learnerId: string;
  brainStateId: string;
  snapshotId: string;
  version: number;
  functioningLevel: string;
  approvalStatus: string;
  source?: string;
}

/** Announce EVENTS.BRAIN_CLONED with the typed payload. Persists to event_log + fans out. */
export async function publishBrainCloned(db: Db, input: PublishBrainClonedInput) {
  const payload: BrainClonedPayload = {
    learnerId: input.learnerId,
    brainStateId: input.brainStateId,
    snapshotId: input.snapshotId,
    version: input.version,
    functioningLevel: input.functioningLevel,
    approvalStatus: input.approvalStatus,
  };
  return publish<BrainClonedPayload & Record<string, unknown>>(db, {
    type: EVENTS.BRAIN_CLONED,
    tenantId: input.tenantId,
    subjectId: input.learnerId,
    source: input.source ?? "brain",
    payload: payload as BrainClonedPayload & Record<string, unknown>,
  });
}

/**
 * Seed the downstream a freshly-instantiated clone needs: an initial unified decision-trace that
 * records the instantiation as a {signal, profile, rule, action, outcome} decision (the row behind
 * StandardsProgress's trace tab). Idempotent on a stable trace id so a redelivery does not duplicate
 * it — belt-and-suspenders alongside the durable consumer offset.
 */
async function seedInitialDecisionTrace(db: Db, event: { tenantId: string; id: string }, p: BrainClonedPayload): Promise<string | null> {
  const traceId = initialCloneTraceId(p.learnerId);
  const [existing] = await db
    .select({ id: s.decisionTraces.id })
    .from(s.decisionTraces)
    .where(and(eq(s.decisionTraces.tenantId, event.tenantId), eq(s.decisionTraces.learnerId, p.learnerId), eq(s.decisionTraces.decision, `instantiate brain clone (${traceId})`)));
  if (existing) return null; // already seeded — no duplicate downstream

  await db.insert(s.decisionTraces).values({
    tenantId: event.tenantId,
    learnerId: p.learnerId,
    subject: "",
    decision: `instantiate brain clone (${traceId})`,
    signal: { stage: "signal", title: "Discovery evidence complete", detail: `functioning level ${p.functioningLevel}`, kind: "signal" },
    profile: { stage: "profile", title: "New learner clone", detail: `brain_state ${p.brainStateId} v${p.version}`, kind: "profile" },
    rule: { name: "clone_instantiation_gate", threshold: "pending_parent_review", confidence: 1 },
    action: { stage: "action", title: "Clone instantiated", detail: `snapshot ${p.snapshotId}`, kind: "action" },
    outcome: { status: p.approvalStatus, appliedAt: new Date().toISOString() },
    confidence: 1,
    sourceEventIds: [event.id],
    flagged: false,
    overridden: false,
  });
  return traceId;
}

let registered = false;
/**
 * Wire the brain.cloned → initializer subscriber. Durable + idempotent: a redelivered or replayed
 * BRAIN_CLONED must NOT re-audit and must NOT duplicate the downstream decision trace / follow-on
 * event — the event_consumer_offsets dedup makes the whole side-effect exactly-once, and the trace
 * seed is itself idempotent. Idempotent registration; called from bootstrap.
 */
export function registerBrainClonedConsumer(): void {
  if (registered) return;
  registered = true;
  _wireBrainClonedConsumer();
}

/** Test-only: clear the registration guard so a fresh subscriber can be wired after _resetSubscribers. */
export function _resetBrainClonedConsumer(): void {
  registered = false;
}

function _wireBrainClonedConsumer(): void {
  subscribeDurable(EVENTS.BRAIN_CLONED, "brain-cloned-initializer", async (db, event) => {
    const p = event.payload as unknown as BrainClonedPayload;

    // 1) FERPA audit of the instantiation (child-record action).
    await appendAudit(db, {
      tenantId: event.tenantId,
      actorId: "brain-cloned-initializer",
      actorRole: "system",
      action: "initialize_brain_clone",
      resource: `brain/${p.learnerId}`,
      subjectId: p.learnerId,
      outcome: "OK",
      details: {
        brainStateId: p.brainStateId,
        snapshotId: p.snapshotId,
        version: p.version,
        functioningLevel: p.functioningLevel,
        approvalStatus: p.approvalStatus,
      },
    });

    // 2) Genuine domain downstream: seed the initial decision trace, then announce DECISION_TRACED.
    const traceId = await seedInitialDecisionTrace(db, event, p);
    if (traceId) {
      await publish(db, {
        type: EVENTS.DECISION_TRACED,
        tenantId: event.tenantId,
        subjectId: p.learnerId,
        source: "brain-cloned-initializer",
        payload: { learnerId: p.learnerId, traceId, subject: "" },
      });
    }
  });
}

/** Outcome of a parent-initiated build attempt (AIVO-P1-12). */
export interface InitiateBuildResult {
  outcome: "built" | "already_built" | "blocked";
  /** Which prerequisite is missing when blocked (plain-language, UI-ready). */
  blockers?: string[];
}

/**
 * Parent-initiated Brain Clone build (AIVO-P1-12 — the missing recovery path).
 *
 * The watch UI's "everything needed is ready" state used to say the build was
 * "starting shortly" while NOTHING initiated it: buildCloneIfReady runs only on
 * the baseline-completed event and the consent grant, so a learner whose
 * triggers had already fired-and-missed (crash between consent and build, or a
 * baseline finalized in the canonical stores that the web event spine never
 * saw) had no in-product way to start the build — and since approval now
 * refuses to fabricate a clone, they were stuck at an honest dead end.
 *
 * This is the SAME gated build, human-initiated: every precondition
 * buildCloneIfReady enforces (no existing clone, active COPPA consent) still
 * holds — a parent clicking "build" cannot bypass a gate, only re-run the
 * trigger. Baseline evidence is accepted from either topology: the web-local
 * learner_baselines row, or the canonical approved profile revision.
 */
export async function initiateBrainCloneBuild(
  db: Db,
  actor: Actor,
  learnerId: string,
): Promise<InitiateBuildResult> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const tenantId = actor.tenantId;

  const audit = async (outcome: string) =>
    appendAudit(db, {
      tenantId,
      actorId: actor.id,
      actorRole: actor.role,
      action: "initiate_brain_clone_build",
      resource: `brain/${learnerId}`,
      subjectId: learnerId,
      details: { outcome },
    });

  const [existing] = await db
    .select({ id: s.brainStates.id })
    .from(s.brainStates)
    .where(and(eq(s.brainStates.tenantId, tenantId), eq(s.brainStates.learnerId, learnerId)));
  if (existing) {
    await audit("already_built");
    return { outcome: "already_built" };
  }

  // Baseline evidence from either topology (mirrors readiness.ts).
  const [baseline] = await db
    .select({ id: s.learnerBaselines.id })
    .from(s.learnerBaselines)
    .where(and(eq(s.learnerBaselines.tenantId, tenantId), eq(s.learnerBaselines.learnerId, learnerId)))
    .limit(1);
  const canonicalRevision = baseline ? null : await fetchApprovedProfileRevision(learnerId);
  if (!baseline && !canonicalRevision) {
    await audit("blocked_no_baseline");
    return {
      outcome: "blocked",
      blockers: ["The learner's baseline discovery has not been completed yet."],
    };
  }

  // Access-compat level from the learner row — never from any score.
  const [learnerRow] = await db
    .select({ functioningLevel: s.learners.functioningLevel })
    .from(s.learners)
    .where(and(eq(s.learners.tenantId, tenantId), eq(s.learners.id, learnerId)));

  const created = await buildCloneIfReady(db, {
    tenantId,
    learnerId,
    functioningLevel: learnerRow?.functioningLevel ?? "STANDARD",
    source: "parent-initiated",
    sourceBaselineId: baseline?.id ?? null,
  });
  if (created) {
    await audit("built");
    return { outcome: "built" };
  }

  // buildCloneIfReady declined: its only remaining precondition is consent
  // (the no-existing-clone gate was checked above; a race means already_built).
  const [raceRow] = await db
    .select({ id: s.brainStates.id })
    .from(s.brainStates)
    .where(and(eq(s.brainStates.tenantId, tenantId), eq(s.brainStates.learnerId, learnerId)));
  if (raceRow) {
    await audit("already_built");
    return { outcome: "already_built" };
  }
  await audit("blocked_no_consent");
  return {
    outcome: "blocked",
    blockers: ["A guardian consent is required before a Learning Brain can be created."],
  };
}
