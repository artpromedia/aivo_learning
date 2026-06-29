"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import type { Role } from "@/lib/contracts/types";
import { roleHome } from "./roles";
import { SESSION_COOKIE, getSession, writeSession } from "./session";
import { loginWithIdentity, acceptIdentityInvite, type LoginSurface } from "./identity";
import { getDb } from "@/server/db/client";
import { learners } from "@/server/db/schema";
import { normalizePin, verifyPin } from "@/server/core/learner-pin";
import {
  LEARNER_PIN_LOCK_THRESHOLD,
  LEARNER_PIN_LOCK_WINDOW_MS,
} from "@aivo/security/learner-pin-policy";
import { verifyLearnerPinRemote } from "./learner-pin-remote";
import { logEvent } from "@/server/core/observability";
import { appendAudit } from "@/server/core/audit";
import { peekRateLimit, hitRateLimit, clearRateLimit } from "@/server/core/ratelimit";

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
 * Accept a password-based invite (district/school/sponsor staff OR a school/NGO-
 * provisioned guardian) issued by identity-svc. Creates OR activates the account
 * from the token + chosen password, establishes the web session, and routes the
 * caller onward. A guardian invite bound to a learner lands on that learner's
 * parent assessment so the guardian completes their assessment and helps the
 * child through the baseline; everyone else lands on their role home.
 *
 * Returns `{ error }` on failure (the form re-renders it); on success it
 * redirect()s (which throws NEXT_REDIRECT, never returning).
 */
