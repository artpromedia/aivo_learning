import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import { ContactPublicPage } from "@/components/public-site/ContactPage";
import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { MessageSquare, LifeBuoy, ShieldCheck, Wrench, Newspaper } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { JsonLd } from "@/components/marketing/JsonLd";
import { ContactForm } from "@/components/marketing/ContactForm";
import {
  SITE_URL, SITE_NAME, LEGAL_NAME, abs, websiteSchema, softwareApplicationSchema, breadcrumbSchema,
  localizedAlternates, marketingOpenGraph,
} from "@/lib/seo";

const PATH = "/contact";
const CONTACT_ICONS = [LifeBuoy, ShieldCheck, Wrench, Newspaper];
const CONTACT_TYPE = ["customer support", "privacy", "technical support", "press"];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.pages.contact.meta");
  const title = t("title");
  const description = t("description");
  return {
    title: { absolute: title },
    description,
    keywords: t("keywords"),
    alternates: await localizedAlternates(PATH),
    openGraph: await marketingOpenGraph({ title, description, path: PATH }),
    twitter: { card: "summary_large_image", title, description},
  };
}

export default async function ContactPage() {
  const t = await getTranslations("marketing.pages.contact");
  const tc = await getTranslations("marketing.common");
  const hero = t.raw("hero") as { eyebrow: string; title: string; sub: string };
  const cards = t.raw("cards") as { emoji: string; title: string; body: string; email: string }[];

  const org = {
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: SITE_NAME,
    legalName: LEGAL_NAME,
    url: SITE_URL,
    logo: abs("/assets/aivo-logo-purple.png"),
    contactPoint: cards.map((c, i) => ({ "@type": "ContactPoint", email: c.email, contactType: CONTACT_TYPE[i] ?? "customer support", availableLanguage: "English" })),
  };
  const graph = [
    org, websiteSchema(), softwareApplicationSchema(),
    {
      "@type": "ContactPage",
      "@id": `${SITE_URL}${PATH}#webpage`,
      url: `${SITE_URL}${PATH}`,
      name: t("meta.title"),
      description: t("meta.description"),
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#organization` },
    },
    breadcrumbSchema([{ name: tc("home"), path: "/" }, { name: t("breadcrumb"), path: PATH }]),
  ];

  if (oneProductPublicSiteEnabled()) return <><JsonLd graph={graph} />{await ContactPublicPage()}</>;

  return (
    <MarketingSurface variant="form">
    <>
      <JsonLd graph={graph} />

      {/* HERO */}
      <section className="relative overflow-hidden bg-canvas">
        <div className="mx-auto max-w-[900px] px-6 pb-10 pt-10 text-center">
          <nav aria-label="Breadcrumb" className="mb-6 text-xs font-bold text-muted-strong">
            <Link href="/" className="hover:text-ink">{tc("home")}</Link><span className="px-1.5">/</span>
            <span aria-current="page" className="text-muted">{t("breadcrumb")}</span>
          </nav>
          <span className="inline-flex items-center gap-2 rounded-pill bg-surface px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wide text-muted-strong"><MessageSquare className="size-4" aria-hidden /> {hero.eyebrow}</span>
          <h1 className="mx-auto mt-4 max-w-[640px] font-heading text-4xl font-bold leading-[1.07] tracking-[-0.5px] text-ink sm:text-5xl">{hero.title}</h1>
          <p className="mx-auto mt-4 max-w-[560px] text-lg leading-relaxed text-muted">{hero.sub}</p>
        </div>
      </section>

      {/* INBOXES + FORM */}
      <section className="bg-white">
        <div className="mx-auto grid max-w-[1040px] gap-10 px-6 pb-20 pt-4 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <h2 className="font-heading text-xl font-bold text-ink">{t("inboxesTitle")}</h2>
            <div className="mt-4 flex flex-col gap-3.5">
              {cards.map((c, i) => (
                <a key={c.email} href={`mailto:${c.email}`} className="flex items-start gap-3.5 rounded-lg border border-default bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-card">
                  <span className="grid size-11 shrink-0 place-items-center rounded-lg text-xl" >{React.createElement(CONTACT_ICONS[i % CONTACT_ICONS.length], { className: "size-5 text-action", "aria-hidden": true })}</span>
                  <div>
                    <div className="font-heading text-base font-extrabold text-ink">{c.title}</div>
                    <div className="mt-0.5 text-sm leading-relaxed text-muted">{c.body}</div>
                    <div className="mt-1.5 text-sm font-bold text-ink">{c.email}</div>
                  </div>
                </a>
              ))}
            </div>
          </div>
          <ContactForm />
        </div>
      </section>
    </>
    </MarketingSurface>
  );
}
