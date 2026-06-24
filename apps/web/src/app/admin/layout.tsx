import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth/session";
import { RoleAppShell } from "@/components/shell/RoleAppShell";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { ImpersonationBanner } from "@/components/admin/ImpersonationBanner";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, allowed } = await requireRole([
    "platform_admin",
    "district_admin",
    "school_admin",
    "sped_lead",
  ]);
  if (!allowed) return <RoleDenied user={user} />;
  const t = await getTranslations("auth.admin");
  // SPED leads see a distinct workspace label so the shell never mis-labels them
  // as a principal — section 2.4 of the admin-review plan.
  const areaLabel = user.role === "sped_lead" ? t("spedBadge") : t("badge");
  return (
    <RoleAppShell navGroup="admin" user={user} areaLabel={areaLabel}>
      <ImpersonationBanner />
      {children}
    </RoleAppShell>
  );
}
