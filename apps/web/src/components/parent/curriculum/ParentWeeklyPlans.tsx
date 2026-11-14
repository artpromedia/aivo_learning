"use client";

/**
 * Parent hub — the learner's weekly plans, each with its exact state and
 * revision and the actions that state allows (SW-01, SW-02, SW-04).
 *
 * This list is the adult's own plans, not the answer to "what leads this
 * week" — that is the effective-source cards above. A plan is marked in
 * use only when the server says the resolver is serving it. View-only
 * adults get the same facts with no controls.
 */
import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import type { WeeklyPlan } from "@/lib/api/weekly-plans";
import { withdrawWeeklyPlan } from "@/lib/api/weekly-plans";
import { formatDate } from "@/lib/time";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/primitives";
import { ConfirmDialog } from "@/components/states/ConfirmDialog";
import { useSubjectLabel } from "./CurriculumRequestComposer";
import { planStatusDisplay } from "./sourceDisplay";
import { WeeklyPlanConflict } from "./WeeklyPlanConflict";
import { WeeklyPlanRecovery } from "./WeeklyPlanRecovery";
import { usePlanMutation, visibleObjectives, type PlanMutationSink } from "./weeklyPlanMutation";

/** Statuses a plan can still be withdrawn from. */
const WITHDRAWABLE = new Set(["processing", "needs_correction", "ready", "active", "scheduled", "conflict"]);
/** Finished plans, folded away until asked for. */
const EARLIER = new Set(["expired", "superseded", "withdrawn"]);
const ATTENTION_ORDER: Record<string, number> = { conflict: 0, needs_correction: 1, processing: 2 };

