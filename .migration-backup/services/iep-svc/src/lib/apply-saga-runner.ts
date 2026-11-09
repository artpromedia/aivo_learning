/**
 * Shared apply-saga runner core — extracted from `routes/recommendations.ts`
 * so the SAME chain-resolution/start/resume logic backs three call sites:
 * the recommendation-decision route, the manual `/sagas/:id/resume` route,
 * and the wave-3 saga RE-TRIGGER (`retriggerPlanSagas`) wired into the
 * consent/signature/notice mutation paths.
 *
 * Re-trigger design (wave-3, item 2): rather than an event-consumer
 * pipeline, re-evaluation runs INLINE, in the same request, right after the
 * chain-blocking write commits (consent decided, signature captured, notice
 * issued) — the simpler, consistent-with-wave-2 approach the task calls
 * for. It is best-effort: callers swallow its errors (a stuck saga is
 * still reachable via the existing manual resume route) so a re-trigger
 * failure never fails the mutation that triggered it.
 */
import { and, desc, eq } from "drizzle-orm";
import {
  spedApplySagas,
  spedConsents,
  spedIepPlans,
  spedIepVersions,
  spedMeetings,
  spedNotices,
  spedPriorWrittenNotices,
  spedRecommendationDecisions,
  spedRecommendations,
  spedSignatures,
  spedTeamMemberships,
  type Database,
  type SpedApplySagaRow,
  type SpedIepPlanRow,
  type SpedRecommendationDecisionRow,
  type SpedRecommendationRow,
} from "@aivo/db";
import { validateRecommendation } from "@aivo/iep-contracts/schema";
import type { IepPatch, IepRecommendation, RecommendationMateriality } from "@aivo/iep-contracts";
import { runApplySaga, type SagaRecord } from "../domain/apply-saga.js";
import { buildApplySagaExecutors } from "./apply-saga-executors.js";
import type { AmendmentDbLike } from "./amendment.js";
import { computeRequiredChain, isChainComplete, type ChainSatisfactionContext } from "../domain/recommendations.js";
import { isBindingStale, resolveConsentBindings, type ConsentBindingDb } from "./consent-binding.js";

/** Shape a `sped_recommendations` row into the contracts type the pure validator checks. */
export function toContractRecommendation(row: SpedRecommendationRow): IepRecommendation {
  return {
    ...row,
    origin: row.origin as IepRecommendation["origin"],
    materiality: row.materiality as RecommendationMateriality,
    reasonCodes: row.reasonCodes as IepRecommendation["reasonCodes"],
    evidence: row.evidence as IepRecommendation["evidence"],
    requiredChain: row.requiredChain as IepRecommendation["requiredChain"],
    patches: row.patches as unknown[],
    state: row.state as IepRecommendation["state"],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  } as unknown as IepRecommendation;
}

/**
 * Resolve the required-chain satisfaction context for one recommendation.
 * Every prerequisite binds to the EXACT recommendation (F11, following the
 * wave-3 notices precedent):
 *   - `parentNotified` (minor chain): an ISSUED `sped_notices` row whose
 *     `linkedRecommendationId` equals this recommendation's id;
 *   - `meetingHeldOrWrittenAgreement`: a HELD amendment meeting carrying
 *     `linkedRecommendationId` = this recommendation;
 *   - `parentConsentGranted`: a GRANTED amendment consent carrying
 *     `linkedRecommendationId` = this recommendation AND `versionId` = its
 *     base version — the exact content the family was told about.
 * Prior unrelated plan-level paperwork can never authorize a new amendment;
 * staff approval alone never satisfies a family-facing step.
 *
 * `lockConsent` (C07, apply time): read the consent row `FOR SHARE` so the
 * verdict is computed under a lock INSIDE the apply transaction — a revoke
 * or re-decision (which takes the row `FOR UPDATE`) then serializes with
 * the apply instead of slipping in between the chain check and the write.
 * Only meaningful when `db` is the apply transaction's handle.
 */
