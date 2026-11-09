/**
 * @aivo/state-contract — the states a surface can be in.
 *
 * One vocabulary for web and native. Presentation differs (a sheet on a phone,
 * a dialog on a desktop); the MEANING and the RECOVERY ACTION do not. Analytics
 * and the visual-regression matrix key off these same ids, so "stale" in a
 * dashboard, in an event and in a fixture all refer to the same thing.
 *
 * Two rules the ids exist to enforce:
 *   · every failure state carries a real recovery action — no dead ends;
 *   · no screen renders a raw error string or a silently empty region.
 */

export const STATE_IDS = [
  "loading.initial",
  "loading.skeleton",
  "empty",
  "empty.noLearners",
  "empty.noRelationship",
  "perm.denied",
  "perm.restricted",
  "offline",
  "stale",
  "retry.pending",
  "saving",
  "sync.pending",
  "validation.error",
  "server.error",
  "conflict",
  "partial.success",
  "success.confirm",
  "confirm.destructive",
  "invite.expired",
  "access.revoked",
  "rate.limited",
  "session.expired",
] as const;

export type StateId = (typeof STATE_IDS)[number];

/**
 * Admin-surface states (docs/admin-enterprise-design 12). The unified 22 above
 * cover what any surface can be in; administering a platform adds vocabularies
 * of its own — permission transparency, data honesty, the mutation lifecycle,
 * background jobs and audit delivery. Same rules apply: every failure carries a
 * recovery action, and nothing renders a silently empty region.
 */
export const ADMIN_STATE_IDS = [
  // Permission transparency (gap A). `perm.denied`, `access.revoked` and
  // `session.expired` are reused from the unified list above.
  "perm.baseline",
  "perm.narrowed",
  "perm.readOnly",
  "perm.noConsole",
  "grant.expired",
  "grant.revoked",
  "perm.changedWhileOpen",
  // Multi-campus scope (admin-estate pass): the record exists and the caller
  // MAY read it — from a different campus in their own assignment set. The
  // one permission state whose answer is "switch scope", not "ask for
  // access"; rendered by ScopeMismatchNotice, never as a silent redirect.
  "perm.wrongScope",
  "stepup.required",
  "stepup.active",
  "stepup.expired",
  "env.wrong",
  "impersonating",
  "actingFor",
  "breakGlass",
  // Data honesty (gap B) — a failed read is NEVER a zero.
  "data.live",
  "data.stale",
  "data.partial",
  "data.estimated",
  "data.unavailable",
  // Mutation lifecycle (gap L). `saving`, `conflict`, `partial.success` etc.
  // cover the shared shapes; these are the admin-specific phases.
  "mutation.validating",
  "mutation.submitting",
  "mutation.accepted",
  "mutation.backgroundProcessing",
  "mutation.succeeded",
  "mutation.rolledBack",
  "mutation.timedOut",
  // Background jobs (imports / exports / syncs).
  "job.queued",
  "job.running",
  "job.ready",
  "job.failed",
  "job.partial",
  "job.cancelled",
  "job.expired",
  "job.awaitingReview",
  // Audit delivery (gap K) — pending and confirmed are different states, which
  // is the whole correction to the old "Every action is audited" banner.
  "audit.pending",
  "audit.confirmed",
  "audit.delayed",
  "audit.failed",
] as const;

export type AdminStateId = (typeof ADMIN_STATE_IDS)[number];

/** Every state id an admin surface may render: the shared 22 plus the admin set. */
export const ALL_ADMIN_STATE_IDS = [...STATE_IDS, ...ADMIN_STATE_IDS] as const;

/** How a state behaves, independent of how any one platform draws it. */
export interface StateSpec {
  id: StateId;
  /** Does the user need to do something to move on? */
  kind: "progress" | "empty" | "blocked" | "failure" | "confirmation";
  /** Must the surface offer a recovery affordance? Failures always must. */
  requiresRecovery: boolean;
  /** Announced to assistive tech when it replaces content. */
  announce: "polite" | "assertive" | "none";
  /** Analytics event name — stable, and identical on both platforms. */
  analytics: string;
}

const spec = (
  id: StateId,
  kind: StateSpec["kind"],
  requiresRecovery: boolean,
  announce: StateSpec["announce"],
): StateSpec => ({ id, kind, requiresRecovery, announce, analytics: `state.${id}` });

export const STATES: Readonly<Record<StateId, StateSpec>> = {
  "loading.initial": spec("loading.initial", "progress", false, "polite"),
  "loading.skeleton": spec("loading.skeleton", "progress", false, "none"),
  empty: spec("empty", "empty", true, "polite"),
  "empty.noLearners": spec("empty.noLearners", "empty", true, "polite"),
  "empty.noRelationship": spec("empty.noRelationship", "empty", true, "polite"),
  "perm.denied": spec("perm.denied", "blocked", true, "assertive"),
  "perm.restricted": spec("perm.restricted", "blocked", true, "polite"),
  offline: spec("offline", "failure", true, "polite"),
  stale: spec("stale", "failure", true, "polite"),
  "retry.pending": spec("retry.pending", "failure", true, "polite"),
  saving: spec("saving", "progress", false, "polite"),
  "sync.pending": spec("sync.pending", "progress", true, "polite"),
  "validation.error": spec("validation.error", "failure", true, "assertive"),
  "server.error": spec("server.error", "failure", true, "assertive"),
  conflict: spec("conflict", "failure", true, "assertive"),
  "partial.success": spec("partial.success", "failure", true, "assertive"),
  "success.confirm": spec("success.confirm", "confirmation", false, "polite"),
  "confirm.destructive": spec("confirm.destructive", "confirmation", true, "assertive"),
  "invite.expired": spec("invite.expired", "blocked", true, "assertive"),
  "access.revoked": spec("access.revoked", "blocked", true, "assertive"),
  "rate.limited": spec("rate.limited", "failure", true, "polite"),
  "session.expired": spec("session.expired", "blocked", true, "assertive"),
};

