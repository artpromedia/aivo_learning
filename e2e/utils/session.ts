import { createHmac } from "node:crypto";
import type { APIRequestContext, Browser, BrowserContext, PlaywrightWorkerArgs } from "@playwright/test";

/**
 * Mint the same session cookie the BFF reads (see apps/web/src/server/core/http.ts getActor):
 *   aivo_session = compact HS256 JWS over { s: { userId, role, … }, iat }
 * Since F-01 the cookie is SIGNED (apps/web/src/lib/auth/cookie-crypto.ts seals with jose;
 * unsigned/tampered cookies fail verification → 401), so the harness signs with the same
 * key-resolution: COOKIE_SECRET || AUTH_SECRET, falling back to the dev default when unset or a
 * known placeholder. Playwright passes this process env through to the `next dev` webServer, so
 * both sides always resolve the same key.
 * The actor's tenant is always DEFAULT_TENANT_ID ("tenant-demo") server-side, which matches the
 * seeded demo tenant — so a minted cookie resolves to live, authorized data.
 */
export type Role =
  | "teacher"
  | "therapist"
  | "caregiver"
  | "parent"
  | "learner"
  | "platform_admin"
  | "district_admin"
  | "school_admin"
  | "sped_lead";

/**
 * Seeded users (apps/web/src/server/db/seed.ts) — userId paired with its role.
 *
 * These ids are SHARED across every spec file, and server-persisted account
 * state (e.g. language preferences) written under them outlives the test,
 * the file, and — because PGLITE_DATA_DIR is reused — every later step of a
 * CI job. A journey that MUTATES per-account server state must therefore
 * mint its own dedicated userId (`mintCookie(role, "my-journey-e2e")`)
 * instead of writing through a seeded id: switching ppl-alvarez's language
 * in one file made a later file's whole teacher suite assert English
 * against Spanish-rendered pages (run 33395082487).
 */
export const SEEDED: Record<Role, string> = {
  teacher: "ppl-alvarez",
  therapist: "ppl-reyes",
  caregiver: "ppl-lee",
  parent: "ppl-sarah",
  learner: "liam",
  district_admin: "ppl-okafor",
  platform_admin: "admin-e2e",
  school_admin: "school-e2e",
  // Sessions are minted, not seeded (same as tenant-b actors): the admin
  // journeys assert role gates + chrome, which read the SIGNED session role.
  sped_lead: "sped-e2e",
};

/** Mirrors apps/web/src/lib/auth/cookie-crypto.ts DEV_SECRET + placeholder handling. */
const DEV_SECRET = "aivo-dev-cookie-secret-do-not-use-in-prod-0000";
const PLACEHOLDER_SECRETS = new Set([
  "dev-cookie-secret-change-me-000000000000",
  "aivo-dev-cookie-secret-change-me",
  DEV_SECRET,
]);

function signingKey(): string {
  const configured = process.env.COOKIE_SECRET || process.env.AUTH_SECRET || "";
  if (!configured || PLACEHOLDER_SECRETS.has(configured)) return DEV_SECRET;
  return configured;
}

/**
 * Compact HS256 JWS over `{ s: payload, iat }` — byte-compatible with what jose's
 * SignJWT/jwtVerify produce/accept in apps/web cookie-crypto (sealSession/openSession).
 * Plain node:crypto keeps this package dependency-free and the helpers synchronous.
 */
function sealSession(payload: unknown): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256" }), "utf8").toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ s: payload, iat: Math.floor(Date.now() / 1000) }),
    "utf8",
  ).toString("base64url");
  const sig = createHmac("sha256", signingKey()).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

export function mintCookie(role: Role, userId: string = SEEDED[role], name?: string): string {
  return `aivo_session=${sealSession({ userId, role, ...(name ? { name } : {}) })}`;
}

/**
 * Cookie with an EXPLICIT tenant claim — the shape a real login mints. The
 * redesigned customer-admin dashboard resolves its scope exclusively from
 * the session's tenant claim, so dashboard-composition journeys mint this
 * instead of the claimless chrome cookie.
 */
export function mintTenantCookie(role: Role, tenantId: string, userId: string = SEEDED[role]): string {
  return `aivo_session=${sealSession({ userId, role, tenantId })}`;
}

/**
 * Cookie with the FULL school-scope claim shape a real school-scoped login
 * mints (school-scope canonicalization): distinct `tenantId` (organization)
 * and `schoolId` (primary campus, a schools.id) plus the durable
 * `availableSchoolIds` assignment set. Multi-campus and campus-validation
 * journeys mint this — a session whose tenant id doubles as its school id
 * is the legacy shape, not the canonical one, and new specs must not
 * introduce it.
 */
export function mintSchoolCookie(
  role: Role,
  opts: {
    tenantId: string;
    schoolId?: string;
    availableSchoolIds?: readonly string[];
    userId?: string;
    email?: string;
  },
): string {
  const userId = opts.userId ?? SEEDED[role];
  return `aivo_session=${sealSession({
    userId,
    role,
    tenantId: opts.tenantId,
    ...(opts.schoolId ? { schoolId: opts.schoolId } : {}),
    ...(opts.availableSchoolIds && opts.availableSchoolIds.length > 0
      ? { availableSchoolIds: opts.availableSchoolIds }
      : {}),
    ...(opts.email ? { email: opts.email } : {}),
  })}`;
}

