import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { TeacherTeachLive } from "@/components/learning-experience/ClassroomExperience";

export default async function TeacherTeachSessionPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  return <TeacherTeachLive sessionId={sessionId} enabled={flags.classroomLiveSessions} />;
}
