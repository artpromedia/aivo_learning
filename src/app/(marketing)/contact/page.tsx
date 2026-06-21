import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { JsonLd } from "@/components/marketing/JsonLd";
import { ContactForm } from "@/components/marketing/ContactForm";
import {
  SITE_URL, SITE_NAME, LEGAL_NAME, abs, websiteSchema, softwareApplicationSchema, breadcrumbSchema,
  localizedAlternates, marketingOpenGraph,
} from "@/lib/seo";

const PATH = "/contact";
const ICON_BG = ["#F3EEFE", "#E6F7F4", "#FEF7E6", "#FCE7F3"];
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
    twitter: { card: "summary_large_image", title, description, images: ["/assets/aivo-logo-purple.png"] },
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

  return (
    <>
      <JsonLd graph={graph} />

      {/* HERO */}
      <section className="relative overflow-hidden bg-[radial-gradient(ellipse_70%_75%_at_50%_0%,#EEE7FC_0%,transparent_60%)]">
        <div className="mx-auto max-w-[900px] px-6 pb-10 pt-10 text-center">
          <nav aria-label="Breadcrumb" className="mb-6 text-[12.5px] font-bold text-[#8A82A0]">
            <Link href="/" className="hover:text-primary">{tc("home")}</Link><span className="px-1.5">/</span>
            <span className="text-[#5B5470]">{t("breadcrumb")}</span>
          </nav>
          <span className="inline-flex items-center gap-2 rounded-pill bg-primary/10 px-3.5 py-1.5 text-[12.5px] font-extrabold uppercase tracking-wide text-primary-dark">💬 {hero.eyebrow}</span>
          <h1 className="mx-auto mt-4 max-w-[640px] font-heading text-[40px] font-bold leading-[1.07] tracking-[-0.5px] text-[#1C1733] sm:text-[50px]">{hero.title}</h1>
          <p className="mx-auto mt-4 max-w-[560px] text-[17.5px] leading-relaxed text-[#5B5470]">{hero.sub}</p>
        </div>
      </section>

      {/* INBOXES + FORM */}
      <section className="bg-white">
        <div className="mx-auto grid max-w-[1040px] gap-10 px-6 pb-20 pt-4 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <h2 className="font-heading text-[20px] font-bold text-ink">{t("inboxesTitle")}</h2>
            <div className="mt-4 flex flex-col gap-3.5">
              {cards.map((c, i) => (
                <a key={c.email} href={`mailto:${c.email}`} className="flex items-start gap-3.5 rounded-[16px] border border-[#EFEAF8] bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-card">
                  <span className="grid size-11 shrink-0 place-items-center rounded-[12px] text-xl" style={{ background: ICON_BG[i % ICON_BG.length] }}>{c.emoji}</span>
                  <div>
                    <div className="font-heading text-base font-extrabold text-ink">{c.title}</div>
                    <div className="mt-0.5 text-sm leading-relaxed text-muted">{c.body}</div>
                    <div className="mt-1.5 text-sm font-bold text-primary">{c.email}</div>
                  </div>
                </a>
              ))}
            </div>
          </div>
          <ContactForm />
        </div>
      </section>
    </>
  );
}
