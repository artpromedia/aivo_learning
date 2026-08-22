import { isPlatformRole } from "@aivo/security/platform";

/**
 * Pure platform-session claim validation (§10 token-claim checks).
 * ------------------------------------------------------------------
 * Separated from cookie/next I/O so it is exhaustively unit-testable
 * (see __tests__/claims.test.ts). This is what makes a district-admin session
 * structurally unusable on the platform plane: even if such a cookie were
 * replayed here, it carries the wrong AUDIENCE and a non-platform ROLE, and is
 * rejected before any page renders.
 */

export type AssuranceLevel = "aal1" | "aal2" | "aal3";

export interface PlatformSession {
  userId: string;
  /** Must be one of PLATFORM_ADMIN_ROLES. */
  role: string;
  /** Platform operators are not tenant-bound; null/absent for cross-tenant scope. */
  tenantId?: string | null;
  email?: string;
  name?: string;
  /** Effective permission strings (from the identity-svc token claims). */
  permissions?: readonly string[];
  /** Real identity-svc access token forwarded to backend services. */
  accessToken?: string;
  /** MUST equal the platform audience — the cross-surface isolation pin (§10). */
  audience: string;
  issuer: string;
  /** MFA was satisfied during this session's authentication. */
  mfa: boolean;
  /** Session assurance level; high-risk ops require aal2+. */
  assuranceLevel: AssuranceLevel;
  issuedAt: number;
  /**
   * Which rail authenticated this session. Absent = password/SSO cookies
   * minted before this field existed. "clerk" changes lifecycle: the session
   * is anchored to the Clerk identity below, and the BFF never re-mints a
   * service token from it after the identity-svc access token expires —
   * renewal is a fresh Clerk re-exchange (red-team P1-3).
   */
  provider?: "password" | "sso" | "clerk";
  /** For provider "clerk": the exact control-plane Clerk identity (verified by identity-svc) this session came from. */
  clerk?: { issuer: string; subject: string; sessionId: string };
  /** Epoch ms when the current step-up grant expires (set by /api/auth/step-up). */
  stepUpUntil?: number;
  /** Scope the active step-up grant was minted for (single-purpose). */
  stepUpScope?: string;
  /** Snapshot of the acting admin while impersonating (audited cross-surface flow). */
  impersonator?: {
    userId: string;
    role: string;
    accessToken?: string;
    permissions?: readonly string[];
  };
  impSessionId?: string;
}

export interface ClaimPolicy {
  audience: string;
  issuer: string;
}

export type ClaimValidation =
  | { ok: true }
  | {
      ok: false;
      reason:
        | "malformed"
        | "wrong-audience"
        | "wrong-issuer"
        | "role-not-permitted"
        | "mfa-required";
    };

/**
 * Validate a decoded platform session against the host's claim policy.
 * Order matters: structural → audience → issuer → role → MFA.
 */
export function validatePlatformClaims(
  session: Partial<PlatformSession> | null | undefined,
  policy: ClaimPolicy,
): ClaimValidation {
  if (!session || typeof session.userId !== "string" || typeof session.role !== "string") {
    return { ok: false, reason: "malformed" };
  }
  if (session.audience !== policy.audience) {
    return { ok: false, reason: "wrong-audience" };
  }
  if (session.issuer !== policy.issuer) {
    return { ok: false, reason: "wrong-issuer" };
  }
  if (!isPlatformRole(session.role)) {
    return { ok: false, reason: "role-not-permitted" };
  }
  if (session.mfa !== true) {
    return { ok: false, reason: "mfa-required" };
  }
  return { ok: true };
}

/** True only when the validated session also meets a minimum assurance level. */
export function meetsAssurance(
  session: Pick<PlatformSession, "assuranceLevel">,
  min: AssuranceLevel,
): boolean {
  const order: Record<AssuranceLevel, number> = { aal1: 1, aal2: 2, aal3: 3 };
  return order[session.assuranceLevel] >= order[min];
}
