import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../components/ApprovedType";
import type { ReviewCheckVM, ReviewOutcome, ReviewOutcomeVM, SourceEnvelope } from "@aivo/adaptive-states";
import { nextReviewLabelKey } from "@aivo/adaptive-states";
import { fetchReviewCheck, submitReviewResponse } from "@/lib/api/adaptive-plan";
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { useTranslations, type TFn } from "@mobile/i18n";
import { C, FONT, RADIUS, TARGET, shadow } from "@mobile/theme";
import { Skeleton } from "@mobile/components/StateKit";
import { RecoveryCard } from "@mobile/components/RecoveryCard";
import { canRetryAfterOutcome } from "@mobile/lib/reviewCheck";
import { SubjectIconBox } from "@mobile/components/learner-stage/SubjectIconNative";
import { subjectKeyForTutor } from "@/components/learner/stage/subject-identity";
import { subjectDisplayName } from "@/lib/subjects/canonical";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { DirArrow } from "@mobile/components/DirArrow";

/**
 * L03 — Keep-It-Fresh delayed retrieval — native twin of web ReviewCheck
 * (LEARNER-RETENTION-03, design_handoff_aivo_day_one_intelligence).
 *
 * The SERVER scores every response and owns the outcome — this screen
 * renders the verdict, it never computes one (answer-leakage rule: choices
 * carry no correctness flag). A failed submit renders the explicit queued
 * state with NO outcome claim: nothing is marked without the check. Outcomes
 * are learner-safe: remembered / almost there / support restored — never
 * pass/fail, never red.
 */
type Phase =
  | { step: "question"; attempt: number; submitting: boolean }
  | { step: "result"; outcome: ReviewOutcomeVM }
  | { step: "queued"; attempt: number; choiceId: string };

const CHIP_KEY: Record<ReviewOutcome, string> = {
  remembered: "chipRemembered",
  almost: "chipAlmost",
  restored: "chipRestored",
};

const OUTCOME_BG: Record<ReviewOutcome, string> = {
  remembered: C.successWash,
  almost: C.warnWash,
  restored: C.primaryWash,
};
const OUTCOME_FG: Record<ReviewOutcome, string> = {
  remembered: C.successInk,
  almost: C.warnInk,
  restored: C.primaryDeep,
};

