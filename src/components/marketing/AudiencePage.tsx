import * as React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PageHero } from "./PageHero";

const CARD_BG: Record<"families" | "schools", string[]> = {
  families: ["#FCE7F3", "#F3EEFE", "#E6F7F4"],
  schools: ["#E6F7F4", "#EEF0FF", "#F3EEFE"],
};

/** For Parents / For Schools audience page (MarketingPages "audience" design). */
export async function AudiencePage({
  ns,
  ctaHref,
}: {
  ns: "families" | "schools";
  ctaHref: string;
}) {
  const t = await getTranslations(`marketing.${ns}`);
  const cards = t.raw("cards") as { emoji: string; title: string; body: string }[];
  const bg = CARD_BG[ns];

  return (
    <>
      <PageHero eyebrow={t("eyebrow")} title={t("sub")} sub={t("body")} />
      <div className="mx-auto max-w-[1080px] px-6 pb-16 pt-2">
        <div className="grid gap-[22px] md:grid-cols-3">
          {cards.map((c, i) => (
            <div key={c.title} className="rounded-[20px] border border-[#EFEAF8] bg-[#FBFAFE] p-7">
              <span
                className="mb-4 grid size-[50px] place-items-center rounded-[14px] text-2xl"
                style={{ background: bg[i % bg.length] }}
              >
                {c.emoji}
              </span>
              <h3 className="font-heading text-xl font-bold text-[#1C1733]">{c.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-[#5B5470]">{c.body}</p>
            </div>
          ))}
        </div>
        <div className="mt-9 flex flex-wrap items-center justify-between gap-7 rounded-[24px] border border-[#E4DDF4] bg-[linear-gradient(120deg,#F1ECFD,#EDE7FB)] p-9">
          <div className="min-w-[280px] flex-1">
            <h2 className="font-heading text-[30px] font-bold text-[#1C1733]">{t("ctaTitle")}</h2>
            <p className="mt-2 max-w-[460px] text-base leading-relaxed text-[#5B5470]">{t("ctaBody")}</p>
          </div>
          <Link
            href={ctaHref}
            className="whitespace-nowrap rounded-pill bg-gradient-primary px-[30px] py-[15px] font-heading text-[17px] font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("cta")}
          </Link>
        </div>
      </div>
    </>
  );
}
