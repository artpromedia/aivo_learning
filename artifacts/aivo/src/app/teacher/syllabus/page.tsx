import { TeacherSurface } from "@/components/teacher/ui/TeacherSurface";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { TeacherCurriculumPageClient } from "@/components/teacher/curriculum/TeacherCurriculumPageClient";

/**
 * TEACHER GEN-ED Curriculum workspace ("Curriculum replaces Syllabus" — the
 * /teacher/syllabus route and nav id are kept for registry/mobile parity).
 * Thin server shell: resolves the planning-assistant flags so the client
 * header shows the "Build with AIVO" entry only when the feature is live.
 */
export default function TeacherCurriculumPage() {
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  return (
    <TeacherSurface><TeacherCurriculumPageClient
      assistantEnabled={Boolean(flags.planningAssistant && flags.syllabusAssistant)}
    /></TeacherSurface>
  );
}
