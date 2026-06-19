import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth/session";
import { RoleAppShell } from "@/components/shell/RoleAppShell";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { ImpersonationBanner } from "@/components/admin/ImpersonationBanner";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, allowed } = await requireRole(["platform_admin", "district_admin", "school_admin"]);
  if (!allowed) return <RoleDenied user={user} />;
  const t = await getTranslations("auth.admin");
  return (
    <RoleAppShell navGroup="admin" user={user} areaLabel={t("badge")}>
      <ImpersonationBanner />
      {children}
    </RoleAppShell>
  );
}
