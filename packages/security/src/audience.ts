/**
 * Access-token audience (red team 2026-11-04, SEC-2).
 *
 * Every access token is signed with the one shared RS256 key, so without an
 * audience a token minted for one consumer is accepted by every service.
 * Audiences are per PLANE for user tokens and per SERVICE for
 * service-to-service tokens:
 *
 *   aivo:customer   customer-plane user access tokens (identity-svc logins,
 *                   refreshes, SSO, impersonation; the web BFF re-mint)
 *   aivo:platform   platform-plane access tokens (platform operators; the
 *                   platform admin console BFF re-mint)
 *   aivo:<service>  a token minted for exactly one callee
 *
 * One plane audience keeps user tokens small (a list naming every service
 * made them about 2 KB and pushed the web session cookie to the 4 KB browser
 * limit) and, for user tokens, means the same thing as that list.
 *
 * Each service that verifies user bearers passes the audiences it accepts,
 * from {@link bearerAudiences}:
 *
 *   verifyJWT(token, { audience: bearerAudiences("tutor-svc") })
 *
 * which is its own `aivo:<service>`, `aivo:customer`, and `aivo:platform`
 * only for the services the platform admin console calls. The services and
 * that split live in one map, {@link BEARER_VERIFYING_SERVICES}.
 *
 * Rollout (`AIVO_JWT_AUDIENCE_MODE`):
 *   accept   (default) a token whose `aud` is present and names none of the
 *            accepted audiences is refused; a token with no `aud` (minted
 *            before the change, or by a BFF that does not stamp it yet) is
 *            accepted.
 *   enforce  a token with no `aud` is refused as well.
 *
 * Any other value is treated as `enforce` (fail closed) and warned about
 * once, so a typo can never silently widen what is accepted.
 */

/** Prefix shared by every AIVO audience value. */
export const AUDIENCE_PREFIX = "aivo:";

/** Audience of customer-plane user access tokens. */
export const CUSTOMER_PLANE_AUDIENCE = "aivo:customer";

/** Audience of platform-plane (platform operator) access tokens. */
export const PLATFORM_PLANE_AUDIENCE = "aivo:platform";

const SERVICE_NAME_RE = /^[a-z0-9][a-z0-9-]*$/;

/**
 * The audience of a token minted for one service: `aivo:<name>`, where
 * `<name>` is the service's directory under `services/`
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

export interface BearerVerifierPolicy {
  /**
   * True when the platform admin console calls this service with a
   * platform-plane token (derived from the `*_SVC_URL` peers that
   * apps/platform-admin reaches, including its support-view proxy).
   */
  readonly platformConsole: boolean;
}

/**
 * Every service under `services/` that verifies user bearer tokens, whether
 * directly through `verifyJWT`, through the shared Fastify hooks that call it
 * (`registerEnterpriseAuthHook`, `registerActiveRoleHook`), or through the
 * Python verifiers that mirror it (ai-svc, brain-svc, curriculum-svc,
 * mastery-svc). Kept literal on purpose: accepting bearers is a security
 * decision. `tests/audience.test.ts` scans `services/` and fails when a
 * verifying service is missing here, and ties `platformConsole` to the
 * services apps/platform-admin calls.
 */
export const BEARER_VERIFYING_SERVICES: Readonly<Record<string, BearerVerifierPolicy>> =
  Object.freeze({
    "admin-svc": { platformConsole: true },
    "ai-svc": { platformConsole: true },
    "assessment-svc": { platformConsole: true },
    "audit-svc": { platformConsole: true },
    "billing-svc": { platformConsole: true },
    "brain-svc": { platformConsole: false },
    "comms-svc": { platformConsole: false },
    "curriculum-svc": { platformConsole: false },
    "data-governance-svc": { platformConsole: true },
    "engagement-svc": { platformConsole: false },
    "family-svc": { platformConsole: true },
    "homework-svc": { platformConsole: false },
    "identity-svc": { platformConsole: true },
    "iep-svc": { platformConsole: false },
    "integration-svc": { platformConsole: true },
    "learning-svc": { platformConsole: true },
    "mastery-svc": { platformConsole: false },
    "math-recognizer-svc": { platformConsole: false },
    "problem-session-svc": { platformConsole: false },
    "recommendation-svc": { platformConsole: false },
    "reports-svc": { platformConsole: false },
    "research-svc": { platformConsole: false },
    "responsible-ai-svc": { platformConsole: false },
    "science-solver-svc": { platformConsole: false },
    "speech-eval-svc": { platformConsole: false },
    "status-page-svc": { platformConsole: true },
    "subject-brain-svc": { platformConsole: false },
    "tenant-svc": { platformConsole: false },
    "tutor-svc": { platformConsole: true },
  });

/**
 * The audiences a service accepts on user bearer tokens: its own
 * `aivo:<name>`, `aivo:customer`, and `aivo:platform` when the platform
 * admin console calls it. Throws for a service that is not in
 * {@link BEARER_VERIFYING_SERVICES}, so a new verifier has to be listed.
 */
export function bearerAudiences(name: string): readonly string[] {
  const own = serviceAudience(name);
  const policy = Object.prototype.hasOwnProperty.call(BEARER_VERIFYING_SERVICES, name)
    ? BEARER_VERIFYING_SERVICES[name]
    : undefined;
  if (!policy) {
    throw new Error(
      `bearerAudiences: "${name}" is not in BEARER_VERIFYING_SERVICES; add it (and whether the ` +
        "platform admin console calls it) before it verifies bearer tokens",
    );
  }
  return Object.freeze(
    policy.platformConsole
      ? [own, CUSTOMER_PLANE_AUDIENCE, PLATFORM_PLANE_AUDIENCE]
      : [own, CUSTOMER_PLANE_AUDIENCE],
  );
}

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

function expectedList(expected: string | readonly string[]): readonly string[] {
  const list = typeof expected === "string" ? [expected] : expected;
  if (
    !Array.isArray(list) ||
    list.length === 0 ||
    list.some((entry) => typeof entry !== "string" || entry.trim() === "")
  ) {
    throw new TokenAudienceError(
      "verifyJWT: the audience option must be a non-empty string or a non-empty list of them",
    );
  }
  return list;
}

/**
 * Check a verified token's `aud` claim against the audience(s) the caller
 * accepts; the token passes when its `aud` contains ANY of them. Throws
 * {@link TokenAudienceError} when:
 *   - `aud` is present (string or array) and contains none of `expected`;
 *   - `aud` is present but is not a string or an array of strings;
 *   - `aud` is absent and `mode` is "enforce".
 * A token with no `aud` passes in "accept" mode.
 */
export function assertTokenAudience(
  aud: unknown,
  expected: string | readonly string[],
  mode: AudienceMode = audienceMode(),
): void {
  const accepted = expectedList(expected);
  const label = accepted.map((a) => `"${a}"`).join(", ");
  if (aud === undefined) {
    if (mode === "enforce") {
      throw new TokenAudienceError(
        `verifyJWT: token has no audience; one of ${label} is required (${AUDIENCE_MODE_ENV}=enforce)`,
      );
    }
    return;
  }
  const list = typeof aud === "string" ? [aud] : aud;
  if (!Array.isArray(list) || list.some((entry) => typeof entry !== "string")) {
    throw new TokenAudienceError("verifyJWT: token audience claim is malformed");
  }
  if (!accepted.some((a) => list.includes(a))) {
    throw new TokenAudienceError(`verifyJWT: token audience includes none of ${label}`);
  }
}

/** Test-only: forget that the unknown-mode warning was printed. */
export function _resetAudienceWarnings(): void {
  warnedUnknownMode = false;
}
