import * as React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PageHero } from "@/components/marketing/PageHero";

// Scoped help landing reached from the onboarding flow's "Get help" affordance
// (e.g. brain-review ErrorState onGetHelp). Reuses the marketing help-center
// copy (categories + popular FAQs + support email) and surfaces a "back to
// setup" CTA so parents can return to the wizard they came from.
export default async function HelpOnboardingPage() {
  const t = await getTranslations("marketing.pages.help");
  const tOnboarding = await getTranslations("onboarding");
  const tBrain = await getTranslations("onboarding.brainReview");
  const cats = t.raw("categories") as { emoji: string; title: string; body: string }[];
  const faqs = t.raw("faqs") as { q: string; a: string }[];

  return (
    <>
      <PageHero eyebrow={`${tBrain("setup")} — ${t("title")}`} title={t("sub")} align="left" />
      <div className="mx-auto max-w-[1080px] px-6 pb-16 pt-2">
        <div className="grid gap-[18px] md:grid-cols-2 lg:grid-cols-3">
          {cats.map((c) => (
            <div key={c.title} className="rounded-[18px] border border-[#EFEAF8] bg-[#FBFAFE] p-6">
              <div className="mb-2.5 text-[30px]">{c.emoji}</div>
              <h3 className="font-heading text-lg font-bold text-[#1C1733]">{c.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#5B5470]">{c.body}</p>
            </div>
          ))}
        </div>
        <h2 className="mb-3.5 mt-9 font-heading text-2xl font-bold text-[#1C1733]">{t("popular")}</h2>
        <div className="flex flex-col gap-2.5">
          {faqs.map((f) => (
            <div key={f.q} className="rounded-[14px] border border-[#EFEAF8] bg-white p-5">
              <div className="mb-1.5 text-[15.5px] font-extrabold text-[#1C1733]">{f.q}</div>
              <p className="text-[14.5px] leading-relaxed text-[#5B5470]">{f.a}</p>
            </div>
          ))}
        </div>
        <div className="mt-6 rounded-[16px] border border-[#EAE4F7] bg-[#F4F1FB] p-5 text-[14.5px] text-[#5B5470]">
          {t("support")}
        </div>
        <div className="mt-6 flex items-center gap-2.5 text-[14px] font-bold">
          <Link
            href="/onboarding/assessment"
            className="rounded-pill bg-gradient-primary px-5 py-2.5 text-white shadow-purple"
          >
            {tOnboarding("back")}
          </Link>
          <Link href="/help" className="px-3 py-2.5 text-[#5B5470] hover:text-primary">
            {t("title")}
          </Link>
        </div>
      </div>
    </>
  );
}
