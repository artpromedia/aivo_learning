import * as React from "react";
import { getTranslations } from "next-intl/server";
import { PageHero } from "@/components/marketing/PageHero";

export default async function AboutPage() {
  const t = await getTranslations("marketing.pages.about");
  const body = t.raw("body") as string[];
  const values = t.raw("values") as { emoji: string; title: string; body: string }[];

  return (
    <>
      <PageHero eyebrow={t("title")} title={t("sub")} align="left" />
      <div className="mx-auto max-w-[1080px] px-6 pb-16 pt-2">
        <div className="max-w-[760px]">
          {body.map((p, i) => (
            <p key={i} className={`text-[17px] leading-[1.7] text-[#3A3553] ${i > 0 ? "mt-4" : ""}`}>
              {p}
            </p>
          ))}
        </div>
        <div className="mt-8 grid gap-[18px] md:grid-cols-3">
          {values.map((v) => (
            <div key={v.title} className="rounded-[18px] border border-[#EFEAF8] bg-[#FBFAFE] p-6">
              <div className="mb-2.5 text-[28px]">{v.emoji}</div>
              <h3 className="font-heading text-lg font-bold text-[#1C1733]">{v.title}</h3>
              <p className="mt-1.5 text-[14.5px] leading-relaxed text-[#5B5470]">{v.body}</p>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
