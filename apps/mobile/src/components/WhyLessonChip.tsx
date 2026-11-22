import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import { getAdaptationExplanation, type AdaptationExplanation } from "@/lib/api/explanations";
import { useTranslations } from "@mobile/i18n";
import {
  WHY_LESSON_PROVIDER_NAMES,
  degradationReasonKey,
  freshnessBucket,
  isPreSymbolic,
  pickWhyLessonSentence,
  resolveLearnerSourceProvenance,
  type ObjectiveRole,
} from "@mobile/lib/whyLessonChip";

/**
 * Structural mirror of @aivo/aivo-intelligence-contracts WhyLessonDescriptor
 * (mobile cannot resolve the package without a babel alias; the server is
 * the single producer, so the type is read-only here). Present on the
 * session read ONLY when the whyLessonPanel flag is on server-side — the
 * flag decision lives in learning-svc, one truth for web and mobile.
 */
export interface WhyLessonDescriptorMirror {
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
 * WhyLessonPanel.tsx & WhyLessonChip.tsx; sentence/gating logic in
 * src/lib/whyLessonChip.ts).
 */
export function WhyLessonChip({
  sessionId,
  learnerId,
  objectiveRole,
  online = true,
  gradeBand = null,
}: {
  sessionId: string;
  learnerId: string;
  /** FX07: the served goal's objective role; absent = no class claim. */
  objectiveRole?: ObjectiveRole;
  /** Connectivity state (defaults to true; falls back to false if explanation read hits network failure). */
  online?: boolean;
  gradeBand?: string | null;
}) {
  const t = useTranslations("learner.whyLesson");
  const [open, setOpen] = React.useState(false);
  const [explanation, setExplanation] = React.useState<AdaptationExplanation | null>(null);
  const [explanationOffline, setExplanationOffline] = React.useState(false);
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
    setExplanationOffline(false);
    void api.getLessonStageSession(sessionId).then((r) => {
      if (!alive) return;
      if (r.status === "success" && r.data) setSession(r.data);
      setLoaded(true);
    });
    void getAdaptationExplanation(learnerId, sessionId).then((r) => {
      if (!alive) return;
      if (r.status === "success" && r.data) {
        setExplanation(r.data);
      } else if (r.status === "error" && r.error?.code === "SERVICE_UNREACHABLE") {
        setExplanationOffline(true);
      }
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
  const effectiveOnline = online && !explanationOffline;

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
          <WhyLessonSheet
            descriptor={session.whyLesson}
            explanation={explanation}
            fallbackText={text}
            gradeBand={gradeBand}
            online={effectiveOnline}
          />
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
 * Mobile learner twin of web <SourceProvenance audience="learner" />.
 * Unknown source -> omitted (never guessed); >=7d checkedAt -> amber styling.
 */
export function SourceProvenanceNative({
  source,
  checkedAt,
  degradationReason,
  gradeBand,
}: {
  source: string | null;
  checkedAt?: string | null;
  degradationReason?: string | null;
  gradeBand?: string | null;
}) {
  const t = useTranslations("provenance");
  const resolved = resolveLearnerSourceProvenance({
    source,
    checkedAt,
    degradationReason,
    gradeBand,
  });
  if (!resolved) return null;

  const sourceText =
    resolved.sourceKey.kind === "gradeLevelWithGrade"
      ? t("learner.gradeLevelWithGrade", { grade: resolved.sourceKey.grade })
      : t(`learner.${resolved.sourceKey.key}`);

  const freshText =
    resolved.freshness === null
      ? null
      : resolved.freshness.kind === "today"
        ? t("freshness.today")
        : resolved.freshness.kind === "days"
          ? t("freshness.daysAgo", { days: resolved.freshness.days })
          : t("freshness.staleDaysAgo", { days: resolved.freshness.days });

  return (
    <Text style={[st.provenance, resolved.stale && st.provenanceStale]}>
      {sourceText}
      {freshText ? ` · ${freshText}` : ""}
    </Text>
  );
}

/**
 * The "Same goal, different path" sheet (syllabus-sync S1 mobile twin):
 * renders the server-assembled descriptor VERBATIM — offline & stale checkedAt
 * banners, goal card, literal same-goal seam (only alongside a real goal claim),
 * adaptation rows, assignment/holiday context, typed degraded.reason copy, and
 * learner SourceProvenance footer.
 */
export function WhyLessonSheet({
  descriptor,
  explanation,
  fallbackText,
  gradeBand = null,
  online = true,
}: {
  descriptor: WhyLessonDescriptorMirror;
  explanation: AdaptationExplanation | null;
  fallbackText: string;
  gradeBand?: string | null;
  online?: boolean;
}) {
  const t = useTranslations("learner.whyLesson");
  const degraded = descriptor.degraded ?? null;
  const reasonKey = degraded ? degradationReasonKey(degraded.reason) : "generic";
  const showGoal = !degraded && (descriptor.goal.unitTitle || descriptor.goal.objectiveText);
  const stale = freshnessBucket(descriptor.checkedAt)?.kind === "staleDays";
  const providerName = descriptor.assignmentContext
    ? (WHY_LESSON_PROVIDER_NAMES[descriptor.assignmentContext.provider] ?? descriptor.assignmentContext.provider)
    : null;
  const dueDateText = React.useMemo(() => {
    const raw = descriptor.assignmentContext?.dueAt;
    if (!raw) return null;
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed.toLocaleDateString(undefined, {
      weekday: "long",
      month: "short",
      day: "numeric",
    });
  }, [descriptor.assignmentContext?.dueAt]);

  return (
    <View style={st.sheet} accessibilityRole="text">
      {!online ? (
        <View style={st.offlineCard}>
          <Text style={st.offlineTitle}>{t("offlineTitle")}</Text>
          <Text style={st.offlineBody}>{t("offlineBody")}</Text>
        </View>
      ) : null}
      {stale ? (
        <View style={st.degradedCard}>
          <Text style={st.degradedTitle}>{t("staleTitle")}</Text>
          <Text style={st.degradedBody}>{t("staleBody")}</Text>
        </View>
      ) : null}
      {showGoal ? (
        <View style={st.goalCard} accessibilityLabel={t("goalHeading")}>
          <Text style={st.goalEyebrow}>
            {/* §H: first line adapts to the server-chosen context kind. */}
            {descriptor.contextKind ? t(`contextHeading.${descriptor.contextKind}`) : t("goalHeading")}
          </Text>
          {descriptor.goal.unitTitle ? <Text style={st.goalTitle}>{descriptor.goal.unitTitle}</Text> : null}
          {descriptor.goal.objectiveText ? <Text style={st.goalBody}>{descriptor.goal.objectiveText}</Text> : null}
          {descriptor.goal.classLabel ? <Text style={st.goalClass}>{descriptor.goal.classLabel}</Text> : null}
        </View>
      ) : degraded ? (
        <View style={st.degradedCard} accessibilityLabel={t(`degraded.${reasonKey}.title`)}>
          <Text style={st.degradedTitle}>{t(`degraded.${reasonKey}.title`)}</Text>
          <Text style={st.degradedBody}>{t(`degraded.${reasonKey}.body`)}</Text>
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
        <View style={st.pathCard} accessibilityLabel={t("pathHeading")}>
          <Text style={st.pathEyebrow}>{t("pathHeading")}</Text>
          {descriptor.adaptations.map((a, i) => (
            <Text key={`${a.kind}-${i}`} style={st.pathRow}>
              • {a.learnerSafeLabel}
            </Text>
          ))}
        </View>
      ) : null}
      {descriptor.assignmentContext ? (
        <View style={st.assignmentCard} accessibilityLabel={t("assignment.heading")}>
          <Text style={st.assignmentTitle}>{descriptor.assignmentContext.title}</Text>
          {dueDateText ? (
            <Text style={st.assignmentDue}>{t("assignment.due", { date: dueDateText })}</Text>
          ) : null}
          <Text style={st.assignmentNote}>{t("assignment.note", { provider: providerName ?? "" })}</Text>
        </View>
      ) : null}
      {descriptor.holidayContext ? (
        <View style={st.holidayCard} accessibilityLabel={t("holiday.heading")}>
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
      <SourceProvenanceNative
        source={descriptor.source}
        checkedAt={descriptor.checkedAt ?? null}
        degradationReason={degraded?.reason ?? null}
        gradeBand={gradeBand ?? descriptor.goal.gradeBand}
      />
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
  noteText: { fontFamily: FONT.adultBold, fontSize: 13, color: C.white, lineHeight: 19 },
  noteSub: { fontFamily: FONT.adult, fontSize: 12, color: C.tealWash, lineHeight: 17 },
  sheet: { gap: 8 },
  offlineCard: { backgroundColor: C.tealWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: RADIUS.lg, padding: 12, gap: 3 },
  offlineTitle: { fontFamily: FONT.adultBold, fontSize: 13, color: C.teal },
  offlineBody: { fontFamily: FONT.adult, fontSize: 12, color: C.slateInk2, lineHeight: 17 },
  goalCard: { backgroundColor: C.assistantWash, borderWidth: 1, borderColor: C.primaryBorderLight, borderRadius: RADIUS.lg, padding: 12, gap: 3 },
  goalEyebrow: { fontFamily: FONT.adultBold, fontSize: 10.5, color: C.primary, textTransform: "uppercase", letterSpacing: 0.4 },
  goalTitle: { fontFamily: FONT.adultBold, fontSize: 14.5, color: C.primaryHighContrast },
  goalBody: { fontFamily: FONT.adult, fontSize: 13, color: C.primaryDeeper, lineHeight: 18 },
  goalClass: { fontFamily: FONT.adult, fontSize: 11.5, color: C.primary },
  seam: { fontFamily: FONT.adultBold, fontSize: 11.5, color: C.successInkDeep, textAlign: "center" },
  explain: { fontFamily: FONT.adult, fontSize: 12.5, color: C.warmInkSoft, lineHeight: 18 },
  pathCard: { backgroundColor: C.card, borderWidth: 1, borderColor: C.slateBorder, borderRadius: RADIUS.lg, padding: 12, gap: 5 },
  pathEyebrow: { fontFamily: FONT.adultBold, fontSize: 10.5, color: C.slateMutedLight, textTransform: "uppercase", letterSpacing: 0.4 },
  pathRow: { fontFamily: FONT.adultBold, fontSize: 12.5, color: C.slateInk2, lineHeight: 18 },
  assignmentCard: { backgroundColor: C.assistantWash, borderWidth: 1, borderColor: C.primaryBorderLight, borderRadius: RADIUS.lg, padding: 12, gap: 3 },
  assignmentTitle: { fontFamily: FONT.adultBold, fontSize: 13.5, color: C.primaryHighContrast },
  assignmentDue: { fontFamily: FONT.adultBold, fontSize: 12, color: C.primary },
  assignmentNote: { fontFamily: FONT.adult, fontSize: 12, color: C.primaryDeeper, lineHeight: 17 },
  holidayCard: { backgroundColor: C.warnWashCream, borderWidth: 1, borderColor: C.warnBorder, borderRadius: RADIUS.lg, padding: 12, gap: 3 },
  holidayTitle: { fontFamily: FONT.adultBold, fontSize: 13, color: C.warnInkDeepest },
  holidaySub: { fontFamily: FONT.adult, fontSize: 12, color: C.warnInkDeep, lineHeight: 17 },
  degradedCard: { backgroundColor: C.warnWashCream, borderWidth: 1, borderColor: C.warnBorder, borderRadius: RADIUS.lg, padding: 12, gap: 4 },
  degradedTitle: { fontFamily: FONT.adultBold, fontSize: 13.5, color: C.warnInkDeepest },
  degradedBody: { fontFamily: FONT.adult, fontSize: 12.5, color: C.warnInkDeep, lineHeight: 18 },
  degradedAsk: { fontFamily: FONT.adultBold, fontSize: 12, color: C.warnInkDeepest, marginTop: 2 },
  provenance: { fontFamily: FONT.adultBold, fontSize: 11.5, color: C.slateMutedLight, lineHeight: 16, paddingHorizontal: 2 },
  provenanceStale: { color: C.warnInkDeep },
});

