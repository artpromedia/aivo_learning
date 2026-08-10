/**
 * API error and unavailable-state envelopes.
 *
 * Charter requirement: expose honest insufficient-bank, unsupported-locale,
 * unvalidated-modality, and unavailable states — never fabricated success.
 * These envelopes are the wire shape every core-plane API uses for the
 * non-success paths, so product surfaces can render truthful states without
 * parsing service-specific errors.
 */

import type { ReadinessState } from "./vocabulary.js";

/* ---------------------------- Error codes ----------------------------- */

/** Stable machine error codes shared across core-plane APIs. */
export const API_ERROR_CODES = [
  "validation-failed",
  "not-found",
  "conflict",
  "version-conflict",
  "unauthorized",
  "forbidden",
  "tenant-scope-violation",
  "rate-limited",
  "quota-exhausted",
  "dependency-unavailable",
  "internal",
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export interface ApiErrorEnvelope {
  error: {
    code: ApiErrorCode;
    /** Human-readable but non-localized; product plane owns localization. */
    message: string;
    /** Correlation id for observability lookup. */
    correlationId?: string;
    /** True when the same request may succeed on retry. */
    retryable: boolean;
    /** Structured details (field errors, conflicting versions, …). */
    details?: Record<string, unknown>;
  };
}

/* ------------------------- Unavailable states -------------------------- */

/** Fallback content posture accompanying a degraded/unavailable state. */
export const FALLBACK_KINDS = ["authored-fallback", "cached", "none"] as const;
export type FallbackKind = (typeof FALLBACK_KINDS)[number];

/**
 * Truthful non-ready state for a capability. `state` here is never `ready` —
 * a ready capability responds with its payload, not an envelope.
 */
export interface UnavailableStateEnvelope {
  unavailable: {
    /** One of the non-ready readiness states. */
    state: Exclude<ReadinessState, "ready">;
    capabilityId: string;
    reasonCodes: string[];
    /** RFC3339 timestamp since when the state has held, if known. */
    since?: string;
    /** Suggested retry interval when the state is expected to clear. */
    retryAfterSeconds?: number;
    fallback: FallbackKind;
  };
}
