import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { BookOpen, ChartNoAxesCombined, ClipboardList, Focus, Users } from "lucide-react";
import { JsonLd } from "@/components/marketing/JsonLd";
import { dirForLocale, isValidLocale, localePath } from "@/i18n/config";
import { PUBLIC_BRAND_NAME } from "@/lib/marketing/public-site-reads";
import {
  abs, breadcrumbSchema, localizedAlternates, marketingOpenGraph, organizationSchema,
  softwareApplicationSchema, websiteSchema,
} from "@/lib/seo";
import home from "./Home.messages.json";
import family from "./Families.messages.json";
import messages from "./Platform.messages.json";
import shared from "./PublicSite.module.css";
import styles from "./Platform.module.css";

const path = "/platform";

export async function platformMetadata(locale: string): Promise<Metadata> {
  const t = messages[isValidLocale(locale) ? locale : "en"];
  const title = t.title + " | " + PUBLIC_BRAND_NAME;
  const description = t.intro;
  return {
    title: { absolute: title },
    description,
    alternates: await localizedAlternates(path),
    openGraph: await marketingOpenGraph({ title, description, path: localePath(locale, path) }),
    twitter: { card: "summary_large_image", title, description },
  };
}

export async function PlatformOverview({ locale }: { locale: string }) {
  const lang = isValidLocale(locale) ? locale : "en";
  const t = messages[lang];
  const sample = family[lang];
  const nav = await getTranslations("marketing.nav");
  const href = (target: string) => localePath(lang, target);
  const current = href(path);
  const label = nav("groups.platform");

  // Existing public links and redirects target these five section IDs.
  const sections = [
    {
      id: "learner-profile", heading: t.profile, body: t.profileBody, Icon: BookOpen,
      links: [{ href: "/trust/ai-governance", text: nav("items.aiGovernance") }],
    },
    {
      id: "insights", heading: t.insights, body: t.insightsBody, Icon: ChartNoAxesCombined,
      links: [{ href: "/families#observations", text: sample.sample }],
    },
    {
      id: "teams", heading: t.teams, body: t.teamsBody, Icon: Users,
      links: [
        { href: "/institutions/schools-districts", text: nav("items.schoolsDistricts") },
        { href: "/trust/privacy-child-data", text: nav("items.privacyChildData") },
      ],
    },
    {
      id: "iep-support", heading: t.iep, body: t.iepBody, Icon: ClipboardList,
      links: [
        { href: "/institutions/special-education", text: nav("items.specialEducation") },
        { href: "/families#iep", text: nav("families") },
      ],
    },
    { id: "focus", heading: t.focus, body: t.focusBody, Icon: Focus, links: [] },
  ];
  return (
    <div className={shared.home} lang={lang} dir={dirForLocale(lang)}>
      <JsonLd graph={[
        organizationSchema(), websiteSchema(), softwareApplicationSchema(),
        {
          "@type": "WebPage", "@id": abs(current) + "#webpage", url: abs(current), inLanguage: lang,
          name: t.title, description: t.intro, primaryImageOfPage: abs("/gate3/early-primary.webp"),
          isPartOf: { "@id": abs("/#website") }, about: { "@id": abs("/#organization") },
        },
        breadcrumbSchema([{ name: PUBLIC_BRAND_NAME, path: href("/") }, { name: label, path: current }]),
      ]} />
      <section className={shared.hero}>
        <div className={shared.intro}>
          <strong>{label}</strong>
          <h1>{t.title}</h1>
          <p>{t.intro}</p>
          <div className={shared.actions}>
            <Link className={shared.action} href={href("/platform/tour")}>{home[lang].lesson}</Link>
            <Link href={href("/tutors")}>{home[lang].explore}</Link>
          </div>
        </div>
        <Image src="/gate3/early-primary.webp" alt={t.photo} className={shared.photo}
          width={1000} height={667} priority unoptimized />
      </section>
      <nav aria-label={label} className={styles.sections}>
        {sections.map(({ id, heading }) => <a key={id} href={"#" + id}>{heading}</a>)}
      </nav>
      <div className={styles.grid}>
        {sections.map(({ id, heading, body, Icon, links }) => (
          <section key={id} id={id} className={styles.panel} tabIndex={-1}>
            <div className={styles.content}>
              <span className={shared.symbol}><Icon aria-hidden size={26} /></span>
              <h2>{heading}</h2>
              <p>{body}</p>
              <div className={styles.links}>
                {links.map((link) => <Link key={link.href} href={href(link.href)}>{link.text}</Link>)}
                {id === "focus" && <a href="https://help.aivolearning.com/contact">{nav("items.helpCenter")}</a>}
              </div>
            </div>
            {id === "learner-profile" && (
              <aside className={styles.example}>
                <strong>{sample.math}</strong>
                <h3>{sample.skill}</h3>
                <p>{sample.contrast}</p>
                <span>{sample.source}</span>
              </aside>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
