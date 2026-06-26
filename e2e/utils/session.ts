import type { APIRequestContext } from "@playwright/test";

/**
 * Mint the same session cookie the BFF reads (see apps/web/src/server/core/http.ts getActor):
 *   aivo_session = base64(JSON.stringify({ userId, role }))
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
  const value = Buffer.from(JSON.stringify({ userId, role }), "utf8").toString("base64");
  return `aivo_session=${value}`;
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
  const value = Buffer.from(
    JSON.stringify({
      userId: TEAM_FIXTURE.parentId,
      role: "parent",
      tenantId: TEAM_FIXTURE.tenantId,
      email: TEAM_FIXTURE.parentEmail,
    }),
    "utf8",
  ).toString("base64");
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
