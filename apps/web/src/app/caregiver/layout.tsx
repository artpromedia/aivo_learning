import { getTranslations } from "next-intl/server";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { requireRole } from "@/lib/auth/session";
import { RoleAppShell } from "@/components/shell/RoleAppShell";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { CaregiverScopeProvider } from "@/components/caregiver/CaregiverScope";

export default async function CaregiverLayout({ children }: { children: React.ReactNode }) {
  const { user, allowed } = await requireRole(["caregiver"]);
  if (!allowed) return <RoleDenied user={user} />;
  const t = await getTranslations("auth.roles");
  return (
    <RoleAppShell navGroup="caregiver" user={user} areaLabel={t("caregiver")}>
      <CaregiverScopeProvider requireExplicitPick={resolveEnterpriseFlags().homeFrameworkW5}>
        {children}
      </CaregiverScopeProvider>
    </RoleAppShell>
  );
}