function PlanRow({
  plan,
  other,
  canMutate,
  learnerName,
  justSaved,
  onPlan,
  onReload,
}: {
  plan: WeeklyPlan;
  other: WeeklyPlan | null;
  canMutate: boolean;
  learnerName: string;
  justSaved: boolean;
} & PlanMutationSink) {
  const t = useTranslations("parent.curriculum.weeklyPlans");
  const tPanel = useTranslations("parent.curriculum.sourcesPanel");
  const tSources = useTranslations("parent.curriculum.effectiveSources");
  const locale = useLocale();
  const subjectLabel = useSubjectLabel();
  const { state, run } = usePlanMutation({ onPlan, onReload });
  const [goalsOpen, setGoalsOpen] = React.useState(false);
  const [confirmWithdraw, setConfirmWithdraw] = React.useState(false);

  const status = planStatusDisplay(plan.status, plan.inUse);
  const statusLabel = status.known ? t(`status.${status.status}`) : t("status.unknown");
  const goals = visibleObjectives(plan);
  const week =
    plan.weekStart && plan.weekEnd
      ? tPanel("weekRange", { start: formatDate(plan.weekStart, locale), end: formatDate(plan.weekEnd, locale) })
      : plan.weekStart
        ? tPanel("weekOf", { start: formatDate(plan.weekStart, locale) })
        : t("weekNotSet");
  const withdrawable = canMutate && status.known && WITHDRAWABLE.has(plan.status);

  const withdraw = async () => {
    await run(() => withdrawWeeklyPlan(plan.id, plan.revision));
    setConfirmWithdraw(false);
  };

  return (
    <li
      data-testid="weekly-plan-row"
      data-plan-id={plan.id}
      data-plan-status={plan.status}
      className={cn(
        "rounded-lg border border-default px-4 py-3",
        justSaved && "ring-2 ring-primary/40",
      )}
    >
      {justSaved && (
        <p role="status" data-testid="weekly-plan-saved" className="mb-1 text-xs font-extrabold text-action">
          {t("justSaved")}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-sm font-extrabold text-ink">{subjectLabel(plan.subject)}</span>
        <span className="text-xs font-bold text-muted">{week}</span>
        <Badge tone={status.tone} dot>
          {statusLabel}
        </Badge>
        {plan.inUse === true && (
          <Badge tone="success" dot data-testid="weekly-plan-in-use">
            {t("inUse")}
          </Badge>
        )}
      </div>
      <p className="mt-1 text-xs font-semibold text-muted">
        {tPanel(plan.documentId ? "fromUpload" : "fromTyped", { date: formatDate(plan.updatedAt, locale) })}
        {" · "}
        {t("revision", { revision: plan.revision })}
      </p>

      {plan.status === "processing" && (
        <div role="status" data-testid="weekly-plan-processing" className="mt-2">
          <p className="text-sm leading-relaxed text-muted-strong">{t("processingBody")}</p>
          <button
            type="button"
            onClick={onReload}
            className="inline-flex min-h-[44px] items-center text-sm font-extrabold text-action underline"
          >
            {tSources("retry")}
          </button>
        </div>
      )}

      {plan.status === "needs_correction" && (
        <WeeklyPlanRecovery
          plan={plan}
          canMutate={canMutate}
          learnerName={learnerName}
          subjectName={subjectLabel(plan.subject)}
          onPlan={onPlan}
          onReload={onReload}
        />
      )}

      {plan.status === "conflict" && (
        <WeeklyPlanConflict
          plan={plan}
          other={other}
          canMutate={canMutate}
          learnerName={learnerName}
          onPlan={onPlan}
          onReload={onReload}
        />
      )}

      {plan.status !== "conflict" && goals.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={goalsOpen}
            onClick={() => setGoalsOpen((v) => !v)}
            className="inline-flex min-h-[44px] items-center text-xs font-extrabold text-action hover:underline"
          >
            {goalsOpen ? t("hideGoals") : t("showGoals", { count: goals.length })}
          </button>
          {goalsOpen && (
            <ul data-testid="weekly-plan-goals" className="list-disc space-y-0.5 ps-5">
              {goals.map((o) => (
                <li key={o.id ?? o.orderIndex} className="text-sm leading-snug text-muted-strong">
                  {o.text}
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {withdrawable && (
        <div>
          <button
            type="button"
            data-testid="weekly-plan-withdraw"
            onClick={() => setConfirmWithdraw(true)}
            className="inline-flex min-h-[44px] items-center text-xs font-extrabold text-muted-strong underline"
          >
            {t("withdraw")}
          </button>
        </div>
      )}
      {state === "stale" && (
        <p role="alert" className="mt-1 text-sm font-bold text-amber-900">
          {t("stale")}
        </p>
      )}
      {(state === "failed" || state === "unavailable" || state === "badDate") && (
        <p role="alert" className="mt-1 text-sm font-bold text-rose-700">
          {t("failed")}
        </p>
      )}
      <ConfirmDialog
        open={confirmWithdraw}
        onClose={() => setConfirmWithdraw(false)}
        onConfirm={() => void withdraw()}
        title={t("withdrawTitle")}
        body={t("withdrawBody", { name: learnerName })}
        confirmLabel={t("withdrawConfirm")}
        cancelLabel={t("cancel")}
        loading={state === "saving"}
      />
    </li>
  );
}

export function ParentWeeklyPlans({
  plans,
  listed,
  canMutate,
  learnerName,
  savedPlanId,
  onPlan,
  onReload,
}: {
  plans: WeeklyPlan[];
  /** The list read answered. False = say so; never "no plans". */
  listed: boolean;
  canMutate: boolean;
  learnerName: string;
  /** The plan this adult just saved: kept open, never folded away. */
  savedPlanId: string | null;
} & PlanMutationSink) {
  const t = useTranslations("parent.curriculum.weeklyPlans");
  const tPanel = useTranslations("parent.curriculum.sourcesPanel");
  const [showEarlier, setShowEarlier] = React.useState(false);

  const byId = new Map(plans.map((p) => [p.id, p]));
  const ordered = plans
    .map((plan, index) => ({ plan, index }))
    .sort(
      (a, b) =>
        (ATTENTION_ORDER[a.plan.status] ?? 3) - (ATTENTION_ORDER[b.plan.status] ?? 3) || a.index - b.index,
    )
    .map(({ plan }) => plan);
  const isEarlier = (p: WeeklyPlan) => EARLIER.has(p.status) && p.id !== savedPlanId;
  const current = ordered.filter((p) => !isEarlier(p));
  const earlier = ordered.filter(isEarlier);
  const row = (plan: WeeklyPlan) => (
    <PlanRow
      key={plan.id}
      plan={plan}
      other={plan.conflictWithId ? (byId.get(plan.conflictWithId) ?? null) : null}
      canMutate={canMutate}
      learnerName={learnerName}
      justSaved={plan.id === savedPlanId}
      onPlan={onPlan}
      onReload={onReload}
    />
  );

  return (
    <div data-testid="parent-weekly-plans" className="space-y-2">
      {!listed && (
        <p role="status" data-testid="sources-unavailable" className="text-sm font-bold text-muted">
          {tPanel("unavailable")}
        </p>
      )}
      {listed && plans.length === 0 && (
        <p data-testid="weekly-plans-empty" className="text-sm font-semibold text-muted-strong">
          {t("empty", { name: learnerName })}
        </p>
      )}
      {current.length > 0 && <ul className="space-y-2">{current.map(row)}</ul>}
      {earlier.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={showEarlier}
            onClick={() => setShowEarlier((v) => !v)}
            className="inline-flex min-h-[44px] items-center text-xs font-extrabold text-action hover:underline"
          >
            {showEarlier ? t("hideEarlier") : t("showEarlier", { count: earlier.length })}
          </button>
          {showEarlier && <ul className="space-y-2">{earlier.map(row)}</ul>}
        </>
      )}
    </div>
  );
}
