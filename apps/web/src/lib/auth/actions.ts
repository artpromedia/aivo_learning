"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { decodeJwt } from "jose";
import type { Role } from "@/lib/contracts/types";
import { roleHome } from "./roles";
import { districtInviteReturn } from "./district-invite-link";
import { SESSION_COOKIE, getSession, writeSession } from "./session";
import {
  loginWithIdentity,
  verifyMfa,
  resendMfaCode,
  webauthnLoginOptions,
  webauthnLoginVerify,
  acceptIdentityInvite,
  previewIdentityInvite,
  type LoginSurface,
  type IdentityMfaMethod,
} from "./identity";
import { getDb } from "@/server/db/client";
import { learners } from "@/server/db/schema";
import { normalizePin, verifyPin } from "@/server/core/learner-pin";
import { safeLearnerReturnTo } from "./learner-return-to";
import {
  LEARNER_PIN_LOCK_THRESHOLD,
  LEARNER_PIN_LOCK_WINDOW_MS,
} from "@aivo/security/learner-pin-policy";
import { PASSWORD_MIN_LENGTH, precheckPassword } from "@aivo/security/password-policy-shared";
import { verifyLearnerPinRemote } from "./learner-pin-remote";
import { logEvent } from "@/server/core/observability";
import { appendAudit } from "@/server/core/audit";
import {
  peekSharedRateLimit,
  checkRateLimit,
  clearSharedRateLimit,
} from "@/server/core/ratelimit";

const IMPERSONATOR_COOKIE = "aivo_impersonator";

/**
 * Production fails CLOSED on the learner-PIN path (WS2). identity-svc is the ONE
 * credential authority in production; the in-process scrypt store is a dev-only
 * convenience and a one-time migration bridge, never a production login path.
 */
const isProduction = () => process.env.NODE_ENV === "production";

const VALID_ROLES = new Set<Role>([
  "parent",
  "caregiver",
  "teacher",
  "therapist",
  "learner",
  // "platform_admin" is deliberately absent (WS-R1): the customer app never
  // mints a platform-plane session. A hand-crafted role=platform_admin POST
  // falls back to the public surface, which identity-svc refuses for staff
  // with the typed 403 platform_surface_required contract. Platform
  // operators sign in on the isolated control plane only.
  "district_admin",
  "sponsor_admin",
  "school_admin",
  "sped_lead",
]);

/**
 * Pick which identity-svc login endpoint to call based on the role the
 * sign-in form advertises.
 *
 * identity-svc rejects staff roles on the public `/api/auth/login` with the
 * typed 403 platform_surface_required contract, so the
 * district form must hit `/api/auth/district-login` instead. The "admin"
 * surface (`/api/auth/admin-login`) is never called from this customer app —
 * it belongs to apps/platform-admin (WS-R1).
 */
function loginSurfaceForRole(role: Role): LoginSurface {
  if (role === "district_admin" || role === "sponsor_admin") return "district";
  return "public";
}

async function setSession(userId: string, role: Role, extra?: { tenantId?: string; name?: string }) {
  await writeSession({ userId, role, ...(extra?.tenantId ? { tenantId: extra.tenantId } : {}), ...(extra?.name ? { name: extra.name } : {}) });
}

/**
 * Customer-session guard (red-team close-out): identity-svc refuses platform
 * roles on every customer surface, and this is the belt-and-braces mirror —
 * no legacy action may seal an aivo_session for a platform-plane identity,
 * whatever identity-svc returned. Keyed on the RAW identity-svc role: the
 * web ROLE_MAP falls scoped staff roles (SALES, SUPPORT, …) back to
 * "parent", which is exactly the disguise this must see through. On a hit,
 * seals the §17 hand-off notice (proof the credential was just verified)
 * and redirects to the control-plane interstitial — never writing a session.
 */
async function redirectIfPlatformIdentity(rawRole: string | undefined): Promise<void> {
  const { isPlatformRole } = await import("@aivo/security");
  if (!isPlatformRole(rawRole ?? "")) return;
  await redirectToPlatformHandoff();
}

async function redirectToPlatformHandoff(): Promise<never> {
  try {
    const { writePlatformSurfaceNotice } = await import("./platform-notice");
    await writePlatformSurfaceNotice();
  } catch {
    /* the handoff renders session/notice-less as /signin — still no session */
  }
  redirect("/platform-handoff");
}

/**
 * Validate a post-login `returnTo`: only same-site absolute paths are allowed,
 * so a crafted invite/deep link can't turn the login redirect into an
 * open-redirect to an external origin.
 */
