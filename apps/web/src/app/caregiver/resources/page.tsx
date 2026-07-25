"use client";

import * as React from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { useCaregiverScope } from "@/components/caregiver/CaregiverScope";

const CARD_BG = ["bg-primary/5", "bg-amber-50", "bg-teal-50", "bg-sky-50"];

function slugify(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export default function CaregiverResourcesPage() {
  const t = useTranslations("caregiver.resources");
  const tc = useTranslations("common");
  const locale = useLocale();
  const { activeLearner, invitingParentName, nameFor } = useCaregiverScope();
  const learnerName = (activeLearner ? nameFor(activeLearner.learnerId) : null) ?? tc("aLearner");
  const inviterName = invitingParentName ?? tc("aLearner");
  // Server-provided cards (same read as mobile); bundled catalog copy is the
  // instant loading state — it is the same source the API serves.
  const content = useResult(() => api.getResourceLibrary(locale), [locale]);
  const rawCards =
    (content.status === "success" ? content.data?.cards : undefined) ??
    (t.raw("cards") as { emoji: string; title: string; body: string; cta: string }[]);
  const cards = rawCards.map((c) => ({
    ...c,
    body: c.body.replace(/\{learner\}/g, learnerName),
  }));

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle", { learner: learnerName, inviter: inviterName })}</p>

      <div className="mt-5 grid gap-3.5 sm:grid-cols-2">
        {cards.map((c, i) => (
          <div key={c.title} className={`rounded-[16px] border border-subtle p-5 ${CARD_BG[i % CARD_BG.length]}`}>
            <div className="grid size-11 place-items-center rounded-[12px] bg-white text-xl">{c.emoji}</div>
            <div className="mt-3 font-heading text-base font-bold text-ink">{c.title}</div>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">{c.body}</p>
            <Link href={`/caregiver/resources/${slugify(c.title)}`} className="mt-2.5 inline-block text-[12.5px] font-extrabold text-primary hover:underline">{c.cta} →</Link>
          </div>
        ))}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3.5 rounded-[16px] border border-amber-200 bg-amber-50/70 px-[18px] py-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-white text-xl">💬</span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-extrabold text-amber-800">{t("helpTitle")}</div>
          <div className="text-[12.5px] text-amber-900/80">{t("helpBody", { inviter: inviterName })}</div>
        </div>
        <Link href="/caregiver/messages" className="rounded-[11px] border border-amber-300 bg-card px-4 py-2.5 text-[13px] font-extrabold text-amber-800 hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          {t("openMessages")}
        </Link>
      </div>
    </div>
  );
}
