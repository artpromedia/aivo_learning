import * as React from "react";
import { getTranslations } from "next-intl/server";
import { PageHero } from "@/components/marketing/PageHero";

interface Tutor {
  name: string;
  subject: string;
  emoji: string;
  color: string;
  bg: string;
  desc: string;
}

export default async function TutorsPage() {
  const t = await getTranslations("marketing.tutorsPage");
  const tm = await getTranslations("marketing");
  const tutors = tm.raw("tutors14") as Tutor[];

  return (
    <>
      <PageHero eyebrow={t("eyebrow")} title={t("sub")} sub={t("body")} />
      <div className="mx-auto max-w-[1200px] px-6 pb-16 pt-2">
        <div className="grid gap-[18px] sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {tutors.map((tu) => (
            <div
              key={tu.name}
              className="rounded-[20px] border border-[#EFEAF8] bg-white p-[22px] shadow-card"
            >
              <div className="mb-2.5 flex items-center gap-3">
                <span
                  className="grid size-[46px] place-items-center rounded-[13px] text-2xl"
                  style={{ background: tu.bg }}
                >
                  {tu.emoji}
                </span>
                <div>
                  <div className="font-heading text-lg font-bold text-[#1C1733]">{tu.name}</div>
                  <div className="text-[12.5px] font-extrabold" style={{ color: tu.color }}>
                    {tu.subject}
                  </div>
                </div>
              </div>
              <p className="text-sm leading-relaxed text-[#5B5470]">{tu.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
