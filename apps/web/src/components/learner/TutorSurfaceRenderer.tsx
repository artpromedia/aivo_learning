"use client";

/**
 * TutorSurfaceRenderer — renders a normalized stage beat's work surface.
 *
 * Design: AIVO Design Program Spec 3 §2 — the truthful unavailable state.
 * When the beat adapter falls back (unsupported or invalid surface), the
 * learner sees an honest line ("this one works by typing today") announced
 * once politely, with the typing surface — the alternate — already mounted
 * beneath it. The REASON (validation issue codes) is never learner-visible:
 * it travels to ops through useBeatRunner's capture payload
 * (validationIssues + fallback flag).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Check, Send, Mic, Hash } from "lucide-react";
import {
  AnnounceOnce,
  DEFAULT_MATH_KEYPAD_LABELS,
  MathKeypad,
  applyMathKeypadKey,
  hasUnfilledMathSlot,
  type MathKeypadLabels,
} from "@aivo/learner-ui";
import { cn } from "@/lib/cn";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";
import type {
  RenderableStageBeat,
  StageSurfaceResponse,
} from "@/lib/tutor-stage/beatAdapter";
import { ScratchPadSurface } from "@/components/learner/scratch-pad/ScratchPadSurface";
import { useSurfaceSubmission } from "@/lib/tutor-stage/useSurfaceSubmission";
import { scoringTarget, stageResponseArtifact } from "@/lib/tutor-stage/surfaceScoring";
import { SurfaceReceiptReview } from "./SurfaceReceiptReview";

export interface TutorSurfaceRendererProps {
  beat: RenderableStageBeat;
  disabled?: boolean;
  onCapture: (response: StageSurfaceResponse) => void;
  /**
   * Lesson context for surfaces that persist durable work (scratch pad).
   * When absent, the scratch pad renders in local-only mode.
   */
  context?: {
    learnerId: string;
    lessonSessionId?: string;
    tutorKey?: string;
    subjectId?: string;
    actorId?: string;
    actorRole?: string;
    tenantId?: string;
  };
}

export function TutorSurfaceRenderer({ beat, disabled, onCapture, context }: TutorSurfaceRendererProps) {
  const scope = context ? { learnerId: context.learnerId, sessionId: context.lessonSessionId, stepId: beat.id, actorId: context.actorId, actorRole: context.actorRole, tenantId: context.tenantId } : undefined;
  const review = useSurfaceSubmission(beat.isFallback ? undefined : scoringTarget(beat.surface.servedSurfaceId, beat.surface.id, beat.surface.scoring?.mode), scope, context?.tutorKey);
  return <>
    <TutorSurfaceInputs beat={beat} disabled={disabled} context={context} onCapture={(response) => { void review.submit(stageResponseArtifact(response)); onCapture(response); }} />
    <SurfaceReceiptReview key={JSON.stringify([scope, beat.surface.servedSurfaceId])} review={review} />
  </>;
}

function TutorSurfaceInputs({ beat, disabled, onCapture, context }: TutorSurfaceRendererProps) {
  switch (beat.renderMode) {
    case "choice_grid":
      return <ChoiceGrid beat={beat} disabled={disabled} onCapture={onCapture} />;
    case "math_expression":
      return <MathExpression beat={beat} disabled={disabled} onCapture={onCapture} />;
    case "voice_response":
      return <VoiceResponse beat={beat} disabled={disabled} onCapture={onCapture} />;
    case "number_line":
      return <NumberLine beat={beat} disabled={disabled} onCapture={onCapture} />;
    case "scratchpad":
      if (context?.learnerId) {
        return (
          <ScratchPadSurface
            beat={beat}
            learnerId={context.learnerId}
            lessonSessionId={context.lessonSessionId}
            tutorKey={context.tutorKey}
            subjectId={context.subjectId}
            disabled={disabled}
            onCapture={onCapture}
          />
        );
      }
      return <FreeText beat={beat} disabled={disabled} onCapture={onCapture} />;
    case "free_text":
    default: {
      const surface = <FreeText beat={beat} disabled={disabled} onCapture={onCapture} />;
      // Adapter fallback: wrap the typing surface with the honest framing —
      // visible line + single polite announcement; the alternate is the
      // surface itself, already mounted. Reason codes stay out of the DOM.
      if (beat.isFallback) {
        return <FallbackSurfaceNotice beat={beat}>{surface}</FallbackSurfaceNotice>;
      }
      return surface;
    }
  }
}

