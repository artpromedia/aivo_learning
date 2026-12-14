/**
 * @aivo/public-claims-contract — the ONE typed contract for governed public claims.
 *
 * Every compliance, capability, pricing, or scope statement that renders on a
 * public surface (marketing site, legal pages, Help Center, app-store listings,
 * localized catalogs) must trace to a PublicClaimRecord in
 * @aivo/public-claims-registry. This package defines:
 *
 *   - the closed claim status vocabulary and which statuses may render
 *   - the closed SOC 2 stage enum — ALL public SOC 2 wording is generated from
 *     it, never hand-written
 *   - the PublicClaimRecord shape (evidence refs, approvals, expiry, locales)
 *   - rendering rules: draft/evidence_pending never render, expired fails the
 *     build, a badge is never more affirmative than its evidence state
 *
 * External assurance (SOC 2 report, independent penetration test, external
 * accessibility audit, legal sign-off) can NEVER be marked complete from code:
 * upgrading a claim's status to independently_verified requires an evidenceRef
 * pointing at the real artifact, recorded by an authorized operator.
 */

/* ------------------------------- Status ------------------------------- */

export const CLAIM_STATUSES = [
  "draft",
  "evidence_pending",
  "verified",
  "independently_verified",
  "expired",
  "withdrawn",
] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

/** Statuses that public surfaces are allowed to render. */
export const RENDERABLE_CLAIM_STATUSES: readonly ClaimStatus[] = [
  "verified",
  "independently_verified",
] as const;

/* ------------------------------ Category ------------------------------ */

export const CLAIM_CATEGORIES = [
  "security_assurance",
  "privacy_compliance",
  "accessibility",
  "availability",
  "ai_governance",
  "data_protection",
  "pricing",
  "product_scope",
  "research",
  "testimonials",
  "app_availability",
] as const;
export type ClaimCategory = (typeof CLAIM_CATEGORIES)[number];

export const CLAIM_AUDIENCES = ["families", "educators", "districts", "public", "procurement"] as const;
export type ClaimAudience = (typeof CLAIM_AUDIENCES)[number];

export const CLAIM_SURFACES = [
  "marketing_web",
  "legal_pages",
  "trust_center",
  "help_center",
  "app_store",
  "play_store",
  "in_product",
  "seo_metadata",
] as const;
export type ClaimSurface = (typeof CLAIM_SURFACES)[number];

/* ------------------------------ Evidence ------------------------------ */

export const EVIDENCE_TYPES = [
  /** A report issued by an external examiner (SOC 2 report, pen-test summary, external ACR). */
  "external_report",
  /** A binding agreement (DPA, provider terms prohibiting training, district agreement). */
  "contract",
  /** Results we produced ourselves (AT test matrix, automated a11y runs). */
  "internal_test",
  /** A control that exists in code/infra and is verifiable at a file path. */
  "code_control",
  /** An operational artifact (backup restore logs, incident records). */
  "operational_record",
  /** Product-leadership approval of specific public copy (the design handoff). */
  "design_approval",
] as const;
export type EvidenceType = (typeof EVIDENCE_TYPES)[number];

/** Evidence states ordered from least to most affirmative, for badge gating. */
export const EVIDENCE_AFFIRMATION_ORDER = [
  "self_assessed",
  "planned",
  "in_progress",
  "contractual",
  "internally_tested",
  "independently_verified",
] as const;
export type EvidenceAffirmation = (typeof EVIDENCE_AFFIRMATION_ORDER)[number];

/* ------------------------------- SOC 2 -------------------------------- */

/**
 * Closed SOC 2 stage enum. All public SOC 2 wording is generated from this —
 * a surface that hand-writes SOC 2 copy fails the public-claims gate.
 * Advancing the stage requires an external_report evidenceRef; code cannot
 * mark the examination complete.
 */
export const SOC2_STAGES = ["not_started", "type2_in_progress", "type1_complete", "type2_complete"] as const;
export type Soc2Stage = (typeof SOC2_STAGES)[number];

export interface Soc2Wording {
  /** Short badge/chip form. */
  badge: string;
  /** One-sentence public statement. */
  statement: string;
  /** What must never be said at this stage. */
  prohibited: readonly string[];
}

export function soc2Wording(stage: Soc2Stage): Soc2Wording {
  switch (stage) {
    case "not_started":
      return {
        badge: "SOC 2 planned",
        statement: "A SOC 2 examination is planned but has not started. We do not claim SOC 2 status.",
        prohibited: ["SOC 2 certified", "SOC 2 compliant", "SOC 2 audited", "SOC 2 in progress"],
      };
    case "type2_in_progress":
      return {
        badge: "SOC 2 in progress",
        statement:
          "A SOC 2 Type II examination is in progress: the observation window is underway and the report is expected in Q4 2026. No completed SOC 2 report exists today.",
        prohibited: [
          "SOC 2 certified",
          "SOC 2 compliant",
          "SOC 2 audited",
          "SOC 2 aligned",
          "SOC 2 Type II report available",
          "SOC 2 Type I complete",
        ],
      };
    case "type1_complete":
      return {
        badge: "SOC 2 Type I",
        statement:
          "A SOC 2 Type I report has been issued, and a Type II examination is in progress. The Type I report is available to schools and districts under NDA.",
        prohibited: ["SOC 2 Type II complete", "SOC 2 certified", "SOC 2 compliant"],
      };
    case "type2_complete":
      return {
        badge: "SOC 2 Type II",
        statement: "A SOC 2 Type II report has been issued and is available to schools and districts under NDA.",
        prohibited: [],
      };
  }
}

/* ------------------------------- Record ------------------------------- */

