import "server-only";
import { redirect } from "next/navigation";
import { Permission, permissionsForRole, hasPermission } from "@aivo/security/permissions";
import { requirePlatform } from "./session";
import { canSee, canManage, NAV_PERMISSION, type PlatformRole } from "@/lib/rbac/roles";

/**
 * Platform session VIEW + per-console authorization (the design's three-layer
 * RBAC). The view is derived from the validated, audience-pinned session
 * (lib/auth/session.ts); the wire role (UPPERCASE `@aivo/security` Role) is
 * mapped to the design's lowercase `PlatformRole` for nav/UX, while the REAL
 * permission set remains the authoritative gate.
 *
 * Layers:
 *   1. nav filtering (navForRole, server-only) — forbidden consoles never render
 *   2. route gate (requireConsole) — redirects if role can't see it OR the
 *      session lacks the mapped permission
 *   3. mutation gate — every Server Action / Route Handler re-checks permission
 *      + requireStepUp for sensitive writes (the client map is UX only)
 */
export interface PlatformSessionView {
  operatorId: string;
  name: string;
  email: string;
  /** Wire role (e.g. "PLATFORM_ADMIN") — what services authorize against. */
  wireRole: string;
  /** UX role used by the design's nav/chrome. */
  role: PlatformRole;
  /** Effective permission strings from the session (or the role default). */
  permissions: readonly string[];
  /** Epoch ms when the current step-up assertion expires (0 = none). */
  stepUpUntil: number;
  mfaVerified: boolean;
}

/** Map a wire/JWT role to the design's lowercase PlatformRole (least-privilege default). */
export function platformRoleFromWire(wireRole: string): PlatformRole {
  switch (wireRole.toUpperCase()) {
    case "PLATFORM_ADMIN": return "super";
    case "DEVOPS": return "devops";
    case "FINANCE": return "finance";
    case "SALES": return "sales";
    case "MARKETING": return "marketing";
    case "ENGINEERING": return "security";
    case "SUPPORT":
    case "CUSTOMER_CARE": return "support";
    default: return "support";
  }
}

/** Build the design-facing view from the validated platform session. */
export async function requirePlatformView(): Promise<PlatformSessionView> {
  const { user, actor, session } = await requirePlatform();
  const permissions =
    actor.permissions && actor.permissions.length > 0
      ? actor.permissions
      : permissionsForRole(user.role).map((p) => String(p));
  return {
    operatorId: user.id,
    name: user.name,
    email: user.email,
    wireRole: user.role,
    role: platformRoleFromWire(user.role),
    permissions,
    stepUpUntil: typeof session.stepUpUntil === "number" ? session.stepUpUntil : 0,
    mfaVerified: session.mfa === true,
  };
}

/**
 * Route gate for a specific console. Redirects unauthenticated → /login,
 * MFA-pending → /login/mfa (both via requirePlatform), and authenticated-but-
 * unauthorized → /platform. Returns the view so the page can derive canManage.
 */
export async function requireConsole(navKey: string): Promise<PlatformSessionView> {
  const view = await requirePlatformView();
  const perm = NAV_PERMISSION[navKey];
  const allowed = canSee(view.role, navKey) && (!perm || hasPermission(view.permissions, perm));
  if (!allowed) redirect("/platform");
  return view;
}

/** True when the operator may MUTATE this console's resources (UX gate only). */
export function mayManage(view: PlatformSessionView, navKey: string): boolean {
  return canManage(view.role, navKey);
}

/** Operator card shape consumed by client islands (StepUpDialog, etc.). */
export function operatorOf(view: PlatformSessionView): { name: string; email: string; initials: string } {
  return {
    name: view.name,
    email: view.email,
    initials: view.name.split(/\s+/).map((w) => w[0]).filter(Boolean).join("").slice(0, 2).toUpperCase(),
  };
}

/** Permission for a console (re-exported for server actions / route handlers). */
export function consolePermission(navKey: string): Permission | undefined {
  return NAV_PERMISSION[navKey];
}

/**
 * Enforce a fresh step-up assertion for a sensitive mutation. Call BEFORE the
 * write in a Server Action / Route Handler. The browser obtains the grant via
 * StepUpDialog → POST /api/auth/step-up, which stamps `stepUpUntil` on the
 * session and returns a scoped step-up token the BFF forwards.
 */
export function requireStepUp(view: PlatformSessionView): void {
  if (!view.stepUpUntil || view.stepUpUntil < Date.now()) {
    throw new StepUpRequiredError();
  }
}

export class StepUpRequiredError extends Error {
  status = 401;
  code = "step_up_required";
  constructor() {
    super("A fresh step-up assertion is required for this action.");
  }
}
