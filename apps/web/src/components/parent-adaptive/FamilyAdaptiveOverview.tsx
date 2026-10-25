"use client";

/**
 * PARENT-OVERVIEW-01 — the family "this week" card cluster.
 *
 * Self-contained: fetches its own projection envelope and renders the parent
 * area's visual language (white cards, uppercase eyebrows, calm states).
 * Honesty rules (doc 03):
 *   · every card renders real evidence or its honest empty copy — a week
 *     with no data is words ("no evidence yet"), never a zero or a red;
 *   · grade-level GOAL vs PRESENTED-AT are never conflated — levels come
 *     from the existing progress-to-grade-level read when it returns data,
 *     otherwise the card says "unavailable" (we never compute levels here);
 *   · supports render as tools ("that's the system working"), no deficit or
 *     diagnosis language anywhere.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  BookOpenCheck,
  Brain,
  CalendarClock,
  ChevronRight,
  Hand,
  LifeBuoy,
  Ruler,
  Sparkles,
} from "lucide-react";
import { dataStateTone, skillStateTone, type SourceEnvelope } from "@aivo/adaptive-states";
import { StateChip } from "@/components/adaptive/StateChip";
import { useResult } from "@/lib/api/useResult";
import { getProgressToGradeLevel } from "@/lib/api/adaptive-learning";
import { LevelLabel } from "@aivo/learner-ui";
import { useLevelCopy } from "@/lib/levels/useLevelCopy";
import { humanizeSubjectKey, subjectTutorLeaf } from "@/lib/levels/subjectName";
import { LevelVsGradeStrip } from "@/components/parent/LevelVsGradeStrip";
import type { FamilyOverviewVM } from "@/server/services/adaptive-family/types";
import { fetchFamilyOverview } from "./api";

function useOverview(learnerId: string) {
  const [envelope, setEnvelope] = React.useState<SourceEnvelope<FamilyOverviewVM> | null>(null);
  React.useEffect(() => {
    let cancelled = false;
    setEnvelope(null);
    fetchFamilyOverview(learnerId).then((env) => {
      if (!cancelled) setEnvelope(env);
    });
    return () => {
      cancelled = true;
    };
  }, [learnerId]);
  return envelope;
}

const fmtDay = (iso: string): string =>
  new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });

function OverviewCard({
  eyebrow,
  eyebrowClass,
  icon,
  children,
  wide,
}: {
  eyebrow: string;
  eyebrowClass?: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div
      className={
        "rounded-2xl border border-default bg-card p-5 shadow-card" +
        (wide ? " md:col-span-2" : "")
      }
    >
      <div className="mb-2.5 flex items-center gap-2">
        {icon}
        <div
          className={
            "text-[10.5px] font-extrabold uppercase tracking-[0.12em] " +
            (eyebrowClass ?? "text-muted")
          }
        >
          {eyebrow}
        </div>
      </div>
      {children}
    </div>
  );
}

function EmptyLine({ children }: { children: React.ReactNode }) {
  return <p className="text-[13px] leading-relaxed text-muted">{children}</p>;
}

/** Grade-level GOAL vs PRESENTED-AT — read-only from the existing
 *  progress-to-grade-level projection; honest unavailable otherwise. */
function LevelsCard({ learnerId, name }: { learnerId: string; name: string }) {
  const t = useTranslations("parentAdaptive.overview.levels");
  const tData = useTranslations("states.data");
  const levels = useResult(() => getProgressToGradeLevel(learnerId), [learnerId]);
  const ts = useTranslations("tutors.subjects");
  const levelCopy = useLevelCopy("parent");
  const subjectName = (key: string) => {
    const leaf = subjectTutorLeaf(key);
    return leaf ? ts(leaf) : humanizeSubjectKey(key);
  };

  return (
    <OverviewCard
      eyebrow={t("eyebrow")}
      icon={<Ruler className="size-[15px] text-primary" aria-hidden />}
      wide
    >
      {levels.status === "loading" ? (
        <div className="h-16 animate-pulse rounded-xl bg-slate-100" aria-hidden />
      ) : levels.status === "success" && levels.data && Object.keys(levels.data.subjects).length > 0 ? (
        <>
          <div className="flex flex-col">
            {Object.values(levels.data.subjects).map((sub) => (
              <div
                key={sub.subjectKey}
                className="flex flex-wrap items-center gap-2.5 border-b border-surface py-2 last:border-b-0"
              >
                <span className="w-24 text-[13.5px] font-extrabold text-ink">{subjectName(sub.subjectKey)}</span>
                {(() => {
                  const copy = levelCopy({ deliveryBand: sub.deliveryLevel, gradeBand: sub.gradeBand });
                  return (
                    <LevelLabel
                      label={copy.label}
                      caughtUp={sub.caughtUp ?? copy.caughtUp}
                      data-testid={`overview-level-${sub.subjectKey}`}
                    />
                  );
                })()}
              </div>
            ))}
          </div>
          <p className="mt-2.5 text-[11.5px] font-bold text-muted-faint">{t("note", { name })}</p>
        </>
      ) : (
        <div className="flex flex-col gap-1.5">
          <StateChip tone="unknown">{tData("unavailable")}</StateChip>
          <EmptyLine>{t("unavailableBody", { name })}</EmptyLine>
        </div>
      )}
    </OverviewCard>
  );
}

