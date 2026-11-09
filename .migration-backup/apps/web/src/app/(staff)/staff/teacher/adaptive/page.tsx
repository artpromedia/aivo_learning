import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { ClassOverviewScreen } from "@/components/teacher-adaptive/ClassOverviewScreen";

/**
 * `/staff/teacher/adaptive` — Day-One TEACHER-CLASS-01 + TEACHER-QUEUE-02:
 * the adaptive Class Overview (attention strip) and Intervention Queue
 * (design_handoff_aivo_day_one_intelligence, teacher IA "Class Overview ·
 * Intervention Queue").
 *
 * Gating mirrors `/staff/teacher`: the `(staff)` group + `(staff)/staff`
 * layouts already narrow to teacher/therapist with honest RoleDenied
 * screens; this page narrows further to the teacher role (the projection
 * routes enforce the same rule server-side — deny-by-default, roster-scoped).
 */
export default async function TeacherAdaptiveOverviewPage() {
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
  return <ClassOverviewScreen />;
}
