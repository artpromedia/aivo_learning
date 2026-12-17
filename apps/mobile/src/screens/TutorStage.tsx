import { useUntimedLesson } from "@mobile/lib/studioSlices/lessonTiming";
import { StudioAccess } from "@mobile/lib/studioSlices/StudioAccess";
import { registerFallbackForContentBand } from "@aivo/learner-ui/presentation";
import { readUsableTheme } from "@mobile/lib/teachingPlanTheme";
import { PracticeCoach } from "../components/PracticeCoach";
import * as React from "react";
import { LessonPausedScreenNative } from "@mobile/components/LessonPausedScreenNative";
import { LearnerNextStepNative } from "@mobile/components/LearnerNextStepNative";
import { LessonPhaseStripNative } from "@mobile/components/LessonPhaseStripNative";
import { registerForGrade, resolveLearnerOutcome } from "@/lib/lesson-shell/learnerOutcome";
import { effectiveReadiness, getTutorReadiness } from "@/lib/api/tutor-readiness";
import { AccessibilityInfo, findNodeHandle, AppState, View, Pressable, ActivityIndicator, StyleSheet, I18nManager } from "react-native";
import { Text } from "../components/ApprovedType";
import { AivoWordmark } from "@mobile/components/AivoWordmark";
import { mobileLessonClientCapabilities } from "@mobile/lib/learnerPresentationAdapter";
import { C, FONT, RADIUS, TARGET, shadow, useSizeClass } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner, Tutor } from "@mobile/shared";
import { getTutorShell } from "@aivo/lesson-shell/client";
import type { ResponseMethod, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { LOCALE_NATIVE_NAMES } from "@aivo/i18n-contract";
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useLocale, useTranslations } from "@mobile/i18n";
import { LiteracyLanguageLessonNote } from "@mobile/components/LiteracyLanguageNote";
import { readsAnotherLanguage, showsLiteracyLanguageInLesson } from "@/lib/literacy/literacy-language";
import { LEARNER_STAGE_TOKENS as STAGE } from "@aivo/design-tokens";
import { VoiceUnavailableNotice } from "@mobile/components/VoiceUnavailableNotice";
import { DomainTaskPanel } from "@mobile/components/lessonShellDomain";
import { isTaskSupportSchema, readAloudPermitted } from "@/lib/comprehension-language/contract";
import { BackToHome } from "@mobile/components/LearnerBits";
import { ScanTarget, useRenderProfileSwitchScan } from "@mobile/components/SwitchScan";
import { speak, stopSpeaking } from "@mobile/speak";
import { useLearnerStageSession as useLessonSession } from "@/lib/lesson-shell/useLearnerStageSession";
import { getKLessonEligibility } from "@/lib/api/k-lessons";
import { KStageNative } from "@mobile/components/kindergarten";
import { rememberLessonCompletion, rememberLessonRewards } from "@mobile/lib/lastLessonRewards";
import { CompletionCeremony } from "@mobile/components/learner-stage/MasteryCeremony";
import { prepareResolverErrorAction } from "@/lib/lesson-shell/useLessonSession";
import { readTodayStageTarget } from "@/lib/lesson-shell/today-launch";
import { stepReadAloud } from "@/lib/lesson-shell/read-aloud";
import { pendingAttemptStore } from "@mobile/lib/pendingAttemptStore";
import { lessonShellSemanticState } from "@mobile/lib/lessonShellSemantics";
import { sendLessonShellEventDurable } from "@/lib/api/lesson-shell";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import {
  lessonShellCompletionOpId,
  pendingLessonShellCompletion,
  queueExplainerEvent,
  queueLessonShellCompletion,
  queueLessonShellTeachingEvent,
  setAsideLessonShellCompletion,
} from "@/lib/offline/offlineOutbox";
import { completionDiagnosticToken } from "@/lib/lesson-shell/completionSync";
import { AssignmentChangedBanner, AssignmentProgress } from "@mobile/components/assignedToYou";
import { navIntent } from "@mobile/routeParity";
import { lessonShellPresentation, type LearnerPresentationMode } from "@/components/home/contract";
import { useLearnerPresentationResolution } from "@mobile/presentationResolution";
import { ExplainerCardNative } from "@mobile/components/explainerShell";
import { AccessBarrierNoticeNative, ExpandedExplanationNative, RequiredSupportsStripNative } from "@mobile/components/requiredSupports";
import { LessonRegulationSupportsNative } from "@mobile/components/RegulationSupportsNative";
import {
  findNextDistinctStage,
  normalizeLessonStage,
  type RegulationSupportSource,
} from "@aivo/learner-ui/regulation-supports";
import {
  currentDurableAccount,
  flushOutbox,
  lessonCache,
  outbox,
  startOutboxAutoFlush,
  syncMobileReserveEnvelopes,
} from "@mobile/lib/offline";
import { chunkedSecureKeyValueStore } from "@mobile/lib/chunkedSecureKeyValueStore";
import { useProtectedSession } from "@mobile/focus/useProtectedSession";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { triggerMobileHaptic } from "@mobile/lib/lowStimulation";
import { HomeworkScratchpadSheet } from "@mobile/components/homeworkJourney";
import { StageScratchpadNative } from "@mobile/components/learner-stage/DeferredScratchpadNative";
import { FocusStatusChip, FocusDegradedBanner } from "@mobile/components/FocusSessionChrome";
import { LessonChat } from "@mobile/components/LessonChat";
import { IdleCheckInPrompt } from "@mobile/components/IdleCheckInPrompt";
import { LessonLiveRail } from "@mobile/components/LessonLiveRail";
import { WhyLessonChip } from "@mobile/components/WhyLessonChip";
import { TeachingPlanChip } from "@mobile/components/TeachingPlanChip";
import { RepresentationControls } from "@mobile/components/RepresentationControls";
import { goalObjectiveRole } from "@mobile/lib/whyLessonChip";
import { CoLearningLearnerPanel } from "@mobile/components/learning-experience/CoLearningLearnerPanel";
import { AttemptSyncCard } from "@mobile/components/AttemptSyncCard";
import { PhoneLessonFrame } from "@mobile/components/PhoneLessonFrame";
import { LearnerStageHost, LearnerStageWorkspace } from "@mobile/components/learner-stage/LearnerStageHost.native";
import { createNativeStageJournalStorage } from "@mobile/lib/stageJournalStorage";
import * as StageCrypto from "expo-crypto";
import { StageAction } from "@mobile/components/learner-stage/StageAction.native";
import { StagePhaseTrackNative } from "@mobile/components/learner-stage/StagePhaseTrack.native";
import { getLearnerStageEnabled } from "@/lib/api/learner-stage";
import {
  cachedMobileLearnerExperienceV2,
  getMobileLearnerExperienceV2Enabled,
} from "@mobile/lib/learnerExperienceFlags";
import type { StagePreferences } from "../../../../packages/stage-ui/src/learner-stage-types";
import { isAttemptKeyRefusal, isAttemptUnsynced, type SceneFailureOwnership } from "@mobile/lib/attemptSync";
import {
  AacQuickWords,
  AgentOfferSheet,
  AgentSayBubble,
  AgentStatusLine,
  BreakOverlayCard,
  CompleteCard,
  FeedbackBanner,
  PrimaryCtaLabel,
  ResumeCard,
  StepActivity,
  SystemStateCard,
  type AacKind,
} from "@mobile/components/lessonShell";
import { DiscoveryHoldScreen } from "@mobile/components/DiscoveryHoldScreen";
import { LearningStudioHost, isUnifiedLearningStudioEnabled } from "@mobile/components/studio/LearningStudioHost";
import {
  deriveSessionChipState,
  LessonShellHeader,
  PreSymbolicLesson,
  PromptCard,
  ResponseMethodSheet,
  StageRoadmap,
  SupportLauncher,
  SupportSheet,
  type LessonSessionChipState,
} from "@mobile/components/lessonShellW2";

const isDurableEngagementAccountActive = (accountId: string) => currentDurableAccount() === accountId;

/**
 * The learner's language, named in that language ("español", never "es").
 * The ten supported locales come from the shared registry; anything else
 * tries the runtime's display names and falls back to the raw tag rather
 * than inventing a name (Hermes Intl coverage varies by platform).
 */
function languageDisplayName(locale: string): string {
  const native = (LOCALE_NATIVE_NAMES as Record<string, string>)[locale];
  if (native) return native;
  try {
    return new Intl.DisplayNames([locale], { type: "language" }).of(locale) ?? locale;
  } catch {
    return locale;
  }
}

