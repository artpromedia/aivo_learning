import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

export type StepState = "done" | "active" | "todo";
export interface Step {
  label: string;
  state: StepState;
  num?: React.ReactNode;
}

function Dot({ step }: { step: Step }) {
  return (
    <span
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-full text-xs font-extrabold",
        step.state === "done" && "bg-teal-600 text-white",
        step.state === "active" && "bg-primary text-white ring-[5px] ring-primary/20",
        step.state === "todo" && "border-2 border-[#E0DAEE] bg-white text-muted-faint",
      )}
    >
      {step.state === "done" ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : step.num}
    </span>
  );
}

const labelColor: Record<StepState, string> = {
  done: "text-teal-600",
  active: "text-primary",
  todo: "text-muted-faint",
};

/** Row stepper (AddLearner) — dot + inline label per step. */
export function StepperRow({ steps }: { steps: Step[] }) {
  return (
    <ol className="flex items-center gap-2">
      {steps.map((s, i) => (
        <li key={i} className="flex flex-1 items-center gap-2">
          <Dot step={s} />
          <span className={cn("whitespace-nowrap text-xs font-extrabold", labelColor[s.state])}>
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
