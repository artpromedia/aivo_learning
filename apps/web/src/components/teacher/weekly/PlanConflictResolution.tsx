"use client";

/**
 * D07 — an overlap is resolved by an EXPLICIT pick between the two plans;
 * newest never silently wins, and until the pick is made neither plan
 * silently replaces the other.
 */
import * as React from "react";
import { AlertTriangle } from "lucide-react";
import { useTranslations } from "next-intl";
import { resolveWeeklyPlanConflict, type WeeklyPlan } from "@/lib/api/weekly-plans";

export function PlanConflictResolution({
  plan,
  existing,
  onResolved,
}: {
  plan: WeeklyPlan;
  /** The live plan it collided with, when loadable. */
  existing: WeeklyPlan | null;
  onResolved: () => void;
}) {
  const t = useTranslations("teacher.weekly.conflict");
  const [state, setState] = React.useState<"idle" | "saving" | "failed">("idle");

  async function pick(keep: "this" | "existing") {
    if (state === "saving" || !existing) return;
    setState("saving");
    const result = await resolveWeeklyPlanConflict(plan.id, keep, {
      otherPlanId: existing.id,
      expectedRevisions: { [plan.id]: plan.revision, [existing.id]: existing.revision },
    });
    if (result.status === "success" && result.data) {
      setState("idle");
      onResolved();
    } else {
      setState("failed");
    }
  }

  return (
    <div className="rounded-card border border-amber-200 bg-card p-4">
      <p className="text-sm font-bold text-ink">
        <AlertTriangle className="me-1 inline size-4" aria-hidden /> {t("title")}
      </p>
      <p className="mt-1 text-xs leading-5 text-muted-strong">{t("lead")}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          disabled={state === "saving" || !existing}
          onClick={() => void pick("this")}
          className="min-h-[44px] rounded-input border border-default bg-card px-4 text-left text-sm font-bold text-ink hover:bg-slate-50 disabled:opacity-60"
        >
          {t("keepNew")}
          <span className="block font-normal text-muted-strong">
            {plan.objectives[0]?.text ?? ""}
          </span>
        </button>
        <button
          type="button"
          disabled={state === "saving" || !existing}
          onClick={() => void pick("existing")}
          className="min-h-[44px] rounded-input border border-default bg-card px-4 text-left text-sm font-bold text-ink hover:bg-slate-50 disabled:opacity-60"
        >
          {t("keepExisting")}
          <span className="block font-normal text-muted-strong">
            {existing?.objectives[0]?.text ?? t("existingUnknown")}
          </span>
        </button>
      </div>
      {!existing && (
        <p className="mt-2 text-xs text-muted-strong">{t("existingUnavailable")}</p>
      )}
      {state === "failed" && (
        <p role="alert" className="mt-2 text-xs font-bold text-rose-700">
          {t("failed")}
        </p>
      )}
    </div>
  );
}