function safeReturnToRaw(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  return trimmed;
}
function safeReturnTo(formData: FormData): string | null {
  return safeReturnToRaw(String(formData.get("returnTo") ?? ""));
}

/**
 * Challenge state handed back to the sign-in form when the account requires a
 * second factor. Carries ONLY what the code-entry step needs — never the
 * password, and never anything a session could be minted from (the mfaToken is
 * a purpose:"mfa" JWT identity-svc refuses everywhere except verify/resend).
 */
export interface SignInMfaChallenge {
  mfaPending: true;
  mfaToken: string;
  mfaMethod: IdentityMfaMethod;
}

/**
 * Email/password sign-in via identity-svc. Requires both an email and a password from the form;
 * `role` is only used to pick where to land after login (the real role comes from identity-svc).
 * IDENTITY_SVC_URL must be configured — there is no demo fallback in production.
 *
 * useActionState-shaped: plain failures redirect back with an error code
 * (unchanged behaviour), success redirects onward, and an MFA-pending login
 * RETURNS the challenge so the form can swap to the code-entry step. No
 * session is written until `verifyMfaAction` completes the challenge.
 */
export async function signInWithRole(
  _prev: SignInMfaChallenge | undefined,
  formData: FormData,
): Promise<SignInMfaChallenge | undefined> {
  const requested = String(formData.get("role") ?? "") as Role;
  const fallbackRole: Role = VALID_ROLES.has(requested) ? requested : "parent";
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const returnTo = safeReturnTo(formData);
  // Which door hosted the form (WS-5): under the Clerk rollout the password
  // form lives at /signin/legacy while /signin serves the Clerk start — a
  // failed legacy sign-in must return to the LEGACY door, never dump the
  // person on the Clerk start screen with the error silently discarded. The
  // field only picks the error-display page; nothing security-relevant reads
  // it.
  const rawDoor = String(formData.get("door") ?? "");
  const door =
    rawDoor === "legacy"
      ? "/signin/legacy"
      : rawDoor === "district"
        ? "/signin/district"
        : "/signin";
  const failTo = (error: string) => {
    const qs = new URLSearchParams({ error, role: fallbackRole });
    if (returnTo) qs.set("returnTo", returnTo);
    return `${door}?${qs.toString()}`;
  };

  if (!email || !password) {
    redirect(failTo("missing_credentials"));
  }

  const baseUrl = process.env.IDENTITY_SVC_URL;
  if (!baseUrl) {
    redirect(failTo("identity_unconfigured"));
  }

  const result = await loginWithIdentity(
    baseUrl,
    email,
    password,
    undefined,
    loginSurfaceForRole(fallbackRole),
  );
  if (!result.ok) {
    if (result.mfaPending) {
      // Correct password, second factor outstanding. Hand the challenge to the
      // form — deliberately NOT writing any session cookie here (fail closed).
      return { mfaPending: true, mfaToken: result.mfaToken, mfaMethod: result.mfaMethod };
    }
    if (result.status === 403 && result.error === "clerk_required") {
      // Right password, wrong door (ADR 0022, spec/05): the credential was
      // VERIFIED server-side and no legacy session was issued — the tenant
      // now signs in through Clerk. The tenant's display name (disclosed only
      // after the successful credential check, so it reveals nothing) rides a
      // sealed, short-lived cookie — the raw email and the org NEVER enter
      // the URL. Signed return/invite/plan context stays in aivo_auth_state,
      // untouched by this hop.
      try {
        const { sealSession } = await import("./cookie-crypto");
        const sealed = await sealSession({
          notice: "clerk_required",
          org: typeof result.org === "string" ? result.org.slice(0, 120) : null,
          at: Date.now(),
        });
        const { LEGACY_NOTICE_COOKIE } = await import("./legacy-notice");
        (await cookies()).set(LEGACY_NOTICE_COOKIE, sealed, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          maxAge: 300,
        });
      } catch {
        /* the notice renders org-less if sealing is unavailable */
      }
      const qs = new URLSearchParams({ notice: "clerk_required" });
      if (returnTo) qs.set("returnTo", returnTo);
      redirect(`/signin/legacy?${qs.toString()}`);
    }
    if (result.status === 403 && result.error === "platform_surface_required") {
      // identity-svc verified the credential and named the boundary: a
      // platform-plane identity gets the control-plane hand-off, never a
      // customer session (red-team close-out; district door included).
      try {
        const { writePlatformSurfaceNotice } = await import("./platform-notice");
        await writePlatformSurfaceNotice();
      } catch {
        /* handoff renders session/notice-less as /signin — still no session */
      }
      redirect("/platform-handoff");
    }
    if (result.status === 403 && result.code === "role_not_enabled") {
      // Credential verified, but the account's provisionable role is not yet
      // set up in a web workspace (D15 S1 / ED-2). Write no customer session;
      // seal a short-lived notice and render the translated not-set-up page.
      try {
        const { writeRoleNotSetUpNotice } = await import("./role-not-setup-notice");
        await writeRoleNotSetUpNotice(result.rawRole ?? "UNKNOWN");
      } catch {
        /* falls back safely without creating a session */
      }
      redirect("/signin/workspace-not-set-up");
    }
    redirect(failTo("login_failed"));
  }
  await redirectIfPlatformIdentity(result.rawRole);
  await writeSession({
    userId: result.userId,
    role: result.role,
    tenantId: result.tenantId,
    accessToken: result.accessToken,
    email,
    // Carry the user's name so the UI greets them by name, never by email.
    ...(result.name ? { name: result.name } : {}),
    // Forward session-supplied permissions so grant-aware can() works across the
    // BFF boundary (ADMIN-RBAC-002). Mirrors identity-svc's buildAccessTokenClaims.
    ...(result.permissions != null ? { permissions: result.permissions } : {}),
    // School-scope claims (Round 3): primary pin + durable assignment set,
    // decoded from the identity token — powers the campus scope switcher.
    ...(result.schoolId ? { schoolId: result.schoolId } : {}),
    ...(result.availableSchoolIds ? { availableSchoolIds: result.availableSchoolIds } : {}),
  });
  redirect(returnTo ?? roleHome(result.role));
}

