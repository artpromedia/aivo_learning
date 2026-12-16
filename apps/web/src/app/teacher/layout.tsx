import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth/session";
import { oneProductEducatorEnabled } from "@/lib/one-product/area-flags";
import { EducatorShell } from "@/components/teacher/EducatorShell";
import { EducatorChoiceProvider } from "@/components/teacher/EducatorChoice";
import { RoleAppShell } from "@/components/shell/RoleAppShell";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { HandoffCompletion } from "@/components/handoff/HandoffCompletion";

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  // D15 Choice 7 (B1.7): paraprofessionals get a read-only view in the teacher shell.
  const { user, allowed } = await requireRole(["teacher", "paraprofessional"]);
  if (!allowed) return <RoleDenied user={user} />;
  // The supporting roles keep their existing session and destinations.
  const enabled = user.role === "teacher" && await oneProductEducatorEnabled();
  if (enabled) {
    return (
      <EducatorShell role="teacher" name={user.name} avatarUrl={user.avatarUrl}>
        <EducatorChoiceProvider enabled={enabled}>
          <HandoffCompletion />
          {children}
        </EducatorChoiceProvider>
      </EducatorShell>
    );
  }
  const t = await getTranslations("auth.roles");
  return (
    <RoleAppShell navGroup="teacher" user={user} areaLabel={t("teacher")}>
      <HandoffCompletion />
      {children}
    </RoleAppShell>
  );
}
