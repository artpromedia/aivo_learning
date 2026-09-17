"use client";

/**
 * D03 — class + syllabus + provider context header for the class-sync
 * overview. Status is always symbol + word (never color alone): provider
 * freshness renders ● synced / ◐ last-known / ○ not synced yet, and a class
 * without an LMS mapping shows the direct-upload chip — an equivalent
 * journey, not an error state.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { providerLabel } from "@/components/classroom-sync/bits";
import type { ClassSyncOverviewData } from "@/lib/api/class-sync";

const chip = "inline-flex items-center gap-1 rounded-pill border px-2 py-0.5 text-[11px] font-extrabold";

function FreshnessChip({ provider }: { provider: ClassSyncOverviewData["provider"] }) {
  const t = useTranslations("teacher.classSync.header");
  if (provider === "none") {
    return <span className={cn(chip, "border-default bg-card text-muted-strong")}>○ {t("noProvider")}</span>;
  }
  const glyph = provider.freshness === "fresh" ? "●" : provider.freshness === "stale" ? "◐" : "○";
  const tone =
    provider.freshness === "fresh"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : provider.freshness === "stale"
        ? "border-amber-200 bg-amber-50 text-amber-800"
        : "border-default bg-card text-muted-strong";
  return (
    <span className={cn(chip, tone)}>
      {glyph} {t(provider.freshness)}
    </span>
  );
}

export function CourseContextHeader({ overview }: { overview: ClassSyncOverviewData }) {
  const t = useTranslations("teacher.classSync.header");
  const { classroom, syllabus, provider } = overview;
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="font-heading text-[24px] font-bold text-ink">{classroom.name}</h1>
        <p className="mt-0.5 text-[13px] text-muted-strong">
          {syllabus ? syllabus.title : t("noSyllabusYet")}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {provider !== "none" && (
            <span className={cn(chip, "border-default bg-card text-muted-strong")}>
              {providerLabel(provider.provider)}
              {provider.courseName ? ` · ${provider.courseName}` : ""}
            </span>
          )}
          <FreshnessChip provider={provider} />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Link
          href={`/teacher/classroom-sync/link?classId=${encodeURIComponent(classroom.id)}`}
          className="inline-flex min-h-[44px] items-center rounded-input border border-default bg-card px-4 text-[13px] font-bold text-ink hover:bg-slate-50"
        >
          {syllabus ? t("changeSyllabus") : t("addSyllabus")}
        </Link>
        <Link
          href="/teacher/syllabus"
          className="inline-flex min-h-[44px] items-center rounded-input border border-default bg-card px-4 text-[13px] font-bold text-ink hover:bg-slate-50"
        >
          {t("adjustPacing")}
        </Link>
      </div>
    </header>
  );
}
