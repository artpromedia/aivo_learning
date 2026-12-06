import { getTranslations } from "next-intl/server";
import { SchoolSafeguardingAccessList } from "@/components/admin/SchoolSafeguardingAccessList";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { resolveSchoolPageScope } from "@/lib/admin/school-scope";

/**
 * 34 CFR 300.623(d) / AG19: School admin safeguarding access list.
 * Lists the names and positions of active school staff authorized to access
 * personally identifiable safeguarding records for public inspection.
 */
export default async function SchoolSafeguardingAccessPage({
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
  return <SchoolSafeguardingAccessList schoolId={schoolId} />;
}