export async function resolveChainContext(
  db: ConsentBindingDb,
  recommendation: SpedRecommendationRow,
  staffApproved: boolean,
  resultingVersionId?: string | null,
  opts: { lockConsent?: boolean } = {},
): Promise<ChainSatisfactionContext> {
  const [heldMeeting] = await db
    .select({ id: spedMeetings.id })
    .from(spedMeetings)
    .where(
      and(
        eq(spedMeetings.planId, recommendation.planId),
        eq(spedMeetings.meetingType, "amendment"),
        eq(spedMeetings.status, "held"),
        // Bound to THIS recommendation — a meeting held years ago for a
        // different change no longer satisfies the step (F11).
        eq(spedMeetings.linkedRecommendationId, recommendation.id),
      ),
    )
    .limit(1);

  const pwnRows = await db.select().from(spedPriorWrittenNotices).where(eq(spedPriorWrittenNotices.linkedRecommendationId, recommendation.id));
  let pwnIssued = false;
  for (const pwn of pwnRows) {
    const [notice] = await db.select({ deliveryState: spedNotices.deliveryState }).from(spedNotices).where(eq(spedNotices.id, pwn.noticeId));
    if (notice && notice.deliveryState !== "draft") {
      pwnIssued = true;
      break;
    }
  }

  const consentQuery = db
    .select()
    .from(spedConsents)
    .where(
      and(
        // The consent must be THIS learner's in THIS tenant — the plan id
        // alone is never the proof (C07: a legacy row of another learner
        // carrying this plan's id, storable while the 0285 constraints are
        // still NOT VALID on a dirty table, must not satisfy the step).
        eq(spedConsents.tenantId, recommendation.tenantId),
        eq(spedConsents.learnerId, recommendation.learnerId),
        eq(spedConsents.planId, recommendation.planId),
        eq(spedConsents.kind, "amendment"),
        // Bound to THIS recommendation and to the EXACT base version the
        // family was told about — consent granted for a previous amendment's
        // consent_text can never authorize a new, different change (F11).
        eq(spedConsents.linkedRecommendationId, recommendation.id),
        eq(spedConsents.versionId, recommendation.baseVersionId),
      ),
    )
    .orderBy(desc(spedConsents.requestedAt))
    .limit(1);
  const [consent] = opts.lockConsent ? await consentQuery.for("share") : await consentQuery;
  // Re-verification through the SAME canonical resolver the request and
  // decision routes use: the stored plan/version must resolve inside the
  // consent's own tenant + learner (+ plan), and — until the change is
  // applied — the bound base must still be the plan's current record with
  // the content the family was asked about. This verdict decides whether
  // the saga may start at all AND (with `lockConsent`, through
  // `assertChainHeldForApply`) is re-run under the row lock inside the apply
  // transaction right before the change is written; the saga's own
  // staleness_check re-checks the base id + hash there too. Once applied,
  // the base is superseded by design and the displayed chain keeps
  // reporting the step as satisfied.
  let parentConsentGranted = false;
  if (consent?.state === "granted") {
    const binding = (await resolveConsentBindings(db, [consent])).get(consent.id);
    parentConsentGranted = !!binding && binding.reference === "valid" && (recommendation.state === "applied" || !isBindingStale(binding));
  }

  let signaturesComplete = false;
  if (resultingVersionId) {
    const [required, signatures] = await Promise.all([
      db
        .select({ personId: spedTeamMemberships.personId })
        .from(spedTeamMemberships)
        .where(and(eq(spedTeamMemberships.planId, recommendation.planId), eq(spedTeamMemberships.state, "active"), eq(spedTeamMemberships.signatureRequired, true))),
      db.select({ signerPersonId: spedSignatures.signerPersonId }).from(spedSignatures).where(and(eq(spedSignatures.versionId, resultingVersionId), eq(spedSignatures.validity, "valid"))),
    ]);
    const signed = new Set(signatures.map((s) => s.signerPersonId));
    signaturesComplete = required.every((r) => signed.has(r.personId));
  }

  // ANY issued notice bound to this recommendation satisfies parent
  // notification — the minor chain does not require a typed PWN, just a
  // notice the family actually received.
  const linkedNotices = await db
    .select({ deliveryState: spedNotices.deliveryState })
    .from(spedNotices)
    .where(eq(spedNotices.linkedRecommendationId, recommendation.id));
  const parentNotified = linkedNotices.some((n) => n.deliveryState !== "draft");

  return {
    staffApproved,
    meetingHeldOrWrittenAgreement: !!heldMeeting,
    priorWrittenNoticeIssued: pwnIssued,
    parentConsentGranted,
    signaturesComplete,
    parentNotified,
  };
}

export async function withChain(db: Database, row: SpedRecommendationRow) {
  const [latestDecision] = await db
    .select()
    .from(spedRecommendationDecisions)
    .where(eq(spedRecommendationDecisions.recommendationId, row.id))
    .orderBy(desc(spedRecommendationDecisions.decidedAt))
    .limit(1);
  const staffApproved = latestDecision ? latestDecision.outcome === "approved" || latestDecision.outcome === "modified" : false;
  const ctx = await resolveChainContext(db, row, staffApproved, latestDecision?.resultingVersionId);
  const requiredChain = computeRequiredChain(row.materiality as RecommendationMateriality, ctx);
  return { ...row, requiredChain };
}

