import { hasPermission } from "@aivo/security/permissions";
import { consolePermission, type PlatformSessionView } from "@/lib/auth/console";
import { canSee } from "@/lib/rbac/roles";

export function d05MayView(view: PlatformSessionView, console: string): boolean {
  const permission = consolePermission(console);
  return canSee(view.role, console) && (!permission || hasPermission(view.permissions, permission));
}
