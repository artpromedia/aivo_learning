import * as React from "react";
import { View, Pressable, ActivityIndicator, StyleSheet } from "react-native";
import { Text, TextInput } from "../components/ApprovedType";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { MobileThemeProvider } from "@mobile/components/mobile-foundation";
import { api } from "@mobile/shared";
import type { HomeworkAssignment } from "@mobile/shared";
import {
  homeworkProblemNumber,
  type HomeworkChatMessage,
  type HomeworkProblem,
  type HomeworkQuestionDraft,
  type HomeworkSessionStart,
  type HomeworkStudioPhase,
} from "@/lib/contracts/types";
import { confirmHomeworkIntake, lessonShellHomeworkIntake } from "@/lib/api/lesson-shell";
import { getTutorKeyForTutorSku, isTutorSku } from "@aivo/billing-entitlements";
import { TUTOR_SHELLS, type TutorShellDefinition } from "@aivo/lesson-shell/client";
import { useApp, useRouteIntent, useRouteCommand, useSessionUserId } from "@mobile/AppContext";
import { navIntent } from "@mobile/routeParity";
import { useData } from "@mobile/useData";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { useTranslations, useLocale } from "@mobile/i18n";
import { useErrorText, type ResultError } from "@mobile/lib/useErrorText";
import { speak, stopSpeaking } from "@mobile/speak";
import { DataState } from "@mobile/components/StateKit";
import { RecoveryCard, type RecoveryKind } from "@mobile/components/RecoveryCard";
import { DiscoveryHoldScreen } from "@mobile/components/DiscoveryHoldScreen";
import { discoveryFailure } from "@/lib/discovery-hold";
import { HomeworkSolutionRevealNative } from "@mobile/components/homework/HomeworkSolutionRevealNative";
import { recoveryFor, statusFromResultEnvelope } from "@mobile/recoveryFor";
import { useUnsavedChanges } from "@mobile/components/NavChromeBits";
import { useProtectedSession } from "@mobile/focus/useProtectedSession";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { type LearnerSupportProfile } from "@/components/home/contract";
import { useLearnerPresentationResolution } from "@mobile/presentationResolution";
import {
  authorizeHomeworkExampleCard,
  extractOriginalVsAdaptedProblem,
  HOMEWORK_DOMAIN_CATALOG,
  HOMEWORK_STUDIO_PHASES,
  resolveHomeworkStudioDomainStrict,
  type HomeworkStudioDomainKey,
} from "@/components/learner/homework/homeworkStudioModel";
import { useHomeworkItemProgress } from "@/components/learner/homework/useHomeworkItemProgress";
import { useHomeworkServerWork } from "@/components/learner/homework/useHomeworkServerWork";
import {
  homeworkWorkDraftOf,
  homeworkWorkStepText,
} from "@/components/learner/homework/homeworkWorkModel";
import {
  HOMEWORK_STATE_CHIP,
  HOMEWORK_SUMMARY_TAG,
  HomeworkBreakOverlayNative,
  HomeworkChatOffNotice,
  HomeworkChatSheet,
  HomeworkScratchpadSheet,
  useHomeworkMsg,
} from "@mobile/components/homeworkJourney";
import { homeworkChatFailure, useHomeworkCapabilities, type HomeworkChatFailure } from "@mobile/lib/homeworkHelper";
import { DirArrow } from "@mobile/components/DirArrow";

export function HomeworkSession({ tablet }: { tablet?: boolean }) {
  return (
    <MobileThemeProvider tone="learner">
      <HomeworkSessionBody tablet={tablet} />
    </MobileThemeProvider>
  );
}

function HomeworkSessionBody({ tablet }: { tablet?: boolean }) {
  const { goBack, canGoBack, navigate } = useApp();
  const intent = useRouteIntent("homework-session");
  const confirmedItems = React.useMemo(() => {
    try {
      const parsed: unknown = JSON.parse(intent?.query.confirmedItems ?? intent?.params.confirmedItems ?? "[]");
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (value): value is { questionIndex: number; questionId: string; questionRevision: number } =>
          value &&
          typeof value === "object" &&
          Number.isInteger((value as Record<string, unknown>).questionIndex) &&
          typeof (value as Record<string, unknown>).questionId === "string" &&
          Number.isInteger((value as Record<string, unknown>).questionRevision),
      );
    } catch {
      return [];
    }
  }, [intent?.query.confirmedItems, intent?.params.confirmedItems]);
  const t = useTranslations("mobile.pages.homeworkSession");
  const tr = useTranslations("mobile.recovery");
  const { a11y } = useLearnerProfile();
  const { locale } = useLocale();
  const learnerId = useSessionUserId();

  const command = useRouteCommand("homework-session");
  const [assignmentId, setAssignmentId] = React.useState(intent?.params.assignmentId ?? "");
  React.useEffect(() => {
    if (command?.params?.assignmentId) setAssignmentId(command.params.assignmentId);
  }, [command]);
  const assignments = useData<HomeworkAssignment[]>(() => api.listHomework(learnerId), [learnerId], []);

  const learner = useData(() => api.getLearner(learnerId), [learnerId], undefined as never);
  const resolution = useLearnerPresentationResolution(learnerId, learner);
  const profile: LearnerSupportProfile = resolution.profile ?? "supported";

  const backToHomework = () => {
    if (canGoBack) goBack();
    else navigate("homework");
  };
  const safeLearnerHome = () => navigate("home");

  const wrap = (child: React.ReactNode) => (
    <View testID="homework-session-root" accessibilityValue={{ text: assignmentId }}>
      {child}
    </View>
  );

  if (!assignmentId) {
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
            confirmedItems={confirmedItems}
            tablet={tablet}
            profile={profile}
            hitTarget={a11y.hitTarget}
            onExit={backToHomework}
            onTutorHandoff={async (tutorId) => {
              // MHW-02: create & confirm a real homework intake before entering TutorStage
              // so stage prepare receives a valid intakeId instead of failing with 400.
              const intake = await lessonShellHomeworkIntake({
                learnerId,
                subject: assignment.detectedSubject || assignment.subject,
              });
              const intakeId = intake.status === "success" ? intake.data?.intakeId : undefined;
              if (!intakeId) return false;
              const confirmed = await confirmHomeworkIntake(intakeId);
              if (confirmed.status !== "success" || confirmed.data?.status !== "confirmed") {
                return false;
              }
              const params = new URLSearchParams({
                mode: "homework",
                assignmentId: assignment.id,
                intakeId,
              });
              navigate("stage", {
                intent: navIntent({
                  canonicalPath: `/learner/stage/${encodeURIComponent(tutorId)}?${params.toString()}`,
                  role: "learner",
                  screen: "stage",
                  params: { tutorId, assignmentId: assignment.id, intakeId },
                  query: { mode: "homework", assignmentId: assignment.id, intakeId },
                  mode: "homework",
                  parentDestination: "homework",
                }),
                stageTutor: tutorId,
              });
              return true;
            }}
          />
        );
      }}
    </DataState>,
  );
}

function tutorFromSku(tutorSku: string | undefined): TutorShellDefinition | null {
  if (!tutorSku || !isTutorSku(tutorSku)) return null;
  return TUTOR_SHELLS[getTutorKeyForTutorSku(tutorSku)] ?? null;
}

function problemText(p: HomeworkProblem): string {
  if (typeof p === "string") return p;
  return String(p.adapted ?? p.problem_text ?? p.original ?? p.text ?? "");
}
function problemChoices(p: HomeworkProblem): string[] {
  if (typeof p === "string") return [];
  const c = p.choices?.length ? p.choices : p.extracted_choices;
  return Array.isArray(c) ? c.map(String).filter((s) => s.trim().length > 0) : [];
}

