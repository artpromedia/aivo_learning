"use client";

/**
 * Tutor-Led Homework Teaching Studio Workspace (W3 §5.10–§5.17 + Remediation
 * HWI-01, HWF-01..HWF-06).
 *
 * Truth & Pedagogical Safeguards:
 *  - 3-Phase Tutor-Led Studio ("1. Teach This Idea" → "2. Try Together" →
 *    "3. My Attempt & Check") across all 16 canonical homework experiences and
 *    14 tutors (`resolveHomeworkStudioDomain`). Parallel worked examples NEVER
 *    solve or reveal the learner's own homework answer.
 *  - "Check my thinking" NEVER client-grades: the learner's draft answer goes
 *    into the REAL contextual chat (`sendHomeworkMessage`) and the tutor's
 *    server-grounded reply is the feedback.
 *  - Recoverable original vs adapted worksheet text (`extractOriginalVsAdaptedProblem`),
 *    `visual_supports`, `accommodation_notes`, and authorized uploaded page
 *    preview (`api.getHomeworkArtifact`) preserve math/science/code fidelity.
 *  - `non_verbal` and `pre_symbolic` profiles preserve ALL answer choices (`A`–`D`),
 *    never dropping choices C/D (`HWF-02`).
 *  - Per-question drafts, work notes, studio phases, and chat messages hydrate
 *    from `session.messages` + `session.runtimeState` and sync via
 *    `PATCH /api/tutors/homework/session/:id/state`; `Save & Exit` awaits
 *    `store.flush()` before claiming saved (`HWF-03`).
 */
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, Volume2 } from "lucide-react";
import {
  type HomeworkItemState,
  type TutorShellDefinition,
} from "@aivo/lesson-shell/client";
import { StateBanner, useReducedMotion } from "@aivo/learner-ui";
import {
  homeworkProblemNumber,
  type HomeworkChatMessage,
  type HomeworkProblem,
  type HomeworkSessionStart,
  type HomeworkStudioPhase,
} from "@/lib/contracts/types";
import type { LearnerSupportProfile } from "@/components/home/contract";
import * as api from "@/lib/api";
import type { HomeworkSessionStateSnapshot } from "@/lib/api";
import { homeworkChatFailureOf, type HomeworkChatFailure, type HomeworkHelperChatState } from "@/lib/api/homework-help";
import { discoveryFailure } from "@/lib/discovery-hold";
import { cn } from "@/lib/cn";
import { useSpeech, useSpeechRecognition } from "@/lib/useSpeech";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import { EmergencyAssist } from "@/components/learner/focus/EmergencyAssist";
import { DiscoveryHoldScreen } from "@/components/learner/DiscoveryHoldScreen";
import { FOCUS_RING, PRIMARY_CTA_STYLE } from "@/components/learner/lesson-shell/identity";
import { useHomeworkItemProgress } from "./useHomeworkItemProgress";
import { homeworkWorkDraftOf, homeworkWorkStepText } from "./homeworkWorkModel";
import { useHomeworkServerWork } from "./useHomeworkServerWork";
import { HomeworkChatPanel } from "./HomeworkChatPanel";
import { HomeworkSolutionReveal } from "./HomeworkSolutionReveal";
import { HomeworkBreakOverlay } from "./HomeworkBreakOverlay";
import { HomeworkScratchpadOverlay } from "./HomeworkScratchpadOverlay";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";
import {
  authorizeHomeworkExampleCard,
  HOMEWORK_DOMAIN_CATALOG,
  HOMEWORK_STUDIO_PHASES,
  extractOriginalVsAdaptedProblem,
  resolveHomeworkStudioDomainStrict,
  type HomeworkStudioDomainKey,
} from "./homeworkStudioModel";

function problemText(p: HomeworkProblem): string {
  if (typeof p === "string") return p;
  return p.adapted || p.problem_text || p.original || p.text || "";
}
function problemChoices(p: HomeworkProblem): string[] {
  if (typeof p === "string") return [];
  const choices = p.choices?.length ? p.choices : p.extracted_choices;
  return Array.isArray(choices) ? choices.filter((c) => typeof c === "string" && c.trim()) : [];
}

const STATE_CHIP: Record<HomeworkItemState, { fg: string; bg: string; border: string }> = {
  not_seen: { fg: "var(--learner-warm-ink-soft)", bg: "#FFFFFF", border: "var(--learner-warm-control-border)" },
  seen: { fg: "#0E7490", bg: "#ECFEFF", border: "#A5F3FC" },
  tried: { fg: "#0E7490", bg: "#ECFEFF", border: "#A5F3FC" },
  got_help: { fg: "#0E7490", bg: "#ECFEFF", border: "#A5F3FC" },
  done: { fg: "#047857", bg: "#ECFDF5", border: "#A7F3D0" },
  saved_for_later: { fg: "#8A5A00", bg: "#FFF7E6", border: "#F4D9A6" },
};

const SUMMARY_TAG: Record<HomeworkItemState, { fg: string; bg: string; border: string }> = {
  done: { fg: "#047857", bg: "#ECFDF5", border: "#A7F3D0" },
  got_help: { fg: "#5B21B6", bg: "#F5F3FF", border: "#DDD6FE" },
  tried: { fg: "#0E7490", bg: "#ECFEFF", border: "#A5F3FC" },
  seen: { fg: "var(--learner-warm-ink-soft)", bg: "#F5F2EE", border: "var(--learner-warm-control-border)" },
  not_seen: { fg: "var(--learner-warm-ink-soft)", bg: "#F5F2EE", border: "var(--learner-warm-control-border)" },
  saved_for_later: { fg: "#8A5A00", bg: "#FFF7E6", border: "#F4D9A6" },
};

export interface HomeworkWorkspaceProps {
  learnerId: string;
  assignmentId: string;
  session: HomeworkSessionStart;
  captureEnabled: boolean;
  /** The session's REAL adapted/extracted problems (non-empty text only). */
  problems: HomeworkProblem[];
  profile: LearnerSupportProfile;
  /** Subject tutor resolved from the session's tutorSku, null when unknown. */
  tutor: TutorShellDefinition | null;
  onSessionState?: (snapshot: HomeworkSessionStateSnapshot) => void;
  /** E2E-02: whether helper chat can answer for this learner now (capabilities), null when unknown. */
  helperChat?: HomeworkHelperChatState | null;
}

/** A failure that carries no typed block: offer the retry (try_again). */
const UNTYPED_CHAT_FAILURE: HomeworkChatFailure = { nextStep: "try_again", cue: null };

