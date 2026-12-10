import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { MAIN_SITE_URL, PRIVACY_EMAIL } from "@/lib/site";
import { PageHeader } from "@/components/page-kit";

export async function Concern({ kind }: { kind: "safety" | "privacy" }) {
  const t = await getTranslations("help.discover");
  const common = await getTranslations("help.common");
  const home = await getTranslations("help.home");
  const title = t(kind);
  return (
    <>
      <PageHeader title={title} crumbs={[{ name: common("helpHome"), href: "/" }, { name: title }]} />
      <div className="guide-concern">
        <p>{t(kind === "safety" ? "safetyHelp" : "privacyHelp")}</p>
        <p>{t("adult")}</p>
        <div className="guide-links">
          {kind === "safety" ? <Link href="/contact">{common("contactSupport")}</Link> : (
            <>
              <a href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</a>
              <a href={`${MAIN_SITE_URL}/legal/privacy`}>{home("privacyLink")}</a>
              <Link href="/account-security">{t("security")}</Link>
            </>
          )}
        </div>
      </div>
    </>
  );
}
