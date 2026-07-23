import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, getLocale } from "next-intl/server";
import { ChevronDown } from "lucide-react";
import { JsonLd } from "@/components/marketing/JsonLd";
import {
  SITE_URL, SITE_NAME, abs, organizationSchema, websiteSchema,
  breadcrumbSchema, faqSchema, localizedAlternates,
} from "@/lib/seo";
import { ogLocale } from "@/i18n/config";
import { AIVO_PAD_CONFIG, padPriceDisplay } from "@/lib/aivo-pad";
import { PadColorProvider } from "@/components/marketing/pad/pad-color-context";
import { PadAnnouncementBar } from "@/components/marketing/pad/PadAnnouncementBar";
import { PadHeroSection } from "@/components/marketing/pad/PadHeroSection";
import { PadSpecsSection } from "@/components/marketing/pad/PadSpecsSection";
import { PadWaitlistBand } from "@/components/marketing/pad/PadWaitlistBand";
import { PadStickyCta } from "@/components/marketing/pad/PadStickyCta";
import {
  PadPricingViewTracker, PadPricingCtas, PadSchoolInquiryLink, PadFinalCtaButtons,
} from "@/components/marketing/pad/PadPricingExtras";

/**
 * AIVO Pad product page (design_handoff_aivo_pad). Honesty contract: the page
 * renders ONLY what AIVO_PAD_CONFIG confirms — pricing defaults to
 * "announced soon", the spec table carries no numeric figures, and no launch
 * dates/regions are promised anywhere. The waitlist is free; the optional
 * refundable deposit (≥ $75) is config-gated.
 */

const WHY_TINTS = [
  { bg: "#FCE7F3", fg: "#EC4899" },
  { bg: "#F3EEFE", fg: "#7C3AED" },
  { bg: "#E6F7F4", fg: "#0D9488" },
  { bg: "#FEF7E6", fg: "#D97706" },
];

const WHY_ICONS: React.ReactNode[] = [
  <g key="sensory"><circle cx="12" cy="12" r="3" /><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z" /></g>,
  <path key="adaptive" d="M12 2a3 3 0 0 0-3 3 3 3 0 0 0-3 3 3 3 0 0 0 0 6 3 3 0 0 0 3 3 3 3 0 0 0 6 0 3 3 0 0 0 3-3 3 3 0 0 0 0-6 3 3 0 0 0-3-3 3 3 0 0 0-3-3z" />,
  <g key="privacy"><rect x="3" y="11" width="18" height="10" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></g>,
  <g key="durable"><path d="M12 2 4 5v6c0 5 3.5 8 8 11 4.5-3 8-6 8-11V5l-8-3Z" /><path d="m9 12 2 2 4-4" /></g>,
];

const SUITE_ICONS: Record<string, string> = {
  explorer: "/assets/pad/icon-explorer.png",
  navigator: "/assets/pad/icon-navigator.png",
  scholar: "/assets/pad/icon-scholar.png",
};

const STORY_IMAGES = [
  { src: "/assets/pad/lifestyle-desk.png", side: "left" as const, tall: false },
  { src: "/assets/pad/privacy-macro.png", side: "right" as const, tall: false },
  { src: "/assets/pad/rear-hero-charcoal.png", side: "left" as const, tall: true },
  { src: "/assets/pad/detail-stylus-charcoal.png", side: "right" as const, tall: false },
];

const DETAIL_TILES = ["kickstand", "tactile", "usbc", "speakers"] as const;
const TILE_SRC: Record<(typeof DETAIL_TILES)[number], string> = {
  kickstand: "/assets/pad/tile-kickstand.png",
  tactile: "/assets/pad/tile-tactile.png",
  usbc: "/assets/pad/tile-usbc.png",
  speakers: "/assets/pad/tile-speakers.png",
};

const CheckIcon = ({ className = "" }: { className?: string }) => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#10B981" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
    <circle cx="12" cy="12" r="10" />
    <path d="m8 12 3 3 5-6" />
  </svg>
);

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.aivoPad.meta");
  const locale = await getLocale();
  const title = t("title");
  const description = t("description");
  return {
    title: { absolute: title },
    description,
    keywords: t("keywords"),
    alternates: await localizedAlternates("/aivo-pad"),
    openGraph: { type: "website", locale: ogLocale[locale as keyof typeof ogLocale] ?? "en_US", url: `${SITE_URL}/aivo-pad`, siteName: SITE_NAME, title, description, images: [{ url: "/assets/pad/hero-web-violet.png", width: 1200, height: 630, alt: "AIVO Pad" }] },
    twitter: { card: "summary_large_image", title, description, images: ["/assets/pad/hero-web-violet.png"] },
  };
}

