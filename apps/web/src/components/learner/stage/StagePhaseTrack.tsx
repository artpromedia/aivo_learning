"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

const PHASES = ["learn", "practice", "check"] as const;

/**
 * Maps the server's authoritative 6-stage lesson roadmap index (0..5) into the
 * 3-step visual orientation stepper (`Learn — Practice — Check`) shown in the
 * centered learner stage header without altering server phase semantics.
 */
export function phaseGroupIndex(stageIndex: number): 0 | 1 | 2 {
  if (stageIndex <= 1) return 0;
  if (stageIndex <= 3) return 1;
  return 2;
}

export function StagePhaseTrack({ stageIndex }: { stageIndex: number }) {
  const t = useTranslations("learner.lesson.phaseTrack");
  const active = phaseGroupIndex(stageIndex);
  return (
    <ol
      aria-label={t("label")}
      data-testid="stage-phase-track"
      className="m-0 flex list-none items-center gap-2 p-0 text-sm font-semibold"
    >
      {PHASES.map((phase, idx) => {
        const isCurrent = idx === active;
        const isPast = idx < active;
        return (
          <li
            key={phase}
            aria-current={isCurrent ? "step" : undefined}
            className="flex items-center gap-1.5"
            style={{
              color: isCurrent
                ? "var(--stage-color-accent, var(--action-bg))"
                : "var(--stage-color-muted, var(--fg-3))",
            }}
          >
            {idx > 0 && (
              <span
                aria-hidden
                className="me-0.5 inline-block h-px w-4"
                style={{ background: "var(--stage-color-line, var(--border-default))" }}
              />
            )}
            <span
              aria-hidden
              className="inline-block size-2.5 rounded-full"
              style={{
                border: `1.5px solid ${
                  isCurrent || isPast
                    ? "var(--stage-color-accent, var(--action-bg))"
                    : "var(--stage-color-muted, var(--fg-3))"
                }`,
                background:
                  isCurrent || isPast
                    ? "var(--stage-color-accent, var(--action-bg))"
                    : "transparent",
              }}
            />
            <span>{t(phase)}</span>
          </li>
        );
      })}
    </ol>
  );
}
