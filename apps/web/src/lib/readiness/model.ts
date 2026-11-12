/**
 * Baseline Readiness Center view-model (ADR 0014, design boards 1b/1d,
 * docs/03-state-machines.md + docs/04-truth-conditions.md).
 *
 * PURE functions only: everything here maps the CANONICAL readiness
 * projection (assessment-svc `baseline-readiness-2.0`, fetched via
 * api.getBaselineReadiness) onto display states. Status strings render ONLY
 * from these enums — no free-text status claims (doc 04 CI-lint rule) — and
 * nothing in this module may override `canStart`/`canFinalize`.
 */
import type { BaselineReadiness, BaselineReadinessEntry } from "@/lib/api";

/** The 13 member/assessment statuses of design doc 03 (brief `Requirement/assessment status enum`). */
export const ASSESSMENT_STATUSES = [
  "not_invited",
  "invited",
  "accepted",
  "in_progress",
  "submitted_sync_pending",
  "submitted_sync_failed",
  "completed",
  "declined",
  "expired",
  "suspended",
  "revoked",
  "invalid",
  "waived",
] as const;
export type AssessmentStatus = (typeof ASSESSMENT_STATUSES)[number];

/** Banner state — the canonical 4 statuses plus the derived policy-block state (board 1a). */
export type ReadinessBannerState =
  | "ready"
  | "ready_optional_pending"
  | "waiting_for_required_inputs"
  | "needs_parent_decision"
  | "blocked_by_policy";

/** Requirement sources an organization (not the family) owns — parents cannot waive these. */
export const ORG_SOURCES = ["district", "school", "programme"] as const;
export function isOrgSource(source: string): boolean {
  return (ORG_SOURCES as readonly string[]).includes(source);
}

/** An entry still standing between the learner and the baseline. */
export function isUnmet(entry: BaselineReadinessEntry): boolean {
  return entry.completionStatus !== "completed" && entry.completionStatus !== "waived";
}

/**
 * Banner state: the canonical projection status, upgraded to
 * `blocked_by_policy` when any UNMET required entry is org-sourced — the
 * parent cannot clear those rows themselves, so the banner must route them to
 * the policy owner instead of pretending a parent action exists.
 */
export function bannerStateFor(readiness: BaselineReadiness): ReadinessBannerState {
  const status = readiness.status;
  if (status === "ready" || status === "ready_optional_pending") return status;
  const orgBlocked = readiness.required.some((e) => isUnmet(e) && isOrgSource(e.source));
  if (orgBlocked) return "blocked_by_policy";
  return status;
}

/** Count of unmet REQUIRED entries (the “Waiting for {n} required input(s)” number). */
export function unmetRequiredCount(readiness: BaselineReadiness): number {
  return readiness.required.filter(isUnmet).length;
}

/** The org label for the blocked_by_policy banner — first org-sourced unmet row wins. */
export function blockingOrgSource(readiness: BaselineReadiness): string | null {
  const row = readiness.required.find((e) => isUnmet(e) && isOrgSource(e.source));
  return row ? row.source : null;
}

// ---------------------------------------------------------------------------
// Gate rows
// ---------------------------------------------------------------------------

/** Visual state for a ReadinessGateList row icon: ✓ / ◐ / ✕ / waiting / waived. */
export type GateVisual = "done" | "syncing" | "attention" | "waiting" | "waived";

/**
 * Row icon from completionStatus + assessmentStatus (truth ladder, doc 04).
 * Precedence: canonical completion > waiver > invalidation/failed sync
 * (attention) > submitted-syncing > plain waiting.
 */
