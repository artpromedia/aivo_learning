"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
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
];

export function LearnerTabs({ learnerId, showHoliday = false }: { learnerId: string; showHoliday?: boolean }) {
  const t = useTranslations("parent.learnerProfile.tabs");
  // The Curriculum tab's label lives in the parent.curriculum namespace
  // (parent.learnerProfile.tabs has no curriculum key) — next-intl throws on
  // missing keys, so it is special-cased instead of guessed.
  const tCurriculum = useTranslations("parent.curriculum");
  // Holiday tab (syllabus-sync S4): rendered only when the server layout
  // resolved the holidayPlans flag on — flag off, the surface is absent.
  const tHoliday = useTranslations("parent.holiday");
  const pathname = usePathname();
  const base = `/parent/learners/${learnerId}`;

  const tabs = showHoliday ? [...TABS, { key: "holiday", seg: "holiday" }] : TABS;
  return (
    <div className="-mx-1 mt-3.5 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist">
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
              "shrink-0 rounded-[10px] px-4 py-2.5 text-[13.5px] font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
              active ? "bg-primary text-white" : "border border-default bg-card text-muted-strong hover:bg-surface",
            )}
          >
            {key === "curriculum" ? tCurriculum("title") : key === "holiday" ? tHoliday("tabLabel") : t(key)}
          </Link>
        );
      })}
    </div>
  );
}
