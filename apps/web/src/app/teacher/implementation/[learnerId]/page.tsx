import { TeacherSurface } from "@/components/teacher/ui/TeacherSurface";
import { TeacherLearnerImplementation } from "@/components/staff-iep/implement/TeacherLearnerImplementation";

/**
 * `/teacher/implementation/[learnerId]` — Surface F2 (design handoff
 * 2026-09): one learner's ACTIVE-version implementation view in this
 * teacher's class context. Access basis is the live roster relationship,
 * re-checked by iep-svc per read (`implementation.read`); a superseded
 * version or an ended relationship renders the honest state, never stale
 * duties.
 */
export default async function TeacherLearnerImplementationPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  return <TeacherSurface><TeacherLearnerImplementation learnerId={learnerId} /></TeacherSurface>;
}