/** Retry-safe id for the durable events this screen sends directly. */
function newClientEventId(): string {
  return `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * TutorStage, the mobile lesson surface, driven by the CANONICAL Adaptive
 * Lesson Shell (the same `useLessonSession` client machine, the same
 * prepare/answer/event/pause/complete server runtime, and the same durable
 * `lesson_sessions` evidence the web stage uses), recomposed to the Aivo
 * redesign W2 grammar (docs/design-implementation/specs/w2-spec.md):
 *
 *  - Header (W2 §4.1): registry tutor identity + subject pill/promise (wide
 *    only), the W2 §8 session chip from REAL machine state, labeled
 *    Save & exit ("Exit" on phone). Focus chip/banner + Why-this-lesson stay
 *    as production invariants.
 *  - Stage roadmap (W2 §4.3): top segment bar on phone, "My lesson" side
 *    rail on tablet, per the SHARED lessonShellPresentation contract
 *    (none for Non-Verbal; none on narrow for Low-Verbal).
 *  - Prompt card (W2 §4.4): tutor-accent strip + "{Stage} · with {Tutor}"
 *    kicker + the prompt as the step heading + read-aloud; the short prompt
 *    arrives through the EXISTING simplified-copy render-profile path.
 *  - ONE consolidated Support control (W2 §4.7): 🛟 FAB (phone) / rail pill
 *    (tablet) → bottom sheet, profile-filtered by the shared contract; the
 *    hint entry drives the REAL server ladder (session.stuck) and the final
 *    rung opens the tutor chat to review, never reveal.
 *  - Feedback (W2 §4.6): ok/retry cards over the SERVER's copy; retry offers
 *    "Try a hint" wired to the same ladder.
 *  - Pre-Symbolic (W2 §3): profile 5 REPLACES the shell with the bespoke
 *    cause-effect screen (tile speaks via the real speech seam + logs a real
 *    session event; Help/Break; zero animation).
 *
 * Truthfulness invariants (unchanged):
 *  - no learner id fallback: an authenticated learner session is REQUIRED
 *    (fail closed to sign-in);
 *  - the completion celebration renders ONLY after the server confirms the
 *    completion write; a failed save shows an honest retry state;
 *  - the session chip renders only while a session is real (in step, saving,
 *    complete), offline comes from the app's real signals (the hook's online
 *    mirror + network-failed outbox writes), and "resumed" only after a REAL resume;
 *  - system states surface their real gate reason with a real way forward.
 *
 * K2: `TutorStage` (bottom of this file) asks tutor-svc whether the learner's
 * planning band is K and renders `KStageNative` instead of this shell when it
 * is; otherwise — and in homework mode or on any deep-linked entry — this
 * lesson shell renders unchanged.
 */
function LessonTutorStage({ tutorId, learnerExperienceV2 }: { tutorId?: string; learnerExperienceV2?: boolean }) {
  const { setScreen, currentUser, authRole, stageTutor: storedTutor, navigate, registerNavGuard } = useApp();
  const stageTutor = tutorId ?? storedTutor;
  // FX04 (web parity): "being prepared" variant of no_lesson_for_grade.
  const [tutorPreparing, setTutorPreparing] = React.useState(false);
  React.useEffect(() => {
    let live = true;
    void getTutorReadiness(currentUser?.userId ?? null).then(({ rows }) => {
      const row = rows.find((item) => item.tutorSlug === stageTutor);
      if (live) setTutorPreparing(!!row?.readinessV2?.preparation && effectiveReadiness(row) === "preparing");
    });
    return () => { live = false; };
  }, [stageTutor, currentUser?.userId]);
  // /learner/stage/[tutorId]?mode=homework (ADR 0021): the intent's mode is
  // consumed here, the SAME useLessonSession mode switch the web stage page
  // drives from its query string, so a homework-mode link opens homework mode.
  const intent = useRouteIntent("stage");
  const resumeSessionId = intent?.query?.resume || undefined;
  const graphSkillId = intent?.query?.graphSkillId || undefined;
  const sessionMode: "lesson" | "homework" = intent?.mode === "homework" ? "homework" : "lesson";
  // D05 assigned / homework entry: the deep link carries the entry
  // provenance; the server validates and binds.
  const intakeId = (intent?.params?.intakeId ?? intent?.query?.intakeId) as string | undefined;
  const assignmentId = (intent?.params?.assignmentId ?? intent?.query?.assignmentId) as string | undefined;
  const assignmentVersionRaw = (intent?.params?.assignmentVersion ?? intent?.query?.assignmentVersion) as string | undefined;
  const assignmentVersion = assignmentVersionRaw ? Number(assignmentVersionRaw) : undefined;
  const entrySource = intakeId ? "homework_upload" as const : assignmentId ? "teacher_assigned" as const : undefined;
  // Syllabus-sync WS11: a holiday-card launch carries ?holidayItem=<id>, 
  // the SERVER validates the plan is ACTIVE (404/409 surface honestly).
  const holidayPlanItemId = intent?.query?.holidayItem || undefined;
  const t = useTranslations("learner.lesson");
  const tFrame = useTranslations("learnerStage");
  const [stageEnabled, setStageEnabled] = React.useState(false);
  const [experienceV2Enabled, setExperienceV2Enabled] = React.useState<boolean>(
    () => learnerExperienceV2 ?? cachedMobileLearnerExperienceV2(currentUser?.userId),
  );
  React.useEffect(() => {
    if (typeof learnerExperienceV2 === "boolean") setExperienceV2Enabled(learnerExperienceV2);
  }, [learnerExperienceV2]);
  React.useEffect(() => {
    let live = true;
    const refresh = () => {
      void getLearnerStageEnabled().then((enabled) => { if (live) setStageEnabled(enabled); });
      if (typeof learnerExperienceV2 !== "boolean") {
        void getMobileLearnerExperienceV2Enabled(currentUser?.userId).then((enabled) => {
          if (live) setExperienceV2Enabled(enabled);
        });
      }
    };
    refresh();
    const timer = setInterval(refresh, 30_000);
    return () => { live = false; clearInterval(timer); };
  }, [currentUser?.userId, learnerExperienceV2]);
  const tTeachingRuntime = useTranslations("teachingRuntime");
  const td03 = useTranslations("redteamD03");
  const te = useTranslations("redteamD03Engagement");
  const tRoot = useTranslations();
  const { locale: appLocale } = useLocale();
  const learnerId = currentUser?.userId ?? null;
  const sizeClass = useSizeClass();
  const compact = sizeClass === "compact";
  const wide = !compact;
  const expanded = sizeClass === "expanded";

  // Tutor identity for the header (real entitlement-scoped list, as on web).
  const tutors = useData<Tutor[]>(
    () => (learnerId ? api.listTutorsForLearner(learnerId) : Promise.resolve({ status: "success" as const, data: [] })),
    [learnerId],
    [],
  );
  const activeTutor = (tutors.data ?? []).find((tu) => tu.id === stageTutor);

  // W2 presentation contract: support profile (functioningLevel) + age band
  // drive the shell's composition, prompt length, stage UI, support-sheet
  // filtering, the Pre-Symbolic replacement, through the SHARED resolver
  // (the same read + resolver as web's LessonShellClient), never per-screen
  // rules.
  const learner = useData<Learner | undefined>(
    () => (learnerId ? api.getLearner(learnerId) : Promise.resolve({ status: "success" as const, data: undefined })),
    [learnerId],
    undefined as never,
  );
  // D0: safe profile resolution, a failed or slow read degrades to the
  // cached envelope (cached_safe) and then to safe_unknown, never to the
  // retired `: 1` standard fallback. The shell presentation itself is
  // derived AFTER the session hook below so the mode can be locked while a
  // step is active.
  const resolution = useLearnerPresentationResolution(learnerId, learner);
  // teaching-segment/v1 picture: the usable profile interest, read only on a
  // KNOWN resolution and fail-closed to plain (web parity).
  const [teachingInterest, setTeachingInterest] = React.useState<string | null>(null);
  // Writes whose delivery died on the NETWORK (mirrored below): they mean our
  // API is unreachable — the native equivalent of "offline", and the only
  // connectivity signal this app has (no NetInfo dependency). P04: a queued
  // op nobody has tried yet (the completion's write-ahead intent) or one the
  // server ANSWERED (a 5xx) is not connectivity, so it never raises the
  // "No internet" banner.
  const [queuedWrites, setQueuedWrites] = React.useState(0);
  // P04: the completion's write-ahead intent lives in the durable outbox —
  // written and READ BACK before the completion request leaves, replayed by
  // the foreground / app-start flush after a kill, dropped once the server
  // confirmed. Only this read-back lets the card say "saved on this device".
  // Its owner (learner / tutor / mode, device-local) lets a return to this
  // tutor bring back a lesson finished before a kill (`pending`).
  const completionIntentStore = React.useMemo(() => {
    return {
      record: async (sessionId: string): Promise<boolean> => {
        // F1: the served content version rides on the queued op so the flush
        // revalidates it (content/revalidate) before replaying — a version
        // quarantined while offline is set aside, never scored. `session`
        // is declared below but this callback only runs after it exists.
        const owner = learnerId ? { learnerId, tutorSlug: stageTutor, mode: sessionMode, contentVersion: session?.contentVersion ?? undefined } : null;
        await queueLessonShellCompletion(outbox, sessionId, owner ?? undefined);
        const id = lessonShellCompletionOpId(sessionId);
        return (await outbox.list()).some((op) => op.id === id);
      },
      clear: async (sessionId: string): Promise<void> => {
        await outbox.remove(lessonShellCompletionOpId(sessionId));
      },
      // Bounded: set-aside, stale (>24 h) or thrice-refused intents are not
      // brought back (they keep replaying until parked; the server's
      // unclaimed-completion sweeper finishes the claim otherwise).
      pending: async (): Promise<string | null> => {
        const owner = learnerId ? { learnerId, tutorSlug: stageTutor, mode: sessionMode } : null;
        return owner ? pendingLessonShellCompletion(outbox, owner) : null;
      },
      setAside: async (sessionId: string): Promise<void> => {
        await setAsideLessonShellCompletion(outbox, sessionId);
      },
    };
  }, [learnerId, stageTutor, sessionMode]);
  const stageJournalStorage = React.useMemo(() => stageEnabled ? createNativeStageJournalStorage(JSON.stringify([currentUser?.userId ?? "", currentUser?.tenantId, learnerId])) : undefined, [stageEnabled, currentUser?.tenantId, learnerId, currentUser?.userId]);
  const practiceStart = React.useRef<View>(null);
  const subjectInput = React.useRef<import("react-native").TextInput>(null);
  const [idleCheckInOpen, setIdleCheckInOpen] = React.useState(false);
  const handleIdleTrigger = React.useCallback(() => {
    setIdleCheckInOpen(true);
  }, []);
  // AG2-8 / B6.7 / D7-B2: native mobile declares generated_actions, first_then,
  // visual_timer, and (when server-resolved learnerExperienceV2 is on and not
  // homework mode) learner_experience_v2 + supported_activity_contract: "v2".
  const lessonClientCapabilities = React.useMemo(
    () => ({
      ...mobileLessonClientCapabilities({
        experienceV2: experienceV2Enabled,
        mode: sessionMode,
      }),
      generated_actions: true as const,
    }),
    [experienceV2Enabled, sessionMode],
  );
  const session = useLessonSession({
    presentationEnabled: stageEnabled,
    protectedJournalStorage: stageJournalStorage,
    commandId: StageCrypto.randomUUID,
    clientCapabilities: lessonClientCapabilities,
    learnerId: learnerId ?? "",
    tutorSlug: stageTutor,
    mode: sessionMode,
    holidayPlanItemId,
    resumeSessionId,
    todayTarget: readTodayStageTarget(
      {
        resume: intent?.query?.resume,
        graphSkillId: intent?.query?.graphSkillId,
        lessonId: intent?.query?.lessonId,
        objectiveId: intent?.query?.objectiveId,
        taskOccurrenceId: intent?.query?.taskOccurrenceId,
        commandId: intent?.query?.commandId,
      },
      { learnerId: learnerId ?? "", tenantId: currentUser?.tenantId },
    ),
    objectiveGraphSkillId: graphSkillId,
    entrySource,
    assignmentId,
    assignmentVersion,
    intakeId,
    enabled: Boolean(learnerId),
    speak,
    // D01 §1: the screen's honest connectivity signal IS the hook's `online`
    // on native, so a lost answer while writes are queued is "awaiting
    // check" (resent with the same key when the outbox drains), never a
    // failure the learner has to retry. A NetInfo-backed source would feed
    // this same seam.
    connectivity: { online: queuedWrites === 0 },
    // Explainer engagement events (ADR 0017): surface label + the durable
    // outbox fallback, so a dropped POST replays idempotently on flush.
    explainerSurface: wide ? "tablet" : "phone",
    queueExplainerEvent: (sessionId, body) =>
      queueExplainerEvent(outbox, sessionId, body).then(() => flushOutbox()),
    queueShellEvent: (sessionId, body) =>
      queueLessonShellTeachingEvent(outbox, sessionId, body).then(() => flushOutbox()),
    // C04: the pending attempt key survives an app kill + relaunch here too
    // (no localStorage on native): the SecureStore-backed record, so the
    // resubmission of the same work is still attempt #1 on the server.
    pendingAttemptStore,
    // P04: the finished lesson's completion intent, durable across a kill.
    completionIntentStore,
    engagementLifecycleStore: chunkedSecureKeyValueStore,
    engagementLifecycleMaxEvents: 120,
    engagementLifecycleIsAccountActive: isDurableEngagementAccountActive,
    engagementAccountId: currentUser?.userId ?? "",
    engagementTenantId: currentUser?.tenantId,
    onIdle: handleIdleTrigger,
  });
  const serverRealizedTeaching = Boolean(session.lesson?.teaching?.realization);
  React.useEffect(() => {
    if (resolution.state !== "known" || session.status !== "inStep" || serverRealizedTeaching) {
      setTeachingInterest(null);
      return;
    }
    let live = true;
    void readUsableTheme().then((theme) => { if (live) setTeachingInterest(theme?.slug ?? null); });
    return () => { live = false; };
  }, [resolution.state, learnerId, serverRealizedTeaching, session.status]);
  const engagementStatusKey = {
    idle: null,
    queued: "savedWillSync",
    offline: "savedWillSync",
    sending: "syncing",
    confirmed: "synced",
    unavailable: "unavailable",
    failed: "failed",
  }[session.engagement.snapshot.status];
  React.useEffect(() => {
    const reportAppState = (state: string) => session.engagement.appState(state === "active" ? "active" : "background");
    if (AppState.currentState !== "active") reportAppState(AppState.currentState);
    const subscription = AppState.addEventListener("change", reportAppState);
    return () => subscription.remove();
  }, [session.engagement.appState]);

  // W2 presentation from the D0 resolution. While a step is ACTIVE the mode
  // is LOCKED for the session (web LessonShellClient parity): recovery from
  // safe_unknown, or any profile change, applies on the next surface, never
  // as a mid-task re-composition. The lock latches only once the profile
  // read has SETTLED: a still-loading read must not freeze a placeholder
  // mode over the truth that lands moments later. The ref mutation is
  // render-phase-safe (idempotent latch, cleared when no step is active).
  const lockedShellMode = React.useRef<LearnerPresentationMode | null>(null);
  const stepActive = session.status === "inStep" || session.status === "saving";
  const leaveGuardRelease = React.useRef<(() => void) | null>(null);
  if (!stepActive) lockedShellMode.current = null;
  else if (lockedShellMode.current === null && learner.status !== "loading") {
    lockedShellMode.current = resolution.mode;
  }
  const shellPresentation = lessonShellPresentation(
    lockedShellMode.current ?? resolution.mode,
    resolution.ageBand ?? "g35",
    { narrow: !wide, sideNavCapable: expanded },
  );

  React.useEffect(() => () => stopSpeaking(), []);

  // Brain render-profile switch-scan flag (design §5): the session's flag is
  // a SECOND enable source for the app-level scanner, either the learner's
  // synced device preference or this flag alone suffices, as on web. A
  // learner who CHOSE switch access as their way to answer (D1) is a third,
  // always the learner's call, the profile untouched. Clears on unmount.
  useRenderProfileSwitchScan(
    Boolean(session.renderProfile?.switchScan) || session.responseMethod === "switch",
  );

  // Offline durability: arm the foreground auto-flush once and keep a durable
  // local copy of each prepared lesson. The completion itself is carried by
  // the hook's write-ahead intent (completionIntentStore above); the
  // completeError card claims a device save only from its read-back.
  React.useEffect(() => { startOutboxAutoFlush(); }, []);

  // Offline signal (design §3: offline is NOT a gate; W2 §8 chip). Two honest
  // sources: the hook's `online` (on native the injected signal above;
  // navigator.onLine on web builds) and the queued writes whose delivery died
  // on the NETWORK, meaning our API is unreachable, the native equivalent of
  // "offline". While anything is queued this screen also keeps draining the
  // outbox, so the banner's promise ("saves when we're back") is actively
  // true here.
  React.useEffect(() => {
    let alive = true;
    const tick = () => {
      void outbox
        .list()
        .then((ops) => {
          if (!alive) return;
          setQueuedWrites(ops.filter((op) => op.lastFailure === "network").length);
          if (ops.length > 0) void flushOutbox();
        })
        .catch(() => {});
    };
    tick();
    const iv = setInterval(tick, 12000);
    return () => { alive = false; clearInterval(iv); };
  }, []);
  const offline = session.online === false || queuedWrites > 0;
  // D01 §1 (fix 2, R1): the reconnect resend lives in the shared hook for
  // BOTH surfaces — when the injected signal (`queuedWrites === 0`) flips
  // back online the hook itself resends, with the SAME attempt key, a
  // waiting attempt (`awaiting`) or a retryable loss that landed while the
  // outbox was still empty (`failed`, retryable, not a 409 key refusal); the
  // server replays or commits ONE attempt. A server refusal (a 409 key
  // refusal, a definitive 404 / 403 / 400) is never auto-resent: the card's
  // own recovery decides. This screen no longer keeps a second copy of that
  // rule, so one flip can never fire two resends.
  React.useEffect(() => {
    if (session.status === "inStep" && session.sessionId && session.lesson && learnerId) {
      void lessonCache
        .put({ id: session.sessionId, learnerId, payload: session.lesson })
        .catch(() => {});
    }
    if (session.status === "complete" && !offline && learnerId) {
      void syncMobileReserveEnvelopes(learnerId, stageTutor).catch(() => {});
    }
  }, [session.status, session.sessionId, session.lesson, learnerId, offline, stageTutor]);

  // W2 §8 "resumed": ONLY after a real keep-going on the resume offer, shown
  // until the learner advances past the resumed step (web-shell parity).
  const [resumedFlash, setResumedFlash] = React.useState(false);
  const resumeStepRef = React.useRef<number | null>(null);
  React.useEffect(() => {
    if (resumedFlash && resumeStepRef.current !== null && session.stepIndex !== resumeStepRef.current) {
      setResumedFlash(false);
      resumeStepRef.current = null;
    }
  }, [resumedFlash, session.stepIndex]);
  // The chip renders ONLY while a session is real, no resting-state claim
  // before prepare answers, and completeError explains itself in the body.
  // D01 §1 (fix 6, verify-5 F2): an answer attempt the server has not
  // confirmed yet (awaiting / retryable loss / its resend on the wire) keeps
  // the chip on the honest "Saved · syncing" treatment beside the attempt
  // card — never a plain "Saved" next to "we couldn't sync it" (web parity).
  const chipState: LessonSessionChipState | null =
    session.status === "inStep" || session.status === "saving" || session.status === "complete"
      ? deriveSessionChipState({ offline, status: session.status, resumedFlash, attemptUnsynced: isAttemptUnsynced(session.attemptSync) })
      : null;
  const chipLabel = chipState === "saving" && session.status !== "saving" ? t("session.syncing") : undefined;

  // W2 §4.7: the ONE consolidated Support control's open state.
  const [supportOpen, setSupportOpen] = React.useState(false);
  const [exiting, setExiting] = React.useState(false);
  const [saveUnconfirmed, setSaveUnconfirmed] = React.useState(false);
  const exitingRef = React.useRef(false);
  // D1: the in-lesson scratch surface and the response-method sheet open
  // OVER the step. Neither ever navigates away from the lesson.
  const [scratchOpen, setScratchOpen] = React.useState(false);
  const stageHelpRef = React.useRef<View>(null);
  const [methodOpen, setMethodOpen] = React.useState(false);
  // F6: keep elapsed visual-timer seconds per stepKey across break overlay
  // unmount/remount so returning from a break resumes instead of restarting at 0:00.
  const regulationElapsedRef = React.useRef<Record<string, number>>({});
  React.useEffect(() => {
    regulationElapsedRef.current = {};
  }, [session.sessionId]);
  /**
   * Methods an adult configured in the learner's synced accessibility
   * profile (the mobile provider folds aacEnabled + a switch input method
   * into `scanning`). They are never hidden or disabled in the sheet: the
   * learner can always add or switch for this session. The list exists so
   * MAKING that change permanent routes to the adult workflow.
   */
  const {
    scanning: adultConfiguredScanning,
    lowStimulation: profileLowStim,
    photosensitive: profilePhotosensitive,
    hapticsEnabled: profileHaptics,
    extraHints: profileExtraHints,
    calmAudioCues,
    quietCelebration,
    confirmBeforeSubmit: profileConfirmBeforeSubmit,
    checkWhenUnresponsive: profileCheckWhenUnresponsive,
    shorterSteps: profileShorterSteps,
    breakReminders: profileBreakReminders,
    keyboardOptimized: profileKeyboardOptimized,
    a11y: profileA11y,
  } = useLearnerProfile();
  const rpExtras = session.renderProfile as {
    hapticsEnabled?: boolean;
    extraHints?: boolean;
    photosensitive?: boolean;
    confirmBeforeSubmit?: boolean;
    checkWhenUnresponsive?: boolean;
    healthSafety?: { checkWhenUnresponsive?: boolean };
  } | null;
  const effectiveConfirmBeforeSubmit =
    profileConfirmBeforeSubmit || Boolean(rpExtras?.confirmBeforeSubmit);
  const effectiveCheckWhenUnresponsive =
    profileCheckWhenUnresponsive ||
    Boolean(rpExtras?.checkWhenUnresponsive) ||
    Boolean(rpExtras?.healthSafety?.checkWhenUnresponsive);
  const effectivePhotosensitive = profilePhotosensitive || Boolean(rpExtras?.photosensitive);
  const effectiveLowStim =
    profileLowStim || Boolean(session.renderProfile?.lowStimulation) || effectivePhotosensitive;
  const effectiveReducedMotion =
    profileA11y.reduceMotion || Boolean(session.renderProfile?.reducedMotion) || effectiveLowStim || effectivePhotosensitive;
  const effectiveHaptics =
    (profileHaptics || Boolean(rpExtras?.hapticsEnabled)) && !effectivePhotosensitive;
  const effectiveExtraHints = profileExtraHints || Boolean(rpExtras?.extraHints);
  const effectiveShorterSteps = Boolean(session.renderProfile?.chunking) || profileShorterSteps;
  const effectiveBreakReminders =
    Boolean(session.renderProfile?.breakReminders) || profileBreakReminders;

  // AG2-4 / SE-18: mirror web pacing parity (learnerDeliveryPrefs.ts + lesson-shell store.ts):
  // - shorterSteps relaxes pacing (untimed)
  // - keyboardOptimized defaults the response method to "type" when no assistive
  //   switch/AAC method takes priority (once per session; learner can still switch)
  // - breakReminders triggers a calm break nudge every 4 steps even on cached/offline payloads
  useUntimedLesson(Boolean(session.renderProfile?.extraWaitTime) || effectiveShorterSteps);

  const setSessionResponseMethod = session.setResponseMethod;
  const appliedKeyboardDefaultRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    const key = session.sessionId ?? "local";
    if (!profileKeyboardOptimized || appliedKeyboardDefaultRef.current === key) return;
    if (adultConfiguredScanning || session.renderProfile?.switchScan) return;
    if (session.responseMethod === "tap") {
      appliedKeyboardDefaultRef.current = key;
      void setSessionResponseMethod("type");
    }
  }, [
    adultConfiguredScanning,
    profileKeyboardOptimized,
    session.renderProfile?.switchScan,
    session.responseMethod,
    session.sessionId,
    setSessionResponseMethod,
  ]);

  const [profileBreakNudge, setProfileBreakNudge] = React.useState(false);
  const lastStepIndexRef = React.useRef<number>(session.stepIndex);
  const stepsSinceBreakRef = React.useRef<number>(0);
  React.useEffect(() => {
    if (session.onBreak) {
      stepsSinceBreakRef.current = 0;
      setProfileBreakNudge(false);
      return;
    }
    if (session.stepIndex > lastStepIndexRef.current) {
      stepsSinceBreakRef.current += 1;
      if (effectiveBreakReminders && stepsSinceBreakRef.current > 0 && stepsSinceBreakRef.current % 4 === 0) {
        setProfileBreakNudge(true);
      }
    } else if (session.stepIndex < lastStepIndexRef.current) {
      stepsSinceBreakRef.current = 0;
      setProfileBreakNudge(false);
    }
    lastStepIndexRef.current = session.stepIndex;
  }, [effectiveBreakReminders, session.onBreak, session.stepIndex]);

  const prevHapticPhaseRef = React.useRef(session.phase);
  React.useEffect(() => {
    if (session.phase === prevHapticPhaseRef.current) return;
    prevHapticPhaseRef.current = session.phase;
    if (session.phase === "right" || session.phase === "accepted") {
      triggerMobileHaptic(effectiveHaptics, {
        reducedMotion: effectiveReducedMotion,
        photosensitive: effectivePhotosensitive,
        durationMs: 25,
      });
    }
  }, [session.phase, effectiveHaptics, effectiveReducedMotion, effectivePhotosensitive]);

  const adultRequiredMethods = React.useMemo<readonly ResponseMethod[]>(
    () => (adultConfiguredScanning ? ["aac", "switch"] : []),
    [adultConfiguredScanning],
  );

  // AIVO Focus protected session (Phase 14): the lesson-shell lifecycle
  // drives ONE adapter that (a) delegates to the legacy Lesson Lock stack
  // for the Aivo Pad v1 path, engage on first step, release on confirmed
  // completion, unlockOn semantics on early exit, all policy-gated and
  // no-op on unenrolled devices, and (b) runs the cross-platform Focus v2
  // session when the synced policy protects lessons and entitlement grants.
  const focusSession = useProtectedSession({
    sessionType: sessionMode === "homework" ? "tutor_homework" : "tutor_lesson",
    learnerId,
    sessionRef: session.sessionId ?? null,
    active: session.status === "inStep",
  });
  React.useEffect(() => {
    if (session.status === "complete") void focusSession.complete();
  }, [session.status, focusSession]);

  const exitAndSave = React.useCallback(() => {
    if (exitingRef.current || exiting) return;
    exitingRef.current = true;
    setExiting(true);
    setSaveUnconfirmed(false);
    void (async () => {
      let confirmed = false;
      try {
        confirmed = (await session.exitAndSave()).state === "confirmed";
      } catch {
        confirmed = false;
      }
      if (!confirmed) {
        exitingRef.current = false;
        setExiting(false);
        setSaveUnconfirmed(true);
        return;
      }
      try {
        await focusSession.exit();
      } finally {
        leaveGuardRelease.current?.();
        setScreen("home");
      }
    })().catch(() => {});
  }, [exiting, session, setScreen, focusSession]);

  // RT-12: while a step is active, Back, the shell chevron, tabs and sign-out
  // open the same end-early path as "Save and exit". Never on the welcome
  // step or after completion.
  const exitAndSaveRef = React.useRef(exitAndSave);
  exitAndSaveRef.current = exitAndSave;
  const guardStep = stepActive && session.step?.kind !== "welcome";
  React.useEffect(() => {
    if (!guardStep || !registerNavGuard) return;
    const release = registerNavGuard("tutor-stage", () => "lesson-in-progress", () => exitAndSaveRef.current());
    leaveGuardRelease.current = release;
    return () => { release(); if (leaveGuardRelease.current === release) leaveGuardRelease.current = null; };
  }, [guardStep, registerNavGuard]);

  // Read the current step aloud (accommodation-aware), one path shared by
  // the prompt card's control, the support sheet and the AAC "Again please".
  const readCurrentAloud = React.useCallback(() => {
    const step = session.step;
    // A reading construct (task-support readAloud: "not_permitted") is never read to the learner.
    if (!step || !readAloudPermitted(step)) return;
    const audio = stepReadAloud(step, session.renderProfile?.simplifiedCopy || step.presentation?.simplifiedText ? step.simplePrompt ?? step.prompt : step.prompt);
    if (audio) session.readAloud(audio.text, { scope: audio.scope });
  }, [session]);

  // "Say it again" (D1 repeat): replays THIS step, prompt first and then its
  // read-aloud script when the two differ, as ONE utterance through the same
  // speak seam. It repeats what is on screen; it never adds anything new.
  const repeatStep = React.useCallback(() => {
    const step = session.step;
    if (!step || !readAloudPermitted(step)) return;
    const promptText = session.renderProfile?.simplifiedCopy || step.presentation?.simplifiedText
      ? step.simplePrompt ?? step.prompt
      : step.prompt;
    const audio = stepReadAloud(step, promptText, true);
    if (audio) session.readAloud(audio.text, { scope: audio.scope });
  }, [session]);

  // Emergency help (D1/D8): never gated, never asks why. The analytics event
  // rides the learner-analytics queue, which on native persists to the
  // device store and replays after restarts, that is the durable offline
  // path, so this fires even offline. The shell event goes through the
  // durable send seam too (best-effort on native), and the learner lands on
  // the Calm Space, which works offline.
  const handleEmergencyAssist = React.useCallback(() => {
    setSupportOpen(false);
    trackLearnerEvent("emergency_assist_used", { state: offline ? "offline" : "online" });
    if (session.sessionId) {
      void sendLessonShellEventDurable(session.sessionId, {
        eventType: "emergency_assist_used",
        clientEventId: newClientEventId(),
      }).catch(() => {});
    }
    // RT-54: emergency help is never gated, so the lesson guard is released first; Calm
    // learns it came from a lesson and offers the way back to it.
    leaveGuardRelease.current?.();
    leaveGuardRelease.current = null;
    navigate("calm", {
      intent: navIntent({ canonicalPath: "/learner/calm", role: "learner", screen: "calm", query: { from: "lesson" }, parentDestination: "home" }),
    });
  }, [offline, session.sessionId, navigate]);

  // AAC quick words (W2 §4.8, Non-Verbal, via the shared contract): every
  // tap speaks and logs stage_help_request `{ aac: … }` (prototype parity),
  // then routes to its support, help opens the stuck ladder, again re-speaks
  // the prompt (read_aloud_requested), break starts a break; "I did it" is
  // the spoken phrase + the logged event only.
  const handleAac = React.useCallback(
    (kind: AacKind, phrase: string) => {
      session.stageEvent("stage_help_request", { aac: kind });
      if (kind === "again") {
        readCurrentAloud();
        return;
      }
      speak(phrase);
      if (kind === "help") void session.stuck();
      else if (kind === "break") void session.startBreak();
    },
    [session, readCurrentAloud],
  );

  // Fail closed: no authenticated learner → no lesson, no demo identity.
  if (!learnerId) {
    const gate = (
      <View>
        <View style={s.gate}>
          <Text style={s.gateTitle}>{t("states.inactiveTitle")}</Text>
          <Text style={s.gateBody}>{t("states.inactiveSub")}</Text>
          <ScanTarget onActivate={() => setScreen("home")} label={t("states.inactiveCta")} radius={RADIUS.md}>
            <Pressable onPress={() => setScreen("home")} accessibilityRole="button" style={s.gateBtn}>
              <Text style={s.gateBtnText}>{t("states.inactiveCta")}</Text>
            </Pressable>
          </ScanTarget>
        </View>
      </View>
    );
    return (
      <PhoneLessonFrame
        back={wide ? <BackToHome /> : null}
        revealEnd={false}
        fab={null}
      >
        {gate}
      </PhoneLessonFrame>
    );
  }

  // Registry-fallback identity while the session's tutor payload loads (the
  // canonical @aivo/lesson-shell registry, same neutral-fallback idea as
  // web's tutorOrFallback).
  const registryShell = getTutorShell(stageTutor);
  const baseTutor: TutorShellIdentity =
    session.tutor ??
    registryShell ?? {
      slug: stageTutor as TutorShellIdentity["slug"],
      name: activeTutor?.name ?? stageTutor.charAt(0).toUpperCase() + stageTutor.slice(1),
      emoji: "✨",
      subject: "",
      color: C.primary,
      tint: C.primaryWash,
      border: C.border,
      promise: "",
      shell: "",
    };
  // E2E-13: whether this lesson states the literacy language (web parity:
  // LessonShellClient). A boolean, so the hook order above is unchanged.
  const literacyLanguageNote = showsLiteracyLanguageInLesson({
    tutorSlug: baseTutor.slug,
    locale: readsAnotherLanguage(appLocale) ? appLocale : session.languageState?.requestedLocale,
  });
  // Brain-driven render flags (design §5): high contrast swaps the tutor
  // accents for the near-black-on-white set; reduced motion reaches the
  // explainer player (the OS setting still wins inside it).
  const shellTutor: TutorShellIdentity = session.renderProfile?.highContrast
    ? { ...baseTutor, color: C.primaryHighContrast, tint: C.bg, border: C.ink }
    : baseTutor;
  const tutorName = shellTutor.name;

  const inLesson = session.status === "inStep";
  const returnPoint = session.lesson ? { stepNumber: session.stepIndex + 1, totalSteps: session.lesson.steps.length } : null;
  const saveNotice = saveUnconfirmed ? (
    <Text accessibilityLiveRegion="polite" style={s.gateBody} testID="lesson-save-unconfirmed">
      {td03("endEarly.saveUnconfirmed")}
    </Text>
  ) : null;

  // W2 §3: the Pre-Symbolic profile REPLACES the whole shell with the
  // cause-and-effect screen, no header, no chip, no roadmap, no support
  // control, no CTA. Break keeps the real break flow; Help logs a REAL
  // stage_help_request session event and speaks, never a dead control.
  if (shellPresentation.bespokePreSymbolic && inLesson && session.step && session.lesson && session.tutor) {
    const presymBody = session.onBreak ? (
      <BreakOverlayCard onResume={() => void session.endBreak()} onExit={exitAndSave} returnPoint={returnPoint} breakSync={session.breakSync} />
    ) : (
      <PreSymbolicLesson
        tutor={shellTutor}
        speak={(text) => session.readAloud(text)}
        onTileEvent={(payload) => session.stageEvent("presym_cause_effect", payload)}
        onHelp={() => {
          session.stageEvent("stage_help_request", { presym: true });
          session.readAloud(t("presym.help"));
        }}
        onBreak={() => void session.startBreak()}
      />
    );
    return (
      <PhoneLessonFrame
        back={wide ? <BackToHome /> : null}
        revealEnd={false}
        fab={null}
      >
        {presymBody}
        {saveNotice}
      </PhoneLessonFrame>
    );
  }

  const header = (
    <View>
      <LessonShellHeader
        tutor={shellTutor}
        narrow={!wide}
        sessionState={session.stagePresentation?.eligible && session.step?.domainTask?.schema === "learner-spatial@v1" ? null : chipState}
        sessionLabel={chipLabel}
        onExit={exitAndSave}
      >
        {/* Capability-accurate Focus status, renders only while protected. */}
        <FocusStatusChip />
      </LessonShellHeader>
      {/* Honest reduced-protection note when platform protection degraded. */}
      <FocusDegradedBanner />
      {saveNotice}
      {session.placementDeferral ? (
        <Text
          accessibilityLiveRegion="polite"
          testID="lesson-placement-deferred"
          style={{ fontSize: 14, color: C.ink2, fontFamily: FONT.adultBold, paddingHorizontal: 16, paddingTop: 8 }}
        >
          {t("placementDeferred.note")}
        </Text>
      ) : null}
      {/* Curriculum transparency ("Why this lesson?"): reads the run's REAL
          persisted provenance + the session's adaptation decision when one is
          recorded. Renders nothing until the read answers, and never for
          Pre-Symbolic functioning, the chip gates itself (web parity). */}
      {session.sessionId && learnerId ? (
        <WhyLessonChip sessionId={session.sessionId} learnerId={learnerId} objectiveRole={goalObjectiveRole(session.lessonGoal)} />
      ) : null}
      {inLesson && session.step && <LessonPhaseStripNative step={session.step} answer={session.lastAnswer?.verdict} lessonGoal={session.lessonGoal} register={registerForGrade(learner.status === "success" && learner.data?.id === learnerId ? learner.data.gradeBand : null)} bridgeShown />}
      {session.sessionId ? <TeachingPlanChip sessionId={session.sessionId} representations={session.representations} /> : null}
      {session.sessionId ? <CoLearningLearnerPanel sessionId={session.sessionId} /> : null}
    </View>
  );

  const stagePreferences: StagePreferences = {
    theme: session.renderProfile?.highContrast ? "high-contrast" : "light",
    band: resolution.ageBand === "prek2" ? "early" : resolution.ageBand === "g912" ? "secondary" : "middle",
    reducedMotion: effectiveReducedMotion,
    quiet: effectiveLowStim || quietCelebration || calmAudioCues,
    soundEnabled: false,
    hapticsEnabled: effectiveHaptics,
    dir: I18nManager.isRTL ? "rtl" : "ltr",
  };
  // RT-01 / RT-11: hand the celebration screen the REAL session (name, mode,
  // summary, goal) and REPLACE the stage entry so Back never re-enters (and
  // re-prepares) the lesson.
  const goToComplete = () => {
    const scope = { accountId: currentUser?.userId ?? learnerId, learnerId, sessionId: session.sessionId };
    rememberLessonRewards(scope, session.rewards);
    const summary = session.summary;
    const evidence = summary?.scored === true ? summary.independent : undefined;
    const gradedTotal = evidence ? evidence.solo + evidence.supported : 0;
    const profileName = learner.status === "success" && learner.data?.id === learnerId ? learner.data.firstName : undefined;
    const learnerName = (profileName ?? currentUser?.firstName ?? "").trim() || null;
    rememberLessonCompletion(scope, summary ? {
      mode: sessionMode,
      learnerName,
      stars: summary.stars,
      mins: summary.mins,
      hintsUsed: summary.hintsUsed,
      breaks: summary.breaks,
      independent: evidence && gradedTotal > 0 ? { solo: evidence.solo, total: gradedTotal } : null,
      goal: session.lessonGoal?.goal?.trim() || null,
    } : null);
    leaveGuardRelease.current?.();
    navigate("complete", { mode: "replace", stageTutor: stageTutor ?? null });
  };
  let body: React.ReactNode;
  let stageCoach: React.ReactNode = null;
  if (session.status === "loading") {
    body = (
      <View style={s.gate}>
        <ActivityIndicator color={C.primary} />
        <Text style={[s.gateBody, { marginTop: 10 }]}>{t("states.loadingTitle", { tutor: tutorName })}</Text>
      </View>
    );
  } else if (session.status === "error") {
    // The hook reports a CODE, never a string (transport prose is not
    // learner copy and an English literal is not translatable), map it to
    // the shared learner.lesson.session.error.* catalog, web parity.
    // D05: a 409 entry resolution gets its own banner — restart lands on the
    // server's currentVersion, never a guess.
    if (session.errorCode === "discovery_hold" || session.errorCode === "discovery_unavailable") {
      body = (
        <DiscoveryHoldScreen
          learnerId={learnerId ?? ""}
          temporary={session.errorCode === "discovery_unavailable"}
          onRetry={session.errorCode === "discovery_unavailable" ? () => session.start() : undefined}
        />
      );
    } else if (session.errorCode === "lesson_generation_paused") {
      const pausedResume = session.lessonGenerationPausedResume;
      body = (
        <LessonPausedScreenNative
          resume={pausedResume}
          onResume={(sessionId) => session.start({ resumeSessionId: sessionId })}
          onRetry={() => session.start()}
          onBack={() => setScreen("home")}
        />
      );
    } else if (session.resumeUnavailable) {
      body = (
        <View style={s.gate} testID="resume-unavailable">
          <Text style={s.gateTitle}>{tTeachingRuntime("resumeUnavailable.title")}</Text>
          <Text style={s.gateBody}>{tTeachingRuntime(`resumeUnavailable.reason.${session.resumeUnavailable.reason}`)}</Text>
          <ScanTarget onActivate={() => session.start({ startFresh: true })} label={tTeachingRuntime("resumeUnavailable.startFresh")} radius={RADIUS.md}>
            <Pressable onPress={() => session.start({ startFresh: true })} accessibilityRole="button" style={s.gateBtn}>
              <Text style={s.gateBtnText}>{tTeachingRuntime("resumeUnavailable.startFresh")}</Text>
            </Pressable>
          </ScanTarget>
        </View>
      );
    } else if (session.entryError) {
      body = (
        <AssignmentChangedBanner
          error={session.entryError}
          t={t}
          onRestart={
            session.entryError.code === "assignment_changed" && session.entryError.currentVersion != null && assignmentId
              ? () =>
                  navigate("stage", {
                    intent: navIntent({
                      canonicalPath: `/learner/stage/${stageTutor}?mode=homework&assignmentId=${assignmentId}&assignmentVersion=${session.entryError!.currentVersion}`,
                      role: "learner",
                      screen: "stage",
                      params: {
                        tutorId: stageTutor,
                        assignmentId,
                        assignmentVersion: String(session.entryError!.currentVersion),
                      },
                      query: { mode: "homework" },
                      mode: "homework",
                      parentDestination: "homework",
                    }),
                    stageTutor,
                  })
              : undefined
          }
        />
      );
    } else {
      const safePlanError = learnerSafeSessionErrorCopy(session.errorCode);
      // A lesson the server would not serve says whether asking again can
      // help. When it cannot, "Try again" is not offered: the same request
      // gets the same refusal, so the way out is back to the tutors.
      const refusal = session.errorCode === "lesson_generation_unavailable" ? session.prepareRefusal : null;
      const resolverErrorAction = prepareResolverErrorAction(session.errorCode, refusal);
      body = safePlanError ? (
        <View style={s.gate} testID={safePlanError.testId}>
          <Text style={s.gateTitle}>{t(safePlanError.titleKey)}</Text>
          <Text style={s.gateBody} accessibilityRole="alert">
            {t(safePlanError.bodyKey)}
          </Text>
          <ScanTarget
            onActivate={() => (safePlanError.action === "retry" ? session.start() : setScreen("home"))}
            label={safePlanError.action === "retry" ? t("states.unavailableCta") : t("session.errorBack")}
            radius={RADIUS.md}
          >
            <Pressable
              onPress={() => (safePlanError.action === "retry" ? session.start() : setScreen("home"))}
              accessibilityRole="button"
              style={s.gateBtn}
            >
              <Text style={s.gateBtnText}>
                {safePlanError.action === "retry" ? t("states.unavailableCta") : t("session.errorBack")}
              </Text>
            </Pressable>
          </ScanTarget>
        </View>
      ) : resolverErrorAction && session.errorCode ? (
        <View style={s.gate} testID={refusal ? "lesson-prepare-refusal" : undefined}>
          <Text style={s.gateBody} accessibilityRole="alert">
            {refusal && !refusal.retryable ? t("session.refusal.notReady") : t(`session.resolverError.${session.errorCode}`)}
          </Text>
          {refusal && refusal.readyTutors.length > 0 ? (
            <View style={{ marginTop: 14 }} testID="lesson-ready-tutors">
              <Text style={s.gateTitle}>{t("session.refusal.readyTitle")}</Text>
              {refusal.readyTutors.map((offer) => {
                const startOffer = () =>
                  navigate("stage", {
                    intent: navIntent({
                      canonicalPath: `/learner/stage/${encodeURIComponent(offer.tutorSlug)}`,
                      role: "learner",
                      screen: "stage",
                      params: { tutorId: offer.tutorSlug },
                      parentDestination: "home",
                    }),
                    stageTutor: offer.tutorSlug,
                  });
                const offerLabel = t("session.refusal.start", { subject: offer.subject });
                return (
                  <ScanTarget key={offer.tutorSlug} onActivate={startOffer} label={offerLabel} radius={RADIUS.md}>
                    <Pressable
                      onPress={startOffer}
                      accessibilityRole="button"
                      testID={`lesson-ready-tutor-${offer.tutorSlug}`}
                      style={s.gateBtnSecondary}
                    >
                      <Text style={s.gateBtnSecondaryText}>{offerLabel}</Text>
                      {offer.nextLessonTitle ? <Text style={s.gateBody}>{offer.nextLessonTitle}</Text> : null}
                    </Pressable>
                  </ScanTarget>
                );
              })}
            </View>
          ) : null}
          <ScanTarget
            onActivate={() => (resolverErrorAction === "retry" ? session.start() : setScreen("home"))}
            label={resolverErrorAction === "retry" ? t("session.resolverRetry") : t("session.errorBack")}
            radius={RADIUS.md}
          >
            <Pressable
              onPress={() => (resolverErrorAction === "retry" ? session.start() : setScreen("home"))}
              accessibilityRole="button"
              style={s.gateBtn}
            >
              <Text style={s.gateBtnText}>
                {resolverErrorAction === "retry" ? t("session.resolverRetry") : t("session.errorBack")}
              </Text>
            </Pressable>
          </ScanTarget>
        </View>
      ) : (
        <View style={s.gate}>
          <Text style={s.gateTitle}>{t("states.unavailableTitle", { tutor: tutorName })}</Text>
          <Text style={s.gateBody}>
            {session.errorCode ? t(`session.error.${session.errorCode}`) : t("states.unavailableSub", { tutor: tutorName })}
          </Text>
          <ScanTarget onActivate={() => session.start()} label={t("states.unavailableCta")} radius={RADIUS.md}>
            <Pressable onPress={() => session.start()} accessibilityRole="button" style={s.gateBtn}>
              <Text style={s.gateBtnText}>{t("states.unavailableCta")}</Text>
            </Pressable>
          </ScanTarget>
        </View>
      );
    }
  } else if (session.contentStatus?.quarantined === true) {
    // F1: a served content version that is NOW quarantined renders the
    // saved-work notice — the work is kept, never scored, and the
    // replacement link replays prepare.
    const savedWork = session.contentStatus.savedWorkPolicy === "keep_saved_work"
      ? t("savedWorkKeepSaved")
      : session.contentStatus.savedWorkPolicy === "resubmit_against_replacement"
        ? t("savedWorkTryUpdated")
        : session.contentStatus.savedWorkPolicy === "review_required"
          ? t("savedWorkTeacherReview")
          : null;
    body = (
      <View style={s.gate}>
        <Text style={s.gateTitle}>{t("savedWorkTitle")}</Text>
        <Text style={s.gateBody}>{t("savedWorkBody")}</Text>
        {savedWork ? <Text style={[s.gateBody, { fontFamily: FONT.adultBold }]}>{savedWork}</Text> : null}
        <View style={{ flexDirection: "row", gap: 12, marginTop: 16 }}>
          {session.contentStatus.replacementRef != null ? (
            <ScanTarget onActivate={() => session.start({ startFresh: true })} label={t("savedWorkTryLesson")} radius={RADIUS.md}>
              <View style={s.gateBtn}><Text style={s.gateBtnText}>{t("savedWorkTryLesson")}</Text></View>
            </ScanTarget>
          ) : null}
          <ScanTarget onActivate={() => setScreen("home")} label={t("savedWorkBack")} radius={RADIUS.md}>
            <View style={[s.gateBtn, { backgroundColor: "transparent", borderWidth: 1, borderColor: C.border }]}><Text style={[s.gateBtnText, { color: C.primary }]}>{t("savedWorkBack")}</Text></View>
          </ScanTarget>
        </View>
      </View>
    );
  } else if (session.status === "systemState" && session.systemState === "missing_brain") {
    body = <DiscoveryHoldScreen learnerId={learnerId ?? ""} />;
  } else if (session.status === "systemState" && session.systemState) {
    body = (
      <SystemStateCard
        register={registerForGrade(learner.status === "success" && learner.data?.id === learnerId ? learner.data.gradeBand : null)}
        state={session.systemState as Exclude<typeof session.systemState, "ready" | "resume" | "placement_deferred">}
        preparing={tutorPreparing}
        tutorName={tutorName}
        context={session.stateContext}
        onRetry={() => session.start()}
        onBack={() => setScreen("home")}
        onStartBaseline={() => setScreen("baseline")}
      />
    );
  } else if (session.status === "resumeOffer" && session.resume) {
    body = (
      <ResumeCard
        register={registerForGrade(learner.status === "success" && learner.data?.id === learnerId ? learner.data.gradeBand : null)}
        resume={session.resume}
        onKeepGoing={() => {
          // A REAL resume: the chip/banner may say "Resumed" until the
          // learner advances past the saved step (W2 §8).
          setResumedFlash(true);
          resumeStepRef.current = session.resume!.stepIndex;
          session.start({ resumeSessionId: session.resume!.sessionId });
        }}
        onStartFresh={() => session.start({ startFresh: true })}
      />
    );
  } else if (session.status === "saving") {
    body = (
      <View style={s.gate}>
        <ActivityIndicator color={C.primary} />
        <Text style={[s.gateBody, { marginTop: 10 }]}>{t("completeSaving")}</Text>
      </View>
    );
  } else if (session.status === "completeError") {
    // The lesson is done but the server has NOT confirmed it: an honest,
    // phase-specific state (P04), never a celebration. What each phase may
    // claim is exactly what is true (useLessonSession / completionSync):
    //  retrying — every answer already has its server receipt; the lesson
    //             claim is still pending and the machine keeps retrying;
    //  queued   — the DEVICE is offline, and the completion intent was READ
    //             BACK from the durable outbox: it is saved on this device
    //             and syncs later (the only phase that says "offline");
    //  deferred — the server said this failure cannot heal by resending:
    //             nothing is resent, nothing is dropped, the server finishes
    //             the claim; the learner keeps learning;
    //  refused  — the server answered definitively; retrying cannot help.
    // Every phase but refused offers BOTH "Try again" and a way out: leaving
    // sets the durable intent ASIDE (it keeps replaying in the background;
    // the server's unclaimed-completion sweeper finishes it otherwise), so
    // a completion that cannot land never locks the learner out.
    // The phase, the failure code, the server stage, its SQLSTATE and the
    // correlation id are stamped as ids on layout-neutral wrappers of the body copy (same
    // bounds, so they are in every view-hierarchy dump — a zero-size marker
    // is not), so device evidence names the FIRST actual failure (nightly
    // 35815707186 carried no code at all). Codes, operation names and
    // correlation ids only — never free text.
    const sync = session.completionSync;
    const phase = sync?.phase ?? "retrying";
    const code = completionDiagnosticToken(sync?.code);
    const ref = completionDiagnosticToken(sync?.correlationId);
    const stage = completionDiagnosticToken(sync?.stage);
    // RT-55: SQLSTATE and column stay in the server log; they are not stamped into testIDs.
    const leaveForNow = () => {
      session.setAsideCompletion();
      setScreen("home");
    };
    body = (
      <View style={s.gate} testID="lesson-complete-error" collapsable={false}>
        <Text style={s.gateTitle}>{t("completeErrorTitle")}</Text>
        <View testID={`lesson-complete-sync-${phase}`} collapsable={false}>
          <View testID={code ? `lesson-complete-error-code-${code}` : undefined} collapsable={false}>
            <View testID={ref ? `lesson-complete-error-ref-${ref}` : undefined} collapsable={false}>
              <View testID={stage ? `lesson-complete-error-stage-${stage}` : undefined} collapsable={false}>
                    <Text style={s.gateBody} accessibilityLiveRegion="polite">
                      {phase === "queued"
                        ? t("completeQueuedBody")
                        : phase === "refused"
                          ? t("completeRefusedBody")
                          : phase === "deferred"
                            ? t("completeDeferredBody")
                            : t("completeRetryingBody")}
                    </Text>
              </View>
            </View>
          </View>
        </View>
        {phase === "refused" ? (
          <ScanTarget onActivate={() => setScreen("home")} label={t("completeBack")} radius={RADIUS.md}>
            <Pressable onPress={() => setScreen("home")} accessibilityRole="button" style={s.gateBtn} testID="lesson-complete-refused-home">
              <Text style={s.gateBtnText}>{t("completeBack")}</Text>
            </Pressable>
          </ScanTarget>
        ) : (
          <>
            <ScanTarget onActivate={session.retryCompletion} label={t("tryAgain")} radius={RADIUS.md}>
              <Pressable onPress={session.retryCompletion} accessibilityRole="button" style={s.gateBtn} testID="lesson-complete-retry">
                <Text style={s.gateBtnText}>{t("tryAgain")}</Text>
              </Pressable>
            </ScanTarget>
            <ScanTarget onActivate={leaveForNow} label={t("completeBack")} radius={RADIUS.md}>
              <Pressable onPress={leaveForNow} accessibilityRole="button" style={s.gateBtnSecondary} testID="lesson-complete-leave">
                <Text style={s.gateBtnSecondaryText}>{t("completeBack")}</Text>
              </Pressable>
            </ScanTarget>
          </>
        )}
        {sync?.inFlight ? (
          <View style={{ marginTop: 10 }} testID="lesson-complete-retry-inflight">
            <ActivityIndicator color={C.primary} />
          </View>
        ) : null}
      </View>
    );
  } else if (session.status === "complete" && session.summary) {
    body = (
      stageEnabled ? (
        <CompletionCeremony accountId={currentUser?.userId ?? learnerId} learnerId={learnerId} sessionId={session.sessionId ?? ""} result={session.completionResult}
          early={resolution.ageBand === "prek2"} minimumTarget={shellPresentation.vars.hitTarget} reducedMotion={Boolean(session.renderProfile?.reducedMotion)}
          onDone={() => navigate("home")} onCollection={() => navigate("rewards")}
          onReview={session.sessionId ? () => navigate("learner-session-review", { intent: navIntent({
            canonicalPath: `/learner/lessons/${encodeURIComponent(session.sessionId!)}`, role: "learner", screen: "learner-session-review",
            params: { sessionId: session.sessionId! }, parentDestination: "tutors",
          }) }) : undefined} />
      ) : (
        <View style={{ gap: 12 }}>
          <CompleteCard
            summary={session.summary}
            rewards={session.rewards}
            sessionId={session.sessionId}
            onReview={session.sessionId ? () => navigate("learner-session-review", {
              intent: navIntent({
                canonicalPath: `/learner/lessons/${encodeURIComponent(session.sessionId!)}`,
                role: "learner",
                screen: "learner-session-review",
                params: { sessionId: session.sessionId! },
                parentDestination: "tutors",
              }),
            }) : undefined}
            onDone={goToComplete}
          />
          <LearnerNextStepNative outcome={resolveLearnerOutcome({ resume: { status: "unavailable", reason: "completed" }, lessonGoal: session.lessonGoal, register: registerForGrade(learner.status === "success" && learner.data?.id === learnerId ? learner.data.gradeBand : null) })} availableActions={["continue"]} onAction={goToComplete} />
        </View>
      )
    );
  } else if (session.onBreak) {
    body = <BreakOverlayCard onResume={() => void session.endBreak()} onExit={exitAndSave} returnPoint={returnPoint} breakSync={session.breakSync} />;
  } else if (session.step && session.lesson && session.tutor) {
    const problemId = session.stagePresentation?.eligible ? session.stagePresentation.state.snapshot?.ref.problemId : null;
    const step = session.lesson.steps.find((entry) => entry.id === problemId) ?? session.step;
    // Pre-lesson explainer (ADR 0017): mounts inside the welcome step only.
    // Descriptor absent (flag off) ⇒ slot null ⇒ the card is unchanged.
    const quickExplainerSlot =
      step.kind === "welcome" && session.explainer && session.explainerView !== "hidden" ? (
        <ExplainerCardNative
          explainer={session.explainer}
          view={session.explainerView}
          tutor={shellTutor}
          largeText={Boolean(session.renderProfile?.largeText)}
          reducedMotion={Boolean(session.renderProfile?.reducedMotion)}
          tablet={wide}
          onBegin={session.beginExplainer}
          onComplete={session.completeExplainer}
          onSkip={session.skipExplainer}
          onReplay={session.replayExplainer}
          onEvent={session.logExplainerEvent}
        />
      ) : null;
    // Optional longer explanation beside (never instead of) the quick one; never a gate.
    const expandedSlot =
      step.kind === "welcome" && session.sessionId ? (
        <ExpandedExplanationNative
          sessionId={session.sessionId}
          purpose="preview"
          largeText={Boolean(session.renderProfile?.largeText)}
          reducedMotion={Boolean(session.renderProfile?.reducedMotion)}
          tablet={wide}
        />
      ) : null;
    const explainerSlot = quickExplainerSlot || expandedSlot ? <>{quickExplainerSlot}{expandedSlot}</> : null;
    const currentStage = normalizeLessonStage(step.stage);
    const nextDistinctStage = findNextDistinctStage(
      session.lesson.steps,
      session.stepIndex,
      currentStage,
    );
    // Required supports stay visible on every step; an access-barrier answer is never a miss.
    const supportsStrip = (
      <>
        <LessonRegulationSupportsNative
          source={session.renderProfile as RegulationSupportSource | null}
          firstLabel={currentStage ? t(`stages.${currentStage}`) : ""}
          thenLabel={nextDistinctStage ? t(`stages.${nextDistinctStage}`) : null}
          stepKey={`${session.sessionId ?? "local"}:${step.id}`}
          plannedSeconds={null}
          paused={session.onBreak}
          elapsedByStepRef={regulationElapsedRef}
        />
        <RequiredSupportsStripNative
          supports={session.supports}
          stepId={step.id}
          onReport={session.reportSupport}
          onRetry={session.reconcileSupports}
          notice={session.supportsNotice}
        />
        <AccessBarrierNoticeNative supportKeys={session.lastAnswer?.verdict.accessBarrier?.supportKeys ?? []} supports={session.supports} />
      </>
    );
    // W2 §4.4 prompt card: the shell owns the prompt for card-style steps;
    // workbench surfaces (stage scenes / pads / ink / code) keep their own
    // prompt treatment. Short prompt = the EXISTING simplified-copy path
    // (renderProfile.simplifiedCopy → simplePrompt), same rule as web.
    const workbenchStep =
      step.kind === "manipulate" ||
      step.kind === "pads" ||
      step.kind === "ink" ||
      (step.kind === "order" && step.scene?.primitive === "code");
    // C03: the native scene renderers (Stage / code grid / rhythm pads) own
    // the "sent, no verdict landed" state (awaiting verification + resend),
    // so the shell's answer-failure line stays off for them — one message
    // per tap, same rule as web's LessonShellClient.
    // Band-interface scenes still use the honest fallback card natively,
    // which renders no awaiting state, so the shell line stays ON for them.
    // D01 §1: the Stage owns only the OFFLINE awaiting state ("offline"); an
    // online loss on a Stage step is the sync card's alert + "Try again", and
    // the Stage renders the verdict that resend lands (`hostVerdict`).
    const sceneOwnsAnswerFailure: SceneFailureOwnership =
      step.kind === "manipulate" && !!step.scene && !step.scene.bandActivity
        ? "offline"
        : (step.kind === "order" && step.scene?.primitive === "code") ||
          (step.kind === "pads" && step.scene?.answer.kind === "echo");
    // D01 §1: a DEFINITIVE refusal always renders on the sync card (with the
    // screen's exit), so a self-retrying scene renderer must not keep
    // offering its own "Send it again" into the same refusal beside it.
    const attemptUnavailable =
      session.attemptSync?.phase === "failed" && !session.attemptSync.retryable && !isAttemptKeyRefusal(session.attemptSync.code);
    // D01 §1 (fix 4): the hook has a send of this step's attempt on the wire
    // (its own reconnect resend of the work a self-retrying renderer holds
    // as unverified) — the renderer locks its own resend until it lands.
    const attemptPending = session.attemptSync?.phase === "pending";
    const stepPrompt = session.renderProfile?.simplifiedCopy
      ? step.simplePrompt ?? step.prompt
      : step.prompt;
    const bridgeReturn = session.lessonGoal?.goal ? (
      step.objectiveRole === "bridge" ? (
        <View
          testID="lesson-bridge-return"
          style={{ backgroundColor: C.assistantWash, borderColor: C.primaryBorderLight, borderRadius: 12, borderWidth: 1, marginBottom: 12, padding: 12 }}
        >
          <Text style={{ color: C.indigoDarkest, fontFamily: FONT.adultBold }}>{t("bridge.buildIdea")}</Text>
          <Text style={{ color: C.indigoDarkest, fontFamily: FONT.adultRegular, marginTop: 4 }}>{t("bridge.thenBack", { goal: session.lessonGoal.goal })}</Text>
        </View>
      ) : step.objectiveRole === "target" &&
        session.lesson.steps[session.stepIndex - 1]?.objectiveRole === "bridge" ? (
          <View
            testID="lesson-bridge-return"
            style={{ backgroundColor: C.assistantWash, borderColor: C.primaryBorderLight, borderRadius: 12, borderWidth: 1, marginBottom: 12, padding: 12 }}
          >
            <Text style={{ color: C.indigoDarkest, fontFamily: FONT.adultBold }}>
              {t("bridge.backTo", { goal: session.lessonGoal.goal })}
            </Text>
          </View>
        ) : null
    ) : null;
    const promptCard =
      !stageEnabled && step.kind !== "welcome" && !workbenchStep && stepPrompt ? (
        <PromptCard
          tutor={shellTutor}
          stageKey={step.stage}
          text={stepPrompt}
          largeText={Boolean(session.renderProfile?.largeText)}
          autoRead={readAloudPermitted(step) && (Boolean(session.renderProfile?.readAloudAuto) || Boolean(step.presentation?.autoReadAloud))}
          onReadAloud={readAloudPermitted(step) ? readCurrentAloud : undefined}
        />
      ) : null;
    // Tutor domain tasks (D02/D03 + comprehension-language): same panel and
    // same answer wire as web's LessonShellClient — the response travels as
    // answer.domainResponse and only the server's receipt is rendered.
    const domainPanel = step.domainTask && !session.stagePresentation?.eligible ? (
      <DomainTaskPanel
        key={`domain-${step.id}`}
        step={step}
        register={resolution.ageBand ?? registerFallbackForContentBand("k5")}
        presentationMode={shellPresentation.mode}
        reducedMotion={effectiveReducedMotion}
        lowStimulation={effectiveLowStim}
        hapticsEnabled={effectiveHaptics}
        surfaceScope={session.sessionId && learnerId ? { learnerId, actorId: currentUser?.userId, actorRole: authRole ?? undefined, tenantId: currentUser?.tenantId, sessionId: session.sessionId, stepId: step.id, planVersion: session.planVersion ?? undefined, contentVersion: session.contentVersion ?? undefined } : undefined}
        t={tRoot}
        onRespond={(value, o) =>
          session.answer({}, "tap", {
            domainResponse: { schema: step.domainTask!.schema, value },
            ...(o?.taskBinding ? { taskBinding: o.taskBinding } : {}),
          })
        }
        readAloud={readAloudPermitted(step) ? session.readAloud : undefined}
        task={{
          planVersion: session.planVersion,
          resume: session.taskSupport,
          requestSupport: session.requestTaskSupport,
          saveDraft: session.saveTaskDraft,
        }}
      />
    ) : null;
    const activity = (
      <>
      <View ref={practiceStart} collapsable={false} accessible accessibilityLabel={step.prompt} />
      {domainPanel}
      {session.resumeOutcome?.status === "not_resumed" ? (
        <Text accessibilityRole="alert" testID="resume-not-resumed" style={s.gateBody}>
          {tTeachingRuntime("resumeOutcomeNotResumed")}
        </Text>
      ) : null}
      {/* task-support@v1 §16: the surface IS the activity; "Got it" would record it as not attempted. */}
      {session.stagePresentation?.eligible && !step.subjectResponseKind && !step.studioTask && !step.activity ? <LearnerStageWorkspace authority={session} preferences={stagePreferences} minimumTarget={shellPresentation.vars.hitTarget} /> : isTaskSupportSchema(step.domainTask?.schema) ? null : (() => {
        const stepActivityNode = (
          <StepActivity
            key={`${session.sessionId}:${step.id}`}
            subjectInputRef={subjectInput}
            learnerStageV1={stageEnabled}
            step={step}
            learnerAgeBand={resolution.ageBand}
            hideVisual={!!session.representations?.applied && session.representations.applied.delivery.media.visual.kind !== "image"}
            lesson={session.lesson}
            renderProfile={session.renderProfile}
            tutor={shellTutor}
            phase={session.phase}
            awaitingNext={session.awaitingNext}
            // The SERVER's solve-together reveal for this verdict (A06): the
            // machine keeps it per step and clears it on advance; the wire
            // lesson carries no key, and nothing here fabricates one.
            reveal={session.reveal}
            onAnswer={session.answer}
            homeworkTask={step.homework ? {
              planVersion: session.planVersion ?? 0,
              work: session.taskSupport?.drafts[step.id]?.work,
              revision: session.taskSupport?.drafts[step.id]?.revision,
              attemptWork: session.taskSupport?.drafts[step.homework.check?.workStepId ?? ""]?.work,
              attemptRevision: session.taskSupport?.drafts[step.homework.check?.workStepId ?? ""]?.revision,
              attemptSubmitted: !!session.taskSupport?.drafts[step.homework.check?.workStepId ?? ""]?.submission,
              errorCode: session.attemptSync?.phase === "failed" ? session.attemptSync.code : null,
              current: session.attemptSync?.phase === "failed" && session.attemptSync.code === "stale_work_revision" ? session.homeworkRefusalCurrent : null,
            } : undefined}
            evidenceFormTask={step.evidenceForm ? {
              planVersion: session.planVersion ?? 0,
              work: session.taskSupport?.drafts[step.id]?.work,
              revision: session.taskSupport?.drafts[step.id]?.revision,
              readOnly: !!session.taskSupport?.drafts[step.id]?.submission,
              saveDraft: session.saveTaskDraft,
            } : undefined}
            generatedTask={step.studioTask || step.activity ? {
              planVersion: session.planVersion ?? 0,
              work: session.taskSupport?.drafts[step.id]?.work,
              revision: session.taskSupport?.drafts[step.id]?.revision ?? 0,
              savedStudio: (session.taskSupport as unknown as { studio?: Record<string, { taskId: string; version: number; revision: number; response: import("@aivo/lesson-shell/client").StudioResponse }> } | null)?.studio?.[step.id],
              conflict: session.taskSupport?.work?.[step.id]?.status === "conflict",
              workReceipt: session.taskSupport?.work?.[step.id],
              saveDraft: session.saveTaskDraft,
            } : undefined}
            responseMethod={session.responseMethod}
            onNext={session.next}
            onExit={exitAndSave}
            onVoiceUnsupported={session.voiceFallback}
            onLearnerEvent={session.stageEvent}
            onStuck={session.stuck}
            explainerSlot={explainerSlot}
            lessonGoal={session.lessonGoal}
            curriculumSource={session.curriculumContext?.source ?? null}
            promptInCard={!promptCard}
            online={!offline}
            hostVerdict={session.lastAnswer}
            onDiscardUnverified={session.discardAttempt}
            hostUnavailable={attemptUnavailable}
            hostPending={attemptPending}
            responseInterpretation={session.lastAnswer?.verdict.responseInterpretation}
            speechTargetLanguage={session.targetLanguage}
            sessionId={session.sessionId}
            planVersion={session.planVersion}
            learnerId={learnerId}
            teachingInterest={teachingInterest}
            teaching={session.teaching}
            onTeachingEvent={session.teachingEvent}
            confirmBeforeSubmit={effectiveConfirmBeforeSubmit}
          />
        );
        const serverEnvelope =
          (session as unknown as { envelope?: unknown }).envelope ??
          (session.lesson as unknown as { envelope?: unknown }).envelope;
        return (
          <LearningStudioHost
            enabled={isUnifiedLearningStudioEnabled() && serverEnvelope !== undefined}
            envelope={serverEnvelope}
            delegateNavigation
            onBack={exitAndSave}
            fallback={stepActivityNode}
            renderStep={() => stepActivityNode}
          />
        );
      })()}
      </>
    );
    // D01 §1: the attempt's sync state (saved / awaiting check / retryable
    // failure / verified), each from the server's receipt and verdict fields
    // alone; the scene renderers keep the failure state for their scenes.
    // Fix 5: the card owns the answer whenever the hook describes the attempt
    // AT ALL — `pending` renders nothing on purpose, so a resend on the wire
    // (the learner's retry or the reconnect's) is never a second assertive
    // "did not save" beside a card that says nothing.
    const attemptCardCoversFailure = !sceneOwnsAnswerFailure && session.attemptSync != null;
    const practiceCoach = session.lastAnswer?.submittedAt && !session.lastAnswer.verdict.accessBarrier && !session.lastAnswer.verdict.responseInterpretation?.status?.includes("unscored") &&
        (session.lastAnswer.verdict.result === "incorrect" || session.lastAnswer.verdict.result === "correct" ||
          (step.subjectResponseKind && session.lastAnswer.verdict.result === "accepted" && !session.lastAnswer.verdict.advance)) ? <PracticeCoach
        key={`${session.sessionId}:${step.id}`} attempt={{ id: session.lastAnswer.attemptKey, at: session.lastAnswer.submittedAt,
          choice: !step.subjectResponseKind && Boolean(step.choices?.length), outcome: session.lastAnswer.verdict.result === "correct" ? "matched" : "revise" }}
        canRevise={!session.awaitingNext} hint={session.lastAnswer.verdict.revealHint} onRevise={() => {
              subjectInput.current?.focus();
              const target = findNodeHandle(subjectInput.current ?? practiceStart.current);
              if (target != null) AccessibilityInfo.setAccessibilityFocus(target);
            }} /> : null;
    const feedback = session.stagePresentation?.eligible && !step.subjectResponseKind ? null : (
      <>
        <AttemptSyncCard
          state={session.attemptSync}
          tutorName={tutorName}
          offline={offline}
          sceneOwnsFailure={sceneOwnsAnswerFailure}
          onRetry={() => void session.retryAnswer()}
          onLeave={exitAndSave}
        />
        {/* The hook reports a CODE, never a string: a failed save/answer
            surfaces through the shared learner.lesson.session.error.* keys.
            The answer code is carried by the sync card above whenever the
            hook describes the attempt; this line stays for a lost SAVE. */}
        {session.errorCode &&
        !(session.errorCode === "answer" && sceneOwnsAnswerFailure) &&
        !(session.errorCode === "answer" && attemptCardCoversFailure) ? (
          <View style={s.sessionErrorLine} accessibilityRole="alert" accessibilityLiveRegion="assertive" testID="lesson-session-error">
            <Text style={s.sessionErrorText}>
              {t(learnerSafeSessionErrorCopy(session.errorCode)?.bodyKey ?? `session.error.${session.errorCode}`)}
            </Text>
          </View>
        ) : null}
        {effectiveExtraHints &&
        step.kind !== "welcome" &&
        !session.awaitingNext &&
        ((step.hintCount ?? 0) === 0 || session.revealedHints.length < (step.hintCount ?? 0)) ? (
          <ScanTarget onActivate={() => void session.stuck()} label={t("tryHint")}>
            <Pressable
              onPress={() => void session.stuck()}
              disabled={Boolean(session.supportPending)}
              accessibilityRole="button"
              testID="lesson-extra-hint-btn"
              style={{
                alignSelf: "flex-start",
                marginTop: 8,
                minHeight: 44,
                paddingHorizontal: 16,
                paddingVertical: 10,
                borderRadius: RADIUS.pill,
                borderWidth: 1,
                borderColor: C.border,
                backgroundColor: C.card,
                justifyContent: "center",
              }}
            >
              <Text style={{ fontSize: 15, fontWeight: "700", fontFamily: FONT.body, color: C.primary }}>
                {t("tryHint")}
              </Text>
            </Pressable>
          </ScanTarget>
        ) : null}
        {!step.evidenceForm ? <FeedbackBanner
          phase={session.phase}
          feedback={session.feedback}
          workedTogether={session.workedTogether}
          revealedHints={session.revealedHints}
          anotherWayText={session.anotherWayText}
          encouragement={session.encouragement}
          supportNotice={supportOpen ? null : session.supportNotice}
          tutorName={tutorName}
          responseInterpretation={session.lastAnswer?.verdict.responseInterpretation}
          // W2 §4.6 retry card: "Try a hint" advances the REAL server ladder.
          onTryHint={() => void session.stuck()}
        /> : null}
        {session.awaitingNext && !stageEnabled ? (
          // P04: the layout-neutral wrapper carries an answer-free marker
          // that THIS Next finishes the lesson (the server's verdict said
          // completed) — same bounds as the button, so the device lanes can
          // cut connectivity exactly before the completion request.
          <View testID={session.finishArmed ? "lesson-finish-armed" : undefined} collapsable={false}>
            <ScanTarget onActivate={session.next} label={t("next")}>
              <Pressable onPress={session.next} accessibilityRole="button" testID="lesson-next" style={s.nextBtn}>
                <PrimaryCtaLabel label={t("next")} />
              </Pressable>
            </ScanTarget>
          </View>
        ) : null}
      </>
    );
    // AAC quick words per the SHARED contract (W2 §4.8/§7: Non-Verbal), and
    // for any learner who CHOSE the AAC board as their way to answer (D1).
    // The Pad keeps the strip in its live rail; phones render the same card
    // in the lesson column.
    const aacStrip =
      (shellPresentation.showAacStrip || session.responseMethod === "aac") && step.kind !== "welcome" ? (
        <AacQuickWords tutorName={shellTutor.name} disabled={session.awaitingNext} onTap={handleAac} />
      ) : null;
    // In-lesson chat (web ChatDrawer parity): the SAME api.tutorTurn call with
    // the SAME { sessionId, stepId, prompt, mode } context, so the server's
    // deterministic homework guardrail and crisis-safety routes apply here
    // exactly as they do on web. Phone → bottom sheet; Pad → 340px side panel.
    const chat = session.chatOpen ? (
      <LessonChat
        variant={wide ? "panel" : "sheet"}
        tutor={shellTutor}
        learnerId={learnerId}
        tutorSlug={stageTutor}
        mode={sessionMode}
        sessionId={session.sessionId}
        stepId={step.id}
        stepPrompt={stepPrompt || null}
        onClose={() => session.openChat(false)}
        onLog={session.logChat}
        onDiscoveryFailure={session.reportDiscoveryFailure}
      />
    ) : null;
    // Agent `say` surface (spec §2): the accepted utterance in FULL under the
    // tutor emoji + "{tutor} says:" prefix, additive, polite, never
    // focus-stealing. Mounted for every non-welcome step kind so an applied
    // say can never be silently dropped; activating it reads the line aloud
    // through the accommodation-aware path (session.readAloud).
    const sayBubble = session.step.kind !== "welcome" ? (
      <AgentSayBubble text={session.agentSay} tutor={shellTutor} onSpeak={(line) => session.readAloud(line)} />
    ) : null;
    // Agent offers are confirm-first (spec §2): the agent only ASKS, through
    // ONE bottom sheet for both offer kinds. Accept runs the hook's EXISTING
    // break flow (acceptAgentBreak → startBreak → the BreakOverlayCard break
    // screen); "Finish up" routes confirmAgentEndEarly through the SAME
    // save-and-exit path the header uses (exitAndSave → home), so the learner
    // is never left on a stale stage. Keep going / hardware back declines, 
    // honored without re-offer this step (the hook tracks it).
    const agentOffer: "break" | "endEarly" | null = session.agentBreakOffer
      ? "break"
      : session.agentEndEarlyOffer
        ? "endEarly"
        : null;
    const offerSheet = agentOffer ? (
      <AgentOfferSheet
        offer={agentOffer}
        reducedMotion={Boolean(session.renderProfile?.reducedMotion)}
        onAccept={
          agentOffer === "break"
            ? session.acceptAgentBreak
            : () => { session.confirmAgentEndEarly(); exitAndSave(); }
        }
        onKeepGoing={agentOffer === "break" ? session.declineAgentBreak : session.declineAgentEndEarly}
      />
    ) : null;
    stageCoach = session.stagePresentation?.eligible ? aacStrip : <LessonLiveRail step={session.step} lesson={session.lesson} tutor={shellTutor} renderProfile={session.renderProfile} aacSlot={aacStrip} />;
    body = (
      <View style={[s.composition, stageEnabled || compact ? s.compositionCompact : s.compositionWide]}>
        {!stageEnabled && <View
          key="rail"
          style={[s.railSlot, expanded && shellPresentation.stageUi === "side" ? s.railCol : null]}
        >
          {expanded && shellPresentation.stageUi === "side" ? (
            <StageRoadmap
              variant="side"
              stageIndex={session.stageIndex}
              tutor={shellTutor}
              started={session.step?.kind !== "welcome"}
            />
          ) : null}
        </View>}
        <View key="main" style={[s.mainSlot, stageEnabled || compact ? s.mainCompact : s.mainWide]}>
          {bridgeReturn}
          {promptCard}
          {supportsStrip}
          <RepresentationControls key={JSON.stringify([learnerId, session.sessionId, step.id])} state={session.representations ?? { status: "idle", offers: null }} onRequest={(kind) => void session.requestRepresentation(kind)} onRetry={() => void session.retryRepresentation()} />
          {activity}
          {practiceCoach}
          {feedback}
          {sayBubble}
        </View>
        {!stageEnabled && <View key="aside" style={[s.asideSlot, compact ? s.asideCompact : s.asideWide]}>
          {compact ? (
            aacStrip
          ) : (
            <>
              <SupportLauncher variant="pill" onOpen={() => setSupportOpen(true)} />
              <LessonLiveRail
                step={session.step}
                lesson={session.lesson}
                tutor={shellTutor}
                renderProfile={session.renderProfile}
                aacSlot={aacStrip}
              />
            </>
          )}
        </View>}
        {chat}
        {offerSheet}
      </View>
    );
  } else {
    body = null;
  }

  const dismissAllBreakNudges = () => {
    setProfileBreakNudge(false);
    session.dismissBreakNudge();
  };
  const breakNudge = (session.breakNudge || profileBreakNudge) && !session.onBreak ? (
    <View style={s.nudgeBar} accessibilityLiveRegion="polite">
      <Text style={s.nudgeText}>{t("breakNudge")}</Text>
      <ScanTarget onActivate={() => { setProfileBreakNudge(false); void session.startBreak(); }} label={t("takeBreak")} radius={999}>
        <Pressable
          onPress={() => { setProfileBreakNudge(false); void session.startBreak(); }}
          accessibilityRole="button"
          style={s.nudgeTakeBtn}
        >
          <Text style={s.nudgeTakeText}>{t("takeBreak")}</Text>
        </Pressable>
      </ScanTarget>
      <ScanTarget onActivate={dismissAllBreakNudges} label={t("breakNudgeDismiss")} radius={999}>
        <Pressable
          onPress={dismissAllBreakNudges}
          accessibilityRole="button"
          accessibilityLabel={t("breakNudgeDismiss")}
          style={s.nudgeDismissBtn}
        >
          <Text style={s.nudgeDismissText}>{t("breakNudgeDismiss")}</Text>
        </Pressable>
      </ScanTarget>
    </View>
  ) : null;

  // W2 §4.7 + D1: the ONE consolidated Support sheet, every support present
  // in every mode, drawn per the shared contract's representation record;
  // hint ladder fed by the SERVER's revealed hints for THIS step, final rung
  // reviews the attempt in the real tutor chat.
  const supportSheet =
    supportOpen && inLesson && session.step ? (
      <SupportSheet
        learnerId={learnerId}
        tutor={shellTutor}
        presentation={shellPresentation}
        revealedHints={session.revealedHints}
        hintsTotal={session.step.hintCount ?? 0}
        supportPending={session.supportPending}
        supportNotice={session.supportNotice}
        onClose={() => setSupportOpen(false)}
        onReadAloud={session.step && readAloudPermitted(session.step) ? readCurrentAloud : undefined}
        onAnotherWay={() => void session.anotherWay()}
        onHint={() => void session.stuck()}
        onScratchpad={() => {
          // The real in-lesson scratch surface (below), opens OVER the
          // step, never navigates away, never graded.
          setSupportOpen(false);
          setScratchOpen(true);
        }}
        onAskTutor={() => {
          setSupportOpen(false);
          session.openChat(true);
        }}
        onBreak={() => {
          setSupportOpen(false);
          void session.startBreak();
        }}
        onRepeat={session.step && readAloudPermitted(session.step) ? repeatStep : undefined}
        onAacInput={() => {
          // D1: stays IN the lesson. The response-method sheet opens over
          // the step instead of deep-linking to the Settings screen and
          // abandoning the work in progress.
          setSupportOpen(false);
          setMethodOpen(true);
        }}
        onSaveExit={() => {
          setSupportOpen(false);
          exitAndSave();
        }}
        onEmergencyAssist={handleEmergencyAssist}
      />
    ) : null;

  // D1 response-method sheet (board 2c): opens on the CURRENT method (the
  // prepare response echoes it on resume). Choosing applies to this session
  // immediately via the shared hook; the server logs the shell event itself.
  const methodSheet =
    methodOpen && inLesson ? (
      <ResponseMethodSheet
        current={session.responseMethod}
        compatibleMethods={session.representations?.status === "unavailable" || session.representations?.status === "unauthorized" ? undefined : session.representations?.offers?.responseMethods.filter((method) => method.compatible).map((method) => method.method)}
        adultRequired={adultRequiredMethods}
        notSaved={!session.responseMethodSaved}
        onChoose={(method) => void session.setResponseMethod(method)}
        onAdultChange={() => {
          // A PERMANENT change of an adult-configured method is an adult
          // workflow: My Learning Setup owns it (D4, screen id "setup").
          setMethodOpen(false);
          setScreen("setup");
        }}
        onClose={() => setMethodOpen(false)}
      />
    ) : null;

  // D1 scratchpad: the existing on-device scratch sheet, keyed by THIS
  // lesson session (the same per-session keying web's ScratchpadOverlay
  // uses for localStorage). On-device only, never graded, never synced.
  const scratchSheet =
    stageEnabled && inLesson && session.sessionId ? <StageScratchpadNative key={JSON.stringify([currentUser?.userId, currentUser?.tenantId, learnerId, session.sessionId, session.step?.id])} open={scratchOpen} onClose={() => setScratchOpen(false)} preferences={stagePreferences} returnFocus={stageHelpRef} /> : scratchOpen && inLesson && session.sessionId ? (
      <HomeworkScratchpadSheet
        learnerId={learnerId}
        assignmentId={session.sessionId}
        contextText={session.step?.prompt ?? null}
        acceptsStrokes={session.step?.kind === "ink"}
        submitsAnswer={
          session.step?.kind === "ink" ||
          session.step?.kind === "speak" ||
          session.step?.kind === "intake"
        }
        onTurnIn={(payload) => {
          setScratchOpen(false);
          if (session.step?.kind === "ink") {
            void session.answer(
              {
                sceneResponse: {
                  mode: payload.text ? "accessible_equivalent" : "scratchpad_ink",
                  ...(payload.text ? { description: payload.text } : {}),
                  strokes: payload.strokes,
                  ...(payload.aacSymbols?.length ? { aacSymbols: payload.aacSymbols } : {}),
                },
              },
              payload.inputMode,
            );
          } else if (
            (session.step?.kind === "speak" || session.step?.kind === "intake") &&
            payload.text
          ) {
            void session.answer(
              {
                text: payload.text,
                ...(payload.aacSymbols?.length ? { aacSymbols: payload.aacSymbols } : {}),
              },
              payload.inputMode,
            );
          } else if (payload.text) {
            session.openChat(true);
          }
        }}
        onClose={() => setScratchOpen(false)}
        onActivity={() => session.engagement?.noteActivity?.()}
        hitTarget={shellPresentation.vars.hitTarget}
      />
    ) : null;

  const column = (
    <StudioAccess learnerId={currentUser?.userId}>
      {/* Offline is NOT a gate (design §3): the saved lesson keeps playing,
          writes queue durably, and this persistent top banner says exactly
          that, same copy/key as the web shell's banner. */}
      {offline && (inLesson || session.status === "saving" || session.status === "completeError") ? (
        <View style={s.offlineBanner} accessibilityRole="alert" accessibilityLiveRegion="polite">
          <Text style={s.offlineBannerText}>{t("offlineBanner")}</Text>
        </View>
      ) : null}
      {/* W2 §8 resumed banner, only after a REAL resume (web parity). */}
      {!offline && resumedFlash && inLesson ? (
        <View style={s.resumedBanner} accessibilityLiveRegion="polite">
          <Text style={s.resumedBannerText}>{t("session.resumedBanner")}</Text>
        </View>
      ) : null}
      {inLesson && engagementStatusKey ? (
        <Text style={s.engagementStatus} accessibilityRole="text" accessibilityLiveRegion="polite" testID="lesson-engagement-status">
          {te(engagementStatusKey)}
        </Text>
      ) : null}
      {!stageEnabled && header}
      {/* D05 §16 progress rows (warm-up / assignment n of m), server values. */}
      <AssignmentProgress progress={session.entryProgress} t={t} />
      {/* Honest language state (D9): the server tells prepare which locale it
          ASKED for and the one it actually served. When those differ we say
          so plainly. We never label content with another language's name,
          and when the server says nothing about language, neither does this. */}
      {/* E2E-13: a literacy lesson is taught in English by policy (option A),
          not as a temporary fallback. For a learner who reads AIVO, or asked
          for the lesson, in another language, say that instead. */}
      {inLesson && literacyLanguageNote ? (
        <LiteracyLanguageLessonNote yourLanguage={languageDisplayName(appLocale)} />
      ) : null}
      {inLesson && session.languageState?.fallbackApplied && !literacyLanguageNote ? (
        <View style={s.languageFallback} accessibilityRole="text" accessibilityLiveRegion="polite" testID="lesson-language-fallback">
          <Text style={s.languageFallbackText}>
            {t("languageFallback", { language: languageDisplayName(session.languageState.requestedLocale) })}
          </Text>
        </View>
      ) : null}
      <VoiceUnavailableNotice
        lang={session.languageState?.servedLocale ?? null}
        enabled={inLesson && !!session.step && readAloudPermitted(session.step)}
        languageName={languageDisplayName}
      />
      {/* W2 §4.3 stage roadmap, phone/tablet-portrait shape: the top segment bar,
          driven by the SHARED contract. The tablet landscape side rail renders
          inside the body's rail column. */}
      {inLesson && !expanded && shellPresentation.stageUi === "top" ? (
        <StageRoadmap variant="top" stageIndex={session.stageIndex} tutor={shellTutor} started={session.step?.kind !== "welcome"} />
      ) : null}
      {/* One polite status line for the MOST RECENT applied agent action
          (spec §2), near the roadmap, shown ~4s, never a spinner,
          never set for refused actions (the hook guarantees that). */}
      {inLesson ? <AgentStatusLine status={session.agentStatus} /> : null}
      {session.usage?.exhausted ? (
        <View style={s.usageBanner}>
          <Text style={s.usageBannerText}>{t("states.weeklyLimitTitle", { tutor: tutorName })}</Text>
        </View>
      ) : null}
      {/* THE ONE SEMANTIC ROOT (shared lesson-shell state contract, docs
          02/09): the constant `lesson-shell-root` container plus exactly one
          `lesson-root-<state>` view, derived from the same machine snapshot
          the branches above render from — the suite's lifecycle assertions
          (lesson-root-welcome → lesson-start → lesson-root-step) ride these
          ids, never translated copy. Mobile testID ≡ web data-testid.
          collapsable={false}: Android view flattening must not optimize the
          ids away. */}
      <View testID="lesson-shell-root" collapsable={false}>
        <View
          testID={`lesson-root-${lessonShellSemanticState({
            status: session.status,
            systemState: session.systemState ?? null,
            stepKind: session.step?.kind ?? null,
            phase: session.phase,
            awaitingNext: session.awaitingNext,
            onBreak: Boolean(session.onBreak),
            online: session.online,
            errorCode: session.errorCode ?? null,
          })}`}
          collapsable={false}
        >
          {body}
        </View>
      </View>
      {breakNudge}
      {supportSheet}
      {methodSheet}
      {scratchSheet}
      <IdleCheckInPrompt
        open={idleCheckInOpen && inLesson && !session.onBreak}
        learnerId={learnerId}
        checkWhenUnresponsive={effectiveCheckWhenUnresponsive}
        onYes={() => {
          setIdleCheckInOpen(false);
          session.engagement.meaningfulInteraction("navigation");
        }}
        onBreak={() => {
          setIdleCheckInOpen(false);
          void session.startBreak();
        }}
        onHelp={() => {
          setIdleCheckInOpen(false);
          setSupportOpen(true);
        }}
      />
    </StudioAccess>
  );
  const screen = stageEnabled && inLesson ? <LearnerStageHost authority={session} helpFocusRef={stageHelpRef} minimumTarget={shellPresentation.vars.hitTarget} preferences={stagePreferences} onEvent={(event) => { if (event.type === "EXIT_REQUESTED") exitAndSave(); if (event.type === "HELP_REQUESTED") setSupportOpen(true); }} slots={{
    breadcrumb: (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <AivoWordmark testID="lesson-stage-chrome-logo" style={{ width: 72, height: 22 }} />
        <Text style={{ fontFamily: "DMSans_700Bold", fontSize: 13, color: STAGE.themes[stagePreferences.theme].muted, flexShrink: 1 }} numberOfLines={1}>
          {activeTutor?.subject ?? tutorName}
          {session.lesson?.title ? `  /  ${session.lesson.title}` : ""}
        </Text>
      </View>
    ),
    phaseTrack: <StagePhaseTrackNative stageIndex={session.stageIndex} theme={stagePreferences.theme} />,
    prompt: <Text accessibilityRole="header" style={{ fontFamily: "Manrope_700Bold", fontSize: stagePreferences.band === "early" ? STAGE.type.earlyPrompt : STAGE.type.prompt, lineHeight: stagePreferences.band === "early" ? STAGE.type.earlyPromptLine : STAGE.type.promptLine, color: STAGE.themes[stagePreferences.theme].ink }}>{session.step?.kind === "welcome" ? tutorName : session.step?.prompt}</Text>,
    workspace: column,
    progress: session.step && session.step.kind !== "welcome" && session.lesson ? <Text style={{ color: STAGE.themes[stagePreferences.theme].muted, fontFamily: "DMSans_700Bold", fontSize: 14 }}>{session.stepIndex + 1} / {session.lesson.steps.length}</Text> : null,
    coach: stageCoach,
    exit: <StageAction minimumTarget={shellPresentation.vars.hitTarget} preferences={stagePreferences} actionId="exit" label={tFrame("exit")} onPress={exitAndSave}>{tFrame("exit")}</StageAction>,
    actions: <>{!session.stagePresentation?.eligible && <StageAction focusRef={stageHelpRef} minimumTarget={shellPresentation.vars.hitTarget} preferences={stagePreferences} actionId="help" label={tFrame("help")} onPress={() => setSupportOpen(true)}>{tFrame("help")}</StageAction>}{session.awaitingNext && (!session.stagePresentation?.eligible || !!session.step?.subjectResponseKind) && session.step?.kind !== "welcome" && <View testID={session.finishArmed ? "lesson-finish-armed" : undefined} collapsable={false}><StageAction minimumTarget={shellPresentation.vars.hitTarget} preferences={stagePreferences} actionId="lesson-next" primary label={tFrame("next")} onPress={session.next}>{tFrame("next")}</StageAction></View>}{header}</>,
  }} /> : (
    <PhoneLessonFrame
      back={wide ? <BackToHome /> : null}
      revealEnd={inLesson && session.awaitingNext}
      fab={compact && inLesson ? <SupportLauncher variant="fab" onOpen={() => setSupportOpen(true)} /> : null}
    >
      {column}
    </PhoneLessonFrame>
  );
  // Capture non-scoring learner touches (typing, drawing, AAC board composition)
  // without claiming the responder so the 90s idle check-in timer resets on mobile.
  return (
    <View
      style={{ flex: 1 }}
      onStartShouldSetResponderCapture={() => {
        session.engagement?.noteActivity?.();
        return false;
      }}
    >
      {screen}
    </View>
  );
}

/**
 * Learner-safe copy for canonical IEP/profile availability error codes.
 * Never exposes a diagnosis, IEP excerpt, amendment jargon, or presumed
 * ability level to the learner.
 */
export function learnerSafeSessionErrorCopy(
  code: string | null | undefined,
): { titleKey: string; bodyKey: string; action: "retry" | "home"; testId: string } | null {
  // RT-30: catalog keys under learner.lesson; the call site translates.
  switch (code) {
    case "iep_goal_not_found_or_inactive":
      return { titleKey: "session.safe.iepGoalInactive.title", bodyKey: "session.safe.iepGoalInactive.body", action: "home", testId: "tutor-error-iep-goal-inactive" };
    case "iep_goal_removed_by_amendment":
      return { titleKey: "session.safe.iepGoalRemoved.title", bodyKey: "session.safe.iepGoalRemoved.body", action: "home", testId: "tutor-error-iep-goal-removed" };
    case "no_iep_version_in_force":
      return { titleKey: "session.safe.noIepInForce.title", bodyKey: "session.safe.noIepInForce.body", action: "home", testId: "tutor-error-no-iep-in-force" };
    case "profile_temporarily_unavailable":
      return { titleKey: "session.safe.profileUnavailable.title", bodyKey: "session.safe.profileUnavailable.body", action: "retry", testId: "tutor-error-profile-unavailable" };
    case "support_undeliverable":
      return { titleKey: "states.supportUndeliverableTitle", bodyKey: "states.supportUndeliverableSub", action: "retry", testId: "tutor-error-support-undeliverable" };
    default:
      return null;
  }
}

const s = StyleSheet.create({
  gate: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 18, marginBottom: 16, ...shadow(2) },
  gateTitle: { fontFamily: FONT.headingMd, fontSize: 20, color: C.ink, marginBottom: 6 },
  gateBody: { fontFamily: FONT.body, color: C.muted, lineHeight: 20 },
  gateBtn: { marginTop: 14, alignSelf: "flex-start", minHeight: Math.max(TARGET.min, 48), justifyContent: "center", borderRadius: RADIUS.md, backgroundColor: C.primary, paddingHorizontal: 16, paddingVertical: 10 },
  gateBtnText: { color: "#fff", fontFamily: FONT.adultBold },
  gateBtnSecondary: { marginTop: 10, alignSelf: "flex-start", minHeight: Math.max(TARGET.min, 48), justifyContent: "center", borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.border, backgroundColor: "#fff", paddingHorizontal: 16, paddingVertical: 10 },
  gateBtnSecondaryText: { color: C.ink, fontFamily: FONT.adultBold },
  // W6 §1: the advance CTA wrapper, the violet gradient fill renders inside
  // (PrimaryCtaLabel); the wrapper clips and spaces.
  nextBtn: { borderRadius: RADIUS.md, overflow: "hidden", marginBottom: 12 },
  composition: { gap: 18, alignItems: "flex-start" },
  compositionCompact: { flexDirection: "column" },
  compositionWide: { flexDirection: "row" },
  railSlot: { width: 0, overflow: "hidden" },
  railCol: { width: 188 },
  mainSlot: { minWidth: 0 },
  mainCompact: { width: "100%" },
  mainWide: { flex: 1.4 },
  asideSlot: { minWidth: 0 },
  asideCompact: { width: "100%" },
  asideWide: { flex: 1 },
  usageBanner: { backgroundColor: C.warnWash, borderWidth: 1, borderColor: C.warnBorderGold, borderRadius: RADIUS.md, padding: 12, marginBottom: 12 },
  usageBannerText: { fontFamily: FONT.adultBold, fontSize: 13, color: C.warnInkBrown },

  // Honest language state line (D9), the degraded pair, never an error red.
  languageFallback: { backgroundColor: C.stateDegradedBg, borderWidth: 1.5, borderColor: C.stateDegradedFg, borderRadius: RADIUS.md, paddingVertical: 8, paddingHorizontal: 12, marginBottom: 10 },
  languageFallbackText: { fontFamily: FONT.adultBold, fontSize: 12.5, color: C.stateDegradedFg },
  engagementStatus: { marginHorizontal: 12, marginTop: 6, color: C.muted, fontFamily: FONT.adult, fontSize: 12 },
  // Failed save/answer line (session.error.* catalog), honest, translatable.
  sessionErrorLine: { backgroundColor: C.stateRecoveryBg, borderWidth: 1.5, borderColor: C.stateRecoveryFg, borderRadius: RADIUS.md, paddingVertical: 7, paddingHorizontal: 12, marginBottom: 10 },
  sessionErrorText: { fontFamily: FONT.adultBold, fontSize: 12.5, color: C.stateRecoveryFg },

  // Offline continuity strip (design §3), persistent, non-blocking, top.
  offlineBanner: { backgroundColor: C.warnWash, borderWidth: 1, borderColor: C.warnBorderGold, borderRadius: RADIUS.md, paddingVertical: 7, paddingHorizontal: 12, marginBottom: 10 },
  offlineBannerText: { fontFamily: FONT.adultBold, fontSize: 11.5, color: C.warnInkBrown, textAlign: "center" },
  // W2 §8 resumed banner ("Welcome back! …"), violet session tint.
  resumedBanner: { backgroundColor: C.sessionResumedBg, borderWidth: 1, borderColor: C.sessionResumedBorder, borderRadius: RADIUS.md, paddingVertical: 7, paddingHorizontal: 12, marginBottom: 10 },
  resumedBannerText: { fontFamily: FONT.adultBold, fontSize: 11.5, color: C.sessionResumedFg, textAlign: "center" },

  // Break-nudge banner (web LessonShellClient parity): gentle prompt after a
  // few steps without a break, always dismissible.
  nudgeBar: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: C.ink, borderRadius: 999, paddingVertical: 8, paddingLeft: 16, paddingRight: 8, marginTop: 14, ...shadow(3) },
  nudgeText: { flex: 1, color: "#fff", fontFamily: FONT.adultBold, fontSize: 13 },
  nudgeTakeBtn: { backgroundColor: "rgba(255,255,255,0.15)", borderRadius: 999, paddingHorizontal: 12, minHeight: 48, justifyContent: "center" },
  nudgeTakeText: { color: "#fff", fontFamily: FONT.adultBold, fontSize: 12.5 },
  nudgeDismissBtn: { borderRadius: 999, paddingHorizontal: 10, minHeight: 48, justifyContent: "center" },
  nudgeDismissText: { color: "rgba(255,255,255,0.85)", fontFamily: FONT.adultBold, fontSize: 12.5 },
});

/**
 * K2 stage switch (web `KStageSwitch` parity). A lesson-mode launch
 * (including a teacher `assignmentId`, which tutor-svc resolves server-side)
 * asks tutor-svc's eligibility route — the same canonical context / planning
 * band the open resolves, creating nothing — and renders the kindergarten
 * stage when eligible. Homework, intake, holiday, resume and graph skill
 * deep links keep the lesson shell; so does a failed eligibility read (the K
 * path is only ever taken on a positive server answer).
 */
export function TutorStage({ tutorId, learnerExperienceV2 }: { tutorId?: string; learnerExperienceV2?: boolean }) {
  const { setScreen, currentUser, stageTutor: storedTutor } = useApp();
  const intent = useRouteIntent("stage");
  const stageTutor = tutorId ?? intent?.params?.tutorId ?? storedTutor;
  const learnerId = currentUser?.userId ?? null;
  const rawAssignmentId = intent?.params?.assignmentId ?? intent?.query?.assignmentId;
  const assignmentId = typeof rawAssignmentId === "string" && rawAssignmentId.trim() ? rawAssignmentId.trim() : undefined;
  const rawAssignmentVersion = intent?.params?.assignmentVersion ?? intent?.query?.assignmentVersion;
  const assignmentVersion =
    typeof rawAssignmentVersion === "number" && Number.isInteger(rawAssignmentVersion)
      ? rawAssignmentVersion
      : typeof rawAssignmentVersion === "string" && rawAssignmentVersion.trim() && Number.isInteger(Number(rawAssignmentVersion))
        ? Number(rawAssignmentVersion)
        : undefined;
  const plainLesson =
    intent?.mode !== "homework" &&
    !(intent?.params?.intakeId ?? intent?.query?.intakeId) &&
    !intent?.query?.holidayItem &&
    !intent?.query?.resume &&
    !intent?.query?.graphSkillId &&
    !readTodayStageTarget(intent?.query, { learnerId: learnerId ?? "", tenantId: currentUser?.tenantId });
  const [eligible, setEligible] = React.useState<boolean | null>(plainLesson && learnerId ? null : false);
  React.useEffect(() => {
    if (!plainLesson || !learnerId) {
      setEligible(false);
      return;
    }
    let live = true;
    setEligible(null);
    const req = assignmentId
      ? getKLessonEligibility(learnerId, stageTutor, { assignmentId, assignmentVersion })
      : getKLessonEligibility(learnerId, stageTutor);
    void req.then((res) => {
      if (!live) return;
      setEligible(res.status === "success" && res.data?.eligible === true);
    });
    return () => {
      live = false;
    };
  }, [plainLesson, learnerId, stageTutor, assignmentId, assignmentVersion]);
  if (plainLesson && learnerId && eligible === null) {
    return <View accessibilityState={{ busy: true }} testID="k-stage-switch-pending" />;
  }
  if (plainLesson && eligible && learnerId) {
    return (
      <View style={{ flex: 1 }}>
        <BackToHome />
        <KStageNative
          learnerId={learnerId}
          tutorKey={stageTutor}
          assignmentId={assignmentId}
          assignmentVersion={assignmentVersion}
          learnerName={currentUser?.firstName ?? currentUser?.name ?? undefined}
          onHome={() => setScreen("home")}
        />
      </View>
    );
  }
  return <LessonTutorStage tutorId={stageTutor} learnerExperienceV2={learnerExperienceV2} />;
}
