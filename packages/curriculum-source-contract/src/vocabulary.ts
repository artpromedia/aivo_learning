/**
 * Closed vocabularies for curriculum source descriptors.
 *
 * Every vocabulary here is CLOSED: an out-of-vocabulary value fails
 * validation rather than degrading to a default. Connector kinds name the
 * retrieval/parsing shapes the platform is prepared to represent; whether
 * a SOURCE can actually execute is decided by the adapter registry in
 * @aivo/curriculum-sync (one adapter per sourceId) — the connector-create
 * API refuses a descriptor whose sourceId has no registered adapter, so a
 * kind with no adapter behind it can never run. Adapter kinds must be
 * members of this vocabulary (registry test in @aivo/curriculum-sync).
 */

/* ----------------------------- Connector kinds ------------------------- */

/**
 * Implemented connector kinds. `manual_upload` is the fully-human path
 * (a verified operator uploads an officially obtained publication and the
 * source-specific parser takes over) — it exists so authorities with no
 * lawful automated retrieval path are representable without inventing an
 * endpoint for them.
 */
export const CONNECTOR_KINDS = [
  "json_api",
  "downloadable_json",
  "csv",
  "xml",
  "html_publication",
  "pdf_publication",
  "one_roster",
  "manual_upload",
] as const;
export type ConnectorKind = (typeof CONNECTOR_KINDS)[number];

export const isConnectorKind = (v: unknown): v is ConnectorKind =>
  typeof v === "string" && (CONNECTOR_KINDS as readonly string[]).includes(v);

/* ----------------------------- Authority types ------------------------- */

/**
 * Who the authority IS. Projected onto the curriculum-alignment domain's
 * `curriculum_sources.authority_type` via
 * `alignmentAuthorityTypeFor` — every national/state/consortium authority is
 * a `jurisdiction` source there; `district_authority` maps to `district`.
 */
export const SOURCE_AUTHORITY_TYPES = [
  "national_ministry",
  "state_education_agency",
  "standards_consortium",
  "curriculum_agency",
  "examination_board",
  "district_authority",
] as const;
export type SourceAuthorityType = (typeof SOURCE_AUTHORITY_TYPES)[number];

export const isSourceAuthorityType = (v: unknown): v is SourceAuthorityType =>
  typeof v === "string" && (SOURCE_AUTHORITY_TYPES as readonly string[]).includes(v);

/**
 * Projection onto the existing curriculum-alignment vocabulary
 * (packages/db/src/schema/curriculum-alignment.ts `curriculum_sources.authority_type`:
 * jurisdiction | district | school | classroom_teacher | parent_homeschool | platform).
 */
export function alignmentAuthorityTypeFor(t: SourceAuthorityType): "jurisdiction" | "district" {
  return t === "district_authority" ? "district" : "jurisdiction";
}

/* --------------------------- Verification states ----------------------- */

/**
 * Mirrors `curriculum_sources.verification_status` exactly — verification is
 * a DATED HUMAN DECISION recorded there; this contract only carries the
 * state, it can never mint it.
 */
export const SOURCE_VERIFICATION_STATES = [
  "unverified",
  "verified",
  "disputed",
  "revoked",
] as const;
export type SourceVerificationState = (typeof SOURCE_VERIFICATION_STATES)[number];

export const isSourceVerificationState = (v: unknown): v is SourceVerificationState =>
  typeof v === "string" && (SOURCE_VERIFICATION_STATES as readonly string[]).includes(v);

/* ----------------------------- Refresh cadence ------------------------- */

export const REFRESH_CADENCES = ["daily", "weekly", "monthly", "quarterly", "manual"] as const;
export type RefreshCadence = (typeof REFRESH_CADENCES)[number];

export const isRefreshCadence = (v: unknown): v is RefreshCadence =>
  typeof v === "string" && (REFRESH_CADENCES as readonly string[]).includes(v);

/** Cadence → check interval in hours; `manual` never self-schedules. */
export const REFRESH_CADENCE_HOURS: Readonly<Record<RefreshCadence, number | null>> = {
  daily: 24,
  weekly: 24 * 7,
  monthly: 24 * 30,
  quarterly: 24 * 91,
  manual: null,
} as const;

/* ------------------------------ Media types ---------------------------- */

/** Media types with an implemented, bounded parse path. */
export const KNOWN_MEDIA_TYPES = [
  "application/json",
  "text/csv",
  "application/xml",
  "text/xml",
  "text/html",
  "application/pdf",
] as const;
export type KnownMediaType = (typeof KNOWN_MEDIA_TYPES)[number];

