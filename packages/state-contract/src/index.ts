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

/** i18n key root for a state's copy. Copy is never hardcoded in a component. */
export function copyKeyFor(id: StateId): string {
  return `states.${id}`;
}

export function isFailure(id: StateId): boolean {
  return STATES[id].kind === "failure";
}
