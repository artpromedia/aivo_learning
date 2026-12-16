/**
 * Staging fixture diagnostics (A1-Diag-1): when a refused lesson-shell prepare
 * may carry bounded reviewer quotes (`reviewFailureDetails`).
 *
 * Service authentication alone is not enough: `checkLearnerAccess` admits a
 * service caller for any learner, real or fixture. The quotes therefore need
 * the same verified-fixture boundary as every `/api/__test__/*` route:
 *
 *   - learning-svc is in fixture test mode (`LEARNING_TEST_MODE=1`, a
 *     non-empty `FIXTURE_AUTH_TOKEN`, and never `NODE_ENV=production`);
 *   - the request presents the fixture secret in `x-fixture-auth`, compared
 *     in constant time (sha256 digests, so length never leaks);
 *   - the caller is service-authenticated and asks with
 *     `x-fixture-diagnostics: 1`.
 *
 * Anything else, including every production pod, gets the ordinary refusal
 * with no quotes.
 */
import crypto from "node:crypto";

type HeaderBag = Record<string, string | string[] | undefined>;

/** learning-svc fixture test mode: on only outside production with a fixture secret. */
export function fixtureTestModeEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.LEARNING_TEST_MODE === "1" && env.NODE_ENV !== "production" && !!env.FIXTURE_AUTH_TOKEN;
}

/** Constant-time check of the `x-fixture-auth` header against FIXTURE_AUTH_TOKEN. */
export function fixtureAuthHeaderOk(headers: HeaderBag, env: NodeJS.ProcessEnv = process.env): boolean {
  const expected = env.FIXTURE_AUTH_TOKEN;
  const presented = headers["x-fixture-auth"];
  if (!expected || typeof presented !== "string" || presented.length === 0) return false;
  const presentedDigest = crypto.createHash("sha256").update(presented).digest();
  const expectedDigest = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(presentedDigest, expectedDigest);
}

/** True only for a verified staging fixture-diagnostic request (see the header). */
export function fixtureDiagnosticsAllowed(
  relationship: string | undefined,
  headers: HeaderBag,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return (
    relationship === "service" &&
    headers["x-fixture-diagnostics"] === "1" &&
    fixtureTestModeEnabled(env) &&
    fixtureAuthHeaderOk(headers, env)
  );
}
