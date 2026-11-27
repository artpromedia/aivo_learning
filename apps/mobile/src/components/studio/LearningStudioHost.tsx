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
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import {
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
    surfaceBg: "#F8FAFC",
    cardBorder: "#E2E8F0",
    accentBg: "#4F46E5",
    progressLabel: (current, total) => `Step ${current} of ${total}`,
  },
  kindergarten: {
    badge: "Kindergarten Studio",
    surfaceBg: "#FFFBEB",
    cardBorder: "#FCD34D",
    accentBg: "#059669",
    progressLabel: (current, total) => `Star ${current} of ${total}`,
  },
  homework: {
    badge: "Homework Studio",
    surfaceBg: "#F0F9FF",
    cardBorder: "#BAE6FD",
    accentBg: "#0369A1",
    progressLabel: (current, total) => `Problem Step ${current} of ${total}`,
  },
};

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
  const validation = React.useMemo(() => validateEnvelopeForRendering(envelope), [envelope]);

  React.useEffect(() => {
    if (enabled && !validation.ok) {
      onRefused?.(validation.code, validation.reason);
    }
  }, [enabled, validation, onRefused]);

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
  if (!validation.ok) {
    return (
      <View
        testID="studio-envelope-refused"
        accessibilityRole="alert"
        style={styles.refusedContainer}
      >
        <Text style={styles.refusedTitle}>Lesson cannot be opened right now</Text>
        <Text style={styles.refusedBody}>
          This lesson did not pass required safety and quality verification receipts.
        </Text>
        <Text testID="studio-envelope-refusal-reason" style={styles.refusedReason}>
          {validation.code}: {validation.reason}
        </Text>
        {onBack ? (
          <Pressable
            accessibilityRole="button"
            onPress={onBack}
            style={styles.refusedButton}
          >
            <Text style={styles.refusedButtonText}>Back to Today</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  const validEnvelope = validation.envelope;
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
    onReadAloud,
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
            <Pressable accessibilityRole="button" onPress={onBack} style={styles.backButton}>
              <Text style={styles.backButtonText}>Back</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <View testID="studio-step-sequence" style={styles.stepPillRow}>
        {sequence.map((item, idx) => {
          const isActive = idx === safeIndex;
          return (
            <Pressable
              key={item.id}
              testID={`studio-step-pill-${item.id}`}
              accessibilityRole="button"
              onPress={() => setStepIndex(idx)}
              style={[styles.stepPill, isActive && styles.stepPillActive]}
            >
              <Text style={[styles.stepPillText, isActive && styles.stepPillTextActive]}>
                {idx + 1}. {item.stage} ({item.kind})
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View
        testID={`studio-step-${activeDescriptor.id}`}
        style={[
          styles.stepCard,
          {
            borderColor: profile.highContrast ? "#000000" : themeConfig.cardBorder,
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
              {(profile.readAloudAuto || activeStep.readAloud) ? (
                <Pressable
                  testID="studio-read-aloud-button"
                  accessibilityRole="button"
                  onPress={() => onReadAloud?.(activeDescriptor.prompt, stepAudioSrc)}
                  style={styles.readAloudButton}
                >
                  <Text style={styles.readAloudButtonText}>Read Aloud</Text>
                </Pressable>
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
                    <Pressable
                      key={choice.id}
                      testID={`studio-choice-${choice.id}`}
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
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {profile.extraWaitTime ? (
              <Text testID="studio-extra-wait-time" style={styles.extraWaitText}>
                Take your time — there is no countdown rush on this step.
              </Text>
            ) : null}
          </>
        )}
      </View>

      <View style={styles.footerRow}>
        <Pressable
          accessibilityRole="button"
          disabled={safeIndex === 0}
          onPress={handleBackStep}
          style={[styles.secondaryButton, safeIndex === 0 && styles.buttonDisabled]}
        >
          <Text style={styles.secondaryButtonText}>Previous</Text>
        </Pressable>
        <Pressable
          testID="studio-next-step-button"
          accessibilityRole="button"
          onPress={handleAdvance}
          style={[styles.primaryButton, { backgroundColor: themeConfig.accentBg }]}
        >
          <Text style={styles.primaryButtonText}>
            {safeIndex + 1 < sequence.length ? "Next Step" : "Finish Lesson"}
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hostScroll: { flex: 1 },
  hostContent: { padding: 16, gap: 14 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12 },
  headerMeta: { flex: 1 },
  themeBadge: { fontSize: 11, fontWeight: "700", textTransform: "uppercase", color: "#334155", marginBottom: 4 },
  objectiveTitle: { fontSize: 20, fontWeight: "700", color: "#0F172A" },
  objectiveTitleLarge: { fontSize: 25 },
  headerActions: { alignItems: "flex-end", gap: 6 },
  progressText: { fontSize: 13, fontWeight: "600", color: "#334155" },
  backButton: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: "#CBD5E1", backgroundColor: "#FFFFFF" },
  backButtonText: { fontSize: 13, fontWeight: "600", color: "#334155" },
  stepPillRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stepPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: "#CBD5E1", backgroundColor: "#FFFFFF" },
  stepPillActive: { borderColor: "#0F172A", backgroundColor: "#0F172A" },
  stepPillText: { fontSize: 12, fontWeight: "500", color: "#334155" },
  stepPillTextActive: { color: "#FFFFFF" },
  stepCard: { backgroundColor: "#FFFFFF", borderRadius: 16, padding: 18, gap: 14 },
  promptRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 10 },
  promptText: { flex: 1, color: "#0F172A" },
  readAloudButton: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: "#F1F5F9", borderWidth: 1, borderColor: "#CBD5E1" },
  readAloudButtonText: { fontSize: 12, fontWeight: "600", color: "#0F172A" },
  mediaBox: { padding: 10, borderRadius: 10, backgroundColor: "#F8FAFC", borderWidth: 1, borderColor: "#E2E8F0", gap: 6 },
  mediaCaption: { fontSize: 13, color: "#475569" },
  chunksBox: { gap: 4 },
  chunkItem: { fontSize: 14, color: "#334155" },
  choicesList: { gap: 10 },
  choiceButton: { padding: 14, borderRadius: 12, borderWidth: 1, borderColor: "#CBD5E1", backgroundColor: "#FFFFFF" },
  choiceButtonKindergarten: { paddingVertical: 18, borderRadius: 18 },
  choiceButtonSelected: { borderColor: "#4F46E5", backgroundColor: "#EEF2FF" },
  choiceText: { fontWeight: "500", color: "#0F172A" },
  choiceTextSelected: { color: "#312E81", fontWeight: "700" },
  extraWaitText: { fontSize: 12, color: "#475569" },
  footerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 4 },
  secondaryButton: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: "#CBD5E1", backgroundColor: "#FFFFFF" },
  secondaryButtonText: { fontSize: 14, fontWeight: "600", color: "#334155" },
  primaryButton: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  primaryButtonText: { fontSize: 14, fontWeight: "700", color: "#FFFFFF" },
  buttonDisabled: { opacity: 0.4 },
  refusedContainer: { margin: 16, padding: 20, borderRadius: 16, borderWidth: 2, borderColor: "#FDA4AF", backgroundColor: "#FFF1F2", gap: 10 },
  refusedTitle: { fontSize: 18, fontWeight: "700", color: "#881337" },
  refusedBody: { fontSize: 14, color: "#9F1239" },
  refusedReason: { fontSize: 12, color: "#9F1239" },
  refusedButton: { alignSelf: "flex-start", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, backgroundColor: "#BE123C" },
  refusedButtonText: { fontSize: 14, fontWeight: "600", color: "#FFFFFF" },
});
