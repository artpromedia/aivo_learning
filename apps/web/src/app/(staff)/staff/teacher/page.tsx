import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { TeacherHome } from "@/components/staff-iep/TeacherHome";

/**
 * `/staff/teacher` — W4 §4.2 teacher role home
 * (docs/design-implementation/specs/w4-spec.md, route table §3.1).
 *
 * Gating: the `(staff)` group + `(staff)/staff` layouts already exclude
 * everyone but teacher/therapist (honest `RoleDenied` screens); this page
 * narrows further to the teacher role — a therapist landing here gets the
 * honest permission screen (§7.6 grammar) with a way back to their own
 * home, never a blank.
 *
 * Data: `TeacherHome` composes the same real read as `/teacher/iep`
 * (`api.listStudentsForTeacher`) under the W4 home layout grammar; the
 * existing `/teacher/iep` route keeps working unchanged and is
 * cross-linked as the full authoring/import workspace.
 */
export default async function StaffTeacherHomePage() {
  const user = await getCurrentUser();
  // The (staff) group layout redirects unauthenticated visitors to /signin
  // before this page renders; this guard narrows the ROLE, not auth.
  if (!user || user.role !== "teacher") {
    const t = await getTranslations("staffIep.homes.teacher");
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied
          title={t("deniedTitle")}
          body={t("deniedBody")}
          actionLabel={t("deniedAction")}
          actionHref={user ? roleHome(user.role) : "/signin"}
        />
      </div>
    );
  }
  return <TeacherHome />;
}
