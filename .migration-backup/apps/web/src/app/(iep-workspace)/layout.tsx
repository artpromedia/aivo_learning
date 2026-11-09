import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth/session";
import { RoleAppShell } from "@/components/shell/RoleAppShell";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { SCHOOL_CONSOLE_ROLES } from "@/lib/admin/access";
import { IEP_WORKSPACE_ROLES, iepWorkspaceNavGroup } from "@/lib/iep/workspaceAccess";

/**
 * The learner IEP workspace (`/learners/:learnerId/iep/**`) — its own route
 * group so its gate can admit the school-console SPED roles without widening
 * the rest of `(staff)` (teacher adaptive views, provider services, caseload
 * consoles stay teacher / therapist / parent). Same URLs: route groups do not
 * appear in the path. See lib/iep/workspaceAccess.ts for who is admitted and
 * why; every read and action is still authorized by the owning backend.
 */
export default async function IepWorkspaceLayout({ children }: { children: React.ReactNode }) {
  const { user, allowed } = await requireRole([...IEP_WORKSPACE_ROLES]);
  if (!allowed) return <RoleDenied user={user} />;
  const schoolConsole = SCHOOL_CONSOLE_ROLES.includes(user.role);
  // School-console roles keep the admin shell and its workspace label (a SPED
  // lead is never mislabeled as a principal); product roles keep their own.
  const areaLabel = schoolConsole
    ? (await getTranslations("auth.admin"))(user.role === "sped_lead" ? "spedBadge" : "badge")
    : (await getTranslations("auth.roles"))(user.role);
  return (
    <RoleAppShell navGroup={iepWorkspaceNavGroup(user.role)} user={user} areaLabel={areaLabel}>
      {children}
    </RoleAppShell>
  );
}
