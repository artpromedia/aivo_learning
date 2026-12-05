import * as React from "react";
import { Pressable, View } from "react-native";
import { Text } from "../ApprovedType";
import { SvgXml } from "react-native-svg";
import { useTranslations } from "@mobile/i18n";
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
import { ScanTarget } from "@mobile/components/SwitchScan";

/**
 * One served K lesson step (K-L2…K-L8; docs/frontend/k-screens). Native twin
 * of apps/web KLessonStep: same props, same rules, no answer key.
 */
export interface KLessonStepNativeProps {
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
  voiceCapture?: (onChoice: (choiceId: string) => void) => React.ReactNode;
  inkSurface?: (onStrokesChange: (strokes: number) => void) => React.ReactNode;
  requiredSupports?: readonly KSupportCapability[];
  unavailableRequiredCount?: number;
  onSupportEvidence?: (evidence: KSupportEvidence) => void;
}

export function KLessonStepNative(props: KLessonStepNativeProps) {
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
  const ready = canSubmit(step, work) && !busy;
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
                <ScanTarget onActivate={() => onSpeak(step.prompt)} label={t("hearAgain")} radius={999}>
                  <Pressable accessibilityRole="button" style={[s.pill, { marginTop: 8, alignSelf: "flex-start" }]} onPress={() => onSpeak(step.prompt)}>
                    <Text style={s.pillText}>{t("hearAgain")}</Text>
                  </Pressable>
                </ScanTarget>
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
              const touch = () => setWork((w) => addTouch(w, o.id, Date.now()));
              return (
                <ScanTarget key={o.id} onActivate={touch} label={o.label} enabled={!outcome} radius={999}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={o.label}
                    accessibilityState={{ selected: touched, disabled: Boolean(outcome) }}
                    disabled={Boolean(outcome)}
                    testID={`k-count-${o.id}`}
                    style={[s.counter, touched && s.counterOn]}
                    onPress={touch}
                  />
                </ScanTarget>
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

      {step.interaction === "draw" ? (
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
                <ScanTarget onActivate={() => setHeldItem(item.id)} label={item.label} enabled={!outcome} radius={16}>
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
                </ScanTarget>
                {canSpeakItem(item) ? (
                  <ScanTarget onActivate={() => onSpeak?.(item.label)} label={t("hearLabel", { label: item.label })} radius={999}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t("hearLabel", { label: item.label })}
                      testID={`k-speak-choice-${item.id}`}
                      style={s.pill}
                      onPress={() => onSpeak?.(item.label)}
                    >
                      <Text style={s.pillText}>🔊</Text>
                    </Pressable>
                  </ScanTarget>
                ) : null}
              </View>
            ))}
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            {(step.bins ?? []).map((bin) => {
              const place = () => {
                if (!heldItem) return;
                setWork((w) => ({ ...w, placements: { ...w.placements, [heldItem]: bin.id } }));
                setHeldItem(null);
              };
              return (
                <View key={bin.id} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <ScanTarget onActivate={place} label={bin.label} enabled={Boolean(heldItem) && !outcome} radius={16} style={{ flex: 1 }}>
                    <Pressable
                      accessibilityRole="button"
                      disabled={!heldItem || Boolean(outcome)}
                      testID={`k-bin-${bin.id}`}
                      style={[s.bin, { flex: 1 }]}
                      onPress={place}
                    >
                      <Text style={s.h}>{bin.label}</Text>
                    </Pressable>
                  </ScanTarget>
                  {canSpeakItem(bin) ? (
                    <ScanTarget onActivate={() => onSpeak?.(bin.label)} label={t("hearLabel", { label: bin.label })} radius={999}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t("hearLabel", { label: bin.label })}
                        testID={`k-speak-bin-${bin.id}`}
                        style={s.pill}
                        onPress={() => onSpeak?.(bin.label)}
                      >
                        <Text style={s.pillText}>🔊</Text>
                      </Pressable>
                    </ScanTarget>
                  ) : null}
                </View>
              );
            })}
          </View>
          <View style={s.row}>
            <ScanTarget onActivate={() => setWork((w) => ({ ...w, placements: {} }))} label={t("startOver")} radius={999}>
              <Pressable accessibilityRole="button" style={s.pill} onPress={() => setWork((w) => ({ ...w, placements: {} }))}>
                <Text style={s.pillText}>{t("startOver")}</Text>
              </Pressable>
            </ScanTarget>
          </View>
        </View>
      ) : null}

      {["multiple_choice", "tap", "voice"].includes(step.interaction) && step.choices.length ? (
        <View style={s.row}>
          {step.choices.map((c) => (
            <View key={c.id} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <ScanTarget onActivate={() => select(c.id)} label={c.label} enabled={!outcome} radius={16}>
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
              </ScanTarget>
              {canSpeakItem(c) ? (
                <ScanTarget onActivate={() => onSpeak?.(c.label)} label={t("hearLabel", { label: c.label })} radius={999}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("hearLabel", { label: c.label })}
                    testID={`k-speak-choice-${c.id}`}
                    style={s.pill}
                    onPress={() => onSpeak?.(c.label)}
                  >
                    <Text style={s.pillText}>🔊</Text>
                  </Pressable>
                </ScanTarget>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      {onHelp && step.phase !== "summative" && !outcome ? (
        <View style={s.row}>
          <ScanTarget onActivate={onHelp} label={t("helpMe")} radius={999}>
            <Pressable accessibilityRole="button" style={s.pill} onPress={onHelp} testID="k-help">
              <Text style={s.pillText}>{t("helpMe")}</Text>
            </Pressable>
          </ScanTarget>
        </View>
      ) : null}

      {notice ? (
        <View style={s.warn} accessibilityRole="alert" testID={`k-notice-${notice}`}>
          <Text style={s.noteText}>{t(notice)}</Text>
        </View>
      ) : null}

      {outcome ? (
        <>
          <View style={outcome.feedback === "celebrate" ? s.ok : s.info} testID={`k-feedback-${outcome.feedback}`} accessibilityLiveRegion="polite">
            <Text style={[s.h, { textAlign: "center", fontSize: 20 }]}>{t(`feedback.${outcome.feedback}`)}</Text>
          </View>
          <ScanTarget onActivate={() => onContinue(outcome.nextStepId)} label={t("next")} radius={16}>
            <Pressable accessibilityRole="button" style={s.cta} testID="k-next" onPress={() => onContinue(outcome.nextStepId)}>
              <Text style={s.ctaText}>{t("next")}</Text>
            </Pressable>
          </ScanTarget>
        </>
      ) : voiceOnly ? (
        <ScanTarget onActivate={() => onSkip(step.stepId)} label={t("skip")} radius={16}>
          <Pressable accessibilityRole="button" style={[s.cta, s.ctaSecondary]} testID="k-skip" onPress={() => onSkip(step.stepId)}>
            <Text style={s.ctaTextDark}>{t("skip")}</Text>
          </Pressable>
        </ScanTarget>
      ) : step.interaction === "narration" ? (
        <ScanTarget onActivate={() => onContinue(null)} label={t("ready")} radius={16}>
          <Pressable accessibilityRole="button" style={s.cta} testID="k-ready" onPress={() => onContinue(null)}>
            <Text style={s.ctaText}>{t("ready")}</Text>
          </Pressable>
        </ScanTarget>
      ) : (
        <ScanTarget onActivate={() => void submit()} label={submitLabel} enabled={ready} radius={16}>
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
        </ScanTarget>
      )}
    </View>
  );
}
