"use client";

/**
 * <SourceProvenance /> — the one "where did this come from" line (Slice 0).
 *
 * One component renders every source + freshness disclosure so wording
 * stays uniform across surfaces. Two audiences:
 *  - learner: plain language only ("From your school's plan · checked this
 *    morning") — never version numbers, provider ids, or reason codes;
 *  - staff/parent: source vocabulary verbatim + version + sync age.
 *
 * Freshness policy (component-contracts §2): unknown → the line is OMITTED
 * (never guessed, never zero); ≥7 days renders amber.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { freshnessBucket } from "./states";

const LEARNER_SOURCE_KEYS: Record<string, string> = {
  teacher_uploaded_plan: "schoolPlan",
  school_curriculum: "schoolPlan",
  district_curriculum: "schoolPlan",
  jurisdictional_curriculum: "standards",
  homeschool_framework: "homeschool",
  grade_level_fallback: "gradeLevel",
  holiday_plan: "holidayPlan",
  summer_bridge: "summerBridge",
};

export interface SourceProvenanceProps {
  /** Resolver vocabulary verbatim (CurriculumTargetSource). */
  source: string | null;
  audience: "learner" | "parent" | "staff";
  versionLabel?: string | null;
  provider?: "google_classroom" | "canvas_lms" | "schoology" | null;
  checkedAt?: string | null;
  publishedAt?: string | null;
  /** Learner audience renders degraded phrasing, staff sees the code. */
  degradationReason?: string | null;
  gradeBand?: string | null;
  className?: string;
}

export function SourceProvenance({
  source,
  audience,
  versionLabel,
  provider,
  checkedAt,
  publishedAt,
  degradationReason,
  gradeBand,
  className,
}: SourceProvenanceProps) {
  const t = useTranslations("provenance");
  const fresh = freshnessBucket(checkedAt);
  const freshText =
    fresh === null
      ? null
      : fresh.kind === "today"
        ? t("freshness.today")
        : fresh.kind === "days"
          ? t("freshness.daysAgo", { days: fresh.days })
          : t("freshness.staleDaysAgo", { days: fresh.days });
  const stale = fresh?.kind === "staleDays";

  let sourceText: string | null = null;
  if (audience === "learner") {
    if (degradationReason === "no_authoritative_curriculum_source" || source === "grade_level_fallback") {
      sourceText = gradeBand ? t("learner.gradeLevelWithGrade", { grade: gradeBand }) : t("learner.gradeLevel");
    } else {
      const key = source ? LEARNER_SOURCE_KEYS[source] : null;
      sourceText = key ? t(`learner.${key}`) : null;
    }
    if (!sourceText) return null; // no honest sentence → no line, never a guess
  } else {
    if (!source) return null;
    const bits = [source];
    if (versionLabel) bits.push(versionLabel);
    if (publishedAt) {
      const d = new Date(publishedAt);
      if (!Number.isNaN(d.getTime())) bits.push(t("staff.published", { date: d.toLocaleDateString() }));
    }
    if (provider) bits.push(provider);
    sourceText = bits.join(" · ");
  }

  return (
    <p
      className={cn(
        "text-[12px] font-semibold leading-snug",
        stale ? "text-amber-700" : "text-slate-500",
        className,
      )}
    >
      {sourceText}
      {freshText ? <> · {freshText}</> : null}
    </p>
  );
}
