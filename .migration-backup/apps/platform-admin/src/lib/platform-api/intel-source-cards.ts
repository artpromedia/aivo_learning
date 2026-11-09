/**
 * Training-source cards (CC-11) — pure, isomorphic adapter pieces for the
 * Intelligence Operations consoles. No "server-only" poison so client
 * islands and the vitest suite can import them; the server reader in
 * ./intel.ts wraps `adaptSourceCardRows` in the shared OverviewSourceResult
 * discipline.
 *
 * Every field rendered by the consoles is a REAL registry column served by
 * model-serving-svc `/model-program/source-cards` (migration 0250). Absent
 * values stay null — never invented, never coerced to a plausible default.
 */

export const SOURCE_CARD_CLASSIFICATIONS = [
  "TRAINING_CANDIDATE",
  "REFERENCE_OR_RAG_ONLY",
  "KT_POLICY_RESEARCH_CANDIDATE",
  "EVALUATION_ONLY",
  "HOLD_RIGHTS_UNCLEAR",
  "REJECTED",
] as const;
export type SourceCardClassification = (typeof SOURCE_CARD_CLASSIFICATIONS)[number];

export const SOURCE_CARD_STATES = [
  "awaiting_review",
  "pending_second_approval",
  "decided",
  "superseded",
  "revoked",
] as const;
export type SourceCardState = (typeof SOURCE_CARD_STATES)[number];

export type RightsTriState = "permitted" | "prohibited" | "unclear";
export type RestrictionTriState = "applies" | "does_not_apply" | "unclear";
export type ObligationTriState = "required" | "not_required" | "unclear";
export type PresenceTriState = "none" | "possible" | "present";

export interface IntelSourceCardRow {
  cardId: string;
  sourceId: string;
  version: string;
  revision: number;
  level: string;
  parentSourceId: string | null;
  parentVersion: string | null;
  title: string;
  authorityName: string | null;
  authorityKind: string | null;
  rightsOwner: string | null;
  jurisdictionPath: string[];
  language: string | null;
  sourceUrl: string | null;
  assetUrl: string | null;
  licenceIdentifier: string | null;
  /** sha256 of the VERBATIM licence text snapshot (monospace, truncated in UI). */
  licenceSnapshotSha256: string | null;
  termsEffectiveFrom: string | null;
  termsEffectiveUntil: string | null;
  commercialUse: RightsTriState | null;
  modelTraining: RightsTriState | null;
  redistribution: RightsTriState | null;
  attribution: ObligationTriState | null;
  shareAlike: RestrictionTriState | null;
  noDerivatives: RestrictionTriState | null;
  trademarkRestrictions: RestrictionTriState | null;
  robotsOrApiTerms: RestrictionTriState | null;
  childData: PresenceTriState | null;
  personalData: PresenceTriState | null;
  retrievedAtUtc: string | null;
  contentSha256: string | null;
  httpStatus: number | null;
  evidenceUri: string | null;
  evidenceDigest: string | null;
  cardDigest: string | null;
  automationIssues: string[];
  suggestedClassification: SourceCardClassification | null;
  classification: SourceCardClassification | null;
  state: SourceCardState;
  /** The RECORDED flag (refreshed on decide/revoke/refresh). */
  trainingEligible: boolean;
  /**
   * The LIVE verdict from migration 0250's `training_source_card_ineligibility(id, now())`
   * — the same rule the manifest gate applies at INSERT. A lapsed grant
   * (decision or terms expiry) is `trainingEligible: true, trainingEligibleNow: false`.
   */
  trainingEligibleNow: boolean;
  /** Why the card may not enter a manifest right now (null = eligible now). */
  ineligibilityReason: string | null;
  discoveredBy: string | null;
  reviewer: string | null;
  reviewedAtUtc: string | null;
  reviewExpiresAtUtc: string | null;
  decisionCount: number | null;
  thirdPartyExclusionCount: number | null;
  importedAt: string | null;
  revokedAt: string | null;
}

const str = (v: unknown): string | null => (v == null || v === "" ? null : String(v));
const num = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const oneOf = <T extends string>(vocab: readonly T[], v: unknown): T | null =>
  typeof v === "string" && (vocab as readonly string[]).includes(v) ? (v as T) : null;
const TRI: readonly RightsTriState[] = ["permitted", "prohibited", "unclear"];
const RESTRICTION: readonly RestrictionTriState[] = ["applies", "does_not_apply", "unclear"];
const OBLIGATION: readonly ObligationTriState[] = ["required", "not_required", "unclear"];
const PRESENCE: readonly PresenceTriState[] = ["none", "possible", "present"];