function WorkspaceBody({
  assignment, learnerId, locale, confirmedItems, tablet, profile, hitTarget, onExit, onTutorHandoff,
}: {
  assignment: HomeworkAssignment;
  learnerId: string;
  locale: string;
  confirmedItems: Array<{ questionIndex: number; questionId: string; questionRevision: number }>;
  tablet?: boolean;
  profile: LearnerSupportProfile;
  hitTarget: number;
  onExit: () => void;
  onTutorHandoff: (tutorId: string) => Promise<boolean>;
}) {
  const { navigate } = useApp();
  const t = useTranslations("mobile.pages.homeworkSession");
  const tr = useTranslations("mobile.recovery");
  const tw = useTranslations("homeworkHelper.workspace");
  const { msg } = useHomeworkMsg("homeworkHelper.workspace");
  const tl = useTranslations("homeworkHelper.chatPanel");
  const tx = useTranslations("homeworkHelper.exitScreen");
  const tsum = useTranslations("homeworkHelper.summaryScreen");
  const tp = useTranslations("homeworkHelper.presym");
  const ths = useTranslations("homeworkHelper.session");
  const errorText = useErrorText();

  const [session, setSession] = React.useState<HomeworkSessionStart | null>(null);
  const [startError, setStartError] = React.useState<{ kind: RecoveryKind; error?: ResultError | null; ref: string | null; discovery?: "hold" | "unavailable" } | null>(null);
  const [showStartSupportRef, setShowStartSupportRef] = React.useState(false);
  const [starting, setStarting] = React.useState(false);

  const presym = profile === "pre_symbolic";
  const nonverbal = profile === "non_verbal";

  const problems = React.useMemo(() => {
    const rawList = session?.adaptedProblems?.length
      ? session.adaptedProblems
      : session?.extractedProblems ?? [];
    return rawList.filter((p) => problemText(p).trim().length > 0);
  }, [session]);
  const total = problems.length;
  const tutor = tutorFromSku(session?.tutorSku);
  const tutorName = tutor?.name ?? null;
  const [discoveryGate, setDiscoveryGate] = React.useState<"hold" | "unavailable" | null>(null);
  const discoveryRetryRef = React.useRef<() => void>(() => {});
  const onDiscoveryGate = React.useCallback(
    (gate: "hold" | "unavailable", retry: () => Promise<boolean>) => {
      discoveryRetryRef.current = () => {
        void retry().then((saved) => setDiscoveryGate(saved ? null : gate));
      };
      setDiscoveryGate(gate);
    },
    [],
  );
  const onSolutionDiscoveryGate = React.useCallback(
    (gate: "hold" | "unavailable", retry: () => void) => {
      discoveryRetryRef.current = retry;
      setDiscoveryGate(gate);
    },
    [],
  );

  // Shared per-item + runtimeState store (shared reducer mirror + server state sync).
  const store = useHomeworkItemProgress(learnerId, assignment.id, total, {
    sessionId: session?.sessionId,
    assignmentVersion: session?.assignmentVersion ?? 1,
    initialRuntimeState: session?.runtimeState,
    onDiscoveryGate,
  });
  const workbench = useHomeworkServerWork({
    sessionId: session?.sessionId ?? "pending",
    sessionWork: session?.work,
    assignmentId: assignment.id,
    learnerId,
    problems,
    onSessionState: setSession,
  });

  const [index, setIndex] = React.useState(0);
  const [ready, setReady] = React.useState(false);
  const [subview, setSubview] = React.useState<null | "break" | "exit">(null);
  const [scratchOpen, setScratchOpen] = React.useState(false);
  const [savingExit, setSavingExit] = React.useState(false);

  // Answer DRAFTS & 3-Phase Teaching Studio state — never client-graded.
  const [picks, setPicks] = React.useState<Record<number, number>>({});
  const [typed, setTyped] = React.useState<Record<number, string>>({});
  const [workNotes, setWorkNotes] = React.useState<Record<number, string>>({});
  const [studioPhases, setStudioPhases] = React.useState<Record<number, HomeworkStudioPhase>>({});
  const [studioDomainOverrides, setStudioDomainOverrides] = React.useState<Record<number, HomeworkStudioDomainKey>>({});
  const [showOriginalByIndex, setShowOriginalByIndex] = React.useState<Record<number, boolean>>({});
  const [needAnswerNudge, setNeedAnswerNudge] = React.useState(false);

  // Real contextual chat.
  const [chatOpen, setChatOpen] = React.useState(false);
  const [messages, setMessages] = React.useState<HomeworkChatMessage[]>([]);
  const [composer, setComposer] = React.useState("");
  const [thinking, setThinking] = React.useState(false);
  const [chatError, setChatError] = React.useState(false);
  // E2E-02: what the last failed turn said the learner can do next.
  const [chatFailure, setChatFailure] = React.useState<HomeworkChatFailure | null>(null);
  // Said up front: chat that capabilities report as off for a reason a retry
  // will not fix. `try_again` (including a capabilities read that failed)
  // shows nothing until a turn actually fails.
  const capabilities = useHomeworkCapabilities(learnerId);
  const upfrontChat = capabilities.kind === "ready" ? capabilities.capabilities.helperChat : null;
  const chatOffNotice =
    upfrontChat?.state === "unavailable" && (upfrontChat.nextStep === "ask_grown_up" || upfrontChat.nextStep === "keep_working")
      ? upfrontChat.nextStep
      : null;
  const [workMessage, setWorkMessage] = React.useState<string | null>(null);
  const [solutionReply, setSolutionReply] = React.useState<HomeworkChatMessage["solutionReveal"] | null>(null);
  const [checkSentFor, setCheckSentFor] = React.useState<number | null>(null);
  const [checkingStep, setCheckingStep] = React.useState(false);
  const [showEarlierHints, setShowEarlierHints] = React.useState(false);
  const activeIndexRef = React.useRef(index);
  activeIndexRef.current = index;
  const requestScopeRef = React.useRef(`${learnerId}:${assignment.id}:${session?.sessionId ?? "pending"}`);
  requestScopeRef.current = `${learnerId}:${assignment.id}:${session?.sessionId ?? "pending"}`;
  const [handoffError, setHandoffError] = React.useState(false);
  const [handingOff, setHandingOff] = React.useState(false);

  // Completion · real counts only, claimed only on the server's 200.
  const [finishing, setFinishing] = React.useState(false);
  const [finishError, setFinishError] = React.useState(false);
  const [finished, setFinished] = React.useState<{
    xpEarned?: number;
    states: ReturnType<typeof store.stateOf>[];
    counts: { done: number; tried: number; gotHelp: number; savedForLater: number };
  } | null>(null);

  const pendingDraftPatchRef = React.useRef<{
    currentProblemNumber: number | string;
    studioPhase: HomeworkStudioPhase;
    drafts?: Record<string, HomeworkQuestionDraft>;
    studioPhases: Record<string, HomeworkStudioPhase>;
  } | null>(null);
  const draftTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  useUnsavedChanges("homework-session", messages.length > 0 && !finished, t("leaveGuard"));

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
    void focus.exit().finally(onExit);
  }, [focus, onExit]);

  const flushPendingDraftOnUnmountRef = React.useRef<() => void>(() => {});
  flushPendingDraftOnUnmountRef.current = () => {
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    const latest = pendingDraftPatchRef.current;
    pendingDraftPatchRef.current = null;
    if (latest) {
      void store.syncSessionState(latest);
    }
    if (workbench.hasServerWork) {
      void workbench.flushAll();
    }
  };

  React.useEffect(() => () => {
    flushPendingDraftOnUnmountRef.current();
    stopSpeaking();
  }, []);

  const hydrateFromSession = React.useCallback((data: HomeworkSessionStart) => {
    if (Array.isArray(data.messages) && data.messages.length > 0) {
      setMessages(data.messages);
    }
    const rawList = data.adaptedProblems?.length ? data.adaptedProblems : data.extractedProblems ?? [];
    const validList = rawList.filter((p) => problemText(p).trim().length > 0);
    const runtime = data.runtimeState;

    const nextPicks: Record<number, number> = {};
    const nextTyped: Record<number, string> = {};
    const nextNotes: Record<number, string> = {};
    const nextPhases: Record<number, HomeworkStudioPhase> = {};

    validList.forEach((p, idx) => {
      const qKey = String(homeworkProblemNumber(p, idx + 1));
      const serverDraft = homeworkWorkDraftOf(data.work?.items?.[qKey], problemChoices(p).length);
      const draft = runtime?.drafts?.[qKey] ?? runtime?.drafts?.[String(idx + 1)];
      if (serverDraft) {
        if (serverDraft.selectedChoiceIndex !== null) nextPicks[idx] = serverDraft.selectedChoiceIndex;
        if (serverDraft.answerText) nextTyped[idx] = serverDraft.answerText;
        if (serverDraft.notes) nextNotes[idx] = serverDraft.notes;
      } else if (draft) {
        const choiceIdx = draft.selectedChoiceIndex ?? draft.selectedIndex;
        if (typeof choiceIdx === "number" && choiceIdx >= 0) nextPicks[idx] = choiceIdx;
        if (typeof draft.answerText === "string" && draft.answerText.length > 0) nextTyped[idx] = draft.answerText;
        if (typeof draft.workNotes === "string" && draft.workNotes.length > 0) nextNotes[idx] = draft.workNotes;
        if (draft.studioPhase) nextPhases[idx] = draft.studioPhase;
      }
      const savedPhase = runtime?.studioPhases?.[qKey] ?? runtime?.studioPhases?.[String(idx + 1)];
      if (savedPhase) nextPhases[idx] = savedPhase;
    });

    if (Object.keys(nextPicks).length > 0) setPicks(nextPicks);
    if (Object.keys(nextTyped).length > 0) setTyped(nextTyped);
    if (Object.keys(nextNotes).length > 0) setWorkNotes(nextNotes);
    if (Object.keys(nextPhases).length > 0) setStudioPhases(nextPhases);
  }, []);

  const start = React.useCallback(async () => {
    setStarting(true);
    setStartError(null);
    const r = await api.startHomeworkSession(learnerId, assignment.id);
    setStarting(false);
    if (r.status === "success" && r.data) {
      const applyIdentities = (items: typeof r.data.adaptedProblems) =>
        items?.map((problem, index) => {
          const identity = confirmedItems.find((item) => item.questionIndex === index);
          if (!identity) return problem;
          return typeof problem === "string"
            ? { text: problem, questionId: identity.questionId, questionRevision: identity.questionRevision }
            : { ...problem, questionId: identity.questionId, questionRevision: identity.questionRevision };
        });
      const sessionData = {
        ...r.data,
        ...(r.data.adaptedProblems ? { adaptedProblems: applyIdentities(r.data.adaptedProblems) } : {}),
        ...(r.data.extractedProblems ? { extractedProblems: applyIdentities(r.data.extractedProblems) } : {}),
      };
      setSession(sessionData);
      hydrateFromSession(sessionData);
      return;
    }
    const errorDetails = (r.error?.details ?? {}) as Record<string, unknown>;
    const nestedError = errorDetails.error && typeof errorDetails.error === "object"
      ? errorDetails.error as Record<string, unknown>
      : null;
    const errorCode = typeof errorDetails.code === "string"
      ? errorDetails.code
      : typeof nestedError?.code === "string"
        ? nestedError.code
        : r.error?.code;
    if (errorCode === "unconfirmed_question") {
      const question = errorDetails.question && typeof errorDetails.question === "object"
        ? errorDetails.question as Record<string, unknown>
        : nestedError?.question && typeof nestedError.question === "object"
          ? nestedError.question as Record<string, unknown>
          : null;
      const index = typeof question?.questionIndex === "number" ? question.questionIndex : null;
      const homeworkSearch = new URLSearchParams({ assignmentId: assignment.id });
      if (index !== null) homeworkSearch.set("highlightItemIndex", String(index));
      navigate("homework", {
        intent: navIntent({
          canonicalPath: `/learner/homework?${homeworkSearch.toString()}`,
          role: "learner",
          screen: "homework",
          params: { assignmentId: assignment.id, ...(index !== null ? { highlightItemIndex: String(index) } : {}) },
          query: Object.fromEntries(homeworkSearch.entries()),
          parentDestination: "homework",
        }),
      });
      return;
    }
    const status = statusFromResultEnvelope(r);
    const kind = recoveryFor({
      status: status ?? undefined,
      offline: r.error?.code === "SERVICE_UNREACHABLE" || r.error?.code === "NETWORK",
      conflictKind: "conflict",
    });
    setShowStartSupportRef(false);
    setStartError({
      kind,
      error: r.error ?? null,
      ref: r.error?.ref ?? null,
      discovery: discoveryFailure(r.error) ?? undefined,
    });
  }, [learnerId, assignment.id, hydrateFromSession, confirmedItems, navigate]);

  const startedScopeRef = React.useRef("");
  React.useEffect(() => {
    const scope = `${learnerId}:${assignment.id}`;
    if (startedScopeRef.current === scope) return;
    startedScopeRef.current = scope;
    void start();
  }, [assignment.id, learnerId, start]);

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
  const fidelity = React.useMemo(
    () => extractOriginalVsAdaptedProblem(problem, session?.extractedProblems?.[index]),
    [problem, session?.extractedProblems, index],
  );
  const showingOriginal = Boolean(showOriginalByIndex[index] && fidelity.hasDistinctOriginal && fidelity.originalText);
  const text = showingOriginal && fidelity.originalText ? fidelity.originalText : fidelity.displayAdapted || (problem ? problemText(problem) : "");
  const rawChoices = problem ? problemChoices(problem) : [];
  // MHW-05: preserve ALL answer choices across non_verbal & pre_symbolic profiles.
  const choices = rawChoices;
  const presymPictureMode = presym && rawChoices.length > 0;
  const questionNumber = index + 1;
  const problemNumberKey = problem ? String(homeworkProblemNumber(problem, questionNumber)) : String(questionNumber);
  const currentWorkRecord = workbench.records[problemNumberKey];
  const hintMessages = messages.filter((message) =>
    message.role === "assistant" &&
    (message.rung === "reread" || message.rung === "prompt" || message.rung === "scaffold") &&
    (message.problemNumber == null || String(message.problemNumber) === String(questionNumber)),
  );
  const chatMessages = messages.filter((message) =>
    !(message.role === "assistant" &&
      (message.rung === "reread" || message.rung === "prompt" || message.rung === "scaffold")),
  );
  const studioDomain = React.useMemo(() => {
    const override = studioDomainOverrides[index];
    return override
      ? HOMEWORK_DOMAIN_CATALOG.find((domain) => domain.domainKey === override) ?? null
      : resolveHomeworkStudioDomainStrict({
        subject: session?.subject || assignment.subject,
        detectedSubject: assignment.detectedSubject,
        tutorSlug: tutor?.slug ?? null,
        problemText: text,
      });
  }, [studioDomainOverrides, index, session?.subject, assignment.subject, assignment.detectedSubject, tutor?.slug, text]);
  const exampleCardAuthorization = authorizeHomeworkExampleCard(
    session?.exampleCards,
    problemNumberKey,
    studioDomain?.domainKey ?? null,
  );
  const activePhase: HomeworkStudioPhase = studioDomain ? studioPhases[index] ?? "model" : "model";

  const buildPatchSnapshot = React.useCallback(
    (overrides?: {
      targetIndex?: number;
      nextPicks?: Record<number, number>;
      nextTyped?: Record<number, string>;
      nextNotes?: Record<number, string>;
      nextPhases?: Record<number, HomeworkStudioPhase>;
    }) => {
      const idx = overrides?.targetIndex ?? index;
      const pMap = overrides?.nextPicks ?? picks;
      const tMap = overrides?.nextTyped ?? typed;
      const nMap = overrides?.nextNotes ?? workNotes;
      const phMap = overrides?.nextPhases ?? studioPhases;
      const item = problems[idx];
      const qNum = item ? homeworkProblemNumber(item, idx + 1) : idx + 1;
      const qKey = String(qNum);
      const itemChoices = item ? problemChoices(item) : [];
      const selectedIdx = pMap[idx];
      const phaseForIdx: HomeworkStudioPhase = phMap[idx] ?? "model";
      const answerStr =
        typeof selectedIdx === "number" && itemChoices[selectedIdx] != null
          ? itemChoices[selectedIdx]
          : (tMap[idx] ?? "");
      return {
        currentProblemNumber: qNum,
        studioPhase: phaseForIdx,
        drafts: {
          [qKey]: {
            answerText: answerStr,
            ...(typeof selectedIdx === "number"
              ? { selectedChoiceIndex: selectedIdx, selectedIndex: selectedIdx }
              : {}),
            ...(nMap[idx] ? { workNotes: nMap[idx] } : {}),
            studioPhase: phaseForIdx,
            updatedAt: new Date().toISOString(),
          },
        },
        studioPhases: {
          [qKey]: phaseForIdx,
        },
      };
    },
    [index, picks, typed, workNotes, studioPhases, problems],
  );

  const scheduleDraftSave = React.useCallback(
    (patch: ReturnType<typeof buildPatchSnapshot>, immediate = false) => {
      let persistedPatch: NonNullable<typeof pendingDraftPatchRef.current> = patch;
      if (workbench.hasServerWork) {
        const itemIndex = problems.findIndex((item, idx) =>
          String(homeworkProblemNumber(item, idx + 1)) === String(patch.currentProblemNumber),
        );
        const item = itemIndex >= 0 ? problems[itemIndex] : null;
        const draft = patch.drafts[String(patch.currentProblemNumber)];
        if (item && draft) {
          workbench.schedule(item, itemIndex, {
            selectedChoiceIndex: draft.selectedChoiceIndex ?? draft.selectedIndex ?? null,
            answerText: draft.answerText ?? "",
            notes: draft.workNotes ?? "",
          }, immediate);
        }
        persistedPatch = {
          currentProblemNumber: patch.currentProblemNumber,
          studioPhase: patch.studioPhase,
          studioPhases: patch.studioPhases,
        };
      }
      pendingDraftPatchRef.current = persistedPatch;
      if (draftTimerRef.current) {
        clearTimeout(draftTimerRef.current);
        draftTimerRef.current = null;
      }
      if (immediate) {
        pendingDraftPatchRef.current = null;
        void store.syncSessionState(persistedPatch);
        return;
      }
      draftTimerRef.current = setTimeout(() => {
        draftTimerRef.current = null;
        const latest = pendingDraftPatchRef.current;
        pendingDraftPatchRef.current = null;
        if (latest) void store.syncSessionState(latest);
      }, 300);
    },
    [store, workbench.hasServerWork, workbench.schedule, problems],
  );

  const flushAndOpenExit = React.useCallback(async () => {
    if (savingExit) return;
    setSavingExit(true);
    try {
      if (draftTimerRef.current) {
        clearTimeout(draftTimerRef.current);
        draftTimerRef.current = null;
      }
      const pendingPatch = pendingDraftPatchRef.current;
      pendingDraftPatchRef.current = null;
      if (pendingPatch) {
        await store.syncSessionState(pendingPatch);
      }
      const workSaved = await workbench.flushAll();
      const stateSaved = await store.flush();
      if (workSaved && stateSaved) setSubview("exit");
    } finally {
      setSavingExit(false);
    }
  }, [savingExit, store, workbench.flushAll]);

  const setPhaseForCurrent = (nextPhase: HomeworkStudioPhase) => {
    const nextPhases = { ...studioPhases, [index]: nextPhase };
    setStudioPhases(nextPhases);
    scheduleDraftSave(buildPatchSnapshot({ nextPhases }), true);
  };

  const goTo = (next: number) => {
    if (next < 0 || next >= total || next === index) return;
    setIndex(next);
    setNeedAnswerNudge(false);
  };

  const draftAnswer = (): string | null => {
    const pick = picks[index];
    if (typeof pick === "number" && choices[pick] != null) return choices[pick];
    const typedText = (typed[index] ?? "").trim();
    if (typedText) return typedText;
    const notesText = (workNotes[index] ?? "").trim();
    return notesText || null;
  };

  const sendChatTurn = async (visibleText: string, opts: { isCheck: boolean; selectedStepId?: string }) => {
    if (thinking || !session) return;
    const requestIndex = index;
    const requestProblem = problem;
    const requestQuestionNumber = questionNumber;
    const itemNumber = String(homeworkProblemNumber(requestProblem, requestQuestionNumber));
    if (workbench.hasServerWork && !(await workbench.flushItem(requestProblem, requestIndex))) {
      setComposer(visibleText);
      setChatError(true);
      setCheckingStep(false);
      return;
    }
    const record = workbench.getRecord(itemNumber);
    const requestScope = requestScopeRef.current;
    const requestQuestionId = requestProblem?.questionId;
    const requestQuestionRevision = requestProblem?.questionRevision;
    const requestWorkRevision = record?.workRevision;
    setWorkMessage(null);
    setChatError(false);
    setChatFailure(null);
    setThinking(true);
    setMessages((m) => [...m, { role: "user", content: visibleText }]);
    const res = await api.sendHomeworkMessage(session.sessionId, visibleText, locale, {
      currentProblemNumber: homeworkProblemNumber(requestProblem, requestQuestionNumber),
      ...(requestQuestionId ? { questionId: requestQuestionId } : {}),
      ...(requestQuestionRevision != null ? { questionRevision: requestQuestionRevision } : {}),
      ...(record ? { workId: record.workId, workRevision: record.workRevision } : {}),
      ...(opts.selectedStepId ? { selectedStepId: opts.selectedStepId } : {}),
      ...(opts.isCheck ? { studioPhase: "attempt" as const } : { studioPhase: activePhase }),
    });
    if (
      requestScopeRef.current !== requestScope ||
      activeIndexRef.current !== requestIndex ||
      problems[requestIndex]?.questionId !== requestQuestionId ||
      problems[requestIndex]?.questionRevision !== requestQuestionRevision ||
      workbench.getRecord(itemNumber)?.workRevision !== requestWorkRevision
    ) {
      setThinking(false);
      return;
    }
    setThinking(false);
    const discovery = res.status === "error" ? discoveryFailure(res.error) : null;
    if (discovery) {
      discoveryRetryRef.current = () => void sendChatTurn(visibleText, opts);
      setMessages((m) => m.slice(0, -1));
      setDiscoveryGate(discovery);
      return;
    }
    if (res.status === "success" && res.data?.response) {
      setCheckingStep(false);
      if (res.data.solutionReveal) setSolutionReply(res.data.solutionReveal);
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
      else if (res.data.rung === "reread" || res.data.rung === "prompt" || res.data.rung === "scaffold") {
        store.send(requestIndex, "help_opened");
      }
    } else {
      setMessages((m) => m.slice(0, -1));
      setComposer(visibleText);
      setChatError(true);
      // The 503 `homework_chat_unavailable` body (kept on error.details): the
      // next step and the reviewed cue. Anything untyped reads as try again.
      setChatFailure(res.status === "error" ? homeworkChatFailure(res.error) : null);
      const errorDetails = res.status === "error" ? (res.error?.details ?? {}) as Record<string, unknown> : {};
      const nested = errorDetails.error && typeof errorDetails.error === "object" ? errorDetails.error as Record<string, unknown> : {};
      const code = typeof errorDetails.code === "string" ? errorDetails.code : typeof nested.code === "string" ? nested.code : res.status === "error" ? res.error?.code : undefined;
      if (code === "unconfirmed_question" || code === "work_interpretation_unconfirmed") {
        const homeworkSearch = new URLSearchParams({ assignmentId: assignment.id, highlightItemIndex: String(requestIndex) });
        navigate("homework", {
          intent: navIntent({
            canonicalPath: `/learner/homework?${homeworkSearch.toString()}`,
            role: "learner",
            screen: "homework",
            params: { assignmentId: assignment.id, highlightItemIndex: String(requestIndex) },
            query: Object.fromEntries(homeworkSearch.entries()),
            parentDestination: "homework",
          }),
        });
      } else if (code === "stale_question_revision") {
        await workbench.refreshSessionState();
        setWorkMessage(tw("workQuestionChanged"));
      } else if (code === "stale_work_revision") {
        await workbench.reloadItem(itemNumber);
      } else if (code === "work_rebind_required") {
        await workbench.reloadItem(itemNumber);
        setWorkMessage(tw("workRebindTitle"));
      } else if (code === "work_too_large") {
        setWorkMessage(tw("workTooLarge"));
      } else if (code === "work_artifact_kind_not_supported" || code === "work_artifact_not_authorized") {
        setWorkMessage(tw("artifactLocalOnly"));
      } else if (code === "invalid_work_step") {
        setWorkMessage(tw("invalidWorkStep"));
      }
      if (opts.isCheck) setCheckSentFor(null);
    }
  };

  const checkMyThinking = async () => {
    if (workbench.hasServerWork && session) {
      if (!(await workbench.flushItem(problem, index))) {
        setChatError(true);
        return;
      }
      const record = workbench.getRecord(problemNumberKey);
      if (!record?.steps.length) {
        setNeedAnswerNudge(true);
        return;
      }
      setNeedAnswerNudge(false);
      setCheckingStep(true);
      return;
    }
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
    setChatOpen(true);
    void sendChatTurn(t("hintRequest"), { isCheck: false });
  };

  const finish = async () => {
    if (finishing || !session || finished) return;
    setFinishError(false);
    setFinishing(true);
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    const pendingPatch = pendingDraftPatchRef.current;
    pendingDraftPatchRef.current = null;
    if (pendingPatch) {
      await store.syncSessionState(pendingPatch);
    }
    const workSaved = await workbench.flushAll();
    const stateSaved = await store.flush();
    if (!workSaved || !stateSaved) {
      setFinishing(false);
      setFinishError(true);
      return;
    }
    const summary = store.summary();
    const r = await api.completeHomeworkSession(session.sessionId, {
      problemsAttempted: summary.tried,
      problemsCompleted: summary.done,
    });
    setFinishing(false);
    const discovery = r.status === "error" ? discoveryFailure(r.error) : null;
    if (discovery) {
      discoveryRetryRef.current = () => void finish();
      setDiscoveryGate(discovery);
      return;
    }
    if (r.status === "success") {
      setFinished({
        xpEarned: (() => {
          const evidence = r.data?.evidence;
          return evidence?.basis === "server_events" && typeof evidence.xpEarned === "number"
            ? evidence.xpEarned
            : undefined;
        })(),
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
  const choiceMinH = nonverbal ? Math.max(68, hitTarget) : Math.max(54, hitTarget);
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
  if (discoveryGate) {
    return (
      <DiscoveryHoldScreen
        learnerId={learnerId}
        temporary={discoveryGate === "unavailable"}
        onRetry={discoveryGate === "unavailable" ? () => { setDiscoveryGate(null); discoveryRetryRef.current(); } : undefined}
      />
    );
  }
  if (startError) {
    if (startError.discovery) {
      return (
        <DiscoveryHoldScreen
          learnerId={learnerId}
          temporary={startError.discovery === "unavailable"}
          onRetry={startError.discovery === "unavailable" ? () => void start() : undefined}
        />
      );
    }
    const supportRefCopy =
      (startError.kind === "server-error" || startError.kind === "upstream-unavailable") && startError.ref
        ? tr("supportRef", { ref: startError.ref })
        : null;
    return (
      <RecoveryCard
        kind={startError.kind}
        title={t("startErrorTitle")}
        body={errorText(startError.error, t("startError"))}
        supportRef={showStartSupportRef ? supportRefCopy : null}
        actions={[
          ...(startError.kind === "forbidden" || startError.kind === "not-found"
            ? []
            : [{ label: t("retry"), onPress: () => void start() }]),
          ...(supportRefCopy
            ? [{
                label: showStartSupportRef ? t("hideGrownUpDetails") : t("tellGrownUp"),
                onPress: () => setShowStartSupportRef((v) => !v),
                kind: "secondary" as const,
                testID: "homework-start-tell-grownup",
              }]
            : []),
          { label: t("backToHomework"), onPress: exitSession, kind: "secondary" as const },
        ]}
      />
    );
  }
  if (!session) return null;

  if (total === 0) {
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
        <Pressable onPress={exitSession} accessibilityRole="button" style={[s.primary, { marginTop: 18 }]}>
          <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: minH }]}>
            <Text style={s.primaryText}>{tsum("more")}</Text>
          </LinearGradient>
        </Pressable>
        {handoffError ? (
          <Text style={s.error} accessibilityLiveRegion="polite" testID="homework-handoff-error">
            {msg("handoffFailed", "Guided practice is unavailable right now. Please try again in a moment.")}
          </Text>
        ) : null}
        {tutor ? (
          <Pressable
            onPress={() => {
              if (handingOff) return;
              setHandoffError(false);
              setHandingOff(true);
              void onTutorHandoff(tutor.slug)
                .then((ok) => {
                  if (!ok) setHandoffError(true);
                })
                .catch(() => setHandoffError(true))
                .finally(() => setHandingOff(false));
            }}
            disabled={handingOff}
            accessibilityRole="button"
            testID="homework-keep-practicing"
            style={[s.softBtn, { minHeight: minH, marginTop: 10, borderColor: C.primaryBorderLight, backgroundColor: C.sessionResumedBg }, handingOff && s.dim]}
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
    // MHW-03: claim saved ONLY when server persistence really succeeded.
    const saved = store.persisted === true;
    return (
      <View style={[s.exitCard, s.card]} testID="homework-exit">
        <Icon name="notes" size={28} color={C.teal} />
        <Text style={[s.exitTitle, { color: saved ? C.sessionSavedFg : C.sessionOfflineFg }]} accessibilityRole="header">
          {saved ? tx("savedTitle") : tx("unsavedTitle")}
        </Text>
        <View style={s.statePill}>
          <Text style={s.statePillText}>
            {tx("statePill", { n: questionNumber, done: summary.done, later: summary.savedForLater })}
          </Text>
        </View>
        <Text style={s.exitBody}>{saved ? tx("savedBody") : tx("unsavedBody")}</Text>
        <Pressable onPress={exitSession} accessibilityRole="button" testID="homework-exit-confirm" style={[s.primary, { alignSelf: "stretch" }]}>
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
      {session ? (
        <HomeworkSolutionRevealNative
          sessionId={session.sessionId}
          locale={locale}
          itemNumber={problemNumberKey}
          questionRevision={typeof problem === "string" ? undefined : problem?.questionRevision}
          questionId={typeof problem === "string" ? undefined : problem?.questionId}
          initialBlock={session.solutionReveal}
          reply={solutionReply}
          onDiscoveryGate={onSolutionDiscoveryGate}
          onReadAloud={speak}
        />
      ) : null}
      {subview === "break" ? (
        <HomeworkBreakOverlayNative
          onResume={() => setSubview(null)}
          onStop={() => void flushAndOpenExit()}
          hitTarget={hitTarget}
        />
      ) : null}
      {scratchOpen ? (
        <HomeworkScratchpadSheet
          learnerId={learnerId}
          assignmentId={assignment.id}
          assignmentVersion={session.assignmentVersion ?? 1}
          questionNumber={Number(problemNumberKey) || questionNumber}
          onClose={() => setScratchOpen(false)}
          hitTarget={hitTarget}
        />
      ) : null}
      {chatOpen && !presym ? (
        <HomeworkChatSheet
          tutorName={tutorName}
          questionNumber={questionNumber}
          helpStep={hintMessages.length}
          messages={chatMessages}
          thinking={thinking}
          chatError={chatError}
          failure={chatFailure}
          chatOffNotice={chatOffNotice}
          composer={composer}
          onComposerChange={setComposer}
          onSend={() => {
            if (thinking) return;
            const value = composer.trim();
            if (!value) return;
            setComposer("");
            void sendChatTurn(value, { isCheck: false });
          }}
          onClose={() => setChatOpen(false)}
          hitTarget={hitTarget}
        />
      ) : null}

      <ScanTarget asChild label={t("saveExit")} onActivate={() => void flushAndOpenExit()}>
        <Pressable
          onPress={() => void flushAndOpenExit()}
          disabled={savingExit}
          accessibilityRole="button"
          testID="homework-session-save-exit"
          style={[s.back, s.card, { minHeight: 44 }, savingExit && s.dim]}
        >
          <Text style={s.backText}><DirArrow dir="back" />{"  "}{t("saveExit")}</Text>
        </Pressable>
      </ScanTarget>

      <Text style={s.title} accessibilityRole="header">
        {t("title", { subject: assignment.detectedSubject || assignment.subject })}
      </Text>
      <Text style={s.meta}>
        {t("meta", { count: assignment.problemCount, date: new Date(assignment.createdAt).toDateString() })}
        {tutorName ? ` · ${tutorName}` : ""}
      </Text>

      {store.hadPriorWork ? (
        <View style={s.resumeBanner} accessibilityLiveRegion="polite" testID="homework-resume-banner">
          <Text style={s.resumeBannerText}>{tw("resumeBanner")}</Text>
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
              <ScanTarget key={i} asChild label={tw("goToItem", { n: i + 1 })} onActivate={() => goTo(i)}>
                <Pressable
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
              </ScanTarget>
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
              <Icon name="messages" size={18} color={C.teal} />
            </Pressable>
          ) : null}
        </View>
        <Text style={[s.problemText, presym && { fontSize: 22, lineHeight: 28 }]} testID="homework-problem-text">
          {text}
        </Text>
        {fidelity.hasDistinctOriginal ? (
          <Pressable
            onPress={() =>
              setShowOriginalByIndex((prev) => ({
                ...prev,
                [index]: !prev[index],
              }))
            }
            accessibilityRole="button"
            testID="homework-toggle-original"
            style={[s.wordingToggleBtn, { minHeight: 40 }]}
          >
            <Text style={s.wordingToggleText}>
              {showingOriginal
                ? msg("showAdaptedWording", "Show easy-reading version")
                : msg("showOriginalWording", "Show exact worksheet wording")}
            </Text>
          </Pressable>
        ) : null}
        {fidelity.visualSupports.length > 0 ? (
          <View style={s.visualSupportsBox} testID="homework-visual-supports">
            {fidelity.visualSupports.map((support, vi) => (
              <Text key={vi} style={s.visualSupportText}>{support}</Text>
            ))}
          </View>
        ) : null}
        {presym && problem?.parent_guide ? <Text style={s.parentGuide}>{problem.parent_guide}</Text> : null}
        <Text style={s.adaptedNote}>
          {showingOriginal
            ? msg("verbatimWorksheetNote", "Exact words from your worksheet")
            : tw("adaptedNote")}
        </Text>
      </View>

      {/* MHW-08: 3-Phase Tutor-Led Homework Studio (Teach · Guided · Attempt). */}
      {!presym ? (
        <View style={[s.studioCard, s.card]} testID="homework-teaching-studio">
          <Text style={s.studioHeader}>{studioDomain?.studioTitle ?? msg("studioWhichSubject", "Which subject is this?")}</Text>
          <View style={s.studioPhaseRow} accessibilityRole="tablist">
            {HOMEWORK_STUDIO_PHASES.map((phaseSpec) => {
              const selected = activePhase === phaseSpec.id;
              return (
                <ScanTarget
                  key={phaseSpec.id}
                  asChild
                  label={phaseSpec.label}
                  onActivate={() => setPhaseForCurrent(phaseSpec.id)}
                >
                  <Pressable
                    onPress={() => setPhaseForCurrent(phaseSpec.id)}
                    accessibilityRole="tab"
                    disabled={(!studioDomain && phaseSpec.id !== "model") ||
                      (phaseSpec.id === "guided" && !exampleCardAuthorization.guidedAllowed && !exampleCardAuthorization.suggestedRepliesAllowed)}
                    accessibilityState={{ selected }}
                    testID={`homework-studio-phase-${phaseSpec.id}`}
                    style={[
                      s.studioPhaseTab,
                      { minHeight: 44 },
                      selected ? s.studioPhaseTabActive : s.studioPhaseTabIdle,
                    ]}
                  >
                    <Text style={[s.studioPhaseText, selected && s.studioPhaseTextActive]}>
                      {phaseSpec.label}
                    </Text>
                  </Pressable>
                </ScanTarget>
              );
            })}
          </View>

          {activePhase === "model" ? (
            <View style={s.studioSection} testID="homework-parallel-model">
              {!exampleCardAuthorization.fallbackText && <Text style={s.studioModelPrompt} testID="homework-neutral-cue">{msg("studioNeutralCue", "Which part can you start?")}</Text>}
              {exampleCardAuthorization.fallbackText ? (
                <Text style={s.studioStepItem} testID="homework-example-card-fallback">{exampleCardAuthorization.fallbackText}</Text>
              ) : studioDomain ? (
                <>
                  {exampleCardAuthorization.exampleText ? (
                    <>
                      <Text style={s.studioBadge}>{studioDomain.parallelModel.badge}</Text>
                      <Text style={s.studioModelPrompt} testID="homework-example-card">{exampleCardAuthorization.exampleText}</Text>
                      {studioDomain.parallelModel.steps.map((stepText, si) => <Text key={si} style={s.studioStepItem}>{`• ${stepText}`}</Text>)}
                      <Text style={s.studioIntegrity}>{studioDomain.parallelModel.integrityNote}</Text>
                    </>
                  ) : null}
                  {exampleCardAuthorization.exampleText ? <View style={s.studioOrganizer}>
                    <Text style={s.studioOrganizerTitle}>{studioDomain.representationTitle}</Text>
                    <Text style={s.studioStepItem}>{studioDomain.representationPrompt}</Text>
                    {studioDomain.representationSteps.map((repStep, ri) => <Text key={ri} style={s.studioStepItem}>{`${ri + 1}. ${repStep}`}</Text>)}
                  </View> : null}
                  {(exampleCardAuthorization.guidedAllowed || exampleCardAuthorization.suggestedRepliesAllowed) && <Pressable
                    onPress={() => setPhaseForCurrent("guided")}
                    accessibilityRole="button"
                    testID="homework-studio-next-guided"
                    style={[s.softBtn, { minHeight: 44, marginTop: 8 }]}
                  >
                    <Text style={[s.softBtnText, { color: C.primaryDeep }]}>{msg("studioTryTogether", "Try Together")}</Text>
                  </Pressable>}
                </>
              ) : (
                <>
                  <Text style={s.studioStepItem}>{msg("studioSubjectClarification", "Choose a subject to personalize this workspace.")}</Text>
                  <View style={s.coachRow} accessibilityRole="radiogroup" accessibilityLabel={msg("studioSubjectOptions", "Subject options")}>
                    {HOMEWORK_DOMAIN_CATALOG.map((domain) => (
                      <ScanTarget
                        key={domain.domainKey}
                        asChild
                        label={domain.label}
                        onActivate={() => setStudioDomainOverrides((current) => ({ ...current, [index]: domain.domainKey }))}
                      >
                        <Pressable
                          onPress={() => setStudioDomainOverrides((current) => ({ ...current, [index]: domain.domainKey }))}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: studioDomainOverrides[index] === domain.domainKey }}
                          testID={`homework-subject-${domain.domainKey}`}
                          style={s.softBtn}
                        >
                          <Text style={s.softBtnText}>{domain.label}</Text>
                        </Pressable>
                      </ScanTarget>
                    ))}
                  </View>
                </>
              )}
            </View>
          ) : null}

          {activePhase === "guided" && studioDomain && (exampleCardAuthorization.guidedAllowed || exampleCardAuthorization.suggestedRepliesAllowed) ? (
            <View style={s.studioSection} testID="homework-studio-guided">
              {exampleCardAuthorization.guidedAllowed && <View testID="homework-studio-guided-prompts">
                {studioDomain.guidedPrompts.map((gp, gi) => (
                <Text key={gi} style={s.studioStepItem}>{`• ${gp}`}</Text>
                ))}
              </View>}
              {exampleCardAuthorization.suggestedRepliesAllowed && <View style={s.coachRow} testID="homework-studio-suggested-replies">
                {studioDomain.coachPrompts.map((cp, ci) => (
                  <Pressable
                    key={ci}
                    onPress={() => {
                      if (thinking) return;
                      setChatOpen(true);
                      void sendChatTurn(cp.message, { isCheck: false });
                    }}
                    disabled={thinking}
                    accessibilityRole="button"
                    testID={`homework-coach-prompt-${ci}`}
                    style={[s.coachBtn, { minHeight: 44 }, thinking && s.dim]}
                  >
                    <Text style={s.coachBtnText}>{cp.label}</Text>
                  </Pressable>
                ))}
              </View>}
              <Pressable
                onPress={() => setPhaseForCurrent("attempt")}
                accessibilityRole="button"
                testID="homework-studio-next-attempt"
                style={[s.softBtn, { minHeight: 44, marginTop: 8 }]}
              >
                <Text style={[s.softBtnText, { color: C.primaryDeep }]}>
                  {msg("studioGoAttempt", "Try my own answer")}{" "}<DirArrow dir="forward" />
                </Text>
              </Pressable>
            </View>
          ) : null}

          {activePhase === "attempt" && studioDomain ? (
            <View style={s.studioSection} testID="homework-studio-attempt">
              <Text style={s.typedLabel}>{studioDomain.workNotesLabel}</Text>
              <TextInput
                value={workNotes[index] ?? ""}
                onChangeText={(val) => {
                  const nextNotes = { ...workNotes, [index]: val };
                  setWorkNotes(nextNotes);
                  setNeedAnswerNudge(false);
                  scheduleDraftSave(buildPatchSnapshot({ nextNotes }), false);
                }}
                placeholder={studioDomain.workNotesPlaceholder}
                placeholderTextColor={C.warmInkFaint}
                accessibilityLabel={studioDomain.workNotesLabel}
                multiline
                style={[s.typedInput, { minHeight: 72 }]}
                testID="homework-work-notes"
              />
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Answers · a selection is a DRAFT, never graded here. */}
      {presymPictureMode ? (
        <View accessibilityLabel={tp("answerLabel")} style={s.presymGrid}>
          {rawChoices.map((choice, ci) => {
            const selected = picks[index] === ci;
            const selectPresym = () => {
              const nextPicks = { ...picks, [index]: ci };
              setPicks(nextPicks);
              speak(choice);
              store.send(index, "checked");
              scheduleDraftSave(buildPatchSnapshot({ nextPicks }), true);
            };
            return (
              <ScanTarget key={ci} asChild label={choice} onActivate={selectPresym}>
                <Pressable
                  onPress={selectPresym}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  testID={`homework-presym-choice-${ci}`}
                  style={[s.presymChoice, { borderColor: selected ? C.primary : C.warmControlBorder }]}
                >
                  <Text style={s.presymChoiceText}>{choice}</Text>
                </Pressable>
              </ScanTarget>
            );
          })}
        </View>
      ) : !presym && choices.length > 0 ? (
        <View accessibilityLabel={tw("answerLabel")} style={{ gap: 10, marginTop: 14 }} testID="homework-choices">
          {choices.map((choice, ci) => {
            const selected = picks[index] === ci;
            const selectChoice = () => {
              const nextPicks = { ...picks, [index]: ci };
              setPicks(nextPicks);
              setNeedAnswerNudge(false);
              if (nonverbal) speak(choice);
              scheduleDraftSave(buildPatchSnapshot({ nextPicks }), true);
            };
            return (
              <ScanTarget key={ci} asChild label={choice} onActivate={selectChoice}>
                <Pressable
                  onPress={selectChoice}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  testID={`homework-choice-${ci}`}
                  style={[
                    s.choiceBtn,
                    { minHeight: choiceMinH },
                    selected
                      ? { borderWidth: 2, borderColor: C.primary, backgroundColor: C.primaryWashDeep }
                      : { borderWidth: 1.5, borderColor: C.warmControlBorder, backgroundColor: "#FFFFFF" },
                  ]}
                >
                  <Text style={[s.choiceText, { color: selected ? C.sessionCompleteFg : C.warmInk }]}>{choice}</Text>
                </Pressable>
              </ScanTarget>
            );
          })}
        </View>
      ) : choices.length === 0 ? (
        <View style={{ marginTop: 14 }}>
          <Text style={s.typedLabel}>{tw("typedAnswerLabel")}</Text>
          <TextInput
            value={typed[index] ?? ""}
            onChangeText={(v) => {
              const nextTyped = { ...typed, [index]: v };
              setTyped(nextTyped);
              setNeedAnswerNudge(false);
              scheduleDraftSave(buildPatchSnapshot({ nextTyped }), false);
            }}
            placeholder={tw("typedAnswerPlaceholder")}
            placeholderTextColor={C.warmInkFaint}
            accessibilityLabel={tw("typedAnswerLabel")}
            style={s.typedInput}
            testID="homework-typed-answer"
          />
          {presym ? (
            <View style={{ flexDirection: "row", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
              <Pressable
                onPress={async () => {
                  if (workbench.hasServerWork) {
                    workbench.schedule(problem, index, {
                      selectedChoiceIndex: null,
                      answerText: "",
                      notes: "",
                      disposition: "skipped",
                    }, true);
                    if (!(await workbench.flushItem(problem, index))) return;
                  }
                  store.send(index, "saved_for_later");
                  if (index < total - 1) goTo(index + 1);
                }}
                accessibilityRole="button"
                testID="homework-finish-on-paper"
                style={[s.softBtn, { minHeight: 44 }]}
              >
                <Text style={s.softBtnText}>{tw("finishOnPaper")}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  store.send(index, "saved_for_later");
                  if (index < total - 1) goTo(index + 1);
                }}
                accessibilityRole="button"
                testID="homework-save-later-presym"
                style={[s.softBtn, { minHeight: 44 }]}
              >
                <Text style={s.softBtnText}>{tw("saveForLater")}</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Presym: hear it again via the real mobile speech seam. */}
      {presym ? (
        <ScanTarget asChild label={tp("hearAgain")} onActivate={() => speak(text)}>
          <Pressable
            onPress={() => speak(text)}
            accessibilityRole="button"
            testID="homework-presym-hear"
            style={[s.hearAgain, { minHeight: Math.max(64, hitTarget) }]}
          >
            <Text style={s.hearAgainText}>{tp("hearAgain")}</Text>
          </Pressable>
        </ScanTarget>
      ) : null}

      {/* Honest check status · a nudge or a neutral confirmation, NEVER a verdict. */}
      <View accessibilityLiveRegion="polite" style={{ marginTop: 10 }}>
        {needAnswerNudge ? (
          <Text style={s.nudgeText} testID="homework-check-nudge">{tw("checkNeedAnswer")}</Text>
        ) : null}
        {checkingStep && currentWorkRecord?.steps.length ? (
          <View style={{ marginTop: 8, padding: 12, borderRadius: 12, backgroundColor: C.primaryWash2 }} accessibilityLabel={tw("pickStepToCheck")} testID="homework-pick-step">
            <Text style={s.typedLabel}>{tw("pickStepToCheck")}</Text>
            <View style={{ gap: 8, marginTop: 8 }}>
              {currentWorkRecord.steps.map((step) => {
                const stepText = homeworkWorkStepText(currentWorkRecord, step.stepId);
                if (!stepText.trim()) return null;
                return (
                  <Pressable
                    key={step.stepId}
                    onPress={() => {
                      setCheckingStep(false);
                      void sendChatTurn(tl("checkMessage", { n: questionNumber, answer: stepText }), {
                        isCheck: true,
                        selectedStepId: step.stepId,
                      });
                    }}
                    disabled={thinking}
                    accessibilityRole="button"
                    testID={`homework-check-step-${step.stepId}`}
                    style={[s.softBtn, { minHeight: 44 }]}
                  >
                    <Text style={s.softBtnText}>{stepText}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
        {checkSentFor === index ? (
          <View style={s.checkSent} testID="homework-check-sent">
            <Text style={s.checkSentText}>
              {tutorName ? tw("checkSent", { name: tutorName }) : tw("checkSentGeneric")}
            </Text>
          </View>
        ) : null}
        {workbench.states[problemNumberKey] === "saving" ? <Text style={s.nudgeText}>{tw("workSaving")}</Text> : null}
        {workbench.states[problemNumberKey] === "saved" ? <Text style={s.checkSentText} testID="homework-work-saved">{tw("workSaved")}</Text> : null}
        {workbench.states[problemNumberKey] === "failed" ? (
          <View style={{ marginTop: 8, gap: 6 }} testID="homework-work-local">
            <Text style={s.nudgeText}>{tw("workSavedOnDevice")}</Text>
            <Pressable onPress={() => void workbench.flushItem(problem, index)} accessibilityRole="button">
              <Text style={s.softBtnText}>{tw("retryWorkSave")}</Text>
            </Pressable>
          </View>
        ) : null}
        {workbench.states[problemNumberKey] === "too_large" ? <Text style={s.nudgeText} testID="homework-work-too-large">{tw("workTooLarge")}</Text> : null}
        {workbench.states[problemNumberKey] === "artifact_local" ? <Text style={s.nudgeText}>{tw("artifactLocalOnly")}</Text> : null}
        {workMessage ? <Text style={s.nudgeText}>{workMessage}</Text> : null}
        {workbench.conflicts[problemNumberKey] ? (
          <View style={{ marginTop: 8, padding: 12, borderRadius: 12, backgroundColor: C.warnWash }} testID="homework-work-conflict">
            <Text style={s.typedLabel}>{tw("workConflict")}</Text>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
              <Pressable
                onPress={() => void workbench.retryMine(problem, index, {
                  selectedChoiceIndex: picks[index] ?? null,
                  answerText: typed[index] ?? "",
                  notes: workNotes[index] ?? "",
                })}
                accessibilityRole="button"
                style={s.softBtn}
              >
                <Text style={s.softBtnText}>{tw("keepMine")}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  const saved = workbench.acceptSaved(problemNumberKey);
                  const draft = homeworkWorkDraftOf(saved ?? undefined, choices.length);
                  if (!draft) return;
                  setPicks((current) => {
                    const next = { ...current };
                    if (draft.selectedChoiceIndex === null) delete next[index];
                    else next[index] = draft.selectedChoiceIndex;
                    return next;
                  });
                  setTyped((current) => ({ ...current, [index]: draft.answerText }));
                  setWorkNotes((current) => ({ ...current, [index]: draft.notes }));
                }}
                accessibilityRole="button"
                style={s.softBtn}
              >
                <Text style={s.softBtnText}>{tw("useSaved")}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        {currentWorkRecord?.rebindRequired ? (
          <View style={{ marginTop: 8, padding: 12, borderRadius: 12, backgroundColor: C.warnWash }} testID="homework-work-rebind">
            <Text style={s.typedLabel}>{tw("workRebindTitle")}</Text>
            <Text style={s.adaptedNote}>{tw("workRebindReadOnly")}</Text>
            <Text style={[s.studioStepItem, { marginTop: 8 }]}>
              {currentWorkRecord.value.parts.map((part) => {
                const value = part as Record<string, unknown>;
                return typeof value.text === "string" ? value.text : value.kind === "selection" ? tw("savedChoice") : "";
              }).filter(Boolean).join("\n")}
            </Text>
            <Pressable
              onPress={async () => {
                const confirmed = await api.confirmHomeworkQuestions(assignment.id, {
                  learnerId,
                  expectedVersion: session?.assignmentVersion ?? 1,
                  ...(session?.artifactId ? { artifactId: session.artifactId } : {}),
                  items: [{ itemNumber: problemNumberKey }],
                });
                if (confirmed.status === "success") await workbench.rebind(problem, index);
              }}
              accessibilityRole="button"
              style={[s.softBtn, { minHeight: 44, marginTop: 8 }]}
            >
              <Text style={s.softBtnText}>{tw("confirmUpdatedQuestion")}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      {hintMessages.length > 0 && !presym ? (
        <View style={{ marginTop: 12, padding: 14, borderRadius: 12, backgroundColor: C.warnWash }} testID="homework-served-hint">
          <Text style={s.typedLabel}>{tw("latestHint")}</Text>
          <Text style={[s.studioStepItem, { marginTop: 8 }]}>{hintMessages[hintMessages.length - 1]?.content}</Text>
          {hintMessages.length > 1 ? (
            <View style={{ marginTop: 10 }}>
              <Pressable onPress={() => setShowEarlierHints((shown) => !shown)} accessibilityRole="button">
                <Text style={s.softBtnText}>{tw("earlierHints")}</Text>
              </Pressable>
              {showEarlierHints ? hintMessages.slice(0, -1).map((message, hintIndex) => (
                <Text key={`${message.problemNumber ?? "item"}-${hintIndex}`} style={[s.studioStepItem, { marginTop: 6 }]}>
                  {message.content}
                </Text>
              )) : null}
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Per-item navigation + learner decisions (real events only). */}
      <View style={s.navRow}>
        <ScanTarget asChild label={tw("prev")} enabled={index > 0} onActivate={() => goTo(index - 1)}>
          <Pressable
            onPress={() => goTo(index - 1)}
            disabled={index === 0}
            accessibilityRole="button"
            style={[s.softBtn, { minHeight: 44 }, index === 0 && s.dim]}
          >
            <Text style={s.softBtnText}><DirArrow dir="back" />{"  "}{tw("prev")}</Text>
          </Pressable>
        </ScanTarget>
        <ScanTarget asChild label={tw("next")} enabled={index < total - 1} onActivate={() => goTo(index + 1)}>
          <Pressable
            onPress={() => goTo(index + 1)}
            disabled={index >= total - 1}
            accessibilityRole="button"
            style={[s.softBtn, { minHeight: 44 }, index >= total - 1 && s.dim]}
          >
            <Text style={s.softBtnText}>{tw("next")}{"  "}<DirArrow dir="forward" /></Text>
          </Pressable>
        </ScanTarget>
      </View>
      {!presym ? (
        <View style={s.navRow}>
          <ScanTarget
            asChild
            label={tw("saveForLater")}
            onActivate={() => {
              store.send(index, "saved_for_later");
              if (index < total - 1) goTo(index + 1);
            }}
          >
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
          </ScanTarget>
          <ScanTarget
            asChild
            label={tw("markDone")}
            onActivate={() => {
              store.send(index, "marked_done");
              if (index < total - 1) goTo(index + 1);
            }}
          >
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
          </ScanTarget>
        </View>
      ) : null}
      {!presym ? <Text style={[s.adaptedNote, { marginTop: 4 }]}>{tw("doneIsSelfReported")}</Text> : null}

      {finishError ? (
        <Text style={s.error} accessibilityLiveRegion="polite">{ths("finishError")}</Text>
      ) : null}

      {/* §5.10-C action bar. Presym keeps only break + exit (W3 §10). */}
      <View style={s.actionBar}>
        {!presym ? (
          <>
            <ScanTarget asChild label={tw("check")} enabled={!thinking} onActivate={checkMyThinking}>
              <Pressable onPress={checkMyThinking} disabled={thinking} accessibilityRole="button" testID="homework-check" style={[s.primary, thinking && s.dim]}>
                <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: minH }]}>
                  <Text style={s.primaryText}>{tw("check")}</Text>
                </LinearGradient>
              </Pressable>
            </ScanTarget>
            {chatOffNotice ? <HomeworkChatOffNotice nextStep={chatOffNotice} testID="homework-helper-chat-notice" /> : null}
            <View style={s.actionRow}>
              <ScanTarget asChild label={tw("help")} onActivate={openLadder}>
                <Pressable onPress={openLadder} accessibilityRole="button" testID="homework-help" style={[s.helpBtn, { minHeight: minH }]}>
                  <Text style={s.helpBtnText}>{tw("help")}</Text>
                </Pressable>
              </ScanTarget>
              <ScanTarget
                asChild
                label={tutorName ? tw("ask", { name: tutorName }) : tw("askGeneric")}
                onActivate={() => setChatOpen(true)}
              >
                <Pressable onPress={() => setChatOpen(true)} accessibilityRole="button" testID="homework-ask" style={[s.askBtn, { minHeight: minH }]}>
                  <Text style={s.askBtnText}>{tutorName ? tw("ask", { name: tutorName }) : tw("askGeneric")}</Text>
                </Pressable>
              </ScanTarget>
            </View>
            <View style={s.actionRow}>
              <ScanTarget asChild label={tw("scratchpad")} onActivate={() => setScratchOpen(true)}>
                <Pressable onPress={() => setScratchOpen(true)} accessibilityRole="button" testID="homework-scratchpad-open" style={[s.softBtn, { minHeight: minH, flex: 1 }]}>
                  <Text style={[s.softBtnText, { color: C.primaryDark }]}>{tw("scratchpad")}</Text>
                </Pressable>
              </ScanTarget>
              <ScanTarget asChild label={tw("breakBtn")} onActivate={() => setSubview("break")}>
                <Pressable onPress={() => setSubview("break")} accessibilityRole="button" testID="homework-break-open" style={[s.breakBtn, { minHeight: minH }]}>
                  <Text style={s.breakBtnText}>{tw("breakBtn")}</Text>
                </Pressable>
              </ScanTarget>
            </View>
          </>
        ) : (
          <View style={s.actionRow}>
            <ScanTarget asChild label={tw("breakBtn")} onActivate={() => setSubview("break")}>
              <Pressable onPress={() => setSubview("break")} accessibilityRole="button" testID="homework-break-open" style={[s.breakBtn, { minHeight: minH, flex: 1 }]}>
                <Text style={s.breakBtnText}>{tw("breakBtn")}</Text>
              </Pressable>
            </ScanTarget>
            <ScanTarget asChild label={tablet ? tw("exit") : tw("exitShort")} onActivate={() => void flushAndOpenExit()}>
              <Pressable onPress={() => void flushAndOpenExit()} accessibilityRole="button" style={[s.softBtn, { minHeight: minH, flex: 1 }]}>
                <Text style={s.softBtnText}>{tablet ? tw("exit") : tw("exitShort")}</Text>
              </Pressable>
            </ScanTarget>
          </View>
        )}
        {!presym ? (
          finishing ? (
            <View style={[s.primary, s.busy, { minHeight: minH }]}>
              <ActivityIndicator color="#fff" />
              <Text style={s.primaryText}>  {ths("finishing")}</Text>
            </View>
          ) : (
            <ScanTarget asChild label={tw("allDone")} onActivate={() => void finish()}>
              <Pressable onPress={() => void finish()} accessibilityRole="button" testID="homework-all-done" style={[s.allDoneBtn, { minHeight: minH }]}>
                <Text style={s.allDoneText}>{tw("allDone")}</Text>
              </Pressable>
            </ScanTarget>
          )
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: C.warmCardBorder, borderRadius: 12 },
  back: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8, marginBottom: 14 },
  backText: { fontWeight: "800", fontSize: 16, color: C.primary, fontFamily: FONT.body },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.warmInk },
  meta: { fontSize: 14, fontFamily: FONT.body, marginTop: 2, color: C.warmInkSoft },
  loading: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 8, padding: 16 },
  loadingText: { fontWeight: "700", fontSize: 16, color: C.warmInkSoft, fontFamily: FONT.body },

  resumeBanner: { marginTop: 12, backgroundColor: C.sessionResumedBg, borderWidth: 1.5, borderColor: C.sessionResumedBorder, borderRadius: 8, paddingHorizontal: 13, paddingVertical: 10 },
  resumeBannerText: { fontSize: 16, fontWeight: "700", color: C.sessionResumedFg, fontFamily: FONT.body },

  worksheetTitle: { fontSize: 14, fontWeight: "800", letterSpacing: 0.7, color: C.warmInkSoft, marginBottom: 6, fontFamily: FONT.body },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  itemChip: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  itemChipLabel: { fontSize: 14, fontWeight: "800", fontFamily: FONT.body },
  itemStatePill: { borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  itemStateText: { fontSize: 12, fontWeight: "800", fontFamily: FONT.body },

  caregiverNote: { marginTop: 12, backgroundColor: C.sessionResumedBg, borderWidth: 1.5, borderColor: C.sessionResumedBorder, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 11 },
  caregiverNoteText: { fontSize: 16, fontWeight: "700", lineHeight: 24, color: C.sessionResumedFg, fontFamily: FONT.body },

  questionCard: { marginTop: 12, borderRadius: 12, padding: 16, overflow: "hidden" },
  questionStrip: { position: "absolute", top: 0, left: 0, right: 0, height: 5, backgroundColor: C.primary, opacity: 0.85 },
  questionHead: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 4 },
  questionEyebrow: { fontSize: 14, fontWeight: "800", letterSpacing: 0.6, color: C.primaryDeep, fontFamily: FONT.body },
  fromWorksheetPill: { backgroundColor: C.sessionOfflineBg, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  fromWorksheetText: { fontSize: 12, fontWeight: "800", color: C.sessionOfflineFg, fontFamily: FONT.body },
  readAloudBtn: { marginLeft: "auto", width: 44, height: 44, borderRadius: 8, borderWidth: 1.5, borderColor: C.warmControlBorder, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF" },
  problemText: { marginTop: 10, fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 22, lineHeight: 28, color: C.warmInk },
  wordingToggleBtn: { alignSelf: "flex-start", marginTop: 8, borderWidth: 1, borderColor: C.warmControlBorder, borderRadius: 6, paddingHorizontal: 10, justifyContent: "center", backgroundColor: C.warmSoftBg },
  wordingToggleText: { fontSize: 13, fontWeight: "800", color: C.primaryDeep, fontFamily: FONT.body },
  visualSupportsBox: { marginTop: 8, borderRadius: 8, borderWidth: 1, borderColor: C.primaryBorderLight, backgroundColor: C.sessionResumedBg, padding: 10, gap: 4 },
  visualSupportText: { fontSize: 14, fontWeight: "700", color: C.sessionCompleteFg, fontFamily: FONT.body },
  parentGuide: { marginTop: 8, fontSize: 16, fontWeight: "600", lineHeight: 24, color: C.warmInkSoft, fontFamily: FONT.body },
  adaptedNote: { marginTop: 8, fontSize: 16, fontWeight: "600", color: C.warmInkSoft, fontFamily: FONT.body },

  studioCard: { marginTop: 12, padding: 14, gap: 10 },
  studioHeader: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 17, color: C.warmInk },
  studioPhaseRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  studioPhaseTab: { flexGrow: 1, borderRadius: 8, borderWidth: 1.5, paddingHorizontal: 10, alignItems: "center", justifyContent: "center" },
  studioPhaseTabActive: { borderColor: C.primary, backgroundColor: C.primaryWashDeep },
  studioPhaseTabIdle: { borderColor: C.warmControlBorder, backgroundColor: "#FFFFFF" },
  studioPhaseText: { fontSize: 13, fontWeight: "800", color: C.warmInkSoft, fontFamily: FONT.body },
  studioPhaseTextActive: { color: C.sessionCompleteFg },
  studioSection: { gap: 6 },
  studioBadge: { fontSize: 12, fontWeight: "800", color: C.primaryDeep, fontFamily: FONT.body },
  studioModelPrompt: { fontSize: 15, fontWeight: "700", lineHeight: 22, color: C.warmInk, fontFamily: FONT.body },
  studioStepItem: { fontSize: 14, fontWeight: "600", lineHeight: 20, color: C.warmInkSoft, fontFamily: FONT.body },
  studioIntegrity: { fontSize: 13, fontWeight: "700", color: C.teal, fontFamily: FONT.body, marginTop: 2 },
  studioOrganizer: { marginTop: 6, borderRadius: 8, borderWidth: 1, borderColor: C.warmCardBorder, backgroundColor: C.warmSoftBg, padding: 10, gap: 4 },
  studioOrganizerTitle: { fontSize: 14, fontWeight: "800", color: C.warmInk, fontFamily: FONT.body },
  coachRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
  coachBtn: { borderWidth: 1.5, borderColor: C.primaryBorderLight, backgroundColor: C.sessionResumedBg, borderRadius: 8, paddingHorizontal: 12, alignItems: "center", justifyContent: "center" },
  coachBtnText: { fontSize: 14, fontWeight: "800", color: C.sessionCompleteFg, fontFamily: FONT.body },

  presymGrid: { flexDirection: "row", flexWrap: "wrap", gap: 14, marginTop: 14 },
  presymChoice: { flexGrow: 1, flexBasis: "40%", minHeight: 160, borderWidth: 4, borderRadius: 12, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", padding: 14 },
  presymChoiceText: { fontFamily: FONT.heading, fontWeight: "600", fontSize: 22, color: C.warmInk, textAlign: "center" },
  hearAgain: { marginTop: 12, borderWidth: 2, borderColor: C.warmControlBorder, borderRadius: 8, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  hearAgainText: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 18, color: C.warmInkSoft },

  choiceBtn: { borderRadius: 8, paddingHorizontal: 16, paddingVertical: 12, justifyContent: "center" },
  choiceText: { fontSize: 16, fontWeight: "800", fontFamily: FONT.body },
  typedLabel: { fontSize: 16, fontWeight: "800", color: C.warmInkSoft, fontFamily: FONT.body },
  typedInput: { marginTop: 6, borderWidth: 1.5, borderColor: C.warmControlBorder, borderRadius: 8, backgroundColor: "#FFFFFF", paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, fontWeight: "600", color: C.warmInk, fontFamily: FONT.body },

  nudgeText: { fontSize: 16, fontWeight: "700", color: C.sessionOfflineFg, fontFamily: FONT.body },
  checkSent: { backgroundColor: C.sessionResumedBg, borderWidth: 1, borderColor: C.sessionResumedBorder, borderRadius: 8, paddingHorizontal: 13, paddingVertical: 10 },
  checkSentText: { fontSize: 16, fontWeight: "700", color: C.sessionResumedFg, fontFamily: FONT.body },

  navRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  softBtn: { borderWidth: 1.5, borderColor: C.warmControlBorder, backgroundColor: "#FFFFFF", borderRadius: 8, paddingHorizontal: 15, alignItems: "center", justifyContent: "center" },
  softBtnText: { fontSize: 16, fontWeight: "800", color: C.warmInkSoft, fontFamily: FONT.body },
  laterBtn: { borderWidth: 1.5, borderColor: C.sessionOfflineBorder, backgroundColor: C.sessionOfflineBg, borderRadius: 8, paddingHorizontal: 15, alignItems: "center", justifyContent: "center" },
  laterBtnText: { fontSize: 16, fontWeight: "800", color: C.sessionOfflineFg, fontFamily: FONT.body },
  doneBtn: { borderWidth: 1.5, borderColor: C.sessionSavedBorder, backgroundColor: C.sessionSavedBg, borderRadius: 8, paddingHorizontal: 15, alignItems: "center", justifyContent: "center" },
  doneBtnText: { fontSize: 16, fontWeight: "800", color: C.sessionSavedFg, fontFamily: FONT.body },
  dim: { opacity: 0.45 },

  actionBar: { marginTop: 16, gap: 10 },
  actionRow: { flexDirection: "row", gap: 8 },
  helpBtn: { flex: 1, borderWidth: 1.5, borderColor: C.warnBorder, backgroundColor: C.warnWashCream, borderRadius: 8, paddingHorizontal: 12, alignItems: "center", justifyContent: "center" },
  helpBtnText: { fontSize: 16, fontWeight: "800", color: C.sessionSavingFg, fontFamily: FONT.body },
  askBtn: { flex: 1, borderWidth: 1.5, borderColor: C.primaryBorderLight, backgroundColor: C.sessionResumedBg, borderRadius: 8, paddingHorizontal: 12, alignItems: "center", justifyContent: "center" },
  askBtnText: { fontSize: 16, fontWeight: "800", color: C.sessionCompleteFg, fontFamily: FONT.body },
  breakBtn: { borderWidth: 1.5, borderColor: C.calmBorder, backgroundColor: C.calmBg, borderRadius: 8, paddingHorizontal: 16, alignItems: "center", justifyContent: "center" },
  breakBtnText: { fontSize: 16, fontWeight: "800", color: C.calmFg, fontFamily: FONT.body },
  allDoneBtn: { borderWidth: 1.5, borderColor: C.sessionSavedBorder, backgroundColor: C.sessionSavedBg, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  allDoneText: { fontSize: 16, fontWeight: "800", color: C.sessionSavedFg, fontFamily: FONT.body },

  error: { color: C.dangerInk, fontWeight: "700", fontSize: 16, marginTop: 10, textAlign: "center", fontFamily: FONT.body },
  primary: { width: "100%", borderRadius: 8, overflow: "hidden" },
  primaryGrad: { flexDirection: "row", gap: 10, alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
  busy: { flexDirection: "row", alignItems: "center", justifyContent: "center", backgroundColor: C.primary },
  primaryText: { color: "#fff", fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16 },

  exitCard: { alignItems: "center", gap: 10, borderRadius: 12, padding: 22 },
  exitTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, textAlign: "center" },
  statePill: { backgroundColor: C.warmSoftBg, borderWidth: 1, borderColor: C.warmSoftBorder, borderRadius: 6, paddingHorizontal: 13, paddingVertical: 8 },
  statePillText: { fontSize: 14, fontWeight: "700", color: C.warmInkSoft, fontFamily: FONT.body },
  exitBody: { fontSize: 16, fontWeight: "600", lineHeight: 24, color: C.warmInkSoft, textAlign: "center", fontFamily: FONT.body },

  summaryTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.warmInk },
  summarySub: { fontSize: 16, fontWeight: "700", color: C.warmInkSoft, marginTop: 2, fontFamily: FONT.body },
  summaryRow: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 8, paddingHorizontal: 13, paddingVertical: 10 },
  summaryNum: { width: 28, height: 28, borderRadius: 8, backgroundColor: C.warnWashSand, alignItems: "center", justifyContent: "center" },
  summaryNumText: { fontSize: 14, fontWeight: "800", color: C.warmInk, fontFamily: FONT.body },
  summaryText: { flex: 1, minWidth: 0, fontSize: 16, fontWeight: "700", color: C.warmInk, fontFamily: FONT.body },
  tagPill: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 9, paddingVertical: 3 },
  tagPillText: { fontSize: 14, fontWeight: "800", fontFamily: FONT.body },
  countRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  countPill: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: C.warmControlBorder, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 6 },
  countPillText: { fontSize: 14, fontWeight: "800", color: C.warmInkSoft, fontFamily: FONT.body },
});