export const isKnownMediaType = (v: unknown): v is KnownMediaType =>
  typeof v === "string" && (KNOWN_MEDIA_TYPES as readonly string[]).includes(v);

/* ---------------------------- Checksum policy --------------------------- */

/**
 * Integrity policy for retrieved artifacts. `sha256` is the only implemented
 * policy: every artifact's SHA-256 is computed while streaming and stored on
 * the immutable artifact row. (Signature verification would be a new policy
 * value added WITH its implementation, never before it.)
 */
export const CHECKSUM_POLICIES = ["sha256"] as const;
export type ChecksumPolicy = (typeof CHECKSUM_POLICIES)[number];

export const isChecksumPolicy = (v: unknown): v is ChecksumPolicy =>
  typeof v === "string" && (CHECKSUM_POLICIES as readonly string[]).includes(v);

/* ------------------------------- Licensing ----------------------------- */

/**
 * License identifiers the platform knows how to reason about. SPDX ids where
 * one exists; `proprietary-agreement` requires `agreementReference`;
 * `public-domain` covers US-federal-data style sources. UNKNOWN license ids
 * FAIL CLOSED — see gates.ts.
 *
 * `rights-not-established` is the honest representation of an authority
 * whose rights evidence does not exist yet: it is a KNOWN identifier so the
 * source is representable in the registry, and it UNCONDITIONALLY blocks
 * sync (gates.ts) — never a permissive default.
 */
export const KNOWN_LICENSE_IDENTIFIERS = [
  "CC-BY-3.0-US",
  "CC-BY-4.0",
  "CC-BY-SA-4.0",
  "OGL-UK-3.0",
  "public-domain",
  "proprietary-agreement",
  "rights-not-established",
] as const;
export type KnownLicenseIdentifier = (typeof KNOWN_LICENSE_IDENTIFIERS)[number];

export const isKnownLicenseIdentifier = (v: unknown): v is KnownLicenseIdentifier =>
  typeof v === "string" && (KNOWN_LICENSE_IDENTIFIERS as readonly string[]).includes(v);

/* ------------------------------ Sync stages ----------------------------- */

/** Pipeline stages a sync run moves through, in order. */
export const SYNC_STAGES = ["check", "fetch", "parse", "normalize", "diff", "done"] as const;
export type SyncStage = (typeof SYNC_STAGES)[number];

export const isSyncStage = (v: unknown): v is SyncStage =>
  typeof v === "string" && (SYNC_STAGES as readonly string[]).includes(v);

/**
 * Sync-run statuses. Automation TERMINATES at `succeeded` (draft created,
 * NEEDS_REVIEW) — verification, approval and publication are human actions
 * recorded elsewhere and are deliberately unrepresentable here.
 */
export const SYNC_RUN_STATUSES = [
  "pending",
  "running",
  "unchanged",
  "succeeded",
  "blocked",
  "failed",
  "dead_letter",
] as const;
export type SyncRunStatus = (typeof SYNC_RUN_STATUSES)[number];

export const isSyncRunStatus = (v: unknown): v is SyncRunStatus =>
  typeof v === "string" && (SYNC_RUN_STATUSES as readonly string[]).includes(v);

/** What started a run. */
export const SYNC_RUN_TRIGGERS = ["schedule", "manual", "retry", "requeue"] as const;
export type SyncRunTrigger = (typeof SYNC_RUN_TRIGGERS)[number];

export const isSyncRunTrigger = (v: unknown): v is SyncRunTrigger =>
  typeof v === "string" && (SYNC_RUN_TRIGGERS as readonly string[]).includes(v);

/* ------------------------ Training-source cards ------------------------ */

/**
 * CLOSED classification vocabulary for training-source cards (CC-11). This
 * is the ONLY vocabulary a rights decision may use. Automation may SUGGEST
 * one of these; only an authorized rights reviewer's signed decision makes
 * it effective. `TRAINING_CANDIDATE` alone can ever pass the training
 * gate; `REFERENCE_OR_RAG_ONLY` and `EVALUATION_ONLY` can NEVER pass it.
 *
 * Twin literal of SOURCE_CARD_CLASSIFICATIONS in
 * @aivo/aivo-intelligence-contracts (model-program.ts) — both pin
 * SOURCE_CARD_CLASSIFICATIONS_DIGEST so drift on either side fails its
 * own suite (the packages cannot import each other).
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

export const isSourceCardClassification = (v: unknown): v is SourceCardClassification =>
  typeof v === "string" && (SOURCE_CARD_CLASSIFICATIONS as readonly string[]).includes(v);

/** sha256 over the canonical JSON array of SOURCE_CARD_CLASSIFICATIONS (twin pin). */
export const SOURCE_CARD_CLASSIFICATIONS_DIGEST =
  "sha256:82d639bc7019d6a6e6d18c59587ef2dd632abc3ab9f24bd0c24c4b38e4ec268e";

