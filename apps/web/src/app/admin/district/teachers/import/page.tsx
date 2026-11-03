import { getTranslations } from "next-intl/server";
import { CsvBulkImport } from "@/components/admin/CsvBulkImport";

/**
 * District teacher bulk-import. Provisions staff accounts (TEACHER / SPED_LEAD)
 * scoped to the admin's tenant (from their JWT), optionally assigning each to a
 * school by name. Idempotent upsert by email.
 */
export default async function DistrictTeacherImportPage() {
  const t = await getTranslations("admin.district.pages");
  return (
    <div className="mx-auto max-w-3xl p-6">
      <CsvBulkImport
        entity="teachers"
        breadcrumbs={[
          { label: t("districtBreadcrumb"), href: "/admin/district" },
          { label: t("staffTitle"), href: "/admin/district/staff" },
        ]}
      />
    </div>
  );
}
