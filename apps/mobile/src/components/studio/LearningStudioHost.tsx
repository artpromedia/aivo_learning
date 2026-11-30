/**
 * WS5 / LS1 — Unified Mobile Learning Studio Host (`aivo.lesson-envelope.v1`).
 *
 * Mirrors the web `LearningStudioHost` contract 1:1 on React Native:
 *  - Calls `validateEnvelopeForRendering(envelope)` FIRST; any envelope
 *    missing `gateReceipts`, failing a gate check, or lacking an independent
 *    passing `reviewVerdict` renders an explicit fail-closed refusal panel
 *    (`testID="studio-envelope-refused"`) and NEVER renders steps.
 *  - Derives the ordered step sequence solely through
 *    `extractRenderedStepSequence(envelope)` so mobile and web render the
 *    exact same step sequence.
 *  - Renders interactive native workspaces for every step kind & tool (`mark`,
 *    `order`, `model`, `board`, `compose`, `sketch`, `observe`, `instruments`,
 *    `story`, `game`, `welcome`, `teach`, `mcq`, `guided`, `exit`, `reflect`)
 *    or delegates to existing live hosts via `renderStep`.
 *  - Keeps `"Next Step"` / `"Finish Lesson"` disabled until the active step has
 *    a recorded submission or an allowed skip with a recorded reason.
 *  - Locks uncompleted future step pills so learners cannot jump ahead.
 */
import * as React from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, type PressableProps } from "react-native";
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
  const raw =
    typeof process !== "undefined" && process.env
      ? process.env.EXPO_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO ??
        process.env.NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO
      : undefined;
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
  isSubmitted: boolean;
  submission: Record<string, unknown> | null;
  onSelectChoice: (choiceId: string) => void;
  onSubmitStep: (submission: Record<string, unknown>) => void;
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
  /** When `true`, `renderStep` owns step-to-step navigation inside the verified guard. */
  delegateNavigation?: boolean;
  /** Initial active step index (defaults to 0). */
  initialStepIndex?: number;
  /** Permit learner to skip a step after providing a recorded reason. */
  allowSkip?: boolean;
  /** Called when the learner selects a choice on a step. */
  onSelectChoice?: (stepId: string, choiceId: string) => void;
  /** Called when the learner submits work on a step. */
  onStepSubmit?: (stepId: string, submission: Record<string, unknown>) => void | Promise<void>;
  /** Called when the learner skips an allowed step with a recorded reason. */
  onSkipStep?: (stepId: string, reason: string) => void | Promise<void>;
  /** Called when the learner completes a step. */
  onStepComplete?: (stepId: string, stepIndex: number) => void;
  /** Called when the learner finishes the last step in the envelope. */
  onComplete?: (envelope: LessonEnvelope) => void | Promise<void>;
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

function resolveEffectiveTool(step: LessonEnvelopeStep): string {
  const metaTool = typeof step.metadata?.tool === "string" ? step.metadata.tool.toLowerCase().trim() : "";
  if (metaTool) return metaTool;
  return step.kind.toLowerCase().trim();
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
}

interface DefaultNativeWorkspaceProps {
  step: LessonEnvelopeStep;
  theme: LessonEnvelopeTheme;
  choices: LessonEnvelopeChoice[];
  selectedChoiceId: string | null;
  promptFontSize: number;
  isSubmitted: boolean;
  onSelectChoice: (choiceId: string) => void;
  onSubmit: (submission: Record<string, unknown>) => void;
}

