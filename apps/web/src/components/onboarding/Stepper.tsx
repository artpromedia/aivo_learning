"use client";

/**
 * Onboarding steppers.
 *
 * `visited` exists because the alternative was a lie: these steppers used to
 * hard-code "done" for the stages behind the current page, so a family that
 * deep-linked in — or whose assessment had not actually landed — saw ✓ on
 * work nobody had confirmed. A ✓ is now a claim only the server can make
 * (the canonical onboarding projection); `visited` is the honest state for a
 * step this session moved past without confirmation.
 *
 * Every dot also carries its state as a WORD for assistive technology — the
 * journey rule that status is never colour alone.
 */
import * as React from "react";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

export type StepState = "done" | "active" | "visited" | "todo";
export interface Step {
  label: string;
  state: StepState;
  num?: React.ReactNode;
}

function Dot({ step }: { step: Step }) {
  const t = useTranslations("parent.journey.stepper.states");
  return (
    <span
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-full text-xs font-extrabold",
        step.state === "done" && "bg-teal-600 text-white",
        step.state === "active" && "bg-primary text-white ring-[5px] ring-primary/20",
        step.state === "visited" && "border-2 border-journey-role-parent-border bg-journey-role-parent-bg text-journey-role-parent-fg",
        step.state === "todo" && "border-2 border-[#E0DAEE] bg-white text-muted-faint",
      )}
    >
      {step.state === "done" ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : step.num}
      <span className="sr-only">{t(step.state)}</span>
    </span>
  );
}

const labelColor: Record<StepState, string> = {
  done: "text-teal-600",
  active: "text-primary",
  visited: "text-journey-role-parent-fg",
  todo: "text-muted-faint",
};

/** Row stepper (AddLearner) — dot + inline label per step. */
export function StepperRow({ steps }: { steps: Step[] }) {
  return (
    <ol className="flex items-center gap-2">
      {steps.map((s, i) => (
        <li key={i} className={cn("flex items-center gap-2", s.state === "active" ? "min-w-0 flex-1" : "shrink-0 sm:flex-1")}>
          <Dot step={s} />
          {/* Five nowrap labels overflow a 360px phone; below sm only the
              active label shows and the rest stay for assistive tech. */}
          <span
            data-testid={`stepper-row-label-${i}`}
            className={cn(
              "whitespace-nowrap text-xs font-extrabold",
              labelColor[s.state],
              s.state === "active" ? "truncate" : "sr-only sm:not-sr-only",
            )}
          >
            {s.label}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Column stepper with connector line (BrainReview). */
export function StepperLine({ steps }: { steps: Step[] }) {
  const doneCount = steps.filter((s) => s.state === "done").length;
  const pct = steps.length > 1 ? (doneCount / (steps.length - 1)) * 100 : 0;
  return (
    <div className="relative flex items-start justify-between">
      <div className="absolute left-[9%] right-[9%] top-[13px] z-0 h-[3px] bg-[#E0DAEE]" />
      <div
        className="absolute left-[9%] top-[13px] z-0 h-[3px] bg-teal-600 transition-all"
        style={{ width: `calc(${Math.min(pct, 82)}% )` }}
      />
      {steps.map((s, i) => (
        <div key={i} className="relative z-[1] flex flex-1 flex-col items-center gap-2">
          <Dot step={s} />
          <span
            className={cn("text-center text-[12.5px] font-bold", labelColor[s.state])}
          >
            {s.label}
          </span>
        </div>
      ))}
    </div>
  );
}