/** Cookie header variant of `mintSchoolCookie`. */
export function schoolAuthHeaders(
  role: Role,
  opts: Parameters<typeof mintSchoolCookie>[1],
): Record<string, string> {
  return { Cookie: mintSchoolCookie(role, opts) };
}

/**
 * A request context with an EMPTY cookie jar, for "anonymous → 401" probes.
 *
 * The test's shared `request` fixture keeps every Set-Cookie it receives. The
 * web app upgrades a minted pre-envelope session cookie in place (SEC-1:
 * session id, expiry, idle stamp) and returns it, so a later request on that
 * fixture with no headers still carries a real session and is not anonymous.
 * Dispose the returned context when done.
 */
export async function anonymousRequest(
  playwright: PlaywrightWorkerArgs["playwright"],
  baseURL: string | undefined,
): Promise<APIRequestContext> {
  return playwright.request.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
}

/** Cookie header for an authenticated actor of `role`. */
export function authHeaders(role: Role, userId?: string): Record<string, string> {
  return { Cookie: mintCookie(role, userId) };
}

/** A browser context carrying a minted `role` session (seeded user unless `userId` is given). */
export async function roleContext(
  browser: Browser,
  baseURL: string,
  role: Role,
  userId?: string,
): Promise<BrowserContext> {
  const context = await browser.newContext();
  const [name, value] = mintCookie(role, userId).split("=");
  await context.addCookies([{ name, value, url: baseURL, httpOnly: true, sameSite: "Lax" }]);
  return context;
}

/**
 * Second tenant for cross-tenant isolation specs (tests/cross-tenant.spec.ts).
 * The BFF resolves the actor's tenant from the SIGNED session claim (getActor →
 * resolveTenant), so a cookie carrying `tenantId: "tenant-b"` is a real
 * tenant-b actor — every tenant-scoped query then runs against tenant-b.
 * tenant-b data is seeded through the app's own write path (see
 * utils/tenant-b.ts), not by fixture injection.
 */
export const TENANT_B = "tenant-b";

/** tenant-b actor ids (arbitrary but stable — sessions are minted, not seeded). */
export const TENANT_B_ACTORS = {
  parent: "tb-parent-rivera",
  teacher: "tb-teacher-nguyen",
  district_admin: "tb-admin-osei",
} as const;

/**
 * Cookie header for an actor of `role` in an EXPLICIT tenant. Mirrors
 * `authHeaders`, but the session carries the `tenantId` claim (same shape the
 * production session has — see teamParentHeaders above), instead of falling
 * back to the default demo tenant.
 */
export function tenantAuthHeaders(
  role: Role,
  userId: string,
  tenantId: string,
): Record<string, string> {
  return { Cookie: `aivo_session=${sealSession({ userId, role, tenantId })}` };
}

/** A real, seeded learner id in the demo tenant. */
export const LEARNER_ID = "liam";

/**
 * UUID-keyed fixture for the care-team journey through web → BFF → family-svc.
 * Seeded via `POST /api/__test__/seed-team-fixture`; the ids MUST match
 * services/family-svc/src/routes/test-helpers.ts DEFAULTS. Unlike the string
 * SEEDED ids above, family-svc's `verifyParentOwnership` requires real UUIDs.
 */
export const TEAM_FIXTURE = {
  tenantId: "a0000000-0000-4000-8000-000000000001",
  parentId: "a0000000-0000-4000-8000-000000000002",
  learnerId: "a0000000-0000-4000-8000-000000000004",
  parentEmail: "e2e-team-parent@test.local",
} as const;

/**
 * Cookie header for the seeded team parent. Carries `tenantId` (+ email) in the
 * session so the BFF's `mintServiceToken` produces a family-svc-valid bearer
 * token (it returns null without a tenantId).
 */
export function teamParentHeaders(): Record<string, string> {
  const value = sealSession({
    userId: TEAM_FIXTURE.parentId,
    role: "parent",
    tenantId: TEAM_FIXTURE.tenantId,
    email: TEAM_FIXTURE.parentEmail,
  });
  return { Cookie: `aivo_session=${value}` };
}

/** Parse the {status,data}|{status,error} envelope and assert the success shape, returning data. */
export async function expectOk<T = unknown>(res: { status(): number; json(): Promise<unknown> }): Promise<T> {
  const body = (await res.json()) as { status: string; data?: T; error?: unknown };
  if (res.status() !== 200 || body.status !== "success") {
    throw new Error(`expected 200 success, got ${res.status()} ${JSON.stringify(body)}`);
  }
  return body.data as T;
}

/** Convenience GET with an authenticated (or anonymous, if role omitted) actor. */
export function get(api: APIRequestContext, path: string, role?: Role) {
  return api.get(path, role ? { headers: authHeaders(role) } : undefined);
}