/** Rights hierarchy levels, broadest first. The NARROWEST applicable wins. */
export const SOURCE_CARD_LEVELS = [
  "collection",
  "document",
  "page_or_item",
  "embedded_asset",
] as const;
export type SourceCardLevel = (typeof SOURCE_CARD_LEVELS)[number];

export const isSourceCardLevel = (v: unknown): v is SourceCardLevel =>
  typeof v === "string" && (SOURCE_CARD_LEVELS as readonly string[]).includes(v);

/** Registry states of one card revision (derived from its decision events). */
export const SOURCE_CARD_STATES = [
  "awaiting_review",
  "pending_second_approval",
  "decided",
  "superseded",
  "revoked",
] as const;
export type SourceCardState = (typeof SOURCE_CARD_STATES)[number];

export const isSourceCardState = (v: unknown): v is SourceCardState =>
  typeof v === "string" && (SOURCE_CARD_STATES as readonly string[]).includes(v);

/** Append-only decision event kinds. */
export const SOURCE_CARD_DECISION_KINDS = ["classify", "revoke"] as const;
export type SourceCardDecisionKind = (typeof SOURCE_CARD_DECISION_KINDS)[number];

/** Tri-state permission facts. `unclear` is NEVER treated as permitted. */
export const RIGHTS_PERMISSION_STATUSES = ["permitted", "prohibited", "unclear"] as const;
export type RightsPermissionStatus = (typeof RIGHTS_PERMISSION_STATUSES)[number];

/** Tri-state obligation facts (attribution). */
export const RIGHTS_OBLIGATION_STATUSES = ["required", "not_required", "unclear"] as const;
export type RightsObligationStatus = (typeof RIGHTS_OBLIGATION_STATUSES)[number];

/** Tri-state restriction facts (share-alike, no-derivatives, trademark, robots/API). */
export const RIGHTS_RESTRICTION_STATUSES = ["applies", "does_not_apply", "unclear"] as const;
export type RightsRestrictionStatus = (typeof RIGHTS_RESTRICTION_STATUSES)[number];

/** Presence facts for child data / personal data (mirrors ml rights.py). */
export const DATA_PRESENCE_STATUSES = ["none", "possible", "present"] as const;
export type DataPresenceStatus = (typeof DATA_PRESENCE_STATUSES)[number];

/** Third-party material inside a source: excluded at extraction, or not yet resolved. */
export const THIRD_PARTY_EXCLUSION_STATUSES = ["excluded", "unresolved"] as const;
export type ThirdPartyExclusionStatus = (typeof THIRD_PARTY_EXCLUSION_STATUSES)[number];

/**
 * Who publishes the source. Extends SOURCE_AUTHORITY_TYPES (curriculum
 * authorities) with the publisher kinds open-content discovery meets.
 */
export const SOURCE_CARD_AUTHORITY_KINDS = [
  ...SOURCE_AUTHORITY_TYPES,
  "open_educational_publisher",
  "research_institution",
  "commercial_publisher",
  "nonprofit_organization",
  "community_platform",
  "individual_author",
  "aivo_internal",
] as const;
export type SourceCardAuthorityKind = (typeof SOURCE_CARD_AUTHORITY_KINDS)[number];

/**
 * Licence identifiers a card may carry. SPDX ids where they exist; the
 * last five are honest non-grants: `custom-terms` (verbatim terms
 * snapshotted, no SPDX id), `aivo-owner-attestation` (AIVO-authored
 * content), `commercial-grant` (a signed agreement — needs a reference),
 * `rights-not-established`, and `unknown` (the extractor could not tell).
 * Anything outside this list fails validation; `custom-terms`,
 * `rights-not-established` and `unknown` can never be TRAINING_CANDIDATE
 * without a NEW evidence version that resolves them.
 */
