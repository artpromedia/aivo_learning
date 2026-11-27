import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth/session";
import { RoleAppShell } from "@/components/shell/RoleAppShell";
import { RoleDenied } from "@/components/shell/RoleDenied";
import type { NavGroup } from "@/components/shell/nav-config";

// Cross-role staff surfaces (Living IEP + progress) per the enterprise handoff:
// staff (teacher/therapist/case-manager) get full access; parent is read-scoped.
// The shell renders the signed-in user's own role nav so they keep their app frame.
export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const { user, allowed } = await requireRole([
    "teacher",
    "therapist",
    "counselor",
    "case_manager",
    "paraprofessional",
    "parent",
  ]);
  if (!allowed) return <RoleDenied user={user} />;
  const t = await getTranslations("auth.roles");
  const navGroup: NavGroup =
    user.role === "counselor" || user.role === "case_manager"
      ? "therapist"
      : user.role === "paraprofessional"
        ? "teacher"
        : (user.role as NavGroup);
  return (
    <RoleAppShell navGroup={navGroup} user={user} areaLabel={t.has(user.role) ? t(user.role) : user.role.replace(/_/g, " ")}>
      {children}
    </RoleAppShell>
  );
}
