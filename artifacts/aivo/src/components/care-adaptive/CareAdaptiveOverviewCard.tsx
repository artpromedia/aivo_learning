"use client";

/**
 * Scoped adaptive-learning overview for care roles (CARE-OVERVIEW-01).
 *
 * Renders the aggregate, learner-safe projection the server serves for THIS
 * relationship: active review schedule, recent remembered/restored outcomes,
 * Today-Plan presence, recent practice. State honesty (doc 03):
 *   · a failed read renders the calm `unavailable` state — never zeros;
 *   · "restored" renders in the supported tone (the system working), never
 *     as a warning or deficit;
 *   · plan absence is a fact ("no plan composed today"), not a red state.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { CalendarClock, ClipboardList, CloudOff, Sparkles } from "lucide-react";
import { skillStateTone, type SourceEnvelope } from "@aivo/adaptive-states";
import { StateChip } from "@/components/adaptive/StateChip";
import { fetchCareOverview } from "./api";
import type { CareAdaptiveOverviewVM } from "./contract";

function useCareOverview(learnerId: string | null) {
  const [envelope, setEnvelope] = React.useState<SourceEnvelope<CareAdaptiveOverviewVM> | null>(
    null,
  );
  React.useEffect(() => {
    if (!learnerId) return;
    let cancelled = false;
    setEnvelope(null);
    fetchCareOverview(learnerId).then((env) => {
      if (!cancelled) setEnvelope(env);
    });
    return () => {
      cancelled = true;
    };
  }, [learnerId]);
  return envelope;
}

function Tile({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-default bg-card p-4 ">
      <div className="mb-2 flex items-center gap-2 font-heading text-sm font-bold text-ink">
        {icon}
        {title}
      </div>
      {children}
    </div>
  );
}

const dateLabel = (iso: string | null): string | null => (iso ? iso.slice(0, 10) : null);

export function CareAdaptiveOverviewCard({ learnerId }: { learnerId: string | null }) {
  const t = useTranslations("careAdaptive.overview");
  const tSkill = useTranslations("states.skill");
  const envelope = useCareOverview(learnerId);

  if (!learnerId) return null;
  if (envelope === null) {
    return <div className="h-40 animate-pulse rounded-lg bg-slate-100" aria-hidden />;
  }
  if (envelope.data == null) {
    return (
      <div className="flex items-start gap-3 rounded-md border border-default bg-surface p-4">
        <CloudOff className="mt-0.5 size-4 shrink-0 text-ink-2" aria-hidden />
        <div>
          <p className="font-heading text-base font-bold text-ink">{t("unavailableTitle")}</p>
          <p className="mt-1 text-sm text-ink-2">{t("unavailableBody")}</p>
        </div>
      </div>
    );
  }

  const o = envelope.data;
  const nextReview = dateLabel(o.review.nextReviewAt);
  const hasOutcomes = o.outcomes.total > 0;

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Tile
        icon={<CalendarClock className="size-[16px] text-ink" aria-hidden />}
        title={t("reviewTitle")}
      >
        <div className="flex flex-wrap items-center gap-2">
          {o.review.dueNow > 0 ? (
            <StateChip tone={skillStateTone("review-due")}>
              {t("reviewDueNow", { count: o.review.dueNow })}
            </StateChip>
          ) : (
            <span className="text-sm text-muted">{t("reviewNoneDue")}</span>
          )}
        </div>
        <p className="mt-2 text-xs text-muted">
          {nextReview
            ? t("reviewNext", { date: nextReview, ahead: o.review.scheduledAhead })
            : t("reviewNoUpcoming")}
        </p>
      </Tile>

      <Tile
        icon={<Sparkles className="size-[16px] text-emerald-600" aria-hidden />}
        title={t("outcomesTitle", { days: o.outcomes.windowDays })}
      >
        {hasOutcomes ? (
          <div className="flex flex-wrap items-center gap-2">
            {o.outcomes.remembered > 0 && (
              <StateChip tone={skillStateTone("remembered-later")}>
                {o.outcomes.remembered} · {tSkill("remembered-later")}
              </StateChip>
            )}
            {o.outcomes.almost > 0 && (
              <StateChip tone={skillStateTone("building")}>
                {o.outcomes.almost} · {t("outcomeAlmost")}
              </StateChip>
            )}
            {o.outcomes.restored > 0 && (
              <StateChip tone={skillStateTone("lapsed-restored")}>
                {o.outcomes.restored} · {tSkill("lapsed-restored")}
              </StateChip>
            )}
          </div>
        ) : (
          // Unknown stays unknown — no outcomes in the window is its own
          // state, never a zeroed score (doc 03).
          <p className="text-sm text-muted">{t("outcomesNone")}</p>
        )}
        {o.outcomes.restored > 0 && (
          <p className="mt-2 text-xs text-muted">{t("restoredNote")}</p>
        )}
      </Tile>

      <Tile
        icon={<ClipboardList className="size-[16px] text-action" aria-hidden />}
        title={t("planTitle")}
      >
        {o.plan.present ? (
          <p className="text-sm text-ink-2">
            {t("planPresent", { count: o.plan.itemCount ?? 0 })}
          </p>
        ) : (
          <p className="text-sm text-muted">{t("planAbsent")}</p>
        )}
      </Tile>

      <Tile
        icon={<Sparkles className="size-[16px] text-action" aria-hidden />}
        title={t("practiceTitle", { days: o.practice.windowDays })}
      >
        {o.practice.completedLessons > 0 ? (
          <>
            <p className="text-sm text-ink-2">
              {t("practiceCount", { count: o.practice.completedLessons })}
            </p>
            {o.practice.subjects.length > 0 && (
              <p className="mt-1 text-xs text-muted">
                {t("practiceSubjects", { subjects: o.practice.subjects.join(", ") })}
              </p>
            )}
          </>
        ) : (
          <p className="text-sm text-muted">{t("practiceNone")}</p>
        )}
      </Tile>

      <p className="text-xs text-muted sm:col-span-2">{t("aggregateNote")}</p>
    </div>
  );
}
