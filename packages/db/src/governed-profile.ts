/**
 * Governing-revision selector — THE one answer every service gives to
 * "which learner_adaptive_profiles revision governs this learner right now?"
 * (four-area Discovery implementation contract §3).
 *
 * The rule: the newest revision whose review_status is 'approved', ordered by
 * profile_version DESC, tenant-scoped to the learner's tenant. Nothing else
 * governs. In particular:
 *
 *   - a pending_review or superseded revision NEVER displaces the governing
 *     one, however many of them are newer. The historic family-view reader
 *     took the 10 newest rows of ANY status and searched them for an approved
 *     row, so 10 newer non-approved revisions made it answer "no profile
 *     exists" while lessons kept using the approved one;
 *   - newer non-governing revisions are reported BESIDE the governing one
 *     (selectNewerRevisionContext, or selectNewestPendingRevision when only
 *     the pending one is needed), from their own queries, never mixed into
 *     the governing selection;
 *   - every query is tenant-scoped: a row carrying the same learner_id under
 *     another tenant is invisible here (contract §7).
 *
 * Queries are parameterised drizzle builders only (no string SQL); the two
 * `sql` fragments in selectNewerRevisionContext (a window count and an
 * ordering over a builder condition) interpolate only builder expressions,
 * whose values stay bound parameters.
 *
 * `selectRevisionForBaselineSession` answers "which revision did THIS
 * baseline session write?" through learner_adaptive_profiles
 * .source_baseline_session_id (migration 0296, unique when set). A session
 * finalized before 0296 has no linked row and answers `null` — the caller
 * decides its legacy fallback; nothing here guesses from created_at or
 * provenance text.
 */
import { and, desc, eq, gt, ne, sql } from "drizzle-orm";
import { learnerAdaptiveProfiles } from "./schema/adaptive.js";
import { consents } from "./schema/data-governance.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

/** One persisted learner_adaptive_profiles revision. */
export type LearnerAdaptiveProfileRevision = typeof learnerAdaptiveProfiles.$inferSelect;

/** The only review status that governs instruction. */
export const GOVERNING_REVIEW_STATUS = "approved" as const;

export interface GovernedProfileScope {
  /** The learner's own tenant (learners.tenant_id) — never a caller claim. */
  tenantId: string;
  learnerId: string;
}

/** Newer revisions that exist beside the governing one but do not govern. */
export interface NewerRevisionContext {
  /** Newest pending_review revision above the governing version, if any. */
  newestPending: { id: string; profileVersion: number; createdAt: Date } | null;
  /** Every non-approved revision above the governing version (pending or superseded). */
  newerNonGoverningCount: number;
}

/**
 * The governing revision: newest approved by profile_version, tenant-scoped.
 * `null` only when the learner truly has no approved revision in its tenant.
 */
export async function selectGoverningRevision(
  db: DbLike,
  scope: GovernedProfileScope,
): Promise<LearnerAdaptiveProfileRevision | null> {
  const [row] = await db
    .select()
    .from(learnerAdaptiveProfiles)
    .where(
      and(
        eq(learnerAdaptiveProfiles.tenantId, scope.tenantId),
        eq(learnerAdaptiveProfiles.learnerId, scope.learnerId),
        eq(learnerAdaptiveProfiles.reviewStatus, GOVERNING_REVIEW_STATUS),
        sql`EXISTS (SELECT 1 FROM discovery_brain_gate(${scope.tenantId}::uuid,${scope.learnerId}::uuid) gate
          WHERE NOT gate.managed OR gate.active_revision_id = ${learnerAdaptiveProfiles.id})`,
      ),
    )
    .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
    .limit(1);
  return (row as LearnerAdaptiveProfileRevision | undefined) ?? null;
}

type NewerScope = GovernedProfileScope & { governingVersion: number };

/** Rows of this learner in its tenant ABOVE the governing version. */
function newerThanGoverning(args: NewerScope) {
  return and(
    eq(learnerAdaptiveProfiles.tenantId, args.tenantId),
    eq(learnerAdaptiveProfiles.learnerId, args.learnerId),
    gt(learnerAdaptiveProfiles.profileVersion, args.governingVersion),
  );
}

