import { EducatorChoiceProvider } from "@/components/teacher/EducatorChoice";
import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth/session";
import { oneProductEducatorEnabled } from "@/lib/one-product/area-flags";
import { EducatorShell } from "@/components/teacher/EducatorShell";
import { RoleAppShell } from "@/components/shell/RoleAppShell";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { HandoffCompletion } from "@/components/handoff/HandoffCompletion";
import { TherapistScopeProvider } from "@/components/therapist/TherapistScope";

export default async function TherapistLayout({ children }: { children: React.ReactNode }) {
  // D15 Choice 7 (B1.7): case managers and counselors land on the case workspace
  // they can already open alongside therapists.
  const { user, allowed } = await requireRole(["therapist", "case_manager", "counselor"]);
  if (!allowed) return <RoleDenied user={user} />;
  // The supporting roles keep their existing session and destinations.
  const enabled = user.role === "therapist" && await oneProductEducatorEnabled();
  if (enabled) {
    return (
      <EducatorShell role="therapist" name={user.name} avatarUrl={user.avatarUrl}>
        <HandoffCompletion />
        <EducatorChoiceProvider enabled={enabled}>
          <TherapistScopeProvider>{children}</TherapistScopeProvider>
        </EducatorChoiceProvider>
      </EducatorShell>
    );
  }
  const t = await getTranslations("auth.roles");
  return (
    <RoleAppShell navGroup="therapist" user={user} areaLabel={t("therapist")}>
      <HandoffCompletion />
      <TherapistScopeProvider>{children}</TherapistScopeProvider>
    </RoleAppShell>
  );
}