export function ReviewCheck() {
  const t = useTranslations("learner.review");
  const tSubject = useTranslations("subjectNames");
  const tf = useTranslations("mobileFoundation");
  const { navigate, goBack } = useApp();
  const intent = useRouteIntent("review");
  const checkId = intent?.params.checkId ?? "";
  const [envelope, setEnvelope] = React.useState<SourceEnvelope<ReviewCheckVM> | null>(null);
  const [phase, setPhase] = React.useState<Phase>({ step: "question", attempt: 1, submitting: false });
  const [loadAttempt, setLoadAttempt] = React.useState(0);

  React.useEffect(() => {
    if (!checkId) return;
    let active = true;
    setEnvelope(null);
    void fetchReviewCheck(checkId).then((next) => {
      if (active) setEnvelope(next);
    });
    return () => {
      active = false;
    };
  }, [checkId, loadAttempt]);

  const retryLoad = React.useCallback(() => {
    setLoadAttempt((n) => n + 1);
  }, []);

  const backToday = React.useCallback(() => {
    if (!goBack()) navigate("home");
  }, [goBack, navigate]);

  const respond = React.useCallback(
    async (choiceId: string, attempt: number) => {
      setPhase({ step: "question", attempt, submitting: true });
      const result = await submitReviewResponse(checkId, choiceId, attempt);
      if (result.ok && result.data?.outcome) {
        setPhase({ step: "result", outcome: result.data.outcome });
      } else {
        // Honest queued state: the answer is held in this screen's state,
        // nothing is marked, and the learner can retry the sync.
        setPhase({ step: "queued", attempt, choiceId });
      }
    },
    [checkId],
  );

  if (!checkId) {
    return (
      <RecoveryCard
        kind="not-found"
        title={t("unavailableTitle")}
        body={t("unavailableBody")}
        actions={[{ label: t("backToday"), onPress: backToday }]}
      />
    );
  }

  if (!envelope) {
    return <Skeleton lines={5} />;
  }

  const check = envelope.data;
  if (!check) {
    return (
      <RecoveryCard
        kind="not-found"
        title={t("unavailableTitle")}
        body={t("unavailableBody")}
        actions={[
          { label: tf("retry"), onPress: retryLoad, kind: "primary" },
          { label: t("backToday"), onPress: backToday },
        ]}
      />
    );
  }

  const alreadyAnswered = check.answered && phase.step === "question";
  const rawSubject = check.tutor.subjectKey ?? subjectKeyForTutor(check.tutor.id) ?? check.tutor.subjectLabel;
  const subjectLabel = rawSubject ? subjectDisplayName(rawSubject, tSubject) : "";

  return (
    <View style={{ gap: 12 }} testID="review-root">
      <ScanTarget onActivate={backToday} label={t("backToday")} radius={RADIUS.md}>
        <Pressable onPress={backToday} accessibilityRole="button" hitSlop={8}>
          <Text style={s.back}><DirArrow dir="back" />{" "}{t("backToday")}</Text>
        </Pressable>
      </ScanTarget>
      <View style={s.card}>
        <View style={s.header}>
          <SubjectIconBox subjectKey={rawSubject} tutorId={check.tutor.id} size={40} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.kicker} numberOfLines={1}>
              {t("kicker")}
              {subjectLabel ? " · " + subjectLabel : ""}
            </Text>
            <Text style={s.learnedAgo}>{t("learnedAgo", { days: check.delayDays, minutes: check.estMinutes })}</Text>
          </View>
          {phase.step === "queued" ? (
            <View style={s.queuedChip}>
              <Text style={s.queuedChipText}>{t("queued")}</Text>
            </View>
          ) : null}
        </View>

        {alreadyAnswered ? (
          <AnsweredPanel outcome={check.outcome ?? null} onBack={backToday} />
        ) : phase.step === "question" ? (
          <>
            <Text style={s.prompt}>{check.prompt}</Text>
            <Text style={s.noRush}>{t("noRush")}</Text>
            <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel={check.prompt}>
              {check.choices.map((choice, idx) => (
                <ScanTarget
                  key={choice.id}
                  onActivate={() => respond(choice.id, phase.attempt)}
                  label={choice.label}
                  enabled={!phase.submitting}
                  radius={RADIUS.lg}
                >
                  <Pressable
                    testID={"review-choice-" + idx}
                    disabled={phase.submitting}
                    onPress={() => respond(choice.id, phase.attempt)}
                    accessibilityRole="radio"
                    style={[s.choiceRow, phase.submitting ? { opacity: 0.6 } : null]}
                  >
                    <View style={s.radioDot} />
                    {choice.emoji ? <Text style={s.choiceEmoji}>{choice.emoji}</Text> : null}
                    <Text style={s.choiceLabel}>{choice.label}</Text>
                  </Pressable>
                </ScanTarget>
              ))}
            </View>
            <ScanTarget onActivate={backToday} label={t("skip")} radius={RADIUS.md}>
              <Pressable onPress={backToday} accessibilityRole="button" style={s.skipRow} hitSlop={8}>
                <Text style={s.skip}>{t("skip")}</Text>
              </Pressable>
            </ScanTarget>
          </>
        ) : phase.step === "queued" ? (
          <View testID="review-queued">
            <View style={s.queuedPanel}>
              <Text style={s.panelTitle}>{t("queuedTitle")}</Text>
              <Text style={s.panelBody}>{t("queuedBody")}</Text>
            </View>
            <View style={s.actionRow}>
              <ScanTarget onActivate={() => respond(phase.choiceId, phase.attempt)} label={t("queuedRetry")} radius={RADIUS.pill}>
                <Pressable onPress={() => respond(phase.choiceId, phase.attempt)} accessibilityRole="button" style={s.cta}>
                  <Text style={s.ctaText}>{t("queuedRetry")}</Text>
                </Pressable>
              </ScanTarget>
              <ScanTarget onActivate={backToday} label={t("backToday")} radius={RADIUS.pill}>
                <Pressable onPress={backToday} accessibilityRole="button" style={s.outlineBtn}>
                  <Text style={s.outlineBtnText}>{t("backToday")}</Text>
                </Pressable>
              </ScanTarget>
            </View>
          </View>
        ) : (
          <ResultPanel
            result={phase.outcome}
            days={check.delayDays}
            onRetry={
              canRetryAfterOutcome(phase.outcome)
                ? () => setPhase({ step: "question", attempt: 2, submitting: false })
                : null
            }
            onBack={backToday}
          />
        )}
      </View>
      <Text style={s.footer}>{t("footer")}</Text>
    </View>
  );
}

