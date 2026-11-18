/**
 * F1 — correction jobs: idempotent, batched, checkpointed, leased, retried,
 * dead-lettered; one receipt per record (docs/product-success/feature-contracts.md#f1).
 *
 *   recompute  — for every learner with undelivered retract/correct
 *                adjudications, deliver them to the OWNER (mastery-svc
 *                /api/mastery/observations/adjudicate) which replays the
 *                log and rewrites canonical mastery; record per-event and
 *                per-skill receipts; checkpoint per learner.
 *   reconcile  — re-derive learning-svc's OWN projections for the affected
 *                learners from the owners' state (gradebook subject entry
 *                from brain_states.mastery_levels; web mastery store), and
 *                announce the correction to recommendation-svc through the
 *                transactional outbox so stale findings / recommendations /
 *                notification tasks are superseded by THEIR owner.
 *
 * Never touched: brain_states.active_accommodations, approval records,
 * teacher grade_scores, the original attempts.
 */
import { and, asc, eq, gt, inArray, lt, or, sql } from "drizzle-orm";
import {
  brainStates,
  enqueueAdaptiveEvent,
  evidenceAdjudications,
  gradebookEntries,
  learnerSkillMastery,
  learningCorrectionIncidents,
  learningCorrectionJobs,
  learningCorrectionReceipts,
  type LearningCorrectionJobKind,
} from "@aivo/db";
import { callInternalService, type ServiceCallResult } from "@aivo/security";
import { familySubjectKey } from "../completion-rollup.js";
import { pendingAdjudicationLearners } from "./incidents.js";

const SERVICE_NAME = "learning-svc";
const MASTERY_SVC_URL = process.env.MASTERY_SVC_URL ?? "http://localhost:3067";
export const DEFAULT_LEASE_MS = 5 * 60 * 1000;

export type JobRow = typeof learningCorrectionJobs.$inferSelect;

export interface OwnerAdjudicationVerdict {
  status: "accepted" | "rejected";
  reasonCode?: string;
  detail?: string;
  recorded?: number;
  duplicates?: number;
  unknownEventIds?: string[];
  skills?: Array<{
    skillId: string;
    outcome: "recomputed" | "review_required" | "unchanged";
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
    observationsReplayed?: number;
    retracted?: number;
    corrected?: number;
    eventIds?: string[];
    reason?: string;
  }>;
}

export interface OwnerAdjudicationRequest {
  incidentKey: string;
  learnerId: string;
  tenantId: string | null;
  sourceService: string;
  adjudications: Array<{
    eventId: string;
    adjudication: "retract" | "correct";
    correctedCorrect: boolean | null;
    reason: string;
    actorId: string;
    actorRole: string;
  }>;
}

export type DeliverAdjudications = (
  req: OwnerAdjudicationRequest,
) => Promise<{ ok: true; verdict: OwnerAdjudicationVerdict } | { ok: false; error: string; retryable: boolean }>;

/** Default owner transport: the canonical internal service client. */
export const deliverAdjudicationsToMasterySvc: DeliverAdjudications = async (req) => {
  const result: ServiceCallResult<OwnerAdjudicationVerdict> = await callInternalService<OwnerAdjudicationVerdict>({
    serviceName: SERVICE_NAME,
    audience: "mastery-svc",
    url: `${MASTERY_SVC_URL}/api/mastery/observations/adjudicate`,
    tenantId: req.tenantId ?? undefined,
    idempotencyKey: `correction:${req.incidentKey}:${req.learnerId}`,
    body: req,
    parse: (body) => body as OwnerAdjudicationVerdict,
  });
  if (!result.ok) {
    // A 422 is the owner's closed rejection — not retryable, carried as a verdict.
    if (result.status === 422) {
      let reasonCode = "REJECTED";
      let detail: string | undefined;
      try {
        // mastery-svc answers the contract envelope `{ error: { code, message, details } }`
        // (a bare HTTPException `{ detail: {...} }` is tolerated for older builds).
        const parsed = JSON.parse(result.bodyExcerpt ?? "{}") as {
          error?: { details?: { reasonCode?: string; detail?: string } };
          detail?: { details?: { reasonCode?: string; detail?: string } };
        };
        const details = parsed.error?.details ?? parsed.detail?.details;
        reasonCode = details?.reasonCode ?? reasonCode;
        detail = details?.detail;
      } catch {
        /* excerpt was not JSON; keep the generic code */
      }
      return { ok: true, verdict: { status: "rejected", reasonCode, detail } };
    }
    return { ok: false, error: result.error, retryable: result.retryable };
  }
  return { ok: true, verdict: result.data };
};

