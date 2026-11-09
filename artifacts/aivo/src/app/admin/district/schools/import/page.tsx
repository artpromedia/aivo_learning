import { getTranslations } from "next-intl/server";
import { CsvBulkImport } from "@/components/admin/CsvBulkImport";

/**
 * District school bulk-import. The admin's tenant is derived server-side from
 * their JWT by admin-svc; no ids are entered here. Idempotent upsert by name.
 */
export default async function DistrictSchoolImportPage() {
  const t = await getTranslations("admin.district.pages");
  return (
    <div className="mx-auto max-w-3xl p-6">
      <CsvBulkImport
        entity="schools"
        breadcrumbs={[
          { label: t("districtBreadcrumb"), href: "/admin/district" },
          { label: t("schoolsTitle"), href: "/admin/district/schools" },
        ]}
      />
    </div>
  );
}
