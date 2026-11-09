import { TeacherSurface } from "@/components/teacher/ui/TeacherSurface";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { TeacherTeachReview } from "@/components/learning-experience/ClassroomExperience";

export default async function TeacherTeachReviewPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  return <TeacherSurface><TeacherTeachReview sessionId={sessionId} enabled={flags.classroomLiveSessions} /></TeacherSurface>;
}