export interface JobDeps {
  deliverAdjudications?: DeliverAdjudications;
  now?: () => Date;
  workerId?: string;
  leaseMs?: number;
}

export async function createCorrectionJob(
  db: any,
  input: { incidentId: string; kind: LearningCorrectionJobKind; requestedBy: string; batchSize?: number; maxAttempts?: number },
): Promise<JobRow> {
  const [{ maxRun }] = await db
    .select({ maxRun: sql<number>`coalesce(max(${learningCorrectionJobs.runNo}), 0)::int` })
    .from(learningCorrectionJobs)
    .where(and(eq(learningCorrectionJobs.incidentId, input.incidentId), eq(learningCorrectionJobs.kind, input.kind)));
  const [job] = await db
    .insert(learningCorrectionJobs)
    .values({
      incidentId: input.incidentId,
      kind: input.kind,
      runNo: Number(maxRun ?? 0) + 1,
      status: "pending",
      batchSize: input.batchSize ?? 50,
      maxAttempts: input.maxAttempts ?? 5,
      requestedBy: input.requestedBy,
    })
    .returning();
  return job;
}

export async function getJob(db: any, jobId: string): Promise<JobRow | null> {
  const [row] = await db.select().from(learningCorrectionJobs).where(eq(learningCorrectionJobs.id, jobId)).limit(1);
  return row ?? null;
}

/** Claim a lease; null when another worker holds it or the job is terminal. */
async function claim(db: any, jobId: string, workerId: string, now: Date, leaseMs: number): Promise<JobRow | null> {
  const [row] = await db
    .update(learningCorrectionJobs)
    .set({
      status: "running",
      leaseOwner: workerId,
      leaseExpiresAt: new Date(now.getTime() + leaseMs),
      attempts: sql`${learningCorrectionJobs.attempts} + 1`,
      startedAt: sql`coalesce(${learningCorrectionJobs.startedAt}, ${now.toISOString()}::timestamp)`,
      updatedAt: now,
    })
    .where(
      and(
        eq(learningCorrectionJobs.id, jobId),
        or(
          inArray(learningCorrectionJobs.status, ["pending", "failed"]),
          and(eq(learningCorrectionJobs.status, "running"), lt(learningCorrectionJobs.leaseExpiresAt, now)),
        ),
        sql`${learningCorrectionJobs.attempts} < ${learningCorrectionJobs.maxAttempts}`,
      ),
    )
    .returning();
  return row ?? null;
}

async function receipt(
  tx: any,
  job: JobRow,
  r: { recordKind: string; recordId: string; tenantId?: string | null; learnerId?: string | null; outcome: string; detail?: Record<string, unknown> },
) {
  await tx
    .insert(learningCorrectionReceipts)
    .values({
      jobId: job.id,
      incidentId: job.incidentId,
      recordKind: r.recordKind,
      recordId: r.recordId,
      tenantId: r.tenantId ?? null,
      learnerId: r.learnerId ?? null,
      outcome: r.outcome,
      detail: r.detail ?? {},
    })
    .onConflictDoNothing();
}

export interface RunOutcome {
  ran: boolean;
  reason?: string;
  status?: string;
  processed: number;
  totals?: Record<string, number>;
}

