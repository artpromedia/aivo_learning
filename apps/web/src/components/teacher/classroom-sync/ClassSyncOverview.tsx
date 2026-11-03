"use client";

/**
 * D03 — the class-sync overview: the primary teacher journey that REPLACES
 * the approval inbox. Current planned focus, upcoming classwork with
 * symbol+word match chips (✓ matched · ≈ matched automatically · ⚠ needs a
 * look), sync health, and a link into corrections for the exceptions.
 * Excluded/withdrawn items never render; matched classwork never waits for
 * anyone.
 */
import * as React from "react";
import Link from "next/link";
import { AlertTriangle, Check, Sparkles } from "lucide-react";
import { useTranslations, useFormatter } from "next-intl";
import { cn } from "@/lib/cn";
import type { ClassSyncOverviewData, ClassworkMatch } from "@/lib/api/class-sync";
import { CourseContextHeader } from "./CourseContextHeader";
import { CurrentClassFocus } from "./CurrentClassFocus";
import { SourceChangeSummary } from "./SourceChangeSummary";

const MATCH_ICON = {
  matched: Check,
  auto: Sparkles,
  needs_look: AlertTriangle,
};

const MATCH_TONE: Record<ClassworkMatch, string> = {
  matched: "border-emerald-200 bg-emerald-50 text-emerald-700",
  auto: "border-emerald-200 bg-emerald-50 text-emerald-700",
  needs_look: "border-amber-200 bg-amber-50 text-amber-800",
};

export function MatchChip({ match }: { match: ClassworkMatch }) {
  const t = useTranslations("teacher.classSync.upcoming");
  const Icon = MATCH_ICON[match];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-pill border px-2 py-0.5 text-xs font-extrabold",
        MATCH_TONE[match],
      )}
    >
      <Icon className="size-3.5" aria-hidden /> {t(`match.${match}`)}
    </span>
  );
}

export function ClassSyncOverview({ overview }: { overview: ClassSyncOverviewData }) {
  const t = useTranslations("teacher.classSync");
  const format = useFormatter();
  const { upcoming, counts, provider } = overview;

  return (
    <div className="space-y-4">
      <CourseContextHeader overview={overview} />
      <SourceChangeSummary classId={overview.classroom.id} counts={counts} />
      <CurrentClassFocus focus={overview.focus} />

      <section aria-labelledby="upcoming-title" className="rounded-card border border-default bg-card p-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="upcoming-title" className="text-base font-bold text-ink">
            {t("upcoming.title")}
          </h2>
          {provider !== "none" && (
            <span className="text-xs text-muted-strong">{t("upcoming.syncedAutomatically")}</span>
          )}
        </div>
        {upcoming.length === 0 ? (
          <p className="mt-2 text-sm text-muted-strong">{t("upcoming.empty")}</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100">
            {upcoming.map((item) => (
              <li key={item.itemId} className="flex min-h-[44px] flex-wrap items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink">{item.title}</p>
                  {item.dueAt && (
                    <p className="text-xs text-muted-strong">
                      {t("upcoming.due", { date: format.dateTime(new Date(item.dueAt), { month: "short", day: "numeric" }) })}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <MatchChip match={item.match} />
                  {item.match === "needs_look" && (
                    <Link
                      href={`/teacher/classroom-sync/corrections?classId=${encodeURIComponent(overview.classroom.id)}`}
                      className="inline-flex min-h-[44px] items-center rounded-input px-2 text-xs font-bold text-sky-800 hover:bg-sky-50"
                    >
                      {t("upcoming.takeALook")}
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="sync-health-title" className="rounded-card border border-default bg-card p-4">
        <h2 id="sync-health-title" className="text-base font-bold text-ink">
          {t("health.title")}
        </h2>
        <dl className="mt-2 grid gap-1 text-sm text-ink sm:grid-cols-3">
          <div>
            <dt className="text-xs font-bold text-muted-strong">{t("health.lastSync")}</dt>
            <dd>
              {provider === "none"
                ? t("header.noProvider")
                : provider.lastSyncAt
                  ? format.dateTime(new Date(provider.lastSyncAt), { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
                  : t("header.never")}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-bold text-muted-strong">{t("health.linked")}</dt>
            <dd>{counts.aligned}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold text-muted-strong">{t("health.needsLook")}</dt>
            <dd>
              {counts.needsLook}
              {counts.needsLook > 0 && (
                <Link
                  href={`/teacher/classroom-sync/corrections?classId=${encodeURIComponent(overview.classroom.id)}`}
                  className="ml-2 text-xs font-bold text-sky-800 hover:underline"
                >
                  {t("upcoming.takeALook")}
                </Link>
              )}
            </dd>
          </div>
        </dl>
        {counts.needsLook > 0 && (
          <p className="mt-2 text-xs leading-5 text-muted-strong">{t("corrections.noneBlockers")}</p>
        )}
      </section>
    </div>
  );
}
