import * as React from "react";
import { getTranslations } from "next-intl/server";
import { PageHero } from "@/components/marketing/PageHero";

export default async function CareersPage() {
  const t = await getTranslations("marketing.pages.careers");
  const jobs = t.raw("jobs") as { title: string; meta: string }[];

  return (
    <>
      <PageHero eyebrow={t("title")} title={t("sub")} align="left" />
      <div className="mx-auto max-w-[1080px] px-6 pb-16 pt-2">
        <div className="flex max-w-[840px] flex-col gap-3">
          {jobs.map((j) => (
            <div
              key={j.title}
              className="flex items-center gap-4 rounded-[16px] border border-[#EFEAF8] bg-white p-5 sm:px-6"
            >
              <div className="flex-1">
                <h3 className="font-heading text-lg font-bold text-[#1C1733]">{j.title}</h3>
                <div className="text-sm text-[#8A82A0]">{j.meta}</div>
              </div>
              <a
                href="mailto:careers@aivolearning.com?subject=Application"
                className="whitespace-nowrap rounded-pill bg-[#F3EEFE] px-5 py-2.5 font-heading text-sm font-semibold text-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                {t("apply")} →
              </a>
            </div>
          ))}
        </div>
        <div className="mt-6 max-w-[840px] rounded-[18px] border border-[#EAE4F7] bg-[#F4F1FB] p-6 text-[15px] text-[#5B5470]">
          {t("ctaBody")}
        </div>
      </div>
    </>
  );
}