export const SOURCE_CARD_LICENCE_IDENTIFIERS = [
  "CC0-1.0",
  "CC-BY-3.0",
  "CC-BY-3.0-US",
  "CC-BY-4.0",
  "CC-BY-SA-3.0",
  "CC-BY-SA-4.0",
  "CC-BY-NC-3.0",
  "CC-BY-NC-4.0",
  "CC-BY-NC-SA-3.0",
  "CC-BY-NC-SA-4.0",
  "CC-BY-ND-4.0",
  "CC-BY-NC-ND-4.0",
  "OGL-UK-3.0",
  "OGL-Canada-2.0",
  "GFDL-1.3",
  "Apache-2.0",
  "MIT",
  "BSD-3-Clause",
  "public-domain",
  "custom-terms",
  "aivo-owner-attestation",
  "commercial-grant",
  "rights-not-established",
  "unknown",
] as const;
export type SourceCardLicenceIdentifier = (typeof SOURCE_CARD_LICENCE_IDENTIFIERS)[number];

export const isSourceCardLicenceIdentifier = (v: unknown): v is SourceCardLicenceIdentifier =>
  typeof v === "string" && (SOURCE_CARD_LICENCE_IDENTIFIERS as readonly string[]).includes(v);

/**
 * Licence identifiers whose TERMS make model training for a commercial
 * product impossible regardless of what an extractor typed into the
 * tri-state fields: non-commercial and no-derivatives families. A card
 * carrying one of these with `modelTraining: permitted` is contradictory
 * and fails validation.
 */
export const NONCOMMERCIAL_OR_NODERIVATIVES_LICENCES = [
  "CC-BY-NC-3.0",
  "CC-BY-NC-4.0",
  "CC-BY-NC-SA-3.0",
  "CC-BY-NC-SA-4.0",
  "CC-BY-ND-4.0",
  "CC-BY-NC-ND-4.0",
] as const;

/** Licence identifiers that are not grants at all. */
export const UNRESOLVED_LICENCE_IDENTIFIERS = [
  "custom-terms",
  "rights-not-established",
  "unknown",
] as const;

/**
 * Closed vocabulary of AUTOMATION issue codes. Automation may only raise
 * these (validation refuses unknown codes) — an extractor can flag, never
 * decide. Every code here is EMITTED by `cardIssues` from the card's own
 * evidence, so a validator can always check a recorded issue against the
 * facts; hierarchy problems (a missing, narrower or revoked parent) are not
 * single-card facts and are reported as GATE blockers (`hierarchyBlockers`
 * / `trainingInclusionBlockers`), never as issue codes.
 */
export const SOURCE_CARD_ISSUE_CODES = [
  "evidence.retrieval_missing",
  "evidence.licence_snapshot_missing",
  "evidence.http_not_ok",
  "licence.identifier_unresolved",
  "licence.ambiguous",
  "licence.rights_not_established",
  "licence.model_training_prohibited",
  "licence.model_training_unclear",
  "licence.noncommercial",
  "licence.commercial_unclear",
  "licence.redistribution_prohibited",
  "licence.redistribution_unclear",
  "licence.no_derivatives",
  "licence.share_alike",
  "licence.trademark_restricted",
  "licence.trademark_unclear",
  "licence.attribution_required",
  "terms.expired",
  "terms.not_yet_effective",
  "terms.no_effective_from",
  "third_party.unresolved",
  "third_party.excluded",
  "privacy.child_data_present",
  "privacy.child_data_possible",
  "privacy.personal_data_present",
  "privacy.personal_data_possible",
  "robots.disallows",
  "robots.unclear",
] as const;
export type SourceCardIssueCode = (typeof SOURCE_CARD_ISSUE_CODES)[number];

export const isSourceCardIssueCode = (v: unknown): v is SourceCardIssueCode =>
  typeof v === "string" && (SOURCE_CARD_ISSUE_CODES as readonly string[]).includes(v);

/**
 * Operator roles authorized to GRANT training eligibility (mirrors the
 * platform-admin intel RBAC `license.decide` capability: Platform Admin
 * and Legal/Compliance). Every other role may read; automation may only
 * suggest. Twin of RIGHTS_REVIEWER_ROLES in model-serving-svc.
 */
export const RIGHTS_REVIEWER_ROLES = ["legal-compliance", "platform-admin"] as const;
export type RightsReviewerRole = (typeof RIGHTS_REVIEWER_ROLES)[number];

export const isRightsReviewerRole = (v: unknown): v is RightsReviewerRole =>
  typeof v === "string" && (RIGHTS_REVIEWER_ROLES as readonly string[]).includes(v);
