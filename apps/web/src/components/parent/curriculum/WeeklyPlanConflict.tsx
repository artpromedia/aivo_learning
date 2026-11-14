"use client";

/**
 * Two weekly plans cover the same week (SG09 / SW-02 / SW-04). Both plans
 * are laid out with their exact revision; the choice sends both plan ids
 * and both revisions, so the server refuses it if either plan changed.
 * A view-only adult sees the same facts with no buttons, and the choice is
 * not offered when the other plan could not be loaded — a decision is
 * never made against a plan nobody saw.
 */
import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { AlertTriangle } from "lucide-react";
import { resolveWeeklyPlanConflict, type WeeklyPlan } from "@/lib/api/weekly-plans";
import { formatDate } from "@/lib/time";
import { usePlanMutation, visibleObjectives, type PlanMutationSink } from "./weeklyPlanMutation";

const PREVIEW_GOALS = 3;

function PlanFacts({ plan, label }: { plan: WeeklyPlan; label: string }) {
  const t = useTranslations("parent.curriculum.weeklyPlans");
  const tPanel = useTranslations("parent.curriculum.sourcesPanel");
  const locale = useLocale();
  const goals = visibleObjectives(plan);
  return (
    <>
      <p className="text-sm font-extrabold text-ink">{label}</p>
      <p className="text-xs font-semibold text-muted">
        {tPanel(plan.documentId ? "fromUpload" : "fromTyped", { date: formatDate(plan.updatedAt, locale) })}
        {" · "}
        {t("revision", { revision: plan.revision })}
      </p>
      {goals.length > 0 ? (
        <ul className="mt-1 list-disc space-y-0.5 ps-5">
          {goals.slice(0, PREVIEW_GOALS).map((o) => (
            <li key={o.id ?? o.orderIndex} className="text-sm leading-snug text-muted-strong">
              {o.text}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-muted-strong">{t("conflict.noGoals")}</p>
      )}
    </>
  );
}

export function WeeklyPlanConflict({
  plan,
  other,
  canMutate,
  learnerName,
  onPlan,
  onReload,
}: {
  plan: WeeklyPlan;
  /** The plan it collided with; `null` when it is not in the readable list. */
  other: WeeklyPlan | null;
  canMutate: boolean;
  learnerName: string;
} & PlanMutationSink) {
  const t = useTranslations("parent.curriculum.weeklyPlans");
  const tSources = useTranslations("parent.curriculum.effectiveSources");
  const { state, run } = usePlanMutation({ onPlan, onReload });

  const choose = (keep: "this" | "existing") => {
    if (!other) return;
    void run(() =>
      resolveWeeklyPlanConflict(plan.id, keep, {
        otherPlanId: other.id,
        expectedRevisions: { [plan.id]: plan.revision, [other.id]: other.revision },
      }),
    );
  };
  const offerChoice = canMutate && other !== null;

  return (
    <div
      data-testid="weekly-plan-conflict"
      className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3"
    >
      <p className="flex items-center gap-1.5 text-sm font-extrabold text-amber-900">
        <AlertTriangle className="size-4 shrink-0" aria-hidden /> {t("conflict.title")}
      </p>
      <p className="mt-0.5 text-sm leading-relaxed text-amber-900">
        {canMutate ? t("conflict.lead", { name: learnerName }) : t("conflict.leadReadOnly", { name: learnerName })}
      </p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <div data-testid="weekly-plan-conflict-newer" className="rounded-lg border border-default bg-surface px-3 py-2.5">
          <PlanFacts plan={plan} label={t("conflict.newer")} />
          {offerChoice && (
            <button
              type="button"
              disabled={state === "saving"}
              onClick={() => choose("this")}
              className="mt-2 min-h-[44px] w-full rounded-lg border border-default bg-surface px-3 text-sm font-extrabold text-action hover:bg-surface-hover disabled:opacity-60"
            >
              {t("conflict.useNewer")}
            </button>
          )}
        </div>
        <div data-testid="weekly-plan-conflict-existing" className="rounded-lg border border-default bg-surface px-3 py-2.5">
          {other ? (
            <>
              <PlanFacts plan={other} label={t("conflict.existing")} />
              {offerChoice && (
                <button
                  type="button"
                  disabled={state === "saving"}
                  onClick={() => choose("existing")}
                  className="mt-2 min-h-[44px] w-full rounded-lg border border-default bg-surface px-3 text-sm font-extrabold text-action hover:bg-surface-hover disabled:opacity-60"
                >
                  {t("conflict.useExisting")}
                </button>
              )}
            </>
          ) : (
            <>
              <p className="text-sm font-extrabold text-ink">{t("conflict.existing")}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-strong">
                {canMutate ? t("conflict.otherMissing") : t("conflict.otherMissingReadOnly")}
              </p>
              <button
                type="button"
                onClick={onReload}
                className="mt-1 inline-flex min-h-[44px] items-center text-sm font-extrabold text-action underline"
              >
                {tSources("retry")}
              </button>
            </>
          )}
        </div>
      </div>
      {state === "stale" && (
        <p role="alert" className="mt-2 text-sm font-bold text-amber-900">
          {t("stale")}
        </p>
      )}
      {(state === "failed" || state === "unavailable" || state === "badDate") && (
        <p role="alert" className="mt-2 text-sm font-bold text-rose-700">
          {t("failed")}
        </p>
      )}
    </div>
  );
}
