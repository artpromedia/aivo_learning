/**
 * Official-record evidence materializer (ADR 0009 + WS7 cutover).
 *
 * Ingestion finalize turns every HUMAN-REVIEWED iep_ingestion_items row
 * (decision accepted | amended | rejected — pending items are skipped) into a
 * canonical `assessment_evidence` row with full official-record provenance:
 * the REAL stored source document (id + sha256), the exact ingestion item,
 * the reviewer, and the review timestamp. Rejected decisions ARE persisted
 * (verification_status "rejected") — review history is never silently
 * discarded; readiness/bundle consumers filter them out.
 *
 * Idempotency: `materialization_key` is a deterministic sha256 over the
 * decision content (document sha256, item id, decision, reviewed text hash,
 * reviewer, decidedAt), so a retried finalize re-derives identical keys and
 * every insert no-ops on the partial unique index
 * `uq_assessment_evidence_materialization`. A CHANGED review decision derives
 * a NEW key and appends a row that supersedes the prior head
 * (`supersedes_evidence_id`) — the ledger stays append-only.
 *
 * One `assessment_bundle_snapshots` row pins the non-rejected evidence ids
 * for the ingestion (content-hashed over sorted ids + document sha256, same
 * convention as evidence-ledger's bundleHash), reused verbatim on replay.
 */
import { createHash } from "node:crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { assessmentBundleSnapshots, assessmentEvidence } from "@aivo/db";

/** Deterministic extractor pin recorded on every materialized row (the
 *  ingestion tables carry no version fields today — bump on extractor changes). */
export const OFFICIAL_EXTRACTOR_VERSION = "iep-extractor/1";

/** Ingestion-item kind → shared construct-registry id. */
const CONSTRUCT_FOR_KIND: Record<string, string> = {
  accommodation: "IEP-ACCOMMODATIONS",
  goal: "IEP-GOALS",
  service: "IEP-SERVICES",
  present_level: "IEP-PRESENT-LEVELS",
};

/** Review decision → EVIDENCE_VERIFICATION_STATUSES member. */
const VERIFICATION_FOR_DECISION: Record<string, string> = {
  accepted: "verified_official",
  amended: "reviewer_amended",
  rejected: "rejected",
};

const OFFICIAL_DOMAIN = "official_record";