/**
 * Only the newest pending_review revision above the governing version (one
 * query). For readers that report the pending revision but not the count —
 * the family view's 1.0 `newerPendingRevision`. Same rule as
 * `selectNewerRevisionContext(...).newestPending`, which is built on it.
 */
export async function selectNewestPendingRevision(
  db: DbLike,
  args: NewerScope,
): Promise<NewerRevisionContext["newestPending"]> {
  const [pending] = await db
    .select({
      id: learnerAdaptiveProfiles.id,
      profileVersion: learnerAdaptiveProfiles.profileVersion,
      createdAt: learnerAdaptiveProfiles.createdAt,
    })
    .from(learnerAdaptiveProfiles)
    .where(and(newerThanGoverning(args), eq(learnerAdaptiveProfiles.reviewStatus, "pending_review")))
    .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
    .limit(1);
  return pending
    ? {
        id: String(pending.id),
        profileVersion: Number(pending.profileVersion),
        createdAt: pending.createdAt as Date,
      }
    : null;
}

/**
 * What exists ABOVE the governing version, read by its own query (never a
 * bounded window shared with the governing selection): the newest pending
 * revision awaiting review and the count of non-approved newer revisions.
 * Pass `governingVersion: 0` when there is no governing revision to report
 * every non-approved revision.
 *
 * ONE statement, so both answers come from one snapshot: read as two
 * queries, a professional approving the pending revision between them made
 * the pair report a pending revision while counting none (the family view's
 * contract schema refuses that pair). The count is a window over every newer
 * non-approved row, taken before the LIMIT keeps only the newest pending one.
 */
export async function selectNewerRevisionContext(
  db: DbLike,
  args: NewerScope,
): Promise<NewerRevisionContext> {
  const isPending = eq(learnerAdaptiveProfiles.reviewStatus, "pending_review");
  const [row] = await db
    .select({
      id: learnerAdaptiveProfiles.id,
      profileVersion: learnerAdaptiveProfiles.profileVersion,
      createdAt: learnerAdaptiveProfiles.createdAt,
      reviewStatus: learnerAdaptiveProfiles.reviewStatus,
      newerNonGoverningCount: sql<number>`count(*) over ()`.mapWith(Number),
    })
    .from(learnerAdaptiveProfiles)
    .where(and(newerThanGoverning(args), ne(learnerAdaptiveProfiles.reviewStatus, GOVERNING_REVIEW_STATUS)))
    // Pending rows first, newest first: the kept row is the newest pending one when any exists.
    .orderBy(sql`(${isPending}) desc`, desc(learnerAdaptiveProfiles.profileVersion))
    .limit(1);
  if (!row) return { newestPending: null, newerNonGoverningCount: 0 };
  return {
    newestPending:
      row.reviewStatus === "pending_review"
        ? { id: String(row.id), profileVersion: Number(row.profileVersion), createdAt: row.createdAt as Date }
        : null,
    newerNonGoverningCount: Number(row.newerNonGoverningCount),
  };
}

/**
 * The revision a baseline session finalized into (source_baseline_session_id,
 * tenant-scoped like every read here). `null` for a session finalized before
 * migration 0296 linked revisions to sessions, or one not finalized yet — the
 * caller applies its own legacy rule, never this module.
 */
export async function selectRevisionForBaselineSession(
  db: DbLike,
  args: GovernedProfileScope & { sessionId: string },
): Promise<LearnerAdaptiveProfileRevision | null> {
  const [row] = await db
    .select()
    .from(learnerAdaptiveProfiles)
    .where(
      and(
        eq(learnerAdaptiveProfiles.tenantId, args.tenantId),
        eq(learnerAdaptiveProfiles.learnerId, args.learnerId),
        eq(learnerAdaptiveProfiles.sourceBaselineSessionId, args.sessionId),
      ),
    )
    .limit(1);
  return (row as LearnerAdaptiveProfileRevision | undefined) ?? null;
}

