/**
 * Shared guard for the staging fixture-control routes
 * (/api/__test__/mint-invite, /api/__test__/seed-account).
 *
 * These routes are only REGISTERED when FIXTURE_AUTH_TOKEN is configured
 * (non-empty), and every request must additionally present that exact value in
 * the `x-fixture-auth` header. A missing or wrong header answers
 * 404 {error:"Not found"} — byte-identical to the routes not existing at all,
 * so probing cannot distinguish "guarded" from "not registered".
 *
 * The header comparison is timing-safe: both sides are sha256-digested first
 * (fixed length, so crypto.timingSafeEqual never throws on length mismatch)
 * and the digests are compared with crypto.timingSafeEqual.
 *
 * The FIXTURE_AUTH_TOKEN value must NEVER appear in logs, responses, or the
 * database. This module is intentionally service-agnostic so the sibling
 * services' fixture surfaces can read the same way.
 */
import crypto from "node:crypto";

/** Header a fixture-control request must carry (value = FIXTURE_AUTH_TOKEN). */
export const FIXTURE_AUTH_HEADER = "x-fixture-auth";

/** Is FIXTURE_AUTH_TOKEN configured (non-empty)? Routes stay dark otherwise. */
export function fixtureAuthConfigured(): boolean {
  const token = process.env.FIXTURE_AUTH_TOKEN;
  return typeof token === "string" && token.length > 0;
}

/**
 * Does this request header carry exactly the configured FIXTURE_AUTH_TOKEN?
 * Fails closed on: unconfigured token, missing/empty/non-string header.
 */
export function fixtureAuthHeaderValid(headerValue: unknown): boolean {
  const expected = process.env.FIXTURE_AUTH_TOKEN;
  if (typeof expected !== "string" || expected.length === 0) return false;
  if (typeof headerValue !== "string" || headerValue.length === 0) return false;
  const presented = crypto.createHash("sha256").update(headerValue).digest();
  const configured = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(presented, configured);
}
