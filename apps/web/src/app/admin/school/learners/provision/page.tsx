import { getTranslations } from "next-intl/server";
import { ProvisionLearnerWizard } from "@/components/provision/ProvisionLearnerWizard";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";

export const dynamic = "force-dynamic";

/**
 * School-admin learner provisioning (§24/§12). The school-admin layout gates the
 * role; identity-svc re-checks role + tenant scope and resolves the learner's
 * school from the acting admin when not supplied.
 */
export default async function SchoolProvisionLearnerPage() {
  const t = await getTranslations("admin.schoolConsole");
  return (
    <div>
      <AdminPageHeader
        crumbs={[{ label: t("provision.crumbLearners"), href: "/admin/school/learners" }, { label: t("provision.title") }]}
        crumbsLabel={t("breadcrumb")}
        title={t("provision.title")}
        lede={t("provision.lede")}
      />
      <ProvisionLearnerWizard audience="school" backHref="/admin/school/learners" />
    </div>
  );
}
