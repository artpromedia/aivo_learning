import Link from "next/link";
import { UserPlus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { getSession } from "@/lib/auth/session";
import { LearnerImport } from "@/components/admin/LearnerImport";

/**
 * School learner-import page. A school admin's tenantId IS their school id; pass
 * it to the school-scoped import endpoints (the backend pins non-platform admins
 * to their own school). A single-learner provisioning wizard (with guardian
 * onboarding) sits alongside the CSV bulk import.
 */
export default async function SchoolLearnerImportPage() {
  const session = await getSession();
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
      <LearnerImport schoolId={session?.tenantId ?? null} />
    </div>
  );
}
