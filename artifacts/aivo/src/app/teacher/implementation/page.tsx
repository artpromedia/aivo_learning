import { TeacherSurface } from "@/components/teacher/ui/TeacherSurface";
import { TeacherImplementationInbox } from "@/components/staff-iep/implement/TeacherImplementationInbox";

/**
 * `/teacher/implementation` — Surface F1 (design handoff 2026-09): the
 * classroom teacher's priority inbox over the canonical implementation
 * projection. Gated by `app/teacher/layout.tsx` (`requireRole(["teacher"])`);
 * iep-svc re-resolves the ACTIVE roster relationship on every read, so the
 * page never shows a learner the teacher no longer teaches.
 */
export default function TeacherImplementationPage() {
  return <TeacherSurface><TeacherImplementationInbox /></TeacherSurface>;
}
