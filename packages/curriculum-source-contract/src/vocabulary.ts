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
