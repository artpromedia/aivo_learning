import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import { getAdaptationExplanation, type AdaptationExplanation } from "@/lib/api/explanations";
import { useTranslations } from "@mobile/i18n";
import { isPreSymbolic, pickWhyLessonSentence, type ObjectiveRole } from "@mobile/lib/whyLessonChip";

/**
 * Structural mirror of @aivo/aivo-intelligence-contracts WhyLessonDescriptor
 * (mobile cannot resolve the package without a babel alias; the server is
 * the single producer, so the type is read-only here). Present on the
 * session read ONLY when the whyLessonPanel flag is on server-side — the
 * flag decision lives in learning-svc, one truth for web and mobile.
 */
interface WhyLessonDescriptorMirror {
  goal: { unitTitle: string | null; objectiveText: string | null; classLabel: string | null; gradeBand: string | null };
  adaptations: Array<{ kind: string; learnerSafeLabel: string }>;
  goalUnchanged: true;
  assignmentContext?: { title: string; dueAt: string | null; provider: string; alternateUrl: string | null };
  holidayContext?: { planDay: number; planLength: number; breakName: string; approvedByParent: true };
  source: string;
  /** §H server-chosen wording context (closed vocabulary; optional). */
  contextKind?:
    | "in_school"
    | "homeschool"
    | "hybrid_school_subject"
    | "hybrid_home_subject"
    | "independent";
  checkedAt?: string;
  degraded?: { reason: string; askPath: "teacher" | "parent" | "none" };
}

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
export function WhyLessonChip({
  sessionId,
  learnerId,
  objectiveRole,
}: {
  sessionId: string;
  learnerId: string;
  /** FX07: the served goal's objective role; absent = no class claim. */
  objectiveRole?: ObjectiveRole;
}) {
  const t = useTranslations("learner.whyLesson");
  const [open, setOpen] = React.useState(false);
  const [explanation, setExplanation] = React.useState<AdaptationExplanation | null>(null);
  const [session, setSession] = React.useState<{
    functioningLevel?: string | null;
    curriculumSource?: string | null;
    curriculumProvenance?: Record<string, unknown> | null;
    whyLesson?: WhyLessonDescriptorMirror | null;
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

  const sentence = pickWhyLessonSentence(session, objectiveRole);
  const text =
    sentence.kind === "classTarget"
      ? t("classTarget", { unit: sentence.unit })
      : sentence.kind === "classBridge"
        ? t("classBridge", { unit: sentence.unit })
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
        session.whyLesson ? (
          <WhyLessonSheet descriptor={session.whyLesson} explanation={explanation} fallbackText={text} />
        ) : (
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
        )
      ) : null}
    </View>
  );
}

/**
 * The "Same goal, different path" sheet (syllabus-sync S1 mobile twin):
 * renders the server-assembled descriptor VERBATIM — goal card, literal
 * same-goal seam (only alongside a real goal claim), adaptation rows,
 * holiday/assignment context, honest degraded copy, learner provenance.
 */
