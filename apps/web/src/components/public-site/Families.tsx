import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { getLocale } from "next-intl/server";
import { FAMILY_TRIAL_OFFER_VERSION } from "@aivo/billing-entitlements";
import { defaultLocale, dirForLocale, isValidLocale, localePath, type Locale } from "@/i18n/config";
import { JsonLd } from "@/components/marketing/JsonLd";
import { Questions } from "@/components/gate3/familyInteractive";
import labels from "@/components/gate3/familyMessages.json";
import type { FamilyPricingViewModel } from "@/lib/marketing/family-pricing-types";
import { PUBLIC_BRAND_NAME, readGovernedPublicClaim } from "@/lib/marketing/public-site-reads";
import { localizedAlternates, marketingOpenGraph, SITE_URL, websiteSchema } from "@/lib/seo";
import copy from "./Families.messages.json";
import styles from "./Families.module.css";

type Path = "/families" | "/families/pricing";

export function familyLocale(value: string): Locale {
  const language = value.toLowerCase().split(/[-_]/)[0];
  return isValidLocale(language) ? language : defaultLocale;
}

function details(locale: Locale, path: Path) {
  const pricing = path === "/families/pricing";
  return {
    title: (pricing ? labels[locale].price : labels[locale].family) + " | " + PUBLIC_BRAND_NAME,
    description: pricing ? copy[locale].compare : copy[locale].intro,
  };
}

export async function familyMetadata(path: Path): Promise<Metadata> {
  const locale = familyLocale(await getLocale());
  const { title, description } = details(locale, path);
  return {
    title: { absolute: title },
    description,
    alternates: await localizedAlternates(path),
    openGraph: await marketingOpenGraph({ title, description, path: localePath(locale, path) }),
    twitter: { card: "summary_large_image", title, description },
  };
}

function Page({ path, locale, children }: { path: Path; locale: Locale; children: ReactNode }) {
  const { title, description } = details(locale, path);
  const url = SITE_URL + localePath(locale, path);
  return (
    <div className={styles.page} lang={locale} dir={dirForLocale(locale)}>
      <JsonLd graph={[websiteSchema(), {
        "@type": "WebPage", "@id": url + "#webpage", url, name: title, description,
        inLanguage: locale, isPartOf: { "@id": SITE_URL + "/#website" },
      }]} />
      {children}
    </div>
  );
}

function Claim({ id, title }: { id: string; title?: string }) {
  // D15 keeps otherwise verified records visible past a review reminder.
  const record = readGovernedPublicClaim(id);
  if (record.status !== "available") return null;
  return (
    <>
      {title && <h2>{title}</h2>}
      <div data-claim-id={process.env.NODE_ENV !== "production" ? record.claimId : undefined} lang="en" dir="ltr">
        <p>{record.text}</p>
        {record.disclosure && <p className={styles.meta}>{record.disclosure}</p>}
      </div>
    </>
  );
}

