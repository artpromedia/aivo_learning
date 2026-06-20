import * as React from "react";
import { getTranslations } from "next-intl/server";
import { PageHero } from "@/components/marketing/PageHero";

export default async function HowItWorksPage() {
  const t = await getTranslations("marketing.how");
  const steps = t.raw("steps") as { title: string; body: string }[];

  return (
    <>
      <PageHero eyebrow={t("eyebrow")} title={t("sub")} sub={t("body")} />
      <div className="mx-auto max-w-[820px] px-6 pb-16 pt-2">
        <ol className="flex flex-col gap-4">
          {steps.map((s, i) => (
            <li
              key={s.title}
              className="flex items-start gap-5 rounded-[20px] border border-[#EFEAF8] bg-[#FBFAFE] p-6"
            >
              <span className="grid size-12 shrink-0 place-items-center rounded-[14px] bg-gradient-primary-br font-heading text-xl font-bold text-white">
                {i + 1}
              </span>
              <div>
                <h3 className="font-heading text-[22px] font-bold text-[#1C1733]">{s.title}</h3>
                <p className="mt-1.5 text-base leading-relaxed text-[#5B5470]">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}