export function HomeworkWorkspace({
  learnerId,
  assignmentId,
  session,
  captureEnabled,
  problems,
  profile,
  tutor,
  onSessionState,
  helperChat = null,
}: HomeworkWorkspaceProps) {
  const t = useTranslations("homeworkHelper.workspace");
  const tl = useTranslations("homeworkHelper.chatPanel");
  const tx = useTranslations("homeworkHelper.exitScreen");
  const tsum = useTranslations("homeworkHelper.summaryScreen");
  const tp = useTranslations("homeworkHelper.presym");
  const ts = useTranslations("homeworkHelper.session");
  const tw = useTranslations("learner.work");
  const locale = useLocale();
  const router = useRouter();
  const { speak, supported: speechSupported } = useSpeech();
  const reducedMotion = useReducedMotion();

  const presym = profile === "pre_symbolic";
  const nonverbal = profile === "non_verbal";
  const total = problems.length;
  const tutorName = tutor?.name ?? null;
  const assignmentVersion = session.assignmentVersion ?? 1;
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

  const store = useHomeworkItemProgress(learnerId, assignmentId, total, {
    sessionId: session.sessionId,
    assignmentVersion,
    initialRuntimeState: session.runtimeState,
    onDiscoveryGate,
  });
  const workbench = useHomeworkServerWork({
    sessionId: session.sessionId,
    sessionWork: session.work,
    assignmentId,
    learnerId,
    problems,
    onSessionState,
  });

  const [index, setIndex] = React.useState(0);
  const [ready, setReady] = React.useState(false);
  const [subview, setSubview] = React.useState<null | "break" | "exit">(null);
  const [savingExit, setSavingExit] = React.useState(false);
  const [scratchOpen, setScratchOpen] = React.useState(false);
  const [showOriginalText, setShowOriginalText] = React.useState<Record<number, boolean>>({});
  const [artifactOpen, setArtifactOpen] = React.useState(false);
  const [artifactState, setArtifactState] = React.useState<
    | { status: "idle" }
    | { status: "loading" }
    | { status: "ready"; dataUri: string | null; mimeType: string }
    | { status: "unavailable" }
  >({ status: "idle" });

  // Hydrate drafts & studio phases from server runtimeState on mount (HWF-03).
  const initialHydration = React.useMemo(() => {
    const initialPicks: Record<number, number> = {};
    const initialTyped: Record<number, string> = {};
    const initialNotes: Record<number, string> = {};
    const initialPhases: Record<number, HomeworkStudioPhase> = {};
    const savedDrafts = session.runtimeState?.drafts ?? {};
    const savedPhases = session.runtimeState?.studioPhases ?? {};

    problems.forEach((p, idx) => {
      const qKey = String(homeworkProblemNumber(p, idx + 1));
      const fallbackKey = String(idx + 1);
      const serverDraft = homeworkWorkDraftOf(session.work?.items?.[qKey], problemChoices(p).length);
      const draft = savedDrafts[qKey] ?? savedDrafts[fallbackKey];
      if (serverDraft) {
        if (serverDraft.selectedChoiceIndex !== null) initialPicks[idx] = serverDraft.selectedChoiceIndex;
        if (serverDraft.answerText) initialTyped[idx] = serverDraft.answerText;
        if (serverDraft.notes) initialNotes[idx] = serverDraft.notes;
      }
      if (!serverDraft && draft) {
        const choiceIdx = draft.selectedChoiceIndex ?? draft.selectedIndex;
        if (typeof choiceIdx === "number" && choiceIdx >= 0) {
          initialPicks[idx] = choiceIdx;
        }
        if (typeof draft.answerText === "string" && draft.answerText) {
          initialTyped[idx] = draft.answerText;
        }
        if (typeof draft.workNotes === "string" && draft.workNotes) {
          initialNotes[idx] = draft.workNotes;
        }
      }
      const savedPhase = savedPhases[qKey] ?? savedPhases[fallbackKey] ?? draft?.studioPhase;
      if (savedPhase === "model" || savedPhase === "guided" || savedPhase === "attempt") {
        initialPhases[idx] = savedPhase;
      }
    });

    return { initialPicks, initialTyped, initialNotes, initialPhases };
  }, [problems, session.runtimeState, session.work]);

  const [picks, setPicks] = React.useState<Record<number, number>>(() => initialHydration.initialPicks);
  const [typed, setTyped] = React.useState<Record<number, string>>(() => initialHydration.initialTyped);
  const [workNotes, setWorkNotes] = React.useState<Record<number, string>>(() => initialHydration.initialNotes);
  const [studioPhases, setStudioPhases] = React.useState<Record<number, HomeworkStudioPhase>>(
    () => initialHydration.initialPhases,
  );
  const [studioDomainOverrides, setStudioDomainOverrides] = React.useState<Record<number, HomeworkStudioDomainKey>>({});
  const [needAnswerNudge, setNeedAnswerNudge] = React.useState(false);

  // Real contextual chat — hydrated from server session.messages on resume!
  const [chatOpen, setChatOpen] = React.useState(
    () => Array.isArray(session.messages) && session.messages.length > 0,
  );
  const [messages, setMessages] = React.useState<HomeworkChatMessage[]>(() =>
    Array.isArray(session.messages) ? session.messages : [],
  );
  const [composer, setComposer] = React.useState("");
  const [thinking, setThinking] = React.useState(false);
  // E2E-02: why the last turn was not answered (null: it was), never a bare boolean.
  const [chatError, setChatError] = React.useState<HomeworkChatFailure | null>(null);
  const [workMessage, setWorkMessage] = React.useState<string | null>(null);
  const [solutionReply, setSolutionReply] = React.useState<
    NonNullable<HomeworkChatMessage["solutionReveal"]> | null
  >(null);
  const [checkSentFor, setCheckSentFor] = React.useState<number | null>(null);
  const [checkingStep, setCheckingStep] = React.useState(false);
  const activeIndexRef = React.useRef(index);
  activeIndexRef.current = index;
  const requestScopeRef = React.useRef(`${learnerId}:${assignmentId}:${session.sessionId}`);
  requestScopeRef.current = `${learnerId}:${assignmentId}:${session.sessionId}`;

  // Completion.
  const [finishing, setFinishing] = React.useState(false);
  const [finishError, setFinishError] = React.useState(false);
  const [finished, setFinished] = React.useState<{
    xpEarned?: number;
    states: HomeworkItemState[];
    counts: { done: number; tried: number; gotHelp: number; savedForLater: number };
  } | null>(null);

  // §5.16 resume: land on the item the progress rows / runtimeState say was in flight.
  React.useEffect(() => {
    if (store.hydrated && !ready) {
      setIndex(store.resumeIndex());
      setReady(true);
    }
  }, [store, ready]);

  const lastOpenedRef = React.useRef<number | null>(null);
  React.useEffect(() => {
    if (!ready || total === 0) return;
    if (lastOpenedRef.current === index) return;
    lastOpenedRef.current = index;
    store.send(index, "opened");
  }, [ready, index, total, store]);

  const problem = problems[index];
  const rawFallbackProblem = session.extractedProblems?.[index];
  const fidelity = React.useMemo(
    () => extractOriginalVsAdaptedProblem(problem, rawFallbackProblem),
    [problem, rawFallbackProblem],
  );
  const text =
    showOriginalText[index] && fidelity.originalText
      ? fidelity.originalText
      : fidelity.displayAdapted || (problem ? problemText(problem) : "");
  const readAloud = speechSupported ? () => speak(text) : null;

  const rawChoices = problem ? problemChoices(problem) : [];
  // HWF-02: Preserve ALL answer choices (A–D) for non_verbal and pre_symbolic
  // learners — never drop choices C/D on 3- or 4-choice worksheets.
  const choices = rawChoices;
  const presymPictureMode = presym && rawChoices.length > 0;
  const questionNumber = index + 1;
  const currentItemNumber = String(homeworkProblemNumber(problem, questionNumber));
  const currentWorkRecord = workbench.records[currentItemNumber];
  const hintMessages = messages.filter((message) =>
    message.role === "assistant" &&
    (message.rung === "reread" || message.rung === "prompt" || message.rung === "scaffold") &&
    (message.problemNumber == null || String(message.problemNumber) === String(questionNumber)),
  );
  const chatMessages = messages.filter((message) =>
    !(message.role === "assistant" &&
      (message.rung === "reread" || message.rung === "prompt" || message.rung === "scaffold")),
  );
  const canonicalProblemNumber = homeworkProblemNumber(problem, questionNumber);

  const domainSpec = React.useMemo(() => {
    const override = studioDomainOverrides[index];
    return override
      ? HOMEWORK_DOMAIN_CATALOG.find((domain) => domain.domainKey === override) ?? null
      : resolveHomeworkStudioDomainStrict({
        subject: session.subject,
        tutorSlug: tutor?.slug ?? null,
        problemText: fidelity.displayAdapted || text,
      });
  }, [studioDomainOverrides, index, session.subject, tutor?.slug, fidelity.displayAdapted, text]);
  const exampleCardAuthorization = authorizeHomeworkExampleCard(
    session.exampleCards,
    canonicalProblemNumber,
    domainSpec?.domainKey ?? null,
  );

  // Default studio phase is "model" (Teach First -> Guide -> Attempt).
  const explicitPhase = studioPhases[index];
  const activePhase: HomeworkStudioPhase = domainSpec ? explicitPhase ?? "model" : "model";

  const debounceTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyDraftRef = React.useRef<{
    itemIndex: number;
    qNum: number | string;
    pick?: number | null;
    answerText?: string;
    notes?: string;
    phase?: HomeworkStudioPhase;
  } | null>(null);

  const commitDraftSync = React.useCallback(
    async (snapshot: {
      qNum: number | string;
      pick?: number | null;
      answerText?: string;
      notes?: string;
      phase?: HomeworkStudioPhase;
    }) => {
      const rev = store.nextRevision();
      const qKey = String(snapshot.qNum);
      if (workbench.hasServerWork) {
        await store.syncSessionState({
          currentProblemNumber: snapshot.qNum,
          ...(snapshot.phase ? { studioPhase: snapshot.phase } : {}),
          clientRevision: rev,
          ...(snapshot.phase ? { studioPhases: { [qKey]: snapshot.phase } } : {}),
        });
        return;
      }
      await store.syncSessionState({
        currentProblemNumber: snapshot.qNum,
        ...(snapshot.phase ? { studioPhase: snapshot.phase } : {}),
        clientRevision: rev,
        drafts: {
          [qKey]: {
            ...(snapshot.answerText !== undefined ? { answerText: snapshot.answerText } : {}),
            ...(snapshot.pick !== undefined
              ? { selectedChoiceIndex: snapshot.pick, selectedIndex: snapshot.pick }
              : {}),
            ...(snapshot.notes !== undefined ? { workNotes: snapshot.notes } : {}),
            ...(snapshot.phase ? { studioPhase: snapshot.phase } : {}),
            clientRevision: rev,
            updatedAt: new Date().toISOString(),
          },
        },
        ...(snapshot.phase ? { studioPhases: { [qKey]: snapshot.phase } } : {}),
      });
    },
    [store, workbench.hasServerWork],
  );

  const scheduleDraftSync = React.useCallback(
    (
      nextState: {
        itemIndex: number;
        qNum: number | string;
        pick?: number | null;
        answerText?: string;
        notes?: string;
        phase?: HomeworkStudioPhase;
      },
      immediate = false,
    ) => {
      const problem = problems[nextState.itemIndex];
      if (workbench.hasServerWork && problem) {
        workbench.schedule(problem, nextState.itemIndex, {
          selectedChoiceIndex: nextState.pick ?? null,
          answerText: nextState.answerText ?? "",
          notes: nextState.notes ?? "",
        }, immediate);
      }
      dirtyDraftRef.current = nextState;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (immediate) {
        dirtyDraftRef.current = null;
        void commitDraftSync(nextState);
        return;
      }
      debounceTimerRef.current = setTimeout(() => {
        const pending = dirtyDraftRef.current;
        dirtyDraftRef.current = null;
        debounceTimerRef.current = null;
        if (pending) void commitDraftSync(pending);
      }, 450);
    },
    [commitDraftSync, problems, workbench.hasServerWork, workbench.schedule],
  );

  React.useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, []);

  const flushPendingDraftsAndEvents = React.useCallback(async (): Promise<boolean> => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const pending = dirtyDraftRef.current;
    dirtyDraftRef.current = null;
    if (pending) {
      await commitDraftSync(pending);
    }
    if (!(await workbench.flushAll())) return false;
    return store.flush();
  }, [commitDraftSync, store, workbench.flushAll]);

  const handleSaveAndExit = async () => {
    if (savingExit) return;
    setSavingExit(true);
    let saved = false;
    try {
      saved = await flushPendingDraftsAndEvents();
    } finally {
      setSavingExit(false);
    }
    if (saved) setSubview("exit");
  };

  const selectStudioPhase = (phase: HomeworkStudioPhase) => {
    setStudioPhases((prev) => ({ ...prev, [index]: phase }));
    scheduleDraftSync(
      {
        itemIndex: index,
        qNum: canonicalProblemNumber,
        pick: picks[index] ?? null,
        answerText: typed[index] ?? "",
        notes: workNotes[index] ?? "",
        phase,
      },
      true,
    );
  };

  const goTo = (next: number) => {
    if (next < 0 || next >= total || next === index) return;
    const nextQNum = homeworkProblemNumber(problems[next], next + 1);
    setIndex(next);
    setCheckingStep(false);
    setNeedAnswerNudge(false);
    if ("patchHomeworkSessionState" in api && typeof api.patchHomeworkSessionState === "function") {
      void store.syncSessionState({ currentProblemNumber: nextQNum });
    }
  };

  const toggleUploadedArtifact = async () => {
    const nextOpen = !artifactOpen;
    setArtifactOpen(nextOpen);
    if (!nextOpen || artifactState.status !== "idle") return;
    if (!("getHomeworkArtifact" in api) || typeof api.getHomeworkArtifact !== "function") {
      setArtifactState({ status: "unavailable" });
      return;
    }
    setArtifactState({ status: "loading" });
    try {
      const res = await api.getHomeworkArtifact(assignmentId);
      if (res.status === "success" && res.data?.contentBase64) {
        const mime = res.data.mimeType || "image/jpeg";
        const dataUri = mime.startsWith("image/")
          ? `data:${mime};base64,${res.data.contentBase64}`
          : null;
        setArtifactState({ status: "ready", dataUri, mimeType: mime });
      } else {
        setArtifactState({ status: "unavailable" });
      }
    } catch {
      setArtifactState({ status: "unavailable" });
    }
  };

  const draftAnswer = (): string | null => {
    const pick = picks[index];
    if (typeof pick === "number" && choices[pick] != null) return choices[pick];
    const typedText = (typed[index] ?? "").trim();
    if (typedText) return typedText;
    const notesText = (workNotes[index] ?? "").trim();
    return notesText || null;
  };

  const sendChatTurn = async (
    visibleText: string,
    opts: { isCheck: boolean; phaseOverride?: HomeworkStudioPhase; selectedStepId?: string },
  ) => {
    if (thinking) return;
    const requestIndex = index;
    const requestProblem = problems[requestIndex];
    const requestQuestionNumber = questionNumber;
    const requestPhase = opts.phaseOverride ?? explicitPhase;
    const itemNumber = String(homeworkProblemNumber(requestProblem, requestQuestionNumber));
    if (workbench.hasServerWork && !(await workbench.flushItem(requestProblem, requestIndex))) {
      setComposer(visibleText);
      setChatError(UNTYPED_CHAT_FAILURE);
      setCheckingStep(false);
      return;
    }
    const record = workbench.getRecord(itemNumber);
    const requestScope = requestScopeRef.current;
    const requestQuestionId = requestProblem?.questionId;
    const requestQuestionRevision = requestProblem?.questionRevision;
    const requestWorkRevision = record?.workRevision;
    setWorkMessage(null);
    setChatError(null);
    setThinking(true);
    setMessages((m) => [...m, { role: "user", content: visibleText }]);
    const res = await api.sendHomeworkMessage(session.sessionId, visibleText, locale, {
      currentProblemNumber: homeworkProblemNumber(requestProblem, requestQuestionNumber),
      ...(requestPhase ? { studioPhase: requestPhase } : {}),
      ...(requestQuestionId ? { questionId: requestQuestionId } : {}),
      ...(requestQuestionRevision != null ? { questionRevision: requestQuestionRevision } : {}),
      ...(record ? { workId: record.workId, workRevision: record.workRevision } : {}),
      ...(opts.selectedStepId ? { selectedStepId: opts.selectedStepId } : {}),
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
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          content: res.data!.response,
          problemNumber: requestQuestionNumber,
          ...(gated ? { integrityGated: true } : {}),
          ...(policyOutcome ? { policyOutcome } : {}),
          ...(res.data!.answerWithheld ? { answerWithheld: true as const } : {}),
          ...(res.data!.rung ? { rung: res.data!.rung } : {}),
        },
      ]);
      if (opts.isCheck) setCheckSentFor(requestIndex);
      else if (res.data.rung === "reread" || res.data.rung === "prompt" || res.data.rung === "scaffold") {
        store.send(requestIndex, "help_opened");
      }
    } else {
      setMessages((m) => m.slice(0, -1));
      setComposer(visibleText);
      const code = res.status === "error" && typeof res.error?.code === "string" ? res.error.code : "";
      if (code === "unconfirmed_question" || code === "work_interpretation_unconfirmed") {
        router.push(`/learner/homework?assignmentId=${encodeURIComponent(assignmentId)}&highlightItemIndex=${requestIndex}`);
      } else if (code === "stale_question_revision") {
        await workbench.refreshSessionState();
        router.refresh();
        setChatError(UNTYPED_CHAT_FAILURE);
      } else {
        if (code === "stale_work_revision" || code === "work_rebind_required") {
          await workbench.reloadItem(itemNumber);
          if (code === "work_rebind_required") setWorkMessage(t("workRebindTitle"));
        } else if (code === "work_too_large") {
          setWorkMessage(t("workTooLarge"));
        } else if (code === "work_artifact_kind_not_supported" || code === "work_artifact_not_authorized") {
          setWorkMessage(t("artifactLocalOnly"));
        } else if (code === "invalid_work_step") {
          setWorkMessage(t("invalidWorkStep"));
        } else if (code === "stale_question_revision") {
          await workbench.refreshSessionState();
          setWorkMessage(t("workQuestionChanged"));
        }
        setChatError(homeworkChatFailureOf(res.error));
      }
      if (opts.isCheck) setCheckSentFor(null);
    }
  };

  const checkMyThinking = async () => {
    if (workbench.hasServerWork) {
      if (!(await workbench.flushItem(problem, index))) {
        setChatError(UNTYPED_CHAT_FAILURE);
        return;
      }
      const itemNumber = String(homeworkProblemNumber(problem, questionNumber));
      const record = workbench.getRecord(itemNumber);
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
    const notes = (workNotes[index] ?? "").trim();
    const baseMsg = tl("checkMessage", { n: questionNumber, answer });
    const fullMsg =
      notes && notes !== answer ? `${baseMsg}\nMy steps/notes: ${notes}` : baseMsg;
    void sendChatTurn(fullMsg, { isCheck: true });
  };

  const openLadder = () => {
    setChatOpen(true);
    void sendChatTurn(t("hintRequest"), { isCheck: false });
  };

  const finish = async () => {
    if (finishing) return;
    setFinishError(false);
    setFinishing(true);
    const draftsSaved = await flushPendingDraftsAndEvents().catch(() => false);
    if (!draftsSaved) {
      setFinishing(false);
      setFinishError(true);
      return;
    }
    const summary = store.summary();
    const res = await api.completeHomeworkSession(session.sessionId, {
      problemsAttempted: summary.tried,
      problemsCompleted: summary.done,
    });
    setFinishing(false);
    const discovery = res.status === "error" ? discoveryFailure(res.error) : null;
    if (discovery) {
      discoveryRetryRef.current = () => void finish();
      setDiscoveryGate(discovery);
      return;
    }
    if (res.status === "success") {
      trackLearnerEvent("homework_practice_completed", {
        count: summary.done,
        total: summary.total,
      });
      setFinished({
        xpEarned: (() => {
          const evidence = res.data?.evidence;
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

  const dictate = useSpeechRecognition(
    (transcript) => {
      setTyped((v) => {
        const current = (v[index] ?? "").trim();
        const updated = current ? `${current} ${transcript}` : transcript;
        scheduleDraftSync({
          itemIndex: index,
          qNum: canonicalProblemNumber,
          pick: picks[index] ?? null,
          answerText: updated,
          notes: workNotes[index] ?? "",
          phase: explicitPhase,
        });
        return { ...v, [index]: updated };
      });
      setNeedAnswerNudge(false);
    },
    {
      captureEnabled,
      captureContext: {
        kind: "homework",
        homeworkSessionId: session.sessionId,
        problemIndex: index,
      },
    },
  );

  /* ----------------------------- §5.17 summary ---------------------------- */
  if (finished) {
    return (
      <div className="mx-auto max-w-[640px]" data-testid="homework-summary">
        <h2 className="font-heading text-2xl font-semibold text-ink">{tsum("title")}</h2>
        <p className="mt-0.5 text-sm font-bold text-muted">{tsum("sub")}</p>

        <ul aria-label={tsum("rowsLabel")} className="mt-4 flex flex-col gap-2">
          {finished.states.map((state, i) => {
            const tag = SUMMARY_TAG[state];
            return (
              <li
                key={i}
                className="flex items-center gap-3 rounded-lg bg-white px-3.5 py-2.5"
                style={{ border: "1px solid var(--learner-warm-card-border)" }}
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-md text-xs font-extrabold text-ink" style={{ background: "#F1EBE2" }}>
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-bold text-ink">
                  {problemText(problems[i])}
                </span>
                <span
                  className="shrink-0 rounded-pill px-2.5 py-1 text-xs font-extrabold"
                  style={{ color: tag.fg, background: tag.bg, border: `1px solid ${tag.border}` }}
                >
                  {tsum(`tag.${state}`)}
                </span>
              </li>
            );
          })}
        </ul>

        <div className="mt-4 flex flex-wrap gap-2" data-testid="homework-summary-counts">
          {(
            [
              ["countDone", finished.counts.done],
              ["countTried", finished.counts.tried],
              ["countHelp", finished.counts.gotHelp],
              ["countLater", finished.counts.savedForLater],
            ] as const
          ).map(([key, count]) => (
            <span
              key={key}
              className="rounded-pill bg-white px-3 py-1.5 text-xs font-extrabold"
              style={{ border: "1px solid var(--learner-warm-control-border)", color: "#5E5750" }}
            >
              {tsum(key, { count })}
            </span>
          ))}
          {typeof finished.xpEarned === "number" && finished.xpEarned > 0 && (
            <span className="rounded-pill px-3 py-1.5 text-xs font-extrabold" style={{ background: "#ECFDF5", border: "1px solid #A7F3D0", color: "#047857" }}>
              {tsum("xp", { xp: finished.xpEarned })}
            </span>
          )}
        </div>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Link
            href="/learner/homework"
            className={cn("inline-flex min-h-12 items-center justify-center rounded-pill px-6 font-heading text-base font-semibold text-white", FOCUS_RING)}
            style={PRIMARY_CTA_STYLE}
          >
            {tsum("more")}
          </Link>
          <Link
            href="/learner"
            className={cn("inline-flex min-h-12 items-center justify-center rounded-pill bg-white px-6 text-sm font-extrabold", FOCUS_RING)}
            style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "#5E5750" }}
          >
            {tsum("home")}
          </Link>
        </div>
      </div>
    );
  }

  /* ---------------------------- §5.15 save & exit -------------------------- */
  if (subview === "exit") {
    const summary = store.summary();
    // HWF-03: Only claim server-saved when persistence explicitly succeeded.
    const saved = store.persisted === true;
    return (
      <div
        className="mx-auto max-w-[430px] rounded-lg bg-white px-6 py-7 text-center shadow-card"
        style={{ border: "1px solid var(--learner-warm-card-border)" }}
        data-testid="homework-exit"
      >
        <LearnerUiIcon name="save" className="mx-auto size-9" />
        <h2 className="mt-1 font-heading text-xl font-semibold" style={{ color: saved ? "#047857" : "#8A5A00" }}>
          {saved ? tx("savedTitle") : tx("unsavedTitle")}
        </h2>
        <p className="mx-auto mt-2 inline-block rounded-lg px-3.5 py-2 text-sm font-bold" style={{ background: "var(--learner-warm-soft-bg)", border: "1px solid var(--learner-warm-soft-border)", color: "#5E5750" }}>
          {tx("statePill", { n: questionNumber, done: summary.done, later: summary.savedForLater })}
        </p>
        <p className="mt-2 text-sm font-semibold leading-relaxed text-muted">
          {saved ? tx("savedBody") : tx("unsavedBody")}
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Link
            href="/learner/homework"
            className={cn("inline-flex min-h-12 items-center justify-center rounded-pill px-6 font-heading text-base font-semibold text-white", FOCUS_RING)}
            style={PRIMARY_CTA_STYLE}
          >
            {tx("backToHomework")}
          </Link>
          <button
            type="button"
            onClick={() => setSubview(null)}
            className={cn("inline-flex min-h-12 items-center justify-center rounded-pill bg-white px-6 text-sm font-extrabold", FOCUS_RING)}
            style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "#5E5750" }}
          >
            {tx("keepWorking")}
          </button>
        </div>
      </div>
    );
  }

  /* ------------------------------- workspace ------------------------------ */
  const currentState = store.stateOf(index);

  if (discoveryGate) {
    return (
      <DiscoveryHoldScreen
        learnerId={learnerId}
        temporary={discoveryGate === "unavailable"}
        onRetry={discoveryGate === "unavailable" ? () => { setDiscoveryGate(null); discoveryRetryRef.current(); } : undefined}
      />
    );
  }

  return (
    <div data-testid="homework-workspace">
      <HomeworkSolutionReveal
        sessionId={session.sessionId}
        locale={locale}
        itemNumber={String(canonicalProblemNumber)}
        questionRevision={typeof problem === "string" ? undefined : problem?.questionRevision}
        questionId={typeof problem === "string" ? undefined : problem?.questionId}
        initialBlock={session.solutionReveal}
        reply={solutionReply}
        onDiscoveryGate={onSolutionDiscoveryGate}
        onReadAloud={speechSupported ? (spokenText) => speak(spokenText) : undefined}
      />
      {subview === "break" && (
        <HomeworkBreakOverlay onResume={() => setSubview(null)} onStop={() => void handleSaveAndExit()} />
      )}
      <HomeworkScratchpadOverlay
        key={JSON.stringify([learnerId, assignmentId, assignmentVersion])}
        learnerId={learnerId}
        assignmentId={assignmentId}
        assignmentVersion={assignmentVersion}
        questionNumber={typeof canonicalProblemNumber === "number" ? canonicalProblemNumber : questionNumber}
        open={scratchOpen}
        reducedMotion={reducedMotion}
        onClose={() => setScratchOpen(false)}
      />

      {store.hadPriorWork && (
        <StateBanner variant="resumed" icon={<LearnerUiIcon name="hand" />} className="mb-4">
          {t("resumeBanner")}
        </StateBanner>
      )}

      <div className="lg:flex lg:items-start lg:gap-6">
        {/* §5.10-A worksheet panel: real per-item states, text labels always. */}
        <nav aria-label={t("worksheetLabel")} className="mb-4 lg:mb-0 lg:w-[210px] lg:shrink-0">
          <div className="mb-1.5 hidden text-xs font-extrabold uppercase tracking-[0.07em] lg:block" style={{ color: "var(--learner-warm-ink-soft)" }}>
            {t("worksheetTitle")}
          </div>
          <ul className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
            {problems.map((_, i) => {
              const state = store.stateOf(i);
              const chip = STATE_CHIP[state];
              const current = i === index;
              return (
                <li key={i} className="shrink-0 lg:shrink">
                  <button
                    type="button"
                    onClick={() => goTo(i)}
                    aria-label={t("goToItem", { n: i + 1 })}
                    aria-current={current ? "true" : undefined}
                    data-testid={`homework-item-chip-${i}`}
                    className={cn("flex min-h-11 w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-extrabold", FOCUS_RING)}
                    style={
                      current
                        ? { border: "1.5px solid var(--brand-600)", background: "var(--brand-100)", color: "var(--brand-800)" }
                        : { border: "1px solid var(--learner-warm-card-border)", background: "var(--card)", color: "var(--learner-warm-ink)" }
                    }
                  >
                    <span>{t("itemLabel", { n: i + 1 })}</span>
                    <span className="ml-auto whitespace-nowrap rounded-pill px-2 py-0.5 text-xs font-extrabold" style={{ color: current ? "var(--brand-800)" : chip.fg, background: current ? "transparent" : chip.bg }}>
                      {current ? t("state.now") : t(`state.${state}`)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* §5.10-B main column */}
        <div className="min-w-0 max-w-[640px] flex-1">
          {presym && (
            <p
              role="note"
              className="mb-3 rounded-lg px-4 py-3 text-xs font-bold leading-relaxed"
              style={{ background: "var(--brand-50)", border: "1.5px solid #DDD6FE", color: "var(--brand-800)" }}
            >
              {presymPictureMode ? tp("caregiverNote") : tp("caregiverNoteOpen")}
            </p>
          )}

          {/* Question card + original/adapted worksheet fidelity controls (HWF-04) */}
          <div className="relative overflow-hidden rounded-lg bg-white px-5 py-[18px] shadow-[0_8px_22px_rgba(60,40,110,0.06)]" style={{ border: "1px solid var(--learner-warm-card-border)" }}>
            <span aria-hidden className="absolute inset-x-0 top-0 h-[5px] opacity-85" style={{ background: "var(--brand-600)" }} />
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-[0.05em]" style={{ color: "var(--brand-700)" }}>
                    {t("questionCount", { n: questionNumber, m: total })}
                  </span>
                  <span className="rounded-pill px-2 py-0.5 text-xs font-extrabold" style={{ background: "#FFF7E6", color: "#8A5A00" }}>
                    {t("fromWorksheet")}
                  </span>
                  {currentState !== "not_seen" && (
                    <span className="rounded-pill px-2 py-0.5 text-xs font-extrabold" style={{ color: STATE_CHIP[currentState].fg, background: STATE_CHIP[currentState].bg, border: `1px solid ${STATE_CHIP[currentState].border}` }}>
                      {t(`state.${currentState}`)}
                    </span>
                  )}
                </div>
                <p
                  className="mt-2 whitespace-pre-wrap font-heading font-semibold text-ink"
                  data-testid="homework-problem-text"
                  style={{
                    fontFamily: "var(--learner-font-family, inherit)",
                    fontSize: `calc(${presym ? 24 : 20}px * var(--learner-font-scale, 1))`,
                    lineHeight: "var(--learner-line-height, 1.35)",
                    letterSpacing: "var(--learner-letter-spacing, normal)",
                  }}
                >
                  {text}
                </p>
                {problem?.parent_guide && presym && (
                  <p className="mt-2 text-xs font-semibold leading-relaxed" style={{ color: "var(--learner-warm-ink-soft)" }}>
                    {problem.parent_guide}
                  </p>
                )}

                {fidelity.visualSupports.length > 0 && (
                  <ul
                    className="mt-2.5 flex flex-wrap gap-1.5"
                    data-testid="homework-visual-supports"
                  >
                    {fidelity.visualSupports.map((supportText, si) => (
                      <li
                        key={si}
                        className="rounded-md border border-teal-200 bg-teal-50/60 px-2.5 py-1 text-xs font-bold text-teal-900"
                      >
                        {supportText}
                      </li>
                    ))}
                  </ul>
                )}

                {fidelity.accommodationNotes && (
                  <p className="mt-2 text-xs font-semibold text-teal-800">
                    {fidelity.accommodationNotes}
                  </p>
                )}

                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <p className="text-xs font-semibold" style={{ color: "var(--learner-warm-ink-soft)" }}>
                    {showOriginalText[index] ? "Showing exact worksheet wording" : t("adaptedNote")}
                  </p>
                  {fidelity.hasDistinctOriginal && (
                    <button
                      type="button"
                      data-testid="homework-toggle-original"
                      onClick={() =>
                        setShowOriginalText((prev) => ({ ...prev, [index]: !prev[index] }))
                      }
                      className={cn("text-xs font-extrabold underline", FOCUS_RING)}
                      style={{ color: "var(--brand-700)" }}
                    >
                      {showOriginalText[index]
                        ? "Show adapted reading view"
                        : "Show original worksheet wording"}
                    </button>
                  )}
                  {session.artifactId && typeof api.getHomeworkArtifact === "function" && (
                    <button
                      type="button"
                      data-testid="homework-toggle-artifact"
                      onClick={() => void toggleUploadedArtifact()}
                      className={cn("text-xs font-extrabold underline", FOCUS_RING)}
                      style={{ color: "#0F766E" }}
                    >
                      {artifactOpen ? "Hide uploaded page" : "View uploaded page"}
                    </button>
                  )}
                </div>

                {artifactOpen && (
                  <div
                    className="mt-3 rounded-lg border border-subtle bg-[#FBF9F6] p-3"
                    data-testid="homework-artifact-preview"
                  >
                    {artifactState.status === "loading" && (
                      <p className="text-xs font-bold text-muted">Loading uploaded worksheet page…</p>
                    )}
                    {artifactState.status === "ready" && artifactState.dataUri && (
                      <img
                        src={artifactState.dataUri}
                        alt="Uploaded homework worksheet page"
                        className="max-h-[340px] w-auto rounded-md border border-subtle object-contain"
                      />
                    )}
                    {artifactState.status === "ready" && !artifactState.dataUri && (
                      <p className="text-xs font-bold text-muted">
                        Uploaded document ({artifactState.mimeType}) is stored on your assignment; use Original Worksheet Wording above to inspect exact text.
                      </p>
                    )}
                    {artifactState.status === "unavailable" && (
                      <p className="text-xs font-bold text-amber-800">
                        Uploaded worksheet image preview isn&apos;t available right now.
                      </p>
                    )}
                  </div>
                )}
              </div>
              {readAloud && !presym && (
                <button
                  type="button"
                  onClick={readAloud}
                  aria-label={t("readAloud")}
                  className={cn("grid size-11 shrink-0 place-items-center rounded-full bg-white", FOCUS_RING)}
                  style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "#5E5750" }}
                >
                  <Volume2 className="size-4" aria-hidden />
                </button>
              )}
            </div>
          </div>

          {/* 3-Phase Tutor-Led Homework Teaching Studio (HWI-01, HWF-01) */}
          {!presym && (
            <section
              aria-label={domainSpec?.studioTitle ?? t("studioWhichSubject")}
              data-testid="homework-teaching-studio"
              data-domain={domainSpec?.domainKey ?? "unresolved"}
              className="mt-4 rounded-lg border bg-white p-4"
              style={{ borderColor: "var(--learner-warm-card-border)" }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {domainSpec ? <LearnerUiIcon name={domainSpec.webIcon} className="size-4" /> : null}
                  <span className="text-xs font-extrabold uppercase tracking-[0.05em]" style={{ color: "#0F766E" }}>
                    {domainSpec?.studioTitle ?? t("studioWhichSubject")}
                  </span>
                </div>
                {tutorName && (
                  <span className="rounded-pill px-2.5 py-0.5 text-xs font-extrabold" style={{ background: tutor?.tint ?? "#F0FDFA", color: "#0F766E" }}>
                    Guided by {tutorName}
                  </span>
                )}
              </div>

              <div
                role="tablist"
                aria-label="Tutor-led homework steps"
                className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-3"
              >
                {HOMEWORK_STUDIO_PHASES.map((phaseMeta) => {
                  const selected = activePhase === phaseMeta.id;
                  return (
                    <button
                      key={phaseMeta.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      data-testid={`homework-phase-${phaseMeta.id}`}
                      disabled={(!domainSpec && phaseMeta.id !== "model") ||
                        (phaseMeta.id === "guided" && !exampleCardAuthorization.guidedAllowed && !exampleCardAuthorization.suggestedRepliesAllowed)}
                      onClick={() => selectStudioPhase(phaseMeta.id)}
                      className={cn(
                        "min-h-10 rounded-md px-3 py-2 text-left text-xs font-extrabold transition",
                        FOCUS_RING,
                      )}
                      style={
                        selected
                          ? { background: "#F0FDFA", border: "1.5px solid #14B8A6", color: "#0F766E" }
                          : { background: "#FBF9F6", border: "1px solid var(--learner-warm-control-border)", color: "#5E5750" }
                      }
                    >
                      {phaseMeta.label}
                    </button>
                  );
                })}
              </div>

              {activePhase === "model" && (
                <div className="mt-3 rounded-md bg-[#FBF9F6] p-3.5" data-testid="homework-studio-model-panel">
                  {!exampleCardAuthorization.fallbackText && (
                    <p className="text-sm font-bold text-ink" data-testid="homework-neutral-cue">
                      {t("studioNeutralCue")}
                    </p>
                  )}
                  {exampleCardAuthorization.fallbackText ? (
                    <p className="mt-2 text-sm font-bold text-ink" data-testid="homework-example-card-fallback">
                      {exampleCardAuthorization.fallbackText}
                    </p>
                  ) : domainSpec ? (
                    <>
                      {exampleCardAuthorization.exampleText ? (
                        <div className="mt-2" data-testid="homework-example-card">
                          <span className="rounded-pill bg-teal-100/80 px-2.5 py-0.5 text-xs font-extrabold text-teal-900">{domainSpec.parallelModel.badge}</span>
                          <p className="mt-2 text-sm font-bold text-ink">{exampleCardAuthorization.exampleText}</p>
                          <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs font-semibold text-ink">
                            {domainSpec.parallelModel.steps.map((stepText, si) => <li key={si}>{stepText}</li>)}
                          </ol>
                          <p className="mt-2 text-xs font-semibold text-teal-800">{domainSpec.parallelModel.integrityNote}</p>
                        </div>
                      ) : null}
                      {exampleCardAuthorization.exampleText && <>
                        <p className="mt-1.5 text-xs font-semibold text-muted">{domainSpec.representationTitle}</p>
                        <p className="mt-1.5 text-xs font-semibold text-muted">{domainSpec.representationPrompt}</p>
                        <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs font-semibold text-ink">
                          {domainSpec.representationSteps.map((stepText, si) => <li key={si}>{stepText}</li>)}
                        </ol>
                      </>}
                    </>
                  ) : (
                    <>
                      <p className="mt-2 text-sm font-bold text-ink">{t("studioSubjectClarification")}</p>
                      <div role="group" aria-label={t("studioSubjectOptions")} className="mt-2 flex flex-wrap gap-2">
                        {HOMEWORK_DOMAIN_CATALOG.map((domain) => (
                          <button
                            key={domain.domainKey}
                            type="button"
                            data-testid={`homework-subject-${domain.domainKey}`}
                            aria-pressed={studioDomainOverrides[index] === domain.domainKey}
                            onClick={() => setStudioDomainOverrides((current) => ({ ...current, [index]: domain.domainKey }))}
                            className={cn("rounded-pill border border-teal-300 bg-white px-3 py-1.5 text-xs font-extrabold text-teal-900", FOCUS_RING)}
                          >
                            {domain.label}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  {domainSpec && (exampleCardAuthorization.guidedAllowed || exampleCardAuthorization.suggestedRepliesAllowed) ? (
                    <button
                      type="button"
                      onClick={() => selectStudioPhase("guided")}
                      className={cn("rounded-pill border border-teal-300 bg-white px-3 py-1.5 text-xs font-extrabold text-teal-900", FOCUS_RING)}
                    >
                      {t("studioTryTogether")}
                    </button>
                  ) : null}
                </div>
              )}

              {activePhase === "guided" && domainSpec && (exampleCardAuthorization.guidedAllowed || exampleCardAuthorization.suggestedRepliesAllowed) && (
                <div className="mt-3 rounded-md bg-[#FBF9F6] p-3.5" data-testid="homework-studio-guided-panel">
                  <p className="text-xs font-extrabold uppercase tracking-[0.04em] text-teal-900">
                    Guided strategy checkpoints
                  </p>
                  {exampleCardAuthorization.guidedAllowed && <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs font-semibold text-ink" data-testid="homework-studio-guided-prompts">
                    {domainSpec.guidedPrompts.map((gp, gi) => <li key={gi}>{gp}</li>)}
                  </ul>}
                  {exampleCardAuthorization.suggestedRepliesAllowed && <div className="mt-3 flex flex-wrap gap-2" data-testid="homework-studio-suggested-replies">
                    {domainSpec.coachPrompts.map((cp, ci) => (
                      <button
                        key={ci}
                        type="button"
                        disabled={thinking}
                        onClick={() => {
                          setChatOpen(true);
                          void sendChatTurn(cp.message, { isCheck: false, phaseOverride: "guided" });
                        }}
                        className={cn(
                          "rounded-pill border border-teal-300 bg-white px-3 py-1.5 text-xs font-extrabold text-teal-900 disabled:opacity-50",
                          FOCUS_RING,
                        )}
                      >
                        {cp.label}
                      </button>
                    ))}
                  </div>}
                  <button
                    type="button"
                    onClick={() => selectStudioPhase("attempt")}
                    className={cn("mt-3 rounded-pill bg-teal-700 px-3.5 py-1.5 text-xs font-extrabold text-white", FOCUS_RING)}
                  >
                    My Attempt & Check →
                  </button>
                </div>
              )}

              {activePhase === "attempt" && domainSpec && (
                <div className="mt-3 rounded-md bg-[#FBF9F6] p-3.5" data-testid="homework-studio-attempt-panel">
                  <label
                    htmlFor="homework-work-notes"
                    className="block text-xs font-extrabold text-teal-900"
                  >
                    {domainSpec.workNotesLabel}
                  </label>
                  <textarea
                    id="homework-work-notes"
                    data-testid="homework-work-notes"
                    rows={2}
                    value={workNotes[index] ?? ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      setWorkNotes((prev) => ({ ...prev, [index]: val }));
                      setNeedAnswerNudge(false);
                      scheduleDraftSync({
                        itemIndex: index,
                        qNum: canonicalProblemNumber,
                        pick: picks[index] ?? null,
                        answerText: typed[index] ?? "",
                        notes: val,
                        phase: "attempt",
                      });
                    }}
                    placeholder={domainSpec.workNotesPlaceholder}
                    className="mt-1.5 w-full rounded-md border border-subtle bg-white px-3 py-2 text-xs font-semibold text-ink outline-none focus-visible:border-teal-600"
                  />
                </div>
              )}
            </section>
          )}

          {/* Answers: a selection is a DRAFT, never graded here. All choices preserved (HWF-02). */}
          {presymPictureMode ? (
            <div role="group" aria-label={tp("answerLabel")} className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {rawChoices.map((choice, ci) => {
                const selected = picks[index] === ci;
                return (
                  <button
                    key={ci}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setPicks((p) => ({ ...p, [index]: ci }));
                      speak(choice);
                      store.send(index, "checked");
                      scheduleDraftSync(
                        {
                          itemIndex: index,
                          qNum: canonicalProblemNumber,
                          pick: ci,
                          answerText: choice,
                          notes: workNotes[index] ?? "",
                          phase: explicitPhase,
                        },
                        true,
                      );
                    }}
                    className={cn("min-h-[160px] rounded-lg bg-white px-4 font-heading text-2xl font-semibold text-ink", FOCUS_RING)}
                    style={{ border: `4px solid ${selected ? "var(--brand-600)" : "var(--learner-warm-control-border)"}` }}
                  >
                    {choice}
                  </button>
                );
              })}
            </div>
          ) : (
            !presym &&
            choices.length > 0 && (
              <div role="group" aria-label={t("answerLabel")} className="mt-4 flex flex-col gap-2.5" data-testid="homework-choices">
                {choices.map((choice, ci) => {
                  const selected = picks[index] === ci;
                  return (
                    <button
                      key={ci}
                      type="button"
                      aria-pressed={selected}
                      data-testid={`homework-choice-${ci}`}
                      onClick={() => {
                        setPicks((p) => ({ ...p, [index]: ci }));
                        setNeedAnswerNudge(false);
                        if (nonverbal && speechSupported) speak(choice);
                        scheduleDraftSync(
                          {
                            itemIndex: index,
                            qNum: canonicalProblemNumber,
                            pick: ci,
                            answerText: choice,
                            notes: workNotes[index] ?? "",
                            phase: explicitPhase,
                          },
                          true,
                        );
                      }}
                      className={cn("min-h-[54px] rounded-lg px-4 py-3 text-left text-sm font-extrabold", FOCUS_RING)}
                      style={
                        selected
                          ? { border: "2px solid var(--brand-600)", background: "var(--brand-100)", color: "var(--brand-800)" }
                          : { border: "1.5px solid var(--learner-warm-control-border)", background: "var(--card)", color: "var(--learner-warm-ink)" }
                      }
                    >
                      {choice}
                    </button>
                  );
                })}
              </div>
            )
          )}

          {/* Typed answer draft when the problem has no choices. */}
          {choices.length === 0 && (
            <div className="mt-4">
              <label htmlFor="homework-typed-answer" className="text-xs font-extrabold" style={{ color: "#5E5750" }}>
                {t("typedAnswerLabel")}
              </label>
              <input
                id="homework-typed-answer"
                data-testid="homework-typed-answer"
                value={typed[index] ?? ""}
                onChange={(e) => {
                  const val = e.target.value;
                  setTyped((v) => ({ ...v, [index]: val }));
                  setNeedAnswerNudge(false);
                  scheduleDraftSync({
                    itemIndex: index,
                    qNum: canonicalProblemNumber,
                    pick: null,
                    answerText: val,
                    notes: workNotes[index] ?? "",
                    phase: explicitPhase,
                  });
                }}
                placeholder={t("typedAnswerPlaceholder")}
                className="mt-1 w-full rounded-lg border bg-white px-4 py-3 text-sm font-semibold text-ink outline-none placeholder:text-muted-faint focus-visible:border-primary"
                style={{ borderColor: "var(--learner-warm-control-border)" }}
              />
              {presym && dictate.supported && dictate.eligible && (
                <button
                  type="button"
                  onClick={() => (dictate.listening ? dictate.stop() : dictate.start())}
                  aria-pressed={dictate.listening}
                  className={cn("mt-2 inline-flex min-h-11 items-center gap-2 rounded-pill border border-teal-300 bg-white px-4 text-xs font-extrabold text-teal-900", FOCUS_RING)}
                  data-testid="homework-say-it-presym"
                >
                  {dictate.listening ? tw("response.listening") : tw("response.sayIt")}
                </button>
              )}
              {presym && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={cn("min-h-11 rounded-pill border border-teal-300 bg-white px-4 text-xs font-extrabold text-teal-900", FOCUS_RING)}
                    onClick={async () => {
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
                    data-testid="homework-finish-on-paper"
                  >
                    {t("finishOnPaper")}
                  </button>
                  <button
                    type="button"
                    className={cn("min-h-11 rounded-pill border border-amber-300 bg-amber-50 px-4 text-xs font-extrabold text-amber-900", FOCUS_RING)}
                    onClick={() => {
                      store.send(index, "saved_for_later");
                      if (index < total - 1) goTo(index + 1);
                    }}
                    data-testid="homework-save-later-presym"
                  >
                    {t("saveForLater")}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* §4a response bar */}
          {!presym && (
            <div
              role="group"
              aria-label={tw("response.label")}
              className="mt-3.5 flex flex-wrap items-center gap-2"
              data-testid="homework-response-bar"
            >
              {dictate.supported && dictate.eligible && (
                <button
                  type="button"
                  onClick={() => (dictate.listening ? dictate.stop() : dictate.start())}
                  aria-pressed={dictate.listening}
                  className={cn("inline-flex min-h-12 items-center gap-2 rounded-pill bg-white px-4 text-sm font-extrabold", FOCUS_RING)}
                  style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "#5B4B8A" }}
                  data-testid="homework-say-it"
                >
                  <LearnerUiIcon name="microphone" className="size-4" />
                  {dictate.listening ? tw("response.listening") : tw("response.sayIt")}
                </button>
              )}
              <button
                type="button"
                onClick={() => setScratchOpen(true)}
                className={cn("inline-flex min-h-12 items-center gap-2 rounded-pill bg-white px-4 text-sm font-extrabold", FOCUS_RING)}
                style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "#5B4B8A" }}
                data-testid="homework-scratchpad"
              >
                <LearnerUiIcon name="pencil" className="size-4" />
                {t("scratchpad")}
              </button>
              {readAloud && (
                <button
                  type="button"
                  onClick={readAloud}
                  className={cn("inline-flex min-h-12 items-center gap-2 rounded-pill bg-white px-4 text-sm font-extrabold", FOCUS_RING)}
                  style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "#5B4B8A" }}
                  data-testid="homework-read-to-me"
                >
                  <LearnerUiIcon name="volume" className="size-4" />
                  {tw("response.readToMe")}
                </button>
              )}
              {readAloud && (
                <button
                  type="button"
                  onClick={readAloud}
                  className={cn("inline-flex min-h-12 items-center gap-2 rounded-pill bg-white px-4 text-sm font-extrabold", FOCUS_RING)}
                  style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "#5B4B8A" }}
                  data-testid="homework-repeat"
                >
                  <LearnerUiIcon name="repeat" className="size-4" />
                  {tw("response.repeat")}
                </button>
              )}
              {dictate.permissionDenied && (
                <p aria-live="polite" className="w-full text-xs font-bold" style={{ color: "#8A5A00" }} data-testid="homework-mic-denied">
                  {tw("response.micDenied")}
                </p>
              )}
            </div>
          )}

          {presym && speechSupported && (
            <button
              type="button"
              onClick={() => speak(text)}
              className={cn("mt-3.5 w-full rounded-lg bg-white px-4 py-4 font-heading text-lg font-semibold", FOCUS_RING)}
              style={{ border: "2px solid var(--learner-warm-control-border)", color: "#5E5750", minHeight: 64 }}
            >
              {tp("hearAgain")}
            </button>
          )}

          {/* Honest check status: a nudge or a neutral confirmation, NEVER a verdict. */}
          <div aria-live="polite" className="mt-3">
            {needAnswerNudge && (
              <p className="text-sm font-bold" style={{ color: "#8A5A00" }} data-testid="homework-check-nudge">
                {t("checkNeedAnswer")}
              </p>
            )}
            {checkingStep && currentWorkRecord?.steps.length ? (
              <div className="mt-2 rounded-lg border border-teal-200 bg-teal-50 p-3" role="group" aria-label={t("pickStepToCheck")} data-testid="homework-pick-step">
                <p className="text-sm font-extrabold text-teal-950">{t("pickStepToCheck")}</p>
                <div className="mt-2 flex flex-col gap-2">
                  {currentWorkRecord.steps.map((step) => {
                    const stepText = homeworkWorkStepText(currentWorkRecord, step.stepId);
                    if (!stepText.trim()) return null;
                    return (
                      <button
                        key={step.stepId}
                        type="button"
                        disabled={thinking}
                        onClick={() => {
                          setCheckingStep(false);
                          void sendChatTurn(tl("checkMessage", { n: questionNumber, answer: stepText }), {
                            isCheck: true,
                            phaseOverride: "attempt",
                            selectedStepId: step.stepId,
                          });
                        }}
                        className={cn("rounded-md border border-teal-300 bg-white px-3 py-2 text-left text-sm font-bold text-teal-950 disabled:opacity-60", FOCUS_RING)}
                        data-testid={`homework-check-step-${step.stepId}`}
                      >
                        {stepText}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
            {checkSentFor === index && (
              <p className="rounded-lg px-3.5 py-2.5 text-sm font-bold" style={{ background: "#F5F3FF", border: "1px solid #DDD6FE", color: "#5B21B6" }} data-testid="homework-check-sent">
                {tutorName ? t("checkSent", { name: tutorName }) : t("checkSentGeneric")}
              </p>
            )}
            {workbench.states[currentItemNumber] === "saving" && <p className="mt-2 text-xs font-bold text-muted">{t("workSaving")}</p>}
            {workbench.states[currentItemNumber] === "saved" && <p className="mt-2 text-xs font-bold text-emerald-800" data-testid="homework-work-saved">{t("workSaved")}</p>}
            {workbench.states[currentItemNumber] === "failed" && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-bold text-amber-900" role="status" data-testid="homework-work-local">
                <span>{t("workSavedOnDevice")}</span>
                <button type="button" className="underline" onClick={() => void workbench.flushItem(problem, index)}>{t("retryWorkSave")}</button>
              </div>
            )}
            {workbench.states[currentItemNumber] === "too_large" && (
              <p className="mt-2 text-xs font-bold text-amber-900" role="status" data-testid="homework-work-too-large">{t("workTooLarge")}</p>
            )}
            {workbench.states[currentItemNumber] === "artifact_local" && (
              <p className="mt-2 text-xs font-bold text-amber-900" role="status">{t("artifactLocalOnly")}</p>
            )}
            {workbench.states[currentItemNumber] === "stale_question" && (
              <p className="mt-2 text-xs font-bold text-amber-900" role="status">{t("workQuestionChanged")}</p>
            )}
            {workbench.conflicts[currentItemNumber] && (
              <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-3" role="group" data-testid="homework-work-conflict">
                <p className="text-sm font-bold text-amber-950">{t("workConflict")}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-pressed="true"
                    className={cn("rounded-pill bg-teal-700 px-3 py-2 text-xs font-extrabold text-white", FOCUS_RING)}
                    onClick={() => void workbench.retryMine(problem, index, {
                      selectedChoiceIndex: picks[index] ?? null,
                      answerText: typed[index] ?? "",
                      notes: workNotes[index] ?? "",
                    })}
                  >
                    {t("keepMine")}
                  </button>
                  <button
                    type="button"
                    className={cn("rounded-pill border border-subtle bg-white px-3 py-2 text-xs font-extrabold", FOCUS_RING)}
                    onClick={() => {
                      const saved = workbench.acceptSaved(currentItemNumber);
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
                  >
                    {t("useSaved")}
                  </button>
                </div>
              </div>
            )}
            {currentWorkRecord?.rebindRequired && (
              <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-3" data-testid="homework-work-rebind">
                <p className="text-sm font-extrabold text-amber-950">{t("workRebindTitle")}</p>
                <p className="mt-1 text-xs font-semibold text-amber-950">{t("workRebindReadOnly")}</p>
                <pre className="mt-2 max-h-28 overflow-auto whitespace-pre-wrap rounded bg-white p-2 text-xs text-ink">
                  {currentWorkRecord.value.parts.map((part) => {
                    const value = part as Record<string, unknown>;
                    return typeof value.text === "string" ? value.text : value.kind === "selection" ? t("savedChoice") : "";
                  }).filter(Boolean).join("\n")}
                </pre>
                <button
                  type="button"
                  className={cn("mt-2 rounded-pill bg-teal-700 px-3 py-2 text-xs font-extrabold text-white", FOCUS_RING)}
                  onClick={async () => {
                    const confirmed = await api.confirmHomeworkQuestions(assignmentId, {
                      learnerId,
                      expectedVersion: assignmentVersion,
                      items: [{ itemNumber: currentItemNumber }],
                      ...(session.artifactId ? { artifactId: session.artifactId } : {}),
                    });
                    if (confirmed.status === "success") await workbench.rebind(problem, index);
                  }}
                >
                  {t("confirmUpdatedQuestion")}
                </button>
              </div>
            )}
          </div>

          {/* §5.11 help ladder */}
          {hintMessages.length > 0 && !presym && (
            <section className="mt-3.5 rounded-lg border border-amber-200 bg-amber-50 p-4" data-testid="homework-served-hint">
              <h3 className="text-sm font-extrabold text-amber-950">{t("latestHint")}</h3>
              <p className="mt-2 whitespace-pre-wrap text-sm font-semibold text-amber-950">
                {hintMessages[hintMessages.length - 1]?.content}
              </p>
              {hintMessages.length > 1 && (
                <details className="mt-3 rounded-md border border-amber-200 bg-white p-3" data-testid="homework-earlier-hints">
                  <summary className="cursor-pointer text-xs font-extrabold text-amber-950">{t("earlierHints")}</summary>
                  <ol className="mt-2 flex list-decimal flex-col gap-2 pl-5">
                    {hintMessages.slice(0, -1).map((message, hintIndex) => (
                      <li key={`${message.problemNumber ?? "item"}-${hintIndex}`} className="whitespace-pre-wrap text-xs font-semibold text-ink">
                        {message.content}
                      </li>
                    ))}
                  </ol>
                </details>
              )}
            </section>
          )}

          {/* Per-item navigation + learner decisions. */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => goTo(index - 1)}
              disabled={index === 0}
              className={cn("inline-flex min-h-11 items-center gap-1 rounded-pill bg-white px-4 text-xs font-extrabold disabled:opacity-40", FOCUS_RING)}
              style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "#5E5750" }}
            >
              <ChevronLeft className="size-4" aria-hidden /> {t("prev")}
            </button>
            <button
              type="button"
              onClick={() => goTo(index + 1)}
              disabled={index >= total - 1}
              className={cn("inline-flex min-h-11 items-center gap-1 rounded-pill bg-white px-4 text-xs font-extrabold disabled:opacity-40", FOCUS_RING)}
              style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "#5E5750" }}
            >
              {t("next")} <ChevronRight className="size-4" aria-hidden />
            </button>
            {!presym && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    store.send(index, "saved_for_later");
                    if (index < total - 1) goTo(index + 1);
                  }}
                  className={cn("inline-flex min-h-11 items-center rounded-pill px-4 text-xs font-extrabold", FOCUS_RING)}
                  style={{ border: "1.5px solid #F4D9A6", background: "#FFF7E6", color: "#8A5A00" }}
                  data-testid="homework-save-later"
                >
                  {t("saveForLater")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    store.send(index, "marked_done");
                    if (index < total - 1) goTo(index + 1);
                  }}
                  className={cn("inline-flex min-h-11 items-center rounded-pill px-4 text-xs font-extrabold", FOCUS_RING)}
                  style={{ border: "1.5px solid #A7F3D0", background: "#ECFDF5", color: "#047857" }}
                  data-testid="homework-mark-done"
                >
                  {t("markDone")}
                </button>
              </>
            )}
          </div>
          {!presym && <p className="mt-1 text-xs font-semibold text-muted">{t("doneIsSelfReported")}</p>}

          {finishError && (
            <p aria-live="polite" className="mt-3 text-sm font-bold text-error">
              {ts("finishError")}
            </p>
          )}

          {/* §5.10-C sticky action bar */}
          <div
            className="sticky bottom-0 z-30 mt-5 flex flex-wrap items-center gap-2 rounded-t-lg border-t px-2 py-2.5"
            style={{ background: "color-mix(in srgb, var(--learner-warm-page) 94%, transparent)", backdropFilter: "blur(6px)", borderColor: "var(--learner-warm-divider)" }}
          >
            {!presym && (
              <>
                <button
                  type="button"
                  onClick={checkMyThinking}
                  disabled={thinking}
                  className={cn("inline-flex min-h-12 items-center rounded-pill px-5 font-heading text-base font-semibold text-white disabled:opacity-60", FOCUS_RING)}
                  style={PRIMARY_CTA_STYLE}
                  data-testid="homework-check"
                >
                  {t("check")}
                </button>
                <button
                  type="button"
                  onClick={openLadder}
                  className={cn("inline-flex min-h-12 items-center rounded-pill px-4 text-sm font-extrabold", FOCUS_RING)}
                  style={{ border: "1.5px solid #FDE68A", background: "#FFFBEB", color: "#8A5A00" }}
                  data-testid="homework-help"
                >
                  {t("help")}
                </button>
                <button
                  type="button"
                  onClick={() => setChatOpen(true)}
                  className={cn("inline-flex min-h-12 items-center rounded-pill px-4 text-sm font-extrabold", FOCUS_RING)}
                  style={{ border: "1.5px solid var(--brand-200)", background: "var(--brand-50)", color: "var(--brand-800)" }}
                  data-testid="homework-ask"
                >
                  {tutorName ? t("ask", { name: tutorName }) : t("askGeneric")}
                </button>
              </>
            )}
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <EmergencyAssist learnerId={learnerId} placement="inline" />
              <button
                type="button"
                onClick={() => setSubview("break")}
                className={cn("inline-flex min-h-12 items-center rounded-pill px-4 text-sm font-extrabold", FOCUS_RING)}
                style={{ border: "1.5px solid #BFE3E8", background: "#EBF7F8", color: "#0E7490" }}
              >
                {t("breakBtn")}
              </button>
              <button
                type="button"
                disabled={savingExit}
                onClick={() => void handleSaveAndExit()}
                className={cn("inline-flex min-h-12 items-center rounded-pill bg-white px-4 text-sm font-extrabold disabled:opacity-60", FOCUS_RING)}
                style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "#5E5750" }}
                data-testid="homework-exit-btn"
              >
                <span className="sm:hidden">{t("exitShort")}</span>
                <span className="hidden sm:inline">{t("exit")}</span>
              </button>
              <button
                type="button"
                onClick={() => void finish()}
                disabled={finishing}
                className={cn("inline-flex min-h-12 items-center rounded-pill px-5 font-heading text-base font-semibold text-white disabled:opacity-60", FOCUS_RING)}
                style={PRIMARY_CTA_STYLE}
                data-testid="homework-all-done"
              >
                {finishing ? ts("finishing") : t("allDone")}
              </button>
            </div>
          </div>

          <p
            className="mt-4 rounded-lg px-4 py-3 text-center text-xs font-bold"
            style={{
              background: "var(--learner-warm-journey-bg)",
              border: "1px solid var(--learner-warm-journey-border)",
              color: "var(--learner-warm-ink-soft)",
            }}
            data-testid="homework-trust-note"
          >
            {tw("trustNote")}
          </p>
        </div>

        {/* §5.12 contextual chat */}
        {chatOpen && !presym && (
          <div className="fixed inset-y-0 right-0 z-40 w-[min(380px,94vw)] shadow-[-12px_0_40px_rgba(26,26,46,0.18)] lg:static lg:z-auto lg:h-auto lg:min-h-[420px] lg:w-[280px] lg:shrink-0 lg:self-stretch lg:rounded-lg lg:border lg:border-subtle lg:shadow-none">
            <HomeworkChatPanel
              tutorName={tutorName}
              tutorSlug={tutor?.slug ?? null}
              tutorTint={tutor?.tint ?? "#F0FDFA"}
              questionNumber={questionNumber}
              helpStep={hintMessages.length}
              messages={chatMessages}
              thinking={thinking}
              chatError={chatError}
              helperChat={helperChat}
              composer={composer}
              onComposerChange={setComposer}
              onSend={() => {
                // HWF-05: Never clear the learner's composer while a turn is in flight.
                if (thinking) return;
                const value = composer.trim();
                if (!value) return;
                setComposer("");
                void sendChatTurn(value, { isCheck: false });
              }}
              onClose={() => setChatOpen(false)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