export async function loadSagaRecord(row: SpedApplySagaRow): Promise<SagaRecord> {
  return {
    id: row.id,
    recommendationId: row.recommendationId,
    decisionId: row.decisionId,
    state: row.state as SagaRecord["state"],
    journal: row.steps as SagaRecord["journal"],
    resultingVersionId: row.resultingVersionId ?? undefined,
  };
}

export async function saveSaga(db: Database | AmendmentDbLike, saga: SagaRecord): Promise<void> {
  const now = new Date();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (db as any)
    .update(spedApplySagas)
    .set({
      state: saga.state,
      steps: saga.journal,
      currentStep: saga.journal.at(-1)?.step,
      resultingVersionId: saga.resultingVersionId,
      ...(saga.state === "completed" ? { completedAt: now } : {}),
      ...(saga.state === "failed" ? { failedAt: now } : {}),
      ...(saga.state === "voided" ? { compensatedAt: now } : {}),
      updatedAt: now,
    })
    .where(eq(spedApplySagas.id, saga.id));
}

/**
 * Thrown INSIDE the apply transaction when the required chain no longer
 * holds at apply time (C07): typically the parent consent was revoked, or
 * its binding went stale, between the chain check that admitted the saga
 * and the write that applies the change. The transaction rolls back —
 * nothing is applied, no saga row is left behind.
 */
export class ApplyChainNotHeldError extends Error {
  readonly code = "required_chain_not_held" as const;
  constructor(
    readonly recommendationId: string,
    readonly missingSteps: string[],
  ) {
    super(`required chain no longer complete at apply time for recommendation ${recommendationId}: ${missingSteps.join(", ") || "(unknown step)"}`);
    this.name = "ApplyChainNotHeldError";
  }
}

/**
 * Apply-time check-AND-act (C07): inside the apply transaction, re-resolve
 * the whole required chain with the parent consent row locked `FOR SHARE`,
 * and refuse to write the change when it no longer holds. A revoke that
 * committed after the pre-transaction chain check is read here as
 * `revoked`; a revoke arriving after this lock waits for the apply to
 * commit. `signaturesComplete` is the saga's own `signature_wait` step and
 * is treated as satisfied here exactly as the start gate does.
 */
async function assertChainHeldForApply(tx: ConsentBindingDb, recommendation: SpedRecommendationRow, resultingVersionId: string | null): Promise<void> {
  const ctx = await resolveChainContext(tx, recommendation, true, resultingVersionId, { lockConsent: true });
  const chain = computeRequiredChain(recommendation.materiality as RecommendationMateriality, { ...ctx, signaturesComplete: true });
  if (!isChainComplete(chain)) {
    throw new ApplyChainNotHeldError(
      recommendation.id,
      chain.filter((entry) => !entry.satisfied).map((entry) => entry.step),
    );
  }
}

/**
 * Run (or resume) the apply saga for a decided recommendation. Returns null
 * when the required chain is not yet complete — the saga simply does not
 * start — and ALSO when the chain stopped holding between that check and
 * the apply transaction's own locked re-check (nothing is written either
 * way; the recommendation stays `decided`). `retriggerPlanSagas` below is
 * what re-attempts this once an outstanding step (e.g. a later-granted
 * parent consent) completes.
 */
