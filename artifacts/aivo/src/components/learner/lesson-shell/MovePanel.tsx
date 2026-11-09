"use client";

import * as React from "react";
import { Star } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ClientStep, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { cn } from "@/lib/cn";
import { FOCUS_RING, ringStyle } from "./identity";

export interface MovePanelProps {
  step: ClientStep;
  tutor: TutorShellIdentity;
  largeText: boolean;
  awaitingNext: boolean;
  onSubmit: (response: Record<string, unknown>) => void;
  /** Rising count tone per movement (1-based). Optional by contract. */
  onTick?: (n: number) => void;
}

/**
 * `move` step renderer (design handoff): real movements, learner-paced,
 * a tap counter and NEVER a timer. Star slots fill per tap; reaching the
 * target submits `{ count }` — movement has no failure state.
 */
export function MovePanel({ step, tutor, largeText, awaitingNext, onSubmit, onTick }: MovePanelProps) {
  const t = useTranslations("learner.lesson");
  const target = step.moves ?? 1;
  const [count, setCount] = React.useState(0);
  const submittedRef = React.useRef(false);

  const tap = () => {
    if (awaitingNext || submittedRef.current) return;
    const next = Math.min(target, count + 1);
    setCount(next);
    onTick?.(next);
    if (next >= target) {
      submittedRef.current = true;
      onSubmit({ count: next });
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-5">
      <button
        type="button"
        data-testid="lesson-move-done"
        onClick={tap}
        disabled={awaitingNext}
        className={cn(
          "grid size-[130px] place-items-center rounded-full border-4 font-heading font-bold text-white shadow-lg transition active:scale-95 disabled:opacity-70",
          largeText ? "text-xl" : "text-lg",
          FOCUS_RING,
        )}
        style={{
          borderColor: tutor.border,
          background: `linear-gradient(135deg, ${tutor.color}, color-mix(in srgb, ${tutor.color} 60%, #000))`,
          ...ringStyle(tutor.color),
        }}
      >
        {t("moveButton")}
      </button>
      <div className="flex gap-2.5" role="status" aria-label={t("a11y.moveProgress", { done: count, total: target })}>
        {Array.from({ length: target }, (_, i) => (
          <span
            key={i}
            className="grid size-12 place-items-center rounded-lg border-2 text-2xl"
            style={{ borderColor: tutor.border, background: i < count ? tutor.tint : undefined }}
            aria-hidden
          >
            {i < count ? <Star className="size-4 fill-current" /> : null}
          </span>
        ))}
      </div>
      <p className="text-sm font-bold leading-snug text-muted">{t("movePace")}</p>
    </div>
  );
}
