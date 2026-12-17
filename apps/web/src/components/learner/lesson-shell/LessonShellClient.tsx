"use client";

import { LessonPausedScreen } from "./LessonPausedScreen";

import { LearnerStageFrame } from "../stage/LearnerStageFrame";
import { PreservedActivity } from "../stage/PreservedActivity";
import { StageAction } from "../stage/StageAction";
import { StagePhaseTrack } from "../stage/StagePhaseTrack";
import * as learnerStageApi from "@/lib/api/learner-stage";
import { learnerExperienceV2Capabilities } from "@/lib/lesson-shell/v2Experience";

/**
 * LessonShellClient, the learner-facing Adaptive Lesson Shell (design
 * handoff specs/01/03/04). One shell, 14 tutor skins: identity arrives as
 * `TutorShellIdentity` tokens, structure never changes. All pedagogy comes
 * from the server via useLessonSession; this component only renders the
 * view and calls its actions.
 */
import { PracticeCoach } from "../PracticeCoach";
import * as React from "react";
import { GoalCard } from "./GoalCard";
import { LearnerNextStep } from "./LearnerNextStep";
import { LessonPhaseStrip } from "./LessonPhaseStrip";
import { registerForGrade, resolveLearnerOutcome } from "@/lib/lesson-shell/learnerOutcome";
import { ContractSidecar, contractSidecarEnabled } from "./ContractSidecar";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { LiteracyLanguageLessonNote } from "@/components/i18n/LiteracyLanguageNote";
import { readsAnotherLanguage, showsLiteracyLanguageInLesson } from "@/lib/literacy/literacy-language";
import { X } from "lucide-react";
import { StudioLearnerAccess } from "../studio/StudioLearnerAccess";
import { isRenderableTeachingSegment, type ResponseMethod } from "@aivo/lesson-shell/client";
import {
  AacQuickBar,
  AnnounceOnce,
  DEFAULT_REGULATION_SUPPORT_LABELS,
  findNextDistinctStage,
  LessonRegulationSupports,
  normalizeLessonStage,
  StateBanner,
  type RegulationSupportLabels,
  type RegulationSupportSource,
  type SessionChipState,
} from "@aivo/learner-ui";
import { registerFallbackForContentBand } from "@aivo/learner-ui/presentation";
import { cn } from "@/lib/cn";
import { describeResponse } from "@/lib/tutor-stage/beatAdapter";
import { useSpeech } from "@/lib/useSpeech";
import { VoiceUnavailableNotice } from "./VoiceUnavailableNotice";
import { speechTargetOf } from "@/lib/speech-target";
import { STAGE_MOTION } from "@aivo/brand";
import { useLearnerAccessibilityProfile, useLearnerReadingPrefs } from "@/hooks/useLearnerReadingPrefs";
import { readingPrefCssVars, readingSurfaceStyle } from "@/lib/a11y/accessibility-profile";
import {
  deriveWebSensoryCssVars,
  triggerWebHaptic,
  useCalmDimEverything,
  useLearnerRenderSettings,
} from "@/lib/a11y/low-stimulation";
import {
  lessonShellPresentation,
  type LearnerPresentationMode,
} from "@/components/home/contract";
import { useLearnerPresentation } from "@/hooks/useLearnerPresentation";
import { effectiveReadiness, getTutorReadiness } from "@/lib/api/tutor-readiness";
import { useLessonSession } from "@/lib/lesson-shell/useLessonSession";
import { prepareResolverErrorAction } from "@/lib/lesson-shell/useLessonSession";
import type { TodayStageTarget } from "@/lib/lesson-shell/today-launch";
import { stepReadAloud } from "@/lib/lesson-shell/read-aloud";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import { sendLessonShellEventDurable } from "@/lib/api/lesson-shell";
import { getLearnerInterests, usableInterestTheme } from "@/lib/api/learner-interests";
import { useStageSound } from "@/lib/lesson-shell/useStageSound";
import { guardDecision } from "@/lib/focus/guard";
import { useLearnerFocusSession } from "@/lib/focus/useLearnerFocusSession";
import { useBrowserFocusSession } from "@/lib/focus/useBrowserFocusSession";
import { useMediaFlag } from "@/hooks/useMediaFlag";
import { GuardInterceptCard } from "@/components/learner/focus/GuardInterceptCard";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";
import { ErrorState } from "@/components/states/ErrorState";
import { Loading } from "@/components/states/Loading";
import { AgentSayBubble, AgentStatusLine } from "./AgentStatusLine";
import { BreakOfferDialog } from "./BreakOfferDialog";
import { AttemptSyncDiagnostic, AttemptSyncStatus } from "./AttemptSyncStatus";
import { isAttemptKeyRefusal, isAttemptUnsynced, type SceneFailureOwnership } from "@/lib/lesson-shell/attemptSync";
import { BreakOverlay } from "./BreakOverlay";
import { ChatDrawer } from "./ChatDrawer";
import { DiscoveryHoldScreen } from "@/components/learner/DiscoveryHoldScreen";
import { EndEarlyDialog } from "./EndEarlyDialog";
import { CompleteOverlay } from "./CompleteOverlay";
import { CompletionCeremony } from "../stage/MasteryCeremony";
import { DomainSurfaceSlot } from "./DomainSurfaceSlot";
import { FeedbackBanner } from "./FeedbackBanner";
import { HintPanel } from "./HintPanel";
import { LessonHeader } from "./LessonHeader";
import { AssignmentProgress } from "./AssignmentProgress";
import { DomainTaskPanel } from "./domain";
import { isTaskSupportSchema, readAloudPermitted } from "@/lib/comprehension-language/contract";
import { AssignmentChangedBanner } from "./AssignmentChangedBanner";
import { LessonRoadmap } from "./LessonRoadmap";
import { LessonStateScreen } from "./LessonStateScreen";
import { PreSymbolicLesson } from "./PreSymbolicLesson";
import { StepActivity } from "./StepActivity";
import { LearningStudioHost, isUnifiedLearningStudioEnabled } from "../studio/LearningStudioHost";
import { LearnerStageWorkspace } from "../stage/LearnerStageWorkspace";
import { StepVisualView } from "./StepVisualView";
import { WorkedModelView } from "./WorkedModelView";
import { compatibleRepresentationMethods, ResponseMethodSwitcher } from "./ResponseMethodSwitcher";
import { ScratchpadOverlay } from "./ScratchpadOverlay";
import { StageScratchpad } from "../stage/DeferredScratchpad";
import { SupportTray } from "./SupportTray";
import { IdleCheckInPrompt } from "./IdleCheckInPrompt";
import { TalkBar } from "./TalkBar";
import { RepresentationControls } from "./RepresentationControls";
import {
  LearnerAccessInputProvider,
  useLearnerAccessTarget,
} from "@/components/learner/access/LearnerAccessInputProvider";
import { CoLearningLearnerPanel } from "@/components/learning-experience/CoLearningLearnerPanel";
import { ClassroomLearnerBanner } from "@/components/learning-experience/ClassroomExperience";
import { TutorPromptBubble } from "./TutorPromptBubble";
import { WhyLessonPanel } from "./WhyLessonPanel";
import { goalObjectiveRole } from "./WhyLessonChip";
import { WhyThisChip } from "./WhyThisChip";
import { FOCUS_RING, highContrastIdentity, PRIMARY_CTA_STYLE, ringStyle, stepPromptText, stepVisualsFirst, tutorInk, tutorOrFallback } from "./identity";
import { ExplainerCard } from "./explainer/ExplainerCard";
import { ExpandedExplanation } from "./explainer/ExpandedExplanation";
import { AccessBarrierNotice, RequiredSupportsStrip } from "./RequiredSupportsStrip";
import {
  LESSON_IDS,
  deriveLessonShellUiState,
  lessonStarted,
  stepCounterAllowed,
  type LessonSessionSnapshot,
  type LessonShellUiState,
} from "@aivo/ui-state-contracts";

/**
 * The learner's language, named in that language ("español", not "es"). Falls
 * back to the raw tag rather than inventing a name when the runtime has no
 * display names for it.
 */
export function languageName(locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: "language" }).of(locale) ?? locale;
  } catch {
    return locale;
  }
}

