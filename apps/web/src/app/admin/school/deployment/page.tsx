import { getTranslations } from "next-intl/server";
import { DistrictDeployment } from "@/components/admin/DistrictDeployment";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { resolveSchoolPageScope } from "@/lib/admin/school-scope";

/** One school's slice of the district deployment: seats, admin invite, roster and blockers. */
export default async function SchoolDeploymentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { session, schoolId } = await resolveSchoolPageScope(searchParams);
  if (session?.role === "sped_lead") {
    const t = await getTranslations("admin");
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied title={t("deniedTitle")} body={t("deniedBody")} />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-heading text-2xl font-bold text-ink">School rollout</h1>
      <DistrictDeployment scope="school" schoolId={schoolId} />
    </div>
  );
}
