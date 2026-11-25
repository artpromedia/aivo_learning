"use client";

/**
 * One served K lesson step (screens K-L2…K-L8 in docs/frontend/k-screens).
 * Renders instruction, guided, check, reteach, your-turn, transfer and
 * summative steps from the contract-K2 payload. Correctness only ever comes
 * back from `onSubmit`; summatives never reveal it.
 */
import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { StageRoadmap } from "@aivo/learner-ui";
import { coreWordsForLocale } from "@aivo/aac-bridge";
import { kEvidenceKind, type KResponseMode, type KStepWorkReceipt } from "@aivo/lesson-shell/client";
import type { KExtendedAnswerBody } from "@/lib/api/k-lessons";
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
  responseModes?: readonly KResponseMode[];
  onWorkSubmit?: (body: KExtendedAnswerBody) => Promise<KResult<KStepResult>>;
  inkCapture?: (callbacks: KCaptureCallbacks) => React.ReactNode;
  voiceWorkCapture?: (callbacks: KCaptureCallbacks & { onCaptureDenied: (result: Extract<KResult<KStepResult>, { ok: true }>) => void }) => React.ReactNode;
  workDraft?: unknown;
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

export interface KCaptureCallbacks {
  onComplete: (result: Extract<KResult<KStepResult>, { ok: true }>) => void;
  onUnsupported: () => void;
}

const BIG = "min-h-[72px] min-w-[72px] rounded-3xl border-[3px] px-4 text-2xl font-extrabold focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2";

