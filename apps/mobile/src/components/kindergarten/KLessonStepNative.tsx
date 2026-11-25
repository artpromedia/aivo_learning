import * as React from "react";
import { Pressable, View } from "react-native";
import { Text } from "../ApprovedType";
import { SvgXml } from "react-native-svg";
import { coreWordsForLocale } from "@aivo/aac-bridge";
import { kEvidenceKind, type KResponseMode, type KStepWorkReceipt } from "@aivo/lesson-shell/client";
import type { KExtendedAnswerBody } from "@/lib/api/k-lessons";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { useLocale, useTranslations } from "@mobile/i18n";
import { resolveKSupports, type KSupportCapability, type KSupportEvidence } from "@/lib/lesson-shell/k-supports";
import {
  EMPTY_WORK,
  addTouch,
  canSubmit,
  containsPhonemeNotation,
  distinctTouched,
  feedbackFor,
  isTaskChanged,
  submissionFor,
  voicePathFor,
  type KFeedback,
  type KResult,
  type KStep,
  type KStepResult,
  type KVoiceState,
  type KWorkState,
} from "./kModel";
import { KStageMeter } from "./KStageMeter";
import { kStyles as s } from "./kStyles";

/**
 * One served K lesson step (K-L2…K-L8; docs/frontend/k-screens). Native twin
 * of apps/web KLessonStep: same props, same rules, no answer key.
 */
export interface KLessonStepNativeProps {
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
  voiceCapture?: (onChoice: (choiceId: string) => void) => React.ReactNode;
  inkSurface?: (onStrokesChange: (strokes: number) => void) => React.ReactNode;
  requiredSupports?: readonly KSupportCapability[];
  unavailableRequiredCount?: number;
  onSupportEvidence?: (evidence: KSupportEvidence) => void;
}

export interface KCaptureCallbacks {
  onComplete: (result: Extract<KResult<KStepResult>, { ok: true }>) => void;
  onUnsupported: () => void;
}