export function gateVisualFor(entry: BaselineReadinessEntry): GateVisual {
  if (entry.completionStatus === "completed") return "done";
  if (entry.completionStatus === "waived") return "waived";
  if (entry.completionStatus === "invalid") return "attention";
  switch (entry.assessmentStatus as AssessmentStatus) {
    case "submitted_sync_failed":
    case "declined":
    case "expired":
    case "suspended":
    case "revoked":
    case "invalid":
      return "attention";
    case "submitted_sync_pending":
      return "syncing";
    case "completed":
      // Canonical row exists but requirement-grade completion hasn't resolved
      // yet (e.g. respondent mismatch) — still waiting, never a fake ✓.
      return entry.syncStatus === "canonical_pending" ? "syncing" : "waiting";
    default:
      return entry.syncStatus === "canonical_pending" ? "syncing" : "waiting";
  }
}

/**
 * Evidence sync line (doc 04 rungs 6–7): 'Submitted — syncing' vs
 * 'Confirmed — counted ✓'. `none` = no claim rendered at all.
 */
export type SyncDisplay = "confirmed" | "syncing" | "sync_failed" | "none";

export function syncDisplayFor(entry: BaselineReadinessEntry): SyncDisplay {
  if (entry.completionStatus === "completed" && entry.syncStatus === "canonical_complete") {
    return "confirmed";
  }
  if (entry.assessmentStatus === "submitted_sync_failed") return "sync_failed";
  if (entry.assessmentStatus === "submitted_sync_pending" || entry.syncStatus === "canonical_pending") {
    return "syncing";
  }
  return "none";
}

// ---------------------------------------------------------------------------
// Requirement source chip (🔒 system | ★ parent | 🏛 district/school/programme)
// ---------------------------------------------------------------------------

export type SourceKind = "system" | "parent" | "org";

export function sourceKindFor(source: string): SourceKind {
  if (source === "parent") return "parent";
  if (isOrgSource(source)) return "org";
  return "system";
}

// ---------------------------------------------------------------------------
// Row actions
// ---------------------------------------------------------------------------

export interface GateRowActions {
  remind: boolean;
  replace: boolean;
  waive: boolean;
  reinstate: boolean;
}

const REMINDABLE: ReadonlySet<string> = new Set(["invited", "accepted", "in_progress", "expired"]);

/**
 * Which actions a row offers (board 1d). Waive is offered ONLY for
 * waiver-allowed, family-controlled (parent/system) rows — org policy rows
 * route to the policy owner instead (doc 02 “cannot waive; exception path
 * visible”). Reinstate is the reverse of waive. Remind/replace act on the
 * invitation behind a member-anchored, still-unmet row.
 */
export function gateRowActionsFor(entry: BaselineReadinessEntry): GateRowActions {
  const unmet = isUnmet(entry);
  const familyControlled = !isOrgSource(entry.source);
  const hasRequirementId = Boolean(entry.requirementId);
  return {
    remind: unmet && hasRequirementId && REMINDABLE.has(entry.assessmentStatus),
    replace:
      unmet &&
      hasRequirementId &&
      entry.relationshipId != null &&
      entry.assessmentStatus !== "not_invited",
    waive: unmet && hasRequirementId && entry.waiverAllowed && familyControlled,
    reinstate: entry.completionStatus === "waived" && hasRequirementId && familyControlled,
  };
}

// ---------------------------------------------------------------------------
// Blocker-code humanization (PII-safe machine codes → i18n key ids)
// ---------------------------------------------------------------------------

/** The server's PII-safe machine blocker codes (assessment-svc READINESS_BLOCKER_CODES). */
const BLOCKER_KEY_BY_CODE: Record<string, string> = {
  required_member_not_invited: "notInvited",
  required_invite_pending: "invitePending",
  required_assessment_incomplete: "assessmentIncomplete",
  required_member_declined: "declined",
  required_invite_expired: "inviteExpired",
  required_relationship_suspended: "suspended",
  required_relationship_revoked: "revoked",
  required_document_missing: "documentMissing",
  required_guardian_consent: "guardianConsent",
};

/** Readiness blocker: the guardian has not yet consented to the child's discovery (COPPA). */
export const GUARDIAN_CONSENT_BLOCKER = "required_guardian_consent";

