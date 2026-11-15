/**
 * Internal service-to-service shared-secret resolution — single source of truth.
 *
 * Historically two env var names backed the SAME secret with different
 * precedence and dev fallbacks:
 *   - `INTERNAL_SERVICE_TOKEN` — billing / provisioning path (`x-service-token`),
 *     resolved as TOKEN || KEY, dev fallback "aivo-internal-dev-token".
 *   - `INTERNAL_SERVICE_KEY`   — comms invite path (`x-internal-key`),
 *     resolved as KEY only, dev fallback "aivo-internal-dev-key".
 *
 * Because the two paths keyed off different names, setting ONLY
 * `INTERNAL_SERVICE_TOKEN` made the billing call succeed but the comms invite
 * (and thus the first-admin email) fail silently — and vice-versa. This module
 * unifies both so EITHER name (with the same value) works end-to-end across
 * identity-svc, billing-svc, and comms-svc.
 *
 *   internalServiceToken()           the value a SENDER presents
 *   matchesInternalServiceToken(x)   a RECEIVER check — accepts any configured
 *                                    candidate (either env name; dev fallbacks
 *                                    only in local development)
 *   internalSenderSecret(name)       the value a SENDER presents for one named
 *                                    secret (dev fallback locally only)
 *   hasInternalServiceToken()        whether any candidate is configured (so a
 *                                    receiver can answer 503 "unconfigured" vs 401)
 *   matchesLegacyInternalSecret(x,e) a RECEIVER check for a route that accepts
 *                                    ONE specific value `e` (no broader)
 *
 * Both receiver checks compare in constant time (SHA-256 digests +
 * timingSafeEqual over every candidate, see ./timing-safe.ts): `===` and
 * Array.includes return at the first differing byte, so response time leaks
 * how much of a guessed secret was right (red team 2026-11-04, SEC-2).
 */
import { timingSafeEqualAny, timingSafeEqualString } from "./timing-safe.js";

/** Both legacy dev fallbacks are accepted in local development so neither path regresses. */
const DEV_FALLBACKS = ["aivo-internal-dev-token", "aivo-internal-dev-key"] as const;

export type InternalSecretEnvSource = Record<string, string | undefined>;

/**
 * True in a deployed environment: NODE_ENV or ENV (trimmed, any case) is
 * "production" or "staging", the boot-env contract's production-like set.
 * Everything else is local development, where the PUBLIC dev fallbacks
 * apply. A deployed service never sends or accepts them (deferred item X9:
 * the old `NODE_ENV === "production"` guard sent the public dev token from
 * staging, and some senders had no guard at all).
 */
export function isDeployedEnvironment(env: InternalSecretEnvSource = process.env): boolean {
  const names = [env.NODE_ENV, env.ENV].map((v) => (v ?? "").trim().toLowerCase());
  return names.includes("production") || names.includes("staging");
}

function isProd(): boolean {
  return isDeployedEnvironment(process.env);
}

/** The env names a sender reads, and the public dev value each falls back to locally. */
const SENDER_DEV_FALLBACK = {
  INTERNAL_SERVICE_TOKEN: DEV_FALLBACKS[0],
  INTERNAL_SERVICE_KEY: DEV_FALLBACKS[1],
  // ai-svc's internal bearer (tutor-svc, learning-svc, family-svc, ... -> ai-svc).
  INTERNAL_AI_TOKEN: "dev-tutor-svc-internal",
} as const;

export type InternalSecretName = keyof typeof SENDER_DEV_FALLBACK;

/**
 * The value a SENDER presents for ONE named secret: the configured
 * `env[name]`, else that name's public dev value in local development only,
 * else "" (a deployed service with the secret unset presents nothing, so the
 * receiver refuses the call; it never presents the public default). Use this
 * in place of `process.env.X || "aivo-internal-dev-..."`.
 */
export function internalSenderSecret(
  name: InternalSecretName,
  env: InternalSecretEnvSource = process.env,
): string {
  const configured = env[name];
  if (typeof configured === "string" && configured.length > 0) return configured;
  return isDeployedEnvironment(env) ? "" : SENDER_DEV_FALLBACK[name];
}

/** Env-configured secrets (both names), in sender-precedence order. */
function configured(): string[] {
  return [process.env.INTERNAL_SERVICE_TOKEN, process.env.INTERNAL_SERVICE_KEY].filter(
    (v): v is string => typeof v === "string" && v.length > 0,
  );
}

/** Every value a receiver will accept. Dev fallbacks apply only in local development. */
export function internalServiceTokenCandidates(): string[] {
  const set = new Set<string>(configured());
  if (!isProd()) for (const d of DEV_FALLBACKS) set.add(d);
  return [...set];
}

/**
 * The token a SENDER presents on `x-service-token` / `x-internal-key`. Prefers
 * `INTERNAL_SERVICE_TOKEN`, then `INTERNAL_SERVICE_KEY`, then the dev fallback
 * (empty in production and staging so service-to-service auth fails closed
 * when unconfigured).
 */
export function internalServiceToken(): string {
  return configured()[0] ?? (isProd() ? "" : DEV_FALLBACKS[0]);
}

/** True when at least one shared secret is configured (or a dev fallback applies). */
export function hasInternalServiceToken(): boolean {
  return internalServiceTokenCandidates().length > 0;
}

/**
 * RECEIVER check: the presented token matches a configured (or dev)
 * candidate. Constant time over every candidate; false for a missing, empty
 * or non-string value.
 */
export function matchesInternalServiceToken(presented: unknown): boolean {
  return timingSafeEqualAny(presented, internalServiceTokenCandidates());
}

/**
 * RECEIVER check for a route that historically accepted ONE specific
 * internal secret value (e.g. only `INTERNAL_SERVICE_KEY`, or a per-route
 * token with its own dev fallback). Keeps that route's exact accepted value,
 * no broader, but compares in constant time. False (never throws) when
 * either side is missing, empty or not a string, so an unconfigured secret
 * can never match an empty header.
 *
 * Receivers call this rather than timingSafeEqualString directly so the
 * internal-secret check has one seam (the signed service-token rollout in
 * PR #374 refuses the static secret here in its enforce mode).
 */
export function matchesLegacyInternalSecret(
  presented: unknown,
  expected: string | undefined | null,
): boolean {
  return timingSafeEqualString(presented, expected);
}