/** Machine-readable verify failure; the client maps codes to localized copy. */
export interface VerifyMfaFailure {
  ok: false;
  code: "invalid_code" | "locked" | "expired" | "unavailable";
  /** Present on `invalid_code` when identity-svc reports attempts left before lockout. */
  attemptsRemaining?: number;
  /** Present on `locked` when identity-svc reports how long the lock lasts. */
  retryAfterSeconds?: number;
}

/**
 * Step 2 of an MFA login: exchange challenge token + code for a real session.
 * On success this writes the SAME session fields as the normal login path
 * (userId/role/tenantId/accessToken/email/permissions) and redirects to
 * `returnTo` (re-validated — it round-tripped through the client) or the role
 * home. On failure it returns a code for the form to render; no session is
 * ever written on any non-ok outcome (fail closed).
 */
export async function verifyMfaAction(
  mfaToken: string,
  code: string,
  returnTo?: string | null,
): Promise<VerifyMfaFailure> {
  const token = typeof mfaToken === "string" ? mfaToken.trim() : "";
  const submitted = typeof code === "string" ? code.trim() : "";
  if (!token) return { ok: false, code: "expired" };
  // 6-digit OTP/TOTP or a recovery code (identity-svc accepts 4..32 chars).
  if (submitted.length < 4 || submitted.length > 32) return { ok: false, code: "invalid_code" };

  const baseUrl = process.env.IDENTITY_SVC_URL;
  if (!baseUrl) return { ok: false, code: "unavailable" };

  const result = await verifyMfa(baseUrl, token, submitted);
  if (!result.ok) {
    if (result.status === 403 && result.code === "role_not_enabled") {
      try {
        const { writeRoleNotSetUpNotice } = await import("./role-not-setup-notice");
        await writeRoleNotSetUpNotice(result.rawRole ?? "UNKNOWN");
      } catch {
        /* falls back safely without creating a session */
      }
      redirect("/signin/workspace-not-set-up");
    }
    if (result.status === 429) {
      return {
        ok: false,
        code: "locked",
        ...(typeof result.retryAfterSeconds === "number"
          ? { retryAfterSeconds: result.retryAfterSeconds }
          : {}),
      };
    }
    if (result.status === 401) return { ok: false, code: "expired" };
    if (result.status === 400) {
      return {
        ok: false,
        code: "invalid_code",
        ...(typeof result.attemptsRemaining === "number"
          ? { attemptsRemaining: result.attemptsRemaining }
          : {}),
      };
    }
    return { ok: false, code: "unavailable" };
  }

  await redirectIfPlatformIdentity(result.rawRole);
  await writeSession({
    userId: result.userId,
    role: result.role,
    tenantId: result.tenantId,
    accessToken: result.accessToken,
    ...(result.email ? { email: result.email } : {}),
    ...(result.name ? { name: result.name } : {}),
    ...(result.permissions != null ? { permissions: result.permissions } : {}),
    // School-scope claims (Round 3): primary pin + durable assignment set,
    // decoded from the identity token — powers the campus scope switcher.
    ...(result.schoolId ? { schoolId: result.schoolId } : {}),
    ...(result.availableSchoolIds ? { availableSchoolIds: result.availableSchoolIds } : {}),
  });
  redirect(safeReturnToRaw(returnTo ?? "") ?? roleHome(result.role));
}

