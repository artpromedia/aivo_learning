import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { AssessmentCta } from "@/components/marketing/AssessmentCta";
import { JsonLd } from "@/components/marketing/JsonLd";
import { tourFreePlanFacts } from "@/components/marketing/tour/ProductTourSection";
import { defaultLocale, dirForLocale, isValidLocale, localePath } from "@/i18n/config";
import type { FamilyPricingViewModel } from "@/lib/marketing/family-pricing-types";
import { PUBLIC_BRAND_NAME } from "@/lib/marketing/public-site-reads";
import { appHostUrl } from "@/lib/marketing-links";
import { abs, breadcrumbSchema, localizedAlternates, marketingOpenGraph, organizationSchema, softwareApplicationSchema, websiteSchema } from "@/lib/seo";
import { Preview } from "./Preview";
import family from "./Families.messages.json";
import messages from "./Preview.messages.json";
import styles from "./Preview.module.css";

export async function previewMetadata(path: string): Promise<Metadata> {
  const locale = await getLocale();
  const copy = messages[isValidLocale(locale) ? locale : defaultLocale];
  const title = `${copy.label} | ${PUBLIC_BRAND_NAME}`;
  const description = `${copy.question} ${copy.note}`;
  return {
    title: { absolute: title },
    description,
    alternates: await localizedAlternates(path),
    openGraph: await marketingOpenGraph({ title, description, path: localePath(locale, path) }),
    twitter: { card: "summary_large_image", title, description },
  };
}

export async function renderPreview(path: string, language: string, vm: FamilyPricingViewModel) {
  const locale = isValidLocale(language) ? language : defaultLocale;
  const copy = messages[locale];
  const url = localePath(locale, path);
  const free = tourFreePlanFacts(vm);
  const format = new Intl.NumberFormat(locale);
  const [plan, lesson, choices] = await Promise.all([
    getTranslations("marketing.gtm.tour.walkthrough.steps.free"),
    getTranslations("learner.lesson"),
    getTranslations("choiceShell"),
  ]);
  // The public shell only sends the marketing catalogue. Scope the additional
  // learner strings to the real choice renderer, never the whole signed-in app.
  const gridMessages = {
    learner: { lesson: { a11y: lesson.raw("a11y"), confirmSubmit: lesson.raw("confirmSubmit") } },
    choiceShell: { groupLabel: copy.line, speakChoice: choices.raw("speakChoice") },
  };
  return (
    <div id="preview" lang={locale} dir={dirForLocale(locale)} className={styles.preview}>
      <JsonLd graph={[
        organizationSchema(), websiteSchema(), ...(free ? [softwareApplicationSchema()] : []),
        {
          "@type": "WebPage", "@id": abs(url) + "#webpage", url: abs(url), inLanguage: locale,
          name: copy.label, description: `${copy.question} ${copy.note}`,
          isPartOf: { "@id": abs("/#website") }, about: { "@id": abs(free ? "/#software" : "/#organization") },
        },
        breadcrumbSchema([{ name: PUBLIC_BRAND_NAME, path: localePath(locale, "/") }, { name: copy.label, path: url }]),
      ]} />
      <Preview locale={locale} copy={copy} gridMessages={gridMessages} />
      <section id="tour" className={styles.plan}>
        <div>
          <h2>{copy.free}</h2>
          {free ? <>
            <p>{plan("price", { name: copy.free, price: free.price })}</p>
            <p>{plan("includes", { tutors: format.format(free.tutors), minutes: format.format(free.minutes) })}</p>
          </> : <p role="status">{copy.unavailable}</p>}
        </div>
        <div className={styles.actions}>
          <AssessmentCta href={appHostUrl("/signup?plan=free")} from="product_tour_free" size="default">{copy.signup}</AssessmentCta>
          <Link href={localePath(locale, "/families/pricing")}>{copy.pricing}</Link>
          <Link id="report" href={localePath(locale, "/families#observations")}>{family[locale].sample}</Link>
        </div>
      </section>
    </div>
  );
}
