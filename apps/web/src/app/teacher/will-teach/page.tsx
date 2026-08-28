import { getTranslations } from "next-intl/server";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { EmptyState } from "@/components/states/EmptyState";
import { WillTeachClient } from "@/components/teacher/will-teach/WillTeachClient";

/**
 * Teacher will-teach preview (syllabus-sync S3, teacherWillTeachPreview
 * flag). Role gating is inherited from the teacher segment layout; the
 * flag decides whether this surface exists — off renders the labeled
 * disabled state (staff surface: labeled, never silently dead).
 */
export default async function TeacherWillTeachPage() {
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  if (!flags.teacherWillTeachPreview) {
    const t = await getTranslations("teacher.willTeach");
    return <EmptyState title={t("disabledTitle")} body={t("disabledBody")} variant="feature" />;
  }
  return <WillTeachClient />;
}