// ── WebAuthn (passkey) challenge completion ─────────────────────────────────

/**
 * Browser-facing host + proto of the CURRENT request, forwarded to
 * identity-svc as x-forwarded-host / x-forwarded-proto. identity-svc derives
 * the WebAuthn RP ID and expected origin from those headers in non-production
 * (services/identity-svc/src/services/mfa-webauthn.ts getRpId /
 * getExpectedOrigin), so a server-side call that didn't forward them would
 * resolve the RP ID to the identity-svc host and every browser assertion
 * would fail its origin check. First hop only — proxies may append a
 * comma-separated chain.
 */
async function webauthnForwardHeaders(): Promise<Record<string, string>> {
  try {
    const h = await headers();
    const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0]!.trim();
    if (!host) return {};
    const proto =
      (h.get("x-forwarded-proto") ?? "").split(",")[0]!.trim() ||
      (/^(localhost|127\.)/i.test(host) ? "http" : "https");
    return { "x-forwarded-host": host, "x-forwarded-proto": proto };
  } catch {
    // No request context (shouldn't happen for a server action) — let
    // identity-svc fall back to its own host derivation.
    return {};
  }
}

export type StartWebauthnMfaResult =
  | { ok: true; options: Record<string, unknown>; challengeToken: string }
  | { ok: false; code: "expired" | "locked" | "no_passkey" | "unavailable" };

/**
 * Step 2a of a passkey MFA login: fetch the WebAuthn authentication options
 * for the open challenge. Returns the options JSON (for the browser ceremony)
 * plus the short-lived challenge token that must accompany the assertion in
 * `verifyWebauthnMfaAction`. Never writes any session state — nothing has
 * been proven yet.
 */
export async function startWebauthnMfaAction(mfaToken: string): Promise<StartWebauthnMfaResult> {
  const token = typeof mfaToken === "string" ? mfaToken.trim() : "";
  if (!token) return { ok: false, code: "expired" };
  const baseUrl = process.env.IDENTITY_SVC_URL;
  if (!baseUrl) return { ok: false, code: "unavailable" };

  const result = await webauthnLoginOptions(baseUrl, token, await webauthnForwardHeaders());
  if (result.ok) {
    return { ok: true, options: result.options, challengeToken: result.challengeToken };
  }
  if (result.status === 401) return { ok: false, code: "expired" };
  if (result.status === 429) return { ok: false, code: "locked" };
  if (result.status === 400) return { ok: false, code: "no_passkey" };
  return { ok: false, code: "unavailable" };
}

/** Machine-readable passkey verify failure; the client maps codes to localized copy. */
export interface VerifyWebauthnMfaFailure {
  ok: false;
  code: "invalid_passkey" | "locked" | "expired" | "unavailable";
  /** Present on `locked` when identity-svc reports how long the lock lasts. */
  retryAfterSeconds?: number;
}

/**
 * Minimal shape check on the browser assertion BEFORE it goes upstream: the
 * base64url JSON produced by webauthn-browser.ts `serializeAssertion`.
 * identity-svc re-validates cryptographically; this just refuses garbage
 * (and non-JSON) without spending an upstream round trip.
 */
function parseAssertionJSON(raw: string): Record<string, unknown> | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
  const cred = parsed as Record<string, unknown>;
  if (typeof cred.id !== "string" || !cred.id) return null;
  if (typeof cred.rawId !== "string" || !cred.rawId) return null;
  if (cred.type !== "public-key") return null;
  const response = cred.response;
  if (typeof response !== "object" || response === null) return null;
  const r = response as Record<string, unknown>;
  for (const field of ["clientDataJSON", "authenticatorData", "signature"] as const) {
    if (typeof r[field] !== "string" || !r[field]) return null;
  }
  return cred;
}

/**
 * Step 2b of a passkey MFA login: exchange challenge token + browser
 * assertion for a real session. On success this writes the SAME session
 * fields as `verifyMfaAction` (userId/role/tenantId/accessToken/email/
 * permissions) and redirects to the re-validated `returnTo` or the role home.
 * On failure it returns a machine code for the form; no session is ever
 * written on any non-ok outcome (fail closed).
 */
