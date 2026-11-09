import { TeacherSurface } from "@/components/teacher/ui/TeacherSurface";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { TeacherSettingsClient } from "@/components/teacher/TeacherSettingsClient";
import { requireRole } from "@/lib/auth/session";

export default async function TeacherSettingsPage() {
  const { user, allowed } = await requireRole(["teacher"]);
  if (!allowed) return <PermissionDenied />;
  return <TeacherSurface><TeacherSettingsClient user={user} /></TeacherSurface>;
}
