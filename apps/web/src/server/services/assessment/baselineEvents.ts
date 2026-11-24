/**
 * assessment.baseline.completed — the discovery-baseline → clone-readiness chain.
 *
 * When a learner FINALIZES their discovery ("baseline") quiz, that result is the last required piece of
 * pre-build evidence for the Brain Clone (services/brain/readiness.ts treats a complete learner baseline
 * as one of the gating inputs). This module:
 *
 *   • publishBaselineCompleted — emits the typed ASSESSMENT_BASELINE_COMPLETED signal on the spine,
 *     persisting it to event_log. Its production caller, the client-scored POST
 *     /api/learners/:id/baseline, is retired (410 BASELINE_ROUTE_RETIRED); the production producer is
 *     now assessment-svc's server-scored finalize (services/assessment-svc/src/services/
 *     baseline-completed-event.ts), which publishes the same payload on the spine subject
 *     aivo.events.assessment.baseline.completed in this spine's envelope through its transactional
 *     outbox. bridgeFromTransport hands it to the consumer below unchanged.
 *   • registerBaselineCompletedConsumer — a DURABLE, idempotent consumer ("assessment-baseline-readiness")
 *     that, on completion, (1) writes a FERPA audit entry and (2) advances the learner toward Brain-clone
 *     readiness by recording a unified decision trace (the real existing readiness/decision seam — see
 *     services/brain/admin.ts) and announcing a follow-on DECISION_TRACED event. It performs NO clone
 *     build itself (the human teach-gate owns that); it produces the clone-readiness *signal* the build
 *     pipeline and readiness surfaces consume. Side-effects are idempotent on (consumerId, eventId) via
 *     subscribeDurable, and additionally guarded against duplicate traces so a redelivery is a true no-op.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { subscribeDurable } from "../../events/durable";
import { buildCloneIfReady } from "../brain/cloneEvents";
import { fetchLatestRevisionReviewStatus } from "../brain/profileRevision";
import { EVENTS, type AssessmentBaselineCompletedPayload, type AivoEvent } from "../../events/types";

/** Source tag for traces/audits produced by this chain (used for the idempotency guard). */
const READINESS_SUBJECT = "Brain Clone Readiness";
const CONSUMER_ID = "assessment-baseline-readiness";

/**
 * @deprecated RETIRED (ADR 0009 §4): baseline accuracy is a PLACEMENT signal,
 * never a "functioning level" — the old mapping graded children into
 * ADVANCED/STANDARD/SUPPORTED from a quiz percentage, and "ADVANCED" doesn't
 * even exist in the functioning_level enum (the mismatch corrupted every
 * downstream consumer that treats unknown values as high-support). The
 * learner's access-compat level lives on the learner row (populated by the
 * parent access intake); placements live in the adaptive profile. This shim
 * keeps old callers compiling and always returns the neutral default.
 */
export function functioningLevelFromBaseline(_score: number, _total: number): string {
  return "STANDARD";
}

/**
 * The honest replacement: the learner row's access-compat functioning level
 * (communication/access proxy — never derived from scores). Falls back to
 * STANDARD when the learner row is missing.
 */
export async function accessCompatLevelForLearner(db: Db, tenantId: string, learnerId: string): Promise<string> {
  const [row] = await db
    .select({ functioningLevel: s.learners.functioningLevel })
    .from(s.learners)
    .where(and(eq(s.learners.tenantId, tenantId), eq(s.learners.id, learnerId)));
  return row?.functioningLevel ?? "STANDARD";
}

export interface PublishBaselineCompletedInput {
  tenantId: string;
  learnerId: string;
  baselineId: string;
  score: number;
  total: number;
  domainScores: Record<string, number>;
  functioningLevel: string;
}

/**
 * Publish ASSESSMENT_BASELINE_COMPLETED. Persists to event_log and fans out to the durable consumer.
 * Returns the built event (with its event_log id) so callers can correlate.
 */
