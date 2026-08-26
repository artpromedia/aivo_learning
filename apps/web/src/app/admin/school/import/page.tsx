import Link from "next/link";
import { UserPlus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { resolveSchoolPageScope } from "@/lib/admin/school-scope";
import { LearnerImport } from "@/components/admin/LearnerImport";

/**
 * School learner-import page. The campus comes from the canonical
 * school-scope resolution (verified session claims; `?school=` validated
 * against the durable assignment set) — never from the tenant id. A
 * single-learner provisioning wizard (with guardian onboarding) sits
 * alongside the CSV bulk import.
 */
export default async function SchoolLearnerImportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { schoolId } = await resolveSchoolPageScope(searchParams);
  const t = await getTranslations();
  return (
    <div>
      <div className="mb-4 flex justify-end">
        <Link
          href="/admin/school/learners/provision"
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-primary px-4 py-2.5 text-[13.5px] font-extrabold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <UserPlus className="size-4" aria-hidden /> {t("admin.dashboard.action.provisionLearner")}
        </Link>
      </div>
      <LearnerImport schoolId={schoolId} />
    </div>
  );
}
