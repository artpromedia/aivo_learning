import { createHmac } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";

/**
 * Mint the same SIGNED session cookie the BFF reads (see apps/web/src/lib/auth/cookie-crypto.ts
 * sealSession + apps/web/src/server/core/http.ts getActor). As of F-01 the cookie is an HS256 JWS
 * (payload nested under `s`), NOT plain base64(JSON) — a forged unsigned cookie is now rejected, so
 * this helper signs with the same COOKIE_SECRET/AUTH_SECRET the app-under-test uses (falling back to
 * the dev default). The actor's tenant defaults to the seeded demo tenant server-side, so a minted
 * cookie resolves to live, authorized data.
 */

/** Dev fallback — MUST match apps/web/src/lib/auth/cookie-crypto.ts DEV_SECRET. */
const DEV_SECRET = "aivo-dev-cookie-secret-do-not-use-in-prod-0000";

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Sign an HS256 JWS compact token identical in shape to jose's SignJWT output. */
function signSession(payload: Record<string, unknown>): string {
  const secret = process.env.COOKIE_SECRET || process.env.AUTH_SECRET || DEV_SECRET;
  const header = b64url(JSON.stringify({ alg: "HS256" }));
  const body = b64url(JSON.stringify({ s: payload, iat: Math.floor(Date.now() / 1000) }));
  const signingInput = `${header}.${body}`;
  const sig = b64url(createHmac("sha256", secret).update(signingInput).digest());
  return `${signingInput}.${sig}`;
}
export type Role =
  | "teacher"
  | "therapist"
  | "caregiver"
  | "parent"
  | "learner"
  | "platform_admin"
  | "district_admin"
  | "school_admin";

/** Seeded users (apps/web/src/server/db/seed.ts) — userId paired with its role. */
export const SEEDED: Record<Role, string> = {
  teacher: "ppl-alvarez",
  therapist: "ppl-reyes",
  caregiver: "ppl-lee",
  parent: "ppl-sarah",
  learner: "liam",
  district_admin: "ppl-okafor",
  platform_admin: "admin-e2e",
  school_admin: "school-e2e",
};

export function mintCookie(role: Role, userId: string = SEEDED[role]): string {
  return `aivo_session=${signSession({ userId, role })}`;
}

/** Cookie header for an authenticated actor of `role`. */
export function authHeaders(role: Role, userId?: string): Record<string, string> {
  return { Cookie: mintCookie(role, userId) };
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
  const value = signSession({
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
