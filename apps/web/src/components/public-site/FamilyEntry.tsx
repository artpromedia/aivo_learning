import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { dirForLocale } from "@/i18n/config";
import { JsonLd } from "@/components/marketing/JsonLd";
import { GtmStructuredData, type GtmContent } from "@/components/marketing/gtm/GtmSubPage";
import { MarketingPageView } from "@/components/marketing/MarketingPageView";
import { appHostUrl } from "@/lib/marketing-links";
import type { FamilyPricingViewModel } from "@/lib/marketing/family-pricing-types";
import { organizationSchema, websiteSchema } from "@/lib/seo";
import { FamilyEntryJourney } from "./FamilyEntryJourney";
import family from "./Families.module.css";
import styles from "./FamilyEntry.module.css";

type Entry =
  | { page: "getStarted"; path: "/families/get-started"; vm: FamilyPricingViewModel }
  | { page: "recover"; statusUrl: string }
  | { page: "welcomeBack" };

function Cards({ items }: { items: NonNullable<GtmContent["sections"][number]["items"]> }) {
  return (
    <div className={styles.cards}>
      {items.map(item => (
        <div key={item.title} className={family.panel}>
          <h3>{item.title}</h3>
          {item.chip && <strong>{item.chip}</strong>}
          <p>{item.body}</p>
        </div>
      ))}
    </div>
  );
}

async function SignupActions() {
  const t = await getTranslations("marketing.cta");
  return (
    <div className={family.actions}>
      <a href={appHostUrl("/signup")} className={family.primary}>{t("startFreeForMyLearner")}</a>
      <Link href="/families/pricing">{t("seeFamilyPricing")}</Link>
    </div>
  );
}

async function GetStarted({ path, vm }: Extract<Entry, { page: "getStarted" }>) {
  const t = await getTranslations("marketing.gtm.getStarted");
  const sections = t.raw("sections") as GtmContent["sections"];
  const close = t.raw("close") as GtmContent["close"];
  return (
    <>
      <MarketingPageView route={path} />
      <FamilyEntryJourney vm={vm} />
      {sections.map(section => (
        <section key={section.title}>
          <h2>{section.title}</h2>
          {section.body && <p>{section.body}</p>}
          {section.items?.length ? <Cards items={section.items} /> : null}
        </section>
      ))}
      <section className={family.panel}>
        <h2>{close.title}</h2>
        <p>{close.body}</p>
        <SignupActions />
      </section>
    </>
  );
}

async function Recovery() {
  const t = await getTranslations("marketing.gtm.recover");
  const steps = t.raw("steps") as { title: string; body: string }[];
  return (
    <section>
      <h2>{t("stepsTitle")}</h2>
      <ol className={styles.steps}>
        {steps.map((step, index) => (
          <li key={step.title} className={family.panel}>
            <span className={styles.number} aria-hidden>{index + 1}</span>
            <div>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </div>
          </li>
        ))}
      </ol>
      <p>{t("supportNote")}</p>
    </section>
  );
}

async function Returning() {
  const t = await getTranslations("marketing.gtm.welcomeBack");
  return (
    <section>
      <h2>{t("pathsTitle")}</h2>
      <Cards items={t.raw("paths")} />
      <p>
        {t("recoveryPointer")}{" "}
        <Link href="/families/recover">{t("recoveryLink")}<ArrowRight size={18} aria-hidden /></Link>
      </p>
    </section>
  );
}

// Signup and pricing belong only to get-started. Recovery never depends on an account or offer read.
export async function FamilyEntry(entry: Entry) {
  const locale = await getLocale();
  const t = await getTranslations(`marketing.gtm.${entry.page}`);
  const hero = t.raw("hero") as GtmContent["hero"];
  let actions: ReactNode;
  if (entry.page === "getStarted") {
    actions = <SignupActions />;
  } else {
    actions = (
      <div className={family.actions}>
        <a href={appHostUrl("/signin")} className={family.primary}>
          {entry.page === "recover" ? t("recoverCta") : t("continueCta")}
        </a>
        {entry.page === "recover" && <a href={entry.statusUrl}>{t("statusCta")}</a>}
      </div>
    );
  }

  return (
    <div className={`${family.page} ${styles.page}`} lang={locale} dir={dirForLocale(locale)}>
      {entry.page === "getStarted"
        ? <GtmStructuredData ns={entry.page} path={entry.path} />
        : <JsonLd graph={[organizationSchema(), websiteSchema()]} />}
      <section className={`${family.panel} ${styles.hero}`}>
        <p className={styles.eyebrow}>{hero.eyebrow}</p>
        <h1>{hero.title}</h1>
        <p>{hero.lede}</p>
        {actions}
        {entry.page === "welcomeBack" && <p>{t("note")}</p>}
        {hero.note && <p>{hero.note}</p>}
      </section>
      {entry.page === "getStarted" && <GetStarted {...entry} />}
      {entry.page === "recover" && <Recovery />}
      {entry.page === "welcomeBack" && <Returning />}
    </div>
  );
}