export function KLessonStep(props: KLessonStepProps) {
  const { step, tutorName, onSubmit, onContinue, onSkip, onTaskChanged, onSpeak, onHelp, voiceCapture, inkSurface, requiredSupports, onSupportEvidence } = props;
  const t = useTranslations("learner.kindergarten");
  const locale = useLocale();
  const symbols = coreWordsForLocale(locale).slice(0, 16);
  const [work, setWork] = React.useState<KWorkState>(EMPTY_WORK);
  const [symbolIds, setSymbolIds] = React.useState<string[]>([]);
  const [workReceipt, setWorkReceipt] = React.useState<KStepWorkReceipt | null>(null);
  const [hiddenModes, setHiddenModes] = React.useState<KResponseMode[]>([]);
  const workAttemptKey = React.useRef<string | null>(null);
  const workAttemptMode = React.useRef<"symbol" | "defer" | null>(null);
  const [heldItem, setHeldItem] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [outcome, setOutcome] = React.useState<{ feedback: KFeedback | null; nextStepId: string | null } | null>(null);
  const [notice, setNotice] = React.useState<"taskChanged" | "submitFailed" | "invalidWork" | null>(null);
  const { unavailableRequiredCount } = props;
  const supports = React.useMemo(() => resolveKSupports(step.supports, requiredSupports, {}, unavailableRequiredCount), [step.supports, requiredSupports, unavailableRequiredCount]);
  const largeText = supports.applied.includes("large_text");
  React.useEffect(() => { onSupportEvidence?.(supports); }, [supports, onSupportEvidence]);

  React.useEffect(() => {
    setWork(EMPTY_WORK);
    setSymbolIds([]);
    setWorkReceipt(null);
    setHiddenModes([]);
    workAttemptKey.current = null;
    workAttemptMode.current = null;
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
  const allowedModes = (props.responseModes ?? []).filter((mode) => mode !== "photo" && mode !== "observation" && !hiddenModes.includes(mode));
  const canUseSymbols = allowedModes.includes("symbol") && Boolean(props.onWorkSubmit);
  const canDefer = allowedModes.includes("defer") && Boolean(props.onWorkSubmit);

  const captureComplete = (result: Extract<KResult<KStepResult>, { ok: true }>) => {
    setWorkReceipt(result.data.receipt ?? null);
    setOutcome({ feedback: null, nextStepId: result.data.nextStepId });
  };

  const captureUnsupported = (mode: KResponseMode) => {
    setHiddenModes((modes) => [...new Set([...modes, mode])]);
    workAttemptKey.current = null;
    workAttemptMode.current = null;
  };

  async function submitWorkMode(mode: "symbol" | "defer", choiceId?: string) {
    if (!props.onWorkSubmit || busy || (mode === "symbol" && (step.choices.length ? !choiceId : symbolIds.length === 0))) return;
    setBusy(true);
    setNotice(null);
    if (!workAttemptKey.current || workAttemptMode.current !== mode) {
      workAttemptKey.current = `k.${Date.now()}.${Math.random().toString(36).slice(2)}`;
      workAttemptMode.current = mode;
    }
    const result = await props.onWorkSubmit({
      ...submissionFor(step, { ...EMPTY_WORK, selectedChoiceId: choiceId ?? null }),
      responseMode: mode,
      attemptKey: workAttemptKey.current,
      ...(mode === "symbol" && step.choices.length === 0 ? { symbolIds } : {}),
    } as KExtendedAnswerBody);
    setBusy(false);
    if (result.ok) {
      workAttemptKey.current = null;
      workAttemptMode.current = null;
      setWorkReceipt(result.data.receipt ?? null);
      setOutcome({ feedback: null, nextStepId: result.data.nextStepId });
      return;
    }
    if (result.error === "work_modality_unsupported") {
      captureUnsupported(mode);
      return;
    }
    setNotice(result.error === "invalid_work" ? "invalidWork" : "submitFailed");
  }

  async function submit() {
    if (!canSubmit(step, work) || busy) return;
    setBusy(true);
    setNotice(null);
    const r = await onSubmit(submissionFor(step, work));
    setBusy(false);
    if (r.ok) {
      setWorkReceipt(r.data.receipt ?? null);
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
      {step.interaction === "draw" && allowedModes.includes("ink") ? props.inkCapture?.({
        onComplete: captureComplete,
        onUnsupported: () => captureUnsupported("ink"),
      }) : null}
      {step.interaction === "voice" && allowedModes.includes("voice") ? props.voiceWorkCapture?.({
        onComplete: captureComplete,
        onUnsupported: () => captureUnsupported("voice"),
        onCaptureDenied: (result) => setWorkReceipt(result.data.receipt ?? null),
      }) : null}

      {canUseSymbols && step.choices.length === 0 && (step.interaction === "draw" || step.interaction === "voice") ? (
        <fieldset className="rounded-3xl bg-[#FFFCF4] p-4" data-testid="k-symbol-picker">
          <legend className="px-2 text-lg font-bold">{t("work.chooseSymbols")}</legend>
          <div className="grid grid-cols-4 gap-2">
            {symbols.map((symbol) => {
              const selected = symbolIds.includes(symbol.symbolKey);
              return (
                <button
                  key={symbol.symbolKey}
                  type="button"
                  aria-pressed={selected}
                  data-testid={`k-symbol-${symbol.symbolKey}`}
                  className={cn(BIG, "min-h-16 bg-white text-lg", selected ? "border-violet-600 bg-violet-50" : "border-[#FBF1DE]")}
                  onClick={() => {
                    setSymbolIds((current) => selected
                      ? current.filter((id) => id !== symbol.symbolKey)
                      : current.length < 16 ? [...current, symbol.symbolKey] : current);
                    workAttemptKey.current = null;
                    workAttemptMode.current = null;
                  }}
                >
                  {symbol.label}
                </button>
              );
            })}
          </div>
          <button type="button" data-testid="k-symbol-submit" className="mt-3 h-[72px] w-full rounded-3xl bg-violet-600 text-2xl font-extrabold text-white disabled:bg-[#D9D2E6]" disabled={!symbolIds.length || busy} onClick={() => void submitWorkMode("symbol")}>
            {t("work.sendSymbols")}
          </button>
        </fieldset>
      ) : null}

      {step.interaction === "draw" && !props.responseModes?.includes("ink") ? (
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
      {canUseSymbols && step.choices.length > 0 && (step.interaction === "voice" || step.interaction === "draw") ? (
        <button type="button" data-testid="k-choice-submit" disabled={!work.selectedChoiceId || busy} onClick={() => void submitWorkMode("symbol", work.selectedChoiceId ?? undefined)}>
          {t("work.sendChoice")}
        </button>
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
          {outcome.feedback ? (
            <p
              role="status"
              data-testid={`k-feedback-${outcome.feedback}`}
              className={cn("rounded-xl p-4 text-center text-xl font-extrabold", outcome.feedback === "celebrate" ? "bg-emerald-100" : "bg-violet-100")}
            >
              {t(`feedback.${outcome.feedback}`)}
            </p>
          ) : (
            <p role="status" data-testid="k-work-receipt" className="rounded-xl bg-violet-100 p-4 text-center text-xl font-extrabold">
              {workReceipt && kEvidenceKind(workReceipt) === "independent" ? t("work.independent") : t("work.savedUnscored")}
            </p>
          )}
          <button type="button" className="h-[72px] rounded-3xl bg-violet-600 text-2xl font-extrabold text-white" onClick={() => onContinue(outcome.nextStepId)}>
            {t("next")}
          </button>
        </>
      ) : voiceOnly && !props.responseModes?.length ? (
        canDefer ? (
          <button type="button" data-testid="k-save-later" disabled={busy} className="h-[72px] rounded-3xl bg-[#FBF1DE] text-2xl font-extrabold" onClick={() => void submitWorkMode("defer")}>
            {t("work.saveLater")}
          </button>
        ) : (
          <button type="button" data-testid="k-skip" className="h-[72px] rounded-3xl bg-[#FBF1DE] text-2xl font-extrabold" onClick={() => onSkip(step.stepId)}>
            {t("skip")}
          </button>
        )
      ) : step.interaction === "narration" ? (
        <button type="button" className="h-[72px] rounded-3xl bg-violet-600 text-2xl font-extrabold text-white" onClick={() => onContinue(null)}>
          {t("ready")}
        </button>
      ) : canDefer && (step.interaction === "draw" || step.interaction === "voice") ? (
        <button type="button" data-testid="k-save-later" disabled={busy} className="h-[72px] rounded-3xl bg-[#FBF1DE] text-2xl font-extrabold" onClick={() => void submitWorkMode("defer")}>
          {t("work.saveLater")}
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