export async function tryRunApplySaga(
  db: Database,
  recommendation: SpedRecommendationRow,
  decision: SpedRecommendationDecisionRow,
  plan: SpedIepPlanRow,
  correlationId: string | undefined,
): Promise<SpedApplySagaRow | null> {
  const ctx = await resolveChainContext(db, recommendation, true, null);
  // The saga's OWN `signature_wait` step is what collects re-signatures for
  // material changes — no amendment version (and so no content to sign)
  // exists until `create_amendment` runs, so gating the saga's START on
  // `signaturesComplete` would be circular and the saga could never begin.
  // Treat that one step as satisfied for the START gate; the saga enforces
  // it for real before it ever activates the new version. The DISPLAYED
  // chain (`withChain`, used by the GET routes) still reports the true
  // value once a resultingVersionId exists.
  const chain = computeRequiredChain(recommendation.materiality as RecommendationMateriality, { ...ctx, signaturesComplete: true });
  if (!isChainComplete(chain)) return null;

  const patchValidation = validateRecommendation(toContractRecommendation({ ...recommendation, patches: (decision.modifiedPatches ?? recommendation.patches) as unknown as SpedRecommendationRow["patches"] }));
  if (patchValidation.length > 0) {
    throw new Error(`cannot apply recommendation: ${patchValidation.join("; ")}`);
  }
  const effectivePatches = (decision.modifiedPatches ?? recommendation.patches) as unknown as IepPatch[];

  try {
    // The saga head row is created INSIDE the transaction: a Postgres error
    // mid-saga aborts the tx (25P02 rejects the journal writes) and rolls
    // everything back — including the head row — so no orphaned 'running'
    // saga can ever be left behind, unreachable by resume and invisible to
    // retriggerPlanSagas.
    return await db.transaction(async (tx) => {
      const [sagaRow] = await tx
        .insert(spedApplySagas)
        .values({
          tenantId: recommendation.tenantId,
          districtId: recommendation.districtId,
          schoolId: recommendation.schoolId,
          learnerId: recommendation.learnerId,
          planId: plan.id,
          recommendationId: recommendation.id,
          decisionId: decision.id,
          state: "running",
          steps: [],
          startedAt: new Date(),
        })
        .returning();

      // The chain above was resolved OUTSIDE this transaction. Re-resolve it
      // now, with the parent consent row locked, before a single step runs:
      // a consent revoked in between is seen here and the apply is refused
      // (the transaction — head row included — rolls back).
      await assertChainHeldForApply(tx, recommendation, null);

      const executors = buildApplySagaExecutors({
        tx,
        recommendation,
        decision,
        plan,
        effectivePatches,
        correlationId,
        now: () => new Date(),
      });
      const saga = await loadSagaRecord(sagaRow!);
      const result = await runApplySaga({ executors, saveJournal: (s) => saveSaga(tx, s), now: () => new Date().toISOString() }, saga);

      if (result.state === "completed") {
        await tx
          .update(spedRecommendations)
          .set({ state: "applied", updatedAt: new Date() })
          .where(eq(spedRecommendations.id, recommendation.id));
        await tx
          .update(spedRecommendationDecisions)
          .set({ applySagaId: result.id, resultingVersionId: result.resultingVersionId })
          .where(eq(spedRecommendationDecisions.id, decision.id));
      } else if (result.state === "waiting_signatures") {
        await tx
          .update(spedRecommendationDecisions)
          .set({ applySagaId: result.id, resultingVersionId: result.resultingVersionId })
          .where(eq(spedRecommendationDecisions.id, decision.id));
      } else {
        // Terminal without applying (voided after compensation, or failed
        // compensation): still bind the decision to this saga run so
        // retriggerPlanSagas' applySagaId guard holds and re-triggers do not
        // silently start duplicate runs — the manual operator path owns any
        // retry.
        await tx
          .update(spedRecommendationDecisions)
          .set({ applySagaId: result.id })
          .where(eq(spedRecommendationDecisions.id, decision.id));
      }
      const [finalRow] = await tx.select().from(spedApplySagas).where(eq(spedApplySagas.id, result.id));
      return finalRow!;
    });
  } catch (err) {
    // The chain stopped holding at apply time (C07): the transaction rolled
    // back before any step ran, nothing persisted, and this is the same
    // "not yet complete" outcome as the pre-check — no failed run to
    // record, and the decision stays re-triggerable once the family
    // grants again.
    if (err instanceof ApplyChainNotHeldError) return null;
    // The transaction rolled back (typically a Postgres error aborting it
    // mid-saga): nothing above persisted. Record the failure durably OUTSIDE
    // the aborted tx — a fresh 'failed' saga row bound to the decision — so
    // an approved-but-unapplied decision is visible in the record (not only
    // in logs) and the retrigger guard holds; then rethrow so the caller's
    // error path (route catch + audit) still fires.
    const [failedRow] = await db
      .insert(spedApplySagas)
      .values({
        tenantId: recommendation.tenantId,
        districtId: recommendation.districtId,
        schoolId: recommendation.schoolId,
        learnerId: recommendation.learnerId,
        planId: plan.id,
        recommendationId: recommendation.id,
        decisionId: decision.id,
        state: "failed",
        steps: [],
        startedAt: new Date(),
        failedAt: new Date(),
        error: String(err),
      })
      .returning({ id: spedApplySagas.id });
    if (failedRow) {
      await db
        .update(spedRecommendationDecisions)
        .set({ applySagaId: failedRow.id })
        .where(eq(spedRecommendationDecisions.id, decision.id));
    }
    throw err;
  }
}

/**
 * Resume a `waiting_signatures` saga from its journaled step. Returns null
 * when the saga's recommendation/decision/plan rows cannot be found (the
 * caller decides how to surface that — 404 for the direct HTTP route,
 * silently skipped for the best-effort re-trigger).
 */
