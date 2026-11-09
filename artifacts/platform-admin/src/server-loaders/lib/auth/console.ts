/**
 * Browser bridge for lib/auth/console (server-only). requirePlatformView and
 * requireConsole run on the API server (module "auth/console") against the
 * httpOnly platform session; their /login, /login/mfa, /platform and
 * /platform/denied redirects come back as bridge redirects. The sync helpers
 * below are pure projections of the server-returned view (UX only — every
 * service re-authorizes each mutation).
 */
import { hasPermission, type Permission } from "@aivo/security/permissions";
import { callLoader } from "@/server-loaders/_bridge";
import { canManage, NAV_PERMISSION, navManagePermission, platformRoleFromWire } from "@/lib/rbac/roles";
import type { PlatformSessionView } from "@/lib/auth/console";

export type { PlatformSessionView };
export { platformRoleFromWire };

export const requirePlatformView = (): Promise<PlatformSessionView> =>
  callLoader("lib/auth/console", "requirePlatformView", [], { dedupe: true });

export const requireConsole = (navKey: string): Promise<PlatformSessionView> =>
  callLoader("lib/auth/console", "requireConsole", [navKey], { dedupe: true });

export function mayManage(view: PlatformSessionView, navKey: string): boolean {
  if (!canManage(view.role, navKey)) return false;
  const perm = navManagePermission(navKey);
  return !perm || hasPermission(view.permissions, perm);
}

export function operatorOf(view: PlatformSessionView): { name: string; email: string; initials: string } {
  return {
    name: view.name,
    email: view.email,
    initials: view.name.split(/\s+/).map((w) => w[0]).filter(Boolean).join("").slice(0, 2).toUpperCase(),
  };
}

export function consolePermission(navKey: string): Permission | undefined {
  return NAV_PERMISSION[navKey];
}

export class StepUpRequiredError extends Error {
  status = 401;
  code = "step_up_required";
  constructor() {
    super("A fresh step-up assertion is required for this action.");
  }
}

export function requireStepUp(view: PlatformSessionView): void {
  if (!view.stepUpUntil || view.stepUpUntil < Date.now()) throw new StepUpRequiredError();
}
