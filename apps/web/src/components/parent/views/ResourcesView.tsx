"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Sparkles, Search, Bookmark, ChevronRight, FileText, BookOpen } from "lucide-react";
import { cn } from "@/lib/cn";
import { useParentLearners } from "../ParentLearnerContext";

// PHASE-3: resource cards are editorial content (a CMS / content service in
// production). They carry no learner data, so they live in i18n rather than
// lib/api — every visible string is still translated.
type Item = { title: string; desc: string; cat: string };

function slugify(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

const CATS = ["all", "learningTips", "iepSupport", "homeStrategies", "communication", "downloads"] as const;
const CAT_TINT: Record<string, string> = {
  learningTips: "bg-primary/10 text-primary-dark",
  iepSupport: "bg-emerald-50 text-emerald-600",
  homeStrategies: "bg-sky-50 text-sky-600",
  communication: "bg-orange-50 text-orange-600",
  downloads: "bg-amber-50 text-amber-600",
};
const RECO_BG = ["bg-primary/5", "bg-emerald-50/60", "bg-sky-50/60", "bg-orange-50/60"];

export function ResourcesView() {
  const t = useTranslations("parent.resources");
  const tc = useTranslations("common");
  const { activeLearner } = useParentLearners();
  const name = activeLearner?.firstName ?? tc("aLearner");

  const recommended = t.raw("recommended") as Item[];
  const list = t.raw("list") as Item[];
  const [cat, setCat] = React.useState<string>("all");

  const filtered = cat === "all" ? list : list.filter((r) => r.cat === cat);
  const saved = [
    { key: "iepChecklist", icon: FileText, tint: "bg-sky-50 text-sky-600" },
    { key: "visualSchedule", icon: FileText, tint: "bg-amber-50 text-amber-600" },
    { key: "readingRoutines", icon: BookOpen, tint: "bg-teal-50 text-teal-600" },
  ] as const;

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle", { learner: name })}</p>

      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div>
          {/* recommended */}
          <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
            <div className="mb-3.5 flex items-center gap-2 font-heading text-base font-bold text-ink">
              <Sparkles className="size-[18px] text-primary" aria-hidden /> {t("recommendedFor", { learner: name })}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {recommended.map((r, i) => (
                <div key={r.title} className={cn("rounded-[14px] border border-subtle p-4", RECO_BG[i % RECO_BG.length])}>
                  <span className={cn("inline-block rounded-pill px-2.5 py-1 text-[10px] font-extrabold", CAT_TINT[r.cat])}>
                    {t(`categories.${r.cat}`)}
                  </span>
                  <div className="mt-2.5 text-sm font-extrabold text-ink">{r.title}</div>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{r.desc}</p>
                  <Link href={`/parent/resources/${slugify(r.title)}`} className="mt-2.5 inline-block text-[12.5px] font-extrabold text-primary hover:underline">
                    {t("readGuide")} →
                  </Link>
                </div>
              ))}
            </div>
          </div>

          {/* category pills */}
          <div className="mt-4 flex flex-wrap gap-2">
            {CATS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCat(c)}
                aria-pressed={cat === c}
                className={cn(
                  "rounded-pill px-[15px] py-1.5 text-[12.5px] font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  cat === c ? "bg-primary text-white" : "border border-default bg-card text-muted-strong hover:bg-surface",
                )}
              >
                {t(`categories.${c}`)}
              </button>
            ))}
          </div>

          {/* list */}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {filtered.map((r) => (
              <div key={r.title} className="flex gap-3.5 rounded-[14px] border border-default bg-card p-4 shadow-card">
                <span className={cn("grid size-10 shrink-0 place-items-center rounded-[11px]", CAT_TINT[r.cat])}>
                  <BookOpen className="size-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-extrabold leading-snug text-ink">{r.title}</div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{r.desc}</p>
                  <span className={cn("mt-2 inline-block rounded-pill px-2 py-0.5 text-[10px] font-extrabold", CAT_TINT[r.cat])}>
                    {t(`categories.${r.cat}`)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* right rail */}
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2 rounded-[13px] border border-default bg-card px-3.5 py-3 text-[13px] text-muted-faint">
            <Search className="size-[15px]" aria-hidden /> {t("search")}
          </div>
          <div className="rounded-[18px] border border-default bg-card p-[18px] shadow-card">
            <div className="mb-3 flex items-center gap-2 font-heading text-[15px] font-bold text-ink">
              <Bookmark className="size-4 text-primary" aria-hidden /> {t("savedTitle")}
            </div>
            <div className="flex flex-col gap-2.5">
              {saved.map(({ key, icon: Icon, tint }) => (
                <div key={key} className="flex items-center gap-2.5">
                  <span className={cn("grid size-[30px] shrink-0 place-items-center rounded-lg", tint)}>
                    <Icon className="size-[15px]" aria-hidden />
                  </span>
                  <div className="text-[12.5px] font-bold text-ink">{t(`saved.${key}`)}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-[18px] bg-gradient-to-br from-primary to-primary-dark p-5 text-white">
            <div className="flex items-center gap-2 font-heading text-[15px] font-bold">
              <ChevronRight className="size-4" aria-hidden /> {t("helpTitle")}
            </div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-white/85">{t("helpBody")}</p>
            <Link
              href="/parent/messages"
              className="mt-3.5 block rounded-[11px] bg-white py-2.5 text-center text-[13px] font-extrabold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary"
            >
              {t("messageTeam")}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
