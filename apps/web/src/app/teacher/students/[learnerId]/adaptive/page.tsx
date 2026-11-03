import { TeacherSurface } from "@/components/teacher/ui/TeacherSurface";
import { getCurrentUser } from "@/lib/auth/session";
import { requiresSupportReason } from "@/lib/api/support-reason";
import TeacherAdaptiveView from "./TeacherAdaptiveView";

/** The session role decides whether child-level reads need a B03 support reason. */
export default async function TeacherAdaptivePage() {
  const user = await getCurrentUser();
  return <TeacherSurface><TeacherAdaptiveView supportReasonRequired={requiresSupportReason(user?.role)} /></TeacherSurface>;
}
