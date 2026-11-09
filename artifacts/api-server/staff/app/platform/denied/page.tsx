import { getTranslations } from "next-intl/server";
import { PageHeader, Card } from "@/components/primitives";

/** Permission-denied state for an authenticated platform user lacking a grant. */
export default async function DeniedPage() {
  const t = await getTranslations("errors");
  return (
    <div>
      <PageHeader title={t("deniedTitle")} subtitle={t("deniedSubtitle")} />
      <Card>
        <p className="text-sm text-slate-600">{t("deniedBody")}</p>
      </Card>
    </div>
  );
}
