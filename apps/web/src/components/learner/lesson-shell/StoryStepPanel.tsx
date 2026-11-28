"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { isAnswerNotSent, type AnswerNotSent } from "@/lib/lesson-shell/answerOutcome";
import type { AnswerResponse, AnswerRequest, ClientStep, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { ChoiceGrid } from "./ChoiceGrid";
import { StepVisualView } from "./StepVisualView";

export interface StoryStepPanelProps {
  step: ClientStep;
  tutor: TutorShellIdentity;
  largeText: boolean;
  reducedChoices: boolean;
  awaitingNext: boolean;
  pickMode: AnswerRequest["inputMode"];
  onAnswer: (
    response: Record<string, unknown>,
    inputMode: AnswerRequest["inputMode"],
  ) => Promise<AnswerResponse | AnswerNotSent | null>;
  onReadAloud?: (text: string) => void;
}

/**
 * LS1.3 — Real `story` step renderer (web): renders the narrative episode
 * beat (title, narrator, paragraphs, optional visual bars) paired with an
 * embedded decision (choices) or learner retell/comprehension submission.
 */
export function StoryStepPanel({
  step,
  tutor,
  largeText,
  reducedChoices,
  awaitingNext,
  pickMode,
  onAnswer,
  onReadAloud,
}: StoryStepPanelProps) {
  const [retellText, setRetellText] = React.useState("");
  const t = useTranslations("storyRetell");
  const [submitting, setSubmitting] = React.useState(false);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    setRetellText("");
    setFailed(false);
  }, [step.id]);

  const beat = step.storyBeat;
  const title = beat?.episodeTitle ?? step.title ?? t("title");
  const paragraphs = beat?.paragraphs?.length
    ? beat.paragraphs
    : step.prompt
      ? [step.prompt]
      : [];
  const hasChoices = Array.isArray(step.choices) && step.choices.length > 0;
  const fullNarration = [title, ...paragraphs, beat?.choicePrompt ?? ""].filter(Boolean).join(" ");

  async function handleRetellSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = retellText.trim();
    if (cleaned.length < 2 || awaitingNext || submitting) return;
    setSubmitting(true);
    setFailed(false);
    try {
      const verdict = await onAnswer({ acknowledged: true, text: cleaned, storyRetell: cleaned }, "type");
      if (!isAnswerNotSent(verdict)) setFailed(verdict === null);
    } catch {
      setFailed(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      data-testid="lesson-story-panel"
      aria-label={title}
      className="space-y-4 rounded-2xl border border-default bg-card p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          {beat?.narrator ? (
            <span className="inline-block rounded-full bg-surface px-2.5 py-0.5 text-xs font-bold text-muted">
              {beat.narrator}
            </span>
          ) : null}
          <h3 className={`mt-1 font-heading font-bold text-ink ${largeText ? "text-xl" : "text-lg"}`}>
            {title}
          </h3>
        </div>
        {onReadAloud && fullNarration ? (
          <button
            type="button"
            data-testid="story-read-aloud"
            onClick={() => onReadAloud(fullNarration)}
            className="rounded-lg border border-default bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-card"
          >
            {t("readAloud")}
          </button>
        ) : null}
      </div>

      <div className={`space-y-2.5 text-ink ${largeText ? "text-lg leading-relaxed" : "text-base leading-relaxed"}`}>
        {paragraphs.map((p, idx) => (
          <p key={`${step.id}-p-${idx}`}>{p}</p>
        ))}
      </div>

      {step.visual ? (
        <StepVisualView
          visual={step.visual}
          tutor={tutor}
          revealClues={awaitingNext}
          largeText={largeText}
        />
      ) : null}

      {beat?.choicePrompt ? (
        <p className="font-semibold text-ink">{beat.choicePrompt}</p>
      ) : null}

      {hasChoices ? (
        <ChoiceGrid
          step={step}
          phase="idle"
          awaitingNext={awaitingNext}
          tutor={tutor}
          largeText={largeText}
          reducedOn={reducedChoices}
          onPick={(choiceIndex) => void onAnswer({ choiceIndex }, pickMode)}
        />
      ) : (
        <form onSubmit={handleRetellSubmit} className="space-y-2.5">
          <label htmlFor={`story-retell-${step.id}`} className="block text-sm font-semibold text-ink">
            {t("prompt")}
          </label>
          <textarea
            id={`story-retell-${step.id}`}
            data-testid="story-retell-input"
            rows={2}
            value={retellText}
            onChange={(e) => setRetellText(e.target.value)}
            disabled={awaitingNext || submitting}
            placeholder={t("placeholder")}
            className="w-full rounded-xl border border-default bg-surface px-3 py-2 text-sm text-ink"
          />
          {failed && <p role="alert">{t("failed")}</p>}
          <button
            type="submit"
            data-testid="story-retell-submit"
            disabled={awaitingNext || submitting || retellText.trim().length < 2}
            className="rounded-xl bg-action px-4 py-2 text-sm font-bold text-[var(--action-fg)] disabled:opacity-40"
          >
            {t(awaitingNext ? "saved" : submitting ? "sending" : "submit")}
          </button>
        </form>
      )}
    </section>
  );
}
