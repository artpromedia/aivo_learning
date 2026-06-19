import * as React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PageHero } from "./PageHero";

type LegalKey = "privacy" | "terms" | "cookie" | "coppa" | "ferpa" | "security" | "trust";

/** Shared renderer for the seven legal pages (FooterPages "legal" design). */
export async function LegalPage({ pageKey }: { pageKey: LegalKey }) {
  const t = await getTranslations(`marketing.legal.${pageKey}`);
  const tm = await getTranslations("marketing");
  const tl = await getTranslations("marketing.legal");
  const sections = t.raw("sections") as { heading: string; body: string }[];

  return (
    <>
      <PageHero eyebrow={t("title")} title={t("sub")} align="left" />
      <div className="mx-auto max-w-[760px] px-6 pb-16 pt-2">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-1.5 text-sm font-extrabold text-primary hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden /> {tm("back")}
        </Link>
        <p className="mb-6 text-[13.5px] text-[#A8A2BC]">{tl("updated")}</p>
        <div className="flex flex-col gap-6">
          {sections.map((s) => (
            <div key={s.heading}>
              <h2 className="mb-2 font-heading text-[20px] font-bold text-[#1C1733]">{s.heading}</h2>
              <p className="text-[15.5px] leading-relaxed text-[#3A3553]">{s.body}</p>
            </div>
          ))}
        </div>
        <div className="mt-6 rounded-[16px] border border-[#EAE4F7] bg-[#F4F1FB] p-5 text-[14.5px] text-[#5B5470]">
          {tl("footer")}
        </div>
      </div>
    </>
  );
}