function sha256Hex(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

/** The reviewed text: an amended item carries the reviewer's edit, otherwise
 *  the extracted text stands (same rule as the review-contract projection). */
export function reviewedItemText(item: { decision: string; text: string; editedText?: string | null }): string {
  return item.decision === "amended" && item.editedText ? item.editedText : item.text;
}

/**
 * Deterministic idempotency key (64 hex chars — fits varchar(80)). Every
 * input is stored review state, so a retried finalize re-derives the exact
 * same key; any content change (decision, text, reviewer, decidedAt) yields
 * a new one.
 */
export function officialMaterializationKey(input: {
  documentSha256: string;
  ingestionItemId: string;
  decision: string;
  text: string;
  reviewerId: string | null;
  decidedAt: Date | null;
}): string {
  const decidedAtIso = input.decidedAt ? new Date(input.decidedAt).toISOString() : "";
  return sha256Hex(
    [
      input.documentSha256,
      input.ingestionItemId,
      input.decision,
      sha256Hex(input.text),
      input.reviewerId ?? "",
      decidedAtIso,
    ].join("|"),
  );
}

export interface MaterializeOfficialEvidenceResult {
  /** Rows appended by THIS call. */
  inserted: number;
  /** Reviewed items whose identical row already existed (idempotent replay). */
  replayed: number;
  /** Prior head rows a new row now supersedes (supersedesEvidenceId set). */
  superseded: number;
  /** Reviewed items with decision "rejected" (persisted, never bundled). */
  rejected: number;
  /** Pin of the current non-rejected evidence set; null when none exists. */
  bundleSnapshotId: string | null;
}

/**
 * Materialize the reviewed items of one ingestion into assessment_evidence
 * + one bundle snapshot. Call INSIDE the finalize transaction; safe to call
 * again on a retried finalize (all keys replay, the snapshot is reused).
 */
export async function materializeOfficialEvidence(
  tx: any,
  args: {
    ingestion: any;
    sourceDocument: any;
    items: any[];
    /** Finalizing caller — fallback attribution when an item has no decidedBy. */
    reviewerId: string | null;
    tenantId: string;
    learnerId: string;
  },
): Promise<MaterializeOfficialEvidenceResult> {
  const { ingestion, sourceDocument, items, tenantId, learnerId } = args;
  const now = new Date();
  const documentSha256: string = sourceDocument.sha256;
  const extractorVersion: string =
    ingestion.extractorVersion ?? ingestion.modelVersion ?? OFFICIAL_EXTRACTOR_VERSION;

  const reviewed = items.filter((it) => VERIFICATION_FOR_DECISION[it.decision] != null);
  if (reviewed.length === 0) {
    return { inserted: 0, replayed: 0, superseded: 0, rejected: 0, bundleSnapshotId: null };
  }

  // Prior rows for these (document, item) pairs — the replay/supersession
  // baseline. Newest-first so the head per item is the first non-rejected,
  // not-yet-superseded row.
  const prior = await tx
    .select()
    .from(assessmentEvidence)
    .where(
      and(
        eq(assessmentEvidence.learnerId, learnerId),
        eq(assessmentEvidence.documentSha256, documentSha256),
        inArray(
          assessmentEvidence.ingestionItemId,
          reviewed.map((it: any) => it.id),
        ),
      ),
    )
    .orderBy(desc(assessmentEvidence.createdAt));
  const priorByKey = new Map<string, any>(prior.map((r: any) => [r.materializationKey, r]));
  const supersededIds = new Set<string>(
    prior.map((r: any) => r.supersedesEvidenceId).filter((id: string | null): id is string => id != null),
  );
  const headForItem = (itemId: string): any | null =>
    prior.find(
      (r: any) =>
        r.ingestionItemId === itemId &&
        r.verificationStatus !== "rejected" &&
        !supersededIds.has(r.id),
    ) ?? null;

  let inserted = 0;
  let replayed = 0;
  let superseded = 0;
  let rejectedCount = 0;
  /** Non-rejected evidence ids current after this call — the bundle pin. */
  const bundleIds: string[] = [];

  for (const item of reviewed) {
    const verificationStatus = VERIFICATION_FOR_DECISION[item.decision];
    if (verificationStatus === "rejected") rejectedCount += 1;
    const text = reviewedItemText(item);
    const reviewerId = item.decidedBy ?? args.reviewerId ?? null;
    const decidedAt: Date | null = item.decidedAt ? new Date(item.decidedAt) : null;
    const materializationKey = officialMaterializationKey({
      documentSha256,
      ingestionItemId: item.id,
      decision: item.decision,
      text,
      reviewerId,
      decidedAt,
    });

    const existing = priorByKey.get(materializationKey);
    if (existing) {
      replayed += 1;
      if (verificationStatus !== "rejected") bundleIds.push(existing.id);
      continue;
    }

    // A different decision/content for the same reviewed claim appends a
    // superseding row — the old head stays forever.
    const head = headForItem(item.id);
    const supersedesEvidenceId = head && head.materializationKey !== materializationKey ? head.id : null;

    const rows = await tx
      .insert(assessmentEvidence)
      .values({
        tenantId,
        learnerId,
        sourceAssessmentId: ingestion.id,
        sourceKind: "iep_ingestion",
        contributorRole: "official",
        constructId: CONSTRUCT_FOR_KIND[item.kind] ?? "IEP-PRESENT-LEVELS",
        domain: OFFICIAL_DOMAIN,
        evidenceKind: "official_iep_504",
        value: { kind: item.kind, text, decision: item.decision },
        sourceDocumentId: sourceDocument.id,
        supersedesEvidenceId,
        ingestionId: ingestion.id,
        ingestionItemId: item.id,
        reviewerId,
        reviewedAt: decidedAt ?? now,
        documentSha256,
        extractorVersion,
        verificationStatus,
        materializationKey,
      })
      // Concurrent finalize safety: the partial unique index absorbs the
      // duplicate. The index PREDICATE must be spelled out (drizzle's `where`
      // key — `targetWhere` is not emitted for do-nothing) or Postgres cannot
      // infer uq_assessment_evidence_materialization.
      .onConflictDoNothing({
        target: assessmentEvidence.materializationKey,
        where: sql`${assessmentEvidence.materializationKey} IS NOT NULL`,
      })
      .returning({ id: assessmentEvidence.id });

    if (rows.length === 0) {
      // Lost a concurrent race — the identical row exists; recover its id.
      const [row] = await tx
        .select({ id: assessmentEvidence.id })
        .from(assessmentEvidence)
        .where(eq(assessmentEvidence.materializationKey, materializationKey))
        .limit(1);
      replayed += 1;
      if (verificationStatus !== "rejected" && row) bundleIds.push(row.id);
      continue;
    }

    inserted += 1;
    if (supersedesEvidenceId) superseded += 1;
    if (verificationStatus !== "rejected") bundleIds.push(rows[0].id);
  }

  if (bundleIds.length === 0) {
    return { inserted, replayed, superseded, rejected: rejectedCount, bundleSnapshotId: null };
  }

  // ONE snapshot pinning the evidence set (evidence-ledger bundleHash
  // convention: sha256 over the canonical serialization). A replayed finalize
  // re-derives the identical hash and reuses the existing pin.
  const sortedIds = [...bundleIds].sort();
  const contentHash = sha256Hex(JSON.stringify({ documentSha256, evidenceIds: sortedIds }));
  const [existingSnapshot] = await tx
    .select({ id: assessmentBundleSnapshots.id })
    .from(assessmentBundleSnapshots)
    .where(
      and(
        eq(assessmentBundleSnapshots.learnerId, learnerId),
        eq(assessmentBundleSnapshots.contentHash, contentHash),
      ),
    )
    .orderBy(desc(assessmentBundleSnapshots.createdAt))
    .limit(1);
  if (existingSnapshot) {
    return { inserted, replayed, superseded, rejected: rejectedCount, bundleSnapshotId: existingSnapshot.id };
  }

  const [snapshot] = await tx
    .insert(assessmentBundleSnapshots)
    .values({
      tenantId,
      learnerId,
      evidenceIds: sortedIds,
      contentHash,
      selectionRules: { source: "official_record_finalize", ingestionId: ingestion.id },
      contributorSummary: [
        { role: "official", sourceAssessmentId: ingestion.id, sourceDocumentId: sourceDocument.id },
      ],
    })
    .returning({ id: assessmentBundleSnapshots.id });

  return { inserted, replayed, superseded, rejected: rejectedCount, bundleSnapshotId: snapshot.id };
}
