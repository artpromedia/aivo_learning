"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

const TABS = [
  { key: "overview", seg: "" },
  { key: "learningProfile", seg: "learning-profile" },
  { key: "iep", seg: "iep" },
  { key: "progress", seg: "progress" },
  { key: "gradebook", seg: "gradebook" },
  { key: "curriculum", seg: "curriculum" },
  { key: "classwork", seg: "classwork" },
  { key: "homework", seg: "homework" },
  { key: "work", seg: "work" },
  { key: "brain", seg: "brain-profile" },
  { key: "team", seg: "team" },
  { key: "readiness", seg: "readiness" },
  { key: "continuity", seg: "continuity" },
];

export function LearnerTabs({ learnerId, showHoliday = false }: { learnerId: string; showHoliday?: boolean }) {
  const t = useTranslations("parent.learnerProfile.tabs");
  // The Curriculum tab's label lives in the parent.curriculum namespace
  // (parent.learnerProfile.tabs has no curriculum key) — next-intl throws on
  // missing keys, so it is special-cased instead of guessed.
  const tContinuity = useTranslations("continuity");
  const tCurriculum = useTranslations("parent.curriculum");
  // Holiday tab (syllabus-sync S4): rendered only when the server layout
  // resolved the holidayPlans flag on — flag off, the surface is absent.
  const tHoliday = useTranslations("parent.holiday");
  const pathname = usePathname();
  const router = useRouter();
  const base = `/parent/learners/${learnerId}`;

  const tabs = showHoliday ? [...TABS, { key: "holiday", seg: "holiday" }] : TABS;
  const labelFor = (key: string) =>
    key === "continuity" ? tContinuity("overview.title") : key === "curriculum" ? tCurriculum("title") : key === "holiday" ? tHoliday("tabLabel") : t(key);

  const activeEntry =
    tabs.find(({ seg }) => {
      const href = seg ? `${base}/${seg}` : base;
      return seg ? pathname === href || pathname.startsWith(href + "/") : pathname === base;
    }) ?? tabs[0];
  const activeHref = activeEntry.seg ? `${base}/${activeEntry.seg}` : base;

  return (
    <div className="mt-3.5">
      {/* Narrow screens: labeled section menu instead of a cramped horizontal strip */}
      <div className="md:hidden">
        <label htmlFor={`learner-section-menu-${learnerId}`} className="block text-xs font-bold text-muted">
          {tContinuity("sectionsLabel")}
        </label>
        <select
          id={`learner-section-menu-${learnerId}`}
          aria-label={tContinuity("sectionsLabel")}
          data-testid="learner-detail-section-menu"
          value={activeHref}
          onChange={(e) => router.push(e.target.value)}
          className="mt-1 min-h-[44px] w-full rounded-md border border-default bg-card px-3 text-sm font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
        >
          {tabs.map(({ key, seg }) => {
            const href = seg ? `${base}/${seg}` : base;
            return (
              <option key={key} value={href}>
                {labelFor(key)}
              </option>
            );
          })}
        </select>
      </div>

      {/* Medium and wider screens: wrapping/scrollable tablist */}
      <div className="hidden flex-wrap gap-1.5 pb-1 md:flex" role="tablist" aria-label={tContinuity("sectionsLabel")}>
        {tabs.map(({ key, seg }) => {
          const href = seg ? `${base}/${seg}` : base;
          const active = seg ? pathname === href || pathname.startsWith(href + "/") : pathname === base;
          return (
            <Link
              key={key}
              href={href}
              role="tab"
              aria-selected={active}
              data-testid={`learner-detail-tab-${seg || "overview"}`}
              className={cn(
                "inline-flex min-h-[44px] shrink-0 items-center rounded-md px-3.5 py-2 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2",
                active ? "bg-action text-action-fg" : "border border-default bg-card text-muted-strong hover:bg-surface-hover",
              )}
            >
              {labelFor(key)}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
