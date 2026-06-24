"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import type { Role } from "@/lib/contracts/types";
import { MOCK_USERS, ROLE_DEFAULT_USER } from "./users";
import { roleHome } from "./roles";
import { SESSION_COOKIE, writeSession } from "./session";
import { loginWithIdentity } from "./identity";
import { demoLoginForRole } from "./demo-login";
import { getDb } from "@/server/db/client";
import { learners } from "@/server/db/schema";
import { DEFAULT_TENANT_ID } from "@/server/core/rbac";
import { normalizePin, verifyPin } from "@/server/core/learner-pin";

const IMPERSONATOR_COOKIE = "aivo_impersonator";

const VALID_ROLES = new Set<Role>([
  "parent",
  "caregiver",
  "teacher",
  "therapist",
  "learner",
  "platform_admin",
  "district_admin",
  "school_admin",
  "sped_lead",
]);

async function setSession(userId: string, role: Role) {
  await writeSession({ userId, role });
}

/**
 * Validate a post-login `returnTo`: only same-site absolute paths are allowed,
 * so a crafted invite/deep link can't turn the login redirect into an
 * open-redirect to an external origin.
 */
function safeReturnTo(formData: FormData): string | null {
  const raw = String(formData.get("returnTo") ?? "").trim();
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  return raw;
}

/**
 * Sign in as a role (adult grid + admin) → that role's app.
 *
 * When identity-svc is configured AND demo credentials exist for the role, this
 * performs a REAL login (storing the real access token + tenant UUID the BFF
 * forwards to services). Otherwise it falls back to the Phase-1 demo session so
 * local dev keeps working with zero auth infra.
 */
export async function signInWithRole(formData: FormData) {
  const requested = String(formData.get("role") ?? "") as Role;
  const role: Role = VALID_ROLES.has(requested) ? requested : "parent";

  const returnTo = safeReturnTo(formData);
  const baseUrl = typeof process !== "undefined" ? process.env.IDENTITY_SVC_URL : undefined;
  const creds = demoLoginForRole(role);
  if (baseUrl && creds) {
    const result = await loginWithIdentity(baseUrl, creds.email, creds.password);
    if (result.ok) {
      await writeSession({
        userId: result.userId,
        role: result.role,
        tenantId: result.tenantId,
        accessToken: result.accessToken,
        ...(result.permissions && result.permissions.length > 0
          ? { permissions: result.permissions }
          : {}),
      });
      redirect(returnTo ?? roleHome(result.role));
    }
    // Login failed (bad creds / MFA / unreachable) → fall back to the demo session.
  }
  await setSession(ROLE_DEFAULT_USER[role], role);
  redirect(returnTo ?? roleHome(role));
}

/**
 * Learner PIN sign-in → the learner stage.
 *
 * PIN-gated path (real): given a `learnerId` + `pin`, the PIN is verified against
 * the learner's stored scrypt hash before a learner session is minted — so the kid
 * signs in as their OWN real record, not a hardcoded demo profile. Returns
 * `{ ok: false }` on a bad/missing PIN so the gate can show its error state.
 *
 * Legacy dev path: the demo profile chooser passes a `profileId` with no PIN; that
 * still maps to a MOCK_USERS profile (dev-only chooser, gated in production).
 */
export async function signInLearner(formData: FormData): Promise<{ ok: false; error: string } | void> {
  const learnerId = String(formData.get("learnerId") ?? formData.get("profileId") ?? "").trim();
  const rawPin = formData.get("pin");

  if (rawPin != null) {
    const pin = normalizePin(rawPin);
    if (!learnerId || !pin) return { ok: false, error: "bad_pin" };
    const db = await getDb();
    const [row] = await db
      .select({ id: learners.id, pinHash: learners.pinHash })
      .from(learners)
      .where(and(eq(learners.id, learnerId), eq(learners.tenantId, DEFAULT_TENANT_ID)));
    if (!row || !(await verifyPin(pin, row.pinHash))) return { ok: false, error: "bad_pin" };
    await setSession(row.id, "learner");
    redirect("/learner");
    return;
  }

  // Legacy/dev demo chooser (no PIN) — MOCK_USERS profiles only.
  const userId = MOCK_USERS[learnerId] ? learnerId : "noah";
  await setSession(userId, "learner");
  redirect("/learner");
}

export async function signOutAction() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  store.delete(IMPERSONATOR_COOKIE);
  redirect("/signin");
}

/** Admin "Login as" — become the target user, remembering the admin session so it can be restored. */
export async function impersonateAction(formData: FormData) {
  const targetId = String(formData.get("userId") ?? "");
  const target = MOCK_USERS[targetId];
  if (!target) return;
  const store = await cookies();
  const current = store.get(SESSION_COOKIE)?.value;
  if (current) {
    store.set(IMPERSONATOR_COOKIE, current, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 });
  }
  await setSession(target.id, target.role);
  redirect(roleHome(target.role));
}

/** Return to the original admin session after impersonating. */
export async function stopImpersonationAction() {
  const store = await cookies();
  const original = store.get(IMPERSONATOR_COOKIE)?.value;
  store.delete(IMPERSONATOR_COOKIE);
  if (original) {
    store.set(SESSION_COOKIE, original, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
  }
  redirect(roleHome("platform_admin"));
}