export function FamilyAdaptiveOverview({ learnerId }: { learnerId: string }) {
  const t = useTranslations("parentAdaptive.overview");
  const tCommon = useTranslations("parentAdaptive.common");
  const tData = useTranslations("states.data");
  const tSkill = useTranslations("states.skill");
  const envelope = useOverview(learnerId);

  if (envelope === null) {
    return (
      <div className="grid gap-3.5 md:grid-cols-2" aria-hidden data-testid="parent-adaptive-loading">
        <div className="h-36 animate-pulse rounded-2xl bg-slate-100" />
        <div className="h-36 animate-pulse rounded-2xl bg-slate-100" />
      </div>
    );
  }
  if (envelope.data == null) {
    return (
      <div className="rounded-2xl border border-dashed border-default bg-card p-6 text-center">
        <p className="font-heading text-[16px] font-bold text-ink">{tCommon("unavailableTitle")}</p>
        <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-muted">
          {tCommon("unavailableBody")}
        </p>
      </div>
    );
  }

  const o = envelope.data;
  const name = o.learnerFirstName;

  return (
    <div className="space-y-3.5" data-testid="parent-adaptive-overview">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex-1">
          <h2 className="font-heading text-[20px] font-bold text-ink">{t("title", { name })}</h2>
          <p className="text-[13px] font-bold text-muted">{t("subtitle")}</p>
        </div>
        <StateChip tone={dataStateTone(envelope.state)}>
          {tData(envelope.state)}
          {envelope.asOf ? " · " + fmtDay(envelope.asOf) : null}
        </StateChip>
      </div>

      <LevelVsGradeStrip
        learnerId={learnerId}
        name={name}
        recommendationsHref={`/parent/learners/${encodeURIComponent(learnerId)}#recommendations`}
      />

      <div className="grid gap-3.5 md:grid-cols-2">
        <OverviewCard
          eyebrow={t("activity.eyebrow")}
          icon={<BookOpenCheck className="size-[15px] text-primary" aria-hidden />}
        >
          {o.activeDays.count != null ? (
            <>
              <div className="flex items-baseline gap-2">
                <span className="font-heading text-[26px] font-bold text-ink">
                  {o.activeDays.count}
                </span>
                <span className="text-[12.5px] font-bold text-muted">{t("activity.daysLabel")}</span>
              </div>
              <ul className="mt-2 space-y-1.5">
                {o.completed.items.slice(0, 4).map((c) => (
                  <li key={c.sessionId} className="flex items-center gap-2 text-[13px] font-semibold text-ink-2">
                    <span aria-hidden>{c.tutor.emoji}</span>
                    <span className="flex-1 truncate">{c.title ?? c.subject}</span>
                    <span className="text-[11.5px] font-bold text-muted-faint">
                      {fmtDay(c.completedAtISO)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <EmptyLine>{t("activity.empty", { name })}</EmptyLine>
          )}
        </OverviewCard>

        <OverviewCard
          eyebrow={t("skills.eyebrow")}
          icon={<Sparkles className="size-[15px] text-primary" aria-hidden />}
        >
          {o.skillsTouched.state === "live" ? (
            <div className="flex flex-wrap gap-1.5">
              {o.skillsTouched.items.map((sk) => (
                <span
                  key={sk.skillCode}
                  className="rounded-full bg-primary/10 px-2.5 py-1 text-[12px] font-extrabold text-primary-dark"
                >
                  {sk.lessonTitle ?? sk.skillCode}
                </span>
              ))}
            </div>
          ) : (
            <EmptyLine>{t("skills.empty")}</EmptyLine>
          )}
        </OverviewCard>

        <LevelsCard learnerId={learnerId} name={name} />

        <OverviewCard
          eyebrow={t("remembered.eyebrow")}
          eyebrowClass="text-emerald-600"
          icon={<Brain className="size-[15px] text-emerald-600" aria-hidden />}
        >
          {o.remembered.state === "live" ? (
            <ul className="space-y-2">
              {o.remembered.items.map((r) => (
                <li key={r.checkId} className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-ink-2">
                  <StateChip tone={skillStateTone("remembered-later")}>
                    {tSkill("remembered-later")}
                  </StateChip>
                  <span className="flex-1">
                    {r.delayDays != null
                      ? t("remembered.item", { title: r.lessonTitle ?? r.subject, days: r.delayDays })
                      : t("remembered.itemNoDays", { title: r.lessonTitle ?? r.subject })}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyLine>{t("remembered.empty")}</EmptyLine>
          )}
        </OverviewCard>

        <OverviewCard
          eyebrow={t("broughtBack.eyebrow")}
          eyebrowClass="text-teal-600"
          icon={<LifeBuoy className="size-[15px] text-teal-600" aria-hidden />}
        >
          {o.broughtBack.state === "live" ? (
            <>
              <ul className="space-y-2">
                {o.broughtBack.items.map((b) => (
                  <li key={b.checkId} className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-ink-2">
                    <StateChip tone={skillStateTone(b.upgradedToAlmost ? "building" : "lapsed-restored")}>
                      {tSkill(b.upgradedToAlmost ? "building" : "lapsed-restored")}
                    </StateChip>
                    <span className="flex-1">
                      {t("broughtBack.item", { title: b.lessonTitle ?? b.subject })}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[11.5px] font-bold text-muted-faint">{t("broughtBack.note")}</p>
            </>
          ) : (
            <EmptyLine>{t("broughtBack.empty")}</EmptyLine>
          )}
        </OverviewCard>

        <OverviewCard
          eyebrow={t("upcoming.eyebrow")}
          icon={<CalendarClock className="size-[15px] text-primary" aria-hidden />}
        >
          {o.upcomingReviews.state === "live" ? (
            <ul className="space-y-2">
              {o.upcomingReviews.items.map((u) => (
                <li key={u.checkId} className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-ink-2">
                  <StateChip tone={skillStateTone("review-due")}>
                    {u.dueState === "due"
                      ? tSkill("review-due")
                      : t("upcoming.scheduledFor", { date: fmtDay(u.scheduledForISO) })}
                  </StateChip>
                  <span className="flex-1">{u.lessonTitle ?? u.subject}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyLine>{t("upcoming.empty")}</EmptyLine>
          )}
        </OverviewCard>

        <OverviewCard
          eyebrow={t("choices.eyebrow")}
          icon={<Hand className="size-[15px] text-primary" aria-hidden />}
        >
          {o.choices.state === "live" ? (
            <ul className="space-y-1.5">
              {o.choices.items.map((c) => (
                <li key={c.eventId} className="flex items-center gap-2 text-[13px] font-semibold text-ink-2">
                  <span aria-hidden>{c.chosenTutor.emoji}</span>
                  <span className="flex-1">
                    {t("choices.item", { name, tutor: c.chosenTutor.name })}
                  </span>
                  <span className="text-[11.5px] font-bold text-muted-faint">{fmtDay(c.atISO)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyLine>{t("choices.empty", { name })}</EmptyLine>
          )}
        </OverviewCard>
      </div>

      <div className="flex flex-wrap gap-2.5">
        <Link
          href={`/parent/learners/${learnerId}/plan-changes`}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-default bg-card px-4 py-2 text-[13px] font-extrabold text-ink-2 shadow-card hover:bg-surface"
        >
          {tCommon("viewPlanChanges")}
          <ChevronRight className="size-4 text-muted-faint" aria-hidden />
        </Link>
        <Link
          href={`/parent/learners/${learnerId}/digest`}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-default bg-card px-4 py-2 text-[13px] font-extrabold text-ink-2 shadow-card hover:bg-surface"
        >
          {tCommon("viewDigest")}
          <ChevronRight className="size-4 text-muted-faint" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
