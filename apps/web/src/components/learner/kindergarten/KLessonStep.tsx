"use client";

/**
 * One served K lesson step (screens K-L2…K-L8 in docs/frontend/k-screens).
 * Renders instruction, guided, check, reteach, your-turn, transfer and
 * summative steps from the contract-K2 payload. Correctness only ever comes
 * back from `onSubmit`; summatives never reveal it.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { StageRoadmap } from "@aivo/learner-ui";
import { cn } from "@/lib/cn";
import { resolveKSupports, type KSupportCapability, type KSupportEvidence } from "@/lib/lesson-shell/k-supports";
import {
  EMPTY_WORK,
  K_STAGES,
  addTouch,
  canSubmit,
  containsPhonemeNotation,
  distinctTouched,
  feedbackFor,
  isTaskChanged,
  stageIndexForPhase,
  submissionFor,
  voicePathFor,
  type KFeedback,
  type KResult,
  type KStep,
  type KStepResult,
  type KVoiceState,
  type KWorkState,
} from "./kModel";

export interface KLessonStepProps {
  step: KStep;
  tutorName: string;
  voiceState?: KVoiceState | null;
  onSubmit: (body: ReturnType<typeof submissionFor>) => Promise<KResult<KStepResult>>;
  onContinue: (nextStepId: string | null) => void;
  /** Moves past a step this device cannot answer (a voice-only item without speech capture); the server records it unanswered. */
  onSkip: (stepId: string) => void;
  onTaskChanged?: () => void;
  onSpeak?: (text: string) => void;
  onHelp?: () => void;
  /** Real speech capture (contract C3). Without it, voice items are answered by tapping. */
  voiceCapture?: (onChoice: (choiceId: string) => void) => React.ReactNode;
  /** The ink surface for draw items; reports its stroke count. */
  inkSurface?: (onStrokesChange: (strokes: number) => void) => React.ReactNode;
  requiredSupports?: readonly KSupportCapability[];
  unavailableRequiredCount?: number;
  onSupportEvidence?: (evidence: KSupportEvidence) => void;
}

const BIG = "min-h-[72px] min-w-[72px] rounded-3xl border-[3px] px-4 text-2xl font-extrabold focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2";