// ---------------------------------------------------------------------------
// Typed governing-profile lookup (Child-Profile Adaptive Teaching pack A07,
// shared by the Profile Visibility & Recap pack so EVERY instructional
// entrypoint — lesson prepare, homework helper, chat guards — answers the
// same four outcomes; moved here from learning-svc unchanged in behaviour).
//
//   approved                — the governing revision plus its required
//                             accommodations (with the authority that set them);
//   none_on_file            — truthfully no approved revision;
//   authority_withdrawn     — positive evidence the revision may not govern new
//                             processing (guardian requested changes; the
//                             latest child_data_collection consent withdrawn or
//                             expired). Never revived as "last known good";
//   temporarily_unavailable — the reads failed after one retry: callers return
//                             a recoverable state, never a plan missing its
//                             required accommodations.
// ---------------------------------------------------------------------------

/** Where a required accommodation's authority comes from (AccommodationEntry.source). */
export type RequiredAccommodationAuthority = "iep" | "therapist" | "parent" | "teacher" | "baseline" | "system";

export interface RequiredAccommodationSource {
  accommodation: string;
  authority: RequiredAccommodationAuthority;
}

export type GoverningProfileLookup =
  | {
      status: "approved";
      revision: LearnerAdaptiveProfileRevision;
      requiredAccommodations: string[];
      requiredAccommodationSources: RequiredAccommodationSource[];
    }
  | { status: "none_on_file" }
  | {
      status: "authority_withdrawn";
      reason: "guardian_changes_requested" | "consent_withdrawn" | "consent_expired";
      revisionId: string | null;
    }
  | { status: "temporarily_unavailable"; error: string };

export type GoverningProfileStatus = GoverningProfileLookup["status"];

const AUTHORITIES: ReadonlySet<string> = new Set(["iep", "therapist", "parent", "teacher", "baseline", "system"]);

// ---------------------------------------------------------------------------
// Governed accommodation entries — tolerant reads (D-D)
//
// The canonical entry is @aivo/pedagogy's AccommodationEntry
// `{ source, accommodation, required, confidence }`. Before the D-D fix,
// recommendation-svc's apply wrote approved additions as
// `{ token, source: "parent_approved_recommendation", required: false,
// recommendationId }`. learner_adaptive_profiles is APPEND-ONLY VERSIONED
// (schema/adaptive.ts): a revision's content is evidence a past lesson's
// instructional-context fingerprint committed to, so those rows are NOT
// rewritten in place. Every reader takes an entry's name through
// `accommodationNameOf` (canonical `accommodation`, else the legacy `token`),
// and the next revision a writer builds normalizes it forward
// (`canonicalAccommodationEntry`).
// ---------------------------------------------------------------------------

/** Confidence recorded for a legacy `{ token }` entry normalized forward (it carried none). */
export const LEGACY_ACCOMMODATION_ENTRY_CONFIDENCE = 0.5;

/**
 * Sources whose entries an approved recommendation may never remove: the
 * IEP and the school / clinical care team. Their accommodations change only
 * through their own channel (IEP amendment, care-team edit).
 */
export const PROFESSIONAL_ACCOMMODATION_SOURCES: ReadonlySet<string> = new Set(["iep", "teacher", "therapist"]);

/** The accommodation an entry names: canonical `accommodation`, else the legacy `token`; null when neither. */
export function accommodationNameOf(entry: unknown): string | null {
  if (!entry || typeof entry !== "object") return null;
  const e = entry as { accommodation?: unknown; token?: unknown };
  const name = typeof e.accommodation === "string" ? e.accommodation : typeof e.token === "string" ? e.token : null;
  return name && name.trim().length > 0 ? name : null;
}

/**
 * Matching key for an accommodation name: case-, spacing-, `_`/`-`
 * insensitive ("Read Aloud" ≡ "read_aloud"). The synthesizer writes adult
 * labels, recommendations carry snake_case tokens — both name one support.
 */
export function accommodationKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "_");
}

/** True when an entry is a never-remove contract: required, or IEP / school / clinical sourced. */
export function isProtectedAccommodationEntry(entry: unknown): boolean {
  if (!entry || typeof entry !== "object") return false;
  const e = entry as { required?: unknown; source?: unknown };
  return e.required === true || (typeof e.source === "string" && PROFESSIONAL_ACCOMMODATION_SOURCES.has(e.source));
}

/**
 * The canonical shape of a stored entry: a legacy `{ token }` row becomes
 * `{ source, accommodation, required, confidence }` (its other fields, e.g.
 * recommendationId, kept). A canonical entry is returned unchanged. Used by
 * writers building a NEW revision — never to rewrite a stored one.
 */