function FallbackSurfaceNotice({ beat, children }: { beat: RenderableStageBeat; children: React.ReactNode }) {
  const t = useTranslations("learner.lesson.unavailable");
  return (
    <div>
      <AnnounceOnce message={t("typedFallbackLine")} announceKey={`surface-fallback-${beat.id}`} />
      <p className="mb-2.5 flex items-center gap-1.5 text-sm font-bold text-muted">
        <LearnerUiIcon name="pencil" className="size-4" /> {t("typedFallbackLine")}
      </p>
      {children}
    </div>
  );
}

function SurfaceFrame({ beat, children }: { beat: RenderableStageBeat; children: React.ReactNode }) {
  return (
    <div
      className="rounded-lg border border-subtle bg-white px-5 py-5 shadow-[0_10px_28px_rgba(60,40,110,0.07)]"
      aria-label={beat.surface.accessibility.altText}
    >
      <div className="mb-4">
        <div className="font-heading text-lg font-semibold leading-snug text-ink">
          {beat.surface.prompt}
        </div>
        {beat.surface.instructions && (
          <div className="mt-1.5 text-sm font-semibold leading-relaxed text-muted">
            {beat.surface.instructions}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}

function ChoiceGrid({ beat, disabled, onCapture }: TutorSurfaceRendererProps) {
  const tStage = useTranslations("learner.lesson.stage");
  const [picked, setPicked] = React.useState<string | null>(null);
  const choices = beat.surface.choices?.length
    ? beat.surface.choices
    : [
        { id: "yes", label: tStage("choiceYes") },
        { id: "not_yet", label: tStage("choiceNotYet") },
      ];
  return (
    <SurfaceFrame beat={beat}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {choices.map((choice) => {
          const active = picked === choice.id;
          return (
            <button
              key={choice.id}
              type="button"
              disabled={disabled}
              onClick={() => {
                setPicked(choice.id);
                onCapture({ kind: "choice", choiceId: choice.id, label: choice.label, correct: choice.correct });
              }}
              className={cn(
                "flex min-h-[58px] items-center gap-3 rounded-lg border-2 px-4 py-3 text-left font-heading text-lg font-semibold text-ink transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60",
                active
                  ? "border-emerald-500 bg-emerald-50"
                  : "border-[#EFEAFA] bg-white hover:border-primary-light",
              )}
            >
              <span className="flex-1">{choice.label}</span>
              {active && (
                <span className="grid size-7 place-items-center rounded-full bg-emerald-500">
                  <Check className="size-4 text-white" strokeWidth={3} aria-hidden />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </SurfaceFrame>
  );
}

function MathExpression({ beat, disabled, onCapture }: TutorSurfaceRendererProps) {
  const tStage = useTranslations("learner.lesson.stage");
  const [value, setValue] = React.useState("");
  const inputId = React.useId();
  const hintId = `${inputId}-hint`;
  const keypadLabels = React.useMemo<Partial<MathKeypadLabels>>(() => {
    const read = (key: keyof MathKeypadLabels): string => {
      const fullKey = `mathKeypad.${key}`;
      const hasFn = (tStage as unknown as { has?: (k: string) => boolean }).has;
      if (typeof hasFn === "function" && !hasFn(fullKey)) {
        return DEFAULT_MATH_KEYPAD_LABELS[key];
      }
      try {
        const resolved = tStage(fullKey);
        return resolved && !resolved.startsWith("learner.lesson.stage.")
          ? resolved
          : DEFAULT_MATH_KEYPAD_LABELS[key];
      } catch {
        return DEFAULT_MATH_KEYPAD_LABELS[key];
      }
    };
    return {
      keypadLabel: read("keypadLabel"),
      divide: read("divide"),
      decimal: read("decimal"),
      minus: read("minus"),
      openParen: read("openParen"),
      closeParen: read("closeParen"),
      fraction: read("fraction"),
      fractionLabel: read("fractionLabel"),
      backspace: read("backspace"),
    };
  }, [tStage]);

  const trimmedValue = value.trim();
  const canSubmit = !disabled && trimmedValue.length > 0 && !hasUnfilledMathSlot(trimmedValue);

  return (
    <SurfaceFrame beat={beat}>
      <form
        className="flex flex-wrap items-center gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const trimmed = value.trim();
          if (trimmed && !hasUnfilledMathSlot(trimmed)) {
            onCapture({ kind: "math", value: trimmed });
          }
        }}
      >
        <label
          htmlFor={inputId}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-primary/5 px-3 text-sm font-bold text-primary-dark"
        >
          <Hash className="size-4" aria-hidden />
          <span className="sr-only">{tStage("mathExpressionLabel")}</span>
        </label>
        <input
          id={inputId}
          aria-describedby={hintId}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          disabled={disabled}
          inputMode="text"
          className="h-12 min-w-0 flex-1 rounded-lg border border-primary/20 bg-surface px-4 font-heading text-lg font-bold text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
          placeholder="2/4"
        />
        <SubmitButton disabled={!canSubmit} />
        <p id={hintId} className="w-full text-xs text-muted">
          {tStage("mathExpressionHint")}
        </p>
        <div className="w-full">
          <MathKeypad
            audience="learner"
            disabled={disabled}
            labels={keypadLabels}
            testId="tutor-math-keypad"
            onKey={(key) => setValue((prev) => applyMathKeypadKey(prev, key))}
          />
        </div>
      </form>
    </SurfaceFrame>
  );
}

function VoiceResponse({ beat, disabled, onCapture }: TutorSurfaceRendererProps) {
  const tStage = useTranslations("learner.lesson.stage");
  const [value, setValue] = React.useState("");
  return (
    <SurfaceFrame beat={beat}>
      <form
        className="flex items-center gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          onCapture({ kind: "voice", transcript: value.trim() });
        }}
      >
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-gradient-primary">
          <Mic className="size-5 text-white" aria-hidden />
        </span>
        <input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          disabled={disabled}
          className="h-12 min-w-0 flex-1 rounded-pill border border-subtle bg-white px-4 font-rounded text-base text-ink outline-none placeholder:text-muted-faint focus-visible:ring-2 focus-visible:ring-primary"
          placeholder={tStage("sayOrTypeAnswer")}
        />
        <SubmitButton disabled={disabled} />
      </form>
    </SurfaceFrame>
  );
}

function NumberLine({ beat, disabled, onCapture }: TutorSurfaceRendererProps) {
  const nl = beat.surface.numberLine;
  const ticks = nl?.ticks?.length
    ? nl.ticks
    : Array.from({ length: Math.max(2, Math.round((nl?.max ?? 10) - (nl?.min ?? 0)) + 1) }).map(
        (_, index) => (nl?.min ?? 0) + index,
      );
  const [selected, setSelected] = React.useState<string | null>(null);
  return (
    <SurfaceFrame beat={beat}>
      <div className="relative mx-2 my-7 h-1.5 rounded-full bg-primary/15">
        <div className="absolute inset-x-0 -top-4 flex justify-between" role="group">
          {ticks.map((tick) => {
            const id = String(tick);
            const active = selected === id;
            return (
              <button
                key={id}
                type="button"
                disabled={disabled}
                onClick={() => {
                  setSelected(id);
                  onCapture({ kind: "number_line", value: tick });
                }}
                className="flex min-h-[54px] flex-col items-center gap-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span
                  className={cn(
                    "rounded-full border-[3px]",
                    active ? "size-[24px] border-emerald-500 bg-emerald-500" : "size-5 border-primary bg-white",
                  )}
                />
                <span className={cn("font-heading text-sm font-semibold", active ? "text-emerald-600" : "text-muted")}>
                  {id}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </SurfaceFrame>
  );
}

function FreeText({ beat, disabled, onCapture }: TutorSurfaceRendererProps) {
  const tStage = useTranslations("learner.lesson.stage");
  const [value, setValue] = React.useState("");
  return (
    <SurfaceFrame beat={beat}>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          onCapture({ kind: "free_text", value: value.trim() });
        }}
      >
        <textarea
          value={value}
          onChange={(event) => setValue(event.target.value)}
          disabled={disabled}
          rows={4}
          className="w-full resize-y rounded-lg border border-primary/20 bg-surface px-4 py-3 font-rounded text-base leading-relaxed text-ink outline-none placeholder:text-muted-faint focus-visible:ring-2 focus-visible:ring-primary"
          placeholder={tStage("typeYourAnswer")}
        />
        <div className="flex justify-end">
          <SubmitButton disabled={disabled || !value.trim()} />
        </div>
      </form>
    </SurfaceFrame>
  );
}

function SubmitButton({ disabled }: { disabled?: boolean }) {
  const tStage = useTranslations("learner.lesson.stage");
  return (
    <button
      type="submit"
      disabled={disabled}
      className="grid size-11 shrink-0 place-items-center rounded-full bg-gradient-primary text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
      aria-label={tStage("submitAnswer")}
    >
      <Send className="size-[18px]" aria-hidden />
    </button>
  );
}
