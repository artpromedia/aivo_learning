import type { Role } from "@/lib/contracts/types";
import { isAdminRole, roleHome } from "./roles";
import { safeSameSitePath } from "./signed-return";

/** Only resume paths within the chosen role's section. Resource guards still check the record. */
export function destinationForAccess(role: Role, preferred?: string | null): string {
  const path = safeSameSitePath(preferred);
  const section = isAdminRole(role) ? "admin" : role;
  if (path && (path.split(/[?#]/, 1)[0] === "/" + section || path.startsWith("/" + section + "/")))
    return path;
  return roleHome(role);
}