export async function publishBaselineCompleted(
  db: Db,
  input: PublishBaselineCompletedInput,
): Promise<AivoEvent<AssessmentBaselineCompletedPayload>> {
  const payload: AssessmentBaselineCompletedPayload = {
    learnerId: input.learnerId,
    baselineId: input.baselineId,
    score: input.score,
    total: input.total,
    domainScores: input.domainScores,
    functioningLevel: input.functioningLevel,
  };
  const event = await publish(db, {
    type: EVENTS.ASSESSMENT_BASELINE_COMPLETED,
    tenantId: input.tenantId,
    subjectId: input.learnerId,
    source: "assessment",
    payload: payload as unknown as Record<string, unknown>,
  });
  return event as unknown as AivoEvent<AssessmentBaselineCompletedPayload>;
}

/**
 * Has this baseline-completion already been turned into a readiness decision trace? Keyed by the
 * source event id so a redelivery that somehow bypassed the durable offset still cannot double-write.
 */
async function readinessTraceExists(db: Db, tenantId: string, learnerId: string, eventId: string): Promise<boolean> {
  const rows = await db
    .select({ ids: s.decisionTraces.sourceEventIds })
    .from(s.decisionTraces)
    .where(
      and(
        eq(s.decisionTraces.tenantId, tenantId),
        eq(s.decisionTraces.learnerId, learnerId),
        eq(s.decisionTraces.subject, READINESS_SUBJECT),
      ),
    );
  return rows.some((r) => (r.ids ?? []).includes(eventId));
}

/**
 * The real side-effect: audit the completion (FERPA) and advance the learner toward Brain-clone
 * readiness by recording a unified decision trace + emitting a DECISION_TRACED follow-on event.
 * Idempotent: a duplicate (consumerId, eventId) is short-circuited by the durable wrapper, and this
 * extra trace guard makes a stray redelivery a no-op even off the durable path.
 */
export async function advanceBaselineReadiness(db: Db, event: AivoEvent): Promise<void> {
  const p = event.payload as unknown as AssessmentBaselineCompletedPayload;
  const learnerId = p.learnerId || event.subjectId;

  if (await readinessTraceExists(db, event.tenantId, learnerId, event.id)) return;

  // FERPA: every child-record action is audited.
  await appendAudit(db, {
    tenantId: event.tenantId,
    actorId: "assessment-baseline-readiness",
    actorRole: "system",
    action: "baseline_completed",
    resource: `assessment/baseline/${p.baselineId}`,
    subjectId: learnerId,
    outcome: "OK",
    details: {
      baselineId: p.baselineId,
      score: p.score,
      total: p.total,
      functioningLevel: p.functioningLevel,
      domains: Object.keys(p.domainScores ?? {}).length,
    },
  });

  // Domain downstream: the clone-readiness signal. A complete learner baseline is the gating input
  // the Brain-Clone readiness report (services/brain/readiness.ts) waits on; record that as a unified
  // decision trace so the readiness/decision-trace surfaces can show *why* the clone became build-ready.
  const pct = p.total > 0 ? Math.round((p.score / p.total) * 100) : 0;
  await db.insert(s.decisionTraces).values({
    tenantId: event.tenantId,
    learnerId,
    subject: READINESS_SUBJECT,
    decision: `Discovery baseline complete → clone build-readiness signal raised (${p.functioningLevel})`,
    signal: {
      stage: "signal",
      title: "Discovery baseline completed",
      detail: `${p.score}/${p.total} (${pct}%)`,
      kind: "signal",
    },
    profile: {
      stage: "profile",
      title: "Functioning level",
      detail: p.functioningLevel,
      kind: "profile",
    },
    rule: { name: "baseline_required_for_clone", threshold: "complete", confidence: 1 },
    action: {
      stage: "action",
      title: "Clone readiness advanced",
      detail: "Learner baseline input satisfied",
      kind: "action",
    },
    outcome: { status: "ready_to_build", appliedAt: new Date().toISOString() },
    confidence: 1,
    sourceEventIds: [event.id],
    flagged: false,
    overridden: false,
  });

  // Announce the follow-on so downstream engines (clone build pipeline / analytics) react on the spine.
  await publish(db, {
    type: EVENTS.DECISION_TRACED,
    tenantId: event.tenantId,
    subjectId: learnerId,
    source: "assessment",
    payload: {
      learnerId,
      subject: READINESS_SUBJECT,
      reason: "baseline_completed",
      baselineId: p.baselineId,
      functioningLevel: p.functioningLevel,
    },
  });

  // Production trigger for the brain.cloned chain: now the baseline (a gating input) is complete,
  // instantiate the learner's Brain Clone IF they have active COPPA consent and no clone yet. This
  // is the real onboarding moment baseline → clone; buildCloneIfReady is idempotent (no double-build)
  // and consent-gated, so this is safe to re-run on redelivery and a no-op when preconditions miss.
  await buildCloneIfReady(db, {
    tenantId: event.tenantId,
    learnerId,
    functioningLevel: p.functioningLevel,
    source: "baseline-readiness",
    sourceBaselineId: p.baselineId || null,
  });
}