export default async function AivoPadPage() {
  const t = await getTranslations("marketing.aivoPad");
  const tc = await getTranslations("marketing.common");
  const cfg = AIVO_PAD_CONFIG;
  const price = padPriceDisplay(cfg);

  const why = t.raw("why.items") as { title: string; body: string }[];
  const suiteApps = t.raw("suite.apps") as { id: string; name: string; body: string }[];
  const stories = t.raw("stories.items") as { kicker: string; title: string; body: string; points?: string[]; note?: string }[];
  const boxItems = t.raw("pricingSection.box.items") as string[];
  const schoolItems = t.raw("pricingSection.schools.items") as string[];
  const pathways = t.raw("pathways.cards") as { title: string; body: string; cta: string }[];

  // FAQ: static items plus the two config-driven answers (pricing + deposit),
  // spliced into the prototype's order (Q2 pricing, Q4 deposit).
  const faqStatic = t.raw("faq.items") as { q: string; a: string }[];
  const minDeposit = `$${cfg.minDeposit}`;
  const priceFaq = {
    q: t("faq.priceQ"),
    a:
      price.status === "confirmed"
        ? t("faq.priceConfirmedA", { price: `$${cfg.basePrice ?? 0}` })
        : price.status === "estimated"
          ? t("faq.priceEstimatedA", { price: `$${cfg.basePrice ?? 0}` })
          : t("faq.priceUnannouncedA"),
  };
  const depositFaq = {
    q: t("faq.depositQ"),
    a: cfg.depositEnabled ? t("faq.depositEnabledA", { amount: minDeposit }) : t("faq.depositDisabledA"),
  };
  const faq = [faqStatic[0], priceFaq, faqStatic[1], depositFaq, ...faqStatic.slice(2)];

  const graph = [
    organizationSchema(),
    websiteSchema(),
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}/aivo-pad#webpage`,
      url: `${SITE_URL}/aivo-pad`,
      name: t("meta.title"),
      description: t("meta.description"),
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#organization` },
      primaryImageOfPage: abs("/assets/pad/hero-web-violet.png"),
    },
    // Product node — no offer/price until pricing is confirmed in config.
    // Never invent prices, dates, or regions in structured data either.
    {
      "@type": "Product",
      name: cfg.name,
      description: t("meta.description"),
      url: `${SITE_URL}/aivo-pad`,
      brand: { "@id": `${SITE_URL}/#organization` },
      category: "Educational tablet",
      image: cfg.variants.map((v) => abs(v.images.hero)),
      ...(price.status === "confirmed" && cfg.basePrice
        ? {
            offers: {
              "@type": "Offer",
              price: String(cfg.basePrice),
              priceCurrency: cfg.currency,
              availability: "https://schema.org/PreOrder",
              url: `${SITE_URL}/aivo-pad`,
            },
          }
        : {}),
    },
    breadcrumbSchema([{ name: tc("home"), path: "/" }, { name: t("breadcrumb"), path: "/aivo-pad" }]),
    faqSchema(faq),
  ];

  return (
    <PadColorProvider>
      <JsonLd graph={graph} />
      <PadAnnouncementBar />
      <PadHeroSection />

      {/* WHY */}
      <section aria-labelledby="pad-why" className="pb-16 pt-[72px]">
        <div className="mx-auto max-w-[1200px] px-6 text-center">
          <div className="mb-3 text-[12.5px] font-extrabold uppercase tracking-[2.2px] text-primary">{t("why.eyebrow")}</div>
          <h2 id="pad-why" className="mb-3 font-heading text-[40px] font-bold text-[#1C1733]">{t("why.title")}</h2>
          <p className="mx-auto mb-[46px] max-w-[600px] text-lg leading-relaxed text-[#5B5470]">{t("why.sub")}</p>
          <div className="grid gap-[22px] text-left sm:grid-cols-2 lg:grid-cols-4">
            {why.map((item, i) => (
              <div key={item.title} className="rounded-[22px] border border-[#EFEAF8] bg-white p-[26px] shadow-[0_8px_24px_rgba(60,40,110,0.04)]">
                <span aria-hidden className="mb-4 flex size-[50px] items-center justify-center rounded-[14px]" style={{ background: WHY_TINTS[i % WHY_TINTS.length].bg }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={WHY_TINTS[i % WHY_TINTS.length].fg} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    {WHY_ICONS[i % WHY_ICONS.length]}
                  </svg>
                </span>
                <h3 className="mb-2 font-heading text-[19px] font-bold text-[#1C1733]">{item.title}</h3>
                <p className="text-[14.5px] leading-relaxed text-[#5B5470]">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* LEARNING SUITE */}
      <section aria-labelledby="pad-suite" className="bg-[linear-gradient(180deg,#F4F1FB,#EDE7FB)] py-[70px]">
        <div className="mx-auto grid max-w-[1200px] items-center gap-[52px] px-6 lg:grid-cols-2">
          <div className="min-w-0 rounded-[26px] border border-[#EFEAF8] bg-white p-[18px] shadow-[0_24px_54px_rgba(60,40,110,0.12)]">
            <img src="/assets/pad/suite-picker.png" alt={t("suite.pickerAlt")} className="block w-full rounded-2xl" loading="lazy" />
            <div className="px-1.5 pb-0.5 pt-2.5 text-[12.5px] text-[#A8A2BC]">{t("suite.caption")}</div>
          </div>
          <div className="min-w-0">
            <div className="mb-3 text-[12.5px] font-extrabold uppercase tracking-[2.2px] text-primary">{t("suite.eyebrow")}</div>
            <h2 id="pad-suite" className="mb-3.5 font-heading text-[40px] font-bold leading-[1.08] text-[#1C1733]">{t("suite.title")}</h2>
            <p className="mb-[26px] text-[17px] leading-relaxed text-[#5B5470]">{t("suite.sub")}</p>
            <div className="mb-[26px] flex flex-col gap-4">
              {suiteApps.map((app) => (
                <div key={app.id} className="flex items-center gap-4 rounded-[18px] border border-[#EFEAF8] bg-white px-[18px] py-3.5">
                  <img src={SUITE_ICONS[app.id]} alt="" aria-hidden className="size-[52px] flex-none rounded-[13px] object-cover" loading="lazy" />
                  <div>
                    <div className="font-heading text-[17px] font-semibold text-[#1C1733]">{app.name}</div>
                    <div className="text-[14.5px] text-[#5B5470]">{app.body}</div>
                  </div>
                </div>
              ))}
            </div>
            <Link href="/features" className="inline-flex items-center gap-[9px] rounded-pill border-[1.5px] border-[#E0D6F7] bg-white px-6 py-[13px] font-heading text-base font-semibold text-primary transition hover:border-[#C4B5FD]">
              {t("suite.cta")} →
            </Link>
          </div>
        </div>
      </section>

      {/* FEATURE STORIES */}
      <section aria-label={t("stories.label")} className="pb-[30px] pt-[76px]">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-[72px] px-6">
          {stories.map((story, i) => {
            const img = STORY_IMAGES[i];
            const imgAlt = t(`stories.alts.${i}`);
            const imageEl = (
              <div className={`min-w-0 overflow-hidden rounded-[26px] border border-[#EFEAF8] shadow-[0_18px_44px_rgba(60,40,110,0.08)] ${img.tall ? "bg-[#F6F4FB]" : ""}`}>
                <img src={img.src} alt={imgAlt} loading="lazy" className={`block w-full object-cover ${img.tall ? "h-[420px]" : "h-full"}`} />
              </div>
            );
            const textEl = (
              <div className="min-w-0">
                <div className="mb-2.5 text-[12.5px] font-extrabold uppercase tracking-[2.2px] text-primary">{story.kicker}</div>
                <h3 className="mb-3 font-heading text-[30px] font-bold text-[#1C1733]">{story.title}</h3>
                <p className="mb-4 text-base leading-[1.65] text-[#5B5470]">{story.body}</p>
                {story.points && (
                  <div className="flex flex-col gap-2.5 text-[15px] font-semibold text-[#2A2540]">
                    {story.points.map((p) => (
                      <span key={p} className="flex items-center gap-2.5"><CheckIcon className="flex-none" />{p}</span>
                    ))}
                  </div>
                )}
                {story.note && (
                  <div className="flex items-center gap-[9px] text-sm font-semibold text-[#8A82A0]">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#10B981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M12 2 4 5v6c0 5 3.5 8 8 11 4.5-3 8-6 8-11V5l-8-3Z" />
                    </svg>
                    {story.note}
                  </div>
                )}
              </div>
            );
            return (
              <div key={story.title} className="grid items-center gap-14 lg:grid-cols-2">
                {img.side === "left" ? (
                  <>
                    {imageEl}
                    {textEl}
                  </>
                ) : (
                  <>
                    <div className="order-2 lg:order-1">{textEl}</div>
                    <div className="order-1 lg:order-2">{imageEl}</div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* DETAILS GRID */}
      <section aria-labelledby="pad-details" className="pb-[76px] pt-16">
        <div className="mx-auto max-w-[1200px] px-6">
          <h3 id="pad-details" className="mb-[22px] font-heading text-[28px] font-bold text-[#1C1733]">{t("details.title")}</h3>
          <div className="grid grid-cols-2 gap-[18px] lg:grid-cols-4">
            {DETAIL_TILES.map((tile) => (
              <div key={tile} className="min-w-0 overflow-hidden rounded-[20px] border border-[#EFEAF8]">
                <img src={TILE_SRC[tile]} alt={t(`details.alts.${tile}`)} loading="lazy" className="block h-[210px] w-full object-cover" />
              </div>
            ))}
          </div>
        </div>
      </section>

      <PadSpecsSection />

      {/* PRICING */}
      <section id="pricing" aria-labelledby="pad-pricing" className="py-[72px]">
        <div className="mx-auto max-w-[1200px] px-6">
          <PadPricingViewTracker />
          <div className="mb-10 text-center">
            <div className="mb-3 text-[12.5px] font-extrabold uppercase tracking-[2.2px] text-primary">{t("pricingSection.eyebrow")}</div>
            <h2 id="pad-pricing" className="mb-2.5 font-heading text-[40px] font-bold text-[#1C1733]">{t("pricingSection.title")}</h2>
            <p className="mx-auto max-w-[560px] text-[17px] leading-relaxed text-[#5B5470]">{t("pricingSection.sub")}</p>
          </div>
          <div className="grid items-stretch gap-[22px] lg:grid-cols-2">
            <div className="min-w-0 rounded-[26px] border-[1.5px] border-[#E0D6F7] bg-white px-9 py-[34px] shadow-[0_18px_44px_rgba(96,60,180,0.08)]">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-3.5">
                <div className="font-heading text-2xl font-bold text-[#1C1733]">{cfg.name}</div>
                <span className="inline-flex items-center gap-[7px] rounded-pill bg-[#ECFDF5] px-3 py-[5px] text-[12.5px] font-extrabold text-[#059669]">
                  <span aria-hidden className="size-[7px] rounded-full bg-emerald-500" />
                  {t("hero.availability")}
                </span>
              </div>
              <div className="mb-1 font-heading text-[34px] font-bold text-[#1C1733]">
                {price.status === "unannounced"
                  ? t("price.unannounced.line")
                  : t(`price.${price.status}.line`, { price: `$${(cfg.basePrice ?? 0).toLocaleString("en-US")}` })}
              </div>
              <div className="mb-[18px] text-sm font-semibold text-[#8A82A0]">{t(`price.${price.status}.sub`)}</div>
              {cfg.depositEnabled && (
                <div className="mb-[18px] rounded-[14px] border border-[#EFEAF8] bg-[#FBF9FE] px-4 py-3 text-sm font-semibold text-[#5B5470]">
                  {t("hero.depositLine", { amount: minDeposit })}
                </div>
              )}
              <div className="mb-3 text-[14.5px] font-extrabold text-[#1C1733]">{t("pricingSection.box.title")}</div>
              <div className="mb-3.5 flex flex-col gap-2.5">
                {boxItems.map((item) => (
                  <span key={item} className="flex items-center gap-[11px] text-[15px] font-semibold text-[#2A2540]">
                    <span aria-hidden className="flex size-6 flex-none items-center justify-center rounded-full bg-[#ECFDF5]">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#10B981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
                    </span>
                    {item}
                  </span>
                ))}
              </div>
              <div className="mb-[22px] text-[13px] text-[#A8A2BC]">{t("pricingSection.box.note")}</div>
              <PadPricingCtas />
              {price.showEstimateDisclaimer && (
                <div className="mt-4 text-[12.5px] leading-normal text-[#A8A2BC]">{t("pricingSection.estimateDisclaimer")}</div>
              )}
            </div>
            <div className="flex min-w-0 flex-col rounded-[26px] border border-[#EFEAF8] bg-[#FBFAFE] px-9 py-[34px]">
              <div className="mb-1.5 font-heading text-2xl font-bold text-[#1C1733]">{t("pricingSection.schools.title")}</div>
              <p className="mb-[18px] text-[15.5px] leading-[1.65] text-[#5B5470]">{t("pricingSection.schools.body")}</p>
              <div className="mb-6 flex flex-col gap-2.5">
                {schoolItems.map((item) => (
                  <span key={item} className="flex items-center gap-[11px] text-[15px] font-semibold text-[#2A2540]">
                    <span aria-hidden className="flex size-6 flex-none items-center justify-center rounded-full bg-[#F3EEFE]">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#7C3AED" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
                    </span>
                    {item}
                  </span>
                ))}
              </div>
              <div className="mt-auto">
                <PadSchoolInquiryLink className="inline-flex items-center gap-[9px] rounded-pill border-[1.5px] border-[#E0D6F7] bg-white px-[26px] py-3.5 font-heading text-base font-semibold text-primary transition hover:border-[#C4B5FD]">
                  {t("pricingSection.schools.cta")} →
                </PadSchoolInquiryLink>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PATHWAYS */}
      <section aria-labelledby="pad-pathways" className="bg-[#F4F1FB] py-[70px]">
        <div className="mx-auto max-w-[1200px] px-6">
          <h2 id="pad-pathways" className="mb-[30px] text-center font-heading text-4xl font-bold text-[#1C1733]">{t("pathways.title")}</h2>
          <div className="grid gap-[22px] lg:grid-cols-3">
            {[
              { img: "/assets/pad/lifestyle-sofa.png", href: "/aivo-pad/reserve", color: "text-primary", external: false },
              { img: "/assets/pad/detail-dashboard.png", href: "/for-schools", color: "text-[#2563EB]", external: false },
              { img: "/assets/pad/rear-lavender.png", href: "/contact", color: "text-[#0D9488]", external: false },
            ].map((card, i) => (
              <div key={pathways[i].title} className="flex min-w-0 flex-col overflow-hidden rounded-[22px] border border-[#EFEAF8] bg-white shadow-[0_8px_24px_rgba(60,40,110,0.05)]">
                <img src={card.img} alt={t(`pathways.alts.${i}`)} loading="lazy" className="block h-[170px] w-full object-cover" />
                <div className="flex flex-1 flex-col px-[26px] py-6">
                  <h3 className="mb-2 font-heading text-[21px] font-bold text-[#1C1733]">{pathways[i].title}</h3>
                  <p className="mb-4 text-[14.5px] leading-relaxed text-[#5B5470]">{pathways[i].body}</p>
                  {i === 2 ? (
                    <PadSchoolInquiryLink className={`mt-auto text-[15px] font-extrabold ${card.color} hover:underline`}>
                      {pathways[i].cta} →
                    </PadSchoolInquiryLink>
                  ) : (
                    <Link href={card.href} className={`mt-auto text-[15px] font-extrabold ${card.color} hover:underline`}>
                      {pathways[i].cta} →
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <PadWaitlistBand />

      {/* FAQ */}
      <section aria-labelledby="pad-faq" className="pb-[76px] pt-2">
        <div className="mx-auto max-w-[820px] px-6">
          <h2 id="pad-faq" className="mb-2 text-center font-heading text-[34px] font-bold text-[#1C1733]">{t("faq.title")}</h2>
          <p className="mb-[30px] text-center text-base text-[#5B5470]">{t("faq.sub")}</p>
          <div className="border-t border-[#EFEAF8]">
            {faq.map((item) => (
              <details key={item.q} className="group border-b border-[#EFEAF8]">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-1 py-[19px] text-left text-[16.5px] font-extrabold text-[#1C1733] transition hover:text-primary marker:content-none [&::-webkit-details-marker]:hidden">
                  <span>{item.q}</span>
                  <ChevronDown aria-hidden className="size-5 flex-none text-primary transition-transform duration-200 group-open:rotate-180" strokeWidth={2.4} />
                </summary>
                <p className="px-1 pb-5 pr-[34px] text-[15px] leading-[1.65] text-[#5B5470]">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section aria-labelledby="pad-final" className="pb-[76px]">
        <div className="mx-auto max-w-[1200px] px-6">
          <div className="relative overflow-hidden rounded-[30px] bg-[linear-gradient(120deg,#7C3AED,#6D28D9)] px-12 py-14 text-center shadow-[0_24px_60px_rgba(124,58,237,0.3)]">
            <h2 id="pad-final" className="mb-3.5 font-heading text-[42px] font-bold text-white">{t("finalCta.title")}</h2>
            <p className="mx-auto mb-[30px] max-w-[520px] text-lg leading-relaxed text-[#EADCFB]">{t("finalCta.sub")}</p>
            <PadFinalCtaButtons />
            <img src="/assets/cloud-coach.png" alt="" aria-hidden loading="lazy" className="absolute -bottom-2.5 right-6 w-[120px]" />
          </div>
        </div>
      </section>

      <PadStickyCta />
    </PadColorProvider>
  );
}
