import * as React from "react";
import { View, Pressable, ActivityIndicator, StyleSheet } from "react-native";
import { Text, TextInput } from "../components/ApprovedType";
import { LinearGradient } from "expo-linear-gradient";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { newIdempotencyKey } from "@mobile/lib/learning-experience/transport";
import { C, FONT, GRADIENT, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { LearnerQuizListItem, QuizForTaking, QuizSubmissionResult } from "@mobile/shared";
import { masteryColor } from "@/lib/grade";
import { useApp, useRouteIntent, useRouteCommand } from "@mobile/AppContext";
import { useProtectedSession } from "@mobile/focus/useProtectedSession";
import { useData } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { RecoveryCard } from "@mobile/components/RecoveryCard";
import { recoveryFor } from "@mobile/recoveryFor";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { minTarget } from "@mobile/lib/minTarget";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { BackToHome } from "@mobile/components/LearnerBits";
import { DirArrow } from "@mobile/components/DirArrow";

/**
 * Learner "my quizzes" — REAL: api.listQuizzesForLearner() (family-svc scopes
 * published quizzes to THIS learner from the LEARNER session token; no learnerId
 * ever leaves the client). Mirrors web /learner/quizzes (QuizzesClient): each
 * card shows title, question count and the learner's own New vs Done + real
 * score — never a fabricated status.
 *
 * Tapping a quiz opens the in-screen take view (mobile selection pattern, like
 * Homework's assignment handling): api.getQuizForTaking(id) fetches the
 * answer-key-stripped take shape (web hosts this at /quiz/[id]),
 * api.submitQuiz(id, { answers }) auto-grades server-side, and the REAL
 * returned score is shown before the list re-reads submission state.
 */
export function Quizzes({ tablet }: { tablet?: boolean }) {
  const t = useTranslations("learner.quizzes");
  const { theme, a11y } = useLearnerProfile();
  // Global /quiz/[id] route (ADR 0021 / P-03): the intent's quiz id opens the
  // take view DIRECTLY — the exact quiz the link named, validated server-side
  // by getQuizForTaking (not-assigned/unpublished resolve to honest states,
  // never the first quiz on the list).
  //
  // Address vs command (handoff §01.2): the ADDRESS (useRouteIntent) seeds
  // this screen's initial state, so a remount via Back re-renders the entry's
  // quiz. The COMMAND (useRouteCommand) is consumed once per delivery: a NEW
  // link while mounted re-enters the take view for its quiz; a re-render or
  // duplicate delivery of the SAME one never re-issues the command — after
  // the learner leaves the take view in-screen, only a fresh delivery
  // re-opens it.
  const intent = useRouteIntent("quizzes");
  const command = useRouteCommand("quizzes");
  const [takingId, setTakingId] = React.useState<string | null>(intent?.params.id ?? null);
  React.useEffect(() => {
    if (command?.params.id) setTakingId(command.params.id);
  }, [command]);
  // Bumped after a submission so the returning list re-reads the learner's
  // submission state from the service (New flips to Done + score) — the chip
  // always reflects what family-svc graded, never a locally-invented result.
  const [listGen, setListGen] = React.useState(0);
  const quizzes = useData<LearnerQuizListItem[]>(() => api.listQuizzesForLearner(), [listGen], []);
  const cardStyle = { backgroundColor: theme.card, borderColor: theme.cardBorder };

  if (takingId) {
    return (
      <TakeQuiz
        id={takingId}
        tablet={tablet}
        onDone={(submitted) => {
          setTakingId(null);
          if (submitted) setListGen((n) => n + 1);
        }}
      />
    );
  }

  return (
    // quiz-list-root renders ONLY on the list view — its absence proves a deep
    // link landed direct-to-take (handoff §04.1).
    <View testID="quiz-list-root">
      <BackToHome />
      <View style={s.coach}>
        <Icon name="tutor" size={26} color={C.primary} strokeWidth={1.75} />
        <Text style={s.coachText}>{t("coach")}</Text>
      </View>
      <Text style={[s.title, { color: theme.text }, tablet && { fontSize: 30 }]}>{t("title")}</Text>
      <Text style={[s.intro, { color: theme.textMuted }]}>{t("intro")}</Text>

      <DataState<LearnerQuizListItem[]> r={quizzes} isEmpty={() => false}>
        {(list) =>
          list.length === 0 ? (
            // Honest empty — mirrors the web empty card (published quizzes only).
            <View style={[s.emptyCard, cardStyle]}>
              <Icon name="notes" size={34} color={C.primary} strokeWidth={1.75} />
              <Text style={[s.emptyTitle, { color: theme.text }]}>{t("emptyTitle")}</Text>
              <Text style={[s.emptyBody, { color: theme.textMuted }]}>{t("emptyBody")}</Text>
            </View>
          ) : (
            <View style={{ gap: 11 }}>
              {list.map((q) => {
                const scoreLabel =
                  q.submitted && typeof q.pctCorrect === "number" ? t("score", { pct: q.pctCorrect }) : null;
                return (
                  <Pressable
                    key={q.id}
                    onPress={() => setTakingId(q.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`${q.title} — ${q.submitted ? t("done") : t("new")}${scoreLabel ? `, ${scoreLabel}` : ""}`}
                    style={[s.card, cardStyle, { minHeight: Math.max(64, a11y.hitTarget) }]}
                  >
                    <View style={[s.cardEmoji, { backgroundColor: theme.dark ? "rgba(255,255,255,0.10)" : C.primaryWash }]}>
                      <Icon name={q.submitted ? "rewards" : "notes"} size={24} color={C.primary} strokeWidth={1.75} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[s.cardTitle, { color: theme.text }]} numberOfLines={1}>{q.title}</Text>
                      <Text style={[s.cardMeta, { color: theme.textMuted }]} numberOfLines={1}>
                        {q.subject ? `${q.subject} · ` : ""}
                        {t("questions", { count: q.questionCount })}
                      </Text>
                      <View style={s.chipRow}>
                        {q.submitted ? (
                          <>
                            <View style={s.doneChip}><Icon name="check" size={14} color={C.ink} /><Text style={s.doneChipText}>{t("done")}</Text></View>
                            {scoreLabel ? (
                              <Text style={[s.scoreText, { color: masteryColor(q.pctCorrect as number) }]}>{scoreLabel}</Text>
                            ) : null}
                          </>
                        ) : (
                          <View style={s.newChip}><Text style={s.newChipText}>{t("new")}</Text></View>
                        )}
                      </View>
                    </View>
                    {q.submitted ? (
                      <View style={[s.goCircle, { backgroundColor: theme.surface }]}>
                        <Text style={[s.goArrow, { color: theme.textMuted }]}><DirArrow dir="forward" /></Text>
                      </View>
                    ) : (
                      <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.goCircle, shadowPurple(8)]}>
                        <Text style={[s.goArrow, { color: C.white }]}><DirArrow dir="forward" /></Text>
                      </LinearGradient>
                    )}
                  </Pressable>
                );
              })}
            </View>
          )
        }
      </DataState>
    </View>
  );
}

