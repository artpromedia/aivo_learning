"use client";

/**
 * D07 — pick the child, group or class the weekly plan is for. Contexts
 * come from real relationships only (owned classrooms + accepted
 * learner-teacher grants); a homeschool/out-of-school child shows the
 * "direct" badge, a no-LMS class the "school" badge. Switching context is
 * a HARD reset upstream — drafts, attachments and cached profiles never
 * carry across children (wrong-child prevention).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import type { LearningContext } from "@/lib/api/weekly-plans";

export function LearningContextPicker({
  contexts,
  selectedId,
  onSelect,
}: {
  contexts: LearningContext[];
  selectedId: string | null;
  onSelect: (context: LearningContext) => void;
}) {
  const t = useTranslations("teacher.weekly.contexts");
  if (contexts.length === 0) {
    return <p className="rounded-card border border-default bg-card p-4 text-[13px] text-muted-strong">{t("empty")}</p>;
  }
  return (
    <nav aria-label={t("label")} className="flex flex-wrap gap-2">
      {contexts.map((c) => (
        <button
          key={`${c.kind}-${c.id}`}
          type="button"
          aria-pressed={selectedId === c.id}
          onClick={() => onSelect(c)}
          className={cn(
            "inline-flex min-h-[44px] items-center gap-2 rounded-pill border px-4 text-[13px] font-bold",
            selectedId === c.id
              ? "border-sky-400 bg-sky-50 text-sky-900"
              : "border-default bg-card text-ink hover:bg-slate-50",
          )}
        >
          {c.name}
          <span className="rounded-pill border border-default bg-card px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-muted-strong">
            {c.setting === "direct" ? t("badgeDirect") : t("badgeSchool")}
          </span>
        </button>
      ))}
    </nav>
  );
}
