import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth/session";
import { RoleAppShell } from "@/components/shell/RoleAppShell";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { HandoffCompletion } from "@/components/handoff/HandoffCompletion";

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  const { user, allowed } = await requireRole(["teacher"]);
  if (!allowed) return <RoleDenied user={user} />;
  const t = await getTranslations("auth.roles");
  return (
    <RoleAppShell navGroup="teacher" user={user} areaLabel={t("teacher")}>
      <HandoffCompletion />
      {children}
    </RoleAppShell>
  );
}
