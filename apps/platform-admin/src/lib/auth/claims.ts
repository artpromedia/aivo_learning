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
  /** Source of the sealed workforce cookie; older cookies are also identified by their signed-in bearer. */
  credentialFamily?: "workforce.v1";
  userId: string;
  /** Must be one of PLATFORM_ADMIN_ROLES. */
  role: string;
  /** Platform operators are not tenant-bound; null/absent for cross-tenant scope. */
  tenantId?: string | null;
  email?: string;
  /** Verified Cloudflare Access email bound at sign-in (D18 OPS-13). */
  cfAccessEmail?: string;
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
  /** Epoch ms when the current step-up grant expires (set by /api/auth/step-up).
   *  UI affordance only (topbar chip countdown) — never a mint authority. */
  stepUpUntil?: number;
  /** Scope the active step-up grant was issued for (single-purpose). */
  stepUpScope?: string;
  // NOTE (round 10): the step-up grant itself is deliberately NOT a session
  // field. It is returned once by /api/auth/step-up and travels only through
  // the dialog's onElevated(token) → the retried mutation's explicit
  // x-step-up-token header. A session-held grant was forwarded by the BFF to
  // whichever request arrived next — a polling GET or background refresh
  // could consume (and burn, jti-single-use) the grant the mutation needed.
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
