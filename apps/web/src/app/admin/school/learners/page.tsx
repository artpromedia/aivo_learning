import { resolveSchoolPageScope } from "@/lib/admin/school-scope";
import { SchoolLearnerDirectory } from "@/components/admin/SchoolLearnerDirectory";

/**
 * School learner directory — /admin/school/learners.
 *
 * This route is the destination AdminJumpPalette has been linking every
 * school-scoped learner hit to since the palette gained entity search. It did
 * not exist: app/admin/school/learners contained only provision/. Search found
 * the learner, showed their name and grade, and navigated to a 404.
 *
 * Access: the console gate in app/admin/school/layout.tsx admits school_admin
 * and sped_lead (SCHOOL_CONSOLE_ROLES); both hold LearnerRead, so there is no
 * additional gate here. Unlike staff/, a SPED lead belongs on this page.
 *
 * Campus scoping is the ONE canonical resolution every school console uses
 * (resolveSchoolPageScope): the verified session's claims are the authority,
 * `?school=` is a preference honoured only when the durable assignment set
 * contains it, and identity-svc re-verifies server-side. The scope BAR is not
 * mounted here — app/admin/school/layout.tsx renders it once for every school
 * console, which is what makes campus survive navigation.
 */
export default async function SchoolLearnersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { session, schoolId } = await resolveSchoolPageScope(searchParams);

  return (
    <SchoolLearnerDirectory
      schoolId={schoolId}
      role={session?.role ?? "school_admin"}
    />
  );
}
