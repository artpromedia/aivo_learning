/**
 * D01 §3 (contract C07) — what a consent row's server-resolved `binding`
 * lets a family surface SAY about the plan version a consent is bound to.
 *
 * The server is the one place staleness and readability are decided
 * (iep-svc `lib/consent-binding.ts` `describeConsentBinding`): this module
 * only translates that verdict into a view, and never re-derives it from
 * ids. Web (`FamilyConsent`, `AmendmentChangeCard`) and mobile
 * (`ParentIepReviewCanonical`) import the same function, so both platforms
 * agree on every branch:
 *
 *   - `waiting`    — `binding.state === "waiting"`: the bound version is the
 *                    plan's current record and a decision (or its effect) is
 *                    outstanding. The base version number is the server's
 *                    `binding.versionNumber`, never a guess.
 *   - `stale`      — `binding.state === "stale"`: the plan moved past the
 *                    bound version (`activeVersionId ≠ versionId`, a retired
 *                    version, or a drifted content pin). The server refuses a
 *                    GRANT (`CONSENT_BINDING_STALE`); decline and revoke are
 *                    not refused. The surface explains and offers a safe
 *                    return to the current record — never a silent apply.
 *   - `unreadable` — `binding === null` while the row still names a plan /
 *                    version / change: the stored reference did not resolve
 *                    inside the consent's own tenant + learner (foreign,
 *                    quarantined, or otherwise invalid). Nothing about that
 *                    record travels on the wire, so nothing about it is
 *                    shown — no version number, no plan reference — and the
 *                    verbatim consent text is what governs the decision.
 *   - `none`       — no verdict to show: the service predates the field
 *                    (`undefined`), the consent is plan-less (records
 *                    release, a pre-plan evaluation request), or the server
 *                    reports nothing outstanding (`state: null` — consent
 *                    closed, change applied / withdrawn / expired, or a
 *                    plan-bound consent with no version).
 */

/** The `binding` object as `ConsentWire.binding` carries it (see `@/lib/api/iepCanonical`). */
export interface ConsentBindingLike {
  planId: string;
  versionId: string | null;
  versionNumber: number | null;
  activeVersionId: string | null;
  activeVersionNumber: number | null;
  state: "waiting" | "stale" | null;
}

/** The consent-row fields this view reads. `binding` undefined = a service older than the field. */
export interface ConsentBindingSource {
  planId: string | null;
  versionId?: string | null;
  linkedRecommendationId?: string | null;
  binding?: ConsentBindingLike | null;
}

export type ConsentBindingView =
  | { kind: "waiting"; baseVersionNumber: number | null }
  | { kind: "stale"; baseVersionNumber: number | null; activeVersionNumber: number | null }
  | { kind: "unreadable" }
  | { kind: "none" };

/** True when the row names SOME plan / version / change reference at all. */
export function consentNamesReference(consent: ConsentBindingSource): boolean {
  return Boolean(consent.planId) || Boolean(consent.versionId) || Boolean(consent.linkedRecommendationId);
}

export function consentBindingView(consent: ConsentBindingSource): ConsentBindingView {
  const binding = consent.binding;
  if (binding === undefined) return { kind: "none" };
  if (binding === null) return consentNamesReference(consent) ? { kind: "unreadable" } : { kind: "none" };
  if (binding.state === "waiting") return { kind: "waiting", baseVersionNumber: binding.versionNumber };
  if (binding.state === "stale") {
    return { kind: "stale", baseVersionNumber: binding.versionNumber, activeVersionNumber: binding.activeVersionNumber };
  }
  return { kind: "none" };
}

/**
 * Apply a decision / revoke response row over the row already on screen.
 * The responses are the same consent-row shape the reads carry, `boundChange`
 * and `binding` included. A service older than either field omits it —
 * `undefined`, never `null` — and then the row keeps the value the list read
 * already returned (a real server field, not a guess) until the re-read
 * replaces the whole row. A server-sent `null` is honoured as-is.
 *
 * Pure and platform-neutral (D01 fix round 2): the web consent surfaces and
 * the mobile consent row apply the same rule, so no platform drops the
 * verdict a row was read with.
 */
export function mergeConsentRow<T extends { boundChange?: unknown; binding?: ConsentBindingLike | null }>(prev: T, row: T): T {
  const merged: T = { ...row };
  if (row.boundChange === undefined) merged.boundChange = prev.boundChange;
  if (row.binding === undefined) merged.binding = prev.binding;
  return merged;
}

/**
 * Refusal codes `POST /consents/:id/decision` and `POST /consents/:id/revoke`
 * answer with a guardian-facing sentence (iep-svc `CONSENT_REFUSALS`), which
 * the catalogs carry as reviewed copy under `errors.*` (see
 * `@/lib/errors/presentation`). Listed here so a surface can tell a refusal
 * that changed the ROW's standing (a re-read is due) from one that did not.
 */
export const CONSENT_DECISION_REFUSAL_CODES = Object.freeze([
  "CONSENT_DECISION_DENIED",
  "CONSENT_BINDING_STALE",
  "CONSENT_REFERENCE_INVALID",
] as const);

/**
 * Codes after which the row on screen may no longer match the server's
 * record (the plan moved, the reference was quarantined, or another decision
 * landed first), so the surface re-reads the chain — keeping the rows
 * mounted so a half-written revoke reason survives. A 403 denial changes
 * nothing about the row and needs no re-read.
 */
export function refusalWarrantsReread(code: string | undefined): boolean {
  return code === "CONSENT_BINDING_STALE" || code === "CONSENT_REFERENCE_INVALID" || code === "already_decided" || code === "not_granted";
}
