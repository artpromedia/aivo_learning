import { TeacherSurface } from "@/components/teacher/ui/TeacherSurface";
import { getTranslations } from "next-intl/server";
import { TeacherPageHeader, TeacherStatePanel } from "@/components/teacher/ui/TeacherPage";
import { WillTeachClient } from "@/components/teacher/will-teach/WillTeachClient";
import { getSession } from "@/lib/auth/session";
import { isWebTenantFlagEnabled } from "@/server/services/tenant-flags";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Teacher will-teach preview (syllabus-sync S3, teacherWillTeachPreview
 * flag). Role gating is inherited from the teacher segment layout; the
 * tenant-effective flag (with platform kill-switch precedence) decides
 * whether this surface exists — off renders the labeled disabled state.
 */
export default async function TeacherWillTeachPage({
  searchParams,
}: {
  searchParams?: Promise<{ on?: string }>;
} = {}) {
  const session = await getSession();
  const enabled = await isWebTenantFlagEnabled(session?.tenantId, "teacherWillTeachPreview");
  if (!enabled) {
    const t = await getTranslations("teacher.willTeach");
    return (
      <TeacherSurface className="max-w-4xl space-y-5">
        <TeacherPageHeader title={t("title")} description={t("subtitle")} />
        <TeacherStatePanel kind="denied" title={t("disabledTitle")} body={t("disabledBody")} />
      </TeacherSurface>
    );
  }
  const params = searchParams ? await searchParams : undefined;
  const initialOn =
    typeof params?.on === "string" && ISO_DATE_RE.test(params.on) ? params.on : undefined;
  return (
    <TeacherSurface>
      <WillTeachClient initialOn={initialOn} />
    </TeacherSurface>
  );
}
