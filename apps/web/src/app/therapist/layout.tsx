import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth/session";
import { RoleAppShell } from "@/components/shell/RoleAppShell";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { HandoffCompletion } from "@/components/handoff/HandoffCompletion";
import { TherapistScopeProvider } from "@/components/therapist/TherapistScope";

export default async function TherapistLayout({ children }: { children: React.ReactNode }) {
  const { user, allowed } = await requireRole(["therapist"]);
  if (!allowed) return <RoleDenied user={user} />;
  const t = await getTranslations("auth.roles");
  return (
    <RoleAppShell navGroup="therapist" user={user} areaLabel={t("therapist")}>
      <HandoffCompletion />
      <TherapistScopeProvider>{children}</TherapistScopeProvider>
    </RoleAppShell>
  );
}