/**
 * The CONSENT-side half of the baseline → consent → clone ordering seam.
 *
 * In the real onboarding order the discovery baseline completes BEFORE COPPA
 * consent exists (consent is granted at brain-review), so the baseline-time
 * `buildCloneIfReady` call above always hit the consent gate and returned null
 * — the clone build was a permanent no-op. This re-runs the same gate at the
 * moment consent arrives: if the learner already has a completed baseline,
 * build the clone now (idempotent + still consent-gated inside
 * buildCloneIfReady). If the baseline is NOT complete yet, do nothing — the
 * baseline-completion consumer will build it when the baseline lands, and by
 * then the consent precondition holds.
 *
 * Called from compliance/consent.ts#recordConsent (best-effort — a build
 * failure never fails the consent grant). Returns the created clone or null.
 */
export async function buildCloneForConsentedLearner(
  db: Db,
  input: { tenantId: string; learnerId: string; source?: string },
): Promise<Awaited<ReturnType<typeof buildCloneIfReady>>> {
  const [baseline] = await db
    .select({
      id: s.learnerBaselines.id,
      score: s.learnerBaselines.score,
      total: s.learnerBaselines.total,
    })
    .from(s.learnerBaselines)
    .where(
      and(
        eq(s.learnerBaselines.tenantId, input.tenantId),
        eq(s.learnerBaselines.learnerId, input.learnerId),
      ),
    );

  // Baseline completeness has TWO legitimate sources, one per topology (the
  // same seam readiness.ts already closes): the web-local learner_baselines
  // row (self-contained topology), and the canonical adaptive-profile
  // revision in assessment-svc (microservices topology — the adaptive
  // finalize writes ONLY the canonical stores). Without the canonical check,
  // every adaptive-baseline learner reached brain-review with no clone
  // buildable: consent recorded, then approveBrainClone refused with
  // brain_clone_not_built — the parent-facing "We couldn't create the
  // Virtual Brain" dead end. Any revision status counts as completion
  // evidence: the revision only exists because a finalize ran; its REVIEW
  // status governs which contents the clone may consume (buildCloneIfReady
  // consumes approved revisions only), not whether the baseline happened.
  if (!baseline) {
    const canonicalStatus = await fetchLatestRevisionReviewStatus(input.learnerId);
    if (!canonicalStatus) return null; // no baseline anywhere — the completion consumer builds later
    return buildCloneIfReady(db, {
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      functioningLevel: await accessCompatLevelForLearner(db, input.tenantId, input.learnerId),
      source: input.source ?? "consent-granted",
      // The canonical session id lives in assessment-svc; the clone's
      // provenance to it is the profile-revision pin buildCloneIfReady
      // records — never a fabricated local baseline id.
      sourceBaselineId: null,
    });
  }

  return buildCloneIfReady(db, {
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    // Access-compat level from the learner row — never from the quiz score.
    functioningLevel: await accessCompatLevelForLearner(db, input.tenantId, input.learnerId),
    source: input.source ?? "consent-granted",
    sourceBaselineId: baseline.id,
  });
}

let registered = false;
/**
 * Wire the baseline-completion → clone-readiness subscriber. Durable + idempotent: a redelivered or
 * replayed ASSESSMENT_BASELINE_COMPLETED never double-audits or double-traces, and a transient failure
 * is retried then dead-lettered rather than silently lost. Idempotent registration; called from bootstrap.
 */
export function registerBaselineCompletedConsumer(): void {
  if (registered) return;
  registered = true;
  subscribeDurable(EVENTS.ASSESSMENT_BASELINE_COMPLETED, CONSUMER_ID, async (db, event) => {
    await advanceBaselineReadiness(db, event);
  });
}

/** Test-only: allow re-registration in an isolated test process. */
export function _resetBaselineConsumerForTests(): void {
  registered = false;
}
