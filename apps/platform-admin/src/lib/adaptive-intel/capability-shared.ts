/**
 * Adaptive Intelligence Operations — capability-registry contract + adapter
 * (design_handoff_aivo_day_one_intelligence ADMIN-CAP-01; data contract
 * "## Admin": capabilities[{cap, surface, locale, worker, state, fallback,
 * verifiedAt, owner}] ✱ verification receipts feed).
 *
 * Pure module (no server-only, no fetch) so the vitest suites exercise the
 * defensive rules directly — the same split model-readiness.ts uses.
 *
 * Honesty rules encoded here, by construction:
 *   · CLOSED state union — a state value outside the contract renders as
 *     `not-run` (unknown is unknown), never as a healthy default;
 *   · "a route's existence never renders green — states come from signed
 *     verification receipts" (copy deck): a row CLAIMING `live` without both
 *     an evidenceRef and a lastVerifiedAt is downgraded to `not-run`, and the
 *     downgrade is visible (`claimedState` + reason);
 *   · a wire document that does not look like the registry THROWS, so the
 *     read resolves to `unavailable` (adapter_error) instead of an
 *     empty-but-plausible table.
 */

export const CAPABILITY_STATES = [
  "live",
  "partial",
  "stale",
  "unavailable",
  "unsupported",
  "degraded",
  "not-run",
] as const;
export type CapabilityState = (typeof CAPABILITY_STATES)[number];

export interface CapabilityRow {
  capability: string;
  surface: string;
  /** Tutor or subject binding (wire: `tutor` or `subject`). */
  tutorSubject: string | null;
  gradeBand: string | null;
  locale: string | null;
  modality: string | null;
  worker: string | null;
  /** The state this console RENDERS (post-verification-downgrade). */
  state: CapabilityState;
  /** What the wire claimed, when it differs from `state` (audit trail). */
  claimedState: string | null;
  /** Why the rendered state differs from the claim, when it does. */
  stateReason: string | null;
  lastVerifiedAt: string | null;
  evidenceRef: string | null;
  fallback: string | null;
  owner: string | null;
  runbookRef: string | null;
}

const str = (v: unknown): string | null => {
  if (v == null) return null;
  const s = String(v).trim();
  return s.length > 0 ? s : null;
};

function isCapabilityState(v: unknown): v is CapabilityState {
  return typeof v === "string" && (CAPABILITY_STATES as readonly string[]).includes(v);
}

/** Map one wire row defensively. Never green-by-default. */
export function adaptCapabilityRow(raw: unknown): CapabilityRow {
  const row = (raw ?? {}) as Record<string, unknown>;
  const capability = str(row.capability);
  const surface = str(row.surface);
  if (!capability || !surface) {
    throw new Error("capability registry row lacks capability/surface identity");
  }
  const claimed = str(row.state);
  const evidenceRef = str(row.evidenceRef);
  const lastVerifiedAt = str(row.lastVerifiedAt);

  let state: CapabilityState;
  let stateReason: string | null = null;
  if (!isCapabilityState(claimed)) {
    // Unknown/missing state value → not-run. Unknown never renders as
    // healthy, 0%, or blank (doc 03).
    state = "not-run";
    stateReason = claimed == null ? "state_missing" : "state_unrecognized";
  } else if (claimed === "live" && (!evidenceRef || !lastVerifiedAt)) {
    // The rule from the copy deck, enforced structurally: green requires a
    // signed verification receipt. A live claim without one is unverified.
    state = "not-run";
    stateReason = "live_claim_without_verification_receipt";
  } else {
    state = claimed;
  }

  return {
    capability,
    surface,
    tutorSubject: str(row.tutor) ?? str(row.subject) ?? str(row.tutorSubject),
    gradeBand: str(row.gradeBand),
    locale: str(row.locale),
    modality: str(row.modality),
    worker: str(row.worker),
    state,
    claimedState: claimed !== state ? (claimed ?? null) : null,
    stateReason,
    lastVerifiedAt,
    evidenceRef,
    fallback: str(row.fallback),
    owner: str(row.owner),
    runbookRef: str(row.runbookRef),
  };
}

/** Adapt the whole registry document. Unrecognized shape → throw (unavailable). */
export function adaptCapabilityRegistry(w: unknown): CapabilityRow[] {
  const wire = w as { capabilities?: unknown; rows?: unknown } | null | undefined;
  const list = Array.isArray(wire?.capabilities)
    ? wire.capabilities
    : Array.isArray(wire?.rows)
      ? wire.rows
      : null;
  if (!list) {
    throw new Error("capability registry wire shape unrecognized");
  }
  return list.map(adaptCapabilityRow);
}

/**
 * State → console visual language (the intel consoles' IntelBadge tones,
 * mapped from the doc-03 token rules: red only for unavailable/blocked
 * infrastructure; slate for unknown/not-run; amber for stale/partial;
 * degraded names the fallback the user actually gets).
 */
export const CAPABILITY_STATE_META: Record<
  CapabilityState,
  { word: string; tone: "ok" | "warn" | "danger" | "neutral" | "info" }
> = {
  live: { word: "Live", tone: "ok" },
  partial: { word: "Partial", tone: "warn" },
  stale: { word: "Stale", tone: "warn" },
  unavailable: { word: "Unavailable", tone: "danger" },
  unsupported: { word: "Unsupported", tone: "neutral" },
  degraded: { word: "Degraded", tone: "warn" },
  "not-run": { word: "Not run", tone: "neutral" },
};

/** Distinct values for a filter facet, sorted, from the live rows. */
export function facetValues(
  rows: readonly CapabilityRow[],
  key: "surface" | "locale" | "modality" | "state",
): string[] {
  const values = new Set<string>();
  for (const row of rows) {
    const v = row[key];
    if (v) values.add(v);
  }
  return [...values].sort();
}