export async function verifyWebauthnMfaAction(
  challengeToken: string,
  assertionJSON: string,
  returnTo?: string | null,
): Promise<VerifyWebauthnMfaFailure> {
  const token = typeof challengeToken === "string" ? challengeToken.trim() : "";
  if (!token) return { ok: false, code: "expired" };
  const assertion = parseAssertionJSON(typeof assertionJSON === "string" ? assertionJSON : "");
  if (!assertion) return { ok: false, code: "invalid_passkey" };

  const baseUrl = process.env.IDENTITY_SVC_URL;
  if (!baseUrl) return { ok: false, code: "unavailable" };

  const result = await webauthnLoginVerify(baseUrl, token, assertion, await webauthnForwardHeaders());
  if (!result.ok) {
    if (result.status === 403 && result.code === "role_not_enabled") {
      try {
        const { writeRoleNotSetUpNotice } = await import("./role-not-setup-notice");
        await writeRoleNotSetUpNotice(result.rawRole ?? "UNKNOWN");
      } catch {
        /* falls back safely without creating a session */
      }
      redirect("/signin/workspace-not-set-up");
    }
    if (result.status === 429) {
      return {
        ok: false,
        code: "locked",
        ...(typeof result.retryAfterSeconds === "number"
          ? { retryAfterSeconds: result.retryAfterSeconds }
          : {}),
      };
    }
    // 400 covers failed/unknown credential AND an expired 5-minute challenge
    // envelope — both restartable with a fresh options call.
    if (result.status === 400) return { ok: false, code: "invalid_passkey" };
    return { ok: false, code: "unavailable" };
  }

  await redirectIfPlatformIdentity(result.rawRole);
  await writeSession({
    userId: result.userId,
    role: result.role,
    tenantId: result.tenantId,
    accessToken: result.accessToken,
    ...(result.email ? { email: result.email } : {}),
    ...(result.name ? { name: result.name } : {}),
    ...(result.permissions != null ? { permissions: result.permissions } : {}),
    // School-scope claims (Round 3): primary pin + durable assignment set,
    // decoded from the identity token — powers the campus scope switcher.
    ...(result.schoolId ? { schoolId: result.schoolId } : {}),
    ...(result.availableSchoolIds ? { availableSchoolIds: result.availableSchoolIds } : {}),
  });
  redirect(safeReturnToRaw(returnTo ?? "") ?? roleHome(result.role));
}

export type ResendMfaActionResult =
  | { ok: true; resendsRemaining?: number }
  | { ok: false; code: "expired" | "resend_limit" | "not_resendable" | "unavailable" };

/**
 * Ask identity-svc to email a fresh login OTP for an open email-method
 * challenge. Never applicable to TOTP/WebAuthn (the service refuses those —
 * downgrade protection — and the form hides the button for them anyway).
 */
export async function resendMfaAction(mfaToken: string): Promise<ResendMfaActionResult> {
  const token = typeof mfaToken === "string" ? mfaToken.trim() : "";
  if (!token) return { ok: false, code: "expired" };
  const baseUrl = process.env.IDENTITY_SVC_URL;
  if (!baseUrl) return { ok: false, code: "unavailable" };

  const result = await resendMfaCode(baseUrl, token);
  if (result.ok) {
    return {
      ok: true,
      ...(typeof result.resendsRemaining === "number"
        ? { resendsRemaining: result.resendsRemaining }
        : {}),
    };
  }
  if (result.status === 401) return { ok: false, code: "expired" };
  if (result.status === 429) return { ok: false, code: "resend_limit" };
  if (result.status === 400) return { ok: false, code: "not_resendable" };
  return { ok: false, code: "unavailable" };
}

/** English messages for password-policy reason codes (this module's form
 *  errors are hardcoded English; keep these consistent with
 *  `auth.passwordPolicy.*` in the message catalogs). */
const PASSWORD_POLICY_ERROR_EN: Record<string, (min: number) => string> = {
  too_short: (min) => `Choose a password with at least ${min} characters.`,
  too_weak: () =>
    "That password is too easy to guess. Make it longer and avoid names, emails, or common patterns.",
  breached: () => "That password has appeared in a known data breach. Please choose a different one.",
  reused: () => "You've used that password recently. Choose one you haven't used before.",
  missing_diversity: () =>
    "Include at least three of: lowercase letters, uppercase letters, numbers, and symbols.",
};

