/**
 * Canonical official-evidence bundle loader.
 *
 * ONE read path for "what human-reviewed official IEP/504 evidence exists for
 * this learner", shared by the baseline access context and the AI-context
 * builders so no consumer re-implements the filters:
 *
 *   · assessment_evidence rows with contributorRole "official" and
 *     evidenceKind "official_iep_504";
 *   · verificationStatus verified_official | reviewer_amended ONLY — rejected
 *     review decisions are persisted history, never consumable evidence;
 *   · superseded rows excluded (a re-review appends a superseding row; the
 *     chain is resolved here so consumers see only current heads);
 *   · newest row per (documentSha256, ingestionItemId) — one head per
 *     reviewed claim even across replayed finalizes.
 *
 * Finalised iep_profiles ride along as summaries (the pre-cutover official
 * source) so consumers keep back-compat with both planes from one call.
 */
import { and, desc, eq } from "drizzle-orm";
import { assessmentEvidence, iepProfiles } from "@aivo/db";

export interface OfficialEvidenceRow {
  id: string;
  constructId: string;
  domain: string;
  /** Ingestion item kind (goal | service | accommodation | present_level). */
  kind: string | null;
  /** The reviewed text (reviewer-amended when applicable). */
  text: string | null;
  value: unknown;
  verificationStatus: string;
  sourceDocumentId: string | null;
  documentSha256: string | null;
  ingestionId: string | null;
  ingestionItemId: string | null;
  reviewerId: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
}

export interface FinalisedIepProfileSummary {
  id: string;
  accommodations: unknown[];
  goals: unknown[];
  disabilityCategories: unknown[];
  assistiveTechnology: unknown[];
  communicationSystem: string | null;
  gradeLevel: string | null;
}

export interface OfficialEvidenceBundle {
  /** Current-head reviewed official evidence rows, newest first. */
  evidence: OfficialEvidenceRow[];
  /** Finalised iep_profiles summaries (legacy official plane, back-compat). */
  iepProfiles: FinalisedIepProfileSummary[];
}

const CONSUMABLE_STATUSES = new Set(["verified_official", "reviewer_amended"]);

const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export async function loadOfficialEvidenceBundle(
  db: any,
  learnerId: string,
): Promise<OfficialEvidenceBundle> {
  // ALL official IEP/504 rows load (rejected included) because a rejected
  // re-review still supersedes the row it replaced — the chain must be
  // resolved over the full set before statuses are filtered.
  const rows = await db
    .select()
    .from(assessmentEvidence)
    .where(
      and(
        eq(assessmentEvidence.learnerId, learnerId),
        eq(assessmentEvidence.contributorRole, "official"),
        eq(assessmentEvidence.evidenceKind, "official_iep_504"),
      ),
    )
    .orderBy(desc(assessmentEvidence.createdAt));

  const supersededIds = new Set<string>(
    rows.map((r: any) => r.supersedesEvidenceId).filter((id: string | null): id is string => id != null),
  );

  const seenClaims = new Set<string>();
  const evidence: OfficialEvidenceRow[] = [];
  for (const r of rows) {
    if (supersededIds.has(r.id)) continue;
    if (!CONSUMABLE_STATUSES.has(r.verificationStatus ?? "")) continue;
    // One head per reviewed claim; rows without pins (none are written today)
    // stay individually keyed rather than collapsing into each other.
    const claimKey =
      r.documentSha256 && r.ingestionItemId ? `${r.documentSha256}|${r.ingestionItemId}` : r.id;
    if (seenClaims.has(claimKey)) continue;
    seenClaims.add(claimKey);
    const value = (r.value ?? {}) as Record<string, unknown>;
    evidence.push({
      id: r.id,
      constructId: r.constructId,
      domain: r.domain,
      kind: typeof value.kind === "string" ? value.kind : null,
      text: typeof value.text === "string" ? value.text : null,
      value: r.value,
      verificationStatus: r.verificationStatus,
      sourceDocumentId: r.sourceDocumentId ?? null,
      documentSha256: r.documentSha256 ?? null,
      ingestionId: r.ingestionId ?? null,
      ingestionItemId: r.ingestionItemId ?? null,
      reviewerId: r.reviewerId ?? null,
      reviewedAt: r.reviewedAt ? new Date(r.reviewedAt) : null,
      createdAt: new Date(r.createdAt),
    });
  }

  const profileRows = await db
    .select()
    .from(iepProfiles)
    .where(and(eq(iepProfiles.learnerId, learnerId), eq(iepProfiles.lifecycleState, "finalised")));

  return {
    evidence,
    iepProfiles: profileRows.map((p: any) => ({
      id: String(p.id),
      accommodations: asArray(p.accommodations),
      goals: asArray(p.goals),
      disabilityCategories: asArray(p.disabilityCategories),
      assistiveTechnology: asArray(p.assistiveTechnology),
      communicationSystem: p.communicationSystem ?? null,
      gradeLevel: p.gradeLevel ?? null,
    })),
  };
}
