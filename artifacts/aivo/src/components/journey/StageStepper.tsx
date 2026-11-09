"use client";

/**
 * StageStepper — inventory #6.
 *
 * Seven onboarding stages read STRAIGHT off the canonical projection: done =
 * filled ✓, current = primary fill + halo, todo = outlined. It computes
 * nothing; `stages` is `buildSetupChecklist(...).stages`, which is itself a
 * pure projection of the server's stage list.
 *
 * Keyboard model (Station 1 accessibility spec): ONE tab stop for the whole
 * stepper, arrow keys move between stages — the standard tablist pattern,
 * because a seven-stop tab walk in front of the checklist is a trap for anyone
 * navigating by keyboard.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type { OnboardingStageId } from "@/lib/api/onboarding-projection";
import { stageLabelKey } from "@/lib/onboarding/projection-model";
import type { JourneyStatus } from "@/lib/journey/status-grammar";
import { cn } from "@/lib/cn";

export interface StageStepperProps {
  stages: Array<{ id: OnboardingStageId; status: JourneyStatus; blockers: string[] }>;
  /** Stage the family is on now — the projection's currentStage. */
  currentStageId: OnboardingStageId;
  onSelect?: (stageId: OnboardingStageId) => void;
  className?: string;
}

export function StageStepper({ stages, currentStageId, onSelect, className }: StageStepperProps) {
  const t = useTranslations("parent.journey");
  const refs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const currentIndex = Math.max(
    0,
    stages.findIndex((s) => s.id === currentStageId),
  );
  const [focusIndex, setFocusIndex] = React.useState(currentIndex);

  React.useEffect(() => setFocusIndex(currentIndex), [currentIndex]);

  const move = (delta: number) => {
    const next = Math.min(stages.length - 1, Math.max(0, focusIndex + delta));
    setFocusIndex(next);
    refs.current[next]?.focus();
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        event.preventDefault();
        move(1);
        break;
      case "ArrowLeft":
      case "ArrowUp":
        event.preventDefault();
        move(-1);
        break;
      case "Home":
        event.preventDefault();
        setFocusIndex(0);
        refs.current[0]?.focus();
        break;
      case "End":
        event.preventDefault();
        setFocusIndex(stages.length - 1);
        refs.current[stages.length - 1]?.focus();
        break;
      default:
        break;
    }
  };

  return (
    <nav aria-label={t("stepper.label")} className={cn("flex flex-wrap items-center gap-2", className)}>
      <ol className="flex flex-wrap items-center gap-2" onKeyDown={onKeyDown}>
        {stages.map((stage, index) => {
          const isCurrent = stage.id === currentStageId;
          const done = stage.status === "complete";
          return (
            <li key={stage.id} className="flex items-center gap-2">
              <button
                type="button"
                ref={(node) => {
                  refs.current[index] = node;
                }}
                tabIndex={index === focusIndex ? 0 : -1}
                aria-current={isCurrent ? "step" : undefined}
                data-stage={stage.id}
                data-stage-status={stage.status}
                onClick={() => onSelect?.(stage.id)}
                onFocus={() => setFocusIndex(index)}
                className={cn(
                  "flex min-h-[44px] items-center gap-2 rounded-pill border px-3 py-1.5 text-xs font-extrabold",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                  done && "border-journey-status-complete-border bg-journey-status-complete-bg text-journey-status-complete-fg",
                  !done && isCurrent && "border-primary bg-primary text-ink-inverse ring-4 ring-journey-halo",
                  !done && !isCurrent && "border-default bg-card text-muted",
                )}
              >
                <span aria-hidden>{done ? "✓" : index + 1}</span>
                <span>{t(`stages.${stageLabelKey(stage.id)}`)}</span>
                {/* The status word is not decoration: it is what makes the
                    stepper legible without colour. */}
                <span className="sr-only">{t(`status.${stage.status}`)}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