/** True when the canonical projection says discovery waits on guardian consent. */
export function hasGuardianConsentBlocker(readiness: Partial<Pick<BaselineReadiness, "blockers">>): boolean {
  return Array.isArray(readiness.blockers) && readiness.blockers.some((b) => b.code === GUARDIAN_CONSENT_BLOCKER);
}

/** Deep link to the guardian-consent step of the discovery runner. */
export function guardianConsentHref(learnerId: string, learnerName: string): string {
  return `/onboarding/baseline-adaptive?learnerId=${encodeURIComponent(learnerId)}&name=${encodeURIComponent(learnerName)}&step=consent`;
}

/** i18n leaf under parent.readiness.blockers.* — unknown codes get the generic leaf. */
export function blockerKeyFor(code: string): string {
  return BLOCKER_KEY_BY_CODE[code] ?? "generic";
}

// ---------------------------------------------------------------------------
// Two-switches consequence preview (board G-01/G-07)
// ---------------------------------------------------------------------------

export interface ConsequencePreview {
  /** Unmet required inputs AIVO waits for right now. */
  currentWaiting: number;
  /** Unmet required inputs AIVO would wait for after the toggle. */
  nextWaiting: number;
  /** Total required (non-waived) rows right now / after. */
  currentRequired: number;
  nextRequired: number;
  /** True when the toggle changes nothing (already in the target state). */
  noop: boolean;
}

/**
 * Live consequence preview for the requirement toggle: “AIVO would wait for
 * N instead of M required inputs.” Computed from the CURRENT canonical
 * readiness — never from local optimistic state. `requirementId` may name a
 * row in required[] (turning optional) or optional[] (turning required).
 */
export function consequencePreviewFor(
  readiness: BaselineReadiness,
  requirementId: string,
  makeRequired: boolean,
): ConsequencePreview {
  const activeRequired = readiness.required.filter((e) => e.completionStatus !== "waived");
  const currentRequired = activeRequired.length;
  const currentWaiting = readiness.required.filter(isUnmet).length;

  const inRequired = readiness.required.find((e) => e.requirementId === requirementId) ?? null;
  const inOptional = readiness.optional.find((e) => e.requirementId === requirementId) ?? null;
  const row = inRequired ?? inOptional;

  let nextRequired = currentRequired;
  let nextWaiting = currentWaiting;
  let noop = true;

  if (row && makeRequired && !inRequired) {
    nextRequired = currentRequired + 1;
    nextWaiting = currentWaiting + (isUnmet(row) ? 1 : 0);
    noop = false;
  } else if (row && !makeRequired && inRequired && inRequired.completionStatus !== "waived") {
    nextRequired = currentRequired - 1;
    nextWaiting = currentWaiting - (isUnmet(inRequired) ? 1 : 0);
    noop = false;
  }

  return { currentWaiting, nextWaiting, currentRequired, nextRequired, noop };
}

// ---------------------------------------------------------------------------
// Hub joins — one truth for BOTH care-team hubs (G-01/G-07)
// ---------------------------------------------------------------------------

/**
 * Find the requirement entry (required first, then optional) anchored to a
 * given member userId, so hub rows show the CANONICAL evidence state instead
 * of the loose “contributed” badge. Returns null for non-requirement members
 * (those keep the badge with its explicit not-requirement-proof semantics).
 */
export function entryForMember(
  readiness: BaselineReadiness | null | undefined,
  memberUserId: string,
): { entry: BaselineReadinessEntry; required: boolean } | null {
  if (!readiness) return null;
  const req = readiness.required.find((e) => e.member?.id === memberUserId);
  if (req) return { entry: req, required: true };
  const opt = readiness.optional.find((e) => e.member?.id === memberUserId);
  if (opt) return { entry: opt, required: false };
  return null;
}