function DefaultNativeWorkspace({
  step,
  theme,
  choices,
  selectedChoiceId,
  promptFontSize,
  isSubmitted,
  onSelectChoice,
  onSubmit,
}: DefaultNativeWorkspaceProps) {
  const t = useTranslations("mobile.learningStudio");
  const defaultUnitsLabel = t("units");
  const defaultMarkerLabel = t("marker");
  const defaultYourResponseLabel = t("yourResponse");
  const tool = resolveEffectiveTool(step);
  const meta = (step.metadata ?? {}) as Record<string, unknown>;

  const [orderedItems, setOrderedItems] = React.useState<string[]>(() => {
    const fromMeta = stringArray(meta.tiles ?? meta.items ?? meta.options);
    return fromMeta.length > 0 ? fromMeta : choices.map((c) => c.label);
  });

  const counterLabels = React.useMemo(() => {
    const fromMeta = stringArray(meta.counters ?? meta.options);
    if (fromMeta.length > 0) return fromMeta;
    if (choices.length > 0) return choices.map((c) => c.label);
    return [defaultUnitsLabel];
  }, [meta.counters, meta.options, choices, defaultUnitsLabel]);
  const [counters, setCounters] = React.useState<Record<string, number>>(() =>
    Object.fromEntries(counterLabels.map((label) => [label, 0])),
  );

  const boardPieces = React.useMemo(() => {
    const fromMeta = stringArray(meta.pieces ?? meta.options);
    if (fromMeta.length > 0) return fromMeta;
    if (choices.length > 0) return choices.map((c) => c.label);
    return [defaultMarkerLabel];
  }, [meta.pieces, meta.options, choices, defaultMarkerLabel]);
  const [activePiece, setActivePiece] = React.useState<string>(boardPieces[0] ?? defaultMarkerLabel);
  const [boardCells, setBoardCells] = React.useState<Record<string, string>>({});

  const composeFields = React.useMemo(() => {
    const fromMeta = stringArray(meta.fields ?? meta.options);
    return fromMeta.length > 0 ? fromMeta : [defaultYourResponseLabel];
  }, [meta.fields, meta.options, defaultYourResponseLabel]);
  const [fieldValues, setFieldValues] = React.useState<Record<string, string>>({});
  const [selectedTokens, setSelectedTokens] = React.useState<string[]>([]);
  const [measurement, setMeasurement] = React.useState("");
  const [gameAttempts, setGameAttempts] = React.useState(0);

  if (tool === "welcome" || tool === "teach") {
    return (
      <View testID="studio-workspace-acknowledge" style={styles.workspaceBox}>
        <Pressable
          testID="studio-submit-step-button"
          accessibilityRole="button"
          onPress={() => onSubmit({ kind: tool, acknowledged: true })}
          style={styles.submitButton}
        >
          <Text style={styles.submitButtonText}>
            {isSubmitted ? t("readyToContinue") : tool === "welcome" ? t("startLesson") : t("understoodContinue")}
          </Text>
        </Pressable>
      </View>
    );
  }

  if (tool === "story") {
    const storyBeat = (meta.storyBeat ?? {}) as {
      episodeTitle?: string;
      narrator?: string;
      paragraphs?: string[];
      choicePrompt?: string;
    };
    const paragraphs = Array.isArray(storyBeat.paragraphs) ? storyBeat.paragraphs : [];
    const retell = fieldValues.retell ?? "";
    return (
      <View testID="studio-workspace-story" style={styles.workspaceBox}>
        {storyBeat.narrator ? <Text style={styles.themeBadge}>{storyBeat.narrator}</Text> : null}
        {storyBeat.episodeTitle ? <Text style={styles.subHeading}>{storyBeat.episodeTitle}</Text> : null}
        {paragraphs.map((p, idx) => (
          <Text key={`${step.id}-story-p-${idx}`} style={[styles.promptText, { fontSize: promptFontSize }]}>
            {p}
          </Text>
        ))}
        {storyBeat.choicePrompt ? <Text style={styles.subHeading}>{storyBeat.choicePrompt}</Text> : null}
        {choices.length > 0 ? (
          <View style={styles.choicesList}>
            {choices.map((choice) => {
              const selected = selectedChoiceId === choice.id;
              return (
                <Pressable
                  key={choice.id}
                  testID={`studio-choice-${choice.id}`}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => onSelectChoice(choice.id)}
                  style={[styles.choiceButton, selected && styles.choiceButtonSelected]}
                >
                  <Text style={[styles.choiceText, { fontSize: promptFontSize }, selected && styles.choiceTextSelected]}>
                    {choice.emoji ? `${choice.emoji} ` : ""}
                    {choice.label}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              testID="studio-submit-step-button"
              accessibilityRole="button"
              disabled={!selectedChoiceId}
              onPress={() => selectedChoiceId && onSubmit({ kind: "story", choiceId: selectedChoiceId })}
              style={[styles.submitButton, !selectedChoiceId && styles.buttonDisabled]}
            >
              <Text style={styles.submitButtonText}>
                {isSubmitted ? t("storyChoiceSubmitted") : t("submitStoryChoice")}
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.workspaceBox}>
            <TextInput
              testID="studio-story-retell-input"
              value={retell}
              onChangeText={(value) => setFieldValues((prev) => ({ ...prev, retell: value }))}
              placeholder={t("retellPrompt")}
              style={styles.textInput}
            />
            <Pressable
              testID="studio-submit-step-button"
              accessibilityRole="button"
              disabled={retell.trim().length < 2}
              onPress={() => onSubmit({ kind: "story", retell: retell.trim() })}
              style={[styles.submitButton, retell.trim().length < 2 && styles.buttonDisabled]}
            >
              <Text style={styles.submitButtonText}>
                {isSubmitted ? t("retellSaved") : t("submitRetell")}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    );
  }

  if (tool === "game") {
    const gameRound = (meta.gameRound ?? {}) as {
      roundNumber?: number;
      totalRounds?: number;
      mechanic?: string;
      goalLabel?: string;
      rules?: string[];
    };
    const roundBadge = gameRound.roundNumber
      ? t("round", { current: gameRound.roundNumber, total: gameRound.totalRounds ?? 1 })
      : t("practiceGame");
    return (
      <View testID="studio-workspace-game" style={styles.workspaceBox}>
        <Text style={styles.themeBadge}>
          {`${roundBadge} · ${t("movesPlayed", { count: gameAttempts })}`}
        </Text>
        {gameRound.goalLabel ? <Text style={styles.subHeading}>{gameRound.goalLabel}</Text> : null}
        {Array.isArray(gameRound.rules) &&
          gameRound.rules.map((rule, idx) => (
            <Text key={`${step.id}-rule-${idx}`} style={styles.chunkItem}>
              • {rule}
            </Text>
          ))}
        <View testID="studio-step-choices" style={styles.choicesList}>
          {choices.map((choice) => {
            const selected = selectedChoiceId === choice.id;
            return (
              <Pressable
                key={choice.id}
                testID={`studio-choice-${choice.id}`}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => onSelectChoice(choice.id)}
                style={[styles.choiceButton, selected && styles.choiceButtonSelected]}
              >
                <Text style={[styles.choiceText, { fontSize: promptFontSize }, selected && styles.choiceTextSelected]}>
                  {choice.emoji ? `${choice.emoji} ` : ""}
                  {choice.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          testID="studio-submit-step-button"
          accessibilityRole="button"
          disabled={!selectedChoiceId}
          onPress={() => {
            if (!selectedChoiceId) return;
            const nextAttempts = gameAttempts + 1;
            setGameAttempts(nextAttempts);
            onSubmit({
              kind: "game",
              choiceId: selectedChoiceId,
              mechanic: gameRound.mechanic ?? "match_pair",
              attemptCount: nextAttempts,
            });
          }}
          style={[styles.submitButton, !selectedChoiceId && styles.buttonDisabled]}
        >
          <Text style={styles.submitButtonText}>{isSubmitted ? t("moveRecorded") : t("playMove")}</Text>
        </Pressable>
      </View>
    );
  }

  if (tool === "order") {
    const moveItem = (index: number, delta: -1 | 1) => {
      const target = index + delta;
      if (target < 0 || target >= orderedItems.length) return;
      setOrderedItems((prev) => {
        const next = [...prev];
        [next[index], next[target]] = [next[target]!, next[index]!];
        return next;
      });
    };
    return (
      <View testID="studio-workspace-order" style={styles.workspaceBox}>
        {orderedItems.map((item, idx) => (
          <View key={`${step.id}-ord-${idx}-${item}`} style={styles.rowItem}>
            <Text style={[styles.choiceText, { flex: 1, fontSize: promptFontSize }]}>
              {idx + 1}. {item}
            </Text>
            <Pressable
              testID={`studio-order-up-${idx}`}
              disabled={idx === 0}
              onPress={() => moveItem(idx, -1)}
              style={[styles.smallBtn, idx === 0 && styles.buttonDisabled]}
            >
              <Text style={styles.smallBtnText}>{t("up")}</Text>
            </Pressable>
            <Pressable
              testID={`studio-order-down-${idx}`}
              disabled={idx === orderedItems.length - 1}
              onPress={() => moveItem(idx, 1)}
              style={[styles.smallBtn, idx === orderedItems.length - 1 && styles.buttonDisabled]}
            >
              <Text style={styles.smallBtnText}>{t("down")}</Text>
            </Pressable>
          </View>
        ))}
        <Pressable
          testID="studio-submit-step-button"
          accessibilityRole="button"
          disabled={orderedItems.length === 0}
          onPress={() => onSubmit({ kind: "order", orderedItems })}
          style={[styles.submitButton, orderedItems.length === 0 && styles.buttonDisabled]}
        >
          <Text style={styles.submitButtonText}>{isSubmitted ? t("orderSubmitted") : t("submitOrder")}</Text>
        </Pressable>
      </View>
    );
  }

  if (tool === "model") {
    return (
      <View testID="studio-workspace-model" style={styles.workspaceBox}>
        {counterLabels.map((label) => (
          <View key={`${step.id}-counter-${label}`} style={styles.rowItem}>
            <Text style={[styles.choiceText, { flex: 1 }]}>{label}</Text>
            <Pressable
              testID={`studio-model-dec-${label}`}
              onPress={() => setCounters((prev) => ({ ...prev, [label]: Math.max(0, (prev[label] ?? 0) - 1) }))}
              style={styles.smallBtn}
            >
              <Text style={styles.smallBtnText}>-</Text>
            </Pressable>
            <Text testID={`studio-model-val-${label}`} style={styles.counterVal}>
              {counters[label] ?? 0}
            </Text>
            <Pressable
              testID={`studio-model-inc-${label}`}
              onPress={() => setCounters((prev) => ({ ...prev, [label]: Math.min(100, (prev[label] ?? 0) + 1) }))}
              style={styles.smallBtn}
            >
              <Text style={styles.smallBtnText}>+</Text>
            </Pressable>
          </View>
        ))}
        <Pressable
          testID="studio-submit-step-button"
          accessibilityRole="button"
          onPress={() => onSubmit({ kind: "model", counters })}
          style={styles.submitButton}
        >
          <Text style={styles.submitButtonText}>{isSubmitted ? t("modelSubmitted") : t("submitModel")}</Text>
        </Pressable>
      </View>
    );
  }

  if (tool === "board") {
    const toggleCell = (cellKey: string) => {
      setBoardCells((prev) => {
        if (prev[cellKey]) {
          const next = { ...prev };
          delete next[cellKey];
          return next;
        }
        return { ...prev, [cellKey]: activePiece };
      });
    };
    return (
      <View testID="studio-workspace-board" style={styles.workspaceBox}>
        <View style={styles.stepPillRow}>
          {boardPieces.map((piece) => (
            <Pressable
              key={piece}
              onPress={() => setActivePiece(piece)}
              style={[styles.stepPill, activePiece === piece && styles.stepPillActive]}
            >
              <Text style={[styles.stepPillText, activePiece === piece && styles.stepPillTextActive]}>{piece}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.boardGrid}>
          {Array.from({ length: 24 }, (_, idx) => {
            const row = Math.floor(idx / 6) + 1;
            const col = (idx % 6) + 1;
            const key = `r${row}c${col}`;
            const placed = boardCells[key];
            return (
              <Pressable
                key={key}
                testID={`studio-board-cell-${key}`}
                onPress={() => toggleCell(key)}
                style={[styles.boardCell, placed && styles.choiceButtonSelected]}
              >
                <Text style={styles.smallBtnText}>{placed ? placed.slice(0, 4) : `${row},${col}`}</Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          testID="studio-submit-step-button"
          accessibilityRole="button"
          disabled={Object.keys(boardCells).length === 0}
          onPress={() => onSubmit({ kind: "board", boardCells })}
          style={[styles.submitButton, Object.keys(boardCells).length === 0 && styles.buttonDisabled]}
        >
          <Text style={styles.submitButtonText}>{isSubmitted ? t("boardSubmitted") : t("submitBoard")}</Text>
        </Pressable>
      </View>
    );
  }

  if (tool === "sketch") {
    const tokens = stringArray(meta.tokens ?? meta.options);
    const description = fieldValues.sketchDescription ?? "";
    const toggleToken = (token: string) => {
      setSelectedTokens((prev) => (prev.includes(token) ? prev.filter((t) => t !== token) : [...prev, token]));
    };
    const canSubmit = selectedTokens.length > 0 || description.trim().length >= 2;
    return (
      <View testID="studio-workspace-sketch" style={styles.workspaceBox}>
        <View style={styles.stepPillRow}>
          {tokens.map((token) => {
            const active = selectedTokens.includes(token);
            return (
              <Pressable
                key={token}
                testID={`studio-sketch-token-${token}`}
                onPress={() => toggleToken(token)}
                style={[styles.stepPill, active && styles.stepPillActive]}
              >
                <Text style={[styles.stepPillText, active && styles.stepPillTextActive]}>{token}</Text>
              </Pressable>
            );
          })}
        </View>
        <TextInput
          testID="studio-sketch-description"
          value={description}
          onChangeText={(value) => setFieldValues((prev) => ({ ...prev, sketchDescription: value }))}
          placeholder={t("sketchPlaceholder")}
          style={styles.textInput}
        />
        <Pressable
          testID="studio-submit-step-button"
          accessibilityRole="button"
          disabled={!canSubmit}
          onPress={() => onSubmit({ kind: "sketch", tokens: selectedTokens, description: description.trim() })}
          style={[styles.submitButton, !canSubmit && styles.buttonDisabled]}
        >
          <Text style={styles.submitButtonText}>{isSubmitted ? t("sketchSubmitted") : t("submitSketch")}</Text>
        </Pressable>
      </View>
    );
  }

  if (tool === "observe") {
    const actions = stringArray(meta.actions ?? meta.options);
    const note = fieldValues.observation ?? "";
    const toggleAction = (action: string) => {
      setSelectedTokens((prev) => (prev.includes(action) ? prev.filter((a) => a !== action) : [...prev, action]));
    };
    const canSubmit = selectedTokens.length > 0 || note.trim().length >= 2;
    return (
      <View testID="studio-workspace-observe" style={styles.workspaceBox}>
        {actions.map((action, idx) => {
          const active = selectedTokens.includes(action);
          return (
            <Pressable
              key={`${step.id}-obs-${idx}`}
              testID={`studio-observe-check-${idx}`}
              onPress={() => toggleAction(action)}
              style={[styles.choiceButton, active && styles.choiceButtonSelected]}
            >
              <Text style={styles.choiceText}>{active ? "[x] " : "[ ] "}{action}</Text>
            </Pressable>
          );
        })}
        <TextInput
          testID="studio-observe-note"
          value={note}
          onChangeText={(value) => setFieldValues((prev) => ({ ...prev, observation: value }))}
          placeholder={t("observePlaceholder")}
          style={styles.textInput}
        />
        <Pressable
          testID="studio-submit-step-button"
          accessibilityRole="button"
          disabled={!canSubmit}
          onPress={() => onSubmit({ kind: "observe", observations: selectedTokens, note: note.trim() })}
          style={[styles.submitButton, !canSubmit && styles.buttonDisabled]}
        >
          <Text style={styles.submitButtonText}>{isSubmitted ? t("observationRecorded") : t("recordObservation")}</Text>
        </Pressable>
      </View>
    );
  }

  if (tool === "instruments") {
    const instrumentName = typeof meta.instrumentRef === "string" ? meta.instrumentRef : t("labInstrument");
    return (
      <View testID="studio-workspace-instruments" style={styles.workspaceBox}>
        <Text style={styles.themeBadge}>{t("instrumentLabel", { name: instrumentName })}</Text>
        <TextInput
          testID="studio-instrument-input"
          value={measurement}
          onChangeText={setMeasurement}
          placeholder={t("measurementPlaceholder")}
          style={styles.textInput}
        />
        <Pressable
          testID="studio-submit-step-button"
          accessibilityRole="button"
          disabled={measurement.trim().length < 1}
          onPress={() => onSubmit({ kind: "instruments", instrumentRef: instrumentName, measurement: measurement.trim() })}
          style={[styles.submitButton, measurement.trim().length < 1 && styles.buttonDisabled]}
        >
          <Text style={styles.submitButtonText}>{isSubmitted ? t("readingRecorded") : t("recordReading")}</Text>
        </Pressable>
      </View>
    );
  }

  if (tool === "compose" || tool === "speak" || choices.length === 0) {
    const allFilled = composeFields.some((label) => (fieldValues[label] ?? "").trim().length >= 2);
    return (
      <View testID="studio-workspace-compose" style={styles.workspaceBox}>
        {composeFields.map((label, idx) => (
          <View key={`${step.id}-field-${idx}`} style={{ gap: 4 }}>
            <Text style={styles.subHeading}>{label}</Text>
            <TextInput
              testID={`studio-compose-input-${idx}`}
              value={fieldValues[label] ?? ""}
              onChangeText={(value) => setFieldValues((prev) => ({ ...prev, [label]: value }))}
              style={styles.textInput}
            />
          </View>
        ))}
        <Pressable
          testID="studio-submit-step-button"
          accessibilityRole="button"
          disabled={!allFilled}
          onPress={() => onSubmit({ kind: tool, fields: fieldValues })}
          style={[styles.submitButton, !allFilled && styles.buttonDisabled]}
        >
          <Text style={styles.submitButtonText}>{isSubmitted ? t("responseSubmitted") : t("submitResponse")}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View testID="studio-workspace-mark" style={styles.workspaceBox}>
      <View testID="studio-step-choices" style={styles.choicesList}>
        {choices.map((choice) => {
          const selected = selectedChoiceId === choice.id;
          return (
            <Pressable
              key={choice.id}
              testID={`studio-choice-${choice.id}`}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => onSelectChoice(choice.id)}
              style={[
                styles.choiceButton,
                theme === "kindergarten" && styles.choiceButtonKindergarten,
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
      <Pressable
        testID="studio-submit-step-button"
        accessibilityRole="button"
        disabled={!selectedChoiceId}
        onPress={() => selectedChoiceId && onSubmit({ kind: tool, choiceId: selectedChoiceId })}
        style={[styles.submitButton, !selectedChoiceId && styles.buttonDisabled]}
      >
        <Text style={styles.submitButtonText}>{isSubmitted ? t("answerSubmitted") : t("submitAnswer")}</Text>
      </Pressable>
    </View>
  );
}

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
  delegateNavigation = false,
  initialStepIndex = 0,
  allowSkip = false,
  onSelectChoice,
  onStepSubmit,
  onSkipStep,
  onStepComplete,
  onComplete,
  onReadAloud,
  onBack,
  onRefused,
}: LearningStudioHostProps) {
  const t = useTranslations("mobile.learningStudio");
  const tDeviceSave = useTranslations("mobileDiscovery.player");
  const validation = React.useMemo(() => validateEnvelopeForRendering(envelope), [envelope]);
  const envelopeId = validation.ok ? validation.envelope.envelopeId : null;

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
  const [submittedSteps, setSubmittedSteps] = React.useState<Record<string, Record<string, unknown>>>({});
  const [skippedSteps, setSkippedSteps] = React.useState<Record<string, string>>({});
  const [skipOpen, setSkipOpen] = React.useState(false);
  const [skipReason, setSkipReason] = React.useState("");
  const waitingForSave = React.useRef(false);
  const [saving, setSaving] = React.useState(false);
  const [saveFailure, setSaveFailure] = React.useState<"step" | "completion" | null>(null);

  React.useEffect(() => {
    setStepIndex(initialStepIndex);
    setSelectedChoices({});
    setSubmittedSteps({});
    setSkippedSteps({});
    setSkipOpen(false);
    setSkipReason("");
    setSaveFailure(null);
  }, [initialStepIndex, envelopeId]);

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

  const isStepResolved = (stepId: string) =>
    Boolean(submittedSteps[stepId] || skippedSteps[stepId]);

  let maxUnlockedIndex = Math.max(0, Math.min(initialStepIndex, sequence.length - 1));
  for (let i = 0; i < sequence.length; i++) {
    if (i <= maxUnlockedIndex && isStepResolved(sequence[i]!.id)) {
      maxUnlockedIndex = Math.min(sequence.length - 1, Math.max(maxUnlockedIndex, i + 1));
    }
  }

  const canAdvance = isStepResolved(activeStep.id) && !saving && saveFailure !== "step";
  const stepAllowsSkip = allowSkip || activeStep.metadata?.allowSkip === true;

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

  const confirmWrite = (
    kind: "step" | "completion",
    write: () => void | Promise<void>,
    onSaved?: () => void,
  ) => {
    if (waitingForSave.current) return;
    setSaveFailure(null);
    const pending = write();
    if (!pending) {
      onSaved?.();
      return;
    }
    waitingForSave.current = true;
    setSaving(true);
    void pending.then(onSaved, () => setSaveFailure(kind)).finally(() => {
      waitingForSave.current = false;
      setSaving(false);
    });
  };

  const handleSubmitStep = (submission: Record<string, unknown>) => {
    confirmWrite("step", () => onStepSubmit?.(activeStep.id, submission), () => {
      setSubmittedSteps((prev) => ({ ...prev, [activeStep.id]: submission }));
      setSkipOpen(false);
    });
  };

  const handleConfirmSkip = () => {
    const cleaned = skipReason.trim();
    if (cleaned.length < 3) return;
    confirmWrite("step", () => onSkipStep?.(activeStep.id, cleaned), () => {
      setSkippedSteps((prev) => ({ ...prev, [activeStep.id]: cleaned }));
      setSkipOpen(false);
      setSkipReason("");
    });
  };

  const handleAdvance = () => {
    if (!canAdvance || waitingForSave.current) return;
    const markComplete = () => {
      onStepComplete?.(activeStep.id, safeIndex);
      setSkipOpen(false);
      setSkipReason("");
    };
    if (safeIndex + 1 < sequence.length) {
      markComplete();
      setStepIndex(safeIndex + 1);
    } else {
      confirmWrite("completion", () => onComplete?.(validEnvelope), markComplete);
    }
  };

  const handleBackStep = () => {
    if (safeIndex > 0) {
      setSkipOpen(false);
      setStepIndex(safeIndex - 1);
    }
  };

  const renderContext: LearningStudioStepRenderContext = {
    envelope: validEnvelope,
    step: activeStep,
    descriptor: activeDescriptor,
    stepIndex: safeIndex,
    totalSteps: sequence.length,
    choices: activeChoices,
    selectedChoiceId: selectedChoices[activeStep.id] ?? null,
    isSubmitted: Boolean(submittedSteps[activeStep.id]),
    submission: submittedSteps[activeStep.id] ?? null,
    onSelectChoice: handleSelectChoice,
    onSubmitStep: handleSubmitStep,
    onReadAloud: restricted ? undefined : directionOnly ? () => read(readText, stepAudioSrc) : read,
  };

  const renderMedia = () =>
    activeStep.media?.length ? (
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
    ) : null;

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
            <EnvelopeButton accessibilityRole="button" accessibilityLabel={t("back")} disabled={saving} onPress={onBack} style={styles.backButton}>
              <Text style={styles.backButtonText}>{t("back")}</Text>
            </EnvelopeButton>
          ) : null}
        </View>
      </View>

      {!delegateNavigation ? (
        <View testID="studio-step-sequence" style={styles.stepPillRow}>
          {sequence.map((item, idx) => {
            const isActive = idx === safeIndex;
            const isReachable = idx <= maxUnlockedIndex && !saving && saveFailure !== "step";
            return (
              <EnvelopeButton
                key={item.id}
                accessibilityLabel={`${idx + 1}. ${item.stage} (${item.kind})`}
                testID={`studio-step-pill-${item.id}`}
                accessibilityRole="button"
                accessibilityState={{ selected: isActive, disabled: !isReachable }}
                disabled={!isReachable}
                onPress={() => {
                  if (isReachable) setStepIndex(idx);
                }}
                style={[
                  styles.stepPill,
                  isActive && styles.stepPillActive,
                  !isReachable && styles.buttonDisabled,
                ]}
              >
                <Text style={[styles.stepPillText, isActive && styles.stepPillTextActive]}>
                  {idx + 1}. {item.stage} ({item.kind})
                </Text>
              </EnvelopeButton>
            );
          })}
        </View>
      ) : null}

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
            {profile.visualsFirst ? renderMedia() : null}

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

            {!profile.visualsFirst ? renderMedia() : null}

            {profile.chunking && stepChunks.length > 0 ? (
              <View testID="studio-step-chunks" style={styles.chunksBox}>
                {stepChunks.map((chunk, idx) => (
                  <Text key={`${activeStep.id}-chunk-${idx}`} style={styles.chunkItem}>
                    • {chunk}
                  </Text>
                ))}
              </View>
            ) : null}

            <DefaultNativeWorkspace
              key={JSON.stringify([validEnvelope.envelopeId, activeStep.id])}
              step={activeStep}
              theme={validEnvelope.theme}
              choices={activeChoices}
              selectedChoiceId={selectedChoices[activeStep.id] ?? null}
              promptFontSize={promptFontSize}
              isSubmitted={Boolean(submittedSteps[activeStep.id])}
              onSelectChoice={handleSelectChoice}
              onSubmit={handleSubmitStep}
            />

            {skippedSteps[activeStep.id] ? (
              <Text testID="studio-step-skipped-banner" style={styles.extraWaitText}>
                {t("skippedStep", { reason: skippedSteps[activeStep.id] })}
              </Text>
            ) : null}

            {stepAllowsSkip && !canAdvance ? (
              <View style={styles.workspaceBox}>
                {!skipOpen ? (
                  <EnvelopeButton
                    accessibilityLabel={t("skipStep")}
                    testID="studio-skip-step-button"
                    accessibilityRole="button"
                    onPress={() => setSkipOpen(true)}
                  >
                    <Text style={styles.skipLink}>{t("skipStep")}</Text>
                  </EnvelopeButton>
                ) : (
                  <View style={styles.workspaceBox}>
                    <TextInput
                      testID="studio-skip-reason-input"
                      value={skipReason}
                      onChangeText={setSkipReason}
                      placeholder={t("skipReason")}
                      style={styles.textInput}
                    />
                    <EnvelopeButton
                      accessibilityLabel={t("recordSkip")}
                      testID="studio-confirm-skip-button"
                      accessibilityRole="button"
                      disabled={skipReason.trim().length < 3}
                      onPress={handleConfirmSkip}
                      style={[styles.secondaryButton, skipReason.trim().length < 3 && styles.buttonDisabled]}
                    >
                      <Text style={styles.secondaryButtonText}>{t("recordSkip")}</Text>
                    </EnvelopeButton>
                  </View>
                )}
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

      {saving ? <Text accessibilityLiveRegion="polite">{tDeviceSave("saving")}</Text> : null}
      {saveFailure ? (
        <Text testID="studio-device-save-failure" accessibilityRole="alert" style={styles.refusedReason}>
          {tDeviceSave("saveNotConfirmed")}
        </Text>
      ) : null}

      {!delegateNavigation ? (
        <View style={styles.footerRow}>
          <EnvelopeButton
            accessibilityRole="button"
            accessibilityLabel={t("previous")}
            disabled={safeIndex === 0 || saving || saveFailure === "step"}
            onPress={handleBackStep}
            style={[styles.secondaryButton, safeIndex === 0 && styles.buttonDisabled]}
          >
            <Text style={styles.secondaryButtonText}>{t("previous")}</Text>
          </EnvelopeButton>
          <EnvelopeButton
            accessibilityLabel={safeIndex + 1 < sequence.length ? t("nextStep") : t("finishLesson")}
            testID="studio-next-step-button"
            accessibilityRole="button"
            accessibilityState={{ disabled: !canAdvance }}
            disabled={!canAdvance}
            onPress={handleAdvance}
            style={[
              styles.primaryButton,
              { backgroundColor: themeConfig.accentBg },
              !canAdvance && styles.buttonDisabled,
            ]}
          >
            <Text style={styles.primaryButtonText}>
              {safeIndex + 1 < sequence.length ? t("nextStep") : t("finishLesson")}
            </Text>
          </EnvelopeButton>
        </View>
      ) : null}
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
  subHeading: { fontSize: 15, fontWeight: "700", color: C.slateInk },
  readAloudButton: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: C.slateSurface, borderWidth: 1, borderColor: C.slateBorderStrong },
  readAloudButtonText: { fontSize: 12, fontWeight: "600", color: C.slateInk },
  mediaBox: { padding: 10, borderRadius: 10, backgroundColor: C.slateSurface, borderWidth: 1, borderColor: C.slateBorder, gap: 6 },
  mediaCaption: { fontSize: 13, color: C.slateInkMid },
  chunksBox: { gap: 4 },
  chunkItem: { fontSize: 14, color: C.slateInk2 },
  workspaceBox: { gap: 10 },
  choicesList: { gap: 10 },
  choiceButton: { padding: 14, borderRadius: 12, borderWidth: 1, borderColor: C.slateBorderStrong, backgroundColor: C.white },
  choiceButtonKindergarten: { paddingVertical: 18, borderRadius: 18 },
  choiceButtonSelected: { borderColor: C.primary, backgroundColor: C.primaryWash },
  choiceText: { fontWeight: "500", color: C.slateInk },
  choiceTextSelected: { color: C.primaryDark, fontWeight: "700" },
  rowItem: { flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: C.slateBorder },
  smallBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: C.slateBorderStrong, backgroundColor: C.slateSurface },
  smallBtnText: { fontSize: 12, fontWeight: "600", color: C.slateInk },
  counterVal: { minWidth: 28, textAlign: "center", fontWeight: "700", color: C.slateInk },
  boardGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  boardCell: { width: "15%", minHeight: 36, alignItems: "center", justifyContent: "center", borderRadius: 8, borderWidth: 1, borderColor: C.slateBorderStrong, backgroundColor: C.slateSurface },
  textInput: { minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: C.slateBorderStrong, backgroundColor: C.slateSurface, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14, color: C.slateInk },
  submitButton: { alignSelf: "flex-start", paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, backgroundColor: C.primary },
  submitButtonText: { fontSize: 14, fontWeight: "700", color: C.white },
  skipLink: { fontSize: 12, fontWeight: "600", color: C.slateInkMid, textDecorationLine: "underline" },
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
