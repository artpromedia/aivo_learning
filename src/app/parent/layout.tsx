import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth/session";
import { RoleAppShell } from "@/components/shell/RoleAppShell";
import { RoleDenied } from "@/components/shell/RoleDenied";

export default async function ParentLayout({ children }: { children: React.ReactNode }) {
  const { user, allowed } = await requireRole(["parent"]);
  if (!allowed) return <RoleDenied user={user} />;
  const t = await getTranslations("auth.roles");
  return (
    <RoleAppShell navGroup="parent" user={user} areaLabel={t("parent")}>
      {children}
    </RoleAppShell>
  );
}