export async function resumeApplySaga(
  db: Database,
  sagaRow: SpedApplySagaRow,
  correlationId: string | undefined,
): Promise<SpedApplySagaRow | null> {
  const [recommendation] = await db.select().from(spedRecommendations).where(eq(spedRecommendations.id, sagaRow.recommendationId));
  const [decision] = await db.select().from(spedRecommendationDecisions).where(eq(spedRecommendationDecisions.id, sagaRow.decisionId));
  const [plan] = await db.select().from(spedIepPlans).where(eq(spedIepPlans.id, sagaRow.planId));
  if (!recommendation || !decision || !plan) return null;

  const effectivePatches = (decision.modifiedPatches ?? recommendation.patches) as unknown as IepPatch[];
  return db.transaction(async (tx) => {
    // A resume may ACTIVATE (signature_wait's done branch): the chain that
    // admitted the saga must still hold now, under the consent row lock —
    // a consent revoked while the saga waited on signatures parks it here
    // (`ApplyChainNotHeldError`, transaction rolled back) instead of
    // activating the amendment over a withdrawn consent.
    await assertChainHeldForApply(tx, recommendation, sagaRow.resultingVersionId ?? null);
    const executors = buildApplySagaExecutors({ tx, recommendation, decision, plan, effectivePatches, correlationId, now: () => new Date() });
    const saga = await loadSagaRecord(sagaRow);
    const next = await runApplySaga({ executors, saveJournal: (s) => saveSaga(tx, s), now: () => new Date().toISOString() }, saga);
    if (next.state === "completed") {
      await tx.update(spedRecommendations).set({ state: "applied", updatedAt: new Date() }).where(eq(spedRecommendations.id, recommendation.id));
      await tx.update(spedRecommendationDecisions).set({ resultingVersionId: next.resultingVersionId }).where(eq(spedRecommendationDecisions.id, decision.id));
    }
    const [row] = await tx.select().from(spedApplySagas).where(eq(spedApplySagas.id, next.id));
    return row!;
  });
}

export interface RetriggerResult {
  /** Saga ids that reached `completed` after being resumed from `waiting_signatures`. */
  resumed: string[];
  /** Saga ids newly started for a `decided`-but-not-yet-applied recommendation. */
  started: string[];
}

/**
 * Re-evaluate every open recommendation on `planId` and resume/start
 * whatever the newly-completed chain step now unblocks:
 *   1. sagas parked in `waiting_signatures` for this plan resume from their
 *      journaled step (a captured signature may have just completed the
 *      required set);
 *   2. `decided` (approved/modified, not yet applied) recommendations with
 *      no saga started yet re-run `tryRunApplySaga` (a granted consent or an
 *      issued notice may have just completed their required chain).
 * Best-effort: a failure on one recommendation/saga never blocks the
 * others, and callers treat the whole call as best-effort (see module doc).
 */
export async function retriggerPlanSagas(db: Database, planId: string, correlationId?: string): Promise<RetriggerResult> {
  const result: RetriggerResult = { resumed: [], started: [] };
  const [plan] = await db.select().from(spedIepPlans).where(eq(spedIepPlans.id, planId));
  if (!plan) return result;

  const waitingSagas = await db
    .select()
    .from(spedApplySagas)
    .where(and(eq(spedApplySagas.planId, planId), eq(spedApplySagas.state, "waiting_signatures")));
  for (const sagaRow of waitingSagas) {
    try {
      const resumed = await resumeApplySaga(db, sagaRow, correlationId);
      if (resumed?.state === "completed") result.resumed.push(resumed.id);
    } catch {
      // Leave it for the manual /sagas/:id/resume route — never throw out of
      // a best-effort re-trigger.
    }
  }

  const decidedRecs = await db
    .select()
    .from(spedRecommendations)
    .where(and(eq(spedRecommendations.planId, planId), eq(spedRecommendations.state, "decided")));
  for (const rec of decidedRecs) {
    const [latestDecision] = await db
      .select()
      .from(spedRecommendationDecisions)
      .where(eq(spedRecommendationDecisions.recommendationId, rec.id))
      .orderBy(desc(spedRecommendationDecisions.decidedAt))
      .limit(1);
    if (!latestDecision) continue;
    if (latestDecision.outcome !== "approved" && latestDecision.outcome !== "modified") continue;
    if (latestDecision.applySagaId) continue; // already has (or had) a saga run
    try {
      const saga = await tryRunApplySaga(db, rec, latestDecision, plan, correlationId);
      if (saga) result.started.push(saga.id);
    } catch {
      // Same best-effort contract as above.
    }
  }

  return result;
}