/**
 * Specs for the admin ids. Same shape as STATES; kept in a second map so
 * consumers that only render product surfaces don't take on the admin set.
 */
const adminSpec = (
  id: AdminStateId,
  kind: StateSpec["kind"],
  requiresRecovery: boolean,
  announce: StateSpec["announce"],
): Omit<StateSpec, "id"> & { id: AdminStateId } => ({
  id, kind, requiresRecovery, announce, analytics: `state.${id}`,
});

export const ADMIN_STATES: Readonly<Record<AdminStateId, ReturnType<typeof adminSpec>>> = {
  // Permission transparency. Baseline and the two step-up non-failure states
  // are chrome, not interruptions; everything that takes ability away is
  // blocked + assertive, and always says how to get it back.
  "perm.baseline": adminSpec("perm.baseline", "progress", false, "none"),
  "perm.narrowed": adminSpec("perm.narrowed", "blocked", false, "polite"),
  "perm.readOnly": adminSpec("perm.readOnly", "blocked", false, "polite"),
  "perm.noConsole": adminSpec("perm.noConsole", "blocked", true, "assertive"),
  "grant.expired": adminSpec("grant.expired", "blocked", true, "assertive"),
  "grant.revoked": adminSpec("grant.revoked", "blocked", true, "assertive"),
  "perm.changedWhileOpen": adminSpec("perm.changedWhileOpen", "blocked", true, "assertive"),
  // Blocked with a one-click remedy (switch campus); polite because the
  // notice is advisory — the operator chose to open a cross-campus link.
  "perm.wrongScope": adminSpec("perm.wrongScope", "blocked", true, "polite"),
  "stepup.required": adminSpec("stepup.required", "confirmation", true, "polite"),
  "stepup.active": adminSpec("stepup.active", "progress", false, "polite"),
  "stepup.expired": adminSpec("stepup.expired", "blocked", true, "assertive"),
  "env.wrong": adminSpec("env.wrong", "blocked", true, "assertive"),
  impersonating: adminSpec("impersonating", "progress", true, "assertive"),
  actingFor: adminSpec("actingFor", "progress", false, "polite"),
  breakGlass: adminSpec("breakGlass", "progress", true, "assertive"),
  // Data honesty. `data.unavailable` is a failure — it requires a retry
  // affordance, and it must never be drawn as a zero.
  "data.live": adminSpec("data.live", "progress", false, "none"),
  "data.stale": adminSpec("data.stale", "progress", false, "polite"),
  "data.partial": adminSpec("data.partial", "failure", true, "polite"),
  "data.estimated": adminSpec("data.estimated", "progress", false, "polite"),
  "data.unavailable": adminSpec("data.unavailable", "failure", true, "polite"),
  // Mutation lifecycle. Success copy only after server confirmation; accepted
  // means "started", not "done".
  "mutation.validating": adminSpec("mutation.validating", "progress", false, "polite"),
  "mutation.submitting": adminSpec("mutation.submitting", "progress", false, "polite"),
  "mutation.accepted": adminSpec("mutation.accepted", "progress", false, "polite"),
  "mutation.backgroundProcessing": adminSpec("mutation.backgroundProcessing", "progress", false, "polite"),
  "mutation.succeeded": adminSpec("mutation.succeeded", "confirmation", false, "polite"),
  "mutation.rolledBack": adminSpec("mutation.rolledBack", "confirmation", true, "assertive"),
  "mutation.timedOut": adminSpec("mutation.timedOut", "failure", true, "assertive"),
  // Jobs.
  "job.queued": adminSpec("job.queued", "progress", false, "polite"),
  "job.running": adminSpec("job.running", "progress", false, "polite"),
  "job.ready": adminSpec("job.ready", "confirmation", false, "polite"),
  "job.failed": adminSpec("job.failed", "failure", true, "assertive"),
  "job.partial": adminSpec("job.partial", "failure", true, "assertive"),
  "job.cancelled": adminSpec("job.cancelled", "confirmation", false, "polite"),
  "job.expired": adminSpec("job.expired", "blocked", true, "polite"),
  "job.awaitingReview": adminSpec("job.awaitingReview", "blocked", false, "polite"),
  // Audit delivery. `audit.failed` blocks further high-risk operations for the
  // operator until acknowledged — the strongest state in this file.
  "audit.pending": adminSpec("audit.pending", "progress", false, "polite"),
  "audit.confirmed": adminSpec("audit.confirmed", "confirmation", false, "polite"),
  "audit.delayed": adminSpec("audit.delayed", "progress", false, "polite"),
  "audit.failed": adminSpec("audit.failed", "failure", true, "assertive"),
};

/** i18n key root for a state's copy. Copy is never hardcoded in a component. */
export function copyKeyFor(id: StateId | AdminStateId): string {
  return `states.${id}`;
}

export function isFailure(id: StateId): boolean {
  return STATES[id].kind === "failure";
}

export function isAdminStateId(id: string): id is AdminStateId {
  return (ADMIN_STATE_IDS as readonly string[]).includes(id);
}

/* ------------------------------------------------------------------ */
/* Evidence freshness (design_handoff_main_brain doc 15)               */
/* ------------------------------------------------------------------ */

/**
 * Doc-15 evidence-freshness thresholds, shared by every surface that labels
 * evidence age (web brain kit, mobile) so the vocabulary cannot drift:
 * fresh < 24h · aging < 7d · stale ≥ 7d.
 */
export const EVIDENCE_FRESH_HOURS = 24;
export const EVIDENCE_AGING_DAYS = 7;