/**
 * Reported numbers a claim may show. A surface reads them from the record; the
 * check-public-claims gate fails a pinned data file whose numbers differ.
 */
export interface ClaimFigures {
  /** Where the numbers come from, stated exactly. */
  source: string;
  /** What each series and row holds, so a reader can check a page against it. */
  note: string;
  /** Named series of rows of numbers. */
  series: Readonly<Record<string, readonly (readonly number[])[]>>;
}

export interface PublicClaimRecord {
  /** Stable machine id, kebab-case, exposed as data-claim-id in dev/test builds. */
  claimId: string;
  category: ClaimCategory;
  audience: readonly ClaimAudience[];
  surfaces: readonly ClaimSurface[];
  status: ClaimStatus;
  /** The exact approved public wording (English). Surfaces render this, not paraphrases. */
  publicText: string;
  /** Wordings that must never ship for this claim (the gate scans for them). */
  prohibitedAlternatives: readonly string[];
  /** Owning role (a function, not a person's name). */
  owner: string;
  /** Approval provenance refs, e.g. "design-handoff-2026-08-15". */
  approvers: readonly string[];
  /** Evidence pointers: repo paths, register row ids, or external artifact ids. */
  evidenceRefs: readonly string[];
  evidenceType: EvidenceType;
  /** Highest badge form this claim may take. */
  affirmation: EvidenceAffirmation;
  /** External party that validated the claim; null when none has. */
  independentValidator: string | null;
  effectiveAt: string;
  /** When the claim's factual basis was last confirmed; null if never. */
  verifiedAt: string | null;
  /** After this instant the claim is expired and the build fails. Null = no expiry. */
  expiresAt: string | null;
  nextReviewAt: string;
  /** Locales the claim is approved for. Locale texts live in localizedText. */
  locales: readonly string[];
  /** Approved renderings per locale (including en variants). The gate treats any other rendering as drift. */
  localizedText: Readonly<Record<string, readonly string[]>>;
  /** Caveat that must accompany the claim wherever it renders, or null. */
  disclosure: string | null;
  /** Whether an underlying report exists and how it can be obtained. */
  reportAvailability: "none" | "on_request_nda" | "public";
  /** Repo SHA at which this record was authored/last updated. */
  sourceSha: string;
  /** Reported numbers this claim may show; absent for a claim with none. */
  figures?: ClaimFigures;
}

/* ------------------------------- Rules -------------------------------- */

export function isExpired(record: PublicClaimRecord, now: Date): boolean {
  return record.expiresAt !== null && now.getTime() >= Date.parse(record.expiresAt);
}

/** Only verified / independently_verified, unexpired records may render publicly. */
export function mayRender(record: PublicClaimRecord, now: Date): boolean {
  if (!RENDERABLE_CLAIM_STATUSES.includes(record.status)) return false;
  return !isExpired(record, now);
}

/**
 * A badge may never be more affirmative than the record's evidence state.
 * Returns true when `requested` is at or below the record's ceiling.
 */
export function badgeWithinEvidence(record: PublicClaimRecord, requested: EvidenceAffirmation): boolean {
  const ceiling = EVIDENCE_AFFIRMATION_ORDER.indexOf(record.affirmation);
  const asked = EVIDENCE_AFFIRMATION_ORDER.indexOf(requested);
  return asked <= ceiling;
}

/** independently_verified requires a validator and an external_report evidence type. */
export function validateRecord(record: PublicClaimRecord): string[] {
  const problems: string[] = [];
  if (!CLAIM_STATUSES.includes(record.status)) problems.push(`unknown status ${record.status}`);
  if (!CLAIM_CATEGORIES.includes(record.category)) problems.push(`unknown category ${record.category}`);
  if (!EVIDENCE_TYPES.includes(record.evidenceType)) problems.push(`unknown evidenceType ${record.evidenceType}`);
  if (!EVIDENCE_AFFIRMATION_ORDER.includes(record.affirmation)) problems.push(`unknown affirmation ${record.affirmation}`);
  if (record.status === "independently_verified") {
    if (!record.independentValidator) problems.push("independently_verified requires independentValidator");
    if (record.evidenceType !== "external_report") problems.push("independently_verified requires external_report evidence");
  }
  if (record.affirmation === "independently_verified" && record.status !== "independently_verified") {
    problems.push("affirmation independently_verified requires status independently_verified");
  }
  if (record.status === "verified" && record.verifiedAt === null) problems.push("verified requires verifiedAt");
  if (record.status === "verified" && record.evidenceRefs.length === 0) problems.push("verified requires evidenceRefs");
  if (record.figures !== undefined) {
    const f = record.figures;
    if (!f || typeof f.source !== "string" || f.source.trim() === "") problems.push("figures requires a source");
    if (!f || typeof f.note !== "string" || f.note.trim() === "") problems.push("figures requires a note");
    const series = f && typeof f.series === "object" && f.series !== null ? Object.entries(f.series) : [];
    if (series.length === 0) problems.push("figures requires at least one series");
    for (const [name, rows] of series) {
      const ok =
        Array.isArray(rows) &&
        rows.length > 0 &&
        rows.every((row) => Array.isArray(row) && row.length > 0 && row.every((n) => typeof n === "number" && Number.isFinite(n)));
      if (!ok) problems.push(`figures series ${name} must be rows of finite numbers`);
    }
    if (!record.disclosure) problems.push("figures requires a disclosure");
  }
  if (!record.locales.includes("en")) problems.push("locales must include en");
  for (const locale of record.locales) {
    const texts = record.localizedText[locale];
    if (record.status === "verified" || record.status === "independently_verified") {
      if (!texts || texts.length === 0) problems.push(`renderable claim missing localizedText for ${locale}`);
    }
  }
  return problems;
}
