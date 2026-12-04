/**
 * Fixture-route auth for iep-svc, mirroring identity-svc's
 * `lib/fixture-auth.ts`: `FIXTURE_AUTH_TOKEN` must be configured and
 * presented verbatim as `x-fixture-auth` on every request. Comparison is
 * over SHA-256 digests so it is constant-time regardless of length. A
 * missing/invalid header answers 404 at the call site, never 401/403, so
 * the route's existence is not disclosed.
 */
import crypto from "node:crypto";

export const FIXTURE_AUTH_HEADER = "x-fixture-auth";

export function fixtureAuthConfigured(): boolean {
  const token = process.env.FIXTURE_AUTH_TOKEN;
  return typeof token === "string" && token.length > 0;
}

export function fixtureAuthHeaderValid(headerValue: unknown): boolean {
  const expected = process.env.FIXTURE_AUTH_TOKEN;
  if (typeof expected !== "string" || expected.length === 0) return false;
  if (typeof headerValue !== "string" || headerValue.length === 0) return false;
  const presented = crypto.createHash("sha256").update(headerValue).digest();
  const configured = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(presented, configured);
}

/** Fixture routes register only under IEP_TEST_MODE=1 outside production. */
export function iepFixtureRoutesEnabled(): boolean {
  return (
    process.env.IEP_TEST_MODE === "1" &&
    process.env.NODE_ENV !== "production" &&
    process.env.AIVO_DEPLOY_ENV !== "production"
  );
}