// The two dates and the log time are the fictional classroom example from the approved sample.
function Observations({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const common = labels[locale];
  const shortDate = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", timeZone: "UTC" });
  const recorded = new Intl.DateTimeFormat(locale, {
    month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
    timeZone: "America/Chicago", timeZoneName: "short",
  });
  const entries = [
    { date: "2026-12-08", support: common.prompt },
    { date: "2026-12-11", support: common.alone },
  ];
  const timestamp = "2026-12-11T15:30:00-06:00";
  return (
    <section className={styles.band} id="observations" tabIndex={-1}>
      <h2>{t.observations}</h2>
      <div className={styles.pair}>
        <article className={styles.panel}>
          <p className={styles.meta}>{t.math}</p>
          <h3>{t.skill}</h3>
          <p>{t.contrast}</p>
          <table>
            <caption>{t.caption}</caption>
            <thead>
              <tr><th scope="col">{t.date}</th><th scope="col">{t.observer}</th><th scope="col">{t.support}</th></tr>
            </thead>
            <tbody>
              {entries.map(({ date, support }) => (
                <tr key={date}>
                  <th scope="row"><time dateTime={date}>{shortDate.format(new Date(date))}</time></th>
                  <td>{t.teacher}</td>
                  <td>{support}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={styles.meta}>
            {t.source} · <time dateTime={timestamp}>{recorded.format(new Date(timestamp))}</time>
          </p>
        </article>
        <article className={styles.panel}>
          <h3>{common.control}</h3>
          <Claim id="virtual-brain-governance" />
          <div className={styles.actions}>
            <Link href={localePath(locale, "/trust/ai-governance")}>{common.library} <ArrowRight aria-hidden /></Link>
            <Link href={localePath(locale, "/trust/privacy-child-data")}>{common.safety}</Link>
          </div>
        </article>
      </div>
    </section>
  );
}

export function FamiliesOverview({ locale }: { locale: Locale }) {
  const common = labels[locale];
  const t = copy[locale];
  return (
    <Page path="/families" locale={locale}>
      <section className={styles.hero}>
        <div className={styles.copy}>
          <p className={styles.eyebrow}>{common.family}</p>
          <h1>{t.title}</h1>
          <p>{t.intro}</p>
          <div className={styles.actions}>
            <a className={styles.primary} href="#observations">{t.sample} <ArrowRight aria-hidden /></a>
            <Link href={localePath(locale, "/platform/tour#preview")}>{common.demo} <ArrowRight aria-hidden /></Link>
          </div>
        </div>
        <Image className={styles.photo} src="/gate3/early-primary.webp" width={1000} height={667}
          alt={common["ui.hero1"]} priority sizes="(max-width: 800px) 90vw, (max-width: 1250px) 46vw, 580px" />
      </section>
      <Observations locale={locale} />
      <section className={styles.band}>
        <h2>{common.faq}</h2>
        <div className={styles.panel}>
          <Questions className={styles.questions}>
            <details id="iep"><summary>{common.iep}</summary><p>{common.iepbody}</p></details>
            <details id="homeschool"><summary>{common.homeschool}</summary><p>{common.homebody}</p></details>
            <details id="privacyq"><summary>{common.privacyq}</summary>
              <Link href={localePath(locale, "/trust/privacy-child-data")}>{common.safety}</Link>
            </details>
            <details id="pilot"><summary>{common.pilot}</summary><p>{common.pilotbody}</p>
              <Link href={localePath(locale, "/family-experiences")}>{common.experiences}</Link>
            </details>
          </Questions>
        </div>
      </section>
      <div className={styles.actions}>
        <Link className={styles.primary} href={localePath(locale, "/families/get-started")}>{common.free}</Link>
        <Link href={localePath(locale, "/families/pricing")}>{common.compare}</Link>
        <Link href={localePath(locale, "/families/welcome-back")}>{common.welcome}</Link>
        <Link href={localePath(locale, "/families/recover")}>{common.recover}</Link>
      </div>
    </Page>
  );
}

export function FamiliesPricing({ locale, vm, children }: {
  locale: Locale;
  vm: FamilyPricingViewModel;
  children: ReactNode;
}) {
  const t = copy[locale];
  const common = labels[locale];
  // A verified trial description still does not mean that billing serves this offer.
  const trial = !vm.degraded && vm.offerVersion === FAMILY_TRIAL_OFFER_VERSION
    && vm.plans.some(plan => plan.familyTrial && plan.trialHref);
  return (
    <Page path="/families/pricing" locale={locale}>
      <div className={styles.intro}>
        <p className={styles.eyebrow}>{common.price}</p>
        <h1>{t.pricing}</h1>
        <p>{t.compare}</p>
      </div>
      <div className={styles.plans}>{children}</div>
      {!vm.degraded && <p className={styles.source}>{t.catalog} · <bdi>{vm.catalogVersion}</bdi></p>}
      {trial && <section className={styles.trial}><Claim id="pricing-trial" title={t.trial} /></section>}
      <div className={styles.actions}>
        <Link href={localePath(locale, "/family-experiences")}>{common.experiences}</Link>
        <Link href={localePath(locale, "/institutions/schools-districts#cost")}>{common.schools}</Link>
      </div>
    </Page>
  );
}
