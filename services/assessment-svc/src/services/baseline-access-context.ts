/**
 * Server-side access context for the adaptive baseline (P1 — AIVO-P1-08).
 *
 * Before this module the start path loaded exactly three things: the learners
 * row, an in-progress session, and the item-bank snapshot. A learner whose
 * finalised IEP says "read aloud" or whose approved adaptive profile records
 * partner-assisted response was served the identical run as everyone else —
 * the authorized adult evidence existed in the stores and shaped nothing.
 *
 * This loader reads the authoritative ACCESS sources available at start:
 *
 *   1. the latest APPROVED learner_adaptive_profiles revision (its
 *      accessProfile is the synthesized, human-approved access record);
 *   2. the official-record plane via the shared evidence-bundle loader:
 *      finalised iep_profiles accommodations PLUS human-reviewed official
 *      assessment_evidence rows (verified/reviewer-amended only, superseded
 *      and rejected excluded) — each contributing row is recorded in
 *      `sources` individually.
 *
 * ADR 0009 Rule A boundary, stated precisely: everything returned here is
 * PRESENTATION context — read-aloud, response mode, AAC — and is consumed by
 * item selection (the lightReading tie-break) and run provenance only. Nothing
 * here touches theta, and this module deliberately exposes no score-shaped
 * value. Missing evidence stays absent (`sources` records exactly which rows
 * informed the answer); it is never guessed.
 */
import { and, desc, eq } from "drizzle-orm";
import { learnerAdaptiveProfiles } from "@aivo/db";
import { loadOfficialEvidenceBundle } from "./evidence-bundle-loader.js";

export interface BaselineAccessContext {
  /** Adult/official evidence says items should be hearable, not read. */
  requiresReadAloud: boolean;
  /** Adult/official evidence indicates AAC / partner-assisted response. */
  requiresAAC: boolean;
  /** Response mode recorded on the approved profile revision, if any. */
  responseMode: string | null;
  /** Exactly which rows informed this context (provenance, persisted on the session). */
  sources: {
    profileRevisionId: string | null;
    profileVersion: number | null;
    iepProfileIds: string[];
    /** Reviewed official assessment_evidence rows that fed accommodations. */
    officialEvidenceIds: string[];
  };
}

export const EMPTY_ACCESS_CONTEXT: BaselineAccessContext = {
  requiresReadAloud: false,
  requiresAAC: false,
  responseMode: null,
  sources: {
    profileRevisionId: null,
    profileVersion: null,
    iepProfileIds: [],
    officialEvidenceIds: [],
  },
};

/** Coerce an IEP accommodation entry (string or object) to matchable text. */
function accommodationText(entry: unknown): string {
  if (typeof entry === "string") return entry;
  if (entry && typeof entry === "object") {
    const o = entry as Record<string, unknown>;
    return String(o.accommodation ?? o.name ?? o.title ?? o.description ?? "");
  }
  return "";
}

const READ_ALOUD_RE = /read[\s-]?aloud|text[\s-]?to[\s-]?speech|\btts\b|oral (?:presentation|administration|reading)|audio (?:support|presentation)|human reader/i;
const AAC_RE = /\baac\b|augmentative|communication (?:device|board)|partner[\s-]?assisted|speech[\s-]?generating/i;

/**
 * Pure derivation from IEP accommodation entries — exported for tests.
 * String-matching official accommodation phrasings is deliberately
 * conservative: it can only ADD supports, never remove or downgrade one.
 */
export function deriveAccessFromIepAccommodations(
  entries: readonly unknown[],
): { requiresReadAloud: boolean; requiresAAC: boolean } {
  let requiresReadAloud = false;
  let requiresAAC = false;
  for (const entry of entries) {
    const text = accommodationText(entry);
    if (READ_ALOUD_RE.test(text)) requiresReadAloud = true;
    if (AAC_RE.test(text)) requiresAAC = true;
  }
  return { requiresReadAloud, requiresAAC };
}

/** Pure derivation from an approved revision's accessProfile — exported for tests. */
export function deriveAccessFromProfileRevision(accessProfile: Record<string, unknown> | null | undefined): {
  requiresReadAloud: boolean;
  requiresAAC: boolean;
  responseMode: string | null;
} {
  const p = accessProfile ?? {};
  return {
    requiresReadAloud: p.requiresReadAloud === true || p.audioSupportRequired === true,
    requiresAAC: p.requiresAAC === true,
    responseMode: typeof p.responseMode === "string" && p.responseMode.trim() ? p.responseMode : null,
  };
}

/**
 * Load the learner's access context. Never throws: an unreadable source
 * degrades to the empty context (with a warning at the call site) rather than
 * blocking the baseline — access supports are additive, and a learner must
 * still be able to run with none recorded.
 */
export async function loadBaselineAccessContext(
  db: any,
  learnerId: string,
): Promise<BaselineAccessContext> {
  const [revision] = await db
    .select({
      id: learnerAdaptiveProfiles.id,
      profileVersion: learnerAdaptiveProfiles.profileVersion,
      accessProfile: learnerAdaptiveProfiles.accessProfile,
    })
    .from(learnerAdaptiveProfiles)
    .where(
      and(
        eq(learnerAdaptiveProfiles.learnerId, learnerId),
        eq(learnerAdaptiveProfiles.reviewStatus, "approved"),
      ),
    )
    .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
    .limit(1);

  // Official plane via the shared bundle loader: finalised iep_profiles plus
  // reviewed official evidence rows (verified/amended heads only).
  const bundle = await loadOfficialEvidenceBundle(db, learnerId);

  const fromRevision = deriveAccessFromProfileRevision(
    (revision?.accessProfile as Record<string, unknown>) ?? null,
  );
  const iepEntries = bundle.iepProfiles.flatMap((p) => p.accommodations);
  const officialAccommodations = bundle.evidence.filter((e) => e.kind === "accommodation");
  const fromIep = deriveAccessFromIepAccommodations([
    ...iepEntries,
    ...officialAccommodations.map((e) => e.text ?? ""),
  ]);

  return {
    requiresReadAloud: fromRevision.requiresReadAloud || fromIep.requiresReadAloud,
    requiresAAC: fromRevision.requiresAAC || fromIep.requiresAAC,
    responseMode: fromRevision.responseMode,
    sources: {
      profileRevisionId: revision ? String(revision.id) : null,
      profileVersion: revision ? Number(revision.profileVersion) : null,
      iepProfileIds: bundle.iepProfiles.map((p) => p.id),
      officialEvidenceIds: officialAccommodations.map((e) => e.id),
    },
  };
}