/** Requirement-bearing rows for the instrument-centric “Assessment contributors” section. */
export function contributorRows(
  readiness: BaselineReadiness,
): Array<{ entry: BaselineReadinessEntry; required: boolean }> {
  return [
    ...readiness.required.map((entry) => ({ entry, required: true })),
    ...readiness.optional
      .filter((entry) => entry.requirementId != null)
      .map((entry) => ({ entry, required: false })),
  ];
}

// ---------------------------------------------------------------------------
// Contributor next steps (FD-1): what an adult's submission counted toward
// ---------------------------------------------------------------------------

/** What a submitter's input counts toward, from their OWN requirement rows. */
export type ContributionCounted =
  | "required_confirmed"
  | "required_syncing"
  | "required_attention"
  | "optional"
  | "context_only";

/** The learner's readiness, as an adult contributor may see it. */
export type ContributorReadinessState = "ready" | "needs_decision" | "waiting";

export interface ContributionSummary {
  counted: ContributionCounted;
  state: ContributorReadinessState;
}

/**
 * The submitter's own row: assessment-svc already strips a contributor's
 * projection to their own entries; for a full-access reader the row is
 * matched by the member's role so another adult's row is never claimed.
 */
function ownEntry(
  entries: BaselineReadinessEntry[],
  role: string,
): BaselineReadinessEntry | null {
  const r = role.toLowerCase();
  return entries.find((e) => (e.member?.role ?? "").toLowerCase() === r) ?? null;
}

/**
 * One of the submitter's own obligations, as the canonical next action lists
 * them (`GET /next-action`, `obligations[]`).
 */
export interface OwnObligationForSummary {
  evidenceType: string;
  required: boolean;
  completionStatus: string;
  counted: boolean;
}

/**
 * `obligations` are the submitter's own, from the canonical next action.
 *
 * Readiness alone cannot answer for a requirement addressed to a whole role
 * ("any teacher"): until a submission is confirmed that row belongs to no
 * member, so a contributor's readiness carries no row for it. Reading only
 * readiness told a teacher whose REQUIRED submission was still syncing that
 * discovery "doesn't wait for it". The next action does name that requirement
 * as theirs, so it decides when readiness has no row of their own.
 */
export function contributionSummaryFor(
  readiness: BaselineReadiness,
  role: string,
  obligations: readonly OwnObligationForSummary[] | null = null,
): ContributionSummary {
  const state: ContributorReadinessState = readiness.canStart
    ? "ready"
    : readiness.status === "needs_parent_decision"
      ? "needs_decision"
      : "waiting";
  const required = ownEntry(readiness.required, role);
  if (required) {
    const visual = gateVisualFor(required);
    const counted: ContributionCounted =
      visual === "done"
        ? "required_confirmed"
        : visual === "attention"
          ? "required_attention"
          : "required_syncing";
    return { counted, state };
  }
  const owed = (obligations ?? []).find(
    (o) => o.required && o.evidenceType === `${role.toLowerCase()}_assessment` && o.completionStatus !== "waived",
  );
  if (owed) {
    const counted: ContributionCounted =
      owed.completionStatus === "completed" && owed.counted
        ? "required_confirmed"
        : owed.completionStatus === "invalid"
          ? "required_attention"
          : "required_syncing";
    return { counted, state };
  }
  if (ownEntry(readiness.optional, role)) return { counted: "optional", state };
  return { counted: "context_only", state };
}

// ---------------------------------------------------------------------------
// Learner hub (FD-1): "Discovery is ready"
// ---------------------------------------------------------------------------

/**
 * The learner sees the calm "Discovery is ready" card only when the server
 * says discovery can start AND that it hasn't finished. A projection without
 * the learner discovery state (older assessment-svc) never shows the card.
 */
export function learnerDiscoveryReady(readiness: BaselineReadiness | null | undefined): boolean {
  if (!readiness || readiness.canStart !== true) return false;
  const state = readiness.learnerDiscovery?.state;
  return state === "not_started" || state === "in_progress";
}
