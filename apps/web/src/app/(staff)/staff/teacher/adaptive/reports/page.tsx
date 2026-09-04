import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { TeacherReportScreen } from "@/components/teacher-adaptive/TeacherReportScreen";

/**
 * `/staff/teacher/adaptive/reports` — Day-One TEACHER-REPORTS-07 core: the
 * activity ≠ immediate ≠ retention table with explicit Unknown states
 * (design_handoff_aivo_day_one_intelligence; copy deck: "'Unknown' stays
 * unknown — never rendered as zero").
 *
 * Gating mirrors `/staff/teacher` (see ../page.tsx): teacher role only; the
 * report route re-enforces the rule server-side.
 */
export default async function TeacherAdaptiveReportsPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== "teacher") {
    const t = await getTranslations("teacherAdaptive.denied");
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied
          title={t("title")}
          body={t("body")}
          actionLabel={t("action")}
          actionHref={user ? roleHome(user.role) : "/signin"}
        />
      </div>
    );
  }
  return <TeacherReportScreen />;
}