/** In-screen take view — one scrollable list of questions with tappable answers.
 *  Grading is server-side only: submitQuiz sends answers, family-svc derives the
 *  learner from the LEARNER token and returns the real score. */
function TakeQuiz({ id, tablet, onDone }: { id: string; tablet?: boolean; onDone: (submitted: boolean) => void }) {
  const t = useTranslations("learner.quizzes");
  const tr = useTranslations("mobile.recovery");
  const { theme, a11y } = useLearnerProfile();
  const { currentUser, registerNavGuard } = useApp();
  // Web parity (/quiz/[id] take surface): the take shape arrives with the
  // answer key stripped server-side — the client never sees correct answers.
  const quiz = useData<QuizForTaking | undefined>(() => api.getQuizForTaking(id), [id], undefined as never);
  const [answers, setAnswers] = React.useState<Record<string, string>>({});
  const [result, setResult] = React.useState<QuizSubmissionResult | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const cardStyle = { backgroundColor: theme.card, borderColor: theme.cardBorder };
  // RT-13: answers survive leaving (per learner + quiz), leaving asks first, submit reviews
  // unanswered questions and carries one Idempotency-Key so a retry never makes a second attempt.
  const storeKey = currentUser?.userId ? `aivo:quiz-answers:${currentUser.userId}:${id}` : null;
  const idemKey = React.useRef(newIdempotencyKey());
  const [pendingLeave, setPendingLeave] = React.useState<null | (() => void)>(null);
  const [review, setReview] = React.useState<number[] | null>(null);
  const hasAnswers = Object.values(answers).some((v) => typeof v === "string" && v.trim() !== "");
  const guardActive = hasAnswers && !result;
  React.useEffect(() => {
    if (!storeKey) return;
    let active = true;
    void AsyncStorage.getItem(storeKey).then((raw) => {
      if (!active || !raw) return;
      try {
        const saved = JSON.parse(raw) as unknown;
        if (saved && typeof saved === "object") setAnswers((a) => ({ ...(saved as Record<string, string>), ...a }));
      } catch { /* a corrupt entry is ignored */ }
    });
    return () => { active = false; };
  }, [storeKey]);
  React.useEffect(() => {
    if (storeKey && !result && hasAnswers) void AsyncStorage.setItem(storeKey, JSON.stringify(answers));
  }, [storeKey, answers, result, hasAnswers]);
  React.useEffect(() => {
    if (!guardActive || !registerNavGuard) return;
    return registerNavGuard("quiz-take", () => "quiz-in-progress", (proceed) => setPendingLeave(() => proceed));
  }, [guardActive, registerNavGuard]);
  const setAnswer = (questionId: string, value: string) => setAnswers((a) => ({ ...a, [questionId]: value }));

  // AIVO Focus (Phase 14): quiz taking is a protectable session type. The
  // quiz id is the session reference; protection engages only when the
  // synced policy protects "quiz" and entitlement grants.
  const focus = useProtectedSession({
    sessionType: "quiz",
    learnerId: currentUser?.userId ?? null,
    sessionRef: id,
    active: !result,
  });
  React.useEffect(() => {
    // Server-graded submission is the verified completion.
    if (result) void focus.complete();
  }, [result, focus]);
  const leave = React.useCallback(
    (submitted: boolean) => {
      // Release focus BEFORE leaving the take view (guard-ordered exit).
      void focus.exit().finally(() => onDone(submitted));
    },
    [focus, onDone],
  );

  const submit = async (questions: QuizForTaking["questions"], force = false) => {
    if (submitting || result) return;
    const missing = questions.flatMap((q, i) => ((answers[q.id] ?? "").trim() ? [] : [i + 1]));
    if (!force && missing.length > 0) { setReview(missing); return; }
    setReview(null);
    setSubmitting(true);
    setError(null);
    // Answers only — NEVER a learnerId; the server grades from the LEARNER token.
    const r = await api.submitQuiz(id, {
      answers: questions.map((q) => ({ questionId: q.id, response: answers[q.id] ?? null })),
    }, { idempotencyKey: idemKey.current });
    setSubmitting(false);
    if (r.status === "success" && r.data) {
      setResult(r.data);
      idemKey.current = newIdempotencyKey();
      if (storeKey) void AsyncStorage.removeItem(storeKey);
    }
    else setError(t("submitError"));
  };

  const resultById = new Map((result?.results ?? []).map((x) => [x.questionId, x]));

  return (
    // quiz-take-root renders ONLY on the take view, carrying THIS quiz id as
    // its record attribute — "direct-to-take, for the linked quiz" is an id
    // assertion, never a copy regex (handoff §04.1).
    <View testID="quiz-take-root" accessibilityValue={{ text: id }}>
      <Pressable testID="quiz-take-back" onPress={() => (guardActive ? setPendingLeave(() => () => leave(false)) : leave(!!result))} accessibilityRole="button" style={[s.back, cardStyle, { minHeight: minTarget(a11y) }]}>
        <Text style={[s.backText, { color: theme.accentInk }]}><DirArrow dir="back" />{"  "}{t("back")}</Text>
      </Pressable>
      {pendingLeave ? (
        <View testID="quiz-leave-confirm" style={[s.qCard, cardStyle, { marginBottom: 12, gap: 10 }]} accessibilityLiveRegion="polite">
          <Text style={[s.qPrompt, { color: theme.text }]}>{t("leaveTitle")}</Text>
          <Pressable testID="quiz-leave-stay" onPress={() => setPendingLeave(null)} accessibilityRole="button" style={[s.back, cardStyle, { minHeight: minTarget(a11y) }]}>
            <Text style={[s.backText, { color: theme.accentInk }]}>{t("keepGoing")}</Text>
          </Pressable>
          <Pressable testID="quiz-leave-go" onPress={() => { const go = pendingLeave; setPendingLeave(null); go(); }} accessibilityRole="button" style={[s.back, cardStyle, { minHeight: minTarget(a11y) }]}>
            <Text style={[s.backText, { color: theme.accentInk }]}>{t("leaveQuiz")}</Text>
          </Pressable>
        </View>
      ) : null}

      <DataState<QuizForTaking | undefined> r={quiz} isEmpty={() => false}>
        {(data) =>
          !data ? (
            // The linked quiz does not exist for this learner (not assigned,
            // unpublished, or a rotted seed) — the named recovery state, and
            // NEVER a substituted quiz from the list (RBAC discipline).
            <View testID="quiz-take-notfound">
              <RecoveryCard
                kind={recoveryFor({ status: 404 })}
                title={tr("notFoundTitle", { recordKind: tr("recordKind.quiz") })}
                body={tr("notFoundBody")}
                actions={[{ label: tr("goBack"), onPress: () => leave(false) }]}
              />
            </View>
          ) : (
          <>
            <Text style={[s.title, { color: theme.text }, tablet && { fontSize: 30 }]}>{data.quiz.title}</Text>
            <Text style={[s.intro, { color: theme.textMuted }]}>
              {data!.quiz.description ? `${data!.quiz.description} · ` : ""}
              {t("questions", { count: data!.questions.length })}
            </Text>

            {result ? (
              <View testID="quiz-take-result" style={[s.resultCard, cardStyle]} accessibilityLiveRegion="polite">
                <Text style={{ fontSize: 34 }}>🎉</Text>
                <Text style={[s.resultPct, { color: masteryColor(result.pctCorrect) }]}>{result.pctCorrect}%</Text>
                <Text style={[s.resultScore, { color: theme.text }]}>{t("score", { pct: result.pctCorrect })}</Text>
                <Text style={[s.resultMeta, { color: theme.textMuted }]}>{result.score} / {result.maxScore}</Text>
                <Pressable onPress={() => leave(true)} accessibilityRole="button" style={[s.primary, shadowPurple(12), { marginTop: 14 }]}>
                  <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: a11y.hitTarget }]}>
                    <Text style={s.primaryText}>{t("title")}{"  "}<DirArrow dir="forward" /></Text>
                  </LinearGradient>
                </Pressable>
              </View>
            ) : null}

            <View style={{ gap: 12, marginTop: 14 }}>
              {data!.questions.map((q, i) => {
                const verdict = resultById.get(q.id);
                const picked = answers[q.id];
                return (
                  <View
                    key={q.id}
                    style={[s.qCard, cardStyle, verdict ? { borderColor: verdict.isCorrect ? C.successAccent : C.dangerAccent, borderWidth: 1.5 } : null]}
                  >
                    <View style={s.qHead}>
                      <View style={[s.qNum, { backgroundColor: theme.dark ? "rgba(255,255,255,0.10)" : C.primaryWash }]}>
                        <Text style={[s.qNumText, { color: theme.accentInk }]}>{i + 1}</Text>
                      </View>
                      <Text style={[s.qPrompt, { color: theme.text }]}>{q.prompt}</Text>
                      {verdict ? (
                        <Text style={{ fontSize: 17 }} accessibilityLabel={verdict.isCorrect ? "correct" : "incorrect"}>
                          {verdict.isCorrect ? "✅" : "❌"}
                        </Text>
                      ) : null}
                    </View>
                    {q.type === "short_answer" ? (
                      <TextInput
                        value={picked ?? ""}
                        editable={!result}
                        onChangeText={(v) => setAnswer(q.id, v)}
                        placeholder={t("answerPlaceholder")}
                        placeholderTextColor={theme.textMuted}
                        accessibilityLabel={q.prompt}
                        style={[s.input, { backgroundColor: theme.card, borderColor: theme.cardBorder, color: theme.text }]}
                      />
                    ) : (
                      <View style={q.type === "true_false" ? s.optRow : s.optCol}>
                        {(q.type === "true_false" ? ["true", "false"] : q.options ?? []).map((opt, j) => {
                          const selected = picked === opt;
                          return (
                            <Pressable
                              key={opt}
                              testID={`quiz-option-${i + 1}-${j + 1}`}
                              onPress={() => { if (!result) setAnswer(q.id, opt); }}
                              disabled={!!result}
                              accessibilityRole="radio"
                              accessibilityState={{ checked: selected, disabled: !!result }}
                              accessibilityLabel={opt}
                              style={[
                                s.option,
                                { borderColor: theme.cardBorder, minHeight: minTarget(a11y) },
                                q.type === "true_false" && { flex: 1 },
                                selected && { borderColor: theme.accentInk, borderWidth: 2 },
                              ]}
                            >
                              <View style={[s.optDot, { borderColor: selected ? theme.accentInk : theme.cardBorder }, selected && { backgroundColor: theme.accentInk }]}>
                                {selected ? <Text style={s.optDotCheck}>✓</Text> : null}
                              </View>
                              <Text
                                style={[
                                  s.optText,
                                  { color: theme.text },
                                  q.type === "true_false" && { textTransform: "capitalize" },
                                  selected && { color: theme.accentInk, fontWeight: "800" },
                                ]}
                              >
                                {opt}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>

            {error ? <Text style={s.error} accessibilityLiveRegion="polite">{error}</Text> : null}

            {review && !result ? (
              <View testID="quiz-review" style={[s.qCard, cardStyle, { marginTop: 14, gap: 10 }]} accessibilityLiveRegion="polite">
                <Text style={[s.qPrompt, { color: theme.text }]}>{t("reviewUnanswered", { list: review.join(", ") })}</Text>
                <Pressable testID="quiz-review-back" onPress={() => setReview(null)} accessibilityRole="button" style={[s.back, cardStyle, { minHeight: minTarget(a11y) }]}>
                  <Text style={[s.backText, { color: theme.accentInk }]}>{t("answerThem")}</Text>
                </Pressable>
                <Pressable testID="quiz-review-submit" onPress={() => void submit(data!.questions, true)} accessibilityRole="button" style={[s.back, cardStyle, { minHeight: minTarget(a11y) }]}>
                  <Text style={[s.backText, { color: theme.accentInk }]}>{t("submitAnyway")}</Text>
                </Pressable>
              </View>
            ) : null}

            {!result && data!.questions.length > 0 ? (
              submitting ? (
                <View style={[s.primary, s.busy, shadowPurple(12)]} accessibilityState={{ busy: true }} testID="quiz-take-submit">
                  <ActivityIndicator color="#fff" />
                  <Text style={s.primaryText}>{`  ${t("sending")}`}</Text>
                </View>
              ) : (
                // quiz-take-submit: the real submit affordance, anchored by id —
                // E2E run 111 failed on this CTA's literal copy (double space).
                <Pressable onPress={() => submit(data!.questions)} accessibilityRole="button" testID="quiz-take-submit" style={[s.primary, shadowPurple(12)]}>
                  <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: a11y.hitTarget }]}>
                    <Text style={s.primaryText}>{t("submitQuiz")}</Text>
                  </LinearGradient>
                </Pressable>
              )
            ) : null}
          </>
          )
        }
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  coach: { flexDirection: "row", alignItems: "center", gap: 11, backgroundColor: C.primaryWash, borderRadius: RADIUS.lg, padding: 14, marginBottom: 14 },
  coachText: { flex: 1, fontFamily: FONT.headingMd, fontSize: 15.5, color: C.ink },
  title: { fontFamily: FONT.heading, fontSize: 25, color: C.ink, marginBottom: 2 },
  intro: { fontSize: 14.5, color: C.ink2, fontFamily: FONT.body, marginBottom: 14, lineHeight: 20 },
  emptyCard: { alignItems: "center", borderWidth: 1, borderRadius: RADIUS.tile, paddingVertical: 30, paddingHorizontal: 20, ...shadow(2) },
  emptyTitle: { fontFamily: FONT.headingMd, fontSize: 16.5, marginTop: 6, textAlign: "center" },
  emptyBody: { fontSize: 13.5, fontFamily: FONT.body, marginTop: 4, textAlign: "center", lineHeight: 19, maxWidth: 300 },
  card: { flexDirection: "row", alignItems: "center", gap: 13, borderWidth: 1, borderRadius: RADIUS.tile, padding: 14, ...shadow(2) },
  cardEmoji: { width: 50, height: 50, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  cardTitle: { fontFamily: FONT.headingMd, fontSize: 16 },
  cardMeta: { fontSize: 12.5, fontFamily: FONT.body, marginTop: 1 },
  chipRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 },
  doneChip: { flexDirection: "row", alignItems: "center", backgroundColor: C.successWash, borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 3 },
  doneChipText: { color: C.successInk, fontWeight: "800", fontSize: 11.5 },
  newChip: { backgroundColor: C.primaryWash, borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 3 },
  newChipText: { color: C.primary, fontWeight: "800", fontSize: 11.5 },
  scoreText: { fontWeight: "800", fontSize: 12.5 },
  goCircle: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  goArrow: { fontWeight: "800", fontSize: 16 },
  back: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 8, marginBottom: 14 },
  backText: { fontWeight: "800", fontSize: 13.5 },
  resultCard: { alignItems: "center", borderWidth: 1, borderRadius: RADIUS.card, padding: 20, marginTop: 4, ...shadow(4) },
  resultPct: { fontFamily: FONT.heading, fontSize: 40, marginTop: 2 },
  resultScore: { fontFamily: FONT.headingMd, fontSize: 15.5, marginTop: 2 },
  resultMeta: { fontSize: 13, fontFamily: FONT.body, marginTop: 2 },
  qCard: { borderWidth: 1, borderRadius: RADIUS.tile, padding: 14, ...shadow(2) },
  qHead: { flexDirection: "row", alignItems: "flex-start", gap: 9, marginBottom: 10 },
  qNum: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", marginTop: 1 },
  qNumText: { fontWeight: "800", fontSize: 12.5 },
  qPrompt: { flex: 1, fontWeight: "800", fontSize: 15, lineHeight: 21 },
  optCol: { gap: 8 },
  optRow: { flexDirection: "row", gap: 8 },
  option: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: 13, paddingVertical: 10 },
  optDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  optDotCheck: { color: C.white, fontSize: 11, fontWeight: "800" },
  optText: { flex: 1, fontSize: 14.5, fontFamily: FONT.body },
  input: { borderWidth: 1, borderRadius: RADIUS.md, padding: 12, minHeight: 48, fontSize: 15, fontFamily: FONT.body },
  error: { color: C.dangerInk, fontWeight: "700", fontSize: 13.5, marginTop: 12, textAlign: "center" },
  primary: { width: "100%", borderRadius: RADIUS.lg, overflow: "hidden", marginTop: 16 },
  primaryGrad: { flexDirection: "row", gap: 10, height: 54, alignItems: "center", justifyContent: "center" },
  busy: { flexDirection: "row", height: 54, alignItems: "center", justifyContent: "center", backgroundColor: C.primary },
  primaryText: { color: C.white, fontFamily: FONT.headingMd, fontSize: 17 },
});