function stringList(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x) => typeof x === "string") as string[];
  if (typeof v === "string") {
    try {
      const parsed = JSON.parse(v);
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * Adapt one registry row. Throws when the row is not a source-card row
 * (no id / source_id / state) so the reader resolves to `unavailable`
 * (adapter_error) instead of an empty-but-plausible inventory.
 */
export function adaptSourceCardRow(r: Record<string, unknown>): IntelSourceCardRow {
  const state = oneOf(SOURCE_CARD_STATES, r.state);
  if (!r.id || !r.source_id || !state) {
    throw new Error("not a source-card registry row");
  }
  return {
    cardId: String(r.id),
    sourceId: String(r.source_id),
    version: str(r.version) ?? "",
    revision: num(r.revision) ?? 1,
    level: str(r.level) ?? "unknown",
    parentSourceId: str(r.parent_source_id),
    parentVersion: str(r.parent_version),
    title: str(r.title) ?? String(r.source_id),
    authorityName: str(r.authority_name),
    authorityKind: str(r.authority_kind),
    rightsOwner: str(r.rights_owner),
    jurisdictionPath: stringList(r.jurisdiction_path),
    language: str(r.language),
    sourceUrl: str(r.source_url),
    assetUrl: str(r.asset_url),
    licenceIdentifier: str(r.licence_identifier),
    licenceSnapshotSha256: str(r.licence_snapshot_sha256),
    termsEffectiveFrom: str(r.terms_effective_from),
    termsEffectiveUntil: str(r.terms_effective_until),
    commercialUse: oneOf(TRI, r.commercial_use),
    modelTraining: oneOf(TRI, r.model_training),
    redistribution: oneOf(TRI, r.redistribution),
    attribution: oneOf(OBLIGATION, r.attribution),
    shareAlike: oneOf(RESTRICTION, r.share_alike),
    noDerivatives: oneOf(RESTRICTION, r.no_derivatives),
    trademarkRestrictions: oneOf(RESTRICTION, r.trademark_restrictions),
    robotsOrApiTerms: oneOf(RESTRICTION, r.robots_or_api_terms),
    childData: oneOf(PRESENCE, r.child_data),
    personalData: oneOf(PRESENCE, r.personal_data),
    retrievedAtUtc: str(r.retrieved_at_utc),
    contentSha256: str(r.content_sha256),
    httpStatus: num(r.http_status),
    evidenceUri: str(r.evidence_uri),
    evidenceDigest: str(r.evidence_digest),
    cardDigest: str(r.card_digest),
    automationIssues: stringList(r.automation_issues),
    suggestedClassification: oneOf(SOURCE_CARD_CLASSIFICATIONS, r.suggested_classification),
    classification: oneOf(SOURCE_CARD_CLASSIFICATIONS, r.classification),
    state,
    trainingEligible: r.training_eligible === true,
    // Absent column ⇒ NOT eligible now (an older registry that cannot
    // evaluate live eligibility never reads as eligible).
    trainingEligibleNow: r.training_eligible_now === true,
    ineligibilityReason: str(r.ineligibility_reason),
    discoveredBy: str(r.discovered_by),
    reviewer: str(r.reviewer),
    reviewedAtUtc: str(r.reviewed_at_utc),
    reviewExpiresAtUtc: str(r.review_expires_at_utc),
    decisionCount: num(r.decision_count),
    thirdPartyExclusionCount: num(r.third_party_exclusion_count),
    importedAt: str(r.imported_at),
    revokedAt: str(r.revoked_at),
  };
}

export function adaptSourceCardRows(wire: unknown): IntelSourceCardRow[] {
  const w = wire as { sourceCards?: unknown } | null;
  if (!w || !Array.isArray(w.sourceCards)) {
    throw new Error("not a source-card listing");
  }
  return w.sourceCards.map((r) => adaptSourceCardRow(r as Record<string, unknown>));
}

/** Cards that still need a human rights decision (the review queue). */
export function awaitingReview(rows: readonly IntelSourceCardRow[]): IntelSourceCardRow[] {
  return rows.filter((r) => r.state === "awaiting_review" || r.state === "pending_second_approval");
}

/**
 * Attention state for the rights inventory — derived from real columns only:
 * revoked, expired/expiring terms, an in-force review that has expired, or a
 * card awaiting a decision. `null` = nothing to flag.
 */
export function sourceCardAttention(
  row: IntelSourceCardRow,
  nowIso: string,
): { code: string; tone: "danger" | "warn" | "info" } | null {
  const today = nowIso.slice(0, 10);
  const soon = new Date(Date.parse(nowIso) + 30 * 86_400_000).toISOString().slice(0, 10);
  if (row.state === "revoked") return { code: "CARD_REVOKED", tone: "danger" };
  // Recorded eligible but not eligible NOW (0250's live rule): the grant or
  // the terms lapsed since the last refresh — the manifest gate already
  // refuses it; the console must not read it green.
  if (row.trainingEligible && !row.trainingEligibleNow) {
    return { code: `ELIGIBILITY_LAPSED:${row.ineligibilityReason ?? "unknown"}`, tone: "danger" };
  }
  if (row.termsEffectiveUntil && row.termsEffectiveUntil < today) return { code: "TERMS_EXPIRED", tone: "danger" };
  if (row.reviewExpiresAtUtc && Date.parse(row.reviewExpiresAtUtc) < Date.parse(nowIso)) {
    return { code: "REVIEW_EXPIRED", tone: "warn" };
  }
  if (row.termsEffectiveUntil && row.termsEffectiveUntil <= soon) return { code: "TERMS_EXPIRY_30D", tone: "warn" };
  if (row.state === "pending_second_approval") return { code: "AWAITING_SECOND_APPROVAL", tone: "warn" };
  if (row.state === "awaiting_review") return { code: "AWAITING_DECISION", tone: "info" };
  return null;
}
