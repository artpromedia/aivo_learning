import { requireRole } from "@/lib/auth/session";
import { RoleDenied } from "@/components/shell/RoleDenied";

/**
 * The learner pages under `/teacher/students/[learnerId]` (adaptive, work,
 * corrections) are teachers' only. A paraprofessional's approved scope is the
 * read-only list at `/teacher/students` (D15 Choice 7 / E7). This layout
 * refuses the role on the server for every nested page, on a full load and on
 * a soft navigation from the list, so admission never depends on the client
 * gate in `TeacherRoleGate`.
 */
export default async function TeacherLearnerLayout({ children }: { children: React.ReactNode }) {
  const { user, allowed } = await requireRole(["teacher"]);
  if (!allowed) return <RoleDenied user={user} />;
  return <>{children}</>;
}
