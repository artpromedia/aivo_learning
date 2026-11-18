import { TeacherSurface } from "@/components/teacher/ui/TeacherSurface";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { isWebTenantFlagEnabled } from "@/server/services/tenant-flags";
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
  const tenantId = user.tenantId && user.tenantId !== "tenant-demo" ? user.tenantId : null;
  const planningEnabled = await isWebTenantFlagEnabled(tenantId, "planningAssistant");
  const syllabusEnabled =
    planningEnabled && (await isWebTenantFlagEnabled(tenantId, "syllabusAssistant"));
  if (!planningEnabled || !syllabusEnabled) {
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