function AnsweredPanel({ outcome, onBack }: { outcome: ReviewOutcome | null; onBack: () => void }) {
  const t: TFn = useTranslations("learner.review");
  return (
    <View testID="review-answered">
      <View style={s.answeredPanel}>
        <Text style={s.panelTitle}>{t("answeredTitle")}</Text>
        <Text style={s.panelBody}>{t("answeredBody")}</Text>
      </View>
      {outcome ? (
        <View style={[s.outcomeChip, { backgroundColor: OUTCOME_BG[outcome], marginTop: 12 }]}>
          <Text style={[s.outcomeChipText, { color: OUTCOME_FG[outcome] }]}>{t(CHIP_KEY[outcome])}</Text>
        </View>
      ) : null}
      <ScanTarget onActivate={onBack} label={t("backToday")} radius={RADIUS.pill}>
        <Pressable onPress={onBack} accessibilityRole="button" style={[s.cta, { marginTop: 16, alignSelf: "flex-start" }]}>
          <Text style={s.ctaText}>{t("backToday")}</Text>
        </Pressable>
      </ScanTarget>
    </View>
  );
}

function ResultPanel({
  result,
  days,
  onRetry,
  onBack,
}: {
  result: ReviewOutcomeVM;
  days: number;
  onRetry: (() => void) | null;
  onBack: () => void;
}) {
  const t: TFn = useTranslations("learner.review");
  const { outcome, nextReviewDays, supportBody } = result;
  const next = t(nextReviewLabelKey(nextReviewDays));
  return (
    <View testID={"review-result-" + outcome}>
      <View style={[s.resultPanel, { backgroundColor: OUTCOME_BG[outcome] }]}>
        <Text style={[s.panelTitle, { color: OUTCOME_FG[outcome] }]}>{t(outcome + "Title")}</Text>
        <Text style={[s.panelBody, { color: OUTCOME_FG[outcome] }]}>{t(outcome + "Body", { days, next })}</Text>
      </View>
      <View style={s.chipRow}>
        <View style={[s.outcomeChip, { backgroundColor: OUTCOME_BG[outcome] }]}>
          <Text style={[s.outcomeChipText, { color: OUTCOME_FG[outcome] }]}>{t(CHIP_KEY[outcome])}</Text>
        </View>
        <View style={[s.outcomeChip, { backgroundColor: C.card }]}>
          <Text style={[s.outcomeChipText, { color: C.muted }]}>{t("chipNext", { next })}</Text>
        </View>
      </View>
      {outcome !== "remembered" && supportBody ? (
        <View style={s.supportPanel}>
          <Text style={s.supportKicker}>{t("supportKicker")}</Text>
          <Text style={s.supportBody}>{supportBody}</Text>
        </View>
      ) : null}
      <View style={s.actionRow}>
        <ScanTarget onActivate={onBack} label={t("backToday")} radius={RADIUS.pill}>
          <Pressable onPress={onBack} accessibilityRole="button" style={s.cta}>
            <Text style={s.ctaText}>{t("backToday")}</Text>
          </Pressable>
        </ScanTarget>
        {onRetry ? (
          <ScanTarget onActivate={onRetry} label={t("tryAgain")} radius={RADIUS.pill}>
            <Pressable onPress={onRetry} accessibilityRole="button" style={s.outlineBtn} testID="review-try-again">
              <Text style={s.outlineBtnText}>{t("tryAgain")}</Text>
            </Pressable>
          </ScanTarget>
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  back: { fontFamily: FONT.body, fontSize: 13, color: C.primary },
  card: {
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
    padding: 18,
    gap: 4,
    ...shadow(3),
  },
  header: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 },
  kicker: { fontSize: 12, textTransform: "uppercase", letterSpacing: 1, color: C.warnInk, fontFamily: FONT.body },
  learnedAgo: { fontSize: 12, color: C.muted, fontFamily: FONT.body, marginTop: 1 },
  queuedChip: { borderRadius: RADIUS.pill, backgroundColor: C.warnWash, paddingHorizontal: 10, paddingVertical: 4 },
  queuedChipText: { fontSize: 12, color: C.warnInk, fontFamily: FONT.body },
  prompt: { fontFamily: FONT.heading, fontSize: 19, color: C.ink, lineHeight: 25 },
  noRush: { marginTop: 6, marginBottom: 8, fontFamily: FONT.body, fontSize: 13, color: C.muted },
  choiceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: TARGET.min + 4,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.bg,
    paddingHorizontal: 14,
  },
  radioDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: C.border },
  choiceEmoji: { fontSize: 17 },
  choiceLabel: { flex: 1, fontFamily: FONT.body, fontSize: 14.5, color: C.ink },
  skipRow: { alignSelf: "flex-end", marginTop: 8, minHeight: TARGET.min, justifyContent: "center" },
  skip: { fontFamily: FONT.body, fontSize: 12.5, color: C.muted },
  queuedPanel: { borderRadius: RADIUS.lg, backgroundColor: C.warnWash, padding: 16 },
  answeredPanel: { borderRadius: RADIUS.lg, backgroundColor: C.bg, padding: 16 },
  resultPanel: { borderRadius: RADIUS.lg, padding: 16 },
  panelTitle: { fontFamily: FONT.heading, fontSize: 18, color: C.ink },
  panelBody: { marginTop: 5, fontFamily: FONT.body, fontSize: 13.5, lineHeight: 19, color: C.ink2 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  outcomeChip: { borderRadius: RADIUS.pill, paddingHorizontal: 12, paddingVertical: 5, alignSelf: "flex-start" },
  outcomeChipText: { fontSize: 12, fontFamily: FONT.body },
  supportPanel: { marginTop: 10, borderRadius: RADIUS.lg, backgroundColor: C.primaryWash, padding: 14 },
  supportKicker: { fontSize: 12, textTransform: "uppercase", letterSpacing: 1, color: C.primaryDeep, fontFamily: FONT.body },
  supportBody: { marginTop: 4, fontFamily: FONT.body, fontSize: 13, lineHeight: 18, color: C.ink2 },
  actionRow: { flexDirection: "row", gap: 10, marginTop: 16 },
  cta: {
    minHeight: TARGET.min,
    borderRadius: RADIUS.pill,
    backgroundColor: C.primary,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaText: { color: C.white, fontSize: 13.5, fontFamily: FONT.headingMd },
  outlineBtn: {
    minHeight: TARGET.min,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
    borderColor: C.border,
    backgroundColor: C.card,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  outlineBtnText: { fontSize: 13.5, color: C.ink2, fontFamily: FONT.body },
  footer: { textAlign: "center", fontFamily: FONT.body, fontSize: 12, color: C.muted },
});