export async function acceptInviteWithPassword(
  _prev: { error?: string } | undefined,
  formData: FormData,
): Promise<{ error?: string }> {
  const token = String(formData.get("token") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (!token) return { error: "This invitation link is missing its token." };
  if (password.length < 8) return { error: "Choose a password with at least 8 characters." };
  if (password !== confirm) return { error: "The two passwords don't match." };

  const baseUrl = process.env.IDENTITY_SVC_URL;
  if (!baseUrl) return { error: "Account service is not configured. Please contact support." };

  const result = await acceptIdentityInvite(baseUrl, token, password);
  if (!result.ok) {
    if (result.status === 409) {
      return { error: "An account already exists for this email. Please sign in instead." };
    }
    if (result.status === 410) {
      return { error: "This invitation has expired. Ask your administrator to resend it." };
    }
    return { error: result.error };
  }

  await writeSession({
    userId: result.userId,
    role: result.role,
    tenantId: result.tenantId,
    accessToken: result.accessToken,
    email: result.email,
    ...(result.name ? { name: result.name } : {}),
    ...(result.permissions && result.permissions.length > 0
      ? { permissions: result.permissions }
      : {}),
  });

  // Guardian onboarding handoff → the parent assessment for their child.
  if (result.onboarding?.learnerId) {
    const qs = new URLSearchParams({ learnerId: result.onboarding.learnerId });
    if (result.onboarding.learnerName) qs.set("name", result.onboarding.learnerName);
    redirect(`/onboarding/assessment?${qs.toString()}`);
  }
  redirect(roleHome(result.role));
}

// Learner PIN brute-force guard — defense-in-depth at the BFF (identity-svc's
// learner_pin_credentials holds the authoritative per-account lockout). A
// 4–6 digit PIN has low intrinsic entropy, so cap failed attempts per learner
// per window: after PIN_MAX_FAILS failures the gate is locked until the window
// resets, and a correct guess during lockout still returns a generic error so
// brute-force yields no signal. The threshold + window come from the SHARED
// learner-PIN contract so this surface and identity-svc lock out identically.
const PIN_MAX_FAILS = LEARNER_PIN_LOCK_THRESHOLD;
const PIN_FAIL_WINDOW_MS = LEARNER_PIN_LOCK_WINDOW_MS;
const pinLockKey = (learnerId: string) => `learner-pin:${learnerId}`;

/**
 * Learner PIN sign-in → the learner stage.
 *
 * The authoritative PIN store is identity-svc's `learner_pin_credentials`
 * (argon2 + per-account lockout). When IDENTITY_SVC_URL is configured this
 * delegates verification there — a single store of record — and only falls back
 * to the in-process scrypt hash when identity-svc is unconfigured (local/PGlite
 * dev) or has no credential yet for a learner whose PIN predates consolidation
 * (the migration bridge). A local web-side brute-force guard stays as
 * defense-in-depth. Returns `{ ok: false }` on a bad/missing PIN; repeated
 * failures lock out.
 */
export async function signInLearner(formData: FormData): Promise<{ ok: false; error: string } | void> {
  const learnerId = String(formData.get("learnerId") ?? formData.get("profileId") ?? "").trim();
  const pin = normalizePin(formData.get("pin"));
  if (!learnerId || !pin) {
    logEvent({
      level: "warn",
      msg: "learner_pin_login_rejected",
      reason: !learnerId ? "missing_learner_id" : "malformed_pin",
    });
    return { ok: false, error: "bad_pin" };
  }
  const lockKey = pinLockKey(learnerId);
  const db = await getDb();
  const [row] = await db
    .select({ id: learners.id, pinHash: learners.pinHash, tenantId: learners.tenantId, firstName: learners.firstName })
    .from(learners)
    .where(eq(learners.id, learnerId));

  // Brute-force lockout: once recent failures reach the shared threshold, stop
  // BEFORE verifying and return a generic error regardless of PIN correctness,
  // so an attacker can't tell when they hit the right PIN. (peek does not
  // consume budget; locking at remaining==0 matches identity-svc exactly.)
  if (peekRateLimit(lockKey, PIN_MAX_FAILS).remaining <= 0) {
    logEvent({ level: "warn", msg: "learner_pin_login_locked", learnerId, ...(row ? { tenantId: row.tenantId } : {}) });
    if (row) await safeAuditPinFailure(db, row.tenantId, learnerId, "rate_limited");
    return { ok: false, error: "locked" };
  }

  const succeed = async (tenantId: string | null, name: string | null) => {
    clearRateLimit(lockKey); // successful auth drops accumulated failures
    logEvent({ level: "info", msg: "learner_pin_login_ok", learnerId, ...(tenantId ? { tenantId } : {}) });
    await setSession(learnerId, "learner", {
      ...(tenantId ? { tenantId } : {}),
      ...(name ? { name } : {}),
    });
    redirect("/learner");
  };
  const fail = async (reason: string) => {
    hitRateLimit(lockKey, PIN_MAX_FAILS, PIN_FAIL_WINDOW_MS);
    logEvent({ level: "warn", msg: "learner_pin_login_failed", reason, learnerId, ...(row ? { tenantId: row.tenantId } : {}) });
    if (row) await safeAuditPinFailure(db, row.tenantId, learnerId, reason);
    return { ok: false as const, error: "bad_pin" };
  };

  // ── Authoritative path: identity-svc (when configured) ────────────────────
  const remote = await verifyLearnerPinRemote(learnerId, pin);
  if (remote.status === "ok") {
    return succeed(remote.tenantId ?? row?.tenantId ?? null, remote.name ?? row?.firstName ?? null);
  }
  if (remote.status === "locked") {
    logEvent({ level: "warn", msg: "learner_pin_login_locked", learnerId, source: "identity" });
    if (row) await safeAuditPinFailure(db, row.tenantId, learnerId, "rate_limited");
    return { ok: false, error: "locked" };
  }
  if (remote.status === "invalid") {
    return fail("pin_mismatch");
  }
  // remote.status is "not_set" | "unconfigured" | "unreachable" → fall through to
  // the in-process store: the only store in dev, the migration bridge for
  // pre-consolidation PINs in prod, and resilience if identity-svc is briefly
  // unreachable.
  if (!row) return fail("learner_not_found");
  if (row.pinHash == null) return fail("pin_not_set");
  if (!(await verifyPin(pin, row.pinHash))) return fail("pin_mismatch");
  return succeed(row.tenantId, row.firstName);
}

/**
 * Best-effort, never-throwing audit of a failed learner PIN login. Runs only
 * when the learner row (and therefore the tenant) is known, so the event lands
 * on the correct per-tenant hash chain. The PIN itself is never passed in, and
 * `appendAudit` redacts any PII, so no secret can leak into the trail.
 */
async function safeAuditPinFailure(
  db: Awaited<ReturnType<typeof getDb>>,
  tenantId: string,
  learnerId: string,
  reason: string,
): Promise<void> {
  try {
    await appendAudit(db, {
      tenantId,
      actorRole: "learner",
      action: "learner_pin_login_failed",
      resource: `learner/${learnerId}/pin`,
      subjectId: learnerId,
      outcome: "Blocked",
      details: { reason },
    });
  } catch {
    /* audit is best-effort on the unauthenticated login path — never block feedback */
  }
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
