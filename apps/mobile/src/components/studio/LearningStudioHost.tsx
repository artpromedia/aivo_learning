/**
 * WS5 — Unified Mobile Learning Studio Host (`aivo.lesson-envelope.v1`).
 *
 * Mirrors the web `LearningStudioHost` contract 1:1 on React Native:
 *  - Calls `validateEnvelopeForRendering(envelope)` FIRST; any envelope
 *    missing `gateReceipts`, failing a gate check, or lacking an independent
 *    passing `reviewVerdict` renders an explicit fail-closed refusal panel
 *    (`testID="studio-envelope-refused"`) and NEVER renders steps.
 *  - Derives the ordered step sequence solely through
 *    `extractRenderedStepSequence(envelope)` so mobile and web render the
 *    exact same step sequence.
 *  - Supports `standard`, `kindergarten` (KStage), and `homework` themes inside
 *    this single native host rather than separate hosts.
 *  - Supports gradual rollout behind `EXPO_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO`
 *    / `NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO` or an explicit `enabled` prop
 *    without deleting `TutorStage`, `StudioSequence`, or `HomeworkSession`.
 */
import * as React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, type PressableProps } from "react-native";
import {
  applyLessonEnvelopeTiming,
  extractRenderedStepSequence,
  resolveEnvelopeStepChoices,
  validateEnvelopeForRendering,
  type EnvelopeRenderRefusalCode,
  type LessonEnvelope,
  type LessonEnvelopeChoice,
  type LessonEnvelopeStep,
  type LessonEnvelopeTheme,
  type RenderedStepDescriptor,
} from "@aivo/lesson-studio/client";
import { ContentPackMediaActivity } from "../media/ContentPackMediaActivity";
import { ScanTarget, useRenderProfileSwitchScan } from "@mobile/components/SwitchScan";
import { useUntimedLesson } from "@mobile/lib/studioSlices/lessonTiming";
import { speak } from "@mobile/speak";
import { useTranslations } from "@mobile/i18n";
import { C } from "@mobile/theme";

export const UNIFIED_LEARNING_STUDIO_FLAG = "EXPO_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO" as const;

export function isUnifiedLearningStudioEnabled(override?: boolean): boolean {
  if (typeof override === "boolean") return override;
  const env = typeof process !== "undefined" && process.env ? process.env : undefined;
  const raw =
    env?.[UNIFIED_LEARNING_STUDIO_FLAG] ?? env?.NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO;
  return raw === "true" || raw === "1";
}

export interface LearningStudioStepRenderContext {
  envelope: LessonEnvelope;
  step: LessonEnvelopeStep;
  descriptor: RenderedStepDescriptor;
  stepIndex: number;
  totalSteps: number;
  choices: LessonEnvelopeChoice[];
  selectedChoiceId: string | null;
  onSelectChoice: (choiceId: string) => void;
  onReadAloud?: (text: string, audioSrc?: string) => void;
}

export interface LearningStudioHostProps {
  /** Candidate LessonEnvelope; validated fail-closed before any step is rendered. */
  envelope: unknown;
  /** Optional explicit flag override; when `false`, renders `fallback` or null. */
  enabled?: boolean;
  /** Legacy native host fallback rendered only when `enabled === false`. */
  fallback?: React.ReactNode;
  /** Optional custom step renderer to delegate to existing native step views. */
  renderStep?: (context: LearningStudioStepRenderContext) => React.ReactNode;
  /** Initial active step index (defaults to 0). */
  initialStepIndex?: number;
  /** Called when the learner selects a choice on a step. */
  onSelectChoice?: (stepId: string, choiceId: string) => void;
  /** Called when the learner completes a step. */
  onStepComplete?: (stepId: string, stepIndex: number) => void;
  /** Called when the learner finishes the last step in the envelope. */
  onComplete?: (envelope: LessonEnvelope) => void;
  /** Called when the learner triggers read-aloud. */
  onReadAloud?: (text: string, audioSrc?: string) => void;
  /** Called when the learner exits back to Today/Home. */
  onBack?: () => void;
  /** Called when an envelope is refused by `validateEnvelopeForRendering`. */
  onRefused?: (code: EnvelopeRenderRefusalCode, reason: string) => void;
}

interface NativeThemeStyle {
  badge: string;
  surfaceBg: string;
  cardBorder: string;
  accentBg: string;
  progressLabel: (current: number, total: number) => string;
}