export function KLessonStepNative(props: KLessonStepNativeProps) {
  const { step, tutorName, onSubmit, onContinue, onSkip, onTaskChanged, onSpeak, onHelp, voiceCapture, inkSurface, requiredSupports, onSupportEvidence } = props;
  const t = useTranslations("learner.kindergarten");
  const { locale } = useLocale();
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
  const ready = canSubmit(step, work) && !busy;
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
    notice === "submitFailed"
      ? t("retry")
      : step.phase === "summative"
        ? t("finish")
        : step.interaction === "draw" || step.interaction === "drag_drop"
          ? t("done")
          : t("check");

  return (
    <View style={s.page} testID="k-lesson-step">
      <KStageMeter phase={step.phase} />
      <View style={s.bubble}>
        <View style={s.avatar} accessible={false}>
          <Text style={s.avatarText}>{tutorName.slice(0, 1)}</Text>
        </View>
        <View style={s.say} testID="k-prompt">
          <Text style={[s.sayText, largeText && s.sayTextLarge]}>{step.prompt}</Text>
          {supports.applied.includes("extra_time") ? <Text style={s.noteText}>{t("supportUntimed")}</Text> : null}
          {supports.unavailable.length > 0 || supports.unresolvedCount > 0 ? <Text style={s.noteText} accessibilityLiveRegion="polite">{t("supportUnavailable")}</Text> : null}
          {step.readAloudSuppressed ? (
            <View style={[s.warn, { marginTop: 8 }]} testID="k-read-aloud-held">
              <Text style={s.noteText}>{t("readAloudHeld")}</Text>
            </View>
          ) : promptHasPhonemes ? (
            <View style={[s.warn, { marginTop: 8 }]} testID="k-phoneme-adult-note">
              <Text style={s.noteText}>{t("adultSaysSounds")}</Text>
            </View>
          ) : (
            <>
              {onSpeak ? (
                <Pressable accessibilityRole="button" style={[s.pill, { marginTop: 8, alignSelf: "flex-start" }]} onPress={() => onSpeak(step.prompt)}>
                  <Text style={s.pillText}>{t("hearAgain")}</Text>
                </Pressable>
              ) : null}
              {anyItemHasPhonemes ? (
                <View style={[s.warn, { marginTop: 8 }]} testID="k-phoneme-adult-note">
                  <Text style={s.noteText}>{t("adultSaysSounds")}</Text>
                </View>
              ) : null}
            </>
          )}
        </View>
      </View>

      {step.assets.length ? (
        <View style={[s.say, s.row, { flex: 0 }]} testID="k-assets">
          {step.assets.map((a) =>
            a.svg ? (
              <SvgXml key={a.id} xml={a.svg} width="100%" height={120} accessibilityLabel={a.alt} accessible />
            ) : (
              <Text key={a.id} style={s.sayText}>{a.alt}</Text>
            ),
          )}
        </View>
      ) : null}

      {step.countTargets?.length ? (
        <View style={{ gap: 6 }}>
          <View style={s.row}>
            {step.countTargets.map((o) => {
              const touched = work.touches.some((x) => x.targetId === o.id);
              return (
                <Pressable
                  key={o.id}
                  accessibilityRole="button"
                  accessibilityLabel={o.label}
                  accessibilityState={{ selected: touched, disabled: Boolean(outcome) }}
                  disabled={Boolean(outcome)}
                  testID={`k-count-${o.id}`}
                  style={[s.counter, touched && s.counterOn]}
                  onPress={() => setWork((w) => addTouch(w, o.id, Date.now()))}
                />
              );
            })}
          </View>
          <Text style={[s.small, { textAlign: "center" }]} accessibilityLiveRegion="polite">
            {t("touched", { count: String(distinctTouched(work)), total: String(step.countTargets.length) })}
          </Text>
        </View>
      ) : null}

      {step.interaction === "voice" && !useVoiceCapture ? (
        <View style={s.info} testID={voiceOnly ? "k-voice-only" : "k-voice-tap-instead"}>
          <Text style={s.noteText}>{voiceOnly ? t("voice.noTap") : t("voice.tapInstead")}</Text>
        </View>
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
        <View style={s.say} testID="k-symbol-picker">
          <Text style={s.h}>{t("work.chooseSymbols")}</Text>
          <View style={s.row}>
            {symbols.map((symbol) => {
              const selected = symbolIds.includes(symbol.symbolKey);
              return (
                <ScanTarget key={symbol.symbolKey} label={symbol.label} onActivate={() => {
                  setSymbolIds((current) => selected
                    ? current.filter((id) => id !== symbol.symbolKey)
                    : current.length < 16 ? [...current, symbol.symbolKey] : current);
                  workAttemptKey.current = null;
                  workAttemptMode.current = null;
                }}>
                <Pressable
                  key={symbol.symbolKey}
                  accessibilityRole="button"
                  accessibilityLabel={symbol.label}
                  accessibilityState={{ selected }}
                  testID={`k-symbol-${symbol.symbolKey}`}
                  style={[s.choice, selected && s.choiceOn]}
                  onPress={() => {
                    setSymbolIds((current) => selected
                      ? current.filter((id) => id !== symbol.symbolKey)
                      : current.length < 16 ? [...current, symbol.symbolKey] : current);
                    workAttemptKey.current = null;
                    workAttemptMode.current = null;
                  }}
                >
                  <Text style={s.choiceText}>{symbol.label}</Text>
                </Pressable>
                </ScanTarget>
              );
            })}
          </View>
          <Pressable accessibilityRole="button" style={[s.cta, !symbolIds.length && s.ctaOff]} disabled={!symbolIds.length || busy} onPress={() => void submitWorkMode("symbol")} testID="k-symbol-submit">
            <Text style={s.ctaText}>{t("work.sendSymbols")}</Text>
          </Pressable>
        </View>
      ) : null}

      {step.interaction === "draw" && !props.responseModes?.includes("ink") ? (
        inkSurface ? (
          inkSurface((strokes) => setWork((w) => ({ ...w, strokes })))
        ) : (
          <View style={s.warn} testID="k-draw-unavailable">
            <Text style={s.noteText}>{t("drawUnavailable")}</Text>
          </View>
        )
      ) : null}

      {step.interaction === "drag_drop" ? (
        <View style={{ gap: 12 }}>
          <View style={s.row}>
            {step.choices.map((item) => (
              <View key={item.id} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: heldItem === item.id }}
                  disabled={Boolean(outcome)}
                  testID={`k-item-${item.id}`}
                  style={[s.choice, heldItem === item.id && s.choiceOn]}
                  onPress={() => setHeldItem(item.id)}
                >
                  <Text style={s.choiceText}>{item.label}{work.placements[item.id] ? " ✓" : ""}</Text>
                </Pressable>
                {canSpeakItem(item) ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("hearLabel", { label: item.label })}
                    testID={`k-speak-choice-${item.id}`}
                    style={s.pill}
                    onPress={() => onSpeak?.(item.label)}
                  >
                    <Text style={s.pillText}>🔊</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            {(step.bins ?? []).map((bin) => (
              <View key={bin.id} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Pressable
                  accessibilityRole="button"
                  disabled={!heldItem || Boolean(outcome)}
                  testID={`k-bin-${bin.id}`}
                  style={[s.bin, { flex: 1 }]}
                  onPress={() => {
                    if (!heldItem) return;
                    setWork((w) => ({ ...w, placements: { ...w.placements, [heldItem]: bin.id } }));
                    setHeldItem(null);
                  }}
                >
                  <Text style={s.h}>{bin.label}</Text>
                </Pressable>
                {canSpeakItem(bin) ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("hearLabel", { label: bin.label })}
                    testID={`k-speak-bin-${bin.id}`}
                    style={s.pill}
                    onPress={() => onSpeak?.(bin.label)}
                  >
                    <Text style={s.pillText}>🔊</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>
          <View style={s.row}>
            <Pressable accessibilityRole="button" style={s.pill} onPress={() => setWork((w) => ({ ...w, placements: {} }))}>
              <Text style={s.pillText}>{t("startOver")}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {["multiple_choice", "tap", "voice"].includes(step.interaction) && step.choices.length ? (
        <View style={s.row}>
          {step.choices.map((c) => (
            <View key={c.id} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: work.selectedChoiceId === c.id, disabled: Boolean(outcome) }}
                disabled={Boolean(outcome)}
                testID={`k-choice-${c.id}`}
                style={[s.choice, work.selectedChoiceId === c.id && s.choiceOn]}
                onPress={() => select(c.id)}
              >
                <Text style={s.choiceText}>{c.label}</Text>
              </Pressable>
              {canSpeakItem(c) ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("hearLabel", { label: c.label })}
                  testID={`k-speak-choice-${c.id}`}
                  style={s.pill}
                  onPress={() => onSpeak?.(c.label)}
                >
                  <Text style={s.pillText}>🔊</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
      {canUseSymbols && step.choices.length > 0 && (step.interaction === "voice" || step.interaction === "draw") ? (
        <Pressable accessibilityRole="button" testID="k-choice-submit" disabled={!work.selectedChoiceId || busy} onPress={() => void submitWorkMode("symbol", work.selectedChoiceId ?? undefined)}>
          <Text>{t("work.sendChoice")}</Text>
        </Pressable>
      ) : null}

      {onHelp && step.phase !== "summative" && !outcome ? (
        <View style={s.row}>
          <Pressable accessibilityRole="button" style={s.pill} onPress={onHelp} testID="k-help">
            <Text style={s.pillText}>{t("helpMe")}</Text>
          </Pressable>
        </View>
      ) : null}

      {notice ? (
        <View style={s.warn} accessibilityRole="alert" testID={`k-notice-${notice}`}>
          <Text style={s.noteText}>{t(notice)}</Text>
        </View>
      ) : null}

      {outcome ? (
        <>
          {outcome.feedback ? (
            <View style={outcome.feedback === "celebrate" ? s.ok : s.info} testID={`k-feedback-${outcome.feedback}`} accessibilityLiveRegion="polite">
              <Text style={[s.h, { textAlign: "center", fontSize: 20 }]}>{t(`feedback.${outcome.feedback}`)}</Text>
            </View>
          ) : (
            <View style={s.info} testID="k-work-receipt" accessibilityLiveRegion="polite">
              <Text style={[s.h, { textAlign: "center", fontSize: 20 }]}>
                {workReceipt && kEvidenceKind(workReceipt) === "independent" ? t("work.independent") : t("work.savedUnscored")}
              </Text>
            </View>
          )}
          <Pressable accessibilityRole="button" style={s.cta} testID="k-next" onPress={() => onContinue(outcome.nextStepId)}>
            <Text style={s.ctaText}>{t("next")}</Text>
          </Pressable>
        </>
      ) : voiceOnly && !props.responseModes?.length ? (
        canDefer ? (
          <Pressable accessibilityRole="button" style={[s.cta, s.ctaSecondary]} disabled={busy} testID="k-save-later" onPress={() => void submitWorkMode("defer")}>
            <Text style={s.ctaTextDark}>{t("work.saveLater")}</Text>
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" style={[s.cta, s.ctaSecondary]} testID="k-skip" onPress={() => onSkip(step.stepId)}>
            <Text style={s.ctaTextDark}>{t("skip")}</Text>
          </Pressable>
        )
      ) : step.interaction === "narration" ? (
        <Pressable accessibilityRole="button" style={s.cta} testID="k-ready" onPress={() => onContinue(null)}>
          <Text style={s.ctaText}>{t("ready")}</Text>
        </Pressable>
      ) : canDefer && (step.interaction === "draw" || step.interaction === "voice") ? (
        <Pressable accessibilityRole="button" style={[s.cta, s.ctaSecondary]} disabled={busy} testID="k-save-later" onPress={() => void submitWorkMode("defer")}>
          <Text style={s.ctaTextDark}>{t("work.saveLater")}</Text>
        </Pressable>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !ready }}
          disabled={!ready}
          testID="k-submit"
          style={[s.cta, !ready && s.ctaOff]}
          onPress={() => void submit()}
        >
          <Text style={s.ctaText}>{submitLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}
