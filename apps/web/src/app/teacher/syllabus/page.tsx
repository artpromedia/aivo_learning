import { TeacherSurface } from "@/components/teacher/ui/TeacherSurface";
import { getCurrentUser } from "@/lib/auth/session";
import { isWebTenantFlagEnabled } from "@/server/services/tenant-flags";
import { TeacherCurriculumPageClient } from "@/components/teacher/curriculum/TeacherCurriculumPageClient";

/**
 * TEACHER GEN-ED Curriculum workspace ("Curriculum replaces Syllabus" — the
 * /teacher/syllabus route and nav id are kept for registry/mobile parity).
 * Thin server shell: resolves the planning-assistant flags so the client
 * header shows the "Build with AIVO" entry only when the feature is live.
 * `?versionId=` opens exactly that version (draft → review editor,
 * published → read-only detail); the version read itself authorises it.
 */
export default async function TeacherCurriculumPage({
  searchParams,
}: {
  searchParams: Promise<{ versionId?: string | string[] }>;
}) {
  const [{ versionId }, user] = await Promise.all([searchParams, getCurrentUser()]);
  const tenantId = user?.tenantId && user.tenantId !== "tenant-demo" ? user.tenantId : null;
  const planningEnabled = await isWebTenantFlagEnabled(tenantId, "planningAssistant");
  const syllabusEnabled =
    planningEnabled && (await isWebTenantFlagEnabled(tenantId, "syllabusAssistant"));
  return (
    <TeacherSurface><TeacherCurriculumPageClient
      assistantEnabled={Boolean(syllabusEnabled)}
      initialVersionId={typeof versionId === "string" && versionId ? versionId : null}
    /></TeacherSurface>
  );
}
