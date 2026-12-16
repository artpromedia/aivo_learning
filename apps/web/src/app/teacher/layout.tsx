import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth/session";
import { RoleAppShell } from "@/components/shell/RoleAppShell";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { HandoffCompletion } from "@/components/handoff/HandoffCompletion";
import { oneProductEducatorEnabled } from "@/lib/one-product/area-flags";
import { EducatorShell } from "@/components/teacher/EducatorShell";
import { EducatorChoiceProvider } from "@/components/teacher/EducatorChoice";
import { TeacherRoleGate } from "./TeacherRoleGate";

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  // D15 Choice 7 (B1.7 / E7): paraprofessionals get a single read-only learner
  // list page (/teacher/students) in the teacher shell; every other teacher
  // segment is refused with RoleDenied by TeacherRoleGate.
  const { user, allowed } = await requireRole(["teacher", "paraprofessional"]);
  if (!allowed) return <RoleDenied user={user} />;
  // Resolve the presentation independently of admission. A failed flag/session
  // lookup keeps the established frame and the same segment gate.
  const enabled = user.role === "teacher" && await oneProductEducatorEnabled().catch(() => false);
  if (enabled) {
    return (
      <EducatorShell role="teacher" name={user.name} avatarUrl={user.avatarUrl}>
        <EducatorChoiceProvider enabled={enabled}>
          <HandoffCompletion />
          <TeacherRoleGate role={user.role} denied={null}>
            {children}
          </TeacherRoleGate>
        </EducatorChoiceProvider>
      </EducatorShell>
    );
  }
  const t = await getTranslations("auth.roles");
  const denied = user?.role === "paraprofessional" ? <RoleDenied user={user} /> : null;
  return (
    <RoleAppShell navGroup="teacher" user={user} areaLabel={t("teacher")}>
      {user?.role === "teacher" ? <HandoffCompletion /> : null}
      <TeacherRoleGate role={user.role} denied={denied}>
        {children}
      </TeacherRoleGate>
    </RoleAppShell>
  );
}
