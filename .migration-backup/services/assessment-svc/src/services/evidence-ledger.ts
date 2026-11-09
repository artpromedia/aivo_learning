/**
 * Evidence ledger + bundle snapshots (ADR 0009 §1) — the DB orchestration
 * around the pure extractor/synthesizer:
 *
 *   1. SELECT sources — latest completed submission per contributor (multiple
 *      parents/caregivers/teachers/therapists all included; history is never
 *      deleted, recency is metadata), finalised IEP profiles, the direct
 *      learner baseline.
 *   2. MATERIALIZE — append missing assessment_evidence rows (idempotent per
 *      sourceAssessmentId; sources are append-only so a source is extracted
 *      exactly once).
 *   3. SNAPSHOT — pin the exact evidence-id set + content hash + selection
 *      rules into assessment_bundle_snapshots.
 *   4. SYNTHESIZE + WRITE — run the deterministic synthesizer over the bundle
 *      and append the next learner_adaptive_profiles revision
 *      (reviewStatus pending_review; approval is a human act).
 *
 * The run is ONE transaction holding the learner's revision-writer lock
 * (`pg_advisory_xact_lock(hashtext('adaptive_profile:'||learnerId))`, the key
 * the baseline writer and recommendation apply take), so its version
 * allocation cannot race another revision writer. The synthesized revision
 * carries its placements' MEASUREMENT facts verbatim from the baseline
 * revision it was built on (assessed_at, assessment_started_at, method,
 * calibration, coverage, estimator, lineage) and names that revision in
 * measured_from_revision_id: a synthesis re-reads adult evidence, it never
 * re-measures, so it never refreshes when the learner was assessed.
 */
