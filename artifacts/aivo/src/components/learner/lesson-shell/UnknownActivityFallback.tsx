"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { AnswerReveal, ClientStep, TutorShellIdentity } from "@aivo/lesson-shell";
import type { StepPhase } from "@/lib/lesson-shell/useLessonSession";
import { unknownActivityAction, type UnknownActivitySurface } from "@/lib/lesson-shell/unknown-activity";
import { reportUnknownActivity } from "@/lib/lesson-shell/reportUnknownActivity";
import { cn } from "@/lib/cn";
import { ChoiceGrid } from "./ChoiceGrid";
import { FOCUS_RING, ringStyle } from "./identity";

export interface UnknownActivityFallbackProps {
  step: ClientStep;
  surface: UnknownActivitySurface;
  kind: unknown;
  tutor: TutorShellIdentity;
  phase: StepPhase;
  awaitingNext: boolean;
  reveal?: AnswerReveal | null;
  largeText: boolean;
  onSubmit: (response: Record<string, unknown>) => void;
  onExit: () => void;
}

/**
 * Calm fallback for a step or band kind this build cannot render (FE-S1):
 * the prompt, the answer input the step carries, else Continue (unscored)
 * or Save & exit (scored). See `unknownActivityAction` for the rule.
 */
export function UnknownActivityFallback({ step, surface, kind, tutor, phase, awaitingNext, reveal, largeText, onSubmit, onExit }: UnknownActivityFallbackProps) {
  const t = useTranslations("learner.lesson");
  const action = unknownActivityAction(step);
  const [entry, setEntry] = React.useState("");
  const prompt = step.prompt || step.scene?.prompt || "";
  const sceneId = step.scene?.sceneId ?? null;

  React.useEffect(() => {
    reportUnknownActivity(surface, kind, sceneId);
  }, [surface, kind, sceneId]);

  const primary = cn(
    "inline-flex min-h-12 items-center justify-center rounded-xl px-6 font-heading font-bold text-action-fg transition disabled:opacity-60",
    largeText ? "text-xl" : "text-base",
    FOCUS_RING,
  );
  const primaryStyle = { background: tutor.color, ...ringStyle(tutor.color) };

  return (
    <section data-testid="lesson-activity-fallback" data-fallback-surface={surface} className="flex flex-col gap-4">
      {prompt ? <p className={cn("font-heading font-bold leading-snug", largeText ? "text-2xl" : "text-xl")}>{prompt}</p> : null}
      {action.kind === "choices" ? (
        <ChoiceGrid
          step={step}
          phase={phase}
          awaitingNext={awaitingNext}
          reveal={reveal}
          tutor={tutor}
          largeText={largeText}
          reducedOn={false}
          onPick={(choiceIndex) => onSubmit({ choiceIndex })}
        />
      ) : null}
      {action.kind === "sceneChoice" ? (
        <div className="flex flex-wrap gap-3" role="group" aria-label={prompt || undefined}>
          {action.options.map((option, i) => (
            <button
              key={`${step.id}-${i}`}
              type="button"
              data-testid={`lesson-fallback-choice-${i}`}
              disabled={awaitingNext}
              onClick={() => onSubmit({ sceneResponse: { value: option } })}
              className={cn("min-h-12 rounded-xl border-2 bg-surface px-5 font-bold disabled:opacity-60", largeText ? "text-xl" : "text-base", FOCUS_RING)}
              style={{ borderColor: tutor.border, ...ringStyle(tutor.color) }}
            >
              {String(option)}
            </button>
          ))}
        </div>
      ) : null}
      {action.kind === "sceneEntry" ? (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (entry.trim() === "" || awaitingNext) return;
            onSubmit({ sceneResponse: { value: entry.trim() } });
          }}
        >
          <label className="flex flex-col gap-1 font-bold">
            <span>{t("stage.myAnswer")}</span>
            <input
              data-testid="lesson-fallback-entry"
              inputMode="decimal"
              value={entry}
              disabled={awaitingNext}
              onChange={(e) => setEntry(e.target.value)}
              className={cn("min-h-12 w-40 rounded-xl border-2 bg-surface px-3", largeText ? "text-xl" : "text-base", FOCUS_RING)}
              style={{ borderColor: tutor.border, ...ringStyle(tutor.color) }}
            />
          </label>
          <button type="submit" data-testid="lesson-fallback-check" disabled={awaitingNext || entry.trim() === ""} className={primary} style={primaryStyle}>
            {t("stage.check")}
          </button>
        </form>
      ) : null}
      {action.kind === "continue" ? (
        <div>
          <button type="button" data-testid="lesson-fallback-continue" disabled={awaitingNext} onClick={() => onSubmit({ sceneResponse: {} })} className={primary} style={primaryStyle}>
            {t("next")}
          </button>
        </div>
      ) : null}
      {action.kind === "saveExit" ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm font-bold leading-snug text-muted">{t("activityFallback")}</p>
          <button type="button" data-testid="lesson-fallback-save-exit" disabled={awaitingNext} onClick={onExit} className={primary} style={primaryStyle}>
            {t("saveAndExit")}
          </button>
        </div>
      ) : null}
    </section>
  );
}
