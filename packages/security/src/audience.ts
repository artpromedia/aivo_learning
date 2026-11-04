/**
 * Access-token audience (red team 2026-11-04, SEC-2).
 *
 * Every access token identity-svc mints is signed with the one shared RS256
 * key, so before this change a token minted for the web app was accepted by
 * every service in the fleet, and so was any token minted for one service.
 * identity-svc now stamps `aud` on access tokens, and each service that
 * verifies a user bearer passes its own audience to `verifyJWT`:
 *
 *   verifyJWT(token, { audience: serviceAudience("tutor-svc") })
 *
 * Rollout (`AIVO_JWT_AUDIENCE_MODE`):
 *   accept   (default) a token whose `aud` is present and does not name the
 *            service is refused; a token with no `aud` (minted before the
 *            change, or by a BFF that does not stamp it yet) is accepted.
 *   enforce  a token with no `aud` is refused as well.
 *
 * Any other value is treated as `enforce` (fail closed) and warned about
 * once, so a typo can never silently widen what is accepted.
 */

/** Prefix shared by every AIVO audience value. */
export const AUDIENCE_PREFIX = "aivo:";

/** Audience of the customer web app (apps/web BFF). */
export const WEB_AUDIENCE = "aivo:web";

/** Audience of the platform admin console (apps/platform-admin BFF). */
export const PLATFORM_ADMIN_AUDIENCE = "aivo:platform-admin";

const SERVICE_NAME_RE = /^[a-z0-9][a-z0-9-]*$/;

/**
 * The audience a service requires on user bearer tokens: `aivo:<name>`,
 * where `<name>` is the service's directory under `services/`
 * (e.g. `serviceAudience("tutor-svc") === "aivo:tutor-svc"`).
 */
export function serviceAudience(name: string): string {
  const trimmed = typeof name === "string" ? name.trim() : "";
  if (!SERVICE_NAME_RE.test(trimmed)) {
    throw new Error(
      `serviceAudience: "${String(name)}" is not a service name (lowercase letters, digits and dashes)`,
    );
  }
  return `${AUDIENCE_PREFIX}${trimmed}`;
}

/**
 * Audiences carried by customer-plane access tokens: the web app plus every
 * service that verifies user bearer tokens, whether directly through
 * `verifyJWT`, through the shared Fastify hooks that call it
 * (`registerEnterpriseAuthHook` in @aivo/enterprise-core), or through the
 * Python verifiers that mirror it (ai-svc, brain-svc, curriculum-svc,
 * mastery-svc).
 *
 * Kept as a literal list on purpose: adding a service that verifies bearers
 * is a security decision. `tests/audience.test.ts` scans `services/` and
 * fails when a verifying service is missing here.
 */
export const CUSTOMER_ACCESS_AUDIENCES: readonly string[] = Object.freeze([
  WEB_AUDIENCE,
  "aivo:admin-svc",
  "aivo:ai-svc",
  "aivo:assessment-svc",
  "aivo:audit-svc",
  "aivo:billing-svc",
  "aivo:brain-svc",
  "aivo:comms-svc",
  "aivo:curriculum-svc",
  "aivo:data-governance-svc",
  "aivo:engagement-svc",
  "aivo:family-svc",
  "aivo:homework-svc",
  "aivo:identity-svc",
  "aivo:iep-svc",
  "aivo:integration-svc",
  "aivo:learning-svc",
  "aivo:mastery-svc",
  "aivo:math-recognizer-svc",
  "aivo:problem-session-svc",
  "aivo:recommendation-svc",
  "aivo:reports-svc",
  "aivo:research-svc",
  "aivo:responsible-ai-svc",
  "aivo:science-solver-svc",
  "aivo:speech-eval-svc",
  "aivo:status-page-svc",
  "aivo:subject-brain-svc",
  "aivo:tenant-svc",
  "aivo:tutor-svc",
]);

/**
 * Audiences carried by platform-plane access tokens (platform operators).
 * The platform admin console reaches a subset of the customer-plane services
 * through its BFF (identity, admin, billing, learning, audit, family,
 * assessment, tutor, status-page, integration, data-governance and ai;
 * model-serving-svc takes its own workload and delegation tokens instead).
 * Until each console route is mapped, this is the customer list plus
 * `aivo:platform-admin`.
 */
export const PLATFORM_ACCESS_AUDIENCES: readonly string[] = Object.freeze([
  ...CUSTOMER_ACCESS_AUDIENCES,
  PLATFORM_ADMIN_AUDIENCE,
]);

export type AudienceMode = "accept" | "enforce";

/** Environment variable that selects the audience rollout mode. */
export const AUDIENCE_MODE_ENV = "AIVO_JWT_AUDIENCE_MODE";

let warnedUnknownMode = false;

/**
 * Read `AIVO_JWT_AUDIENCE_MODE`: "accept" (the default when unset or empty)
 * or "enforce". An unrecognised value is treated as "enforce" and warned
 * about once.
 */
export function audienceMode(
  env: Record<string, string | undefined> = process.env,
): AudienceMode {
  const raw = (env[AUDIENCE_MODE_ENV] ?? "").trim().toLowerCase();
  if (raw === "" || raw === "accept") return "accept";
  if (raw === "enforce") return "enforce";
  if (!warnedUnknownMode) {
    warnedUnknownMode = true;
    console.warn(
      `[@aivo/security] ${AUDIENCE_MODE_ENV}="${raw}" is not "accept" or "enforce"; ` +
        `treating it as "enforce".`,
    );
  }
  return "enforce";
}

/** Error thrown when a token's `aud` does not satisfy the expected audience. */
export class TokenAudienceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TokenAudienceError";
  }
}

/**
 * Check a verified token's `aud` claim against the audience the caller
 * expects. Throws {@link TokenAudienceError} when:
 *   - `aud` is present (string or array) and does not include `expected`;
 *   - `aud` is present but is not a string or an array of strings;
 *   - `aud` is absent and `mode` is "enforce".
 * A token with no `aud` passes in "accept" mode.
 */
export function assertTokenAudience(
  aud: unknown,
  expected: string,
  mode: AudienceMode = audienceMode(),
): void {
  if (typeof expected !== "string" || expected.trim() === "") {
    throw new TokenAudienceError("verifyJWT: the audience option must be a non-empty string");
  }
  if (aud === undefined) {
    if (mode === "enforce") {
      throw new TokenAudienceError(
        `verifyJWT: token has no audience; "${expected}" is required (${AUDIENCE_MODE_ENV}=enforce)`,
      );
    }
    return;
  }
  const list = typeof aud === "string" ? [aud] : aud;
  if (!Array.isArray(list) || list.some((entry) => typeof entry !== "string")) {
    throw new TokenAudienceError("verifyJWT: token audience claim is malformed");
  }
  if (!list.includes(expected)) {
    throw new TokenAudienceError(`verifyJWT: token audience does not include "${expected}"`);
  }
}

/** Test-only: forget that the unknown-mode warning was printed. */
export function _resetAudienceWarnings(): void {
  warnedUnknownMode = false;
}
