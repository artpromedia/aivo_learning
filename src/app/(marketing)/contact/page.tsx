import * as React from "react";
import { getTranslations } from "next-intl/server";
import { PageHero } from "@/components/marketing/PageHero";
import { ContactForm } from "@/components/marketing/ContactForm";

const ICON_BG = ["#F3EEFE", "#E6F7F4", "#EAF1FE", "#FEF7E6"];

export default async function ContactPage() {
  const t = await getTranslations("marketing.pages.contact");
  const cards = t.raw("cards") as { emoji: string; title: string; body: string }[];

  return (
    <>
      <PageHero eyebrow={t("title")} title={t("sub")} align="left" />
      <div className="mx-auto max-w-[1080px] px-6 pb-16 pt-2">
        <div className="grid max-w-[900px] gap-[18px] md:grid-cols-2">
          <div className="flex flex-col gap-3.5">
            {cards.map((c, i) => (
              <div
                key={c.title}
                className="flex items-start gap-3.5 rounded-[16px] border border-[#EFEAF8] bg-white p-5"
              >
                <span
                  className="grid size-11 shrink-0 place-items-center rounded-[12px] text-xl"
                  style={{ background: ICON_BG[i % ICON_BG.length] }}
                >
                  {c.emoji}
                </span>
                <div>
                  <div className="font-heading text-base font-extrabold text-[#1C1733]">{c.title}</div>
                  <div className="mt-0.5 text-sm leading-relaxed text-[#5B5470]">{c.body}</div>
                </div>
              </div>
            ))}
          </div>
          <ContactForm />
        </div>
      </div>
    </>
  );
}
