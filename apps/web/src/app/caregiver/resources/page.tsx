"use client";

import * as React from "react";
import Link from "next/link";
import { BookOpen, Heart, Leaf, MessageSquare, Sparkles } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { useCaregiverScope } from "@/components/caregiver/CaregiverScope";
import { CarePage, CarePageHeader, CareSection } from "@/components/care-workspace/CarePage";

const RESOURCE_ICONS = [BookOpen, Heart, Leaf, Sparkles];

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
    <CarePage>
      <CarePageHeader title={t("title")} description={t("subtitle", { learner: learnerName, inviter: inviterName })} />

      <div className="grid gap-3 sm:grid-cols-2">
        {cards.map((c, i) => (
          <div key={c.title} className="min-w-0 rounded-md border border-default bg-card p-4">
            <div className="grid size-10 place-items-center rounded-sm border border-default bg-surface">
              {React.createElement(RESOURCE_ICONS[i % RESOURCE_ICONS.length], { className: "size-5 text-ink-2", "aria-hidden": true })}
            </div>
            <div className="mt-3 font-heading text-base font-bold text-ink">{c.title}</div>
            <p className="mt-1 text-sm leading-relaxed text-muted">{c.body}</p>
            <Link href={`/caregiver/resources/${slugify(c.title)}`} className="mt-2.5 inline-flex min-h-10 items-center text-sm font-bold text-action hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">{c.cta} →</Link>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-md border border-default bg-surface px-4 py-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-sm border border-default bg-card"><MessageSquare className="size-5 text-ink-2" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold text-ink">{t("helpTitle")}</div>
          <div className="text-sm text-ink-2">{t("helpBody", { inviter: inviterName })}</div>
        </div>
        <Link href="/caregiver/messages" className="inline-flex min-h-10 items-center rounded-sm border border-default bg-card px-4 text-sm font-bold text-action hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
          {t("openMessages")}
        </Link>
      </div>
    </CarePage>
  );
}
