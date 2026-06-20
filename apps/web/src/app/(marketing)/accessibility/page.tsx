import * as React from "react";
import { Check } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PageHero } from "@/components/marketing/PageHero";

export default async function AccessibilityPage() {
  const t = await getTranslations("marketing.pages.accessibility");
  const checklist = t.raw("checklist") as string[];

  return (
    <>
      <PageHero eyebrow={t("title")} title={t("sub")} align="left" />
      <div className="mx-auto max-w-[1080px] px-6 pb-16 pt-2">
        <div className="max-w-[760px]">
          <p className="text-[16.5px] leading-[1.7] text-[#3A3553]">{t("body")}</p>
          <ul className="my-6 flex flex-col gap-3">
            {checklist.map((c) => (
              <li key={c} className="flex items-start gap-3 text-[15.5px] text-[#3A3553]">
                <Check className="mt-0.5 size-5 shrink-0 text-emerald-500" strokeWidth={2.4} aria-hidden />
                {c}
              </li>
            ))}
          </ul>
          <p className="text-[15px] text-[#5B5470]">{t("footer")}</p>
        </div>
      </div>
    </>
  );
}