export function canonicalAccommodationEntry(entry: unknown): Record<string, unknown> | null {
  const name = accommodationNameOf(entry);
  if (name === null) return null;
  const e = entry as Record<string, unknown>;
  if (typeof e.accommodation === "string" && !("token" in e)) return e;
  const { token: _legacyToken, ...rest } = e;
  return {
    ...rest,
    // Unknown provenance is recorded as "system", the same fallback the
    // required-accommodation reader reports; never claimed as a person.
    source: typeof rest.source === "string" ? rest.source : "system",
    accommodation: name,
    required: rest.required === true,
    confidence: typeof rest.confidence === "number" ? rest.confidence : LEGACY_ACCOMMODATION_ENTRY_CONFIDENCE,
  };
}

/** Required (never-fade) accommodations recorded on a revision, with their authority. */
export function requiredAccommodationSourcesOf(revision: { accommodations?: unknown } | null): RequiredAccommodationSource[] {
  const entries = Array.isArray(revision?.accommodations)
    ? (revision!.accommodations as Array<{ accommodation?: unknown; required?: unknown; source?: unknown }>)
    : [];
  return entries
    .filter((a) => a && a.required === true && accommodationNameOf(a) !== null)
    .map((a) => ({
      accommodation: accommodationNameOf(a) as string,
      // An unrecognised source is recorded as "system" authority rather than
      // dropped: the requirement still governs, its provenance is reported.
      authority: (typeof a.source === "string" && AUTHORITIES.has(a.source) ? a.source : "system") as RequiredAccommodationAuthority,
    }))
    .sort((x, y) => x.accommodation.localeCompare(y.accommodation));
}

/** Required (never-fade) accommodation tokens recorded on a revision. */
export function requiredAccommodationsOf(revision: { accommodations?: unknown } | null): string[] {
  return requiredAccommodationSourcesOf(revision).map((a) => a.accommodation);
}

async function readGoverningOnce(db: DbLike, scope: GovernedProfileScope, now: Date): Promise<GoverningProfileLookup> {
  const revision = await selectGoverningRevision(db, scope);

  // Only the LATEST decision for the teaching-relevant purpose counts: a
  // re-grant after a withdrawal reopens processing; absence is legacy
  // (enforced upstream at build time), never a withdrawal.
  const [latestConsent] = await db
    .select({
      granted: consents.granted,
      revokedAt: consents.revokedAt,
      effectiveUntil: consents.effectiveUntil,
    })
    .from(consents)
    .where(and(eq(consents.subjectId, scope.learnerId), eq(consents.consentType, "child_data_collection")))
    .orderBy(desc(consents.createdAt))
    .limit(1);
  if (latestConsent) {
    if (latestConsent.granted === false || latestConsent.revokedAt) {
      return { status: "authority_withdrawn", reason: "consent_withdrawn", revisionId: revision?.id ?? null };
    }
    if (latestConsent.effectiveUntil && new Date(latestConsent.effectiveUntil).getTime() < now.getTime()) {
      return { status: "authority_withdrawn", reason: "consent_expired", revisionId: revision?.id ?? null };
    }
  }

  if (!revision) return { status: "none_on_file" };
  if (revision.guardianReviewStatus === "changes_requested") {
    return { status: "authority_withdrawn", reason: "guardian_changes_requested", revisionId: revision.id };
  }
  const requiredAccommodationSources = requiredAccommodationSourcesOf(revision);
  return {
    status: "approved",
    revision,
    requiredAccommodations: requiredAccommodationSources.map((a) => a.accommodation),
    requiredAccommodationSources,
  };
}

export async function lookupGoverningProfile(
  db: DbLike,
  scope: GovernedProfileScope,
  opts: { now?: Date; retries?: number } = {},
): Promise<GoverningProfileLookup> {
  const attempts = 1 + Math.max(0, opts.retries ?? 1);
  let lastError = "unknown";
  for (let i = 0; i < attempts; i++) {
    try {
      return await readGoverningOnce(db, scope, opts.now ?? new Date());
    } catch (err) {
      lastError = String(err);
    }
  }
  return { status: "temporarily_unavailable", error: lastError };
}
