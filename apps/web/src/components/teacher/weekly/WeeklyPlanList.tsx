"use client";

/**
 * D07 — the context's weekly plans, newest week first. Status is the
 * server-computed truth (expired never renders current); a
 * needs-correction row asks ONLY for the missing week; a conflict row
 * renders the explicit pick; withdraw stays available within the
 * teacher's own authority. A missing week means the syllabus simply
 * continues at the child's pace — the empty state says exactly that,
 * never that learning is blocked.
 */
import * as React from "react";
import { useTranslations, useFormatter } from "next-intl";
import {
  correctWeeklyPlan,
  withdrawWeeklyPlan,
  type WeeklyPlan,
} from "@/lib/api/weekly-plans";
import { DocumentProcessingStatus } from "./DocumentProcessingStatus";
import { PlanConflictResolution } from "./PlanConflictResolution";

function WeekOfCorrection({ plan, onChanged }: { plan: WeeklyPlan; onChanged: () => void }) {
  const t = useTranslations("teacher.weekly.list");
  const [weekOf, setWeekOf] = React.useState("");
  const [state, setState] = React.useState<"idle" | "saving" | "failed">("idle");
  return (
    <div className="mt-2 rounded-input border border-amber-200 bg-amber-50 p-3">
      <p className="text-[12px] font-bold text-amber-900">{t("missingWeek")}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input
          type="date"
          aria-label={t("missingWeekLabel")}
          value={weekOf}
          onChange={(e) => setWeekOf(e.target.value)}
          className="min-h-[44px] rounded-input border border-default bg-card px-3 text-[13px] text-ink"
        />
        <button
          type="button"
          disabled={!weekOf || state === "saving"}
          onClick={async () => {
            setState("saving");
            const result = await correctWeeklyPlan(plan.id, { weekOf });
            if (result.status === "success" && result.data) {
              setState("idle");
              onChanged();
            } else {
              setState("failed");
            }
          }}
          className="min-h-[44px] rounded-input bg-primary px-4 text-[13px] font-extrabold text-white disabled:opacity-50"
        >
          {t("saveWeek")}
        </button>
      </div>
      {state === "failed" && (
        <p role="alert" className="mt-1 text-[12px] font-bold text-rose-700">
          {t("failed")}
        </p>
      )}
    </div>
  );
}

export function WeeklyPlanList({
  plans,
  onChanged,
}: {
  plans: WeeklyPlan[];
  onChanged: () => void;
}) {
  const t = useTranslations("teacher.weekly.list");
  const format = useFormatter();
  const byId = new Map(plans.map((p) => [p.id, p]));
  const visible = plans.filter((p) => p.state !== "SUPERSEDED" && p.state !== "WITHDRAWN");

  if (visible.length === 0) {
    return (
      <p className="rounded-card border border-default bg-card p-4 text-[13px] leading-5 text-muted-strong">
        {t("emptyContinues")}
      </p>
    );
  }

  return (
    <ul className="space-y-3">
      {visible.map((plan) => (
        <li key={plan.id} className="rounded-card border border-default bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[13px] font-bold text-ink">
                {plan.subject}
                {plan.weekStart && (
                  <span className="ml-2 font-normal text-muted-strong">
                    {t("weekRange", {
                      start: format.dateTime(new Date(`${plan.weekStart}T00:00:00`), { month: "short", day: "numeric" }),
                      end: plan.weekEnd
                        ? format.dateTime(new Date(`${plan.weekEnd}T00:00:00`), { month: "short", day: "numeric" })
                        : "",
                    })}
                  </span>
                )}
              </p>
              {plan.objectives.length > 0 && (
                <p className="mt-0.5 text-[12.5px] text-muted-strong">
                  {plan.objectives.map((o) => o.text).join(" · ")}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <DocumentProcessingStatus status={plan.status} />
              <button
                type="button"
                onClick={async () => {
                  await withdrawWeeklyPlan(plan.id);
                  onChanged();
                }}
                className="min-h-[44px] rounded-input px-2 text-[12px] font-bold text-muted-strong hover:bg-slate-50"
              >
                {t("withdraw")}
              </button>
            </div>
          </div>

          {plan.state === "NEEDS_CORRECTION" && plan.needsCorrection.missing?.includes("weekOf") && (
            <WeekOfCorrection plan={plan} onChanged={onChanged} />
          )}
          {plan.state === "CONFLICT" && (
            <div className="mt-2">
              <PlanConflictResolution
                plan={plan}
                existing={plan.conflictWithId ? (byId.get(plan.conflictWithId) ?? null) : null}
                onResolved={onChanged}
              />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
