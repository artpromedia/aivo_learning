import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { TeacherTeachPrepare } from "@/components/learning-experience/ClassroomExperience";

export default function TeacherTeachPage() {
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  return <TeacherTeachPrepare enabled={flags.classroomLiveSessions} />;
}