export function KLessonStep(props: KLessonStepProps) {
  const { step, tutorName, onSubmit, onContinue, onSkip, onTaskChanged, onSpeak, onHelp, voiceCapture, inkSurface, requiredSupports, onSupportEvidence } = props;
  const t = useTranslations("learner.kindergarten");
  const [work, setWork] = React.useState<KWorkState>(EMPTY_WORK);
  const [heldItem, setHeldItem] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [outcome, setOutcome] = React.useState<{ feedback: KFeedback; nextStepId: string | null } | null>(null);
  const [notice, setNotice] = React.useState<"taskChanged" | "submitFailed" | null>(null);
  const { unavailableRequiredCount } = props;
  const supports = React.useMemo(() => resolveKSupports(step.supports, requiredSupports, {}, unavailableRequiredCount), [step.supports, requiredSupports, unavailableRequiredCount]);
  const largeText = supports.applied.includes("large_text");
  React.useEffect(() => { onSupportEvidence?.(supports); }, [supports, onSupportEvidence]);

  React.useEffect(() => {
    setWork(EMPTY_WORK);
    setHeldItem(null);
    setOutcome(null);
    setNotice(null);
  }, [step.stepId, step.taskVersion]);

  const voicePath = step.interaction === "voice" ? voicePathFor(props.voiceState) : null;
  const useVoiceCapture = voicePath !== null && voicePath !== "tap" && Boolean(voiceCapture);
  // A free-response voice item has nothing to tap; without capture it can only be skipped.
  const voiceOnly = step.interaction === "voice" && !useVoiceCapture && step.choices.length === 0;
  const select = (choiceId: string) => setWork((w) => ({ ...w, selectedChoiceId: choiceId }));
  const promptHasPhonemes = containsPhonemeNotation(step.prompt);
  const anyItemHasPhonemes =
    !step.readAloudSuppressed &&
    [...step.choices, ...(step.bins ?? [])].some((x) => !x.readAloudSuppressed && containsPhonemeNotation(x.label));
  const canSpeakItem = (item: { label: string; readAloudSuppressed?: boolean }) =>
    Boolean(onSpeak) && !step.readAloudSuppressed && !item.readAloudSuppressed && !containsPhonemeNotation(item.label);

  async function submit() {
    if (!canSubmit(step, work) || busy) return;
    setBusy(true);
    setNotice(null);
    const r = await onSubmit(submissionFor(step, work));
    setBusy(false);
    if (r.ok) {
      setOutcome({ feedback: feedbackFor(step.phase, r.data.result), nextStepId: r.data.nextStepId });
      return;
    }
    if (isTaskChanged(r)) {
      setNotice("taskChanged");
      onTaskChanged?.();
      return;
    }
    setNotice("submitFailed");
  }

  const submitLabel =
    step.phase === "summative" ? t("finish") : step.interaction === "draw" || step.interaction === "drag_drop" ? t("done") : t("check");

  return (
    <section className="flex flex-col gap-4" data-k-phase={step.phase} data-testid="k-lesson-step">
      <StageRoadmap
        variant="top"
        stages={K_STAGES.map((s) => t(`stages.${s}`))}
        currentIndex={stageIndexForPhase(step.phase)}
        ariaLabel={t("roadmapLabel")}
      />

      <div className="flex items-start gap-3">
        <span aria-hidden className="grid h-14 w-14 flex-none place-items-center rounded-full bg-blue-500 text-xl font-extrabold text-white">
          {tutorName.slice(0, 1)}
        </span>
        <div className={cn("flex-1 rounded-3xl bg-[#FFFCF4] p-4 leading-snug", largeText ? "text-3xl" : "text-xl")} data-testid="k-prompt">
          <p>{step.prompt}</p>
          {supports.applied.includes("extra_time") ? <p className="mt-2 text-base">{t("supportUntimed")}</p> : null}
          {supports.unavailable.length > 0 || supports.unresolvedCount > 0 ? <p className="mt-2 text-base" role="status">{t("supportUnavailable")}</p> : null}
          {step.readAloudSuppressed ? (
            <p className="mt-2 rounded-xl bg-amber-100 p-2 text-base" data-testid="k-read-aloud-held">{t("readAloudHeld")}</p>
          ) : promptHasPhonemes ? (
            <p className="mt-2 rounded-xl bg-amber-100 p-2 text-base" data-testid="k-phoneme-adult-note">{t("adultSaysSounds")}</p>
          ) : (
            <>
              {onSpeak ? (
                <button type="button" className="mt-2 rounded-full bg-violet-100 px-3 py-1 text-sm font-bold text-violet-700" onClick={() => onSpeak(step.prompt)}>
                  {t("hearAgain")}
                </button>
              ) : null}
              {anyItemHasPhonemes ? (
                <p className="mt-2 rounded-xl bg-amber-100 p-2 text-base" data-testid="k-phoneme-adult-note">{t("adultSaysSounds")}</p>
              ) : null}
            </>
          )}
        </div>
      </div>

      {step.assets.length ? (
        <div className="flex flex-wrap justify-center gap-3 rounded-3xl bg-[#FFFCF4] p-4" data-testid="k-assets">
          {step.assets.map((a) =>
            a.svg ? (
              // eslint-disable-next-line @next/next/no-img-element -- sealed inline SVG rendered as an image, never as markup
              <img key={a.id} src={`data:image/svg+xml;utf8,${encodeURIComponent(a.svg)}`} alt={a.alt} className="max-h-40 max-w-full" />
            ) : (
              <p key={a.id} className="text-lg">{a.alt}</p>
            ),
          )}
        </div>
      ) : null}

      {step.countTargets?.length ? (
        <div className="rounded-3xl bg-[#FFFCF4] p-4 text-center">
          <div className="flex flex-wrap justify-center gap-3">
            {step.countTargets.map((o) => {
              const touched = work.touches.some((x) => x.targetId === o.id);
              return (
                <button
                  key={o.id}
                  type="button"
                  aria-label={o.label}
                  aria-pressed={touched}
                  data-testid={`k-count-${o.id}`}
                  disabled={Boolean(outcome)}
                  className={cn(BIG, "h-[72px] w-[72px] rounded-full bg-red-500", touched ? "border-violet-600" : "border-transparent")}
                  onClick={() => setWork((w) => addTouch(w, o.id, Date.now()))}
                />
              );
            })}
          </div>
          <p className="mt-2 text-sm text-[#5C5067]" aria-live="polite">
            {t("touched", { count: distinctTouched(work), total: step.countTargets.length })}
          </p>
        </div>
      ) : null}

      {step.interaction === "voice" && !useVoiceCapture ? (
        <p className="rounded-xl bg-violet-100 p-3" role="note" data-testid={voiceOnly ? "k-voice-only" : "k-voice-tap-instead"}>
          {voiceOnly ? t("voice.noTap") : t("voice.tapInstead")}
        </p>
      ) : null}
      {useVoiceCapture ? voiceCapture?.(select) : null}

      {step.interaction === "draw" ? (
        inkSurface ? (
          inkSurface((strokes) => setWork((w) => ({ ...w, strokes })))
        ) : (
          <p className="rounded-xl bg-amber-100 p-3" role="note" data-testid="k-draw-unavailable">{t("drawUnavailable")}</p>
        )
      ) : null}

      {step.interaction === "drag_drop" ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap justify-center gap-3">
            {step.choices.map((item) => (
              <div key={item.id} className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-pressed={heldItem === item.id}
                  data-testid={`k-item-${item.id}`}
                  disabled={Boolean(outcome)}
                  className={cn(BIG, "bg-white", heldItem === item.id ? "border-violet-600 bg-violet-50" : "border-[#FBF1DE]")}
                  onClick={() => setHeldItem(item.id)}
                >
                  {item.label}
                  {work.placements[item.id] ? " ✓" : ""}
                </button>
                {canSpeakItem(item) ? (
                  <button
                    type="button"
                    data-testid={`k-speak-choice-${item.id}`}
                    aria-label={t("hearLabel", { label: item.label })}
                    className="rounded-full bg-violet-100 px-3 py-2 text-sm font-bold text-violet-700"
                    onClick={() => onSpeak?.(item.label)}
                  >
                    🔊
                  </button>
                ) : null}
              </div>
            ))}
          </div>
          <div className="flex gap-3">
            {(step.bins ?? []).map((bin) => (
              <div key={bin.id} className="flex flex-1 items-center gap-1.5">
                <button
                  type="button"
                  data-testid={`k-bin-${bin.id}`}
                  disabled={!heldItem || Boolean(outcome)}
                  className="min-h-[96px] flex-1 rounded-3xl border-[3px] border-dashed border-[#F8C4A0] bg-[#FFFCF4] text-lg font-bold"
                  onClick={() => {
                    if (!heldItem) return;
                    setWork((w) => ({ ...w, placements: { ...w.placements, [heldItem]: bin.id } }));
                    setHeldItem(null);
                  }}
                >
                  {bin.label}
                </button>
                {canSpeakItem(bin) ? (
                  <button
                    type="button"
                    data-testid={`k-speak-bin-${bin.id}`}
                    aria-label={t("hearLabel", { label: bin.label })}
                    className="rounded-full bg-violet-100 px-3 py-2 text-sm font-bold text-violet-700"
                    onClick={() => onSpeak?.(bin.label)}
                  >
                    🔊
                  </button>
                ) : null}
              </div>
            ))}
          </div>
          <div className="flex justify-center gap-3">
            <button type="button" className="rounded-full bg-[#FBF1DE] px-4 py-2 font-bold" onClick={() => setWork((w) => ({ ...w, placements: {} }))}>
              {t("startOver")}
            </button>
          </div>
        </div>
      ) : null}

      {["multiple_choice", "tap", "voice"].includes(step.interaction) && step.choices.length ? (
        <div className="flex flex-wrap justify-center gap-3" role="group">
          {step.choices.map((c) => (
            <div key={c.id} className="flex items-center gap-1.5">
              <button
                type="button"
                aria-pressed={work.selectedChoiceId === c.id}
                data-testid={`k-choice-${c.id}`}
                disabled={Boolean(outcome)}
                className={cn(BIG, "bg-white", work.selectedChoiceId === c.id ? "border-violet-600 bg-violet-50" : "border-[#FBF1DE]")}
                onClick={() => select(c.id)}
              >
                {c.label}
              </button>
              {canSpeakItem(c) ? (
                <button
                  type="button"
                  data-testid={`k-speak-choice-${c.id}`}
                  aria-label={t("hearLabel", { label: c.label })}
                  className="rounded-full bg-violet-100 px-3 py-2 text-sm font-bold text-violet-700"
                  onClick={() => onSpeak?.(c.label)}
                >
                  🔊
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {onHelp && step.phase !== "summative" && !outcome ? (
        <div className="flex justify-center">
          <button type="button" className="rounded-full bg-[#FBF1DE] px-4 py-2 font-bold" onClick={onHelp}>
            {t("helpMe")}
          </button>
        </div>
      ) : null}

      {notice ? (
        <p role="alert" className="rounded-xl bg-amber-100 p-3" data-testid={`k-notice-${notice}`}>
          {t(notice)}
        </p>
      ) : null}

      {outcome ? (
        <>
          <p
            role="status"
            data-testid={`k-feedback-${outcome.feedback}`}
            className={cn("rounded-xl p-4 text-center text-xl font-extrabold", outcome.feedback === "celebrate" ? "bg-emerald-100" : "bg-violet-100")}
          >
            {t(`feedback.${outcome.feedback}`)}
          </p>
          <button type="button" className="h-[72px] rounded-3xl bg-violet-600 text-2xl font-extrabold text-white" onClick={() => onContinue(outcome.nextStepId)}>
            {t("next")}
          </button>
        </>
      ) : voiceOnly ? (
        <button type="button" data-testid="k-skip" className="h-[72px] rounded-3xl bg-[#FBF1DE] text-2xl font-extrabold" onClick={() => onSkip(step.stepId)}>
          {t("skip")}
        </button>
      ) : step.interaction === "narration" ? (
        <button type="button" className="h-[72px] rounded-3xl bg-violet-600 text-2xl font-extrabold text-white" onClick={() => onContinue(null)}>
          {t("ready")}
        </button>
      ) : (
        <button
          type="button"
          data-testid="k-submit"
          disabled={!canSubmit(step, work) || busy}
          className="h-[72px] rounded-3xl bg-violet-600 text-2xl font-extrabold text-white disabled:bg-[#D9D2E6] disabled:text-[#7d748c]"
          onClick={() => void submit()}
        >
          {notice === "submitFailed" ? t("retry") : submitLabel}
        </button>
      )}
    </section>
  );
}
