import { TeacherSurface } from "@/components/teacher/ui/TeacherSurface";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getCurrentUser } from "@/lib/auth/session";
import { TeacherPageHeader, TeacherStatePanel } from "@/components/teacher/ui/TeacherPage";
import { TeacherAssistantClient } from "@/components/planning-assistant/TeacherAssistantClient";

/**
 * AIVO Syllabus Builder (planningAssistant + syllabusAssistant flags).
 * Flag off → honest labeled disabled state; the classic intake keeps
 * working either way. The assistant proposes; the teacher approves in the
 * workspace; publication stays on the existing PublishSheet route.
 */
export default async function TeacherAssistantPage({
  searchParams,
}: {
  searchParams: Promise<{ requestId?: string; versionId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  if (!flags.planningAssistant || !flags.syllabusAssistant) {
    const t = await getTranslations("teacher.assistant");
    return <TeacherSurface className="max-w-4xl space-y-5"><TeacherPageHeader title={t("entryCta")} /><TeacherStatePanel kind="denied" title={t("disabledTitle")} body={t("disabledBody")} /></TeacherSurface>;
  }
  const { requestId, versionId } = await searchParams;
  return (
    <TeacherSurface className="h-[calc(100vh-4rem)]">
      <TeacherAssistantClient curriculumRequestId={requestId} curriculumVersionId={versionId} />
    </TeacherSurface>
  );
}
