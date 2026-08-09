/**
 * AIVO Pad live rail — the tablet-only right column from the design
 * ("Adaptive Lesson Shell - Pad", the `position: sticky` rail beside the
 * stage). Three cards, in the design's order:
 *
 *   1. TODAY'S PLAN — the six lesson stages with their per-stage plan copy.
 *      Stage identity/order comes from the CANONICAL `ALL_TUTORS_STAGE_PLAN`
 *      (@aivo/content-pack/lessons), the same content-pack constant the web
 *      rail documents as its source; the learner-facing label/plan strings
 *      come from the shared `learner.lesson.stages.*` / `stagePlan.*` catalog
 *      so the rail speaks all ten languages (the pack constant carries the
 *      English design copy only — rendering it raw would ship English into
 *      every locale).
 *   2. KEY WORDS — TAP TO HEAR — the step's vocab plus the scene's speech
 *      target and the lesson title, capped at four (design `keyWords`), each
 *      chip speaking its word on tap.
 *   3. MADE FOR YOU 🧠 — the brain line from the session's render profile,
 *      tinted with the tutor's own accents. Rendered only when the Brain
 *      actually returned one — never an invented rationale.
 *
 * The AAC quick-words card sits between (2) and (3) in the design; the caller
 * passes it through `aacSlot` so this component stays a pure surface and the
 * speech/telemetry for AAC keeps living in TutorStage.
 *
 * React Native has no `position: sticky`, and the lesson surface scrolls
 * inside the app chrome's ScrollView — so the rail scrolls with the column
 * rather than pinning. Everything else (content, order, tint, "· here") is
 * the design's.
 */
import * as React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ALL_TUTORS_STAGE_PLAN } from "@aivo/content-pack/lessons";
import type { Lesson, RenderProfile, Step, TutorShellIdentity } from "@aivo/lesson-shell";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { speak } from "@mobile/speak";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { useTranslations } from "@mobile/i18n";

export interface LessonLiveRailProps {
  step: Step;
  lesson: Lesson;
  tutor: TutorShellIdentity;
  renderProfile: RenderProfile | null;
  /** Index into the six-stage roadmap (session.stageIndex). */
  stageIndex: number;
  /** AAC quick-words card — placed where the design puts it. */
  aacSlot?: React.ReactNode;
}

export function LessonLiveRail({ step, lesson, tutor, renderProfile, stageIndex, aacSlot }: LessonLiveRailProps) {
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
      {/* 1 — Today's plan */}
      <View style={r.card}>
        <Text style={r.eyebrow}>{t("todaysPlan")}</Text>
        {ALL_TUTORS_STAGE_PLAN.map((entry, i) => {
          const here = i === stageIndex;
          return (
            <View key={entry.key} style={[r.planRow, here && { backgroundColor: tutor.tint }]}>
              <Text style={[r.planLabel, here && { color: tutor.color }]}>{t(`stages.${entry.key}`)}</Text>
              <Text style={r.planCopy} numberOfLines={2}>
                {t(`stagePlan.${entry.key}`)}
                {here ? ` ${t("planHere")}` : ""}
              </Text>
            </View>
          );
        })}
      </View>

      {/* 2 — Key words, tap to hear */}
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

      {/* 3 — AAC quick words (design order: between key words and the brain line) */}
      {aacSlot}

      {/* 4 — Made for you 🧠 (only when the Brain returned a real line) */}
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
  card: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.divider, borderRadius: RADIUS.banner, paddingHorizontal: 16, paddingVertical: 14, ...shadow(2) },
  eyebrow: { fontSize: 11, fontWeight: "800", letterSpacing: 0.9, textTransform: "uppercase", color: C.primary, marginBottom: 9 },
  planRow: { borderRadius: 9, paddingHorizontal: 8, paddingVertical: 5, marginBottom: 3 },
  planLabel: { fontSize: 12, fontWeight: "800", color: C.ink },
  planCopy: { fontSize: 11, fontWeight: "600", color: C.muted, lineHeight: 15, marginTop: 1 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  wordChip: { borderWidth: 1, borderRadius: RADIUS.pill, paddingHorizontal: 16, minHeight: 46, alignItems: "center", justifyContent: "center" },
  wordChipText: { fontSize: 14, fontWeight: "800" },
  brainLine: { fontSize: 12.5, fontWeight: "600", color: C.ink2, lineHeight: 19, fontFamily: FONT.body },
});
