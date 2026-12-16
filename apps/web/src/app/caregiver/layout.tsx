import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth/session";
import { RoleAppShell } from "@/components/shell/RoleAppShell";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { oneProductFamilyEnabled } from "@/lib/one-product/area-flags";
import { CaregiverWorkspace } from "@/components/family/FamilyWorkspace";
import { CaregiverScopeProvider } from "@/components/caregiver/CaregiverScope";

export default async function CaregiverLayout({ children }: { children: React.ReactNode }) {
  const { user, allowed } = await requireRole(["caregiver"]);
  if (!allowed) return <RoleDenied user={user} />;
  if (await oneProductFamilyEnabled()) {
    return (
      <CaregiverScopeProvider>
        <CaregiverWorkspace user={user}>{children}</CaregiverWorkspace>
      </CaregiverScopeProvider>
    );
  }
  const t = await getTranslations("auth.roles");
  return (
    <RoleAppShell navGroup="caregiver" user={user} areaLabel={t("caregiver")}>
      <CaregiverScopeProvider>{children}</CaregiverScopeProvider>
    </RoleAppShell>
  );
}
