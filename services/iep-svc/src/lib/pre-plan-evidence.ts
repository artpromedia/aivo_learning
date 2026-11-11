/**
 * Pre-plan evidence reconciliation.
 *
 * Assessment and mastery producers dispatch evidence to this service whether
 * or not the learner has a plan yet. With no plan the receiver cannot ingest
 * it (`workers/consumers.ts` answers `no_active_plan` and burns no claim),
 * so the canonical evidence already recorded for the learner has to be
 * brought onto the plan when the FIRST plan is created — as parked,
 * unlinked observations plus human review tasks, never as silently linked
 * progress.
 *
 * This used to live inline in ONE of the two first-plan paths (plan
 * creation) and read only the 50 most recent rows; the case-manager
 * bootstrap, which also creates a learner's first plan head, reconciled
 * nothing. Both paths now call this, and it reads EVERY row, a page at a
 * time.
 *
 * Provenance is preserved: each source assessment is ingested once under a
 * stable key (`canonical:<kind>:<sourceAssessmentId>:iep`), with the
 * source's own observed time (never the reconciliation time). Re-running it
 * — a retried request, a second first-plan path — is a no-op for sources
 * already parked, because ingestion is idempotent on that key.
 */
import { and, asc, eq, gt, or } from "drizzle-orm";
import { assessmentEvidence } from "@aivo/db";
import { ingestEvidence } from "./evidence-ingestion.js";

const PAGE_SIZE = 200;

export interface PrePlanReconciliation {
  /** Canonical evidence rows read. */
  scanned: number;
  /** Distinct source assessments found (rows without a source id are not reconcilable and are counted in `skippedWithoutSource`). */
  sources: number;
  skippedWithoutSource: number;
}

export async function reconcilePrePlanEvidence(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tx: any,
  input: { tenantId: string; learnerId: string; planId: string; correlationId?: string },
): Promise<PrePlanReconciliation> {
  const bySource = new Map<string, { sourceAssessmentId: string; kind: string; observedAt: string }>();
  let scanned = 0;
  let skippedWithoutSource = 0;
  let cursor: { createdAt: Date; id: string } | null = null;
  for (;;) {
    const page: { id: string; sourceAssessmentId: string | null; sourceKind: string | null; observedTo: Date | null; createdAt: Date }[] = await tx
      .select({
        id: assessmentEvidence.id,
        sourceAssessmentId: assessmentEvidence.sourceAssessmentId,
        sourceKind: assessmentEvidence.sourceKind,
        observedTo: assessmentEvidence.observedTo,
        createdAt: assessmentEvidence.createdAt,
      })
      .from(assessmentEvidence)
      .where(
        and(
          eq(assessmentEvidence.tenantId, input.tenantId),
          eq(assessmentEvidence.learnerId, input.learnerId),
          cursor
            ? or(gt(assessmentEvidence.createdAt, cursor.createdAt), and(eq(assessmentEvidence.createdAt, cursor.createdAt), gt(assessmentEvidence.id, cursor.id)))
            : undefined,
        ),
      )
      .orderBy(asc(assessmentEvidence.createdAt), asc(assessmentEvidence.id))
      .limit(PAGE_SIZE);
    if (page.length === 0) break;
    for (const ev of page) {
      scanned += 1;
      if (!ev.sourceAssessmentId) {
        skippedWithoutSource += 1;
        continue;
      }
      const kind = ev.sourceKind ?? "assessment_evidence";
      const key = `canonical:${kind}:${ev.sourceAssessmentId}:iep`;
      // Several rows can describe one source assessment (one per construct).
      // The source's observed time is the LATEST observation among them —
      // decided by the data, never by row order, so a re-run agrees with
      // the first run.
      const observedAt = (ev.observedTo ?? ev.createdAt).toISOString();
      const seen = bySource.get(key);
      if (!seen || observedAt > seen.observedAt) bySource.set(key, { sourceAssessmentId: ev.sourceAssessmentId, kind, observedAt });
    }
    const last = page[page.length - 1]!;
    cursor = { createdAt: last.createdAt, id: last.id };
    if (page.length < PAGE_SIZE) break;
  }

  for (const [sourceKey, src] of bySource) {
    await ingestEvidence(tx, {
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      planId: input.planId,
      sourceKind: "external_assessment",
      instrument: src.kind,
      observerRole: "system",
      setting: "external",
      channel: "supported",
      supportDetail: "reconciled_from_pre_plan_canonical_evidence",
      quality: "medium",
      observedAt: src.observedAt,
      evidenceArtifact: { evidenceId: src.sourceAssessmentId, kind: "assessment" as const },
      sourceEventId: sourceKey,
      allowDraftPlanParking: true,
      recordSource: "integration_sync",
      correlationId: input.correlationId,
    });
  }
  return { scanned, sources: bySource.size, skippedWithoutSource };
}
