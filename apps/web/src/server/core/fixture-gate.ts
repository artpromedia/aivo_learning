/**
 * Triple gate for the web app's staging-only fixture routes
 * (`/api/__test__/*` — mobile E2E final delta, gaps A/C).
 *
 * Mirrors the four services' fixture-route posture (see
 * services/identity-svc/src/lib/fixture-auth.ts and
 * docs/ops/staging-fixture-routes.md), with ONE deliberate difference in the
 * anti-production axis:
 *
 *   1. `WEB_TEST_MODE === "1"` — shipped "0" in the base web-flags configmap;
 *      ONLY the staging kustomize overlay (infra/k8s/web/overlays/staging)
 *      flips it, and the production overlay re-pins "0".
 *   2. The resolved deploy environment is not production — hard refusal
 *      in code (`resolveDeployEnv` in @aivo/security/deploy-env). The
 *      services gate on NODE_ENV, but the web Dockerfile pins
 *      NODE_ENV=production in EVERY environment (the Next.js runtime
 *      requires it), so NODE_ENV cannot distinguish staging from production
 *      here. AIVO_DEPLOY_ENV ships "production" in the base configmap
 *      (fail-closed — an unpatched deployment refuses) and only the staging
 *      overlay sets "staging". An UNSET AIVO_DEPLOY_ENV under
 *      NODE_ENV=production is production (SEC-3, red team 2026-11-04: a pod
 *      that lost its configmap used to open these routes); only the explicit
 *      values development / test / staging / preview count as
 *      non-production. Local `next dev` (NODE_ENV=development) with the
 *      variable unset stays non-production.
 *   3. `x-fixture-auth` equals `FIXTURE_AUTH_TOKEN` — constant-time compare;
 *      mutating routes answer 404 on ANY mismatch so they stay
 *      indistinguishable from absent.
 *
 * The one deliberate exception to 404-indistinguishability is the status
 * probe's 401 (see the status route) — it unlocks no mutation and mirrors the
 * services' diagnostics contract.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { isProductionDeploy } from "@aivo/security/deploy-env";

export function webTestModeEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.WEB_TEST_MODE === "1" && !isProductionDeploy(env);
}

/**
 * Constant-time fixture-auth check: both sides are hashed to fixed-length
 * sha256 digests first so `timingSafeEqual` never throws on length mismatch
 * and the comparison leaks nothing about the token. The token value itself
 * is never logged.
 */
export function fixtureAuthOk(presented: unknown): boolean {
  const token = process.env.FIXTURE_AUTH_TOKEN;
  if (!token) return false;
  if (typeof presented !== "string" || presented.length === 0) return false;
  const a = createHash("sha256").update(presented).digest();
  const b = createHash("sha256").update(token).digest();
  return timingSafeEqual(a, b);
}

/** True when the request may reach a MUTATING fixture route (404 otherwise). */
export function fixtureRequestAllowed(req: Request): boolean {
  return webTestModeEnabled() && fixtureAuthOk(req.headers.get("x-fixture-auth"));
}