function WhyLessonSheet({
  descriptor,
  explanation,
  fallbackText,
}: {
  descriptor: WhyLessonDescriptorMirror;
  explanation: AdaptationExplanation | null;
  fallbackText: string;
}) {
  const t = useTranslations("learner.whyLesson");
  const degraded = descriptor.degraded ?? null;
  const showGoal = !degraded && (descriptor.goal.unitTitle || descriptor.goal.objectiveText);
  return (
    <View style={st.sheet} accessibilityRole="text">
      {showGoal ? (
        <View style={st.goalCard}>
          <Text style={st.goalEyebrow}>
            {/* §H: first line adapts to the server-chosen context kind. */}
            {descriptor.contextKind ? t(`contextHeading.${descriptor.contextKind}`) : t("goalHeading")}
          </Text>
          {descriptor.goal.unitTitle ? <Text style={st.goalTitle}>{descriptor.goal.unitTitle}</Text> : null}
          {descriptor.goal.objectiveText ? <Text style={st.goalBody}>{descriptor.goal.objectiveText}</Text> : null}
          {descriptor.goal.classLabel ? <Text style={st.goalClass}>{descriptor.goal.classLabel}</Text> : null}
        </View>
      ) : degraded ? (
        <View style={st.degradedCard}>
          <Text style={st.degradedTitle}>{t("degraded.generic.title")}</Text>
          <Text style={st.degradedBody}>{t("degraded.generic.body")}</Text>
          {degraded.askPath !== "none" ? (
            <Text style={st.degradedAsk}>{degraded.askPath === "teacher" ? t("askTeacher") : t("askParent")}</Text>
          ) : null}
        </View>
      ) : null}
      {showGoal ? <Text style={st.seam}>{t("goalUnchanged")}</Text> : null}
      {explanation?.learnerSafeExplanation ? (
        <Text style={st.explain}>{explanation.learnerSafeExplanation}</Text>
      ) : null}
      {descriptor.adaptations.length > 0 ? (
        <View style={st.pathCard}>
          <Text style={st.pathEyebrow}>{t("pathHeading")}</Text>
          {descriptor.adaptations.map((a, i) => (
            <Text key={`${a.kind}-${i}`} style={st.pathRow}>
              • {a.learnerSafeLabel}
            </Text>
          ))}
        </View>
      ) : null}
      {descriptor.holidayContext ? (
        <View style={st.holidayCard}>
          <Text style={st.holidayTitle}>
            {t("holiday.title", {
              breakName: descriptor.holidayContext.breakName,
              day: descriptor.holidayContext.planDay,
              length: descriptor.holidayContext.planLength,
            })}
          </Text>
          <Text style={st.holidaySub}>{t("holiday.approved")}</Text>
        </View>
      ) : null}
      {!showGoal && !degraded ? <Text style={st.explain}>{fallbackText}</Text> : null}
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
  sheet: { gap: 8 },
  goalCard: { backgroundColor: C.assistantWash, borderWidth: 1, borderColor: C.primaryBorderLight, borderRadius: RADIUS.lg, padding: 12, gap: 3 },
  goalEyebrow: { fontFamily: FONT.adultBold, fontSize: 10.5, color: C.primary, textTransform: "uppercase", letterSpacing: 0.4 },
  goalTitle: { fontFamily: FONT.adultBold, fontSize: 14.5, color: C.primaryHighContrast },
  goalBody: { fontFamily: FONT.adult, fontSize: 13, color: C.primaryDeeper, lineHeight: 18 },
  goalClass: { fontFamily: FONT.adult, fontSize: 11.5, color: C.primary },
  seam: { fontFamily: FONT.adultBold, fontSize: 11.5, color: C.successInkDeep, textAlign: "center" },
  explain: { fontFamily: FONT.adult, fontSize: 12.5, color: C.warmInkSoft, lineHeight: 18 },
  pathCard: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: C.slateBorder, borderRadius: RADIUS.lg, padding: 12, gap: 5 },
  pathEyebrow: { fontFamily: FONT.adultBold, fontSize: 10.5, color: C.slateMutedLight, textTransform: "uppercase", letterSpacing: 0.4 },
  pathRow: { fontFamily: FONT.adultBold, fontSize: 12.5, color: C.slateInk2, lineHeight: 18 },
  holidayCard: { backgroundColor: C.warnWashCream, borderWidth: 1, borderColor: C.warnBorder, borderRadius: RADIUS.lg, padding: 12, gap: 3 },
  holidayTitle: { fontFamily: FONT.adultBold, fontSize: 13, color: C.warnInkDeepest },
  holidaySub: { fontFamily: FONT.adult, fontSize: 12, color: C.warnInkDeep, lineHeight: 17 },
  degradedCard: { backgroundColor: C.warnWashCream, borderWidth: 1, borderColor: C.warnBorder, borderRadius: RADIUS.lg, padding: 12, gap: 4 },
  degradedTitle: { fontFamily: FONT.adultBold, fontSize: 13.5, color: C.warnInkDeepest },
  degradedBody: { fontFamily: FONT.adult, fontSize: 12.5, color: C.warnInkDeep, lineHeight: 18 },
  degradedAsk: { fontFamily: FONT.adultBold, fontSize: 12, color: C.warnInkDeepest, marginTop: 2 },
});
