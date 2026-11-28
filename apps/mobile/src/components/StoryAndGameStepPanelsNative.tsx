import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { AnswerRequest, ClientStep as Step, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { useTranslations } from "@mobile/i18n";
import { Text, TextInput } from "./ApprovedType";
import { C, RADIUS } from "@mobile/theme";

export interface StoryStepPanelNativeProps {
  step: Step;
  tutor: TutorShellIdentity;
  largeText: boolean;
  reducedChoices: boolean;
  awaitingNext: boolean;
  pickMode: AnswerRequest["inputMode"];
  onAnswer: (
    response: Record<string, unknown>,
    inputMode: AnswerRequest["inputMode"],
  ) => void;
  onReadAloud?: (text: string) => void;
}

/**
 * LS1.3 — Real `story` step renderer (mobile React Native):
 * Mirrors web `StoryStepPanel` 1:1 — narrative episode beat (narrator, title,
 * paragraphs, visual fraction bars) paired with embedded decision choices or a
 * learner retell submission.
 */
export function StoryStepPanelNative({
  step,
  largeText,
  reducedChoices,
  awaitingNext,
  pickMode,
  onAnswer,
  onReadAloud,
}: StoryStepPanelNativeProps) {
  const t = useTranslations("mobile.learningStudio");
  const [retellText, setRetellText] = React.useState("");
  const [submitted, setSubmitted] = React.useState(false);

  React.useEffect(() => {
    setRetellText("");
    setSubmitted(false);
  }, [step.id]);

  const beat = step.storyBeat;
  const title = beat?.episodeTitle ?? step.title ?? "Story Scene";
  const paragraphs = beat?.paragraphs?.length
    ? beat.paragraphs
    : step.prompt
      ? [step.prompt]
      : [];
  const allChoices = step.choices ?? [];
  const visibleChoiceIndices =
    reducedChoices && Array.isArray(step.reduced) && step.reduced.length > 0
      ? step.reduced.filter((idx) => idx >= 0 && idx < allChoices.length)
      : allChoices.map((_, idx) => idx);
  const hasChoices = visibleChoiceIndices.length > 0;
  const fullNarration = [title, ...paragraphs, beat?.choicePrompt ?? ""].filter(Boolean).join(" ");
  const bodyFontSize = largeText ? 20 : 16;

  function handleRetellSubmit() {
    const cleaned = retellText.trim();
    if (cleaned.length < 2 || awaitingNext || submitted) return;
    setSubmitted(true);
    onAnswer({ acknowledged: true, text: cleaned, storyRetell: cleaned }, "type");
  }

  return (
    <View testID="lesson-story-panel" style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          {beat?.narrator ? <Text style={styles.badge}>{beat.narrator}</Text> : null}
          <Text style={[styles.title, largeText && styles.titleLarge]}>{title}</Text>
        </View>
        {onReadAloud && fullNarration ? (
          <Pressable
            testID="story-read-aloud"
            accessibilityRole="button"
            onPress={() => onReadAloud(fullNarration)}
            style={styles.readAloudBtn}
          >
            <Text style={styles.readAloudText}>{t("readAloud")}</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.paragraphStack}>
        {paragraphs.map((p, idx) => (
          <Text
            key={`${step.id}-p-${idx}`}
            style={[styles.paragraph, { fontSize: bodyFontSize, lineHeight: bodyFontSize * 1.45 }]}
          >
            {p}
          </Text>
        ))}
      </View>

      {step.visual?.type === "bars" && Array.isArray(step.visual.bars) ? (
        <View testID="story-visual-bars" style={styles.visualBox}>
          {step.visual.bars.map((bar, idx) => (
            <View key={`${step.id}-bar-${idx}`} style={styles.barRow}>
              <Text style={styles.barLabel}>{bar.label}</Text>
              <Text style={styles.barFraction}>
                {bar.fill}/{bar.den}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {beat?.choicePrompt ? <Text style={styles.choicePrompt}>{beat.choicePrompt}</Text> : null}

      {hasChoices ? (
        <View testID="story-choices-list" style={styles.choicesList}>
          {visibleChoiceIndices.map((choiceIdx) => {
            const choice = allChoices[choiceIdx]!;
            return (
              <Pressable
                key={`${step.id}-choice-${choiceIdx}`}
                testID={`story-choice-${choiceIdx}`}
                accessibilityRole="button"
                disabled={awaitingNext}
                onPress={() => onAnswer({ choiceIndex: choiceIdx }, pickMode)}
                style={[styles.choiceBtn, awaitingNext && styles.disabled]}
              >
                <Text style={[styles.choiceText, { fontSize: bodyFontSize }]}>
                  {choice.e ? `${choice.e} ` : ""}
                  {choice.t ?? ""}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={styles.retellBox}>
          <Text style={styles.retellLabel}>
            {t("storyRetellQuestion")}
          </Text>
          <TextInput
            testID="story-retell-input"
            value={retellText}
            onChangeText={setRetellText}
            editable={!awaitingNext && !submitted}
            multiline
            placeholder={t("storyRetellPlaceholder")}
            style={styles.retellInput}
          />
          <Pressable
            testID="story-retell-submit"
            accessibilityRole="button"
            disabled={awaitingNext || submitted || retellText.trim().length < 2}
            onPress={handleRetellSubmit}
            style={[
              styles.primaryBtn,
              (awaitingNext || submitted || retellText.trim().length < 2) && styles.disabled,
            ]}
          >
            <Text style={styles.primaryBtnText}>
              {submitted ? t("saved") : t("shareMyRetell")}
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

export interface GameStepPanelNativeProps {
  step: Step;
  tutor: TutorShellIdentity;
  largeText: boolean;
  reducedChoices: boolean;
  awaitingNext: boolean;
  pickMode: AnswerRequest["inputMode"];
  onAnswer: (
    response: Record<string, unknown>,
    inputMode: AnswerRequest["inputMode"],
  ) => void;
}

/**
 * LS1.3 — Real `game` step renderer (mobile React Native):
 * Mirrors web `GameStepPanel` 1:1 — rule-based, timer-free practice loop with
 * scored moves, round progress, rules list, moves counter, and move submission.
 */
export function GameStepPanelNative({
  step,
  largeText,
  reducedChoices,
  awaitingNext,
  pickMode,
  onAnswer,
}: GameStepPanelNativeProps) {
  const t = useTranslations("mobile.learningStudio");
  const [selectedIndex, setSelectedIndex] = React.useState<number | null>(null);
  const [movesAttempted, setMovesAttempted] = React.useState(0);

  React.useEffect(() => {
    setSelectedIndex(null);
    setMovesAttempted(0);
  }, [step.id]);

  const round = step.gameRound;
  const allChoices = step.choices ?? [];
  const visibleIndices =
    reducedChoices && Array.isArray(step.reduced) && step.reduced.length > 0
      ? step.reduced.filter((idx) => idx >= 0 && idx < allChoices.length)
      : allChoices.map((_, idx) => idx);
  const bodyFontSize = largeText ? 20 : 16;

  function handleMoveSubmit() {
    if (selectedIndex === null || awaitingNext) return;
    const nextAttempts = movesAttempted + 1;
    setMovesAttempted(nextAttempts);
    onAnswer(
      {
        choiceIndex: selectedIndex,
        gameMove: {
          mechanic: round?.mechanic ?? "match_pair",
          roundNumber: round?.roundNumber ?? 1,
          totalRounds: round?.totalRounds ?? 1,
          attemptCount: nextAttempts,
        },
      },
      pickMode,
    );
  }

  return (
    <View testID="lesson-game-panel" style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text style={styles.badge}>
            {round ? t("round", { current: round.roundNumber, total: round.totalRounds }) : t("gameRound")}
          </Text>
          <Text style={[styles.title, largeText && styles.titleLarge]}>
            {round?.goalLabel ?? step.title ?? t("practiceChallenge")}
          </Text>
        </View>
        <View testID="game-moves-counter" style={styles.counterPill}>
          <Text style={styles.counterText}>
            {round?.scoreTarget
              ? t("movesTriedWithTarget", { count: movesAttempted, target: round.scoreTarget })
              : t("movesTried", { count: movesAttempted })}
          </Text>
        </View>
      </View>

      {round?.rules?.length ? (
        <View testID="game-rules-list" style={styles.rulesList}>
          {round.rules.map((rule, idx) => (
            <Text key={`${step.id}-rule-${idx}`} style={styles.ruleItem}>
              • {rule}
            </Text>
          ))}
        </View>
      ) : null}

      <View testID="game-move-options" style={styles.choicesList}>
        {visibleIndices.map((idx) => {
          const choice = allChoices[idx]!;
          const selected = selectedIndex === idx;
          return (
            <Pressable
              key={`${step.id}-move-${idx}`}
              testID={`game-move-option-${idx}`}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              disabled={awaitingNext}
              onPress={() => setSelectedIndex(idx)}
              style={[
                styles.choiceBtn,
                selected && styles.choiceBtnSelected,
                awaitingNext && styles.disabled,
              ]}
            >
              <Text
                style={[
                  styles.choiceText,
                  { fontSize: bodyFontSize },
                  selected && styles.choiceTextSelected,
                ]}
              >
                {choice.e ? `${choice.e} ` : ""}
                {choice.t ?? ""}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable
        testID="game-move-submit"
        accessibilityRole="button"
        disabled={awaitingNext || selectedIndex === null}
        onPress={handleMoveSubmit}
        style={[
          styles.primaryBtn,
          (awaitingNext || selectedIndex === null) && styles.disabled,
        ]}
      >
        <Text style={styles.primaryBtnText}>{t("playMove")}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: C.white,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.slateBorder,
    padding: 16,
    gap: 12,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 10,
  },
  headerText: {
    flex: 1,
    gap: 4,
  },
  badge: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    color: C.slateInk2,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    color: C.slateInk,
  },
  titleLarge: {
    fontSize: 22,
  },
  readAloudBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: C.slateBorderStrong,
    backgroundColor: C.slateSurface,
  },
  readAloudText: {
    fontSize: 12,
    fontWeight: "600",
    color: C.slateInk,
  },
  paragraphStack: {
    gap: 8,
  },
  paragraph: {
    color: C.slateInk,
  },
  visualBox: {
    padding: 10,
    borderRadius: 10,
    backgroundColor: C.slateSurface,
    gap: 6,
  },
  barRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  barLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: C.slateInk,
  },
  barFraction: {
    fontSize: 13,
    fontWeight: "700",
    color: C.primary,
  },
  choicePrompt: {
    fontSize: 15,
    fontWeight: "600",
    color: C.slateInk,
  },
  choicesList: {
    gap: 8,
  },
  choiceBtn: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.slateBorderStrong,
    backgroundColor: C.white,
  },
  choiceBtnSelected: {
    borderColor: C.primary,
    backgroundColor: C.primaryWash,
  },
  choiceText: {
    fontWeight: "500",
    color: C.slateInk,
  },
  choiceTextSelected: {
    fontWeight: "700",
    color: C.primaryDark,
  },
  retellBox: {
    gap: 8,
  },
  retellLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: C.slateInk,
  },
  retellInput: {
    minHeight: 72,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.slateBorderStrong,
    backgroundColor: C.slateSurface,
    padding: 10,
    fontSize: 14,
    color: C.slateInk,
  },
  counterPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.slateBorder,
    backgroundColor: C.slateSurface,
  },
  counterText: {
    fontSize: 12,
    fontWeight: "700",
    color: C.slateInk,
  },
  rulesList: {
    gap: 4,
  },
  ruleItem: {
    fontSize: 13,
    color: C.slateInk2,
  },
  primaryBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: C.primary,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: C.white,
  },
  disabled: {
    opacity: 0.45,
  },
});
