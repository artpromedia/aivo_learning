import * as React from "react";
import { View, Text, Pressable, TextInput, ActivityIndicator, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { HomeworkAssignment } from "@mobile/shared";
import { homeworkProblemNumber, type HomeworkChatMessage, type HomeworkProblem, type HomeworkSessionStart } from "@/lib/contracts/types";
import { getTutorKeyForTutorSku, isTutorSku } from "@aivo/billing-entitlements";
import { ladderForProblem, TUTOR_SHELLS, type TutorShellDefinition } from "@aivo/lesson-shell";
import { useApp, useRouteIntent, useRouteCommand, useSessionUserId } from "@mobile/AppContext";
import { navIntent } from "@mobile/routeParity";
import { useData } from "@mobile/useData";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { useTranslations, useLocale } from "@mobile/i18n";
import { speak, stopSpeaking } from "@mobile/speak";
import { DataState } from "@mobile/components/StateKit";
import { RecoveryCard, type RecoveryKind } from "@mobile/components/RecoveryCard";
import { recoveryFor, statusFromResultEnvelope } from "@mobile/recoveryFor";
import { useUnsavedChanges } from "@mobile/components/NavChromeBits";
import { useProtectedSession } from "@mobile/focus/useProtectedSession";
import { type LearnerSupportProfile } from "@/components/home/contract";
import { useLearnerPresentationResolution } from "@mobile/presentationResolution";
import { useHomeworkItemProgress } from "@/components/learner/homework/useHomeworkItemProgress";
import {
  HOMEWORK_STATE_CHIP,
  HOMEWORK_SUMMARY_TAG,
  HintLadderCardNative,
  HomeworkBreakOverlayNative,
  HomeworkChatSheet,
  HomeworkScratchpadSheet,
} from "@mobile/components/homeworkJourney";

/**
 * Assignment-specific homework session · the W3 ONE-PROBLEM workspace
 * (docs/design-implementation/specs/w3-spec.md §5.10–§5.17) over the real
 * tutor-svc session, mirroring apps/web/src/components/learner/homework/
 * HomeworkWorkspace.tsx + HomeworkSessionClient.tsx.
 *
 * The assignmentId is CONSUMED from the RouteIntent · a specific assignment
 * link never lands on generic intake. Same contracts as the web:
 *   • api.startHomeworkSession(learnerId, assignmentId) → session + the
 *     assignment's REAL adapted problems (server-authorized: 403/404 are
 *     honest recovery states, never another child's work);
 *   • the SHARED per-item journey (@aivo/lesson-shell homework-journey) via
 *     the SAME useHomeworkItemProgress store web uses · real opened/checked/
 *     help_opened/marked_done/saved_for_later events to the progress API,
 *     the server's reducer echo adopted;
 *   • "Check my thinking" NEVER client-grades: real assignments carry no
 *     answer key, so the draft answer goes into the REAL contextual chat
 *     (api.sendHomeworkMessage) and the tutor's real reply is the feedback -
 *     no ok/retry verdict banner can render from a client-side guess;
 *   • the help ladder renders the SHARED `ladderForProblem` contract only -
 *     scaffold rung iff the problem really carries scaffolding;
 *   • api.completeHomeworkSession sends REAL counts from the shared
 *     summarizeItems · COMPLETED is claimed only on the server's 200.
 * Details (subject, problem count, upload date, status) come from the same
 * listHomework read the web homework surfaces use.
 */
export function HomeworkSession({ tablet }: { tablet?: boolean }) {
  const { goBack, canGoBack, navigate } = useApp();
  const intent = useRouteIntent("homework-session");
  const t = useTranslations("mobile.pages.homeworkSession");
  const tr = useTranslations("mobile.recovery");
  const { a11y } = useLearnerProfile();
  const { locale } = useLocale();
  const learnerId = useSessionUserId();

  // Address vs command (handoff §01.2): the ADDRESS seeds the initial record
  // so a remount via Back re-renders the entry's assignment; the
  // consumed-once COMMAND re-addresses a mounted session when a NEW delivery
  // arrives. Re-renders and duplicate deliveries never re-issue it · the
  // record survives in this screen's OWN state.
  const command = useRouteCommand("homework-session");
  const [assignmentId, setAssignmentId] = React.useState(intent?.params.assignmentId ?? "");
  React.useEffect(() => {
    if (command?.params.assignmentId) setAssignmentId(command.params.assignmentId);
  }, [command]);
  const assignments = useData<HomeworkAssignment[]>(() => api.listHomework(learnerId), [learnerId], []);

  // §10 profile deltas come from the learner's REAL profile via the D0 safe
  // resolution: a failed or slow read uses the cached envelope's profile,
  // else the SUPPORTED composition (the safer-not-less-supported default the
  // server DTO also uses). The retired `: 1` standard fallback is gone.
  const learner = useData(() => api.getLearner(learnerId), [learnerId], undefined as never);
  const resolution = useLearnerPresentationResolution(learnerId, learner);
  const profile: LearnerSupportProfile = resolution.profile ?? "supported";

  const backToHomework = () => {
    if (canGoBack) goBack();
    else navigate("homework");
  };
  const safeLearnerHome = () => navigate("home");

  // Every honest outcome of this destination renders under ONE root carrying
  // the assignment id as its record (handoff §04.2): ready / processing /
  // ingest-failed / not-found each expose a distinct id, so a device run can
  // classify a failure (fixture vs application) from the hierarchy alone.
  const wrap = (child: React.ReactNode) => (
    <View testID="homework-session-root" accessibilityValue={{ text: assignmentId }}>
      {child}
    </View>
  );

  if (!assignmentId) {
    // The intent carried no assignment id · never substitute a record.
    return wrap(
      <View testID="homework-session-notfound">
        <RecoveryCard
          kind="not-found"
          title={t("notFoundTitle")}
          body={t("notFoundBody")}
          actions={[
            { label: t("backToHomework"), onPress: backToHomework },
            { label: tr("goHome"), onPress: safeLearnerHome, kind: "secondary" },
          ]}
        />
      </View>,
    );
  }

  return wrap(
    <DataState<HomeworkAssignment[]> r={assignments} isEmpty={() => false}>
      {(list) => {
        const assignment = list.find((a) => a.id === assignmentId);
        if (!assignment) {
          // Not this learner's assignment (or deleted): honest not-found -
          // NEVER substituted with the first assignment.
          return (
            <View testID="homework-session-notfound">
              <RecoveryCard
                kind="not-found"
                title={t("notFoundTitle")}
                body={t("notFoundBody")}
                actions={[
                  { label: t("backToHomework"), onPress: backToHomework },
                  { label: tr("goHome"), onPress: safeLearnerHome, kind: "secondary" },
                ]}
              />
            </View>
          );
        }
        if (assignment.status === "PROCESSING") {
          // Ingestion still running · a polite status, not an alert, and a
          // seed-shaped signature the flows classify as FIXTURE (§03/§04.2).
          return (
            <View testID="homework-session-processing">
              <RecoveryCard
                kind="processing"
                title={t("processingTitle")}
                body={t("processingBody")}
                actions={[
                  { label: t("refresh"), onPress: assignments.reload },
                  { label: t("backToHomework"), onPress: backToHomework, kind: "secondary" },
                ]}
              />
            </View>
          );
        }
        if (assignment.status === "FAILED") {
          // The upload never processed · an APPLICATION/pipeline state, named
          // distinctly from not-found and processing (§04.2).
          return (
            <View testID="homework-session-ingest-failed">
              <RecoveryCard
                kind="server-error"
                title={t("ingestFailedTitle")}
                body={t("ingestFailedBody")}
                actions={[
                  { label: t("backToHomework"), onPress: backToHomework },
                  { label: tr("goHome"), onPress: safeLearnerHome, kind: "secondary" },
                ]}
              />
            </View>
          );
        }
        return (
          <WorkspaceBody
            assignment={assignment}
            learnerId={learnerId}
            locale={locale}
            tablet={tablet}
            profile={profile}
            hitTarget={a11y.hitTarget}
            onExit={backToHomework}
            onTutorHandoff={(tutorId) => {
              // W3 §5.17 "Keep practicing with {tutor}": enter the tutor stage
              // with a homework-mode RouteIntent · TutorStage runs the
              // canonical Adaptive Lesson Shell (ADR 0004) and prepares its
              // OWN durable session from intent.mode, so nothing is opened
              // here (the retired pre-open would only leak a session).
              navigate("stage", {
                intent: navIntent({
                  canonicalPath: `/learner/stage/${tutorId}?mode=homework`,
                  role: "learner",
                  screen: "stage",
                  params: { tutorId },
                  query: { mode: "homework" },
                  mode: "homework",
                  parentDestination: "homework",
                }),
                stageTutor: tutorId,
              });
            }}
          />
        );
      }}
    </DataState>
  );
}

/** Subject tutor from the session's real tutorSku via the canonical registry
 *  (same resolution as web's HomeworkSessionClient tutorFromSku). */
function tutorFromSku(tutorSku: string | undefined): TutorShellDefinition | null {
  if (!tutorSku || !isTutorSku(tutorSku)) return null;
  return TUTOR_SHELLS[getTutorKeyForTutorSku(tutorSku)] ?? null;
}

// The adapted-problem payload is loosely shaped (OCR output); these mirror the
// web workspace's field preferences exactly (HomeworkWorkspace.tsx).
function problemText(p: HomeworkProblem): string {
  // tutor-svc falls back to RAW OCR problems (plain strings) when adaptation
  // fails · a string row is a real problem, not an empty one.
  if (typeof p === "string") return p;
  return String(p.adapted ?? p.problem_text ?? p.original ?? p.text ?? "");
}
function problemChoices(p: HomeworkProblem): string[] {
  if (typeof p === "string") return [];
  const c = p.choices?.length ? p.choices : p.extracted_choices;
  return Array.isArray(c) ? c.map(String).filter((s) => s.trim().length > 0) : [];
}

function WorkspaceBody({
  assignment, learnerId, locale, tablet, profile, hitTarget, onExit, onTutorHandoff,
}: {
  assignment: HomeworkAssignment;
  learnerId: string;
  locale: string;
  tablet?: boolean;
  profile: LearnerSupportProfile;
  hitTarget: number;
  onExit: () => void;
  onTutorHandoff: (tutorId: string) => void;
}) {
  const t = useTranslations("mobile.pages.homeworkSession");
  const tr = useTranslations("mobile.recovery");
  const tw = useTranslations("homeworkHelper.workspace");
  const tl = useTranslations("homeworkHelper.chatPanel");
  const tx = useTranslations("homeworkHelper.exitScreen");
  const tsum = useTranslations("homeworkHelper.summaryScreen");
  const tp = useTranslations("homeworkHelper.presym");
  const ths = useTranslations("homeworkHelper.session");

  const [session, setSession] = React.useState<HomeworkSessionStart | null>(null);
  const [startError, setStartError] = React.useState<{ kind: RecoveryKind; message: string | null; ref: string | null } | null>(null);
  const [starting, setStarting] = React.useState(false);

  const presym = profile === "pre_symbolic";
  const nonverbal = profile === "non_verbal";

  const problems = React.useMemo(
    () => (session?.adaptedProblems ?? []).filter((p) => problemText(p).trim().length > 0),
    [session],
  );
  const total = problems.length;
  const tutor = tutorFromSku(session?.tutorSku);
  const tutorName = tutor?.name ?? null;

  // The SAME per-item store web's workspace uses (shared reducer mirror +
  // real item events to the progress API, server echo adopted).
  const store = useHomeworkItemProgress(learnerId, assignment.id, total);

  const [index, setIndex] = React.useState(0);
  const [ready, setReady] = React.useState(false);
  const [subview, setSubview] = React.useState<null | "break" | "exit">(null);
  const [scratchOpen, setScratchOpen] = React.useState(false);

  // Answer DRAFTS · a selection/typed text is never graded, only reviewed.
  const [picks, setPicks] = React.useState<Record<number, number>>({});
  const [typed, setTyped] = React.useState<Record<number, string>>({});
  const [needAnswerNudge, setNeedAnswerNudge] = React.useState(false);

  // Help ladder (shared machine; per-item max step persists via the store).
  const [hintOpen, setHintOpen] = React.useState(false);
  const [hintStep, setHintStep] = React.useState(1);

  // Real contextual chat.
  const [chatOpen, setChatOpen] = React.useState(false);
  const [messages, setMessages] = React.useState<HomeworkChatMessage[]>([]);
  const [composer, setComposer] = React.useState("");
  const [thinking, setThinking] = React.useState(false);
  const [chatError, setChatError] = React.useState(false);
  const [checkSentFor, setCheckSentFor] = React.useState<number | null>(null);

  // Completion · real counts only, claimed only on the server's 200.
  const [finishing, setFinishing] = React.useState(false);
  const [finishError, setFinishError] = React.useState(false);
  const [finished, setFinished] = React.useState<{
    xpEarned?: number;
    states: ReturnType<typeof store.stateOf>[];
    counts: { done: number; tried: number; gotHelp: number; savedForLater: number };
  } | null>(null);

  // A live chat exchange is work in progress: arm the shared unsaved guard so
  // hardware Back asks before leaving (server keeps the transcript, but the
  // on-screen thread is not restored · same as the web client).
  useUnsavedChanges("homework-session", messages.length > 0 && !finished, t("leaveGuard"));

  // AIVO Focus (Phase 14): protect the homework session per policy.
  const focus = useProtectedSession({
    sessionType: "homework",
    learnerId,
    sessionRef: session?.sessionId ?? null,
    active: session !== null && !finished,
  });
  React.useEffect(() => {
    if (finished) void focus.complete();
  }, [finished, focus]);
  const exitSession = React.useCallback(() => {
    // Release focus BEFORE navigating so the guard lets the exit through.
    void focus.exit().finally(onExit);
  }, [focus, onExit]);

  React.useEffect(() => () => stopSpeaking(), []);

  const start = React.useCallback(async () => {
    setStarting(true);
    setStartError(null);
    const r = await api.startHomeworkSession(learnerId, assignment.id);
    setStarting(false);
    if (r.status === "success" && r.data) {
      setSession(r.data);
      return;
    }
    // Preserve the typed failure: a 403 renders forbidden recovery, a 404
    // not-found, a 5xx server-error with the correlation ref · never one
    // generic dead end that erases the API envelope. RBAC holds: no other
    // assignment is ever substituted.
    const status = statusFromResultEnvelope(r);
    const kind = recoveryFor({
      status: status ?? undefined,
      offline: r.error?.code === "SERVICE_UNREACHABLE" || r.error?.code === "NETWORK",
      conflictKind: "conflict",
    });
    setStartError({ kind, message: r.error?.message ?? null, ref: r.error?.ref ?? null });
  }, [learnerId, assignment.id]);

  React.useEffect(() => { void start(); }, [start]);

  // §5.16 resume: land on the item the progress rows say was in flight, then
  // fire a real "opened" for every item the learner actually lands on.
  React.useEffect(() => {
    if (store.hydrated && total > 0 && !ready) {
      setIndex(store.resumeIndex());
      setReady(true);
    }
  }, [store, total, ready]);
  const lastOpenedRef = React.useRef<number | null>(null);
  React.useEffect(() => {
    if (!ready || total === 0) return;
    if (lastOpenedRef.current === index) return;
    lastOpenedRef.current = index;
    store.send(index, "opened");
  }, [ready, index, total, store]);

  const problem = problems[index];
  const text = problem ? problemText(problem) : "";
  const rawChoices = problem ? problemChoices(problem) : [];
  // §10: Non-Verbal renders only the first two choices.
  const choices = nonverbal ? rawChoices.slice(0, 2) : rawChoices;
  // Presym: giant picture-choice buttons for ≤2-choice problems (W3 §10).
  const presymPictureMode = presym && rawChoices.length > 0 && rawChoices.length <= 2;
  const ladder = React.useMemo(
    () => ladderForProblem(!!problem?.scaffolding?.trim()),
    [problem],
  );
  const questionNumber = index + 1;

  const goTo = (next: number) => {
    if (next < 0 || next >= total || next === index) return;
    setIndex(next);
    setHintOpen(false);
    setNeedAnswerNudge(false);
  };

  const draftAnswer = (): string | null => {
    const pick = picks[index];
    if (typeof pick === "number" && choices[pick] != null) return choices[pick];
    const typedText = (typed[index] ?? "").trim();
    return typedText || null;
  };

  const sendChatTurn = async (visibleText: string, opts: { isCheck: boolean }) => {
    if (thinking || !session) return;
    const requestIndex = index;
    const requestQuestionNumber = questionNumber;
    setChatError(false);
    setThinking(true);
    setMessages((m) => [...m, { role: "user", content: visibleText }]);
    const res = await api.sendHomeworkMessage(session.sessionId, visibleText, locale, {
      currentProblemNumber: homeworkProblemNumber(problem, questionNumber),
    });
    setThinking(false);
    if (res.status === "success" && res.data?.response) {
      const gated = res.data.integrityGated === true;
      const policyOutcome = res.data.policyOutcome;
      setMessages((m) => [...m, {
        role: "assistant",
        content: res.data!.response,
        problemNumber: requestQuestionNumber,
        ...(gated ? { integrityGated: true } : {}),
        ...(policyOutcome ? { policyOutcome } : {}),
        ...(res.data!.answerWithheld ? { answerWithheld: true as const } : {}),
        ...(res.data!.rung ? { rung: res.data!.rung } : {}),
      }]);
      if (opts.isCheck) setCheckSentFor(requestIndex);
      else store.send(requestIndex, "help_opened", store.hintStepOf(requestIndex) || undefined);
    } else {
      // Honest failure: put the message back in the composer, nothing is lost
      // and nothing pretends to have been answered.
      setMessages((m) => m.slice(0, -1));
      setComposer(visibleText);
      setChatError(true);
      if (opts.isCheck) setCheckSentFor(null);
    }
  };

  /**
   * "Check my thinking" · NEVER a client-side verdict. The draft answer goes
   * into the real chat as a structured message; the tutor's real reply is
   * the feedback.
   */
  const checkMyThinking = () => {
    const answer = draftAnswer();
    if (!answer) {
      setNeedAnswerNudge(true);
      return;
    }
    setNeedAnswerNudge(false);
    store.send(index, "checked");
    setChatOpen(true);
    void sendChatTurn(tl("checkMessage", { n: questionNumber, answer }), { isCheck: true });
  };

  const openLadder = () => {
    const step = Math.max(1, Math.min(store.hintStepOf(index) || 1, ladder.length));
    setHintStep(step);
    setHintOpen(true);
    store.send(index, "help_opened", step);
  };
  const ladderNext = () => {
    const step = Math.min(hintStep + 1, ladder.length);
    setHintStep(step);
    store.send(index, "help_opened", step);
  };

  const finish = async () => {
    if (finishing || !session || finished) return;
    setFinishError(false);
    setFinishing(true);
    const summary = store.summary();
    const r = await api.completeHomeworkSession(session.sessionId, {
      problemsAttempted: summary.tried,
      problemsCompleted: summary.done,
    });
    setFinishing(false);
    // COMPLETED is claimed only on the server's 200 · never locally.
    if (r.status === "success") {
      setFinished({
        xpEarned: r.data?.xpEarned,
        states: problems.map((_, i) => store.stateOf(i)),
        counts: {
          done: summary.done,
          tried: summary.tried,
          gotHelp: summary.gotHelp,
          savedForLater: summary.savedForLater,
        },
      });
    } else {
      setFinishError(true);
    }
  };

  const minH = Math.max(48, hitTarget);
  const wide = !!tablet;

  /* ----------------------------- start states ----------------------------- */
  if (starting) {
    return (
      <View style={tablet ? { maxWidth: 760 } : undefined}>
        <View style={[s.loading, s.card]}>
          <ActivityIndicator color={C.primary} />
          <Text style={s.loadingText}>{t("starting")}</Text>
        </View>
      </View>
    );
  }
  if (startError) {
    return (
      <RecoveryCard
        kind={startError.kind}
        title={t("startErrorTitle")}
        body={startError.message ?? t("startError")}
        supportRef={
          (startError.kind === "server-error" || startError.kind === "upstream-unavailable") && startError.ref
            ? tr("supportRef", { ref: startError.ref })
            : null
        }
        actions={[
          ...(startError.kind === "forbidden" || startError.kind === "not-found"
            ? []
            : [{ label: t("retry"), onPress: () => void start() }]),
          { label: t("backToHomework"), onPress: exitSession, kind: "secondary" as const },
        ]}
      />
    );
  }
  if (!session) return null;

  if (total === 0) {
    // The session started but carries no readable problems · honest empty
    // state (same truth rule as web's HomeworkSessionClient EmptyState).
    return (
      <View testID="homework-session-empty">
        <RecoveryCard
          kind="not-found"
          title={ths("emptyTitle")}
          body={ths("emptyBody")}
          actions={[{ label: ths("backToUpload"), onPress: exitSession }]}
        />
      </View>
    );
  }

  /* ----------------------------- §5.17 summary ---------------------------- */
  if (finished) {
    return (
      <View style={tablet ? { maxWidth: 640 } : undefined} testID="homework-summary">
        <Text style={s.summaryTitle} accessibilityRole="header">{tsum("title")}</Text>
        <Text style={s.summarySub}>{tsum("sub")}</Text>
        <View style={{ gap: 8, marginTop: 14 }} accessibilityLabel={tsum("rowsLabel")}>
          {finished.states.map((state, i) => {
            const tag = HOMEWORK_SUMMARY_TAG[state];
            return (
              <View key={i} style={[s.summaryRow, s.card]}>
                <View style={s.summaryNum}>
                  <Text style={s.summaryNumText}>{i + 1}</Text>
                </View>
                <Text style={s.summaryText} numberOfLines={1}>{problemText(problems[i])}</Text>
                <View style={[s.tagPill, { backgroundColor: tag.bg, borderColor: tag.border }]}>
                  <Text style={[s.tagPillText, { color: tag.fg }]}>{tsum(`tag.${state}`)}</Text>
                </View>
              </View>
            );
          })}
        </View>
        <View style={s.countRow} testID="homework-summary-counts">
          {(
            [
              ["countDone", finished.counts.done],
              ["countTried", finished.counts.tried],
              ["countHelp", finished.counts.gotHelp],
              ["countLater", finished.counts.savedForLater],
            ] as const
          ).map(([key, count]) => (
            <View key={key} style={s.countPill}>
              <Text style={s.countPillText}>{tsum(key, { count })}</Text>
            </View>
          ))}
          {typeof finished.xpEarned === "number" && finished.xpEarned > 0 ? (
            <View style={[s.countPill, { backgroundColor: C.sessionSavedBg, borderColor: C.sessionSavedBorder }]}>
              <Text style={[s.countPillText, { color: C.sessionSavedFg }]}>{tsum("xp", { xp: finished.xpEarned })}</Text>
            </View>
          ) : null}
        </View>
        <Pressable onPress={exitSession} accessibilityRole="button" style={[s.primary, shadowPurple(12), { marginTop: 18 }]}>
          <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: minH }]}>
            <Text style={s.primaryText}>{tsum("more")}</Text>
          </LinearGradient>
        </Pressable>
        {tutor ? (
          <Pressable
            onPress={() => onTutorHandoff(tutor.slug)}
            accessibilityRole="button"
            testID="homework-keep-practicing"
            style={[s.softBtn, { minHeight: minH, marginTop: 10, borderColor: C.primaryBorderLight, backgroundColor: C.sessionResumedBg }]}
          >
            <Text style={[s.softBtnText, { color: C.sessionCompleteFg }]}>{tw("ask", { name: tutor.name })}</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  /* ---------------------------- §5.15 save & exit -------------------------- */
  if (subview === "exit") {
    const summary = store.summary();
    const saved = store.persisted !== false;
    return (
      <View style={[s.exitCard, s.card]} testID="homework-exit">
        <Text style={{ fontSize: 40 }} accessibilityElementsHidden>💾</Text>
        <Text style={[s.exitTitle, { color: saved ? C.sessionSavedFg : C.sessionOfflineFg }]} accessibilityRole="header">
          {saved ? tx("savedTitle") : tx("unsavedTitle")}
        </Text>
        <View style={s.statePill}>
          <Text style={s.statePillText}>
            {tx("statePill", { n: questionNumber, done: summary.done, later: summary.savedForLater })}
          </Text>
        </View>
        <Text style={s.exitBody}>{saved ? tx("savedBody") : tx("unsavedBody")}</Text>
        <Pressable onPress={exitSession} accessibilityRole="button" testID="homework-exit-confirm" style={[s.primary, shadowPurple(10), { alignSelf: "stretch" }]}>
          <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: minH }]}>
            <Text style={s.primaryText}>{tx("backToHomework")}</Text>
          </LinearGradient>
        </Pressable>
        <Pressable onPress={() => setSubview(null)} accessibilityRole="button" style={[s.softBtn, { minHeight: minH, alignSelf: "stretch" }]}>
          <Text style={s.softBtnText}>{tx("keepWorking")}</Text>
        </Pressable>
      </View>
    );
  }

  /* ------------------------------- workspace ------------------------------ */
  const currentState = store.stateOf(index);
  const currentChip = HOMEWORK_STATE_CHIP[currentState];

  return (
    <View style={tablet ? { maxWidth: 760 } : undefined} testID="homework-workspace">
      {subview === "break" ? (
        <HomeworkBreakOverlayNative
          onResume={() => setSubview(null)}
          onStop={() => setSubview("exit")}
          hitTarget={hitTarget}
        />
      ) : null}
      {scratchOpen ? (
        <HomeworkScratchpadSheet assignmentId={assignment.id} onClose={() => setScratchOpen(false)} hitTarget={hitTarget} />
      ) : null}
      {chatOpen && !presym ? (
        <HomeworkChatSheet
          tutorName={tutorName}
          questionNumber={questionNumber}
          helpStep={store.hintStepOf(index)}
          messages={messages}
          thinking={thinking}
          chatError={chatError}
          composer={composer}
          onComposerChange={setComposer}
          onSend={() => {
            const value = composer.trim();
            if (!value) return;
            setComposer("");
            void sendChatTurn(value, { isCheck: false });
          }}
          onClose={() => setChatOpen(false)}
          hitTarget={hitTarget}
        />
      ) : null}

      <Pressable onPress={() => setSubview("exit")} accessibilityRole="button" testID="homework-session-save-exit" style={[s.back, s.card, { minHeight: 44 }]}>
        <Text style={s.backText}>←  {t("saveExit")}</Text>
      </Pressable>

      <Text style={[s.title, tablet && { fontSize: 30 }]} accessibilityRole="header">
        {t("title", { subject: assignment.detectedSubject || assignment.subject })}
      </Text>
      <Text style={s.meta}>
        {t("meta", { count: assignment.problemCount, date: new Date(assignment.createdAt).toDateString() })}
        {tutorName ? ` · ${tutorName}` : ""}
      </Text>

      {store.hadPriorWork ? (
        <View style={s.resumeBanner} accessibilityLiveRegion="polite" testID="homework-resume-banner">
          <Text style={s.resumeBannerText}>👋 {tw("resumeBanner")}</Text>
        </View>
      ) : null}

      {/* §5.10-A worksheet panel: real per-item states, glyph AND text. */}
      <View accessibilityLabel={tw("worksheetLabel")} testID="homework-session-problems" style={{ marginTop: 12 }}>
        {wide ? <Text style={s.worksheetTitle}>{tw("worksheetTitle")}</Text> : null}
        <View style={s.chipWrap}>
          {problems.map((_, i) => {
            const state = store.stateOf(i);
            const chip = HOMEWORK_STATE_CHIP[state];
            const current = i === index;
            return (
              <Pressable
                key={i}
                onPress={() => goTo(i)}
                accessibilityRole="button"
                accessibilityLabel={tw("goToItem", { n: i + 1 })}
                accessibilityState={{ selected: current }}
                testID={`homework-item-chip-${i}`}
                style={[
                  s.itemChip,
                  { minHeight: 44 },
                  current
                    ? { borderWidth: 1.5, borderColor: C.primary, backgroundColor: C.primaryWashDeep }
                    : { borderWidth: 1, borderColor: C.warmCardBorder, backgroundColor: "#FFFFFF" },
                ]}
              >
                <Text style={[s.itemChipLabel, { color: current ? C.sessionCompleteFg : C.warmInk }]}>
                  {tw("itemLabel", { n: i + 1 })}
                </Text>
                <View style={[s.itemStatePill, !current && { backgroundColor: chip.bg }]}>
                  <Text style={[s.itemStateText, { color: current ? C.sessionCompleteFg : chip.fg }]}>
                    {current ? tw("state.now") : tw(`state.${state}`)}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Pre-Symbolic caregiver note (W3 §5.10-B). */}
      {presym ? (
        <View style={s.caregiverNote} testID="homework-presym-note">
          <Text style={s.caregiverNoteText}>{presymPictureMode ? tp("caregiverNote") : tp("caregiverNoteOpen")}</Text>
        </View>
      ) : null}

      {/* Question card · one problem at a time over the real session. */}
      <View style={[s.questionCard, s.card]}>
        <View style={s.questionStrip} accessibilityElementsHidden />
        <View style={s.questionHead}>
          <Text style={s.questionEyebrow}>{tw("questionCount", { n: questionNumber, m: total })}</Text>
          <View style={s.fromWorksheetPill}>
            <Text style={s.fromWorksheetText}>{tw("fromWorksheet")}</Text>
          </View>
          {currentState !== "not_seen" ? (
            <View style={[s.itemStatePill, { backgroundColor: currentChip.bg, borderWidth: 1, borderColor: currentChip.border }]}>
              <Text style={[s.itemStateText, { color: currentChip.fg }]}>{tw(`state.${currentState}`)}</Text>
            </View>
          ) : null}
          {!presym ? (
            <Pressable
              onPress={() => speak(text)}
              accessibilityRole="button"
              accessibilityLabel={tw("readAloud")}
              style={s.readAloudBtn}
            >
              <Text style={{ fontSize: 15 }}>🔊</Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={[s.problemText, presym && { fontSize: 24, lineHeight: 32 }]} testID="homework-problem-text">
          {text}
        </Text>
        {presym && problem?.parent_guide ? <Text style={s.parentGuide}>{problem.parent_guide}</Text> : null}
        <Text style={s.adaptedNote}>{tw("adaptedNote")}</Text>
      </View>

      {/* Answers · a selection is a DRAFT, never graded here. */}
      {presymPictureMode ? (
        <View accessibilityLabel={tp("answerLabel")} style={s.presymGrid}>
          {rawChoices.map((choice, ci) => {
            const selected = picks[index] === ci;
            return (
              <Pressable
                key={ci}
                onPress={() => {
                  setPicks((p) => ({ ...p, [index]: ci }));
                  // Presym picks speak the choice and count as a real try.
                  speak(choice);
                  store.send(index, "checked");
                }}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                testID={`homework-presym-choice-${ci}`}
                style={[s.presymChoice, { borderColor: selected ? C.primary : C.warmControlBorder }]}
              >
                <Text style={s.presymChoiceText}>{choice}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : !presym && choices.length > 0 ? (
        <View accessibilityLabel={tw("answerLabel")} style={{ gap: 10, marginTop: 14 }} testID="homework-choices">
          {choices.map((choice, ci) => {
            const selected = picks[index] === ci;
            return (
              <Pressable
                key={ci}
                onPress={() => {
                  setPicks((p) => ({ ...p, [index]: ci }));
                  setNeedAnswerNudge(false);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={[
                  s.choiceBtn,
                  { minHeight: Math.max(54, hitTarget) },
                  selected
                    ? { borderWidth: 2, borderColor: C.primary, backgroundColor: C.primaryWashDeep }
                    : { borderWidth: 1.5, borderColor: C.warmControlBorder, backgroundColor: "#FFFFFF" },
                ]}
              >
                <Text style={[s.choiceText, { color: selected ? C.sessionCompleteFg : C.warmInk }]}>{choice}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : !presym ? (
        <View style={{ marginTop: 14 }}>
          <Text style={s.typedLabel}>{tw("typedAnswerLabel")}</Text>
          <TextInput
            value={typed[index] ?? ""}
            onChangeText={(v) => {
              setTyped((m) => ({ ...m, [index]: v }));
              setNeedAnswerNudge(false);
            }}
            placeholder={tw("typedAnswerPlaceholder")}
            placeholderTextColor={C.warmInkFaint}
            accessibilityLabel={tw("typedAnswerLabel")}
            style={s.typedInput}
            testID="homework-typed-answer"
          />
        </View>
      ) : null}

      {/* Presym: hear it again via the real mobile speech seam. */}
      {presym ? (
        <Pressable
          onPress={() => speak(text)}
          accessibilityRole="button"
          testID="homework-presym-hear"
          style={[s.hearAgain, { minHeight: Math.max(64, hitTarget) }]}
        >
          <Text style={s.hearAgainText}>{tp("hearAgain")}</Text>
        </Pressable>
      ) : null}

      {/* Honest check status · a nudge or a neutral confirmation, NEVER a verdict. */}
      <View accessibilityLiveRegion="polite" style={{ marginTop: 10 }}>
        {needAnswerNudge ? (
          <Text style={s.nudgeText} testID="homework-check-nudge">{tw("checkNeedAnswer")}</Text>
        ) : null}
        {checkSentFor === index ? (
          <View style={s.checkSent} testID="homework-check-sent">
            <Text style={s.checkSentText}>
              {tutorName ? tw("checkSent", { name: tutorName }) : tw("checkSentGeneric")}
            </Text>
          </View>
        ) : null}
      </View>

      {/* §5.11 help ladder · shared contract, kinds rendered truthfully. */}
      {hintOpen && !presym && problem ? (
        <View style={{ marginTop: 12 }}>
          <HintLadderCardNative
            steps={ladder}
            step={hintStep}
            problemText={text}
            scaffolding={problem.scaffolding}
            onReadAloud={() => speak(text)}
            onNext={ladderNext}
            onReview={() => {
              setChatOpen(true);
              setHintOpen(false);
            }}
            onTryNow={() => setHintOpen(false)}
            hitTarget={hitTarget}
          />
        </View>
      ) : null}

      {/* Per-item navigation + learner decisions (real events only). */}
      <View style={s.navRow}>
        <Pressable
          onPress={() => goTo(index - 1)}
          disabled={index === 0}
          accessibilityRole="button"
          style={[s.softBtn, { minHeight: 44 }, index === 0 && s.dim]}
        >
          <Text style={s.softBtnText}>←  {tw("prev")}</Text>
        </Pressable>
        <Pressable
          onPress={() => goTo(index + 1)}
          disabled={index >= total - 1}
          accessibilityRole="button"
          style={[s.softBtn, { minHeight: 44 }, index >= total - 1 && s.dim]}
        >
          <Text style={s.softBtnText}>{tw("next")}  →</Text>
        </Pressable>
      </View>
      {!presym ? (
        <View style={s.navRow}>
          <Pressable
            onPress={() => {
              store.send(index, "saved_for_later");
              if (index < total - 1) goTo(index + 1);
            }}
            accessibilityRole="button"
            testID="homework-save-later"
            style={[s.laterBtn, { minHeight: 44 }]}
          >
            <Text style={s.laterBtnText}>{tw("saveForLater")}</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              store.send(index, "marked_done");
              if (index < total - 1) goTo(index + 1);
            }}
            accessibilityRole="button"
            testID="homework-mark-done"
            style={[s.doneBtn, { minHeight: 44 }]}
          >
            <Text style={s.doneBtnText}>{tw("markDone")}</Text>
          </Pressable>
        </View>
      ) : null}

      {finishError ? (
        <Text style={s.error} accessibilityLiveRegion="polite">{ths("finishError")}</Text>
      ) : null}

      {/* §5.10-C action bar. Presym keeps only break + exit (W3 §10). */}
      <View style={s.actionBar}>
        {!presym ? (
          <>
            <Pressable onPress={checkMyThinking} disabled={thinking} accessibilityRole="button" testID="homework-check" style={[s.primary, shadowPurple(10), thinking && s.dim]}>
              <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: minH }]}>
                <Text style={s.primaryText}>{tw("check")}</Text>
              </LinearGradient>
            </Pressable>
            <View style={s.actionRow}>
              <Pressable onPress={openLadder} accessibilityRole="button" testID="homework-help" style={[s.helpBtn, { minHeight: minH }]}>
                <Text style={s.helpBtnText}>{tw("help")}</Text>
              </Pressable>
              <Pressable onPress={() => setChatOpen(true)} accessibilityRole="button" testID="homework-ask" style={[s.askBtn, { minHeight: minH }]}>
                <Text style={s.askBtnText}>{tutorName ? tw("ask", { name: tutorName }) : tw("askGeneric")}</Text>
              </Pressable>
            </View>
            <View style={s.actionRow}>
              <Pressable onPress={() => setScratchOpen(true)} accessibilityRole="button" testID="homework-scratchpad-open" style={[s.softBtn, { minHeight: minH, flex: 1 }]}>
                <Text style={[s.softBtnText, { color: C.primaryDark }]}>{tw("scratchpad")}</Text>
              </Pressable>
              <Pressable onPress={() => setSubview("break")} accessibilityRole="button" testID="homework-break-open" style={[s.breakBtn, { minHeight: minH }]}>
                <Text style={s.breakBtnText}>{tw("breakBtn")}</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <View style={s.actionRow}>
            <Pressable onPress={() => setSubview("break")} accessibilityRole="button" testID="homework-break-open" style={[s.breakBtn, { minHeight: minH, flex: 1 }]}>
              <Text style={s.breakBtnText}>{tw("breakBtn")}</Text>
            </Pressable>
            <Pressable onPress={() => setSubview("exit")} accessibilityRole="button" style={[s.softBtn, { minHeight: minH, flex: 1 }]}>
              <Text style={s.softBtnText}>{tablet ? tw("exit") : tw("exitShort")}</Text>
            </Pressable>
          </View>
        )}
        {!presym ? (
          finishing ? (
            <View style={[s.primary, s.busy, shadowPurple(10), { minHeight: minH }]}>
              <ActivityIndicator color="#fff" />
              <Text style={s.primaryText}>  {ths("finishing")}</Text>
            </View>
          ) : (
            <Pressable onPress={() => void finish()} accessibilityRole="button" testID="homework-all-done" style={[s.allDoneBtn, { minHeight: minH }]}>
              <Text style={s.allDoneText}>{tw("allDone")}</Text>
            </Pressable>
          )
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: C.warmCardBorder },
  back: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 8, marginBottom: 14 },
  backText: { fontWeight: "800", fontSize: 13.5, color: C.primary, fontFamily: FONT.body },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.warmInk },
  meta: { fontSize: 13, fontFamily: FONT.body, marginTop: 2, color: C.warmInkSoft },
  loading: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: RADIUS.lg, padding: 16 },
  loadingText: { fontWeight: "700", fontSize: 13.5, color: C.warmInkSoft, fontFamily: FONT.body },

  resumeBanner: { marginTop: 12, backgroundColor: C.sessionResumedBg, borderWidth: 1.5, borderColor: C.sessionResumedBorder, borderRadius: RADIUS.lg, paddingHorizontal: 13, paddingVertical: 10 },
  resumeBannerText: { fontSize: 12.5, fontWeight: "700", color: C.sessionResumedFg, fontFamily: FONT.body },

  worksheetTitle: { fontSize: 10.5, fontWeight: "800", letterSpacing: 0.7, textTransform: "uppercase", color: C.warmInkSoft, marginBottom: 6, fontFamily: FONT.body },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  itemChip: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 11, paddingHorizontal: 10, paddingVertical: 6 },
  itemChipLabel: { fontSize: 12, fontWeight: "800", fontFamily: FONT.body },
  itemStatePill: { borderRadius: RADIUS.pill, paddingHorizontal: 7, paddingVertical: 2 },
  itemStateText: { fontSize: 10.5, fontWeight: "800", fontFamily: FONT.body },

  caregiverNote: { marginTop: 12, backgroundColor: C.sessionResumedBg, borderWidth: 1.5, borderColor: C.sessionResumedBorder, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 11 },
  caregiverNoteText: { fontSize: 12.5, fontWeight: "700", lineHeight: 19, color: C.sessionResumedFg, fontFamily: FONT.body },

  questionCard: { marginTop: 12, borderRadius: 20, padding: 16, overflow: "hidden", ...shadow(3) },
  questionStrip: { position: "absolute", top: 0, left: 0, right: 0, height: 5, backgroundColor: C.primary, opacity: 0.85 },
  questionHead: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 4 },
  questionEyebrow: { fontSize: 11.5, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase", color: C.primaryDeep, fontFamily: FONT.body },
  fromWorksheetPill: { backgroundColor: C.sessionOfflineBg, borderRadius: RADIUS.pill, paddingHorizontal: 8, paddingVertical: 2 },
  fromWorksheetText: { fontSize: 11, fontWeight: "800", color: C.sessionOfflineFg, fontFamily: FONT.body },
  readAloudBtn: { marginLeft: "auto", width: 44, height: 44, borderRadius: RADIUS.pill, borderWidth: 1.5, borderColor: C.warmControlBorder, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF" },
  problemText: { marginTop: 10, fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 20, lineHeight: 27, color: C.warmInk },
  parentGuide: { marginTop: 8, fontSize: 12.5, fontWeight: "600", lineHeight: 19, color: C.warmInkSoft, fontFamily: FONT.body },
  adaptedNote: { marginTop: 8, fontSize: 12.5, fontWeight: "600", color: C.warmInkSoft, fontFamily: FONT.body },

  presymGrid: { flexDirection: "row", flexWrap: "wrap", gap: 14, marginTop: 14 },
  presymChoice: { flexGrow: 1, flexBasis: "40%", minHeight: 160, borderWidth: 4, borderRadius: 24, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", padding: 14 },
  presymChoiceText: { fontFamily: FONT.heading, fontWeight: "600", fontSize: 24, color: C.warmInk, textAlign: "center" },
  hearAgain: { marginTop: 12, borderWidth: 2, borderColor: C.warmControlBorder, borderRadius: 20, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  hearAgainText: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 19, color: C.warmInkSoft },

  choiceBtn: { borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, justifyContent: "center" },
  choiceText: { fontSize: 14.5, fontWeight: "800", fontFamily: FONT.body },
  typedLabel: { fontSize: 12.5, fontWeight: "800", color: C.warmInkSoft, fontFamily: FONT.body },
  typedInput: { marginTop: 6, borderWidth: 1.5, borderColor: C.warmControlBorder, borderRadius: 14, backgroundColor: "#FFFFFF", paddingHorizontal: 14, paddingVertical: 12, fontSize: 14.5, fontWeight: "600", color: C.warmInk, fontFamily: FONT.body },

  nudgeText: { fontSize: 13, fontWeight: "700", color: C.sessionOfflineFg, fontFamily: FONT.body },
  checkSent: { backgroundColor: C.sessionResumedBg, borderWidth: 1, borderColor: C.sessionResumedBorder, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 10 },
  checkSentText: { fontSize: 13, fontWeight: "700", color: C.sessionResumedFg, fontFamily: FONT.body },

  navRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  softBtn: { borderWidth: 1.5, borderColor: C.warmControlBorder, backgroundColor: "#FFFFFF", borderRadius: RADIUS.pill, paddingHorizontal: 15, alignItems: "center", justifyContent: "center" },
  softBtnText: { fontSize: 12.5, fontWeight: "800", color: C.warmInkSoft, fontFamily: FONT.body },
  laterBtn: { borderWidth: 1.5, borderColor: C.sessionOfflineBorder, backgroundColor: C.sessionOfflineBg, borderRadius: RADIUS.pill, paddingHorizontal: 15, alignItems: "center", justifyContent: "center" },
  laterBtnText: { fontSize: 12.5, fontWeight: "800", color: C.sessionOfflineFg, fontFamily: FONT.body },
  doneBtn: { borderWidth: 1.5, borderColor: C.sessionSavedBorder, backgroundColor: C.sessionSavedBg, borderRadius: RADIUS.pill, paddingHorizontal: 15, alignItems: "center", justifyContent: "center" },
  doneBtnText: { fontSize: 12.5, fontWeight: "800", color: C.sessionSavedFg, fontFamily: FONT.body },
  dim: { opacity: 0.45 },

  actionBar: { marginTop: 16, gap: 10 },
  actionRow: { flexDirection: "row", gap: 8 },
  helpBtn: { flex: 1, borderWidth: 1.5, borderColor: C.warnBorder, backgroundColor: C.warnWashCream, borderRadius: RADIUS.pill, paddingHorizontal: 12, alignItems: "center", justifyContent: "center" },
  helpBtnText: { fontSize: 13, fontWeight: "800", color: C.sessionSavingFg, fontFamily: FONT.body },
  askBtn: { flex: 1, borderWidth: 1.5, borderColor: C.primaryBorderLight, backgroundColor: C.sessionResumedBg, borderRadius: RADIUS.pill, paddingHorizontal: 12, alignItems: "center", justifyContent: "center" },
  askBtnText: { fontSize: 13, fontWeight: "800", color: C.sessionCompleteFg, fontFamily: FONT.body },
  breakBtn: { borderWidth: 1.5, borderColor: C.calmBorder, backgroundColor: C.calmBg, borderRadius: RADIUS.pill, paddingHorizontal: 16, alignItems: "center", justifyContent: "center" },
  breakBtnText: { fontSize: 13, fontWeight: "800", color: C.calmFg, fontFamily: FONT.body },
  allDoneBtn: { borderWidth: 1.5, borderColor: C.sessionSavedBorder, backgroundColor: C.sessionSavedBg, borderRadius: RADIUS.pill, alignItems: "center", justifyContent: "center" },
  allDoneText: { fontSize: 14, fontWeight: "800", color: C.sessionSavedFg, fontFamily: FONT.body },

  error: { color: C.dangerInk, fontWeight: "700", fontSize: 13, marginTop: 10, textAlign: "center", fontFamily: FONT.body },
  primary: { width: "100%", borderRadius: RADIUS.lg, overflow: "hidden" },
  primaryGrad: { flexDirection: "row", gap: 10, alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
  busy: { flexDirection: "row", alignItems: "center", justifyContent: "center", backgroundColor: C.primary },
  primaryText: { color: "#fff", fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16 },

  exitCard: { alignItems: "center", gap: 10, borderRadius: 20, padding: 22, ...shadow(4) },
  exitTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, textAlign: "center" },
  statePill: { backgroundColor: C.warmSoftBg, borderWidth: 1, borderColor: C.warmSoftBorder, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 8 },
  statePillText: { fontSize: 13, fontWeight: "700", color: C.warmInkSoft, fontFamily: FONT.body },
  exitBody: { fontSize: 13.5, fontWeight: "600", lineHeight: 20, color: C.warmInkSoft, textAlign: "center", fontFamily: FONT.body },

  summaryTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.warmInk },
  summarySub: { fontSize: 13, fontWeight: "700", color: C.warmInkSoft, marginTop: 2, fontFamily: FONT.body },
  summaryRow: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 10 },
  summaryNum: { width: 28, height: 28, borderRadius: 8, backgroundColor: C.warnWashSand, alignItems: "center", justifyContent: "center" },
  summaryNumText: { fontSize: 12.5, fontWeight: "800", color: C.warmInk, fontFamily: FONT.body },
  summaryText: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: "700", color: C.warmInk, fontFamily: FONT.body },
  tagPill: { borderWidth: 1, borderRadius: RADIUS.pill, paddingHorizontal: 9, paddingVertical: 3 },
  tagPillText: { fontSize: 11, fontWeight: "800", fontFamily: FONT.body },
  countRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  countPill: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: C.warmControlBorder, borderRadius: RADIUS.pill, paddingHorizontal: 12, paddingVertical: 6 },
  countPillText: { fontSize: 12.5, fontWeight: "800", color: C.warmInkSoft, fontFamily: FONT.body },
});
