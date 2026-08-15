import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import { getAdaptationExplanation, type AdaptationExplanation } from "@/lib/api/explanations";
import { useTranslations } from "@mobile/i18n";
import { isPreSymbolic, pickWhyLessonSentence } from "@mobile/lib/whyLessonChip";

/**
 * "Why this lesson?" — the learner-safe transparency chip on the mobile
 * lesson surface (mobile twin of apps/web/src/components/learner/lesson-shell/
 * WhyLessonChip.tsx; sentence/gating logic in src/lib/whyLessonChip.ts).
 *
 * Reads the run's REAL persisted provenance (learning-svc session read) and,
 * when the session recorded an adaptation decision, leads with the contract's
 * learnerSafeExplanation — the decision-level "why", with the provenance
 * sentence as the second line / fallback. Absence of a decision row renders
 * the provenance-only chip; absence of the session read renders NOTHING —
 * an honest fallback, never a guess. Hidden entirely for Pre-Symbolic
 * functioning, exactly as on web.
 */
export function WhyLessonChip({ sessionId, learnerId }: { sessionId: string; learnerId: string }) {
  const t = useTranslations("learner.whyLesson");
  const [open, setOpen] = React.useState(false);
  const [explanation, setExplanation] = React.useState<AdaptationExplanation | null>(null);
  const [session, setSession] = React.useState<{
    functioningLevel?: string | null;
    curriculumSource?: string | null;
    curriculumProvenance?: Record<string, unknown> | null;
  } | null>(null);
  const [loaded, setLoaded] = React.useState(false);

  React.useEffect(() => {
    let alive = true;
    setLoaded(false);
    setSession(null);
    setExplanation(null);
    void api.getLessonStageSession(sessionId).then((r) => {
      if (!alive) return;
      if (r.status === "success" && r.data) setSession(r.data);
      setLoaded(true);
    });
    void getAdaptationExplanation(learnerId, sessionId).then((r) => {
      if (!alive) return;
      if (r.status === "success" && r.data) setExplanation(r.data);
    });
    return () => {
      alive = false;
    };
  }, [sessionId, learnerId]);

  // Wait for the real read; a chip that answered before knowing would guess.
  if (!loaded || !session) return null;
  // Pre-Symbolic learners never see the chip.
  if (isPreSymbolic(session.functioningLevel)) return null;

  const sentence = pickWhyLessonSentence(session);
  const text =
    sentence.kind === "classPlan"
      ? t("classPlan", { unit: sentence.unit })
      : sentence.kind === "standards"
        ? t("standards", { grade: sentence.grade })
        : t("fallback");

  return (
    <View style={st.wrap}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={st.chip}
      >
        <Text style={st.chipText}>{t("chip")}</Text>
      </Pressable>
      {open ? (
        <View style={st.note} accessibilityRole="text">
          {explanation ? (
            <>
              <Text style={st.noteText}>{explanation.learnerSafeExplanation}</Text>
              <Text style={st.noteSub}>{text}</Text>
            </>
          ) : (
            <Text style={st.noteText}>{text}</Text>
          )}
        </View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { gap: 6 },
  chip: {
    alignSelf: "flex-start",
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: C.successBorder,
    backgroundColor: C.tealWash,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipText: { fontFamily: FONT.adultBold, fontSize: 12, color: C.teal },
  note: { backgroundColor: C.slateInkDeep, borderRadius: RADIUS.lg, padding: 12, gap: 6 },
  noteText: { fontFamily: FONT.adultBold, fontSize: 13, color: "#fff", lineHeight: 19 },
  noteSub: { fontFamily: FONT.adult, fontSize: 12, color: C.tealWash, lineHeight: 17 },
});
