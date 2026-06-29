"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import type { Role } from "@/lib/contracts/types";
import { roleHome } from "./roles";
import { SESSION_COOKIE, getSession, writeSession } from "./session";
import { loginWithIdentity, type LoginSurface } from "./identity";
import { getDb } from "@/server/db/client";
import { learners } from "@/server/db/schema";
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

/**
 * Pick which identity-svc login endpoint to call based on the role the
 * sign-in form advertises.
 *
 * identity-svc rejects staff roles on the public `/api/auth/login` with a
 * 403 ("Staff accounts must sign in at admin.aivolearning.com."), so the
 * admin form must hit `/api/auth/admin-login` and the district form must
 * hit `/api/auth/district-login` instead.
 */
function loginSurfaceForRole(role: Role): LoginSurface {
  if (role === "platform_admin") return "admin";
  if (role === "district_admin") return "district";
  return "public";
}

async function setSession(userId: string, role: Role, extra?: { tenantId?: string; name?: string }) {
  await writeSession({ userId, role, ...(extra?.tenantId ? { tenantId: extra.tenantId } : {}), ...(extra?.name ? { name: extra.name } : {}) });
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
 * Email/password sign-in via identity-svc. Requires both an email and a password from the form;
 * `role` is only used to pick where to land after login (the real role comes from identity-svc).
 * IDENTITY_SVC_URL must be configured — there is no demo fallback in production.
 */
export async function signInWithRole(formData: FormData) {
  const requested = String(formData.get("role") ?? "") as Role;
  const fallbackRole: Role = VALID_ROLES.has(requested) ? requested : "parent";
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const returnTo = safeReturnTo(formData);

  if (!email || !password) {
    redirect(`/signin?error=missing_credentials&role=${encodeURIComponent(fallbackRole)}`);
  }

  const baseUrl = process.env.IDENTITY_SVC_URL;
  if (!baseUrl) {
    redirect(`/signin?error=identity_unconfigured&role=${encodeURIComponent(fallbackRole)}`);
  }

  const result = await loginWithIdentity(
    baseUrl,
    email,
    password,
    undefined,
    loginSurfaceForRole(fallbackRole),
  );
  if (!result.ok) {
    redirect(`/signin?error=login_failed&role=${encodeURIComponent(fallbackRole)}`);
  }
  await writeSession({
    userId: result.userId,
    role: result.role,
    tenantId: result.tenantId,
    accessToken: result.accessToken,
    email,
    // Forward session-supplied permissions so grant-aware can() works across the
    // BFF boundary (ADMIN-RBAC-002). Mirrors identity-svc's buildAccessTokenClaims.
    ...(result.permissions && result.permissions.length > 0
      ? { permissions: result.permissions }
      : {}),
  });
  redirect(returnTo ?? roleHome(result.role));
}

/**
 * Learner PIN sign-in → the learner stage.
 *
 * Always requires both a learnerId AND a PIN. The PIN is verified against the learner's stored
 * scrypt hash before a learner session is minted. Returns `{ ok: false }` on a bad/missing PIN so
 * the gate can show its error state.
 */
export async function signInLearner(formData: FormData): Promise<{ ok: false; error: string } | void> {
  const learnerId = String(formData.get("learnerId") ?? formData.get("profileId") ?? "").trim();
  const pin = normalizePin(formData.get("pin"));
  if (!learnerId || !pin) return { ok: false, error: "bad_pin" };
  const db = await getDb();
  const [row] = await db
    .select({ id: learners.id, pinHash: learners.pinHash, tenantId: learners.tenantId, firstName: learners.firstName })
    .from(learners)
    .where(eq(learners.id, learnerId));
  if (!row || !(await verifyPin(pin, row.pinHash))) return { ok: false, error: "bad_pin" };
  await setSession(row.id, "learner", { tenantId: row.tenantId, name: row.firstName });
  redirect("/learner");
}

export async function signOutAction() {
  // Best-effort revocation on identity-svc — even if it fails (unconfigured, unreachable) we still
  // delete the local session so the user is signed out client-side. We pass the session's
  // access token through as a bearer so the service can identify the refresh cookie family to burn.
  const baseUrl = process.env.IDENTITY_SVC_URL;
  const session = await getSession();
  if (baseUrl && session?.accessToken) {
    try {
      await fetch(`${baseUrl.replace(/\/+$/, "")}/api/auth/logout`, {
        method: "POST",
        headers: { authorization: `Bearer ${session.accessToken}` },
      });
    } catch {
      /* ignore — local signout still happens below */
    }
  }
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  store.delete(IMPERSONATOR_COOKIE);
  redirect("/signin");
}

/** Admin "Login as" — become the target user, remembering the admin session so it can be restored. */
export async function impersonateAction(formData: FormData) {
  const targetId = String(formData.get("userId") ?? "");
  if (!targetId) return;
  const targetRoleRaw = String(formData.get("role") ?? "parent") as Role;
  const targetRole: Role = VALID_ROLES.has(targetRoleRaw) ? targetRoleRaw : "parent";
  const store = await cookies();
  const current = store.get(SESSION_COOKIE)?.value;
  if (current) {
    store.set(IMPERSONATOR_COOKIE, current, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 });
  }
  await setSession(targetId, targetRole);
  redirect(roleHome(targetRole));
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