/** Retry-safe id for the one durable event this component sends directly. */
function newClientEventId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `evt-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
  }
}

/**
 * Closed modality vocabulary → learner display-name key under
 * `learner.lesson.agent.*` (for the applied switch_modality SR line).
 * Kinesthetic is in the closed vocabulary but the structural engine never
 * offers it (no authored template carries a manipulative variant), so its
 * name can only ever render if that engine rule changes.
 */
const MODALITY_NAME_KEYS = {
  visual: "modalityVisual",
  auditory: "modalityAuditory",
  kinesthetic: "modalityKinesthetic",
  reading: "modalityReading",
} as const;

/**
 * Semantic state contract (design/e2e-state-contracts doc 02/09): one constant
 * container (`lesson-shell-root` + data-state) and exactly ONE mounted state
 * view (`lesson-root-<state>`) per render, whatever branch produced it. Both
 * wrappers are `display: contents`, so the DOM gains the hooks without any
 * layout change; the ids are invisible semantic anchors, never copy.
 */
function ShellStateRoot({
  uiState,
  children,
  access,
  inputMethod,
  dwellMs,
}: {
  uiState: LessonShellUiState;
  children: React.ReactNode;
  access: Omit<React.ComponentProps<typeof StudioLearnerAccess>, "children">;
  inputMethod?: import("@aivo/aac-bridge").AACInputMethod;
  dwellMs?: number;
}) {
  const pointerOrSwitch =
    inputMethod === "eye_gaze" ||
    inputMethod === "head_pointer" ||
    inputMethod === "switch_1" ||
    inputMethod === "switch_2";
  return (
    <div data-testid={LESSON_IDS.root} data-state={uiState} className="contents">
      {/* The surface's single write-only live region (doc 06). */}
      <div id="lesson-live" data-testid={LESSON_IDS.live} role="status" aria-live="polite" className="sr-only" />
      <div data-testid={`lesson-root-${uiState}`} className="contents">
        <LearnerAccessInputProvider
          learnerId={access.learnerId}
          inputMethodOverride={pointerOrSwitch ? inputMethod : undefined}
          dwellMsOverride={dwellMs}
          scanDelayMsOverride={access.delay}
          enabledOverride={pointerOrSwitch ? true : undefined}
        >
          <StudioLearnerAccess {...access}>{children}</StudioLearnerAccess>
        </LearnerAccessInputProvider>
      </div>
    </div>
  );
}

export interface LessonShellClientProps {
  useSession?: typeof useLessonSession;
  StageFrame?: React.ComponentType<React.ComponentProps<typeof LearnerStageFrame> & { authority: ReturnType<typeof useLessonSession> }>;
  learnerStageV1?: boolean;
  unifiedStudioEnabled?: boolean;
  learnerId: string;
  scoringActor?: { actorId: string; actorRole?: string; tenantId: string };
  tutorSlug: string;
  mode?: "lesson" | "homework";
  /**
   * ADR-003 §1, the renderer's one switch for speak steps: real microphone
   * capture only when the org enabled `stageRealSpeechCapture` (consent flow
   * TBD). Off (default) renders the simulated recording; the tap-to-continue
   * fallback is permanent either way.
   */
  realSpeechCapture?: boolean;
  /**
   * Syllabus-sync S1 (whyLessonPanel flag): render the full server-assembled
   * "Same goal, different path" panel. Off → legacy WhyLessonChip verbatim.
   */
  whyLessonPanel?: boolean;
  /** Syllabus-sync WS11: launch this parent-approved holiday-plan item. */
  holidayPlanItemId?: string;
  /** D05 assigned / homework entry — server-validated. */
  entrySource?: "teacher_assigned" | "homework_upload";
  assignmentId?: string;
  assignmentVersion?: number;
  /** FX04: an open topic from "What do you want to learn?" — practice, never toward grade. */
  openTopic?: string;
  /** FX04: the intake's resolved graph skill (server re-validates). */
  graphSkillId?: string;
  /** Launcher deep link (`?resume=`): resume exactly this session; the server validates it. */
  resumeSessionId?: string;
  todayTarget?: TodayStageTarget | null;
  intakeId?: string;
  /**
   * D01 §1: mount the infrastructure diagnostic (session / attempt /
   * receipt / outbox identifiers). The SERVER page decides this from the
   * viewer's role (`canSeeInfrastructureDiagnostics`: SUPPORT /
   * PLATFORM_ADMIN only); a learner or family session never gets it.
   */
  infrastructureDiagnostics?: boolean;
  classroomLiveSessions?: boolean;
  /** D7-B1: server-resolved tenant eligibility for Learner Experience V2 (default false, fail-closed). */
  learnerExperienceV2?: boolean;
}

export function LessonShellClient({
  learnerId,
  unifiedStudioEnabled,
  scoringActor,
  tutorSlug,
  mode = "lesson",
  realSpeechCapture = false,
  whyLessonPanel = false,
  holidayPlanItemId,
  entrySource,
  assignmentId,
  assignmentVersion,
  openTopic,
  graphSkillId,
  resumeSessionId,
  todayTarget,
  intakeId,
  infrastructureDiagnostics = false,
  classroomLiveSessions = false,
  learnerStageV1 = false,
  learnerExperienceV2 = false,
  useSession = useLessonSession,
  StageFrame = LearnerStageFrame,
}: LessonShellClientProps) {
  const [stageEnabled, setStageEnabled] = React.useState(learnerStageV1);
  const [experienceV2Enabled, setExperienceV2Enabled] = React.useState(learnerExperienceV2);
  React.useEffect(() => {
    setStageEnabled(learnerStageV1);
  }, [learnerStageV1]);
  React.useEffect(() => {
    setExperienceV2Enabled(learnerExperienceV2);
  }, [learnerExperienceV2]);
  React.useEffect(() => {
    let live = true;
    const refresh = () => {
      let loader: Promise<{ learnerStageV1: boolean; learnerExperienceV2: boolean }>;
      try {
        if (
          Object.prototype.hasOwnProperty.call(learnerStageApi, "getLearnerStageConfig") &&
          typeof learnerStageApi.getLearnerStageConfig === "function"
        ) {
          loader = learnerStageApi.getLearnerStageConfig();
        } else {
          loader = learnerStageApi.getLearnerStageEnabled().then((enabled) => ({
            learnerStageV1: enabled,
            learnerExperienceV2: false,
          }));
        }
      } catch {
        loader = learnerStageApi.getLearnerStageEnabled().then((enabled) => ({
          learnerStageV1: enabled,
          learnerExperienceV2: false,
        }));
      }
      void loader.then((cfg) => {
        if (!live) return;
        setStageEnabled(cfg.learnerStageV1);
        setExperienceV2Enabled(cfg.learnerExperienceV2);
      });
    };
    const timer = window.setInterval(refresh, 30_000);
    return () => { live = false; window.clearInterval(timer); };
  }, []);
  const t = useTranslations("learner.lesson");
  const tFrame = useTranslations("learnerStage");
  const locale = useLocale();
  const tTeachingRuntime = useTranslations("teachingRuntime");
  const tStage = useTranslations("learner.stage");
  const td03 = useTranslations("redteamD03");
  const te = useTranslations("redteamD03Engagement");
  const router = useRouter();
  const { renderSettings, accessSupport, checkWhenUnresponsive: profileCheckWhenUnresponsive } =
    useLearnerRenderSettings(learnerId);
  const [idleCheckInOpen, setIdleCheckInOpen] = React.useState(false);
  const handleIdleTrigger = React.useCallback(() => {
    setIdleCheckInOpen(true);
  }, []);
  const speech = useSpeech({ rate: accessSupport.readAloudRate });
  const cancelSpeech = speech.cancel;
  const modelSpeechStartedRef = React.useRef(false);
  const stopModelSpeech = React.useCallback(() => {
    if (!modelSpeechStartedRef.current) return;
    modelSpeechStartedRef.current = false;
    cancelSpeech();
  }, [cancelSpeech]);
  // captureConsent mirrors the mic switch (ADR-003 §1: org flag ∧ recorded
  // consent), the agent applier refuses capture-type surfaces without it.
  // FX04 readiness marker is not a durable preparation-job record; keep the no-lesson gate honest.
  const [tutorPreparing, setTutorPreparing] = React.useState(false);
  React.useEffect(() => {
    let live = true;
    void getTutorReadiness(learnerId).then(({ rows }) => {
      const row = rows.find((item) => item.tutorSlug === tutorSlug);
      if (live) setTutorPreparing(!!row?.readinessV2?.preparation && effectiveReadiness(row) === "preparing");
    });
    return () => { live = false; };
  }, [tutorSlug, learnerId]);
  const v2Capabilities = React.useMemo(
    () => learnerExperienceV2Capabilities(experienceV2Enabled, mode),
    [experienceV2Enabled, mode],
  );
  const view = useSession({ learnerId, tutorSlug, mode, speak: speech.speak, captureConsent: realSpeechCapture, presentationEnabled: stageEnabled, clientCapabilities: v2Capabilities, holidayPlanItemId, entrySource, assignmentId, assignmentVersion, intakeId, objectiveGraphSkillId: graphSkillId, openTopic, resumeSessionId, todayTarget, engagementAccountId: scoringActor?.actorId, engagementTenantId: scoringActor?.tenantId, onIdle: handleIdleTrigger });
  const engagementStatusKey = {
    idle: null,
    queued: "savedWillSync",
    offline: "savedWillSync",
    sending: "syncing",
    confirmed: "synced",
    unavailable: "unavailable",
    failed: "failed",
  }[view.engagement.snapshot.status];
  React.useEffect(
    () => () => stopModelSpeech(),
    [stopModelSpeech, learnerId, tutorSlug, view.sessionId, view.step?.id],
  );

  // AAC input (WS5): the learner's canonical accessibility prefs
  // (@aivo/accessibility-contract, persisted in assessment-svc) decide whether
  // the shell mounts the aac-bridge scanner. Switch scanning is the
  // software-only method the web shell can drive end-to-end (1-switch
  // auto-scan, 2-switch step-scan); other methods keep the plain tap targets.
  const a11yProfile = useLearnerAccessibilityProfile(learnerId);
  const { dimmed: calmDimmed } = useCalmDimEverything(learnerId);
  // Reading accommodations (dyslexia-friendly face/size/spacing, tint) stamp
  // the shell root as --learner-* CSS vars, the canonical engine the IEP
  // console already uses, now live in the lesson itself (W2 §5.2).
  const readingVars = useLearnerReadingPrefs(learnerId);
  // Brain-driven render flags arrive with the prepared session; the shell
  // honors them alongside the canonical accessibility prefs (design §5:
  // flags consumed by every surface, either source alone is sufficient).
  const rpFlags = view.renderProfile;
  const serverDyslexiaFont = Boolean((rpFlags as { dyslexiaFont?: boolean } | null)?.dyslexiaFont);
  const effectiveReadingVars = React.useMemo(() => {
    if (!serverDyslexiaFont || readingVars["--learner-font-family"]) return readingVars;
    return {
      ...readingPrefCssVars({
        largeText: Boolean(a11yProfile?.largeText || rpFlags?.largeText),
        dyslexiaFriendlyFont: true,
      }),
      ...readingVars,
    };
  }, [serverDyslexiaFont, readingVars, a11yProfile?.largeText, rpFlags?.largeText]);
  const rpExtras = rpFlags as {
    reducedAudio?: boolean;
    hapticsEnabled?: boolean;
    extraHints?: boolean;
    photosensitive?: boolean;
    confirmBeforeSubmit?: boolean;
    checkWhenUnresponsive?: boolean;
    healthSafety?: { checkWhenUnresponsive?: boolean };
  } | null;
  const aacMethod = a11yProfile?.aacInputMethod ?? (rpFlags?.switchScan ? "switch_1" : "touch");
  // Choosing "Switch access" in the response-method sheet arms the scanner for
  // this session even when no adult set it up: adding a way to answer is
  // always the learner's call (D1), and the profile stays untouched.
  const aacScanEnabled =
    (!!a11yProfile?.aacEnabled && (aacMethod === "switch_1" || aacMethod === "switch_2")) ||
    !!rpFlags?.switchScan ||
    view.responseMethod === "switch";
  const effectiveConfirmBeforeSubmit = Boolean(
    accessSupport.confirmBeforeSubmit || rpExtras?.confirmBeforeSubmit,
  );
  const effectiveDwellMs =
    aacMethod === "eye_gaze" || aacMethod === "head_pointer" || view.responseMethod === "look"
      ? accessSupport.dwellMs
      : 0;
  const effectiveCheckWhenUnresponsive = Boolean(
    profileCheckWhenUnresponsive ||
      rpExtras?.checkWhenUnresponsive ||
      rpExtras?.healthSafety?.checkWhenUnresponsive,
  );
  const photosensitive = Boolean(accessSupport.photosensitive || rpExtras?.photosensitive);
  const reducedMotion = !!a11yProfile?.reducedMotion || !!rpFlags?.reducedMotion || photosensitive;
  const lowStimulation =
    !!rpFlags?.lowStimulation || renderSettings.lowStimulation || calmDimmed || photosensitive;
  const hapticsEnabled =
    Boolean(a11yProfile?.hapticsEnabled || renderSettings.hapticsEnabled || rpExtras?.hapticsEnabled) &&
    !photosensitive;
  const extraHints = Boolean(
    a11yProfile?.extraHints || renderSettings.extraHints || rpExtras?.extraHints,
  );
  const reducedAudio =
    !!a11yProfile?.calmAudioCues ||
    !!a11yProfile?.quietCelebration ||
    !!(a11yProfile as { reducedAudio?: boolean } | null)?.reducedAudio ||
    !!rpExtras?.reducedAudio;
  const quietByDefault = reducedAudio || lowStimulation;

  const tutor = highContrastIdentity(tutorOrFallback(view.tutor, tutorSlug), !!rpFlags?.highContrast);
  const [exiting, setExiting] = React.useState(false);
  // W2 §8 session state for the header chip + banner. "saved" is the resting
  // truth (the event log persists durably); a REAL resume (keep-going on the
  // resume offer) shows the resumed chip/banner until the learner advances.
  const [resumedFlash, setResumedFlash] = React.useState(false);
  const resumeStepRef = React.useRef<number | null>(null);
  React.useEffect(() => {
    if (resumedFlash && resumeStepRef.current !== null && view.stepIndex !== resumeStepRef.current) {
      setResumedFlash(false);
      resumeStepRef.current = null;
    }
  }, [resumedFlash, view.stepIndex]);
  // RT D1 sync chip: "saved" (the resting truth) is claimed only over an
  // EMPTY durable outbox; queued work while online renders the honest
  // "Saved · syncing" treatment (SessionChip's amber "saving" triplet with
  // its own label) and never blocks the learner or fakes "synced".
  // D01 §1 (fix 6, verify-5 F2): an answer attempt the server has not
  // confirmed yet — awaiting the network, a retryable loss, or its resend on
  // the wire — is unsynced work too, so the chip reads "Saved · syncing"
  // beside the attempt card rather than a plain "✓ Saved" (the durable
  // event log IS saved; the attempt is not synced). A refusal is not
  // "syncing": the card's own alert carries it.
  const attemptUnsynced = isAttemptUnsynced(view.attemptSync);
  const sessionState: SessionChipState = !view.online
    ? "offline"
    : view.status === "saving"
      ? "saving"
      : view.status === "complete"
        ? "complete"
        : resumedFlash
          ? "resumed"
          : view.syncState === "syncing" || attemptUnsynced
            ? "saving"
            : "saved";
  const sessionChipLabel =
    sessionState === "saving" && view.status !== "saving" ? t("session.syncing") : undefined;
  const [chatPrefill, setChatPrefill] = React.useState<string | null>(null);

  // AIVO Focus (board 1i): the SERVER's view of an active protected session
  // for this learner. Absent data renders the shell exactly as before,
  // the chip and the guard only appear while a session is genuinely active,
  // and exit works again the moment policy releases the session.
  const focusSession = useLearnerFocusSession(learnerId);
  // THIS browser's own Focus session (audit F10): the shell owns its
  // lifecycle — start on a live lesson session, terminal on complete/exit.
  // The guard binds to it (locally first, then via the published store);
  // a linked native device's session can no longer block or badge this tab.
  const browserFocus = useBrowserFocusSession({
    learnerId,
    sessionType: mode === "homework" ? "homework" : "tutor_lesson",
    sessionRef: view.sessionId ?? null,
    active: Boolean(view.sessionId),
  });
  /**
   * The blocked-navigation card is not a free-standing boolean: it belongs to
   * the activity whose Focus session blocked the exit. What is remembered is
   * WHICH activity was intercepted; whether the card shows is re-derived from
   * the canonical guard decision for the session the shell holds NOW. So a
   * session that becomes legitimately unprotected — an adult release the tab
   * has reconciled, or a passed deadline — takes its own dialog, backdrop,
   * focus trap, inert background and scroll lock down through the normal
   * overlay lifecycle, and a new lesson can never inherit the previous one's
   * open card. Release removes the restriction only: the learner's next
   * explicit exit still performs the ordinary save-and-exit.
   */
  const [interceptedActivity, setInterceptedActivity] = React.useState<string | null>(null);
  // THIS browser's authoritative snapshot first, the published learner view
  // only when this tab has no session of its own (F10): a stale fallback may
  // never override a settled browser session.
  const guardBlocks = guardDecision(browserFocus.snapshot ?? focusSession).block;
  const guardMode = browserFocus.session?.lockMode ?? "save_and_exit";
  // Identity of the thing being guarded: the lesson session plus the browser
  // Focus session bound to it. A reload that mints a new session changes it.
  const guardedActivity = `${view.sessionId ?? ""}:${browserFocus.session?.id ?? ""}`;
  const guardOpen = guardBlocks && interceptedActivity === guardedActivity;
  // A flag left behind by a previous activity is dropped rather than kept
  // around where a later render could match it again.
  React.useEffect(() => {
    setInterceptedActivity((current) => (current === null || current === guardedActivity ? current : null));
  }, [guardedActivity]);

  // D0 presentation contract: the shared LearnerPresentationResolution drives
  // the shell's composition, prompt length, stage UI and support-tray
  // representation. A failed or pending profile read resolves to safe_unknown
  // (every support on, low density), never to the least-supported level.
  const presentationHandle = useLearnerPresentation(learnerId);
  const sensoryVars = React.useMemo(
    () =>
      deriveWebSensoryCssVars({
        functioningLevel: presentationHandle.resolution.mode,
        lowStimulation,
        reducedMotion,
        photosensitive,
      }),
    [presentationHandle.resolution.mode, lowStimulation, reducedMotion, photosensitive],
  );
  const outcomeProfile = presentationHandle.learner;
  const outcomeRegister = registerForGrade(outcomeProfile?.status === "success" && outcomeProfile.data?.id === learnerId ? outcomeProfile.data.gradeBand : null);
  // teaching-segment/v1 realization: the learner's usable profile interest,
  // read only on a KNOWN presentation (as on discovery) and fail-closed to
  // plain. A preference for the picture, never evidence or diagnosis.
  const interestsAllowed = presentationHandle.resolution.state === "known";
  const [teachingInterest, setTeachingInterest] = React.useState<string | null>(null);
  // Stage-level learner theme choice: undefined = profile interest, null = plain, string = chosen interest.
  const [stageInterestOverride, setStageInterestOverride] = React.useState<string | null | undefined>(undefined);
  const [stageInterestOpen, setStageInterestOpen] = React.useState(false);
  const effectiveTeachingInterest =
    stageInterestOverride === undefined ? teachingInterest : stageInterestOverride;
  const serverRealizedTeaching = Boolean(view.lesson?.teaching?.realization);
  React.useEffect(() => {
    if (!interestsAllowed || view.status !== "inStep" || serverRealizedTeaching) {
      setTeachingInterest(null);
      return;
    }
    let live = true;
    void getLearnerInterests().then((res) => {
      if (live) setTeachingInterest(usableInterestTheme(res.status === "success" ? res.data : undefined)?.slug ?? null);
    }).catch(() => {});
    return () => {
      live = false;
    };
  }, [interestsAllowed, learnerId, serverRealizedTeaching, view.status]);
  const wideSupport = useMediaFlag("(min-width: 1024px)", true);
  const livePresentation = presentationHandle.shellPresentation({
    sideNavCapable: wideSupport,
    narrow: !wideSupport,
  });
  // Presentation never swaps mid-task: once a step is active, the mode is
  // latched for the rest of the session. Layout options (narrow/wide) stay
  // live; recovery from safe_unknown applies on the next session.
  const latchedMode = React.useRef<LearnerPresentationMode | null>(null);
  if (view.status === "inStep" && latchedMode.current === null) {
    latchedMode.current = livePresentation.mode;
  }
  const shellPresentation =
    latchedMode.current !== null && latchedMode.current !== livePresentation.mode
      ? lessonShellPresentation(latchedMode.current, presentationHandle.ageBand, {
          sideNavCapable: wideSupport,
          narrow: !wideSupport,
        })
      : livePresentation;
  const [supportOpen, setSupportOpen] = React.useState(false);
  const [scratchOpen, setScratchOpen] = React.useState(false);
  // D1: the response-method sheet opens IN PLACE from the tray. The old
  // "AAC & input" row pushed the learner to /learner/settings, which ended
  // the lesson to change how they answer it.
  const [methodOpen, setMethodOpen] = React.useState(false);
  /**
   * Methods an adult configured in the canonical accessibility profile. They
   * are never hidden or disabled in the switcher: the learner can always add
   * or switch for this session. The list exists so that MAKING that change
   * permanent routes to the adult workflow instead of quietly rewriting a
   * support someone else put in place.
   */
  const adultRequiredMethods = React.useMemo<ResponseMethod[]>(() => {
    const required: ResponseMethod[] = [];
    if (a11yProfile?.aacEnabled) required.push("aac");
    if (a11yProfile?.aacInputMethod === "switch_1" || a11yProfile?.aacInputMethod === "switch_2") {
      required.push("switch");
    }
    return required;
  }, [a11yProfile?.aacEnabled, a11yProfile?.aacInputMethod]);

  // ---- sound cues (SPECS §4), optional by contract; quiet by default when reducedAudio || lowStimulation
  const sound = useStageSound({ defaultMuted: quietByDefault });
  const prevPhaseRef = React.useRef(view.phase);
  React.useEffect(() => {
    if (view.phase === prevPhaseRef.current) return;
    prevPhaseRef.current = view.phase;
    if (view.phase === "right" || view.phase === "accepted") {
      sound.cue("snap");
      triggerWebHaptic(hapticsEnabled, { reducedMotion, photosensitive, durationMs: 25 });
    } else if (view.phase === "wrong") {
      sound.cue("soft");
    } else if (view.phase === "support") {
      sound.cue("chime");
    }
  }, [sound, view.phase, hapticsEnabled, reducedMotion, photosensitive]);
  const winPlayedRef = React.useRef(false);
  React.useEffect(() => {
    if (view.status === "complete" && !winPlayedRef.current) {
      winPlayedRef.current = true;
      sound.cue("win");
    }
  }, [sound, view.status]);

  // Verified completion settles THIS browser's focus session (F10). Once per
  // lesson: the settle is idempotent server-side, this just avoids re-posts.
  const completeBrowserFocus = browserFocus.complete;
  const focusCompletedRef = React.useRef(false);
  React.useEffect(() => {
    if (view.status === "complete" && !focusCompletedRef.current) {
      focusCompletedRef.current = true;
      void completeBrowserFocus();
    }
  }, [view.status, completeBrowserFocus]);

  // ---- read-aloud word sweep (320 ms/word + tick, SPECS §3–4)
  const [readingWord, setReadingWord] = React.useState(-1);
  const sweepRef = React.useRef<ReturnType<typeof setInterval> | null>(null);
  const stopSweep = React.useCallback(() => {
    if (sweepRef.current) clearInterval(sweepRef.current);
    sweepRef.current = null;
    setReadingWord(-1);
  }, []);
  const startSweep = React.useCallback(
    (wordCount: number) => {
      stopSweep();
      if (wordCount <= 0) return;
      let i = -1;
      sweepRef.current = setInterval(() => {
        i += 1;
        if (i >= wordCount) {
          stopSweep();
          return;
        }
        setReadingWord(i);
        sound.cue("tick");
      }, STAGE_MOTION.readAloudWordMs);
    },
    [sound, stopSweep],
  );
  React.useEffect(() => stopSweep, [stopSweep]);
  // New step → any running sweep is stale.
  const stepIdForSweep = view.step?.id;
  React.useEffect(() => {
    stopSweep();
  }, [stepIdForSweep, stopSweep]);

  // Save the partial session, then leave. Resume is offered within 7 days.
  // While a protected Focus session is active, the exit paths (header back +
  // break overlay "End & save") show the supportive guard card instead,
  // completion and session end release normally, and the guard drops the
  // moment the server session ends or its deadline passes.
  const performExit = React.useCallback(async () => {
    if (exiting) return;
    setExiting(true);
    try {
      const result = await view.exitAndSave();
      if (result.state !== "confirmed") {
        setInterceptedActivity(null);
        return;
      }
      // Exit-and-save settles the browser focus session as released; the
      // saved work is the lesson session's, already persisted above.
      await browserFocus.exit();
      router.push("/learner/stages");
    } finally {
      setExiting(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exiting, browserFocus.exit, router, view.exitAndSave]);

  const handleExit = React.useCallback(async () => {
    // The guard reads THIS browser's session — the local handle first (it is
    // fresher than the 60s poll), the published store as fallback (F10).
    if (guardBlocks) {
      setInterceptedActivity(guardedActivity);
      return;
    }
    await performExit();
  }, [guardBlocks, guardedActivity, performExit]);

  /**
   * "Get help now" (board 2a/3g). Never gated: it does NOT run the focus
   * guard, it does not ask why, and it does not wait on the network. The
   * shell event goes through the DURABLE outbox so an offline tap is still a
   * real, recorded request that flushes on reconnect, and the learner is put
   * on the regulation surface that owns Get-my-adult. Nothing here claims a
   * grown-up was reached: only the notify response can say that, and it says
   * it there.
   */
  const handleEmergencyAssist = React.useCallback(() => {
    setSupportOpen(false);
    trackLearnerEvent("emergency_assist_used", { state: view.online ? "online" : "offline" });
    if (view.sessionId) {
      void sendLessonShellEventDurable(view.sessionId, {
        eventType: "emergency_assist_used",
        clientEventId: newClientEventId(),
      }).catch(() => {});
    }
    router.push("/learner/calm");
  }, [router, view.online, view.sessionId]);

  // Voice-unavailable is reported once per session, however many speak steps.
  const voiceFallbackSentRef = React.useRef(false);
  const { voiceFallback } = view;
  const handleVoiceUnsupported = React.useCallback(() => {
    if (voiceFallbackSentRef.current) return;
    voiceFallbackSentRef.current = true;
    voiceFallback();
  }, [voiceFallback]);

  const openChatWith = (message: string | null) => {
    setChatPrefill(message);
    view.openChat(true);
  };

  // Offline continuity (design §3): offline is NOT a gate. The banner sits on
  // top of the shell while navigator.onLine is false; the saved lesson keeps
  // playing and telemetry queues durably (flushed on reconnect by the hook).
  const offlineBanner = !view.online ? (
    // Doc 02 "reconnecting": a strip over the live step, never a screen swap —
    // the id marks the transport-loss banner the state contract asserts.
    <div className="px-4 pt-3" data-testid={LESSON_IDS.reconnectBanner}>
      <StateBanner variant="offline" icon={<LearnerUiIcon name="wifiOff" />}>
        {t("offlineBanner")}
      </StateBanner>
    </div>
  ) : null;
  const resumedBanner = view.online && resumedFlash ? (
    <div className="px-4 pt-3">
      <StateBanner variant="resumed" icon={<LearnerUiIcon name="play" />}>
        {t("session.resumedBanner")}
      </StateBanner>
    </div>
  ) : null;

  // ------------------------------------------------------- semantic state
  // ONE derivation (shared with the mobile shell via @aivo/ui-state-contracts)
  // turns the hook's status/phase/kind soup into the surface's data-state.
  const sessionSnapshot: LessonSessionSnapshot = {
    status: view.status,
    systemState:
      view.status === "systemState" && view.systemState && view.systemState !== "ready" && view.systemState !== "resume"
        ? view.systemState
        : null,
    stepKind: view.step?.kind ?? null,
    phase: view.phase,
    awaitingNext: view.awaitingNext,
    onBreak: !!view.onBreak,
    online: view.online,
    errorCode:
      view.errorCode === "prepare" || view.errorCode === "save" || view.errorCode === "answer"
        ? view.errorCode
        : null,
  };
  const uiState = deriveLessonShellUiState(sessionSnapshot);
  const access: Omit<React.ComponentProps<typeof StudioLearnerAccess>, "children"> = {
    learnerId,
    aac: !!a11yProfile?.aacEnabled || shellPresentation.showAacStrip || view.responseMethod === "aac",
    scan: aacScanEnabled ? (aacMethod === "switch_2" ? "switch_2" : "switch_1") : undefined,
    delay: a11yProfile?.aacScanDelayMs,
  };
  if (view.errorCode === "discovery_hold" || view.errorCode === "discovery_unavailable") {
    return (
      <DiscoveryHoldScreen
        learnerId={learnerId}
        temporary={view.errorCode === "discovery_unavailable"}
        onRetry={view.errorCode === "discovery_unavailable" ? () => view.start() : undefined}
      />
    );
  }
  const started = lessonStarted(sessionSnapshot);
  // Invariant W1: the "Step x of y" counter may not exist in the DOM until the
  // learner has started the lesson (welcome IS step 0 — it shows the roadmap
  // with zero fill and no numerals).
  const showStepCounter = stepCounterAllowed(started, uiState);

  // ---------------------------------------------------------------- states
  // F1: a served content version that is NOW quarantined renders the same
  // saved-work notice the stage surface uses for withdrawals — the work is
  // kept, never scored, and the replacement link replays prepare.
  if (view.contentStatus?.quarantined === true) {
    const savedWork = view.contentStatus.savedWorkPolicy === "keep_saved_work"
      ? tStage("withdrawal.keepSaved")
      : view.contentStatus.savedWorkPolicy === "resubmit_against_replacement"
        ? tStage("withdrawal.tryUpdated")
        : view.contentStatus.savedWorkPolicy === "review_required"
          ? tStage("withdrawal.teacherReview")
          : null;
    return (
      <section role="status" className="mx-auto max-w-md rounded-2xl border border-subtle bg-white p-6 text-center shadow-none">
        <h2 className="font-heading text-xl font-bold text-ink">{tStage("withdrawal.title")}</h2>
        <p className="mt-3 text-sm leading-relaxed text-muted">{tStage("withdrawal.completeBody")}</p>
        {savedWork ? <p className="mt-2  font-semibold text-muted">{savedWork}</p> : null}
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          {view.contentStatus.replacementRef != null && (
            <button type="button" onClick={() => window.location.reload()} className="rounded-input bg-primary px-4 py-2  font-bold text-white">
              {tStage("withdrawal.tryLesson")}
            </button>
          )}
          <Link href="/learner/stages" className="rounded-input border border-subtle px-4 py-2  font-bold text-primary">
            {tStage("withdrawal.back")}
          </Link>
        </div>
      </section>
    );
  }
  if (view.status === "loading") {
    return (
      <ShellStateRoot uiState={uiState} access={access}>
      <div role="status" className="mx-auto max-w-md px-6 py-16 text-center">
        <img src={lowStimulation ? "/assets/cloud-coach/quiet.svg" : presentationHandle.ageBand === "g912" ? "/assets/cloud-coach/teen.svg" : "/assets/cloud-coach/presenting.svg"} alt="" aria-hidden className="mx-auto h-20 w-auto" />
        <h2 className="mt-4 font-heading  font-bold text-ink">{t("states.loadingTitle", { tutor: tutor.name })}</h2>
        <p className="mt-1  font-bold text-muted">{t("states.loadingSub")}</p>
        <div className="mt-7 space-y-3" aria-hidden>
          <div className="skeleton h-24 !rounded-lg" />
          <div className="skeleton mx-auto h-4 w-3/4" />
          <div className="skeleton mx-auto h-4 w-1/2" />
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="skeleton h-14 !rounded-lg" />
            <div className="skeleton h-14 !rounded-lg" />
          </div>
        </div>
      </div>
      </ShellStateRoot>
    );
  }

  if (view.status === "error") {
    // Prepare failed with no connection → the designed offline gate card
    // (spec §2). This is NOT the mid-lesson state: once a lesson is on
    // stage, offline keeps the banner + the working lesson, never a gate.
    // D05: a 409 entry resolution (assignment_changed / assignment_withdrawn)
    // is an entry error, not a generic prepare failure — the banner restarts
    // on the server's currentVersion, or explains the withdrawn assignment.
    if (view.errorCode === "lesson_generation_paused") {
      const pausedResume = view.lessonGenerationPausedResume;
      return (
        <ShellStateRoot uiState={uiState} access={access}>
          <LessonPausedScreen
            resume={pausedResume}
            onResume={(sessionId) => view.start({ resumeSessionId: sessionId })}
            onRetry={() => view.start()}
            onBack={() => router.push("/learner")}
          />
        </ShellStateRoot>
      );
    }
    if (view.resumeUnavailable) {
      return (
        <ShellStateRoot uiState={uiState} access={access}>
          <div className="mx-auto max-w-md px-5 py-16 text-center" data-testid="resume-unavailable">
            <h2 className="font-heading text-xl font-extrabold text-ink">{tTeachingRuntime("resumeUnavailable.title")}</h2>
            <p className="mt-3 text-sm font-semibold leading-relaxed text-muted">
              {tTeachingRuntime(`resumeUnavailable.reason.${view.resumeUnavailable.reason}`)}
            </p>
            <button
              type="button"
              onClick={() => view.start({ startFresh: true })}
              className="mt-5 min-h-11 rounded-input bg-violet-700 px-5 py-3 font-bold text-white"
            >
              {tTeachingRuntime("resumeUnavailable.startFresh")}
            </button>
          </div>
        </ShellStateRoot>
      );
    }
    if (view.entryError) {
      return (
        <ShellStateRoot uiState={uiState} access={access}>
          <div className="mx-auto max-w-md px-4 py-16">
            <AssignmentChangedBanner
              error={view.entryError}
              tutorSlug={tutorSlug}
              assignmentId={assignmentId ?? null}
            />
            <button
              type="button"
              onClick={() => view.start()}
              className="mt-3 text-sm font-bold text-slate-600 underline"
            >
              {t("session.errorRetry")}
            </button>
          </div>
        </ShellStateRoot>
      );
    }
    if (!view.online) {
      return (
        <ShellStateRoot uiState={uiState} access={access}>
          <LessonStateScreen
            register={outcomeRegister}
            state="offline"
            tutor={view.tutor}
            tutorSlug={tutorSlug}
            learnerId={learnerId}
            context={view.stateContext}
            onRetry={() => view.start()}
          />
        </ShellStateRoot>
      );
    }
    // A lesson the server would not serve says whether asking again can help
    // and which subjects are ready instead. When it cannot help, "Try again"
    // is not offered: the same request gets the same refusal.
    const refusal = view.errorCode === "lesson_generation_unavailable" ? view.prepareRefusal : null;
    const resolverErrorAction = prepareResolverErrorAction(view.errorCode, refusal);
    if (resolverErrorAction && view.errorCode) {
      if (
        view.errorCode === "iep_goal_not_found_or_inactive" ||
        view.errorCode === "iep_goal_removed_by_amendment" ||
        view.errorCode === "no_iep_version_in_force" ||
        view.errorCode === "profile_temporarily_unavailable" ||
        view.errorCode === "support_undeliverable"
      ) {
        return (
          <ShellStateRoot uiState={uiState} access={access}>
            <LessonStateScreen
              register={outcomeRegister}
              state={
                view.errorCode === "support_undeliverable"
                  ? "support_unavailable"
                  : view.errorCode === "profile_temporarily_unavailable"
                    ? "tutor_unavailable"
                    : "empty_curriculum"
              }
              tutor={view.tutor}
              tutorSlug={tutorSlug}
              learnerId={learnerId}
              context={{ ...(view.stateContext ?? {}), reason: view.errorCode }}
              onRetry={() => view.start()}
            />
          </ShellStateRoot>
        );
      }
      return (
        <ShellStateRoot uiState={uiState} access={access}>
          <div
            className="mx-auto max-w-md px-4 py-16 text-center"
            data-testid={refusal ? "lesson-prepare-refusal" : undefined}
            data-retryable={refusal ? String(refusal.retryable) : undefined}
          >
            <p role="alert" className="font-semibold text-ink">
              {refusal && !refusal.retryable ? t("session.refusal.notReady") : t(`session.resolverError.${view.errorCode}`)}
            </p>
            {refusal && refusal.readyTutors.length > 0 ? (
              <section aria-labelledby="lesson-ready-tutors-title" className="mt-6 text-start">
                <h2 id="lesson-ready-tutors-title" className="text-sm font-bold text-muted-strong">
                  {t("session.refusal.readyTitle")}
                </h2>
                <ul className="mt-2 space-y-2" data-testid="lesson-ready-tutors">
                  {refusal.readyTutors.map((offer) => (
                    <li key={offer.tutorSlug}>
                      <Link
                        href={`/learner/stage/${encodeURIComponent(offer.tutorSlug)}`}
                        data-testid="lesson-ready-tutor"
                        data-tutor-slug={offer.tutorSlug}
                        className="block min-h-11 rounded-input border border-violet-200 bg-white px-4 py-3 font-bold text-violet-800 hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-violet-700 focus-visible:ring-offset-2"
                      >
                        {t("session.refusal.start", { subject: offer.subject })}
                        {offer.nextLessonTitle ? (
                          <span className="mt-0.5 block text-sm font-semibold text-ink-2">{offer.nextLessonTitle}</span>
                        ) : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            <button
              type="button"
              onClick={() => resolverErrorAction === "retry" ? view.start() : router.push(todayTarget ? "/learner" : "/learner/stages")}
              className="mt-4 rounded-input bg-violet-700 px-5 py-3 font-bold text-white"
            >
              {resolverErrorAction === "retry" ? t("session.resolverRetry") : t("session.errorBack")}
            </button>
          </div>
        </ShellStateRoot>
      );
    }
    return (
      <ShellStateRoot uiState={uiState} access={access}>
        <div className="mx-auto max-w-md px-4 py-16">
          <ErrorState onRetry={() => view.start()} retryTestId={LESSON_IDS.gateRetry} />
        </div>
      </ShellStateRoot>
    );
  }

  if (
    view.status === "systemState" &&
    view.systemState &&
    view.systemState !== "ready" &&
    view.systemState !== "resume" &&
    // A served lesson, never a gate card (the hook never parks it here).
    view.systemState !== "placement_deferred"
  ) {
    if (view.systemState === "missing_brain") {
      return <DiscoveryHoldScreen learnerId={learnerId} />;
    }
    return (
      <ShellStateRoot uiState={uiState} access={access}>
        <LessonStateScreen
          register={outcomeRegister}
          state={view.systemState}
          preparing={tutorPreparing}
          tutor={view.tutor}
          tutorSlug={tutorSlug}
          learnerId={learnerId}
          context={view.stateContext}
          onRetry={() => view.start()}
        />
      </ShellStateRoot>
    );
  }

  if (view.status === "resumeOffer") {
    if (!view.resume) {
      // Invariant broken (a resume offer without the saved-session facts is a
      // schema-invalid response): terminal by contract — restart is the way out.
      return (
        <ShellStateRoot uiState="error-terminal" access={access}>
          <div className="mx-auto max-w-md px-4 py-16">
            <ErrorState onRetry={() => view.start({ startFresh: true })} retryTestId={LESSON_IDS.terminalRestart} />
          </div>
        </ShellStateRoot>
      );
    }
    // The designed resume gate card (spec §2), same strings, same start
    // flows (Keep going resumes the saved session, Start fresh replaces it).
    return (
      <ShellStateRoot uiState={uiState} access={access}>
        <LessonStateScreen
          register={outcomeRegister}
          state="resume"
          tutor={view.tutor}
          tutorSlug={tutorSlug}
          learnerId={learnerId}
          context={view.stateContext}
          onRetry={() => view.start()}
          resume={{ stepIndex: view.resume.stepIndex, lessonTitle: view.resume.lessonTitle }}
          onResumeKeepGoing={() => {
            setResumedFlash(true);
            resumeStepRef.current = view.resume!.stepIndex;
            view.start({ resumeSessionId: view.resume!.sessionId });
          }}
          onResumeStartFresh={() => view.start({ startFresh: true })}
        />
      </ShellStateRoot>
    );
  }

  if (view.status === "saving") {
    return (
      <ShellStateRoot uiState={uiState} access={access}>
        <div className="grid place-items-center px-4 py-24">
          <Loading label={t("completeSaving")} />
        </div>
      </ShellStateRoot>
    );
  }

  if (view.status === "completeError") {
    // The completion write failed, be honest instead of celebrating. Offline,
    // the banner explains why; the hook retries on its own when we're back.
    return (
      <ShellStateRoot uiState={uiState} access={access}>
        {offlineBanner}
        <div className="mx-auto max-w-md px-4 py-16">
          <ErrorState
            title={t("completeErrorTitle")}
            body={t("completeErrorBody")}
            onRetry={view.retryCompletion}
            retryLabel={t("tryAgain")}
            retryTestId={LESSON_IDS.errorRetry}
          />
        </div>
      </ShellStateRoot>
    );
  }

  if (view.status === "complete") {
    if (!view.summary) {
      // A completion without its summary is a schema-invalid response —
      // terminal by contract, never an optimistic celebration.
      return (
        <ShellStateRoot uiState="error-terminal" access={access}>
          <div className="mx-auto max-w-md px-4 py-16">
            <ErrorState onRetry={() => view.start()} retryTestId={LESSON_IDS.terminalRestart} />
          </div>
        </ShellStateRoot>
      );
    }
    return (
      <ShellStateRoot uiState={uiState} access={access}>
        {stageEnabled ? <CompletionCeremony accountId={scoringActor?.actorId ?? learnerId} learnerId={learnerId} sessionId={view.sessionId ?? ""} result={view.completionResult} /> : <CompleteOverlay
          summary={view.summary}
          tutor={tutor}
          quietCelebration={lowStimulation ? true : undefined}
          syncState={view.syncState}
          rewards={view.rewards}
          probeLearnerId={(view.lessonGoal as { kind?: string } | null)?.kind === "probe" ? learnerId : null}
          sessionId={view.sessionId}
          nextStep={<LearnerNextStep
            outcome={resolveLearnerOutcome({ resume: { status: "unavailable", reason: "completed" }, lessonGoal: view.lessonGoal, register: outcomeRegister })}
            availableActions={["continue"]}
            onAction={() => router.push(`/learner/path/${encodeURIComponent(tutor.slug)}`)}
            onReadAloud={(text) => view.readAloud(text)}
          />}
        />}
      </ShellStateRoot>
    );
  }

  // ---------------------------------------------------------------- inStep
  const step = view.step;
  const lesson = view.lesson;
  const saveNotice = view.saveForReturn && view.saveForReturn.state !== "confirmed" ? td03("endEarly.saveUnconfirmed") : null;
  const responseInterpretation = view.lastAnswer?.verdict.responseInterpretation;
  const answerVerdictKey = view.lastAnswer?.attemptKey ?? null;
  const interpretationRetryKey =
    responseInterpretation?.version === "numeric-interpretation/v1" &&
    responseInterpretation.status !== "valid"
      ? answerVerdictKey
      : null;
  const hasNonJudgmentalInterpretation =
    interpretationRetryKey !== null ||
    (responseInterpretation?.version === "speech-interpretation/v1" &&
      responseInterpretation.status === "unscored");
  if (view.status !== "inStep" || !step || !lesson) {
    return (
      <ShellStateRoot uiState="error-terminal" access={access}>
        <div className="mx-auto max-w-md px-4 py-16">
          <ErrorState onRetry={() => view.start()} retryTestId={LESSON_IDS.terminalRestart} />
        </div>
      </ShellStateRoot>
    );
  }

  // W2 §3: the Pre-Symbolic profile replaces the whole shell with the
  // cause-and-effect screen (one tile + Help/Break; motion budget zero).
  if (shellPresentation.bespokePreSymbolic) {
    return (
      <ShellStateRoot uiState={uiState} access={access}>
        <PreSymbolicLesson
          tutor={tutor}
          speak={(text) => view.readAloud(text)}
          onTileEvent={(payload) => view.stageEvent("presym_cause_effect", payload)}
          onBreak={() => void view.startBreak()}
          onSaveExit={() => void handleExit()}
          onEmergencyAssist={handleEmergencyAssist}
        />
        {view.onBreak && (
          <BreakOverlay onResume={() => void view.endBreak()} onEndSave={() => void handleExit()} saving={exiting} returnPoint={{ stepNumber: view.stepIndex + 1, totalSteps: lesson.steps.length }} breakSync={view.breakSync} saveNotice={saveNotice} />
        )}
        {!view.onBreak && saveNotice && <p role="status" className="fixed bottom-4 left-4 z-[100] rounded-xl bg-white p-4 text-sm font-bold text-orange-900">{saveNotice}</p>}
        {/* Audit F11: this branch returns before the shared shell tail, so
            the guard card must render HERE too — otherwise a protected
            pre-symbolic learner's Save & exit sets guardOpen with nothing on
            screen, a dead button on exactly the profile that can least
            explain it. */}
        <GuardInterceptCard
          open={guardOpen}
          mode={guardMode}
          learnerId={learnerId}
          sessionId={view.sessionId}
          onEmergencyAssist={handleEmergencyAssist}
          onKeepGoing={() => setInterceptedActivity(null)}
          onSaveExit={performExit}
          onAskUnlock={browserFocus.requestRelease}
        />
      </ShellStateRoot>
    );
  }

  const rp = view.renderProfile;
  const largeText = !!rp?.largeText;
  const promptText = stepPromptText(step, rp);
  // Pictures lead from the accommodation flag OR an applied visual
  // re-presentation (agent switch_modality, spec §2). The swap is instant
  // by design: no crossfade needed, reduced-motion-safe by construction.
  const visualsLead = stepVisualsFirst(step, rp);
  const minutesLeft =
    !rp?.extraWaitTime && view.usage?.remainingSeconds != null && view.usage.remainingSeconds <= 900
      ? Math.max(1, Math.ceil(view.usage.remainingSeconds / 60))
      : null;
  // Registry-driven meter label (spec §2): the identity payload carries
  // meterLabel; old payloads without it keep the legacy fallbacks (homework
  // mode → homework power, Harmony → feeling stronger).
  const meterKind = tutor.meterLabel ?? (tutor.slug === "harmony" ? "feeling" : "mastery");
  const masteryLabel =
    mode === "homework" || meterKind === "homework"
      ? t("masteryHomework")
      : meterKind === "feeling"
        ? t("masteryFeeling")
        : t("mastery");
  // E2E-13: a literacy lesson is taught in English by policy (option A), not
  // as a temporary fallback. For a learner who reads AIVO, or asked for the
  // lesson, in another language, say that instead of "in English right now".
  const literacyLanguageNote = showsLiteracyLanguageInLesson({
    tutorSlug: tutor.slug,
    locale: readsAnotherLanguage(locale) ? locale : view.languageState?.requestedLocale,
  })
    ? <LiteracyLanguageLessonNote yourLanguage={languageName(locale)} />
    : null;
  // Only a real server-reported fallback produces a line. No languageState,
  // or a serve that matched what was asked for, renders nothing at all.
  const languageFallbackLine = view.languageState?.fallbackApplied && !literacyLanguageNote
    ? t("languageFallback", { language: languageName(view.languageState.requestedLocale) })
    : null;
  const revealClues = view.revealedHints.length > 0 || view.phase === "right" || view.phase === "support";
  const isSpeakStep = step.kind === "speak";
  // Stage steps carry their own prompt card, coach and feedback treatment.
  const isStageStep = step.kind === "manipulate";
  // C03: the scene renderers (Stage / band interfaces / code grid / rhythm
  // pads) own the "sent, no verdict landed" state — awaiting verification
  // with a resend of the same snapshot. The shell's answer-failure line
  // stays off for them so a learner never reads two verdicts for one tap.
  // D01 §1: the Stage owns only the OFFLINE awaiting state ("offline"); an
  // online loss on a Stage step is the sync card's alert + "Try again" like
  // every other step, and the Stage renders the verdict that resend lands
  // (`hostVerdict`). Band / code / rhythm renderers keep their own resend.
  const sceneOwnsAnswerFailure: SceneFailureOwnership =
    isStageStep && !!step.scene
      ? step.scene.bandActivity || step.scene.scienceActivity
        ? true
        : "offline"
      : (step.kind === "order" || step.kind === "pads") &&
          !!step.scene &&
          (step.scene.primitive === "code" || step.scene.answer.kind === "echo");
  // D01 §1: a DEFINITIVE refusal always renders on the sync card (with the
  // shell's exit), so a self-retrying scene renderer must not keep offering
  // its own "Send it again" into the same refusal beside it.
  const attemptUnavailable =
    view.attemptSync?.phase === "failed" && !view.attemptSync.retryable && !isAttemptKeyRefusal(view.attemptSync.code);
  // D01 §1 (fix 4): the hook has a send of this step's attempt on the wire
  // (its own reconnect resend of the work a self-retrying renderer holds
  // as unverified) — the renderer locks its own send until it lands.
  const attemptPending = view.attemptSync?.phase === "pending";
  const readAloudWithSweep = (repeat = false) => {
    const audio = stepReadAloud(step, promptText, repeat);
    if (!audio) return;
    view.readAloud(audio.text, { scope: audio.scope });
    // Learner stage v1 owns read-aloud highlighting from confirmed engine events; the timed sweep is legacy-only.
    if (!view.stagePresentation?.eligible) startSweep(promptText.split(/\s+/).filter(Boolean).length);
  };
  /**
   * "Say it again": replays THIS step, prompt first and then its read-aloud
   * script when the two differ, as one utterance so the two never talk over
   * each other. It repeats what is on screen; it never adds anything new.
   */
  const repeatStep = () => readAloudWithSweep(true);
  // The show-me rung is only honest when the step has a determinable answer.
  // Kind-based: answer keys never reach the wire (A06), and the server's
  // nextStuckSupport decides what the rung actually says.
  const canShowMe =
    ((step.kind === "mcq" || step.kind === "guided" || step.kind === "exit") && !!step.choices?.length) ||
    ((step.kind === "order" || step.kind === "pads") && !!step.items?.length);

  // teaching-program/v1: a worked model's demonstration renders inside the
  // teach panel; an item's stimulus pictures replace the legacy bars here.
  // teaching-segment/v1: a renderable teaching segment draws its own model,
  // so the step's static visual would duplicate it above the demonstration.
  // A step that carries a server worked model keeps that player only, so the
  // demonstration is never shown twice.
  const teachingModel = step.teachingModel;
  const teachingStudio = !teachingModel && step.kind === "teach" && isRenderableTeachingSegment(step.teaching);
  const visualBlock = teachingModel && !view.representations?.applied ? (
    teachingModel.mode === "stimulus" ? (
      <div className="mt-4">
        <WorkedModelView model={teachingModel} tutor={tutor} largeText={largeText} />
      </div>
    ) : null
  ) : !teachingStudio && step.visual && (!view.representations?.applied || view.representations.applied.delivery.media.visual.kind === "image") ? (
    <div className="mt-4">
      <StepVisualView
        visual={step.visual}
        tutor={tutor}
        revealClues={revealClues}
        largeText={largeText}
        onSpeak={(text) => view.readAloud(text)}
        dyslexiaDefault={!!a11yProfile?.dyslexiaFriendlyFont}
      />
    </div>
  ) : null;

  // Pre-lesson explainer (ADR 0017): mounts inside the welcome step only,
  // between the welcome content and the Start-lesson actions (design §4).
  // Descriptor absent (flag off) ⇒ slot null ⇒ the ready stage renders
  // byte-identical to a build without the feature.
  const explainerSlot =
    step.kind === "welcome" && view.explainer && view.explainerView !== "hidden" ? (
      <ExplainerCard
        explainer={view.explainer}
        view={view.explainerView}
        tutor={tutor}
        largeText={largeText}
        // OS setting ∪ approved pref; the OS signal is read inside the
        // player (matchMedia) and wins even when the pref is unset.
        reducedMotionPreferred={reducedMotion}
        captionsLocked={!!a11yProfile?.captionsAlwaysOn}
        onBegin={view.beginExplainer}
        onComplete={view.completeExplainer}
        onSkip={view.skipExplainer}
        onReplay={view.replayExplainer}
        onEvent={view.logExplainerEvent}
      />
    ) : null;
  // Prompt 2 §4: the optional longer explanation, offered on the welcome step
  // beside (never instead of) the quick explainer and never gating the start.
  const expandedSlot =
    step.kind === "welcome" && view.sessionId ? (
      <ExpandedExplanation sessionId={view.sessionId} purpose="preview" reducedMotion={reducedMotion} />
    ) : null;
  const welcomeExplainerSlot = explainerSlot || expandedSlot ? <>{explainerSlot}{expandedSlot}</> : null;
  const accessBarrierKeys = view.lastAnswer?.verdict.accessBarrier?.supportKeys ?? [];
  const rawStageState = view.stagePresentation?.state;
  // A plain computation, not a hook: this point is only reached after the
  // early returns above, so a hook here changes the hook count between the
  // loading render and the in-step render and React throws. Every branch
  // returns a reference already held in stage state, so identity is stable.
  const preservedStageDraft = (() => {
    if (view.stagePresentation?.eligible || !rawStageState || rawStageState.outcome?.advance) return null;
    if (
      rawStageState.draft &&
      rawStageState.snapshot?.ref.sessionId === view.sessionId &&
      rawStageState.snapshot?.ref.problemId === step.id
    ) {
      return rawStageState.draft;
    }
    if (
      rawStageState.originalView?.draft &&
      rawStageState.originalView.ref.sessionId === view.sessionId &&
      rawStageState.originalView.ref.problemId === step.id
    ) {
      return rawStageState.originalView.draft;
    }
    const parked = [...rawStageState.parkedDrafts]
      .reverse()
      .find((entry) => entry.ref.sessionId === view.sessionId && entry.ref.problemId === step.id);
    return parked?.draft ?? null;
  })();

  const STAGE_INTEREST_OPTIONS: ReadonlyArray<{ slug: string | null; label: string }> = [
    { slug: null, label: "Plain" },
    { slug: "trains", label: "Trains" },
    { slug: "space", label: "Space" },
    { slug: "nature", label: "Nature" },
    { slug: "sports", label: "Sports" },
    { slug: "art", label: "Art" },
  ];
  const activeStageInterestLabel =
    STAGE_INTEREST_OPTIONS.find((opt) => opt.slug === effectiveTeachingInterest)?.label ??
    (effectiveTeachingInterest ? effectiveTeachingInterest.replaceAll("_", " ") : "Plain");

  const stageInterestControl = (
    <div className="relative inline-flex flex-wrap items-center gap-1.5" data-testid="stage-interest-control">
      <button
        type="button"
        data-testid="stage-interest-toggle"
        aria-expanded={stageInterestOpen}
        onClick={() => setStageInterestOpen((open) => !open)}
        className={cn(
          "inline-flex min-h-[36px] items-center gap-1.5 rounded-input border border-subtle bg-surface px-3 py-1 text-xs font-extrabold text-ink hover:border-action",
          FOCUS_RING,
        )}
      >
        Theme: {activeStageInterestLabel} · Change interest
      </button>
      {effectiveTeachingInterest !== null && (
        <button
          type="button"
          data-testid="stage-use-plain"
          onClick={() => {
            setStageInterestOverride(null);
            setStageInterestOpen(false);
          }}
          className={cn(
            "inline-flex min-h-[36px] items-center rounded-input border border-subtle bg-white px-2.5 py-1 text-xs font-bold text-muted hover:text-ink",
            FOCUS_RING,
          )}
        >
          Use plain
        </button>
      )}
      {stageInterestOpen && (
        <div
          role="radiogroup"
          aria-label="Choose interest theme or plain view"
          data-testid="stage-interest-menu"
          className="absolute right-0 top-full z-30 mt-1.5 flex min-w-[220px] flex-wrap gap-1.5 rounded-lg border border-subtle bg-white p-2.5 shadow-card"
        >
          {STAGE_INTEREST_OPTIONS.map((opt) => {
            const selected = (effectiveTeachingInterest ?? null) === opt.slug;
            return (
              <button
                key={opt.slug ?? "plain"}
                type="button"
                role="radio"
                aria-checked={selected}
                data-testid={`stage-interest-option-${opt.slug ?? "plain"}`}
                onClick={() => {
                  setStageInterestOverride(opt.slug);
                  setStageInterestOpen(false);
                }}
                className={cn(
                  "min-h-[36px] rounded-input border px-3 text-xs font-bold",
                  selected ? "border-action bg-surface text-ink" : "border-subtle bg-white text-muted hover:text-ink",
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  const agentRefusalBanner = view.agentRefusal ? (
    <div
      role="status"
      aria-live="polite"
      data-testid="lesson-agent-refusal"
      data-refusal-code={view.agentRefusal.code}
      className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950"
    >
      <span>
        {view.agentRefusal.retryable
          ? "Your helper is taking a quick pause — your work is safe. You can keep going or refresh."
          : "Your learning plan was just updated. Your work so far is saved — head back to your tutors when you're ready."}
      </span>
      <div className="flex flex-wrap items-center gap-2">
        {view.agentRefusal.retryable ? (
          <button
            type="button"
            data-testid="lesson-agent-refusal-retry"
            onClick={() => view.start()}
            className="min-h-[36px] rounded-input bg-action px-3 py-1 text-xs font-bold text-white"
          >
            {t("tryAgain")}
          </button>
        ) : (
          <Link
            href="/learner/stages"
            data-testid="lesson-agent-refusal-back"
            className="inline-flex min-h-[36px] items-center rounded-input bg-action px-3 py-1 text-xs font-bold text-white"
          >
            Back to tutors
          </Link>
        )}
        {view.dismissAgentRefusal && (
          <button
            type="button"
            onClick={view.dismissAgentRefusal}
            className="min-h-[36px] rounded-input border border-amber-300 bg-white px-2.5 py-1 text-xs font-bold text-amber-950"
          >
            Dismiss
          </button>
        )}
      </div>
    </div>
  ) : null;

  const canvas = (
    <div data-first-lesson-learner={learnerId} data-playable-lesson={["guided", "mcq", "order", "manipulate", "ink", "move", "pads", "game", "story", "speak"].includes(step.kind) || undefined} className="rounded-lg border border-subtle bg-white px-4 py-5 shadow-md sm:px-7 sm:py-6 lg:min-h-[420px]">
      {lesson.teaching?.realization ? (
        <p className="mb-2 text-xs font-semibold text-muted" data-testid="teaching-picture-chosen">
          {tTeachingRuntime("pictureChosenForYou")}
        </p>
      ) : null}
      {view.resumeOutcome?.status === "not_resumed" ? (
        <p role="status" className="mb-2 text-xs font-semibold text-muted" data-testid="resume-not-resumed">
          {tTeachingRuntime("resumeOutcomeNotResumed")}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-input px-3 py-1 text-xs font-extrabold" style={{ background: tutor.tint, color: tutorInk(tutor) }}>
          {t(`stages.${step.stage}`)}
        </span>
        {step.brainWhy && <WhyThisChip text={step.brainWhy} />}
        {/* Curriculum transparency: reads the run's persisted provenance.
            whyLessonPanel on → full descriptor panel; off/no descriptor →
            the legacy chip renders verbatim inside WhyLessonPanel. */}
        {view.sessionId && (
          <WhyLessonPanel
            sessionId={view.sessionId}
            learnerId={learnerId}
            enabled={whyLessonPanel}
            objectiveRole={goalObjectiveRole(view.lessonGoal)}
            representations={view.representations}
          />
        )}
        {step.isCheck && step.noHintPenalty && (
          <span className="rounded-input border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-extrabold text-amber-700">
            {t("noHintPenaltyBadge")}
          </span>
        )}
        {!stageEnabled && stageInterestControl}
        {/* Invariant W1: absent from the DOM (not hidden) until START_LESSON —
            the welcome screen shows the roadmap with zero fill, no numerals. */}
        {showStepCounter && !stageEnabled && (
          <span data-testid={LESSON_IDS.stepCounter} className="ml-auto text-xs font-extrabold text-muted">
            {t("stepOf", { current: view.stepIndex + 1, total: lesson.steps.length })}
          </span>
        )}
      </div>

      {/* WS8 E — today's goal in learner words; the warm-up chip is the only
          learner-visible trace of a prerequisite bridge. Server-provided. */}
      <GoalCard
        goal={view.lessonGoal}
        tutor={tutor}
        largeText={largeText}
        curriculumSource={view.curriculumContext?.source ?? null}
      />
      <LessonPhaseStrip step={step} answer={view.lastAnswer?.verdict} lessonGoal={view.lessonGoal} register={outcomeRegister} bridgeShown />
      {view.lessonGoal?.goal && step.objectiveRole === "bridge" ? (
        <div
          data-testid="lesson-bridge-return"
          className="mt-3 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm font-semibold text-violet-950"
        >
          <p>{t("bridge.buildIdea")}</p>
          <p className="mt-1">{t("bridge.thenBack", { goal: view.lessonGoal.goal })}</p>
        </div>
      ) : null}
      {view.lessonGoal?.goal &&
      step.objectiveRole === "target" &&
      lesson.steps[view.stepIndex - 1]?.objectiveRole === "bridge" ? (
        <div
          data-testid="lesson-bridge-return"
          className="mt-3 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3  font-semibold text-violet-950"
        >
          {t("bridge.backTo", { goal: view.lessonGoal.goal })}
        </div>
      ) : null}

      {/* Applied switch_modality (spec §2): one polite SR line per applied
          re-presentation of this step, same idea, new way, named plainly.
          Keyed on step + modality so re-renders never re-announce. */}
      {step.presentation && (
        <AnnounceOnce
          message={t("agent.switchAnnounce", {
            modality: t(`agent.${MODALITY_NAME_KEYS[step.presentation.modality]}`),
          })}
          announceKey={`switch-${step.id}-${step.presentation.modality}`}
        />
      )}

      {/* visualsFirst accommodation OR applied visual re-presentation:
          pictures lead, never gated behind text. */}
      {visualsLead && visualBlock}
      {!stageEnabled && promptText && !isStageStep && (
        <div className="mt-4">
          <TutorPromptBubble
            tutor={tutor}
            text={promptText}
            stageLabel={t(`stages.${step.stage}`)}
            largeText={largeText}
            autoRead={readAloudPermitted(step) && (!!rp?.readAloudAuto || !!step.presentation?.autoReadAloud)}
            onReadAloud={readAloudPermitted(step) ? () => readAloudWithSweep() : undefined}
            readingWord={readingWord}
          />
        </div>
      )}
      {!visualsLead && visualBlock}
      <RepresentationControls state={view.representations ?? { status: "idle", offers: null }} onRequest={(kind) => void view.requestRepresentation(kind)} onRetry={() => void view.retryRepresentation()} tutor={tutor} revealClues={revealClues} largeText={largeText} onSpeak={(text) => view.readAloud(text)} dyslexiaDefault={!!a11yProfile?.dyslexiaFriendlyFont} />

      <div id="practice-response" className="mt-5">
        {(() => {
          const currentStage = normalizeLessonStage(step.stage);
          const nextDistinctStage = findNextDistinctStage(
            lesson.steps,
            view.stepIndex,
            currentStage,
          );
          return (
            <LessonRegulationSupports
              source={rp as RegulationSupportSource | null}
              firstLabel={currentStage ? t(`stages.${currentStage}`) : ""}
              thenLabel={nextDistinctStage ? t(`stages.${nextDistinctStage}`) : null}
              stepKey={`${view.sessionId ?? "local"}:${step.id}`}
              plannedSeconds={null}
              paused={view.onBreak}
              dir={locale.toLowerCase().startsWith("ar") ? "rtl" : "ltr"}
              reducedMotion={reducedMotion}
              labels={(() => {
            const read = (key: keyof RegulationSupportLabels): string => {
              const fullKey = `regulation.${key}`;
              const hasFn = (t as unknown as { has?: (k: string) => boolean }).has;
              if (typeof hasFn === "function" && !hasFn(fullKey)) {
                return DEFAULT_REGULATION_SUPPORT_LABELS[key];
              }
              try {
                const resolved = t(fullKey);
                return resolved && resolved !== fullKey && !resolved.startsWith("learner.lesson.")
                  ? resolved
                  : DEFAULT_REGULATION_SUPPORT_LABELS[key];
              } catch {
                return DEFAULT_REGULATION_SUPPORT_LABELS[key];
              }
            };
            return {
              stripLabel: read("stripLabel"),
              first: read("first"),
              then: read("then"),
              thenFinish: read("thenFinish"),
              timerLabel: read("timerLabel"),
              elapsedLabel: read("elapsedLabel"),
              remainingLabel: read("remainingLabel"),
              noRushNote: read("noRushNote"),
              switchToRemaining: read("switchToRemaining"),
              switchToElapsed: read("switchToElapsed"),
            };
          })()}
            />
          );
        })()}
        <RequiredSupportsStrip
          supports={view.supports}
          stepId={step.id}
          onReport={view.reportSupport}
          onRetry={view.reconcileSupports}
          notice={view.supportsNotice}
        />
        {accessBarrierKeys.length > 0 && <AccessBarrierNotice supportKeys={accessBarrierKeys} supports={view.supports} />}
        {/* D02/D03: the step's versioned domain activity (registry-keyed,
            honest "general practice" note for an unknown schema). */}
        {step.domainTask && !view.stagePresentation?.eligible ? (
          <DomainTaskPanel
            step={step}
            register={presentationHandle.ageBand ?? registerFallbackForContentBand("k5")}
            presentationMode={shellPresentation.mode}
            reducedMotion={reducedMotion}
            lowStimulation={lowStimulation}
            hapticsEnabled={hapticsEnabled}
            surfaceScope={view.sessionId ? { ...scoringActor, learnerId, sessionId: view.sessionId, stepId: step.id, planVersion: view.planVersion ?? undefined, contentVersion: view.contentVersion ?? undefined } : undefined}
            preservedStageDraft={preservedStageDraft}
            onRespond={(value, o) =>
              view.answer(
                step.domainTask!.schema === "learner-spatial@v1" ? { spatial: value } : {},
                "tap",
                {
                  domainResponse: { schema: step.domainTask!.schema, value },
                  ...(o?.taskBinding ? { taskBinding: o.taskBinding } : {}),
                },
              )
            }
            readAloud={readAloudPermitted(step) ? view.readAloud : undefined}
            task={{
              planVersion: view.planVersion,
              resume: view.taskSupport,
              requestSupport: view.requestTaskSupport,
              saveDraft: view.saveTaskDraft,
            }}
          />
        ) : null}
        {/* task-support@v1 §16: the surface IS the activity; StepActivity's
            "Got it" would record the task as not attempted. */}
        {view.stagePresentation?.eligible && !step.subjectResponseKind && !step.studioTask && !step.activity ? <LearnerStageWorkspace authority={view} minimumTarget={shellPresentation.vars.hitTarget} /> : isTaskSupportSchema(step.domainTask?.schema) || step.domainTask?.schema === "learner-spatial@v1" ? null : (() => {
          const stepActivityNode = (
            <StepActivity
              key={`${view.sessionId}:${step.id}`}
              step={step}
              learnerAgeBand={presentationHandle.ageBand}
              lesson={lesson}
              renderProfile={rp}
              tutor={tutor}
              phase={view.phase}
              awaitingNext={view.awaitingNext}
              reveal={view.reveal}
              onAnswer={view.answer}
              homeworkTask={step.homework ? {
                planVersion: view.planVersion ?? 0,
                work: view.taskSupport?.drafts[step.id]?.work,
                revision: view.taskSupport?.drafts[step.id]?.revision,
                attemptWork: view.taskSupport?.drafts[step.homework.check?.workStepId ?? ""]?.work,
                attemptRevision: view.taskSupport?.drafts[step.homework.check?.workStepId ?? ""]?.revision,
                attemptSubmitted: !!view.taskSupport?.drafts[step.homework.check?.workStepId ?? ""]?.submission,
                errorCode: view.attemptSync?.phase === "failed" ? view.attemptSync.code : null,
                current: view.attemptSync?.phase === "failed" && view.attemptSync.code === "stale_work_revision" ? view.homeworkRefusalCurrent : null,
              } : undefined}
              evidenceFormTask={step.evidenceForm ? {
                planVersion: view.planVersion ?? 0,
                work: view.taskSupport?.drafts[step.id]?.work,
                revision: view.taskSupport?.drafts[step.id]?.revision,
                readOnly: !!view.taskSupport?.drafts[step.id]?.submission,
                saveDraft: view.saveTaskDraft,
              } : undefined}
              generatedTask={step.studioTask || step.activity ? {
                planVersion: view.planVersion ?? 0,
                work: view.taskSupport?.drafts[step.id]?.work,
                revision: view.taskSupport?.drafts[step.id]?.revision ?? 0,
                savedStudio: (view.taskSupport as unknown as { studio?: Record<string, import("./GeneratedStudioWorkspace").GeneratedStudioSaved> } | null)?.studio?.[step.id],
                conflict: view.taskSupport?.work?.[step.id]?.status === "conflict",
                workReceipt: view.taskSupport?.work?.[step.id],
                saveDraft: view.saveTaskDraft,
              } : undefined}
              onNext={view.next}
              onExit={() => void handleExit()}
              onVoiceUnsupported={handleVoiceUnsupported}
              realSpeechCapture={realSpeechCapture}
              soundCount={sound.count}
              soundNote={sound.note}
              onHearModel={step.micSeed ? () => {
                modelSpeechStartedRef.current = true;
                const target = speechTargetOf(step, view.targetLanguage);
                view.readAloud(step.micSeed!, { scope: "stimulus", lang: target?.lang });
              } : undefined}
              soundCue={sound.cue}
              speak={(text, opts) => view.readAloud(text, opts)}
              onLearnerEvent={view.stageEvent}
              onStuck={view.stuck}
              explainerSlot={welcomeExplainerSlot}
              responseMethod={view.responseMethod}
              placementDeferred={view.placementDeferral?.state === "deferred"}
              sessionId={view.sessionId}
              turnId={step.id}
              online={view.online}
              hostVerdict={view.lastAnswer}
              onDiscardUnverified={view.discardAttempt}
              hostUnavailable={attemptUnavailable}
              hostPending={attemptPending}
              teachingInterest={effectiveTeachingInterest}
              hidePicturePicker={serverRealizedTeaching}
              teaching={view.teaching}
              onTeachingEvent={view.teachingEvent}
              reducedMotion={reducedMotion}
              preservedStageDraft={preservedStageDraft}
              confirmBeforeSubmit={effectiveConfirmBeforeSubmit}
              dwellMs={effectiveDwellMs}
            />
          );
          const serverEnvelope =
            (view as unknown as { envelope?: unknown }).envelope ??
            (lesson as unknown as { envelope?: unknown }).envelope;
          return (
            <LearningStudioHost
              enabled={isUnifiedLearningStudioEnabled(unifiedStudioEnabled) && serverEnvelope !== undefined}
              envelope={serverEnvelope}
              learnerId={learnerId}
              delegateNavigation
              delegateStepIndex={view.stepIndex}
              onBack={() => void handleExit()}
              fallback={stepActivityNode}
              renderStep={() => stepActivityNode}
            />
          );
        })()}
      </div>

      {/* D01 §1 / C04: the attempt's sync state — saved / awaiting check /
          retryable failure / verified / unavailable — each from the server's
          receipt and verdict fields alone, on EVERY step kind (parity with
          the native stage). The scene renderers (C03) keep the offline
          awaiting state for their scenes; a definitive refusal always lands
          here with the shell's save-and-leave path as the only exit. */}
      {/* WS8 E dev/QA overlay — never in a production build. */}
      {contractSidecarEnabled() && view.sessionId ? <ContractSidecar learnerId={learnerId} sessionId={view.sessionId} /> : null}

      <AttemptSyncStatus
        className="mt-4"
        state={view.attemptSync}
        tutorName={tutor.name}
        online={view.online}
        sceneOwnsFailure={sceneOwnsAnswerFailure}
        reducedMotion={reducedMotion}
        onRetry={() => void view.retryAnswer()}
        onLeave={() => void handleExit()}
      />

      {/* The hook reports a CODE, never a string: transport prose is not
          kid-facing copy and an English literal is not translatable. The
          answer code is rendered by the sync card above whenever the hook
          reports the attempt's state; this line remains for a lost SAVE and
          for an answer failure the sync state does not describe. Fix 5: the
          card owns the answer whenever the hook describes the attempt AT ALL
          (`pending` renders nothing on purpose — a resend on the wire is
          never a second `role="alert"`, and never "Try again" with no button). */}
      {view.errorCode &&
        !(view.errorCode === "answer" && sceneOwnsAnswerFailure) &&
        !(view.errorCode === "answer" && view.attemptSync != null) && (
          <p role="alert" className="mt-3 text-xs font-bold text-error">
            {t(`session.error.${view.errorCode}`)}
          </p>
        )}

      {/* Operator-only (SUPPORT / PLATFORM_ADMIN, decided server-side):
          identifiers for support, never rendered for a learner or family. */}
      {infrastructureDiagnostics && (
        <AttemptSyncDiagnostic
          state={view.attemptSync}
          sessionId={view.sessionId}
          outboxPending={view.pendingSyncCount ?? 0}
        />
      )}

      {view.lastAnswer?.submittedAt && !view.lastAnswer.verdict.accessBarrier &&
        view.lastAnswer.verdict.responseInterpretation?.status !== "invalid" &&
        !view.lastAnswer.verdict.responseInterpretation?.status?.includes("unscored") &&
        (view.lastAnswer.verdict.result === "incorrect" || view.lastAnswer.verdict.result === "correct" ||
          (step.subjectResponseKind && view.lastAnswer.verdict.result === "accepted" && !view.lastAnswer.verdict.advance)) ? <PracticeCoach
        key={`${view.sessionId}:${step.id}`} attempt={{ id: view.lastAnswer.attemptKey, at: view.lastAnswer.submittedAt,
          choice: !step.subjectResponseKind && Boolean(step.choices?.length), outcome: view.lastAnswer.verdict.result === "correct" ? "matched" : "revise" }}
        canRevise={!view.awaitingNext} feedback={step.subjectResponseKind && view.stagePresentation?.eligible ? view.lastAnswer.verdict.feedback : undefined}
        hint={isStageStep || view.stagePresentation?.eligible ? undefined : view.lastAnswer.verdict.revealHint} onRevise={() => {
          const region = document.getElementById("practice-response");
          const field = region?.querySelector<HTMLElement>('[data-subject-response]:not([disabled])') ??
            region?.querySelector<HTMLElement>('textarea:not([disabled]),input:not([disabled]),[role="radio"],button:not([disabled])');
          field?.focus();
          region?.scrollIntoView?.({ block: "center" });
        }} /> : null}
      {(view.phase !== "idle" || view.feedback || view.supportNotice) && !isStageStep && !view.stagePresentation?.eligible && !step.evidenceForm && (
        <div className="mt-4">
          <FeedbackBanner
            phase={view.phase}
            text={view.feedback}
            workedTogether={view.workedTogether}
            responseInterpretation={responseInterpretation}
            onTryHint={() => void view.stuck()}
            supportNotice={supportOpen ? null : view.supportNotice}
            tutorName={tutor.name}
          />
        </div>
      )}

      {(view.revealedHints.length > 0 || view.anotherWayText || view.encouragement || view.showMeText) && !isStageStep && !hasNonJudgmentalInterpretation && (
        <div className="mt-4">
          <HintPanel
            hints={view.revealedHints}
            anotherWay={view.anotherWayText}
            encouragement={view.encouragement}
            showMe={view.showMeText}
          />
        </div>
      )}

      {extraHints &&
        step.kind !== "welcome" &&
        !view.awaitingNext &&
        ((step.hintCount ?? 0) === 0 || view.revealedHints.length < (step.hintCount ?? 0)) && (
          <div className="mt-3 flex justify-start">
            <button
              type="button"
              data-testid="lesson-extra-hint-btn"
              disabled={Boolean(view.supportPending)}
              onClick={() => void view.stuck()}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 rounded-pill border border-subtle bg-white px-4 text-sm font-extrabold text-primary hover:bg-surface disabled:opacity-60",
                FOCUS_RING,
              )}
            >
              <LearnerUiIcon name="lightbulb" className="size-4" /> {t("tryHint")}
            </button>
          </div>
        )}

      {/* Agent `say` surface (spec §2): the accepted utterance in FULL under
          the "{tutor} says:" prefix, additive, polite, never focus-stealing.
          Mounted for every step kind (stage steps included) so an applied
          say can never be silently dropped; welcome steps have no agent. */}
      {step.kind !== "welcome" && <AgentSayBubble text={view.agentSay} tutor={tutor} />}

      {!stageEnabled && view.awaitingNext && step.kind !== "welcome" && (
        <ShellNextButton
          label={t("next")}
          largeText={largeText}
          tutorColor={tutor.color}
          onNext={() => {
            sound.cue("tap");
            view.next();
          }}
        />
      )}
    </div>
  );

  const binding = view.agentSurface?.binding;
  const agentSupport = view.agentSurface && (!binding || (binding.sessionId === view.sessionId && binding.problemId === step.id && binding.revision === (view.planVersion ?? 0))) ? (
    <DomainSurfaceSlot
                surface={view.agentSurface}
                tutor={tutor}
                reducedMotion={reducedMotion}
                onDismiss={view.dismissAgentSurface}
                onCapture={(response) =>
                  view.stageEvent("stage_answer_submit", {
                    agentSurface: true,
                    surface: view.agentSurface?.surfaceType ?? "",
                    response: describeResponse(response),
                  })
                }
                context={{
                  learnerId,
                  ...scoringActor,
                  lessonSessionId: view.sessionId ?? undefined,
                  tutorKey: tutorSlug,
                }}
              />
  ) : null;

  const lessonInputMethod: import("@aivo/aac-bridge").AACInputMethod | undefined =
    aacMethod === "eye_gaze" || aacMethod === "head_pointer"
      ? aacMethod
      : aacScanEnabled
        ? aacMethod === "switch_2"
          ? "switch_2"
          : "switch_1"
        : undefined;

  return (
    <ShellStateRoot
      uiState={uiState}
      access={access}
      inputMethod={lessonInputMethod}
      dwellMs={effectiveDwellMs > 0 ? effectiveDwellMs : accessSupport.dwellMs}
    >
    <div
      data-learner-lesson-shell=""
      data-stage-interest={effectiveTeachingInterest ?? "plain"}
      data-learner-reading-surface={effectiveReadingVars["--learner-font-family"] ? "dyslexia" : "default"}
      data-low-stimulation={lowStimulation ? "true" : "false"}
      data-lowstim={lowStimulation ? "on" : "off"}
      data-photosensitive={photosensitive ? "true" : "false"}
      data-extra-hints={extraHints ? "true" : "false"}
      className={cn("min-h-screen", (reducedMotion || lowStimulation) && "shell-reduced-motion")}
      style={{
        ...sensoryVars,
        ...readingSurfaceStyle(effectiveReadingVars),
        background: rpFlags?.highContrast
          ? "#FFFFFF"
          : lowStimulation
            ? "var(--lowstim-page, #F4F5F6)"
            : "var(--canvas)",
      } as React.CSSProperties}
    >
      {stageEnabled ? <StageFrame authority={view}
        minimumTarget={shellPresentation.vars.hitTarget}
        preferences={{ theme: rpFlags?.highContrast ? "high-contrast" : "light", band: presentationHandle.ageBand === "prek2" ? "early" : presentationHandle.ageBand === "g912" ? "secondary" : "middle", reducedMotion, quiet: quietByDefault, soundEnabled: !sound.muted, hapticsEnabled, dir: locale === "ar" ? "rtl" : "ltr" }}
        onEvent={(event) => { if (event.type === "EXIT_REQUESTED") void handleExit(); if (event.type === "HELP_REQUESTED") setSupportOpen(true); }}
        slots={{
          breadcrumb: (
            <>
              <span>{tutor.subject ?? tutor.name}</span>
              {lesson.title ? (
                <>
                  <span aria-hidden>/</span>
                  <span style={{ color: "var(--stage-color-accent)" }}>{lesson.title}</span>
                </>
              ) : null}
            </>
          ),
          phaseTrack: <StagePhaseTrack stageIndex={view.stageIndex} />,
          prompt: promptText || lesson.title,
          progress: showStepCounter ? <span data-testid={LESSON_IDS.stepCounter} aria-label={t("stepOf", { current: view.stepIndex + 1, total: lesson.steps.length })}>{view.stepIndex + 1} / {lesson.steps.length}</span> : null,
          exit: <StageAction actionId="lesson-exit" label={tFrame("exit")} disabled={exiting} onPress={() => handleExit()}>{tFrame("exit")}</StageAction>,
          workspace: <>{offlineBanner}{resumedBanner}{agentRefusalBanner}<AssignmentProgress progress={view.entryProgress} /><ClassroomLearnerBanner assignmentId={assignmentId} enabled={classroomLiveSessions} />{canvas}</>,
          coach: agentSupport,
          actions: <><StageAction actionId="help" label={tFrame("help")} onPress={() => setSupportOpen(true)}>{tFrame("help")}</StageAction>{stageInterestControl}{view.awaitingNext && (!view.stagePresentation?.eligible || !!step.subjectResponseKind) && step.kind !== "welcome" && <StageAction actionId="lesson-next" label={tFrame("next")} primary onPress={() => view.next()}>{tFrame("next")}</StageAction>}<LessonHeader embedded hideSessionState={view.stagePresentation?.eligible && step.domainTask?.schema === "learner-spatial@v1"} tutor={tutor} lessonTitle={lesson.title} stageIndex={view.stageIndex} minutesLeft={minutesLeft} sessionState={sessionState} sessionLabel={sessionChipLabel} onExit={() => void handleExit()} exiting={exiting} soundMuted={sound.muted} onToggleSound={sound.toggle} focusSession={focusSession} learnerId={learnerId} sessionId={view.sessionId} hideCountdown={!!rp?.extraWaitTime} /><AgentStatusLine status={view.agentStatus} reducedMotion={reducedMotion} />{literacyLanguageNote}{languageFallbackLine && <p role="status">{languageFallbackLine}</p>}</>,
        }}
      /> : <>
      <LessonHeader
        tutor={tutor}
        lessonTitle={lesson.title}
        stageIndex={view.stageIndex}
        minutesLeft={minutesLeft}
        sessionState={sessionState}
        sessionLabel={sessionChipLabel}
        onExit={() => void handleExit()}
        exiting={exiting}
        soundMuted={sound.muted}
        onToggleSound={sound.toggle}
        focusSession={focusSession} learnerId={learnerId} sessionId={view.sessionId} hideCountdown={!!rp?.extraWaitTime}
      />
      <AssignmentProgress progress={view.entryProgress} />
      {offlineBanner}
      {resumedBanner}
      {view.placementDeferral ? (
        <p
          role="status"
          data-testid="lesson-placement-deferred"
          className="mx-auto max-w-[1280px] px-4 pt-2 text-sm font-semibold text-ink-2 lg:px-6"
        >
          {t("placementDeferred.note")}
        </p>
      ) : null}
      {view.sessionId && engagementStatusKey && (
        <p
          role="status"
          aria-live="polite"
          data-testid="lesson-engagement-status"
          className="mx-auto max-w-[1280px] px-4 pt-2 text-xs font-semibold text-muted lg:px-6"
        >
          {te(engagementStatusKey)}
        </p>
      )}

      <div className="mx-auto max-w-[1280px] px-4 pb-8 pt-3 lg:px-6 lg:pt-5">
        {/* < 1024px: roadmap becomes a horizontal chip stepper under the header. */}
        {shellPresentation.stageUi === "top" && (
          <div className="lg:hidden">
            <LessonRoadmap variant="chips" currentIndex={view.stageIndex} tutor={tutor} />
          </div>
        )}

        <div className="lg:grid lg:grid-cols-[248px_minmax(0,1fr)_210px] lg:items-start lg:gap-6">
          {/* W2 §4.3: the rail carries the roadmap ONLY, the prototype gives
              roadmap, mastery and secondary controls unequal weight, and adult
              mastery metrics stay off learner surfaces (adult consoles keep
              them). Stage UI hides entirely for Non-Verbal profiles. */}
          <aside className="hidden lg:sticky lg:top-[84px] lg:block lg:space-y-4">
            {shellPresentation.stageUi !== "none" && (
              <LessonRoadmap variant="rail" currentIndex={view.stageIndex} tutor={tutor} />
            )}
          </aside>

          <main className="mx-auto mt-3 w-full max-w-[760px] lg:mt-0">
            <ClassroomLearnerBanner assignmentId={assignmentId} enabled={classroomLiveSessions} />
            {agentRefusalBanner}
            {view.sessionId && <CoLearningLearnerPanel sessionId={view.sessionId} />}
            {/* One polite status line for the MOST RECENT applied agent
                action (spec §2), shown ~4s, never a spinner, never set for
                refused actions (the hook guarantees that). */}
            <AgentStatusLine status={view.agentStatus} reducedMotion={reducedMotion} />
            {/* Honest language state (requirement 9): the server tells us the
                locale it ASKED for and the one it actually served. When those
                differ we say so plainly. We never label English content with
                another language's name, and when the server says nothing
                about language, neither does this. */}
            {literacyLanguageNote}
            {languageFallbackLine && (
              <p
                role="status"
                className="mb-3 rounded-lg px-4 py-2.5 text-sm font-bold"
                style={{
                  background: "var(--state-degraded-bg)",
                  color: "var(--state-degraded-fg)",
                  border: "1.5px solid var(--state-degraded-fg)",
                }}
              >
                {languageFallbackLine}
              </p>
            )}
            <VoiceUnavailableNotice lang={view.languageState?.servedLocale ?? null} enabled={readAloudPermitted(step)} languageName={languageName} />
            {mode === "homework" && (
              <div
                className="mb-3 flex items-center gap-2.5  border px-4 py-2.5  font-extrabold"
                style={{ background: "#F0FDFA", borderColor: "#99F6E4", color: "#0D9488" }}
              >
                <LearnerUiIcon name="backpack" className="size-4" /> {t("homeworkBanner")}
              </div>
            )}
            <PreservedActivity activity={canvas} support={agentSupport} />

            {/* "Ask about this step": a secondary action, not a universal
                composer. Answers stay on the step (canonical answer API);
                the drawer binds the question to this session + step and the
                step underneath keeps its place. Welcome steps have no agent. */}
            {step.kind !== "welcome" && (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  data-testid="lesson-ask-step"
                  onClick={() => openChatWith(null)}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-2 rounded-pill border border-subtle bg-white px-5 text-sm font-extrabold shadow-card",
                    FOCUS_RING,
                  )}
                  style={{ color: tutorInk(tutor), ...ringStyle(tutor.color) }}
                >
                  <LearnerUiIcon name="hand" className="size-4" /> {t("askAboutStep", { tutor: tutor.name })}
                </button>
              </div>
            )}
          </main>

        </div>
      </div>

      </>}
      {/* W2 §4.8 AAC quick words: for the Non-Verbal profile, and for any
          learner who chose the AAC board as their way to answer (D1). */}
      {(shellPresentation.showAacStrip || view.responseMethod === "aac") && (
        <div className="sticky bottom-0 z-30 px-3 pb-2">
          <AacQuickBar
            ariaLabel={t("aacAria")}
            items={[
              { id: "yes", emoji: <LearnerUiIcon name="check" />, label: t("aacYes"), onPress: () => view.readAloud(t("aacYes")) },
              { id: "no", emoji: <LearnerUiIcon name="x" />, label: t("aacNo"), onPress: () => view.readAloud(t("aacNo")) },
              { id: "help", emoji: <LearnerUiIcon name="hand" />, label: t("aacHelp"), onPress: () => void view.stuck() },
              { id: "break", emoji: <LearnerUiIcon name="waves" />, label: t("aacBreak"), onPress: () => void view.startBreak() },
            ]}
          />
        </div>
      )}

      {/* W2 §4.7, the ONE consolidated Support control (FAB → panel/sheet). */}
      <SupportTray
        externalTriggerId={stageEnabled ? "stage-action-help" : undefined}
        learnerId={learnerId}
        tutor={tutor}
        presentation={shellPresentation}
        open={supportOpen}
        onOpenChange={setSupportOpen}
        wide={wideSupport}
        revealedHints={view.revealedHints}
        hintsTotal={step.hintCount ?? 0}
        supportPending={view.supportPending}
        supportNotice={supportOpen ? view.supportNotice : null}
        onReadAloud={readAloudPermitted(step) ? () => readAloudWithSweep() : undefined}
        onAnotherWay={() => void view.anotherWay()}
        onHint={() => void view.stuck()}
        onAskTutor={() => {
          setSupportOpen(false);
          openChatWith(null);
        }}
        onBreak={() => {
          setSupportOpen(false);
          void view.startBreak();
        }}
        onScratchpad={() => {
          setSupportOpen(false);
          setScratchOpen(true);
        }}
        onRepeat={readAloudPermitted(step) ? () => repeatStep() : undefined}
        onAacInput={() => {
          // Stays IN the lesson: the sheet opens over the step instead of
          // navigating to settings and abandoning the work in progress. The
          // tray stays mounted underneath (inert while the sheet is modal) so
          // closing the sheet puts focus back on the row that opened it.
          setMethodOpen(true);
        }}
        onSaveExit={() => void handleExit()}
        onEmergencyAssist={handleEmergencyAssist}
      />

      <ResponseMethodSwitcher
        open={methodOpen}
        onClose={() => setMethodOpen(false)}
        current={view.responseMethod}
        compatibleMethods={compatibleRepresentationMethods(view.representations)}
        adultRequired={adultRequiredMethods}
        notSaved={!view.responseMethodSaved}
        onChoose={(method) => void view.setResponseMethod(method)}
      />

      {stageEnabled && view.sessionId && <StageScratchpad key={JSON.stringify([scoringActor?.actorId, scoringActor?.actorRole, scoringActor?.tenantId, learnerId, view.sessionId, step.id])} open={scratchOpen} onClose={() => setScratchOpen(false)} preferences={{ theme: rpFlags?.highContrast ? "high-contrast" : "light", band: presentationHandle.ageBand === "prek2" ? "early" : presentationHandle.ageBand === "g912" ? "secondary" : "middle", reducedMotion, dir: locale === "ar" ? "rtl" : "ltr" }} />}
      {!stageEnabled && scratchOpen && view.sessionId && (
        <ScratchpadOverlay
          sessionId={view.sessionId}
          reducedMotion={reducedMotion}
          contextText={promptText || null}
          acceptsStrokes={step.kind === "ink"}
          submitsAnswer={step.kind === "ink" || step.kind === "speak" || step.kind === "intake"}
          onTurnIn={(payload) => {
            setScratchOpen(false);
            if (step.kind === "ink") {
              void view.answer(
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
            } else if ((step.kind === "speak" || step.kind === "intake") && payload.text) {
              void view.answer(
                {
                  text: payload.text,
                  ...(payload.aacSymbols?.length ? { aacSymbols: payload.aacSymbols } : {}),
                },
                payload.inputMode,
              );
            } else if (payload.text) {
              openChatWith(payload.text);
            }
          }}
          onClose={() => setScratchOpen(false)}
        />
      )}

      {/* AT7 / AG5: wire the voice-first TalkBar when the learner chooses voice response
          (omit on speak steps where SpeakPanel already provides mic + typed input). */}
      {view.responseMethod === "voice" && step.kind !== "speak" && !view.onBreak && !view.chatOpen && (
        <TalkBar
          tutor={tutor}
          isSpeakStep={false}
          sessionId={view.sessionId}
          turnId={step.id}
          captureEnabled={realSpeechCapture}
          contextText={promptText || null}
          onAnswerText={(text, inputMode) => void view.answer({ text }, inputMode ?? "type")}
          onChatText={(text) => openChatWith(text)}
        />
      )}

      {view.chatOpen && (
        <ChatDrawer
          tutor={tutor}
          learnerId={learnerId}
          tutorSlug={tutorSlug}
          mode={mode}
          sessionId={view.sessionId}
          stepId={step.id}
          stepPrompt={promptText || null}
          prefill={chatPrefill}
          onClose={() => {
            setChatPrefill(null);
            view.openChat(false);
          }}
          onLog={view.logChat}
          onDiscoveryFailure={view.reportDiscoveryFailure}
        />
      )}

      {view.onBreak && (
        <BreakOverlay onResume={() => void view.endBreak()} onEndSave={() => void handleExit()} saving={exiting} returnPoint={{ stepNumber: view.stepIndex + 1, totalSteps: lesson.steps.length }} breakSync={view.breakSync} saveNotice={saveNotice} />
      )}
      {!view.onBreak && saveNotice && <p role="status" className="fixed bottom-4 left-4 z-[100] rounded-xl bg-white p-4  font-bold text-orange-900">{saveNotice}</p>}

      {/* Agent offers are confirm-first (spec §2): the agent only ASKS.
          Accept runs the existing startBreak flow; decline is honored for
          the rest of the step. Learner-initiated breaks stay unchanged. */}
      {view.agentBreakOffer && !view.onBreak && (
        <BreakOfferDialog onAccept={view.acceptAgentBreak} onDecline={view.declineAgentBreak} />
      )}

      <IdleCheckInPrompt
        open={idleCheckInOpen && !view.onBreak}
        learnerId={learnerId}
        checkWhenUnresponsive={effectiveCheckWhenUnresponsive}
        onYes={() => {
          setIdleCheckInOpen(false);
          view.engagement.meaningfulInteraction("navigation");
        }}
        onBreak={() => {
          setIdleCheckInOpen(false);
          void view.startBreak();
        }}
        onHelp={() => {
          setIdleCheckInOpen(false);
          setSupportOpen(true);
        }}
      />

      {/* End-early confirm wires into the SAME exit flow the header uses
          (handleExit → exitAndSave + navigation), the learner is never
          left on a stale stage after confirming. */}
      {view.agentEndEarlyOffer && !view.onBreak && (
        <EndEarlyDialog
          returnPoint={{ stepNumber: view.stepIndex + 1, totalSteps: lesson.steps.length }}
          onFinish={() => {
            view.confirmAgentEndEarly();
            void handleExit();
          }}
          onKeepGoing={view.declineAgentEndEarly}
        />
      )}

      {/* Supportive blocked-navigation card, every in-shell exit path funnels
          through handleExit, so this is the ONE card for all blocked targets. */}
      <GuardInterceptCard
        open={guardOpen}
        mode={guardMode}
        learnerId={learnerId}
        sessionId={view.sessionId}
        onEmergencyAssist={handleEmergencyAssist}
        onKeepGoing={() => setInterceptedActivity(null)}
        onSaveExit={performExit}
        onAskUnlock={browserFocus.requestRelease}
      />


      {view.breakNudge && !view.onBreak && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full bg-slate-900 py-2 pl-4 pr-2 text-white shadow-modal motion-safe:animate-slide-in-up"
        >
          <span className="whitespace-nowrap  font-bold">{t("breakNudge")}</span>
          <button
            type="button"
            onClick={() => void view.startBreak()}
            className={cn("min-h-12 whitespace-nowrap rounded-full bg-white/15 px-3 text-xs font-extrabold hover:bg-white/25 focus-visible:ring-white", FOCUS_RING)}
          >
            {t("takeBreak")}
          </button>
          <button
            type="button"
            onClick={view.dismissBreakNudge}
            aria-label={t("breakNudgeDismiss")}
            className={cn("grid size-11 place-items-center rounded-full hover:bg-white/15 focus-visible:ring-white", FOCUS_RING)}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      )}
    </div>
    </ShellStateRoot>
  );
}

/**
 * The shell's advance control, extracted so it can register as an aac-bridge
 * scan target: after an answer lands, "Next" is the ONLY operable control, so
 * it must join the scan cycle or a switch-scanning learner is stranded
 * mid-lesson. Activation fires the same `onNext` a tap fires.
 */
function ShellNextButton({
  label,
  largeText,
  tutorColor,
  onNext,
}: {
  label: string;
  largeText: boolean;
  tutorColor: string;
  onNext: () => void;
}) {
  const aac = useLearnerAccessTarget("lesson-next", label, onNext);
  return (
    <button
      ref={aac.ref}
      type="button"
      data-testid={LESSON_IDS.next}
      onClick={onNext}
      data-aac-highlighted={aac.isHighlighted || undefined}
      className={cn(
        "mt-5 w-full rounded-lg font-heading font-bold text-white shadow-none motion-safe:animate-pop-in",
        largeText ? "min-h-[64px] text-lg" : "min-h-[56px] text-lg",
        FOCUS_RING,
        aac.isHighlighted && "ring-[3px] ring-offset-2",
      )}
      style={PRIMARY_CTA_STYLE}
    >
      {label}
    </button>
  );
}