function passwordPolicyErrorText(reasons: string[] | undefined, min: number): string | null {
  if (!Array.isArray(reasons)) return null;
  const parts = reasons.filter((r) => r in PASSWORD_POLICY_ERROR_EN).map((r) => PASSWORD_POLICY_ERROR_EN[r](min));
  return parts.length > 0 ? parts.join(" ") : null;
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
  // Mirror identity-svc's password policy (length + strength) so most
  // rejections are explained before the round-trip; the invite's role can
  // raise the minimum to the internal 14 — identity reports that back via
  // reasons/minLength below.
  const pre = precheckPassword(password, {});
  if (!pre.ok) {
    return { error: passwordPolicyErrorText(pre.reasons, PASSWORD_MIN_LENGTH) ?? "Choose a stronger password." };
  }
  if (password !== confirm) return { error: "The two passwords don't match." };

  const baseUrl = process.env.IDENTITY_SVC_URL;
  if (!baseUrl) return { error: "Account service is not configured. Please contact support." };

  const requestHeaders = await headers();
  // Password activation creates a new account. A verified existing session
  // must take the existing-account path for a district invitation, even if
  // it has no email claim or its address already matches the invitation.
  // Read the invite role from identity-svc on submission, never from the form.
  if (await getSession()) {
    const preview = await previewIdentityInvite(baseUrl, token, fetch, requestHeaders);
    if (!preview.ok) return { error: preview.error };
    const role = preview.invite.role?.trim().toUpperCase();
    if (!role) return { error: "AIVO could not verify this invitation. Reopen the invitation to try again." };
    if (role === "DISTRICT_ADMIN") {
      return { error: "You are signed in. Reopen the district invitation to review it with the invited account." };
    }
  }
  const result = await acceptIdentityInvite(baseUrl, token, password, fetch, requestHeaders);
  if (!result.ok) {
    if (result.status === 403 && result.code === "role_not_enabled") {
      try {
        const { writeRoleNotSetUpNotice } = await import("./role-not-setup-notice");
        await writeRoleNotSetUpNotice(result.rawRole ?? "UNKNOWN");
      } catch {
        /* falls back safely without creating a session */
      }
      redirect("/signin/workspace-not-set-up");
    }
    if (result.status === 409) {
      return { error: "An account already exists for this email. Please sign in instead." };
    }
    if (result.status === 410) {
      return { error: "This invitation has expired. Ask your administrator to resend it." };
    }
    const policyText = passwordPolicyErrorText(result.reasons, result.minLength ?? PASSWORD_MIN_LENGTH);
    return { error: policyText ?? result.error };
  }

  // Operator activation/reset mints no customer session: use the platform door.
  if ("activated" in result || "reset" in result) return redirectToPlatformHandoff();
  await redirectIfPlatformIdentity(result.rawRole);
  await writeSession({
    userId: result.userId,
    role: result.role,
    tenantId: result.tenantId,
    accessToken: result.accessToken,
    email: result.email,
    ...(result.name ? { name: result.name } : {}),
    ...(result.permissions != null ? { permissions: result.permissions } : {}),
    // School-scope claims (Round 3): primary pin + durable assignment set,
    // decoded from the identity token — powers the campus scope switcher.
    ...(result.schoolId ? { schoolId: result.schoolId } : {}),
    ...(result.availableSchoolIds ? { availableSchoolIds: result.availableSchoolIds } : {}),
  });

  // Guardian onboarding handoff → the parent assessment for their child.
  if (result.onboarding?.learnerId) {
    // The learner was provisioned canonically (identity/family-svc) by the
    // teacher/district; mirror it into the local web roster so the web-side
    // guardian-scope checks (assessment canAssess, learner-profile access)
    // resolve by the SAME id instead of 403'ing the brand-new parent.
    try {
      const { getDb } = await import("@/server/db/client");
      const { learners } = await import("@/server/db/schema");
      const db = await getDb();
      const fullName = (result.onboarding.learnerName ?? "Learner").trim();
      const [firstName, ...rest] = fullName.split(/\s+/);
      await db
        .insert(learners)
        .values({
          id: result.onboarding.learnerId,
          tenantId: result.tenantId ?? "",
          firstName: firstName || "Learner",
          lastName: rest.join(" "),
          guardianIds: [result.userId],
        })
        .onConflictDoNothing();
    } catch {
      // Mirroring is best-effort; the canonical record still exists and the
      // assessment page surfaces its own error state if access can't resolve.
    }
    const qs = new URLSearchParams({ learnerId: result.onboarding.learnerId });
    if (result.onboarding.learnerName) qs.set("name", result.onboarding.learnerName);
    redirect(`/onboarding/assessment?${qs.toString()}`);
  }
  if (result.rawRole?.toUpperCase() === "DISTRICT_ADMIN") redirect("/admin/district/launch/da2");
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
 * (argon2 + per-account lockout). In PRODUCTION this is the ONLY credential
 * authority: verification always delegates to identity-svc and every
 * non-authoritative outcome (unconfigured / unreachable / no-credential) fails
 * CLOSED — production never mints a web-local learner session (WS2). The
 * in-process scrypt hash is used ONLY in non-production (local/PGlite dev, and
 * as the one-time migration bridge exercised by scripts/backfill-learner-pins.ts
 * before cut-over). A local web-side brute-force guard stays as defense-in-depth.
 * Returns `{ ok: false }` on a bad/missing PIN or a fail-closed outcome; repeated
 * failures lock out.
 */
export async function signInLearner(formData: FormData): Promise<{ ok: false; error: string } | void> {
  const learnerId = String(formData.get("learnerId") ?? formData.get("profileId") ?? "").trim();
  const pin = normalizePin(formData.get("pin"));
  // Post-login destination from the parent → PIN-gate handoff. Form fields are
  // attacker-controllable, so the raw value is never redirected to: the
  // validator only accepts learner-scoped same-site paths and falls back to
  // "/learner" for anything else (open-redirect / scope-escape safe).
  const returnToField = formData.get("returnTo");
  const returnTo = safeLearnerReturnTo(typeof returnToField === "string" ? returnToField : null);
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
  // The window lives in Redis, so all replicas count failures together and it
  // fails closed (treated as locked) on a store outage in production.
  if ((await peekSharedRateLimit(lockKey, PIN_MAX_FAILS)).remaining <= 0) {
    logEvent({ level: "warn", msg: "learner_pin_login_locked", learnerId, ...(row ? { tenantId: row.tenantId } : {}) });
    if (row) await safeAuditPinFailure(db, row.tenantId, learnerId, "rate_limited");
    return { ok: false, error: "locked" };
  }

  const succeed = async (tenantId: string | null, name: string | null) => {
    await clearSharedRateLimit(lockKey); // successful auth drops accumulated failures
    logEvent({ level: "info", msg: "learner_pin_login_ok", learnerId, ...(tenantId ? { tenantId } : {}) });
    await setSession(learnerId, "learner", {
      ...(tenantId ? { tenantId } : {}),
      ...(name ? { name } : {}),
    });
    // `returnTo` is already validated (learner-scoped path or "/learner"), so
    // the handoff destination survives the PIN gate without opening a redirect.
    redirect(returnTo);
  };
  const fail = async (reason: string) => {
    await checkRateLimit(lockKey, PIN_MAX_FAILS, PIN_FAIL_WINDOW_MS); // consume one failure
    logEvent({ level: "warn", msg: "learner_pin_login_failed", reason, learnerId, ...(row ? { tenantId: row.tenantId } : {}) });
    if (row) await safeAuditPinFailure(db, row.tenantId, learnerId, reason);
    return { ok: false as const, error: "bad_pin" };
  };

  // ── Authoritative path: identity-svc (when configured) ────────────────────
  const remote = await verifyLearnerPinRemote(learnerId, pin);
  if (remote.status === "ok") {
    if (remote.learnerId !== learnerId) return { ok: false, error: "unavailable" };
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

  // remote.status is "not_set" | "unconfigured" | "unreachable".
  //
  // PRODUCTION — fail CLOSED (WS2). identity-svc is the sole credential
  // authority; we never fall through to the forgeable in-process store, so
  // production cannot mint a web-local learner session:
  //   • not_set      → this learner's PIN was never migrated to identity-svc.
  //                    Returned as a generic bad-PIN (no enumeration signal) and
  //                    counts toward lockout. Run scripts/backfill-learner-pins.ts
  //                    to import legacy hashes before cut-over.
  //   • unconfigured → misconfiguration (IDENTITY_SVC_URL unset in production);
  //                    degrade to a service error rather than a local session.
  //   • unreachable  → dependency outage; degrade to a service error, never to a
  //                    local credential check.
  if (isProduction()) {
    if (remote.status === "not_set") return fail("identity_not_set");
    logEvent({
      level: "error",
      msg: "learner_pin_login_fail_closed",
      reason: remote.status,
      learnerId,
      ...(row ? { tenantId: row.tenantId } : {}),
    });
    if (row) await safeAuditPinFailure(db, row.tenantId, learnerId, `identity_${remote.status}`);
    return { ok: false, error: "unavailable" };
  }

  // ── Non-production ONLY: the in-process scrypt store ───────────────────────
  // The single store in local/PGlite dev, and the migration bridge for PINs that
  // predate identity-svc consolidation. Never reached under NODE_ENV=production.
  if (!row) return fail("learner_not_found");
  if (row.pinHash == null) return fail("pin_not_set");
  if (!(await verifyPin(pin, row.pinHash))) return fail("pin_mismatch");
  return succeed(row.tenantId, row.firstName);
}

/**
 * Shared-device district learner sign-in via a teacher-issued revocable QR or
 * badge token (PR2). Always delegates verification to identity-svc so revoked
 * badges, released learners, and cross-tenant tokens fail closed.
 */
export async function signInLearnerWithBadge(
  formData: FormData,
): Promise<{ ok: false; error: "invalid_badge" | "unavailable" } | void> {
  const rawToken = String(formData.get("badgeToken") ?? "").trim();
  const returnToField = formData.get("returnTo");
  const returnTo = safeLearnerReturnTo(typeof returnToField === "string" ? returnToField : null);
  if (!rawToken) {
    return { ok: false, error: "invalid_badge" };
  }

  const baseUrl = process.env.IDENTITY_SVC_URL?.replace(/\/+$/, "");
  if (!baseUrl) {
    return { ok: false, error: "unavailable" };
  }

  let res: Response;
  try {
    res = await fetch(`${baseUrl}/api/auth/learner-badge/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ badgeToken: rawToken }),
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    return { ok: false, error: "unavailable" };
  }

  if (res.status === 401 || res.status === 403 || res.status === 400) {
    return { ok: false, error: "invalid_badge" };
  }
  if (!res.ok) {
    return { ok: false, error: "unavailable" };
  }

  const body = (await res.json().catch(() => null)) as {
    ok?: boolean;
    accessToken?: string;
    learner?: { id?: string; userId?: string; role?: string; tenantId?: string; name?: string };
  } | null;
  const learner = body?.learner;
  if (body?.ok !== true || learner?.role !== "LEARNER" || !learner.id || !learner.tenantId || !body.accessToken) {
    return { ok: false, error: "unavailable" };
  }
  // Identity verified the badge and returned this token over the service connection.
  // Bind the cookie to its learner, tenant and expiry before forwarding it to services.
  let ttl: number;
  try {
    const claims = decodeJwt(body.accessToken);
    if (!learner.userId || claims.sub !== learner.userId || claims.role !== learner.role ||
        claims.tenantId !== learner.tenantId || (claims.learnerId != null && claims.learnerId !== learner.id) ||
        typeof claims.exp !== "number") return { ok: false, error: "unavailable" };
    ttl = claims.exp - Math.floor(Date.now() / 1000);
    if (ttl <= 0) return { ok: false, error: "unavailable" };
  } catch { return { ok: false, error: "unavailable" }; }
  await writeSession({
    userId: learner.id, learnerId: learner.id, role: "learner",
    tenantId: learner.tenantId, name: learner.name, accessToken: body.accessToken,
  }, { maxAgeSeconds: ttl });
  redirect(returnTo);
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

async function clearSignedInWebSession(logoutPath: "/api/auth/logout" = "/api/auth/logout") {
  // Best-effort revocation on identity-svc — even if it fails (unconfigured, unreachable) we still
  // delete the local session so the user is signed out client-side. We pass the session's
  // access token through as a bearer so the service can identify the refresh cookie family to burn.
  const baseUrl = process.env.IDENTITY_SVC_URL;
  const session = await getSession();
  if (baseUrl && session?.accessToken) {
    try {
      await fetch(`${baseUrl.replace(/\/+$/, "")}${logoutPath}`, {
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
  return session;
}

/** Ends the current AIVO identity while the calling tab keeps its original invitation in memory. */
export async function clearAdultSessionForAccountSwitch() {
  await clearSignedInWebSession("/api/auth/logout");
}

export async function signOutAction(form?: unknown) {
  await clearSignedInWebSession("/api/auth/logout");
  const { privateRequestReturn } = await import("../prelearner/request-link");
  const requested = form instanceof FormData ? form.get("preparationReturn") : null;
  const districtReturn = form instanceof FormData ? form.get("districtInviteReturn") : null;
  const accessInvite = form instanceof FormData && form.get("accessInviteReturn") === "1";
  if (accessInvite) redirect("/signout?resumeInvite=1");
  if (form instanceof FormData && form.get("learnerHandoff") === "1") redirect("/signout?learner=1");
  const target = privateRequestReturn(requested) ?? districtInviteReturn(districtReturn);
  const next = target ? "?returnTo=" + encodeURIComponent(target) : "";
  // The browser clears account-scoped local drafts before the next user signs in.
  // The finisher also ends the Clerk session when that identity provider is active.
  redirect("/signout" + next);
}

// NOTE (F-16): the ungated impersonateAction/stopImpersonationAction server
// actions were REMOVED. They performed an unauthenticated role-swap (any caller
// could POST a userId+role and become that user) with no permission check and no
// audit. The real, audited impersonation flow lives at the API routes
// apps/web/src/app/api/auth/impersonate{,/stop}/route.ts, which verify an admin
// actor via getActor()/can() and append an audit record. Do not reintroduce a
// server-action shortcut here.