const NATIVE_THEME_CONFIG: Record<LessonEnvelopeTheme, NativeThemeStyle> = {
  standard: {
    badge: "Learning Studio",
    surfaceBg: C.slateSurface,
    cardBorder: C.slateBorder,
    accentBg: C.primary,
    progressLabel: (current, total) => `Step ${current} of ${total}`,
  },
  kindergarten: {
    badge: "Kindergarten Studio",
    surfaceBg: C.warnWashCream,
    cardBorder: C.warnBorderGold,
    accentBg: C.successAccent,
    progressLabel: (current, total) => `Star ${current} of ${total}`,
  },
  homework: {
    badge: "Homework Studio",
    surfaceBg: C.infoWashSky,
    cardBorder: C.infoBorder,
    accentBg: C.infoAccent,
    progressLabel: (current, total) => `Problem Step ${current} of ${total}`,
  },
};

function EnvelopeButton({ accessibilityLabel, ...props }: PressableProps & { accessibilityLabel: string }) {
  return <ScanTarget asChild label={accessibilityLabel} enabled={!props.disabled}
    onActivate={() => props.onPress?.(undefined as never)}>
    <Pressable {...props} accessibilityLabel={accessibilityLabel} />
  </ScanTarget>;
}

export function LearningStudioHost({
  envelope,
  enabled = true,
  fallback = null,
  renderStep,
  initialStepIndex = 0,
  onSelectChoice,
  onStepComplete,
  onComplete,
  onReadAloud,
  onBack,
  onRefused,
}: LearningStudioHostProps) {
  const t = useTranslations("mobile.learningStudio");
  const validation = React.useMemo(() => validateEnvelopeForRendering(envelope), [envelope]);

  React.useEffect(() => {
    if (enabled && !validation.ok) {
      onRefused?.(validation.code, validation.reason);
    }
  }, [enabled, validation, onRefused]);

  const validEnvelope = React.useMemo(() => validation.ok ? applyLessonEnvelopeTiming(validation.envelope) : null, [validation]);
  useUntimedLesson(enabled && validEnvelope?.renderProfile.extraWaitTime === true);
  useRenderProfileSwitchScan(Boolean(enabled && validEnvelope?.accommodationsApplied.some(a => /(?:^|_)switch(?:_|$)/i.test(a.token))));
  const [stepIndex, setStepIndex] = React.useState(initialStepIndex);
  const [selectedChoices, setSelectedChoices] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    setStepIndex(initialStepIndex);
    setSelectedChoices({});
  }, [initialStepIndex, validation.ok ? validation.envelope.envelopeId : "refused"]);

  if (!enabled) {
    return <>{fallback}</>;
  }

  // FAIL-CLOSED GUARD: never render any step without valid passing gateReceipts.
  if (!validation.ok || !validEnvelope) {
    if (validation.ok) return null;
    return (
      <View
        testID="studio-envelope-refused"
        accessibilityRole="alert"
        style={styles.refusedContainer}
      >
        <Text style={styles.refusedTitle}>{t("refusedTitle")}</Text>
        <Text style={styles.refusedBody}>{t("refusedBody")}</Text>
        <Text testID="studio-envelope-refusal-reason" style={styles.refusedReason}>
          {validation.code}: {validation.reason}
        </Text>
        {onBack ? (
          <EnvelopeButton
            accessibilityRole="button" accessibilityLabel={t("backToToday")}
            onPress={onBack}
            style={styles.refusedButton}
          >
            <Text style={styles.refusedButtonText}>{t("backToToday")}</Text>
          </EnvelopeButton>
        ) : null}
      </View>
    );
  }

  const sequence = extractRenderedStepSequence(validEnvelope);
  const safeIndex = Math.max(0, Math.min(stepIndex, sequence.length - 1));
  const activeDescriptor = sequence[safeIndex]!;
  const activeStep = validEnvelope.steps[safeIndex]!;
  const activeChoices = resolveEnvelopeStepChoices(activeStep, validEnvelope.renderProfile);
  const themeConfig = NATIVE_THEME_CONFIG[validEnvelope.theme];
  const profile = validEnvelope.renderProfile;

  const promptFontSize = profile.largeText ? 22 : 16;
  const stepAudioSrc =
    typeof activeStep.readAloud === "object" && activeStep.readAloud !== null
      ? activeStep.readAloud.audioSrc
      : activeStep.media?.find((m) => m.kind === "audio")?.src;

  const stepChunks = Array.isArray(activeStep.metadata?.chunks)
    ? (activeStep.metadata.chunks as unknown[]).filter((c): c is string => typeof c === "string")
    : [];

  const restricted = activeStep.readAloud === false ||
    (typeof activeStep.readAloud === "object" && activeStep.readAloud?.enabled === false) ||
    activeStep.metadata?.readAloudScope === "not_permitted";
  const read = onReadAloud ?? ((text: string) => speak(text));
  const directionOnly = activeStep.metadata?.readAloudScope === "directions_only";
  const readText = typeof activeStep.readAloud === "string" ? activeStep.readAloud :
    typeof activeStep.readAloud === "object" && activeStep.readAloud.text ? activeStep.readAloud.text :
    [activeDescriptor.prompt, ...(directionOnly ? [] : [...stepChunks, ...activeChoices.map(c => c.label),
      ...(activeStep.media ?? []).map(m => m.transcript || m.alt)])].filter(Boolean).join(" ");
  const handleSelectChoice = (choiceId: string) => {
    setSelectedChoices((prev) => ({ ...prev, [activeStep.id]: choiceId }));
    onSelectChoice?.(activeStep.id, choiceId);
  };

  const handleAdvance = () => {
    onStepComplete?.(activeStep.id, safeIndex);
    if (safeIndex + 1 < sequence.length) {
      setStepIndex(safeIndex + 1);
    } else {
      onComplete?.(validEnvelope);
    }
  };

  const handleBackStep = () => {
    if (safeIndex > 0) setStepIndex(safeIndex - 1);
  };

  const renderContext: LearningStudioStepRenderContext = {
    envelope: validEnvelope,
    step: activeStep,
    descriptor: activeDescriptor,
    stepIndex: safeIndex,
    totalSteps: sequence.length,
    choices: activeChoices,
    selectedChoiceId: selectedChoices[activeStep.id] ?? null,
    onSelectChoice: handleSelectChoice,
    onReadAloud: restricted ? undefined : directionOnly ? () => read(readText, stepAudioSrc) : read,
  };

  return (
    <ScrollView
      testID="studio-envelope-host"
      style={[styles.hostScroll, { backgroundColor: themeConfig.surfaceBg }]}
      contentContainerStyle={styles.hostContent}
    >
      <View style={styles.headerRow}>
        <View style={styles.headerMeta}>
          <Text testID="studio-theme-badge" style={styles.themeBadge}>
            {themeConfig.badge}
          </Text>
          <Text style={[styles.objectiveTitle, profile.largeText && styles.objectiveTitleLarge]}>
            {validEnvelope.objective.title}
          </Text>
        </View>
        <View style={styles.headerActions}>
          <Text testID="studio-step-progress" style={styles.progressText}>
            {themeConfig.progressLabel(safeIndex + 1, sequence.length)}
          </Text>
          {onBack ? (
            <EnvelopeButton accessibilityRole="button" accessibilityLabel={t("back")} onPress={onBack} style={styles.backButton}>
              <Text style={styles.backButtonText}>{t("back")}</Text>
            </EnvelopeButton>
          ) : null}
        </View>
      </View>

      <View testID="studio-step-sequence" style={styles.stepPillRow}>
        {sequence.map((item, idx) => {
          const isActive = idx === safeIndex;
          return (
            <EnvelopeButton
              key={item.id}
              accessibilityLabel={`${idx + 1}. ${item.stage} (${item.kind})`} accessibilityState={{ selected: isActive }}
              testID={`studio-step-pill-${item.id}`}
              accessibilityRole="button"
              onPress={() => setStepIndex(idx)}
              style={[styles.stepPill, isActive && styles.stepPillActive]}
            >
              <Text style={[styles.stepPillText, isActive && styles.stepPillTextActive]}>
                {idx + 1}. {item.stage} ({item.kind})
              </Text>
            </EnvelopeButton>
          );
        })}
      </View>

      <View
        testID={`studio-step-${activeDescriptor.id}`}
        style={[
          styles.stepCard,
          {
            borderColor: profile.highContrast ? C.ink : themeConfig.cardBorder,
            borderWidth: profile.highContrast ? 2 : 1,
          },
        ]}
      >
        {renderStep ? (
          renderStep(renderContext)
        ) : (
          <>
            {profile.visualsFirst && activeStep.media?.length ? (
              <View testID="studio-step-media" style={styles.mediaBox}>
                {activeStep.media.map((item) =>
                  item.kind === "video" || item.kind === "explainer" || item.kind === "audio" ? (
                    <ContentPackMediaActivity
                      key={item.id}
                      activity={{
                        id: item.id,
                        type: item.kind === "audio" ? "audio" : "video",
                        title: item.alt ?? (item.kind === "audio" ? "Lesson audio" : "Lesson video"),
                        prompt: item.transcript ?? item.alt ?? "",
                        stimulus: item.transcript,
                        assetRefs: item.captionsSrc ? [item.id, `${item.id}-captions`] : [item.id],
                      }}
                      assets={[
                        {
                          id: item.id,
                          kind: item.kind === "audio" ? "audio" : "video",
                          src: item.src,
                          alt: item.alt,
                        },
                        ...(item.captionsSrc
                          ? [
                              {
                                id: `${item.id}-captions`,
                                kind: "captions" as const,
                                src: item.captionsSrc,
                                label: "Captions",
                                default: true,
                              },
                            ]
                          : []),
                      ]}
                    />
                  ) : (
                    <Text key={item.id} style={styles.mediaCaption}>
                      [{item.kind}] {item.alt ?? item.transcript ?? item.src}
                    </Text>
                  ),
                )}
              </View>
            ) : null}

            <View style={styles.promptRow}>
              <Text
                testID="studio-active-prompt"
                style={[styles.promptText, { fontSize: promptFontSize, lineHeight: promptFontSize * 1.45 }]}
              >
                {activeDescriptor.prompt}
              </Text>
              {!restricted && readText ? (
                <EnvelopeButton
                  accessibilityLabel={t("readAloud")} testID="studio-read-aloud-button"
                  accessibilityRole="button"
                  onPress={() => read(readText, stepAudioSrc)}
                  style={styles.readAloudButton}
                >
                  <Text style={styles.readAloudButtonText}>{t("readAloud")}</Text>
                </EnvelopeButton>
              ) : null}
            </View>

            {!profile.visualsFirst && activeStep.media?.length ? (
              <View testID="studio-step-media" style={styles.mediaBox}>
                {activeStep.media.map((item) =>
                  item.kind === "video" || item.kind === "explainer" || item.kind === "audio" ? (
                    <ContentPackMediaActivity
                      key={item.id}
                      activity={{
                        id: item.id,
                        type: item.kind === "audio" ? "audio" : "video",
                        title: item.alt ?? (item.kind === "audio" ? "Lesson audio" : "Lesson video"),
                        prompt: item.transcript ?? item.alt ?? "",
                        stimulus: item.transcript,
                        assetRefs: item.captionsSrc ? [item.id, `${item.id}-captions`] : [item.id],
                      }}
                      assets={[
                        {
                          id: item.id,
                          kind: item.kind === "audio" ? "audio" : "video",
                          src: item.src,
                          alt: item.alt,
                        },
                        ...(item.captionsSrc
                          ? [
                              {
                                id: `${item.id}-captions`,
                                kind: "captions" as const,
                                src: item.captionsSrc,
                                label: "Captions",
                                default: true,
                              },
                            ]
                          : []),
                      ]}
                    />
                  ) : (
                    <Text key={item.id} style={styles.mediaCaption}>
                      [{item.kind}] {item.alt ?? item.transcript ?? item.src}
                    </Text>
                  ),
                )}
              </View>
            ) : null}

            {profile.chunking && stepChunks.length > 0 ? (
              <View testID="studio-step-chunks" style={styles.chunksBox}>
                {stepChunks.map((chunk, idx) => (
                  <Text key={`${activeStep.id}-chunk-${idx}`} style={styles.chunkItem}>
                    • {chunk}
                  </Text>
                ))}
              </View>
            ) : null}

            {activeChoices.length > 0 ? (
              <View testID="studio-step-choices" style={styles.choicesList}>
                {activeChoices.map((choice) => {
                  const selected = selectedChoices[activeStep.id] === choice.id;
                  return (
                    <EnvelopeButton
                      key={choice.id}
                      accessibilityLabel={choice.label} testID={`studio-choice-${choice.id}`}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      onPress={() => handleSelectChoice(choice.id)}
                      style={[
                        styles.choiceButton,
                        validEnvelope.theme === "kindergarten" && styles.choiceButtonKindergarten,
                        selected && styles.choiceButtonSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.choiceText,
                          { fontSize: promptFontSize },
                          selected && styles.choiceTextSelected,
                        ]}
                      >
                        {choice.emoji ? `${choice.emoji} ` : ""}
                        {choice.label}
                      </Text>
                    </EnvelopeButton>
                  );
                })}
              </View>
            ) : null}

            {profile.extraWaitTime ? (
              <Text testID="studio-extra-wait-time" style={styles.extraWaitText}>
                {t("extraWaitTime")}
              </Text>
            ) : null}
          </>
        )}
      </View>

      <View style={styles.footerRow}>
        <EnvelopeButton
          accessibilityRole="button"
          accessibilityLabel={t("previous")} disabled={safeIndex === 0}
          onPress={handleBackStep}
          style={[styles.secondaryButton, safeIndex === 0 && styles.buttonDisabled]}
        >
          <Text style={styles.secondaryButtonText}>{t("previous")}</Text>
        </EnvelopeButton>
        <EnvelopeButton
          accessibilityLabel={safeIndex + 1 < sequence.length ? t("nextStep") : t("finishLesson")} testID="studio-next-step-button"
          accessibilityRole="button"
          onPress={handleAdvance}
          style={[styles.primaryButton, { backgroundColor: themeConfig.accentBg }]}
        >
          <Text style={styles.primaryButtonText}>
            {safeIndex + 1 < sequence.length ? t("nextStep") : t("finishLesson")}
          </Text>
        </EnvelopeButton>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hostScroll: { flex: 1 },
  hostContent: { padding: 16, gap: 14 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12 },
  headerMeta: { flex: 1 },
  themeBadge: { fontSize: 11, fontWeight: "700", textTransform: "uppercase", color: C.slateInk2, marginBottom: 4 },
  objectiveTitle: { fontSize: 20, fontWeight: "700", color: C.slateInk },
  objectiveTitleLarge: { fontSize: 25 },
  headerActions: { alignItems: "flex-end", gap: 6 },
  progressText: { fontSize: 13, fontWeight: "600", color: C.slateInk2 },
  backButton: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: C.slateBorderStrong, backgroundColor: C.white },
  backButtonText: { fontSize: 13, fontWeight: "600", color: C.slateInk2 },
  stepPillRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stepPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: C.slateBorderStrong, backgroundColor: C.white },
  stepPillActive: { borderColor: C.slateInk, backgroundColor: C.slateInk },
  stepPillText: { fontSize: 12, fontWeight: "500", color: C.slateInk2 },
  stepPillTextActive: { color: C.white },
  stepCard: { backgroundColor: C.white, borderRadius: 16, padding: 18, gap: 14 },
  promptRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 10 },
  promptText: { flex: 1, color: C.slateInk },
  readAloudButton: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: C.slateSurface, borderWidth: 1, borderColor: C.slateBorderStrong },
  readAloudButtonText: { fontSize: 12, fontWeight: "600", color: C.slateInk },
  mediaBox: { padding: 10, borderRadius: 10, backgroundColor: C.slateSurface, borderWidth: 1, borderColor: C.slateBorder, gap: 6 },
  mediaCaption: { fontSize: 13, color: C.slateInkMid },
  chunksBox: { gap: 4 },
  chunkItem: { fontSize: 14, color: C.slateInk2 },
  choicesList: { gap: 10 },
  choiceButton: { padding: 14, borderRadius: 12, borderWidth: 1, borderColor: C.slateBorderStrong, backgroundColor: C.white },
  choiceButtonKindergarten: { paddingVertical: 18, borderRadius: 18 },
  choiceButtonSelected: { borderColor: C.primary, backgroundColor: C.primaryWash },
  choiceText: { fontWeight: "500", color: C.slateInk },
  choiceTextSelected: { color: C.primaryDark, fontWeight: "700" },
  extraWaitText: { fontSize: 12, color: C.slateInkMid },
  footerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 4 },
  secondaryButton: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: C.slateBorderStrong, backgroundColor: C.white },
  secondaryButtonText: { fontSize: 14, fontWeight: "600", color: C.slateInk2 },
  primaryButton: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  primaryButtonText: { fontSize: 14, fontWeight: "700", color: C.white },
  buttonDisabled: { opacity: 0.4 },
  refusedContainer: { margin: 16, padding: 20, borderRadius: 16, borderWidth: 2, borderColor: C.dangerAccentRose, backgroundColor: C.dangerWashRose, gap: 10 },
  refusedTitle: { fontSize: 18, fontWeight: "700", color: C.dangerInkRoseDeep },
  refusedBody: { fontSize: 14, color: C.dangerInkRose },
  refusedReason: { fontSize: 12, color: C.dangerInkRose },
  refusedButton: { alignSelf: "flex-start", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, backgroundColor: C.dangerAccentRose },
  refusedButtonText: { fontSize: 14, fontWeight: "600", color: C.white },
});
