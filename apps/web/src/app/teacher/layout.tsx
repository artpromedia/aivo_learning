import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth/session";
import { RoleAppShell } from "@/components/shell/RoleAppShell";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { HandoffCompletion } from "@/components/handoff/HandoffCompletion";
import { oneProductEducatorEnabled } from "@/lib/one-product/area-flags";
import { EducatorShell } from "@/components/teacher/EducatorShell";
import { EducatorChoiceProvider } from "@/components/teacher/EducatorChoice";
import { TeacherRoleGate } from "./TeacherRoleGate";

function isAllowedParaprofessionalTeacherPath(pathname: string | null): boolean {
  return pathname === "/teacher/students" || pathname === "/teacher/students/";
}

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  // D15 Choice 7 (B1.7 / E7): paraprofessionals get a single read-only learner
  // list page (/teacher/students) in the teacher shell; every other teacher
  // segment is refused on the SERVER (so the refused page never renders into
  // the RSC payload) and again client-side by TeacherRoleGate on soft nav.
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
  if (user?.role === "paraprofessional") {
    const reqHeaders = await headers();
    const serverPathname = reqHeaders.get("x-aivo-pathname");
    if (!isAllowedParaprofessionalTeacherPath(serverPathname)) {
      return (
        <RoleAppShell navGroup="teacher" user={user} areaLabel={t("teacher")}>
          {denied}
        </RoleAppShell>
      );
    }
  }
  return (
    <RoleAppShell navGroup="teacher" user={user} areaLabel={t("teacher")}>
      {user?.role === "teacher" ? <HandoffCompletion /> : null}
      <TeacherRoleGate role={user.role} denied={denied}>
        {children}
      </TeacherRoleGate>
    </RoleAppShell>
  );
}
