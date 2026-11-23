/**
 * AIVO Pad live rail — the tablet-only right column beside the stage.
 * Since the W2 recomposition (w2-spec §4.3) the six-stage roadmap lives in
 * the shared "My lesson" stage rail (lessonShellW2 StageRoadmap, driven by
 * lessonShellPresentation.stageUi), so this rail no longer duplicates it.
 * What remains, in order:
 *
 *   1. KEY WORDS — TAP TO HEAR — the step's vocab plus the scene's speech
 *      target and the lesson title, capped at four (design `keyWords`), each
 *      chip speaking its word on tap.
 *   2. AAC quick-words card (via `aacSlot`, so speech/telemetry stay in
 *      TutorStage) — shown per the shared contract's showAacStrip.
 *   3. MADE FOR YOU 🧠 — the brain line from the session's render profile,
 *      tinted with the tutor's own accents. Rendered only when the Brain
 *      actually returned one — never an invented rationale.
 *
 * React Native has no `position: sticky`, and the lesson surface scrolls
 * inside the app chrome's ScrollView — so the rail scrolls with the column
 * rather than pinning.
 */
import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./ApprovedType";
// C03: the rail reads the WIRE lesson/step (vocab, scene speech word,
// title) — the client shapes carry everything it needs and no key.
import type { ClientLesson as Lesson, RenderProfile, ClientStep as Step, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { speak } from "@mobile/speak";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { useTranslations } from "@mobile/i18n";

export interface LessonLiveRailProps {
  step: Step;
  lesson: Lesson;
  tutor: TutorShellIdentity;
  renderProfile: RenderProfile | null;
  /** AAC quick-words card — placed where the design puts it. */
  aacSlot?: React.ReactNode;
}

export function LessonLiveRail({ step, lesson, tutor, renderProfile, aacSlot }: LessonLiveRailProps) {
  const t = useTranslations("learner.lesson");

  // Design `keyWords`: vocab → the speak-scene's target word → the lesson
  // title, de-duplicated and capped at four chips.
  const keyWords = React.useMemo(() => {
    const words = [...(step.vocab ?? [])];
    if (step.scene?.speech?.word) words.push(step.scene.speech.word);
    if (lesson.title) words.push(lesson.title);
    return Array.from(new Set(words.filter(Boolean))).slice(0, 4);
  }, [step.vocab, step.scene, lesson.title]);

  const brainLine = renderProfile?.brainLine ?? null;

  return (
    <View style={r.rail}>
      {/* 1 — Key words, tap to hear */}
      {keyWords.length > 0 ? (
        <View style={r.card}>
          <Text style={r.eyebrow}>{t("keyWordsTapToHear")}</Text>
          <View style={r.chipRow}>
            {keyWords.map((word) => (
              <ScanTarget
                key={word}
                onActivate={() => speak(word)}
                label={t("a11y.keyWordSpeak", { word })}
                radius={999}
              >
                <Pressable
                  onPress={() => speak(word)}
                  accessibilityRole="button"
                  accessibilityLabel={t("a11y.keyWordSpeak", { word })}
                  style={[r.wordChip, { backgroundColor: tutor.tint, borderColor: tutor.border }]}
                >
                  <Text style={[r.wordChipText, { color: tutor.color }]}>🔊 {word}</Text>
                </Pressable>
              </ScanTarget>
            ))}
          </View>
        </View>
      ) : null}

      {/* 2 — AAC quick words (design order: between key words and the brain line) */}
      {aacSlot}

      {/* 3 — Made for you 🧠 (only when the Brain returned a real line) */}
      {brainLine ? (
        <View style={[r.card, { backgroundColor: tutor.tint, borderColor: tutor.border }]}>
          <Text style={[r.eyebrow, { color: tutor.color }]}>{t("madeForYouTitle")} 🧠</Text>
          <Text style={r.brainLine}>{brainLine}</Text>
        </View>
      ) : null}
    </View>
  );
}

const r = StyleSheet.create({
  rail: { gap: 12 },
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.divider, borderRadius: RADIUS.banner, paddingHorizontal: 16, paddingVertical: 14, ...shadow(2) },
  eyebrow: { fontSize: 11, fontWeight: "800", letterSpacing: 0.9, textTransform: "uppercase", color: C.primary, marginBottom: 9 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  wordChip: { borderWidth: 1, borderRadius: RADIUS.pill, paddingHorizontal: 16, minHeight: 46, alignItems: "center", justifyContent: "center" },
  wordChipText: { fontSize: 14, fontWeight: "800" },
  brainLine: { fontSize: 12.5, fontWeight: "600", color: C.ink2, lineHeight: 19, fontFamily: FONT.body },
});