/**
 * Run ONE pass of a job: claim the lease, process up to `batchSize` learners
 * from the checkpoint, persist receipts + checkpoint per learner, release.
 * Returns `status: completed` when nothing is left. A transport failure
 * marks the job `failed` (retry on the next pass, from the checkpoint);
 * `attempts ≥ maxAttempts` ⇒ `dead_letter`.
 */
export async function runCorrectionJobOnce(db: any, jobId: string, deps: JobDeps = {}): Promise<RunOutcome> {
  const now = deps.now ?? (() => new Date());
  const workerId = deps.workerId ?? `${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
  const job = await claim(db, jobId, workerId, now(), deps.leaseMs ?? DEFAULT_LEASE_MS);
  if (!job) {
    const existing = await getJob(db, jobId);
    if (existing && existing.status !== "completed" && existing.status !== "dead_letter" && existing.attempts >= existing.maxAttempts) {
      await db
        .update(learningCorrectionJobs)
        .set({ status: "dead_letter", updatedAt: now(), lastError: existing.lastError ?? "max attempts reached" })
        .where(eq(learningCorrectionJobs.id, jobId));
      return { ran: false, reason: "dead_letter", status: "dead_letter", processed: 0 };
    }
    return { ran: false, reason: existing ? `not_claimable:${existing.status}` : "not_found", status: existing?.status, processed: 0 };
  }
  try {
    const result = job.kind === "recompute" ? await runRecompute(db, job, deps) : job.kind === "reconcile" ? await runReconcile(db, job, deps) : null;
    if (!result) {
      await finish(db, job, now(), "failed", `unsupported job kind ${job.kind}`);
      return { ran: true, status: "failed", processed: 0 };
    }
    const status = result.done ? "completed" : "pending";
    await db
      .update(learningCorrectionJobs)
      .set({
        status,
        totals: result.totals,
        checkpoint: result.checkpoint,
        leaseOwner: null,
        leaseExpiresAt: null,
        completedAt: result.done ? now() : null,
        // A successful pass resets the attempt counter: attempts count failures, not batches.
        attempts: 0,
        updatedAt: now(),
      })
      .where(eq(learningCorrectionJobs.id, job.id));
    return { ran: true, status, processed: result.processed, totals: result.totals };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const terminal = job.attempts >= job.maxAttempts;
    await finish(db, job, now(), terminal ? "dead_letter" : "failed", message);
    return { ran: true, status: terminal ? "dead_letter" : "failed", processed: 0 };
  }
}

async function finish(db: any, job: JobRow, now: Date, status: string, error: string) {
  await db
    .update(learningCorrectionJobs)
    .set({ status, lastError: error.slice(0, 2000), leaseOwner: null, leaseExpiresAt: null, updatedAt: now })
    .where(eq(learningCorrectionJobs.id, job.id));
}

interface PassResult {
  done: boolean;
  processed: number;
  totals: Record<string, number>;
  checkpoint: Record<string, unknown>;
}

function totalsOf(job: JobRow): Record<string, number> {
  const t = (job.totals ?? {}) as Record<string, number>;
  return {
    processed: t.processed ?? 0,
    recomputed: t.recomputed ?? 0,
    retracted: t.retracted ?? 0,
    corrected: t.corrected ?? 0,
    reviewRequired: t.reviewRequired ?? 0,
    unchanged: t.unchanged ?? 0,
    preserved: t.preserved ?? 0,
    skipped: t.skipped ?? 0,
    failed: t.failed ?? 0,
    superseded: t.superseded ?? 0,
  };
}

/* ─────────────────────────── recompute ────────────────────────────────── */

async function runRecompute(db: any, job: JobRow, deps: JobDeps): Promise<PassResult> {
  const deliver = deps.deliverAdjudications ?? deliverAdjudicationsToMasterySvc;
  const [incident] = await db.select().from(learningCorrectionIncidents).where(eq(learningCorrectionIncidents.id, job.incidentId)).limit(1);
  if (!incident) throw new Error("incident vanished");
  const checkpoint = (job.checkpoint ?? {}) as { lastLearnerId?: string | null };
  const totals = totalsOf(job);
  const learners = await pendingAdjudicationLearners(db, job.incidentId, checkpoint.lastLearnerId ?? null, job.batchSize);
  let processed = 0;
  for (const learnerId of learners) {
    const rows: Array<typeof evidenceAdjudications.$inferSelect> = await db
      .select()
      .from(evidenceAdjudications)
      .where(
        and(
          eq(evidenceAdjudications.incidentId, job.incidentId),
          eq(evidenceAdjudications.learnerId, learnerId),
          eq(evidenceAdjudications.evidenceKind, "mastery_observation"),
          inArray(evidenceAdjudications.adjudication, ["retract", "correct"]),
        ),
      )
      .orderBy(asc(evidenceAdjudications.createdAt));
    const request: OwnerAdjudicationRequest = {
      incidentKey: incident.incidentKey,
      learnerId,
      tenantId: rows[0]?.tenantId ?? incident.tenantId ?? null,
      sourceService: SERVICE_NAME,
      adjudications: rows.map((r) => ({
        eventId: r.evidenceRef,
        adjudication: r.adjudication as "retract" | "correct",
        correctedCorrect:
          r.adjudication === "correct" ? ((r.corrected as { correct?: boolean | null } | null)?.correct ?? null) : null,
        reason: r.reason,
        actorId: r.actorId,
        actorRole: r.actorRole,
      })),
    };
    const delivered = await deliver(request);
    if (!delivered.ok) {
      if (delivered.retryable) throw new Error(`owner delivery failed for ${learnerId}: ${delivered.error}`);
      await db.transaction(async (tx: any) => {
        for (const r of rows) {
          await receipt(tx, job, {
            recordKind: "mastery_observation",
            recordId: r.evidenceRef,
            tenantId: r.tenantId,
            learnerId,
            outcome: "failed",
            detail: { error: delivered.error, retryable: false },
          });
        }
        totals.failed += rows.length;
        totals.processed += 1;
        await tx
          .update(learningCorrectionJobs)
          .set({ checkpoint: { lastLearnerId: learnerId }, totals, updatedAt: new Date() })
          .where(eq(learningCorrectionJobs.id, job.id));
      });
      processed += 1;
      continue;
    }
    const verdict = delivered.verdict;
    await db.transaction(async (tx: any) => {
      if (verdict.status === "rejected") {
        for (const r of rows) {
          await receipt(tx, job, {
            recordKind: "mastery_observation",
            recordId: r.evidenceRef,
            tenantId: r.tenantId,
            learnerId,
            outcome: "failed",
            detail: { reasonCode: verdict.reasonCode ?? "REJECTED", detail: verdict.detail ?? null },
          });
        }
        totals.failed += rows.length;
      } else {
        const unknown = new Set(verdict.unknownEventIds ?? []);
        const reviewSkills = new Set((verdict.skills ?? []).filter((s) => s.outcome === "review_required").map((s) => s.skillId));
        for (const r of rows) {
          const outcome = unknown.has(r.evidenceRef)
            ? "review_required"
            : r.adjudication === "retract"
              ? "retracted"
              : "recomputed";
          await receipt(tx, job, {
            recordKind: "mastery_observation",
            recordId: r.evidenceRef,
            tenantId: r.tenantId,
            learnerId,
            outcome,
            detail: unknown.has(r.evidenceRef) ? { reason: "owner_holds_no_observation" } : { adjudication: r.adjudication },
          });
          if (outcome === "retracted") totals.retracted += 1;
          else if (outcome === "recomputed") totals.corrected += 1;
          else totals.reviewRequired += 1;
        }
        for (const s of verdict.skills ?? []) {
          const outcome =
            s.outcome === "recomputed" ? "recomputed" : s.outcome === "review_required" ? "review_required" : "skipped_unaffected";
          await receipt(tx, job, {
            recordKind: "learner_skill_mastery",
            recordId: `${learnerId}:${s.skillId}`,
            tenantId: rows[0]?.tenantId ?? null,
            learnerId,
            outcome,
            detail: {
              before: s.before ?? null,
              after: s.after ?? null,
              observationsReplayed: s.observationsReplayed ?? null,
              retracted: s.retracted ?? null,
              corrected: s.corrected ?? null,
              ...(s.reason ? { reason: s.reason } : {}),
              ...(s.eventIds ? { eventIds: s.eventIds } : {}),
            },
          });
          if (outcome === "recomputed") totals.recomputed += 1;
          else if (outcome === "review_required") {
            /* counted per event above; skill-level marker only */
          } else totals.unchanged += 1;
          if (reviewSkills.has(s.skillId)) {
            /* review routing is visible through the receipt outcome */
          }
        }
        await tx
          .update(evidenceAdjudications)
          .set({ deliveredAt: new Date() })
          .where(
            and(
              eq(evidenceAdjudications.incidentId, job.incidentId),
              eq(evidenceAdjudications.learnerId, learnerId),
              inArray(evidenceAdjudications.evidenceRef, rows.map((r) => r.evidenceRef)),
            ),
          );
      }
      totals.processed += 1;
      await tx
        .update(learningCorrectionJobs)
        .set({ checkpoint: { lastLearnerId: learnerId }, totals, updatedAt: new Date() })
        .where(eq(learningCorrectionJobs.id, job.id));
    });
    processed += 1;
  }
  const more = learners.length === job.batchSize;
  return {
    done: !more,
    processed,
    totals,
    checkpoint: { lastLearnerId: learners.length ? learners[learners.length - 1] : (checkpoint.lastLearnerId ?? null) },
  };
}

/* ─────────────────────────── reconcile ────────────────────────────────── */

async function runReconcile(db: any, job: JobRow, _deps: JobDeps): Promise<PassResult> {
  const [incident] = await db.select().from(learningCorrectionIncidents).where(eq(learningCorrectionIncidents.id, job.incidentId)).limit(1);
  if (!incident) throw new Error("incident vanished");
  const checkpoint = (job.checkpoint ?? {}) as { lastLearnerId?: string | null };
  const totals = totalsOf(job);
  // Learners whose owner recompute landed (recomputed OR review_required OR retracted).
  const learnerRows: Array<{ learnerId: string }> = await db
    .selectDistinct({ learnerId: learningCorrectionReceipts.learnerId })
    .from(learningCorrectionReceipts)
    .where(
      and(
        eq(learningCorrectionReceipts.incidentId, job.incidentId),
        eq(learningCorrectionReceipts.recordKind, "learner_skill_mastery"),
        ...(checkpoint.lastLearnerId ? [gt(learningCorrectionReceipts.learnerId, checkpoint.lastLearnerId)] : []),
      ),
    )
    .orderBy(asc(learningCorrectionReceipts.learnerId))
    .limit(job.batchSize);
  const learners = learnerRows.map((r) => r.learnerId).filter((v): v is string => !!v);
  let processed = 0;
  for (const learnerId of learners) {
    await db.transaction(async (tx: any) => {
      const skillReceipts: Array<typeof learningCorrectionReceipts.$inferSelect> = await tx
        .select()
        .from(learningCorrectionReceipts)
        .where(
          and(
            eq(learningCorrectionReceipts.incidentId, job.incidentId),
            eq(learningCorrectionReceipts.recordKind, "learner_skill_mastery"),
            eq(learningCorrectionReceipts.learnerId, learnerId),
          ),
        );
      const skillIds = skillReceipts.map((r) => r.recordId.slice(learnerId.length + 1));
      const canonical: Array<{ skillId: string; subject: string; pMastery: number; updatedAt: Date }> = skillIds.length
        ? await tx
            .select({ skillId: learnerSkillMastery.skillId, subject: learnerSkillMastery.subject, pMastery: learnerSkillMastery.pMastery, updatedAt: learnerSkillMastery.updatedAt })
            .from(learnerSkillMastery)
            .where(and(eq(learnerSkillMastery.learnerId, learnerId), inArray(learnerSkillMastery.skillId, skillIds)))
        : [];
      const reviewRequired = new Set(skillReceipts.filter((r) => r.outcome === "review_required").map((r) => r.recordId.slice(learnerId.length + 1)));

      // Gradebook projection: the SUBJECT entry is a projection of the brain
      // fold (learning-svc's own derivation at completion). Re-derive it from
      // the owner's re-folded brain projection; a missing fold or a skill
      // routed to review leaves the entry untouched and says so.
      const [brain] = await tx
        .select({ masteryLevels: brainStates.masteryLevels })
        .from(brainStates)
        .where(eq(brainStates.learnerId, learnerId))
        .orderBy(sql`${brainStates.version} desc`)
        .limit(1);
      const levels = (brain?.masteryLevels ?? {}) as Record<string, unknown>;
      const subjects = new Set(canonical.map((c) => c.subject));
      for (const subject of subjects) {
        const familyKey = familySubjectKey(subject);
        const entries: Array<typeof gradebookEntries.$inferSelect> = await tx
          .select()
          .from(gradebookEntries)
          .where(and(eq(gradebookEntries.learnerId, learnerId), eq(gradebookEntries.skill, familyKey)));
        const anyReview = canonical.some((c) => c.subject === subject && reviewRequired.has(c.skillId));
        const folded = levels[familyKey] ?? levels[subject];
        for (const entry of entries) {
          if (anyReview) {
            await receipt(tx, job, { recordKind: "gradebook_entry", recordId: entry.id, tenantId: entry.tenantId, learnerId, outcome: "review_required", detail: { reason: "canonical_skill_routed_to_review" } });
            continue;
          }
          if (typeof folded !== "number") {
            await receipt(tx, job, { recordKind: "gradebook_entry", recordId: entry.id, tenantId: entry.tenantId, learnerId, outcome: "review_required", detail: { reason: "no_brain_projection_for_subject", familyKey } });
            continue;
          }
          const before = entry.masteryScore ?? 0;
          if (Math.abs(before - folded) < 1e-9) {
            await receipt(tx, job, { recordKind: "gradebook_entry", recordId: entry.id, tenantId: entry.tenantId, learnerId, outcome: "skipped_unaffected", detail: { before, after: folded } });
            totals.unchanged += 1;
            continue;
          }
          await tx
            .update(gradebookEntries)
            .set({ masteryScore: folded, updatedAt: new Date(), trend: folded > before ? "improving" : "declining" })
            .where(eq(gradebookEntries.id, entry.id));
          await receipt(tx, job, { recordKind: "gradebook_entry", recordId: entry.id, tenantId: entry.tenantId, learnerId, outcome: "recomputed", detail: { before, after: folded, source: "brain_states.mastery_levels", familyKey } });
          totals.recomputed += 1;
        }
      }

      // Owner-side supersede of stale findings / recommendations / tasks:
      // announced through the transactional outbox (same tx), applied by
      // recommendation-svc — never written here.
      const retracted: Array<{ evidenceRef: string; adjudication: string }> = await tx
        .select({
          evidenceRef: evidenceAdjudications.evidenceRef,
          adjudication: evidenceAdjudications.adjudication,
        })
        .from(evidenceAdjudications)
        .where(and(eq(evidenceAdjudications.incidentId, job.incidentId), eq(evidenceAdjudications.learnerId, learnerId), eq(evidenceAdjudications.evidenceKind, "mastery_observation")));
      const tenantId = skillReceipts[0]?.tenantId ?? incident.tenantId ?? null;
      const enqueued = await enqueueAdaptiveEvent(tx, {
        tenantId,
        learnerId,
        eventType: "learning.evidence_corrected",
        aggregateType: "learning_correction_incident",
        aggregateId: incident.id,
        payload: {
          incidentId: incident.id,
          incidentKey: incident.incidentKey,
          learnerId,
          tenantId,
          eventIds: retracted.map((r) => r.evidenceRef),
          skillIds,
          reviewRequiredSkillIds: [...reviewRequired],
          correctedAt: new Date().toISOString(),
        },
        sourceService: SERVICE_NAME,
        audience: "recommendation-svc",
        targetPath: "/api/recommendations/internal/evidence-corrections",
        correlationId: incident.id,
        idempotencyKey: `evidence-corrected:${incident.incidentKey}:${learnerId}`,
      });
      await receipt(tx, job, {
        recordKind: "finding",
        recordId: `outbox:${learnerId}`,
        tenantId,
        learnerId,
        outcome: "superseded",
        detail: { announced: enqueued.enqueued, outboxId: enqueued.id ?? null, note: "owner (recommendation-svc) supersedes findings/recommendations/tasks citing retracted evidence" },
      });

      // G3: Reconcile previously issued recognition claims via engagement-svc
      // outbox when mastery observations for a session are retracted or negatively corrected.
      const affectedSessionIds = new Set<string>();
      for (const r of retracted) {
        if (r.adjudication !== "retract" && r.adjudication !== "correct") continue;
        const candidateSessionId = r.evidenceRef.split(":")[0] ?? "";
        if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(candidateSessionId)) {
          affectedSessionIds.add(candidateSessionId);
        }
      }
      if (tenantId && affectedSessionIds.size > 0) {
        const { deriveCompletionId } = await import("@aivo/tutor-surface-protocol");
        const completionIds = [...affectedSessionIds].map((sid) => deriveCompletionId(tenantId, learnerId, sid));
        const retractEnqueued = await enqueueAdaptiveEvent(tx, {
          tenantId,
          learnerId,
          eventType: "learning.recognition_retracted",
          aggregateType: "learning_correction_incident",
          aggregateId: incident.id,
          payload: {
            incidentId: incident.id,
            incidentKey: incident.incidentKey,
            tenantId,
            learnerId,
            completionIds,
            reason: `Evidence correction incident ${incident.incidentKey}`,
          },
          sourceService: SERVICE_NAME,
          audience: "engagement-svc",
          targetPath: "/api/engagement/internal/recognition/retract",
          correlationId: incident.id,
          idempotencyKey: `recognition-retracted:${incident.incidentKey}:${learnerId}`,
        });
        await receipt(tx, job, {
          recordKind: "recognition_grant",
          recordId: `outbox:recognition:${learnerId}`,
          tenantId,
          learnerId,
          outcome: "retracted",
          detail: {
            announced: retractEnqueued.enqueued,
            outboxId: retractEnqueued.id ?? null,
            completionIds,
          },
        });
      }

      totals.superseded += 1;
      totals.processed += 1;
      await tx
        .update(learningCorrectionJobs)
        .set({ checkpoint: { lastLearnerId: learnerId }, totals, updatedAt: new Date() })
        .where(eq(learningCorrectionJobs.id, job.id));
    });
    processed += 1;
  }
  const more = learners.length === job.batchSize;
  return { done: !more, processed, totals, checkpoint: { lastLearnerId: learners.length ? learners[learners.length - 1] : (checkpoint.lastLearnerId ?? null) } };
}

/** Drive every runnable correction job one pass (cron entry point). */
export async function runPendingCorrectionJobsOnce(db: any, deps: JobDeps = {}): Promise<{ ran: number; completed: number; failed: number }> {
  const rows: Array<{ id: string }> = await db
    .select({ id: learningCorrectionJobs.id })
    .from(learningCorrectionJobs)
    .where(
      or(
        inArray(learningCorrectionJobs.status, ["pending", "failed"]),
        and(eq(learningCorrectionJobs.status, "running"), lt(learningCorrectionJobs.leaseExpiresAt, new Date())),
      ),
    )
    .orderBy(asc(learningCorrectionJobs.createdAt))
    .limit(20);
  let ran = 0;
  let completed = 0;
  let failed = 0;
  for (const r of rows) {
    const out = await runCorrectionJobOnce(db, r.id, deps);
    if (out.ran) ran += 1;
    if (out.status === "completed") completed += 1;
    if (out.status === "failed" || out.status === "dead_letter") failed += 1;
  }
  return { ran, completed, failed };
}