import { createHash } from "node:crypto";
import { and, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import {
  adaptiveBaselineSessions,
  assessmentBundleSnapshots,
  assessmentEvidence,
  iepProfiles,
  learnerAdaptiveProfiles,
  learnerProfiles,
  learners,
  parentAssessments,
  teacherAssessments,
  therapistAssessments,
} from "@aivo/db";
import {
  extractBaselineEvidence,
  extractIepEvidence,
  extractParentEvidence,
  extractTeacherEvidence,
  extractTherapistEvidence,
  type ExtractedEvidence,
} from "./evidence-extractor.js";
import {
  SYNTHESIS_VERSION,
  synthesizeProfileRevision,
  type PersistedEvidence,
} from "./profile-synthesizer.js";

interface SelectedSources {
  parentRows: any[];
  teacherRows: any[];
  therapistRows: any[];
  iepRows: any[];
  learnerProfileRow: any | null;
  baselineRevision: any | null;
  /** Latest FINALIZED baseline session (exit ticket + break telemetry). */
  baselineSessionRow: any | null;
  enrolledGrade: string | null;
}

/** Latest row per key, input already ordered newest-first. */
function latestPer<T>(rows: T[], keyOf: (row: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const row of rows) {
    const key = keyOf(row);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

export async function selectBundleSources(
  db: any,
  args: { tenantId: string; learnerId: string },
): Promise<SelectedSources> {
  const { learnerId } = args;

  const parentAll = await db
    .select()
    .from(parentAssessments)
    .where(and(eq(parentAssessments.learnerId, learnerId), isNotNull(parentAssessments.completedAt)))
    .orderBy(desc(parentAssessments.completedAt));
  // Latest completed submission per contributor — every parent/caregiver kept.
  const parentRows = latestPer(parentAll, (r: any) => r.submittedBy ?? r.id);

  const teacherAll = await db
    .select()
    .from(teacherAssessments)
    .where(and(eq(teacherAssessments.learnerId, learnerId), isNotNull(teacherAssessments.completedAt)))
    .orderBy(desc(teacherAssessments.completedAt));
  const teacherRows = latestPer(teacherAll, (r: any) => r.submittedBy ?? r.id);

  const therapistAll = await db
    .select()
    .from(therapistAssessments)
    .where(and(eq(therapistAssessments.learnerId, learnerId), isNotNull(therapistAssessments.completedAt)))
    .orderBy(desc(therapistAssessments.completedAt));
  // Multiple therapists AND multiple disciplines per therapist are distinct views.
  const therapistRows = latestPer(
    therapistAll,
    (r: any) => `${r.submittedBy ?? r.id}:${r.therapyDiscipline ?? "unknown"}`,
  );

  const iepRows = await db
    .select()
    .from(iepProfiles)
    .where(and(eq(iepProfiles.learnerId, learnerId), eq(iepProfiles.lifecycleState, "finalised")));

  const [learnerProfileRow] = await db
    .select()
    .from(learnerProfiles)
    .where(eq(learnerProfiles.learnerId, learnerId))
    .limit(1);

  // The latest baseline-derived revision is the placement source (rule A).
  const [baselineRevision] = await db
    .select()
    .from(learnerAdaptiveProfiles)
    .where(
      and(
        eq(learnerAdaptiveProfiles.learnerId, learnerId),
        eq(learnerAdaptiveProfiles.revisionReason, "baseline"),
      ),
    )
    .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
    .limit(1);

  const [baselineSessionRow] = await db
    .select()
    .from(adaptiveBaselineSessions)
    .where(and(eq(adaptiveBaselineSessions.learnerId, learnerId), isNotNull(adaptiveBaselineSessions.finalizedAt)))
    .orderBy(desc(adaptiveBaselineSessions.finalizedAt))
    .limit(1);

  const [learnerRow] = await db
    .select({ gradeLevel: learners.gradeLevel })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);

  return {
    parentRows,
    teacherRows,
    therapistRows,
    iepRows,
    learnerProfileRow: learnerProfileRow ?? null,
    baselineRevision: baselineRevision ?? null,
    baselineSessionRow: baselineSessionRow ?? null,
    enrolledGrade: learnerRow?.gradeLevel ?? null,
  };
}

/**
 * Append any not-yet-ledgered evidence for the selected sources, then return
 * ALL evidence rows for those sources (persisted ids included).
 */
export async function materializeEvidence(
  db: any,
  args: { tenantId: string; learnerId: string; sources: SelectedSources },
): Promise<PersistedEvidence[]> {
  const { tenantId, learnerId, sources } = args;

  const extractedBySource = new Map<string, ExtractedEvidence[]>();
  for (const row of sources.parentRows) {
    extractedBySource.set(row.id, extractParentEvidence(row));
  }
  for (const row of sources.teacherRows) {
    extractedBySource.set(row.id, extractTeacherEvidence(row));
  }
  for (const row of sources.therapistRows) {
    extractedBySource.set(row.id, extractTherapistEvidence(row));
  }
  for (const row of sources.iepRows) {
    const extracted = extractIepEvidence(row);
    if (extracted.length) extractedBySource.set(extracted[0].sourceAssessmentId, extracted);
  }
  const baselineExtracted = extractBaselineEvidence({
    adaptiveProfileRow: sources.baselineRevision,
    learnerProfileRow: sources.learnerProfileRow,
    baselineSessionRow: sources.baselineSessionRow,
  });
  for (const e of baselineExtracted) {
    const list = extractedBySource.get(e.sourceAssessmentId) ?? [];
    list.push(e);
    extractedBySource.set(e.sourceAssessmentId, list);
  }

  const sourceIds = [...extractedBySource.keys()];
  if (sourceIds.length === 0) return [];

  const existing = await db
    .select()
    .from(assessmentEvidence)
    .where(
      and(
        eq(assessmentEvidence.learnerId, learnerId),
        inArray(assessmentEvidence.sourceAssessmentId, sourceIds),
      ),
    );
  const alreadyLedgered = new Set<string>(existing.map((r: any) => r.sourceAssessmentId));

  const toInsert: any[] = [];
  for (const [sourceId, records] of extractedBySource) {
    if (alreadyLedgered.has(sourceId)) continue;
    for (const r of records) {
      toInsert.push({
        tenantId,
        learnerId,
        sourceAssessmentId: r.sourceAssessmentId,
        sourceKind: r.sourceKind,
        contributorId: r.contributorId,
        contributorRole: r.contributorRole,
        contributorRelationship: r.contributorRelationship ?? null,
        discipline: r.discipline ?? null,
        constructId: r.constructId,
        domain: r.domain,
        evidenceKind: r.evidenceKind,
        value: r.value ?? null,
        scale: r.scale ?? null,
        knowledgeState: r.knowledgeState ?? null,
        setting: r.setting ?? null,
        frequency: r.frequency ?? null,
        independenceLevel: r.independenceLevel ?? null,
        promptsUsed: r.promptsUsed ?? [],
        administrationLanguage: r.administrationLanguage ?? null,
        responseMode: r.responseMode ?? null,
        instrumentName: r.instrumentName ?? null,
        instrumentVersion: r.instrumentVersion ?? null,
        itemId: r.itemId ?? null,
        validityFlags: r.validityFlags ?? [],
        sourceDocumentId: r.sourceDocumentId ?? null,
      });
    }
  }
  if (toInsert.length) {
    await db.insert(assessmentEvidence).values(toInsert);
  }

  const all = await db
    .select()
    .from(assessmentEvidence)
    .where(
      and(
        eq(assessmentEvidence.learnerId, learnerId),
        inArray(assessmentEvidence.sourceAssessmentId, sourceIds),
      ),
    );
  return all.map((row: any) => ({
    ...row,
    narrativeExample: undefined,
  })) as PersistedEvidence[];
}

function bundleHash(evidence: PersistedEvidence[]): string {
  const canonical = evidence
    .map((e) => ({ id: e.id, c: e.constructId, k: e.evidenceKind, v: e.value ?? null, s: e.setting ?? null }))
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

export interface SynthesisRunResult {
  revision: any;
  snapshot: any;
  evidenceCount: number;
  contributorSummary: Array<Record<string, unknown>>;
}

/**
 * The full synthesis run: select → materialize → snapshot → synthesize →
 * append revision (pending_review). Deterministic given the same sources.
 * With `skipIfUnchanged` (the automatic per-submission trigger, BD-2 item 1)
 * an evidence bundle identical to the latest snapshotted one appends NOTHING
 * — the run is idempotent per evidence set, so outbox redeliveries and
 * double-submits never stack duplicate pending revisions.
 */
export async function runProfileSynthesis(
  db: any,
  args: {
    tenantId: string;
    learnerId: string;
    requestedBy: string | null;
    now?: Date;
    skipIfUnchanged?: boolean;
  },
): Promise<SynthesisRunResult | { error: "no_evidence" } | { skipped: "unchanged" }> {
  const outcome:
    | (SynthesisRunResult & { revisionReason: string })
    | { error: "no_evidence" }
    | { skipped: "unchanged" } = await db.transaction((tx: any) =>
    synthesizeInTransaction(tx, args),
  );
  if ("error" in outcome || "skipped" in outcome) return outcome;
  const { revisionReason, ...result } = outcome;

  // Doc-04 rung 2: the pending revision IS the parent's review task — write
  // the durable brain_review notification so the home ladder can fire.
  // Best-effort by contract; never fails the synthesis — and so it runs
  // after the revision committed, outside the revision transaction.
  const { notifyProfileReviewPending } = await import("./brain-review-notifier.js");
  await notifyProfileReviewPending(db, {
    tenantId: args.tenantId,
    learnerId: args.learnerId,
    revisionId: result.revision.id,
    profileVersion: result.revision.profileVersion,
    revisionReason,
  });

  return result;
}

async function synthesizeInTransaction(
  db: any,
  args: {
    tenantId: string;
    learnerId: string;
    requestedBy: string | null;
    now?: Date;
    skipIfUnchanged?: boolean;
  },
): Promise<
  (SynthesisRunResult & { revisionReason: string }) | { error: "no_evidence" } | { skipped: "unchanged" }
> {
  // The revision writers' shared per-learner lock, taken FIRST: every read
  // below (the baseline revision, the latest version) happens under it.
  await db.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`adaptive_profile:${args.learnerId}`}))`);
  const now = args.now ?? new Date();
  const sources = await selectBundleSources(db, args);
  const evidence = await materializeEvidence(db, { ...args, sources });
  if (evidence.length === 0) return { error: "no_evidence" };

  // Idempotency for the automatic trigger (BD-2 item 1): an evidence bundle
  // whose content hash equals the latest snapshot's — i.e. nothing new since
  // the last synthesis — appends no snapshot and no revision.
  if (args.skipIfUnchanged) {
    const [latestSnap] = await db
      .select({ id: assessmentBundleSnapshots.id, contentHash: assessmentBundleSnapshots.contentHash })
      .from(assessmentBundleSnapshots)
      .where(
        and(
          eq(assessmentBundleSnapshots.tenantId, args.tenantId),
          eq(assessmentBundleSnapshots.learnerId, args.learnerId),
        ),
      )
      .orderBy(desc(assessmentBundleSnapshots.createdAt))
      .limit(1);
    if (latestSnap && latestSnap.contentHash === bundleHash(evidence)) {
      return { skipped: "unchanged" };
    }
  }

  const contributorSummary = [
    ...sources.parentRows.map((r: any) => ({
      contributorId: r.submittedBy,
      role: r.submitterRelationship === "caregiver" ? "caregiver" : "parent",
      relationship: r.submitterRelationship ?? "parent",
      sourceAssessmentId: r.id,
      completedAt: r.completedAt,
    })),
    ...sources.teacherRows.map((r: any) => ({
      contributorId: r.submittedBy,
      role: "teacher",
      relationship: r.teacherRole ?? "teacher",
      sourceAssessmentId: r.id,
      completedAt: r.completedAt,
    })),
    ...sources.therapistRows.map((r: any) => ({
      contributorId: r.submittedBy,
      role: "therapist",
      discipline: r.therapyDiscipline,
      sourceAssessmentId: r.id,
      completedAt: r.completedAt,
    })),
    ...sources.iepRows.map((r: any) => ({
      role: "official",
      sourceAssessmentId: `${r.id}:rev${r.revisionCounter ?? 0}`,
    })),
    ...(sources.baselineRevision
      ? [{ role: "learner", sourceAssessmentId: sources.baselineRevision.id, kind: "adaptive_baseline" }]
      : []),
  ];

  const synthesis = synthesizeProfileRevision({
    tenantId: args.tenantId,
    learnerId: args.learnerId,
    evidence,
    baselineRevision: sources.baselineRevision
      ? {
          id: sources.baselineRevision.id,
          profileVersion: sources.baselineRevision.profileVersion,
          enrolledGrade: sources.baselineRevision.enrolledGrade,
          targetCurriculumGrade: sources.baselineRevision.targetCurriculumGrade,
          academicPlacements: sources.baselineRevision.academicPlacements ?? {},
          accessProfile: sources.baselineRevision.accessProfile ?? {},
          cognitiveProfile: sources.baselineRevision.cognitiveProfile ?? {},
          prerequisiteGaps: sources.baselineRevision.prerequisiteGaps ?? [],
        }
      : null,
    enrolledGradeFallback: sources.enrolledGrade,
    now: now.toISOString(),
  });

  const [snapshot] = await db
    .insert(assessmentBundleSnapshots)
    .values({
      tenantId: args.tenantId,
      learnerId: args.learnerId,
      evidenceIds: evidence.map((e) => e.id),
      contentHash: bundleHash(evidence),
      selectionRules: synthesis.selectionRules,
      contributorSummary,
      missingEvidence: (synthesis.synthesisProfile as any).missingEvidence ?? [],
    })
    .returning();

  const [latest] = await db
    .select({ profileVersion: learnerAdaptiveProfiles.profileVersion })
    .from(learnerAdaptiveProfiles)
    .where(eq(learnerAdaptiveProfiles.learnerId, args.learnerId))
    .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
    .limit(1);

  const [revision] = await db
    .insert(learnerAdaptiveProfiles)
    .values({
      tenantId: args.tenantId,
      learnerId: args.learnerId,
      profileVersion: (latest?.profileVersion ?? 0) + 1,
      enrolledGrade: synthesis.enrolledGrade,
      targetCurriculumGrade: synthesis.targetCurriculumGrade,
      academicPlacements: synthesis.academicPlacements,
      accessProfile: synthesis.accessProfile,
      cognitiveProfile: synthesis.cognitiveProfile,
      accommodations: synthesis.accommodations,
      prerequisiteGaps: synthesis.prerequisiteGaps,
      evidenceProvenance: synthesis.evidenceProvenance,
      revisionReason: synthesis.revisionReason,
      bundleSnapshotId: snapshot.id,
      synthesisVersion: SYNTHESIS_VERSION,
      fieldProvenance: synthesis.fieldProvenance,
      synthesisProfile: synthesis.synthesisProfile,
      reviewStatus: "pending_review",
      ...measurementFactsFrom(sources.baselineRevision),
    })
    .returning();

  return {
    revision,
    snapshot,
    evidenceCount: evidence.length,
    contributorSummary,
    revisionReason: synthesis.revisionReason,
  };
}

/**
 * The measurement facts a non-measuring revision inherits from the baseline
 * revision whose placements it carries — copied verbatim (null stays null:
 * a legacy baseline's unknown date is never replaced by this write's), plus
 * the link to that revision. No baseline ⇒ nothing measured ⇒ all absent.
 *
 * The governed Speech / SEL sections (migration 0300) are measurement facts of
 * the baseline too: a synthesis re-reads adult evidence, it never re-measures
 * Speech / SEL, so it carries the baseline's sections verbatim (P03-W2
 * carry-forward) — never refreshed by a synthesis or an adult acknowledgement.
 */
/**
 * Automatic evidence-profile synthesis on `assessment.canonical_completed`
 * (BD-2 item 1). Runs the same synthesis the manual button triggers —
 * feature-gated by AIVO_FEATURE_EVIDENCE_PROFILE_SYNTHESIS exactly like the
 * route, idempotent per evidence set (`skipIfUnchanged`), and BEST-EFFORT:
 * the canonical submission is already committed, so a synthesis failure logs
 * and never un-succeeds it. The written revision stays `pending_review` —
 * approval remains a human act.
 */
export async function maybeAutoSynthesizeProfile(
  db: any,
  args: {
    tenantId: string;
    learnerId: string;
    requestedBy: string | null;
    log?: { warn?: (obj: unknown, msg?: string) => void; info?: (obj: unknown, msg?: string) => void };
  },
): Promise<void> {
  try {
    const { resolveEnterpriseFlags } = await import("@aivo/feature-flags");
    if (!resolveEnterpriseFlags(process.env).evidenceProfileSynthesis) return;
    const result = await runProfileSynthesis(db, {
      tenantId: args.tenantId,
      learnerId: args.learnerId,
      requestedBy: args.requestedBy,
      skipIfUnchanged: true,
    });
    if ("skipped" in result || "error" in result) return;
    args.log?.info?.(
      {
        learner_id: args.learnerId,
        revision_id: result.revision.id,
        profile_version: result.revision.profileVersion,
      },
      "auto_profile_synthesis_appended",
    );
  } catch (err: any) {
    args.log?.warn?.(
      { err_message: err?.message, learner_id: args.learnerId },
      "auto_profile_synthesis_failed",
    );
  }
}

export function measurementFactsFrom(baseline: any | null): Record<string, unknown> {
  if (!baseline) return {};
  return {
    assessedAt: baseline.assessedAt ?? null,
    assessmentStartedAt: baseline.assessmentStartedAt ?? null,
    assessmentMethod: baseline.assessmentMethod ?? null,
    calibrationVersion: baseline.calibrationVersion ?? null,
    discoveryCoverage: baseline.discoveryCoverage ?? null,
    estimatorVersion: baseline.estimatorVersion ?? null,
    measurementLineage: baseline.measurementLineage ?? null,
    speechProfile: baseline.speechProfile ?? null,
    selProfile: baseline.selProfile ?? null,
    measuredFromRevisionId: baseline.id,
  };
}
