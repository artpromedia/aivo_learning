/**
 * React Native renderers for the canonical Adaptive Lesson Shell.
 *
 * These are the mobile equivalents of apps/web/src/components/learner/
 * lesson-shell/*, pure renderers over the SAME `useLessonSession` client
 * machine and the same server runtime (prepare/answer/event/pause/complete).
 * No pedagogy lives here: scoring, hints, adaptation, reteach, mastery and
 * completion all come back from the server, exactly as on web. Copy comes
 * from the shared `learner.lesson.*` catalog (already localized in all ten
 * languages), so web and mobile speak with one voice.
 */
import { SubjectResponse } from "./SubjectResponse";
import * as React from "react";
import type { LessonRewards } from "@/lib/api/lesson-shell";
import type { LearnerRegister } from "@/lib/lesson-shell/learnerOutcome";
import { AccessibilityInfo, AppState, findNodeHandle, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "./ApprovedType";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { AGENT_ACTION_STATUS_KEYS, type AgentStatusActionKind } from "@aivo/lesson-shell/client";
import { interestSlugForTeachingVariant, isolateMathRuns, isRenderableTeachingSegment, type TeachingShellEventType, type TeachingWire } from "@aivo/lesson-shell/client";
import type { TeachingStudioNativeProps } from "@mobile/components/TeachingStudioNative";
import { TeachingTelemetryProvider } from "@mobile/components/teaching/TeachingTelemetry";
import { WorkedModelViewNative } from "@mobile/components/WorkedModelViewNative";
import { getTeachingStudioForSegment } from "@mobile/components/teaching/domains/registry";
import type { AgeBand } from "@aivo/learner-ui/presentation";
// C03: the shell renders the WIRE lesson (`projectLessonForClient`) — no
// answer key, no scene scoring rule — so the client shapes are what
// `Lesson` / `Step` mean here.
import type {
  LessonGoal, AnswerRequest, AnswerResponse, AnswerReveal, ClientLesson as Lesson, ClientSceneSpec, LearnerWork, PrepareLessonResponse, RenderProfile, ResponseMethod, SessionSummary, ClientStep as Step, TutorShellIdentity } from "@aivo/lesson-shell/client";
import type { LessonSessionActions, LessonSessionView, StepPhase, StuckSupport } from "@/lib/lesson-shell/useLessonSession";
import type { AnswerNotSent } from "@/lib/lesson-shell/answerOutcome";
import { responseInputMode } from "@/lib/lesson-shell/responseMethod";
import type { BreakSync } from "@/lib/lesson-shell/redteamD03/engagementRecord";
import { C, DYSLEXIA_FONT, FONT, GRADIENT_CTA, RADIUS, shadow } from "@mobile/theme";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { speak, stopSpeaking } from "@mobile/speak";
import { speechTargetOf } from "@/lib/speech-target";
import { ScanControlBar, ScanModalScope, ScanTarget } from "@mobile/components/SwitchScan";
import { BridgeToolNative } from "@mobile/components/BridgeToolNative";
import { CodeGridNative } from "@mobile/components/stage/CodeGridNative";
import { InkCanvasNative } from "@mobile/components/stage/InkCanvasNative";
import { StageScratchpadNative } from "@mobile/components/learner-stage/StageScratchpadNative";
import { RhythmPadsNative } from "@mobile/components/stage/RhythmPadsNative";
import { StageSceneNative } from "@mobile/components/stage/StageSceneNative";
import { BandActivityNative, isNativeBandActivityKind } from "@mobile/components/stage/band/BandActivityNative";
import { ScienceActivityNative } from "@mobile/components/stage/band/science/ScienceActivityNative";
import { reportError } from "@mobile/crashReport";
import { UNKNOWN_ACTIVITY_ERROR_NAME, unknownActivityAction, unknownActivityMessage, type UnknownActivitySurface } from "@/lib/lesson-shell/unknown-activity";
import { useTranslations } from "@mobile/i18n";
import { useAnnounce } from "@mobile/lib/useAnnounce";
import { classAlignmentOf, goalObjectiveRole } from "@mobile/lib/whyLessonChip";
import { EvidenceFormActivityNative } from "@mobile/components/EvidenceFormActivityNative";
import { GeneratedActivityWorkspaceNative, GeneratedStudioWorkspaceNative, type GeneratedWorkspaceProps } from "@mobile/components/lessonShellGeneratedActivity";
import { StoryStepPanelNative, GameStepPanelNative } from "@mobile/components/StoryAndGameStepPanelsNative";
import { useArrow } from "@mobile/components/DirArrow";

// ---------------------------------------------------------------------------
// Primary CTA treatment (Aivo redesign W6 §1)
// ---------------------------------------------------------------------------

/**
 * The system primary-action fill: every shell primary CTA, Start, Next,
 * Check-style actions, is VIOLET (the ratified GRADIENT_CTA), mirroring
 * web's PRIMARY_CTA_STYLE. Tutor identity colors are accents only and never
 * color a primary action; workbench-internal transport controls (move
 * button, hear-it, run) keep their own treatments per the W2 prototype.
 * Callers wrap this in a Pressable styled `s.primaryBtn` (the clipping
 * wrapper) so disabled opacity and scan targets stay at the call site.
 */
export function PrimaryCtaLabel({ label, minHeight }: { label: string; minHeight?: number }) {
  return (
    <LinearGradient
      colors={GRADIENT_CTA}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[s.primaryBtnFill, minHeight ? { minHeight } : undefined]}
      testID="primary-cta-gradient"
    >
      <Text style={s.primaryBtnText}>{label}</Text>
    </LinearGradient>
  );
}

// ---------------------------------------------------------------------------
// Step activities (per kind), mount with key={step.id} so local state resets
// ---------------------------------------------------------------------------

export interface StepActivityProps {
  subjectInputRef?: React.Ref<TextInput>;
  /** The gated lesson stage uses typed-input scratch work; legacy callers retain InkCanvasNative. */
  learnerStageV1?: boolean;
  step: Step;
  /** Teach steps: the learner's usable profile-interest slug (null = none / not read). */
  teachingInterest?: string | null;
  /** teaching-runtime/v1: the server's picture, demonstration cursor and help history. */
  teaching?: TeachingWire | null;
  /** teaching-runtime/v1: record an unscored teaching event (cursor, picture, speak reveal). */
  onTeachingEvent?: (eventType: TeachingShellEventType, stepId: string | null, payload?: Record<string, unknown>) => void;
  learnerAgeBand?: AgeBand | null;
  hideVisual?: boolean;
  lesson: Lesson;
  renderProfile: RenderProfile | null;
  tutor: TutorShellIdentity;
  phase: StepPhase;
  awaitingNext: boolean;
  /**
   * The server's solve-together reveal (`AnswerResponse.reveal`) for the
   * current verdict, read only in the `support` phase. The wire step carries
   * no answer key (A06: `projectLessonForClient`), so this is the ONLY way a
   * renderer learns the right answer; null/absent means nothing to show.
   */
  reveal?: AnswerReveal | null;
  /**
   * Submit a raw response for SERVER grading; resolves with the verdict, or
   * null when it was sent and none landed (offline), or the not-sent
   * sentinel when the hook refused to send (busy / step advanced — a no-op,
   * never the offline state). Scene renderers render correctness, credited
   * success and solve-together from the verdict only (C03).
   */
  onAnswer: (
    response: Record<string, unknown>,
    /** The shared wire enum, so a new response method can never be refused here. */
    inputMode: AnswerRequest["inputMode"],
    opts?: { hintsUsed?: number; work?: NonNullable<AnswerRequest["work"]>; studio?: NonNullable<AnswerRequest["studio"]> },
  ) => Promise<AnswerResponse | AnswerNotSent | null>;
  generatedTask?: Omit<GeneratedWorkspaceProps, "step" | "onAnswer" | "awaitingNext" | "onExit">;
  evidenceFormTask?: {
    planVersion: number;
    work?: LearnerWork | null;
    revision?: number;
    readOnly?: boolean;
    saveDraft: LessonSessionActions["saveTaskDraft"];
  };
  homeworkTask?: {
    planVersion: number;
    work?: LearnerWork | null;
    revision?: number;
    attemptWork?: LearnerWork | null;
    attemptRevision?: number;
    attemptSubmitted?: boolean;
    errorCode?: string | null;
    current?: { workStepId: string; revision: number | null } | null;
  };
  /**
   * How the learner chose to answer this session (D1). Absent = they have not
   * chosen, and every step offers exactly what it already offered.
   */
  responseMethod?: ResponseMethod | null;
  onNext: () => void;
  onExit: () => void;
  onVoiceUnsupported: () => void;
  /** LearnerEvent stream sink (stage_* events), same contract as web's
   *  StepActivity.onLearnerEvent, persisted per session via stageEvent. */
  onLearnerEvent?: (type: string, payload: Record<string, string | number | boolean>) => void;
  /**
   * "I'm stuck" for scene renderers (C03): the SERVER's next support rung
   * for the current step (`hint_requested`, recorded server-side, returns
   * the stored scene's nudge / another way). The wire scene has no such copy.
   */
  onStuck?: () => Promise<StuckSupport | null>;
  /** Pre-lesson explainer surface for the welcome step (ADR 0017). */
  explainerSlot?: React.ReactNode;
  /** WS8 E: the server's learner-safe goal + warm-up chip (null = no plan). */
  lessonGoal?: LessonGoal | null;
  /** FX07: the serve's persisted curriculum source (class claims need a class plan). */
  curriculumSource?: string | null;
  /**
   * W2 §4.4: when the shell renders the step's prompt in the PromptCard
   * above this activity, pass false so the card doesn't repeat it. Workbench
   * surfaces (stage scenes, rhythm pads, ink, code) keep their own prompt
   * treatment and ignore this.
   */
  promptInCard?: boolean;
  /**
   * D01 §1 (Stage steps): the screen's connectivity — offline the Stage owns
   * the awaiting state, online the sync card owns the alert + retry.
   */
  online?: boolean;
  /** D01 §1 (Stage steps): the verdict the host landed for the current step's last attempt (fix 8: `restored` when the host resent a restored attempt itself). */
  hostVerdict?: { attemptKey: string; verdict: AnswerResponse; restored?: boolean } | null;
  /** D01 §1 (Stage steps): the learner abandoned the unverified snapshot ("Change my answer"). */
  onDiscardUnverified?: () => void;
  /**
   * D01 §1 (self-retrying scene renderers): the sync card is showing a
   * DEFINITIVE refusal with the screen's exit, so the renderer offers no
   * resend of its own into the same refusal.
   */
  hostUnavailable?: boolean;
  /**
   * D01 §1 (self-retrying scene renderers, fix 4): the shared hook has a
   * send of this step's attempt on the wire (its own reconnect resend of
   * the work the renderer holds as unverified): the renderer locks its own
   * resend until that verdict lands, so nothing is refused as "busy".
   */
  hostPending?: boolean;
  /** PX1 / AG15: select first, then explicitly confirm before submitting a choice. */
  confirmBeforeSubmit?: boolean;
  responseInterpretation?: AnswerResponse["responseInterpretation"];
  speechTargetLanguage?: string | null;
  sessionId?: string | null;
  planVersion?: number | null;
  learnerId?: string | null;
}

/** The card-internal prompt line, honoring the W2 PromptCard suppression. */
function cardPrompt(props: StepActivityProps): string | null {
  if (props.promptInCard === false) return null;
  return promptFor(props.step, props.renderProfile);
}

function canRenderBandActivity(scene: ClientSceneSpec): boolean {
  const activity = scene.bandActivity;
  if (!activity) return false;
  if (activity.kind === "evidence") {
    return (
      typeof activity.claim === "string" &&
      activity.claim.length > 0 &&
      Array.isArray(activity.sentences) &&
      activity.sentences.length >= 2 &&
      activity.sentences.every((sentence) => typeof sentence === "string" && sentence.length > 0)
    );
  }
  return isNativeBandActivityKind(activity.kind);
}

const reportedUnknownKinds = new Set<string>();

/** Anonymous, once per kind per app run: content identifiers only, no learner data. */
function reportUnknownActivity(surface: UnknownActivitySurface, kind: unknown, sceneId?: string | null): void {
  const message = unknownActivityMessage(surface, kind, sceneId);
  if (reportedUnknownKinds.has(message)) return;
  reportedUnknownKinds.add(message);
  const error = new Error(message);
  error.name = UNKNOWN_ACTIVITY_ERROR_NAME;
  error.stack = "";
  reportError(error, { scope: "lesson-shell" });
}

/**
 * FE-S1: a step or band kind this build cannot render never leaves a blank
 * screen. The step's own choices render as usual; otherwise the scene
 * fallback card offers the scene's input, Next (unscored) or Save & exit.
 */
function UnknownActivityCard(props: StepActivityProps & { surface: UnknownActivitySurface; kind: unknown }) {
  const { surface, kind, ...rest } = props;
  const sceneId = rest.step.scene?.sceneId ?? null;
  React.useEffect(() => {
    reportUnknownActivity(surface, kind, sceneId);
  }, [surface, kind, sceneId]);
  if (unknownActivityAction(rest.step).kind === "choices") return <ChoiceList {...rest} />;
  return <SceneFallbackCard {...rest} />;
}

export function StepActivity(rawProps: StepActivityProps) {
  // D1 response methods: the chosen method renames the reported input mode
  // only where it truly describes how the very same control was reached
  // (aac · switch · partner · look, responseInputMode); it never changes
  // what an answer is worth. Type/voice submissions keep their own honest
  // modes; this wrapper only re-labels the "tap" path, exactly as on web.
  const pickMode = responseInputMode(rawProps.responseMethod);
  const props: StepActivityProps = {
    ...rawProps,
    onAnswer: (response, inputMode, opts) =>
      rawProps.onAnswer(response, inputMode === "tap" ? pickMode : inputMode, opts),
  };
  const { step } = props;
  const freshTransfer = step.studioTask
    ? props.lesson.steps.some((candidate) => candidate.id !== step.id && candidate.studioTask?.transfer?.taskId === step.studioTask?.taskId)
    : false;
  const stepVisual = step.visual ? <StepVisualView step={step} /> : null;
  if (props.generatedTask && step.studioTask) {
    return <GeneratedStudioWorkspaceNative step={step} stepVisual={stepVisual} {...props.generatedTask} freshTransfer={freshTransfer} responseMethod={props.responseMethod} hostVerdict={props.hostVerdict ? { verdict: props.hostVerdict.verdict } : null} onStuck={props.onStuck} onAnswer={props.onAnswer} awaitingNext={props.awaitingNext} onExit={props.onExit} />;
  }
  if (props.generatedTask && step.activity) {
    // The generated editor already records its method on the draft. Keep an explicit
    // local choice (including Tap) identical when the acknowledged answer is sent.
    return <GeneratedActivityWorkspaceNative step={step} stepVisual={stepVisual} {...props.generatedTask} responseMethod={props.responseMethod} onAnswer={rawProps.onAnswer} awaitingNext={props.awaitingNext} onExit={props.onExit} />;
  }
  if (step.evidenceForm && props.evidenceFormTask) {
    return (
      <EvidenceFormActivityNative
        form={step.evidenceForm}
        stepId={step.id}
        planVersion={props.evidenceFormTask.planVersion}
        work={props.evidenceFormTask.work}
        revision={props.evidenceFormTask.revision}
        readOnly={props.evidenceFormTask.readOnly}
        awaitingNext={props.awaitingNext}
        responseMethod={props.responseMethod}
        verdict={props.hostVerdict?.verdict}
        onAnswer={props.onAnswer}
        onSaveDraft={props.evidenceFormTask.saveDraft}
        onNext={props.onNext}
      />
    );
  }
  if (step.homework?.contractVersion === "homework-step/v1" && step.homework.role === "wrap_up") {
    return (
      <View testID="homework-typed-step" style={{ backgroundColor: C.card, borderRadius: 16, gap: 8, padding: 16 }}>
        <HomeworkEvidenceSummary verdict={props.hostVerdict?.verdict} />
        {(step.choices ?? []).map((choice, index) => {
          const role = step.homework?.choiceRoles?.[index];
          return role === "next_question" || role === "more_coaching" ? (
            <Pressable key={index} accessibilityRole="button" onPress={() => void props.onAnswer({ choiceIndex: index }, "tap")} disabled={props.awaitingNext} style={{ minHeight: 48, justifyContent: "center", padding: 8 }}><Text style={{ color: C.ink }}>{choice.t}</Text></Pressable>
          ) : null;
        })}
      </View>
    );
  }
  if (step.homework?.contractVersion === "homework-step/v1" && (step.homework.role === "attempt" || step.homework.role === "step_check")) {
    return (
      <HomeworkTypedStepNative
        step={step}
        homeworkTask={props.homeworkTask}
        awaitingNext={props.awaitingNext}
        verdict={props.hostVerdict?.verdict}
        onAnswer={props.onAnswer}
      />
    );
  }
  if (step.teachingModel?.mode === "stimulus") {
    const withoutStimulus = { ...step, teachingModel: undefined };
    return (
      <View style={{ gap: 12 }}>
        <WorkedModelViewNative model={step.teachingModel} tutorColor={props.tutor.color} largeText={Boolean(props.renderProfile?.largeText)} />
        <StepActivity {...props} step={withoutStimulus} />
      </View>
    );
  }
  // Read before the switch narrows `step` to `never` in the default branch.
  const stepKind: unknown = step.kind;
  if (step.subjectResponseKind) {
    return <SubjectResponse inputRef={props.subjectInputRef} key={step.id} kind={step.subjectResponseKind} disabled={props.awaitingNext}
      onCheck={text => props.onAnswer({ text }, "type")} />;
  }
  switch (step.kind) {
    case "welcome":
      return <WelcomeCard {...props} />;
    case "teach":
      // teaching-segment/v1 demonstration when the shared renderer supports
      // the model kind; otherwise the authored chunks (truthful fallback).
      if (!step.teachingModel && isRenderableTeachingSegment(step.teaching)) {
        const Studio = getTeachingStudioForSegment(step.teaching);
        if (!Studio) return <TeachCard {...props} />;
        return (
          <ServerTeachingStudio
            Studio={Studio}
            stepId={step.id}
            segmentId={step.teaching.segmentId}
            teaching={props.teaching ?? null}
            onTeachingEvent={props.onTeachingEvent}
            segment={step.teaching}
            tutorName={props.tutor.name}
            tutorColor={props.tutor.color}
            interestSlug={props.teachingInterest ?? null}
            allowPictureChange={!Boolean(props.lesson.teaching?.realization)}
            large={Boolean(props.renderProfile?.largeText)}
            reducedMotion={Boolean(props.renderProfile?.reducedMotion)}
            awaitingNext={props.awaitingNext}
            cursorKey={props.sessionId ? `${props.sessionId}:${step.id}` : null}
            onDone={() => void props.onAnswer({ acknowledged: true }, "tap")}
          />
        );
      }
      return <TeachCard {...props} />;
    case "checkin":
    case "reflect":
      return <ChoiceList {...props} unscored />;
    case "mcq":
    case "guided":
    case "exit":
      return <ChoiceList {...props} />;
    case "order":
      if (step.scene?.primitive === "code") {
        return (
          <CodeGridNative
            scene={step.scene}
            tutor={props.tutor}
            awaitingNext={props.awaitingNext}
            onAnswer={props.onAnswer}
            onLearnerEvent={props.onLearnerEvent}
            onStuck={props.onStuck}
            online={props.online}
            hostVerdict={props.hostVerdict}
            hostUnavailable={props.hostUnavailable}
            onDiscardUnverified={props.onDiscardUnverified}
            hostPending={props.hostPending}
          />
        );
      }
      return <OrderPicker {...props} />;
    case "speak":
      return <SpeakCard {...props} />;
    case "intake":
      return <IntakeCard {...props} />;
    case "move":
      return <MoveCard {...props} />;
    case "manipulate":
      if (step.scene?.scienceActivity) {
        return (
          <ScienceActivityNative
            key={step.id}
            scene={step.scene}
            learnerAgeBand={props.learnerAgeBand}
            tutor={props.tutor}
            awaitingNext={props.awaitingNext}
            onAnswer={props.onAnswer}
            onLearnerEvent={props.onLearnerEvent}
            onStuck={props.onStuck}
            online={props.online}
            hostVerdict={props.hostVerdict}
            hostUnavailable={props.hostUnavailable}
            hostPending={props.hostPending}
            onDiscardUnverified={props.onDiscardUnverified}
          />
        );
      }
      if (
        step.scene?.bandActivity &&
        canRenderBandActivity(step.scene)
      ) {
        return (
          <BandActivityNative
            key={step.id}
            scene={step.scene}
            learnerAgeBand={props.learnerAgeBand}
            singleSwitch={Boolean(props.renderProfile?.switchScan)}
            tutor={props.tutor}
            awaitingNext={props.awaitingNext}
            onAnswer={props.onAnswer}
            onLearnerEvent={props.onLearnerEvent}
            onStuck={props.onStuck}
            online={props.online}
            hostVerdict={props.hostVerdict}
            hostUnavailable={props.hostUnavailable}
            hostPending={props.hostPending}
            onDiscardUnverified={props.onDiscardUnverified}
          />
        );
      }
      // The real Expo Stage: same pure scene engine as web. Band-interface
      // scenes without a native band renderer keep the honest fallback card.
      if (step.scene && !step.scene.bandActivity && !step.scene.scienceActivity) {
        return (
          <StageSceneNative
            step={step}
            revision={props.planVersion}
            scene={step.scene}
            learnerAgeBand={props.learnerAgeBand}
            tutor={props.tutor}
            awaitingNext={props.awaitingNext}
            onAnswer={props.onAnswer}
            onLearnerEvent={props.onLearnerEvent}
            onStuck={props.onStuck}
            online={props.online}
            hostVerdict={props.hostVerdict}
            onDiscardUnverified={props.onDiscardUnverified}
          />
        );
      }
      if (step.scene?.bandActivity && !isNativeBandActivityKind(step.scene.bandActivity.kind)) {
        return <UnknownActivityCard {...props} surface="band" kind={step.scene.bandActivity.kind} />;
      }
      return <SceneFallbackCard {...props} />;
    case "pads":
      if (step.scene && step.scene.answer.kind === "echo") {
        return (
          <RhythmPadsNative
            scene={step.scene}
            tutor={props.tutor}
            awaitingNext={props.awaitingNext}
            onAnswer={props.onAnswer}
            onLearnerEvent={props.onLearnerEvent}
            onStuck={props.onStuck}
            online={props.online}
            hostVerdict={props.hostVerdict}
            hostUnavailable={props.hostUnavailable}
            hostPending={props.hostPending}
          />
        );
      }
      return <SceneFallbackCard {...props} />;
    case "ink":
      if (props.learnerStageV1 && step.scene) return <StageInkActivityNative {...props} />;
      // Real free-draw ink natively (react-native-svg + the core touch
      // responder, the ScratchPadCanvasNative pattern). Unscored by contract:
      // ink scenes carry `answer: { kind: "none" }`, so "I'm done ✨" submits
      // the same acknowledge payload the server lands as accepted. A scene-less
      // ink step (authoring gap) still falls back honestly.
      if (step.scene) {
        return (
          <InkCanvasNative
            step={step}
            scene={step.scene}
            tutor={props.tutor}
            awaitingNext={props.awaitingNext}
            prompt={promptFor(step, props.renderProfile) || step.scene.prompt}
            largeText={Boolean(props.renderProfile?.largeText)}
            onAnswer={props.onAnswer}
            onLearnerEvent={props.onLearnerEvent}
          />
        );
      }
      return <SceneFallbackCard {...props} />;
    case "story":
      return (
        <StoryStepPanelNative
          step={step}
          tutor={props.tutor}
          largeText={Boolean(props.renderProfile?.largeText)}
          reducedChoices={Boolean(props.renderProfile?.reducedChoices)}
          awaitingNext={props.awaitingNext}
          pickMode={responseInputMode(props.responseMethod)}
          onAnswer={(response, inputMode) => void props.onAnswer(response, inputMode)}
          onReadAloud={(text) => speak(text)}
        />
      );
    case "game":
      return (
        <GameStepPanelNative
          step={step}
          tutor={props.tutor}
          largeText={Boolean(props.renderProfile?.largeText)}
          reducedChoices={Boolean(props.renderProfile?.reducedChoices)}
          awaitingNext={props.awaitingNext}
          pickMode={responseInputMode(props.responseMethod)}
          onAnswer={(response, inputMode) => void props.onAnswer(response, inputMode)}
        />
      );
    default:
      return <UnknownActivityCard {...props} surface="step" kind={stepKind} />;
  }
}

function HomeworkTypedStepNative({
  step,
  homeworkTask,
  awaitingNext,
  verdict,
  onAnswer,
}: {
  step: Step;
  homeworkTask?: NonNullable<StepActivityProps["homeworkTask"]>;
  awaitingNext: boolean;
  verdict?: AnswerResponse;
  onAnswer: StepActivityProps["onAnswer"];
}) {
  const t = useTranslations("learner.lesson.homeworkStage");
  const homework = step.homework!;
  const [text, setText] = React.useState("");
  const [selectedChoice, setSelectedChoice] = React.useState<number | null>(null);
  const [selectedPartId, setSelectedPartId] = React.useState("");
  const [action, setAction] = React.useState<"test" | "annotate" | "revise">(() => homework.check?.actions[0] ?? "test");
  const parts = homeworkTask?.attemptWork?.parts ?? [];
  const currentRevisionStale = Boolean(
    homeworkTask?.current &&
    homeworkTask.current.workStepId === homework.check?.workStepId &&
    homeworkTask.current.revision !== homeworkTask.attemptRevision,
  );
  React.useEffect(() => {
    if (currentRevisionStale) setSelectedPartId("");
  }, [currentRevisionStale, homeworkTask?.current?.revision, homeworkTask?.current?.workStepId]);
  const partLabel = (part: LearnerWork["parts"][number]) =>
    part.kind === "typed_step" || part.kind === "edit" ? part.text : part.kind === "selection" ? part.ids.join(", ") : part.kind;
  const evidence = verdict?.homeworkEvidence;
  const status = evidence?.status;
  const makeWork = (workParts: LearnerWork["parts"], disposition: LearnerWork["disposition"] = "response") => ({
    binding: { planVersion: homeworkTask?.planVersion ?? 0 },
    baseRevision: homeworkTask?.revision ?? 0,
    value: { contractVersion: "learner-work/v1" as const, disposition, responseMode: workParts.some((part) => part.kind === "typed_step" || part.kind === "edit") ? "type" as const : "tap" as const, parts: workParts, stimulus: null },
  });
  const typedParts = () => {
    const typed = text.split(/\n+/).map((line) => line.trim()).filter(Boolean).map((line, index) => ({
      kind: "typed_step" as const, id: `typed-${step.id}-${index + 1}`, text: line,
    }));
    return [...typed, ...(selectedChoice === null ? [] : [{
      kind: "selection" as const, id: `choice-${step.id}`, surfaceId: `${step.id}:choices`, ids: [`choice-${selectedChoice}`],
    }])];
  };
  const refusalCopy: Record<string, string> = {
    stale_work_revision: t("staleWork"),
    unknown_work_step: t("unknownWork"),
    step_check_action_not_offered: t("actionUnavailable"),
    invalid_step_check: t("invalidCheck"),
  };
  const submitAttempt = (choiceIndex?: number, paper = false, defer = false) => {
    const response = {
      ...(choiceIndex !== undefined ? { choiceIndex } : {}),
      ...(paper ? { finishOnPaper: true } : {}),
      ...(!paper && !defer && text.trim() ? { text } : {}),
    };
    const work = defer ? makeWork([], "skipped") : paper ? undefined : makeWork(typedParts());
    void onAnswer(response, !paper && !defer && text.trim() ? "type" : "tap", work ? { work } : undefined);
  };
  const check = () => {
    const selected = parts.find((part) => part.id === selectedPartId);
    const revision = homeworkTask?.attemptSubmitted && selected ? homeworkTask.attemptRevision : undefined;
    const partId = revision === undefined ? undefined : selected?.id;
    const response = { check: { action, ...(partId ? { partId, workRevision: revision } : {}) }, ...(text.trim() ? { text } : {}) };
    const work = action === "revise" && partId ? makeWork([{ kind: "edit", id: `edit-${partId}`, targetId: partId, text }]) : undefined;
    void onAnswer(response, text.trim() ? "type" : "tap", work ? { work } : undefined);
  };
  return (
    <View testID="homework-typed-step" style={{ backgroundColor: C.card, borderColor: C.primaryBorderLight, borderRadius: 16, borderWidth: 1, gap: 12, padding: 16 }}>
      {homework.role === "attempt" ? (
        <>
          <Text style={{ color: C.ink, fontFamily: FONT.adultBold }}>{t("workLabel")}</Text>
          <TextInput testID="homework-work-input" multiline value={text} onChangeText={setText} editable={!awaitingNext} accessibilityLabel={t("workLabel")} style={{ minHeight: 100, borderColor: C.border, borderRadius: 12, borderWidth: 1, padding: 12, color: C.ink }} />
          {(step.choices ?? []).map((choice, index) => homework.choiceRoles?.[index] === "sheet_option" ? (
            <Pressable key={index} accessibilityRole="button" accessibilityState={{ selected: selectedChoice === index }} onPress={() => setSelectedChoice(selectedChoice === index ? null : index)} disabled={awaitingNext} style={{ minHeight: 48, justifyContent: "center", padding: 8 }}>
              <Text style={{ color: C.ink }}>{choice.t}</Text>
            </Pressable>
          ) : null)}
          <Pressable testID="homework-submit-work" accessibilityRole="button" onPress={() => submitAttempt(selectedChoice ?? undefined)} disabled={awaitingNext} style={[s.primaryBtn, awaitingNext && s.btnDisabled]}><PrimaryCtaLabel label={t("submitWork")} /></Pressable>
          {(step.choices ?? []).map((choice, index) => {
            const role = homework.choiceRoles?.[index];
            return role === "work_here" ? (
              <Pressable key={index} accessibilityRole="button" onPress={() => submitAttempt(index)} disabled={awaitingNext} style={{ minHeight: 48, justifyContent: "center", padding: 8 }}><Text style={{ color: C.ink }}>{choice.t}</Text></Pressable>
            ) : role === "finish_on_paper" || role === "defer" ? (
              <Pressable key={index} accessibilityRole="button" onPress={() => submitAttempt(index, role === "finish_on_paper", role === "defer")} disabled={awaitingNext} style={{ minHeight: 48, justifyContent: "center", padding: 8 }}><Text style={{ color: C.ink }}>{choice.t}</Text></Pressable>
            ) : null;
          })}
        </>
      ) : (
        <>
          <Text style={{ color: C.ink, fontFamily: FONT.adultBold }}>{t("actionLabel")}</Text>
          {(homework.check?.actions ?? []).map((value) => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: action === value }} onPress={() => setAction(value)} disabled={awaitingNext} style={{ minHeight: 48, justifyContent: "center", padding: 8 }}><Text style={{ color: C.ink }}>{t(value)}</Text></Pressable>)}
          {homeworkTask?.attemptSubmitted && parts.length ? (
            <>
              <Text style={{ color: C.ink }}>{t("savedPart")}</Text>
              {parts.map((part) => <Pressable key={part.id} accessibilityRole="button" accessibilityState={{ selected: selectedPartId === part.id }} onPress={() => setSelectedPartId(part.id)} disabled={awaitingNext || currentRevisionStale} style={{ minHeight: 48, justifyContent: "center", padding: 8 }}><Text style={{ color: C.ink }}>{partLabel(part)}</Text></Pressable>)}
            </>
          ) : <Text style={{ color: C.ink }}>{t("paperAttempt")}</Text>}
          <TextInput testID="homework-check-text" multiline value={text} onChangeText={setText} editable={!awaitingNext} accessibilityLabel={t(action === "revise" ? "revisionLabel" : "checkTextLabel")} style={{ minHeight: 96, borderColor: C.border, borderRadius: 12, borderWidth: 1, padding: 12, color: C.ink }} />
          <Pressable testID="homework-check-submit" accessibilityRole="button" onPress={check} disabled={awaitingNext || (action === "revise" && !parts.some((part) => part.id === selectedPartId))} style={[s.primaryBtn, awaitingNext && s.btnDisabled]}><PrimaryCtaLabel label={t("checkWork")} /></Pressable>
        </>
      )}
      {homeworkTask?.errorCode && refusalCopy[homeworkTask.errorCode] ? <Text accessibilityRole="alert">{refusalCopy[homeworkTask.errorCode]}</Text> : null}
      {status ? <Text accessibilityRole="text" testID="homework-evidence-status">{t(`status.${status}`)}</Text> : null}
      {verdict?.feedback ? <Text accessibilityRole="text">{verdict.feedback}</Text> : null}
      {(status === "answer_requested" || status === "step_needed") && evidence?.coaching?.question ? <Text accessibilityRole="text">{evidence.coaching.question}</Text> : null}
      {verdict?.workReceipt?.status === "independent" ? <Text accessibilityRole="text">{t("independent")}</Text> : null}
    </View>
  );
}

function HomeworkEvidenceSummary({ verdict }: { verdict: unknown }) {
  const t = useTranslations("learner.lesson.homeworkStage");
  const response = verdict as {
    homeworkEvidence?: { status?: string; coaching?: { question?: string | null } | null } | null;
    feedback?: string | null;
    workReceipt?: { status?: string } | null;
  } | null;
  const evidence = response?.homeworkEvidence;
  const status = evidence?.status;
  return (
    <>
      {status ? <Text accessibilityRole="text" testID="homework-evidence-status">{t(`status.${status}`)}</Text> : null}
      {response?.feedback ? <Text accessibilityRole="text">{response.feedback}</Text> : null}
      {(status === "answer_requested" || status === "step_needed") && evidence?.coaching?.question ? <Text accessibilityRole="text">{evidence.coaching.question}</Text> : null}
      {response?.workReceipt?.status === "independent" ? <Text accessibilityRole="text">{t("independent")}</Text> : null}
    </>
  );
}

/** Unscored authored ink scene: the explicit Done keeps its installed acknowledge contract. */
function StageInkActivityNative(props: StepActivityProps) {
  const t = useTranslations("learnerStageCanvas");
  const stage = useTranslations("learnerStageRuntime");
  const [open, setOpen] = React.useState(false);
  const preferences = { theme: "light", band: "middle", reducedMotion: true, quiet: true, soundEnabled: false, hapticsEnabled: false, dir: "ltr" } as const;
  return <View><Pressable accessibilityRole="button" accessibilityLabel={t("scratchpad")} onPress={() => setOpen(true)} style={{ minHeight: 56, minWidth: 56 }}><Text style={{ color: C.ink, fontFamily: "DMSans_400Regular", fontSize: 16, lineHeight: 24 }}>{t("scratchpad")}</Text></Pressable><StageScratchpadNative open={open} onClose={() => setOpen(false)} preferences={preferences} />{props.step.scene?.answer.kind === "none" && <Pressable accessibilityRole="button" accessibilityLabel={stage("submit")} onPress={() => void props.onAnswer({ sceneResponse: {} }, "tap")} style={{ minHeight: 56, minWidth: 56 }}><Text style={{ color: C.ink, fontFamily: "DMSans_400Regular", fontSize: 16, lineHeight: 24 }}>{stage("submit")}</Text></Pressable>}</View>;
}

function promptFor(step: Step, renderProfile: RenderProfile | null): string {
  return isolateMathRuns((renderProfile?.simplifiedCopy && step.simplePrompt) || step.prompt);
}

function WelcomeCard({ lesson, renderProfile, awaitingNext, onAnswer, onNext, onExit, explainerSlot, lessonGoal, curriculumSource, tutor }: StepActivityProps) {
  const t = useTranslations("learner.lesson");
  const tg = useTranslations("learner.lesson.goal");
  const tb = useTranslations("bridge");
  const start = () => {
    if (awaitingNext) return;
    void onAnswer({ acknowledged: true }, "tap").then(onNext);
  };
  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>{t("todayWeLearn", { title: lesson.title })}</Text>
      {/* WS8 E — today's goal in learner words; the warm-up chip is the ONLY
          learner-visible trace of a prerequisite bridge. Server-provided;
          absent = unchanged card. No grade labels, ever. */}
      {lessonGoal ? (
        <View style={s.goalCard} testID="lesson-goal-card" accessibilityLabel={tg("label")}>
          <Text style={s.goalLabel}>{tg("label")}</Text>
          {/* FX07: class claim only for a server-bound target/bridge serve (web parity). */}
          {(() => {
            const aligned = classAlignmentOf(curriculumSource, goalObjectiveRole(lessonGoal));
            return aligned ? (
              <Text style={s.goalSupports} testID="lesson-goal-class">
                {tg(aligned === "target" ? "fromClass" : "towardClass")}
              </Text>
            ) : null;
          })()}
          {/* B23/C1: a practice serve names the SERVED lesson's own goal with
              a Practice label; the planner objective never renders above a
              lesson that teaches something else (web parity). */}
          {(lessonGoal as { kind?: string }).kind === "probe" ? (
            <>
              <Text style={s.goalText} testID="lesson-goal-probe">{tg("probe", { tutor: tutor.name })}</Text>
              <Text style={s.goalWarmUp} testID="lesson-goal-probe-note">{tg("probeNote", { tutor: tutor.name })}</Text>
            </>
          ) : lessonGoal.kind === "practice" ? (
            <>
              <Text style={s.goalText} testID="lesson-goal-practice">{tg("practice", { title: lessonGoal.goal })}</Text>
              <Text style={s.goalSupports} testID="lesson-goal-practice-note">{tg("practiceNote")}</Text>
            </>
          ) : (
            <Text style={s.goalText}>{lessonGoal.goal}</Text>
          )}
          {lessonGoal.warmUp ? <Text style={s.goalWarmUp} testID="lesson-warmup-chip">✦ {tg("warmUp", { skill: lessonGoal.warmUp })}</Text> : null}
          {/* D08: the server's bridgeKind names what the bridge IS (learner words). */}
          {lessonGoal.bridgeKind === "foundation" ? (
            <Text style={s.goalWarmUp} testID="lesson-bridge-foundation">
              {tb("learner.foundation.title")} {lessonGoal.plannedSessions ? tb("learner.foundation.body", { low: lessonGoal.plannedSessions.low, high: lessonGoal.plannedSessions.high }) : null}
            </Text>
          ) : lessonGoal.bridgeKind === "warmup" ? (
            <Text style={s.goalWarmUp} testID="lesson-bridge-warmup">{tb("learner.warmup.body")}</Text>
          ) : null}
          {lessonGoal.supports.length ? (
            <Text style={s.goalSupports}>{lessonGoal.supports.map((k) => tg(`supports.${k}`)).join(" · ")}</Text>
          ) : null}
        </View>
      ) : null}
      {renderProfile?.brainLine ? <Text style={s.brainLine}>{renderProfile.brainLine}</Text> : null}
      <Text style={s.sectionHead}>{t("alreadyKnow")}</Text>
      {lesson.already.map((line) => (
        <Text key={line} style={s.bodyLine}>• {line}</Text>
      ))}
      <Text style={s.sectionHead}>{t("byEnd")}</Text>
      <Text style={s.bodyLine}>{lesson.byEnd}</Text>
      <Text style={s.sectionHead}>{t("whyItMatters")}</Text>
      <Text style={s.bodyLine}>{lesson.why}</Text>
      {/* Pre-lesson explainer (ADR 0017): between the welcome content and
          the actions (design §4). Absent = feature off = unchanged card. */}
      {explainerSlot}
      <ScanTarget onActivate={start} label={t("startLesson")} enabled={!awaitingNext} radius={RADIUS.md}>
        <Pressable
          onPress={start}
          disabled={awaitingNext}
          accessibilityRole="button"
          testID="lesson-start"
          style={[s.primaryBtn, awaitingNext && s.btnDisabled]}
        >
          <PrimaryCtaLabel label={t("startLesson")} />
        </Pressable>
      </ScanTarget>
      <ScanTarget onActivate={onExit} label={t("notToday")} radius={RADIUS.md}>
        <Pressable onPress={onExit} accessibilityRole="button" style={s.ghostBtn}>
          <Text style={s.ghostBtnText}>{t("notToday")}</Text>
        </Pressable>
      </ScanTarget>
    </View>
  );
}

/**
 * teaching-runtime/v1 (native): feeds the server's picture (its pick or the
 * learner's saved choice) and demonstration cursor into a teaching studio,
 * and reports the learner's moves back as unscored teaching events, so
 * another device continues where they were. Studios that ignore the cursor
 * props simply are not synced.
 */
function ServerTeachingStudio({
  Studio,
  stepId,
  segmentId,
  teaching,
  onTeachingEvent,
  interestSlug,
  ...rest
}: TeachingStudioNativeProps & {
  Studio: React.ComponentType<TeachingStudioNativeProps>;
  stepId: string;
  segmentId: string;
  teaching: TeachingWire | null;
  onTeachingEvent?: StepActivityProps["onTeachingEvent"];
}) {
  const serverPicture = teaching?.teachingVariant ?? null;
  const serverCursor = teaching?.teachingCursor?.stepId === stepId ? teaching.teachingCursor : null;
  const lastVariant = React.useRef<string | undefined>(serverCursor?.variant ?? serverPicture?.variantId);
  const onCursorChange = React.useCallback(
    (c: { stage: string; beat: number; variant?: string }) => {
      if (!onTeachingEvent) return;
      onTeachingEvent("teaching_cursor", stepId, { segmentId, stage: c.stage, beat: c.beat, ...(c.variant ? { variant: c.variant } : {}) });
      if (c.variant && lastVariant.current && c.variant !== lastVariant.current) {
        onTeachingEvent("teaching_variant_chosen", stepId, { segmentId, variantId: c.variant });
      }
      if (c.variant) lastVariant.current = c.variant;
    },
    [onTeachingEvent, segmentId, stepId],
  );
  return (
    <TeachingTelemetryProvider stepId={stepId} onTeachingEvent={onTeachingEvent}>
      <Studio
        {...rest}
        interestSlug={serverPicture ? interestSlugForTeachingVariant(serverPicture.variantId) : interestSlug}
        teachingVariantSource={serverPicture?.source}
        serverVariant={serverPicture?.variantId}
        initialCursor={serverCursor ? { stage: serverCursor.stage, beat: serverCursor.beat, variant: serverCursor.variant ?? (serverPicture?.source === "learner_choice" ? serverPicture.variantId : null) } : null}
        onCursorChange={onCursorChange}
      />
    </TeachingTelemetryProvider>
  );
}

function TeachCard(props: StepActivityProps) {
  const { step, renderProfile, awaitingNext, onAnswer, tutor } = props;
  const t = useTranslations("learner.lesson");
  const tTeachingRuntime = useTranslations("teachingRuntime");
  const chunks = step.chunks ?? [];
  const paged = Boolean(renderProfile?.chunking) && chunks.length > 1;
  const [page, setPage] = React.useState(0);
  const isLast = !paged || page >= chunks.length - 1;
  const large = Boolean(renderProfile?.largeText);
  const prompt = cardPrompt(props);
  const advance = () => {
    if (awaitingNext) return;
    if (!isLast) { setPage((p) => p + 1); return; }
    void onAnswer({ acknowledged: true }, "tap");
  };
  return (
    <View style={s.card}>
      {step.title ? <Text style={s.cardTitle}>{step.title}</Text> : null}
      {props.lesson.teaching?.realization ? <Text testID="teaching-picture-chosen" style={s.smallStep}>{tTeachingRuntime("pictureChosenForYou")}</Text> : null}
      {prompt ? <Text style={[s.bodyLine, large && s.largeText]}>{prompt}</Text> : null}
      {step.teachingModel?.mode === "demonstration" ? <WorkedModelViewNative model={step.teachingModel} tutorColor={tutor.color} largeText={large} /> : null}
      {paged ? (
        <>
          <Text style={s.smallStep}>{t("smallStep", { current: page + 1, total: chunks.length })}</Text>
          <Text style={[s.bodyLine, large && s.largeText]}>{chunks[page]}</Text>
        </>
      ) : (
        chunks.map((chunk) => <Text key={chunk} style={[s.bodyLine, large && s.largeText]}>{chunk}</Text>)
      )}
      {step.vocab?.length ? (
        <View style={s.vocabRow}>
          <Text style={s.sectionHead}>{t("wordsOfDay")}</Text>
          <View style={s.chipRow}>{step.vocab.map((w) => <View key={w} style={s.vocabChip}><Text style={s.vocabChipText}>{w}</Text></View>)}</View>
        </View>
      ) : null}
      {/* Cross-domain bridge try-it (unscored): shown once the model is read. */}
      {step.bridgeTool && isLast ? <BridgeToolNative tool={step.bridgeTool} tutor={tutor} largeText={large} /> : null}
      <ScanTarget onActivate={advance} label={isLast ? t("gotItNext") : t("next")} enabled={!awaitingNext} radius={RADIUS.md}>
        <Pressable
          onPress={advance}
          disabled={awaitingNext}
          accessibilityRole="button"
          testID="lesson-advance"
          style={[s.primaryBtn, awaitingNext && s.btnDisabled]}
        >
          <PrimaryCtaLabel label={isLast ? t("gotItNext") : t("next")} />
        </Pressable>
      </ScanTarget>
    </View>
  );
}

function ChoiceList(props: StepActivityProps & { unscored?: boolean }) {
  const { step, renderProfile, phase, awaitingNext, reveal, onAnswer, unscored } = props;
  const { confirmBeforeSubmit: profileConfirmBeforeSubmit } = useLearnerProfile();
  const confirmBeforeSubmit = Boolean(props.confirmBeforeSubmit ?? profileConfirmBeforeSubmit);
  const t = useTranslations("learner.lesson");
  const all = step.choices ?? [];
  const reducedOn = !unscored && Boolean(renderProfile?.reducedChoices);
  const indexes = reducedOn && step.reduced?.length ? step.reduced.filter((i) => i >= 0 && i < all.length) : all.map((_, i) => i);
  const [picked, setPicked] = React.useState<number | null>(null);
  const [pendingChoice, setPendingChoice] = React.useState<number | null>(null);
  React.useEffect(() => {
    setPendingChoice(null);
  }, [step.id, awaitingNext]);
  const large = Boolean(renderProfile?.largeText);
  const support = phase === "support";
  // Verdict styling comes from the PHASE the server's verdict set plus the
  // learner's own pick; the solve-together highlight set is only what the
  // server revealed on THIS verdict (web ChoiceGrid parity). Nothing revealed,
  // or any other phase, means nothing highlights and nothing dims.
  const revealed = support && !unscored && reveal?.choiceIndexes?.length ? new Set(reveal.choiceIndexes) : null;
  const prompt = cardPrompt(props);
  const confirmPending = () => {
    if (pendingChoice === null || awaitingNext || support) return;
    const choiceIndex = pendingChoice;
    setPendingChoice(null);
    setPicked(choiceIndex);
    void onAnswer({ choiceIndex }, "tap");
  };
  const cancelPending = () => {
    setPendingChoice(null);
  };
  const pendingLabel = pendingChoice !== null ? all[pendingChoice]?.t ?? "" : "";
  return (
    <View style={s.card}>
      {prompt ? <Text style={[s.cardPrompt, large && s.largeText]}>{prompt}</Text> : null}
      {!props.hideVisual ? <StepVisualView step={step} /> : null}
      <View style={s.choiceWrap}>
        {indexes.map((i) => {
          const choice = all[i];
          const isPicked = picked === i;
          const isPending = confirmBeforeSubmit && pendingChoice === i && !awaitingNext && !support;
          const correct = !unscored && ((phase === "right" && isPicked) || (revealed?.has(i) ?? false));
          const wrong = !unscored && phase === "wrong" && isPicked;
          const dimmed = revealed != null && !revealed.has(i);
          const acceptedPick = Boolean(unscored) && isPicked && (phase === "accepted" || awaitingNext);
          const pick = () => {
            if (awaitingNext || support) return;
            if (confirmBeforeSubmit) {
              setPendingChoice(i);
              return;
            }
            setPicked(i);
            void onAnswer({ choiceIndex: i }, "tap");
          };
          return (
            // AAC input (WS5): each choice is a switch-scan target, so a
            // scanning learner selects it through the SAME handler a tap uses.
            // Inoperable choices (awaiting Next / solve-together) leave the
            // scan cycle. With scanning off, ScanTarget renders untouched.
            <ScanTarget key={`${step.id}-${i}`} onActivate={pick} label={choice.t} enabled={!awaitingNext && !support}>
              <Pressable
                onPress={pick}
                disabled={awaitingNext}
                accessibilityRole="button"
                accessibilityState={{ selected: isPicked || isPending, disabled: awaitingNext }}
                // E2E hook: positional only. The Maestro journey answers like
                // a learner and lets the server ladder decide; no id may name
                // the right answer, because the client no longer knows it.
                testID={`lesson-choice-${i}`}
                accessibilityLabel={`${choice.t}${correct ? `. ${t("a11y.choiceCorrect")}` : wrong ? `. ${t("a11y.choiceTryAgain")}` : ""}`}
                style={[
                  s.choice,
                  (isPicked || isPending) && s.choicePicked,
                  (correct || acceptedPick) && s.choiceCorrect,
                  wrong && s.choiceWrong,
                  dimmed && s.choiceDim,
                ]}
              >
                <Text style={[s.choiceText, large && s.largeText]}>
                  {choice.e ? `${choice.e} ` : ""}{choice.t}
                </Text>
              </Pressable>
            </ScanTarget>
          );
        })}
      </View>
      {confirmBeforeSubmit && pendingChoice !== null && !awaitingNext && !support ? (
        <View style={s.confirmBar} testID="choice-confirm-bar" accessibilityLiveRegion="polite">
          <Text style={[s.confirmPrompt, large && s.largeText]}>
            {t("confirmSubmit.selectedPrompt", { choice: pendingLabel })}
          </Text>
          <View style={s.confirmActions}>
            <ScanTarget onActivate={cancelPending} label={t("confirmSubmit.changeChoice")} enabled>
              <Pressable
                onPress={cancelPending}
                accessibilityRole="button"
                accessibilityLabel={t("confirmSubmit.changeChoice")}
                testID="choice-confirm-cancel"
                style={s.confirmCancelBtn}
              >
                <Text style={s.confirmCancelText}>{t("confirmSubmit.changeChoice")}</Text>
              </Pressable>
            </ScanTarget>
            <ScanTarget onActivate={confirmPending} label={t("confirmSubmit.confirmAction")} enabled>
              <Pressable
                onPress={confirmPending}
                accessibilityRole="button"
                accessibilityLabel={t("confirmSubmit.confirmAction")}
                testID="choice-confirm-submit"
                style={s.confirmSubmitBtn}
              >
                <Text style={s.confirmSubmitText}>{t("confirmSubmit.confirmAction")}</Text>
              </Pressable>
            </ScanTarget>
          </View>
        </View>
      ) : null}
    </View>
  );
}

/**
 * `move` steps (design handoff): real movements, learner-paced, a tap
 * counter and NEVER a timer. Star slots fill per tap; reaching the target
 * submits `{ count }`, movement has no failure state.
 */
function MoveCard(props: StepActivityProps) {
  const { step, renderProfile, awaitingNext, onAnswer } = props;
  const t = useTranslations("learner.lesson");
  const target = step.moves ?? 1;
  const [count, setCount] = React.useState(0);
  const submittedRef = React.useRef(false);
  const large = Boolean(renderProfile?.largeText);
  const prompt = cardPrompt(props);
  const tap = () => {
    if (awaitingNext || submittedRef.current) return;
    const next = Math.min(target, count + 1);
    setCount(next);
    if (next >= target) {
      submittedRef.current = true;
      void onAnswer({ count: next }, "tap");
    }
  };
  return (
    <View style={s.card}>
      {prompt ? <Text style={[s.cardPrompt, large && s.largeText]}>{prompt}</Text> : null}
      <ScanTarget onActivate={tap} label={t("moveButton")} enabled={!awaitingNext}>
        <Pressable
          onPress={tap}
          disabled={awaitingNext}
          accessibilityRole="button"
          testID="lesson-move"
          accessibilityLabel={`${t("moveButton")}. ${t("a11y.moveProgress", { done: count, total: target })}`}
          style={[s.moveBtn, awaitingNext && s.btnDisabled]}
        >
          <Text style={s.moveBtnText}>{t("moveButton")}</Text>
        </Pressable>
      </ScanTarget>
      <View style={s.moveStars} accessibilityLabel={t("a11y.moveProgress", { done: count, total: target })}>
        {Array.from({ length: target }, (_, i) => (
          <View key={i} style={[s.moveStar, i < count && s.moveStarDone]}>
            <Text style={{ fontSize: 20 }}>{i < count ? "⭐" : ""}</Text>
          </View>
        ))}
      </View>
      <Text style={s.smallStep}>{t("movePace")}</Text>
    </View>
  );
}

/**
 * Scene-backed steps on mobile (manipulate / pads / ink): the fallback
 * offers what the device CAN play, choice answers as chips, count answers
 * as numeric entry, unscored scenes as an acknowledgement, and the server
 * evaluates the same deterministic rule; nothing here invents pedagogy or
 * fabricates progress. Scenes whose manipulation needs the full Stage
 * (placement/echo/goal/values, a band kind without a native renderer) say
 * so honestly and offer Save & exit: nothing is submitted, so the learner is
 * never scored for work this device cannot render (A06). Every seed scene
 * has a native renderer (P7StepActivity.test.tsx proves it), so this is a
 * guard for new content, not a lesson path.
 */
function SceneFallbackCard({ step, renderProfile, phase, awaitingNext, reveal, onAnswer, onExit, responseInterpretation }: StepActivityProps) {
  const t = useTranslations("learner.lesson");
  const scene = step.scene;
  const answer = scene?.answer;
  const [picked, setPicked] = React.useState<number | null>(null);
  const [entry, setEntry] = React.useState("");
  const entryRef = React.useRef<TextInput>(null);
  const clarificationStatus =
    responseInterpretation?.version === "numeric-interpretation/v1" &&
    responseInterpretation.status !== "valid"
      ? responseInterpretation.status
      : null;
  React.useEffect(() => {
    if (clarificationStatus) entryRef.current?.focus();
  }, [clarificationStatus]);
  const large = Boolean(renderProfile?.largeText);
  const prompt = promptFor(step, renderProfile) || scene?.prompt || "";
  const support = phase === "support";

  if (answer?.kind === "choice") {
    const question = answer.question;
    // The right option is known here ONLY through the support verdict's
    // reveal (the scene evaluator compares options as strings, so match the
    // same way); phase + pick drive the right/retry treatment, as in
    // ChoiceList.
    const revealedValue = support && reveal?.sceneResponse?.value !== undefined ? String(reveal.sceneResponse.value) : null;
    return (
      <View style={s.card}>
        <Text style={[s.cardPrompt, large && s.largeText]}>{prompt}</Text>
        {question ? <Text style={s.smallStep}>{question}</Text> : null}
        <View style={s.choiceWrap}>
          {answer.options.map((option, i) => {
            const isPicked = picked === i;
            const revealedHere = revealedValue !== null && String(option) === revealedValue;
            const correct = (phase === "right" && isPicked) || revealedHere;
            const wrong = phase === "wrong" && isPicked;
            const dimmed = revealedValue !== null && !revealedHere;
            const pick = () => {
              if (awaitingNext || support) return;
              setPicked(i);
              void onAnswer({ sceneResponse: { value: option } }, "tap");
            };
            return (
              <ScanTarget key={`${step.id}-${i}`} onActivate={pick} label={String(option)} enabled={!awaitingNext && !support}>
                <Pressable
                  onPress={pick}
                  disabled={awaitingNext}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isPicked, disabled: awaitingNext }}
                  testID={`lesson-scene-choice-${i}`}
                  accessibilityLabel={`${option}${correct ? `. ${t("a11y.choiceCorrect")}` : wrong ? `. ${t("a11y.choiceTryAgain")}` : ""}`}
                  style={[s.choice, isPicked && s.choicePicked, correct && s.choiceCorrect, wrong && s.choiceWrong, dimmed && s.choiceDim]}
                >
                  <Text style={[s.choiceText, large && s.largeText]}>{String(option)}</Text>
                </Pressable>
              </ScanTarget>
            );
          })}
        </View>
      </View>
    );
  }

  if (answer?.kind === "count" || answer?.kind === "range") {
    const submitEntry = () => {
      if (entry === "" || awaitingNext) return;
      void onAnswer({ sceneResponse: { value: entry } }, "tap");
    };
    return (
      <View style={s.card}>
        <Text style={[s.cardPrompt, large && s.largeText]}>{prompt}</Text>
        <TextInput
          ref={entryRef}
          value={entry}
          onChangeText={setEntry}
          keyboardType="decimal-pad"
          editable={!awaitingNext}
          accessibilityLabel={t("stage.myAnswer")}
          style={s.sceneEntry}
        />
        <ScanTarget
          onActivate={submitEntry}
          label={t("stage.check")}
          enabled={entry !== "" && !awaitingNext}
          radius={RADIUS.md}
        >
          <Pressable
            onPress={submitEntry}
            disabled={entry === "" || awaitingNext}
            accessibilityRole="button"
            style={[s.primaryBtn, (entry === "" || awaitingNext) && s.btnDisabled]}
          >
            <PrimaryCtaLabel label={t("stage.check")} />
          </Pressable>
        </ScanTarget>
      </View>
    );
  }

  if (answer?.kind === "none") {
    const acknowledge = () => {
      if (awaitingNext) return;
      void onAnswer({ sceneResponse: {} }, "tap");
    };
    return (
      <View style={s.card}>
        <Text style={[s.cardPrompt, large && s.largeText]}>{prompt}</Text>
        <ScanTarget onActivate={acknowledge} label={t("next")} enabled={!awaitingNext} radius={RADIUS.md}>
          <Pressable
            onPress={acknowledge}
            disabled={awaitingNext}
            accessibilityRole="button"
            testID="lesson-scene-attest"
            style={[s.primaryBtn, awaitingNext && s.btnDisabled]}
          >
            <PrimaryCtaLabel label={t("next")} />
          </Pressable>
        </ScanTarget>
      </View>
    );
  }

  // placement / echo / goal / values (or a band kind with no native renderer):
  // the manipulation needs the full Stage. Say so and offer Save & exit, so
  // the learner resumes on a bigger screen. Nothing is submitted: an empty
  // response would be scored wrong and dent mastery for work this device
  // cannot render, and expected values are never on the wire (A06).
  return (
    <View style={s.card}>
      <Text style={[s.cardPrompt, large && s.largeText]}>{prompt}</Text>
      <Text style={s.smallStep}>{t("sceneNeedsStage")}</Text>
      <ScanTarget onActivate={onExit} label={t("saveAndExit")} enabled={!awaitingNext} radius={RADIUS.md}>
        <Pressable
          onPress={onExit}
          disabled={awaitingNext}
          accessibilityRole="button"
          accessibilityState={{ disabled: awaitingNext }}
          testID="lesson-scene-save-exit"
          style={[s.primaryBtn, awaitingNext && s.btnDisabled]}
        >
          <PrimaryCtaLabel label={t("saveAndExit")} />
        </Pressable>
      </ScanTarget>
    </View>
  );
}

function OrderPicker(props: StepActivityProps) {
  const arrow = useArrow();
  const { step, renderProfile, awaitingNext, phase, reveal, onAnswer } = props;
  const t = useTranslations("learner.lesson");
  const items = step.items ?? [];
  const [picks, setPicks] = React.useState<number[]>([]);
  const large = Boolean(renderProfile?.largeText);
  const done = picks.length === items.length && items.length > 0;
  const prompt = cardPrompt(props);
  // The right order is never on the wire step (A06); solve-together lists
  // only what the server revealed on this verdict (web OrderList parity).
  const revealOrder = phase === "support" && reveal?.order?.length ? reveal.order : null;
  const reset = () => { if (!awaitingNext) setPicks([]); };
  const submitOrder = () => { if (done && !awaitingNext) void onAnswer({ order: picks }, "tap"); };
  return (
    <View style={s.card}>
      {prompt ? <Text style={[s.cardPrompt, large && s.largeText]}>{prompt}</Text> : null}
      <Text style={s.smallStep}>{t("tapToPlace")}</Text>
      <View style={s.choiceWrap}>
        {items.map((item, i) => {
          const pos = picks.indexOf(i);
          const label = `${item.e ? `${item.e} ` : ""}${item.t}`;
          const place = () => {
            if (awaitingNext || phase === "support") return;
            setPicks((prev) => (prev.includes(i) ? prev.filter((p) => p !== i) : [...prev, i]));
          };
          return (
            // AAC input parity with ChoiceList: every order item is reachable
            // by the scanner and by the platform switch pathway, and leaves the
            // cycle while it cannot be operated.
            <ScanTarget key={`${step.id}-${i}`} onActivate={place} label={label} enabled={!awaitingNext && phase !== "support"}>
              <Pressable
                onPress={place}
                disabled={awaitingNext}
                accessibilityRole="button"
                accessibilityState={{ selected: pos >= 0 }}
                style={[s.choice, pos >= 0 && s.choicePicked]}
              >
                <Text style={[s.choiceText, large && s.largeText]}>
                  {pos >= 0 ? `${pos + 1}. ` : ""}{item.e ? `${item.e} ` : ""}{item.t}
                </Text>
              </Pressable>
            </ScanTarget>
          );
        })}
      </View>
      {revealOrder ? (
        <Text style={s.smallStep} testID="lesson-order-reveal">{t("orderReveal")}: {revealOrder.map((i) => items[i]?.t).join(` ${arrow("forward")} `)}</Text>
      ) : null}
      <View style={{ flexDirection: "row", gap: 10 }}>
        <ScanTarget
          onActivate={reset}
          label={t("resetOrder")}
          enabled={!awaitingNext && picks.length > 0}
          radius={RADIUS.md}
          style={{ flex: 1 }}
        >
          <Pressable onPress={reset} disabled={awaitingNext || picks.length === 0} accessibilityRole="button" style={s.ghostBtn}>
            <Text style={s.ghostBtnText}>{t("resetOrder")}</Text>
          </Pressable>
        </ScanTarget>
        <ScanTarget
          onActivate={submitOrder}
          label={t("next")}
          enabled={done && !awaitingNext}
          radius={RADIUS.md}
          style={{ flex: 1 }}
        >
          <Pressable
            onPress={submitOrder}
            disabled={!done || awaitingNext}
            accessibilityRole="button"
            style={[s.primaryBtn, { marginTop: 0 }, (!done || awaitingNext) && s.btnDisabled]}
          >
            <PrimaryCtaLabel label={t("next")} />
          </Pressable>
        </ScanTarget>
      </View>
    </View>
  );
}

/**
 * Speak steps on mobile, the design's hear-it / my-turn / typed-fallback
 * ladder, honestly rendered (no capture consent on this build, so no mic
 * pretense, AIVO-P1-14, same as web's practice mode):
 *   • "🔊 Hear it first" models the target line via TTS (step.micSeed);
 *   • the say-it-aloud attestation counts the same as speaking on web
 *     ({ saidAloud: true }, no fallback event, the learner DID speak);
 *   • typing counts too, and ONLY a typed submit logs voice_fallback_used
 *     (once per step) so educators see a real modality substitution, not
 *     an automatic flag on every speak step.
 */
function SpeakCard(props: StepActivityProps) {
  const { step, renderProfile, awaitingNext, onAnswer, onVoiceUnsupported, speechTargetLanguage, sessionId, learnerId, tutor } = props;
  const t = useTranslations("learner.lesson");
  const [text, setText] = React.useState("");
  const large = Boolean(renderProfile?.largeText);
  const typedFlagged = React.useRef(false);
  const modelSpeechStartedRef = React.useRef(false);
  const hearLine = step.micSeed ?? step.readAloud ?? promptFor(step, renderProfile);
  const stopModelSpeech = React.useCallback(() => {
    if (!modelSpeechStartedRef.current) return;
    modelSpeechStartedRef.current = false;
    stopSpeaking();
  }, []);
  React.useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") stopModelSpeech();
    });
    return () => {
      subscription?.remove?.();
      stopModelSpeech();
    };
  }, [learnerId, sessionId, step.id, stopModelSpeech, tutor.slug]);
  const prompt = cardPrompt(props);
  const submitTyped = () => {
    const v = text.trim();
    if (!v || awaitingNext) return;
    if (!typedFlagged.current) { typedFlagged.current = true; onVoiceUnsupported(); }
    void onAnswer({ text: v }, "type");
  };
  // teaching-runtime/v1: choosing a CHECK step's example (once) is recorded,
  // so the server credits the answer as modelled practice, never independent.
  const revealModel = (via: "hear_it" | "show_example") => {
    if (step.isCheck && !modelShown) props.onTeachingEvent?.("speak_model_revealed", step.id, { via });
    setModelShown(true);
  };
  const hearIt = () => {
    if (awaitingNext) return;
    const target = speechTargetOf(step, speechTargetLanguage);
    modelSpeechStartedRef.current = true;
    revealModel("hear_it");
    speak(hearLine, target ? { lang: target.lang } : undefined);
  };
  const attest = () => { if (!awaitingNext) void onAnswer({ saidAloud: true }, "tap"); };
  // Show What You Know: the expected line is the answer, so its caption waits
  // until the learner chooses the example, and is labelled as help.
  const [modelShown, setModelShown] = React.useState(false);
  const modelHidden = Boolean(step.isCheck) && !modelShown;
  return (
    <View style={s.card}>
      {prompt ? <Text style={[s.cardPrompt, large && s.largeText]}>{prompt}</Text> : null}
      {/* W2 §5.6 mouth cue, how to MAKE the sound, not just hear it: the
          placement tip carries the meaning (modelled audio alone excludes
          anyone who can't hear it clearly). Same authored data as web. */}
      {step.mouthCue ? (
        <View style={s.mouthCue} accessibilityRole="text">
          <Text style={s.mouthCueGlyph} accessibilityElementsHidden importantForAccessibility="no">
            {step.mouthCue.glyph}
          </Text>
          <Text style={s.mouthCueSound}>
            {t("echo.mouthCueSound")} {step.mouthCue.sound}
          </Text>
          <Text style={s.mouthCueTip}>{step.mouthCue.tip}</Text>
        </View>
      ) : null}
      {/* Model first, always (design: hear-it before my-turn). */}
      <ScanTarget onActivate={hearIt} label={t("hearItFirst")} enabled={!awaitingNext} radius={RADIUS.pill}>
        <Pressable
          onPress={hearIt}
          disabled={awaitingNext}
          accessibilityRole="button"
          accessibilityLabel={t("hearItFirst")}
          style={[s.hearItBtn, awaitingNext && s.btnDisabled]}
        >
          <Text style={s.hearItBtnText}>🔊 {t("hearItFirst")}</Text>
        </Pressable>
      </ScanTarget>
      {step.micSeed && !modelHidden ? <Text style={s.ccLine} testID="speak-model-caption">{t("ccLine", { text: step.micSeed })}</Text> : null}
      {step.micSeed && modelHidden ? (
        <Pressable onPress={() => revealModel("show_example")} accessibilityRole="button" testID="speak-show-example">
          <Text style={s.ccLine}>{t("speakShowExample")}</Text>
        </Pressable>
      ) : null}
      {step.isCheck && step.micSeed && !modelHidden ? <Text style={s.ccLine}>{t("speakModelIsHelp")}</Text> : null}
      {/* Say-it-aloud attestation, the primary path, never second-class. */}
      <Text style={[s.bodyLine, large && s.largeText]}>{t("sayItPractice")}</Text>
      <ScanTarget onActivate={attest} label={t("speakFallback")} enabled={!awaitingNext} radius={RADIUS.md}>
        <Pressable
          onPress={attest}
          disabled={awaitingNext}
          accessibilityRole="button"
          testID="lesson-speak-attest"
          style={[s.primaryBtn, awaitingNext && s.btnDisabled]}
        >
          <PrimaryCtaLabel label={t("speakFallback")} />
        </Pressable>
      </ScanTarget>
      <Text style={s.ccLine}>{t("speakTapNote", { tutor: tutor.name })}</Text>
      {/* Equal-status type path (voice_fallback_used logs on actual use). */}
      <Text style={[s.smallStep, { marginTop: 12 }]}>{t("speakOrType")}</Text>
      <TextInput
        value={text}
        onChangeText={setText}
        editable={!awaitingNext}
        placeholder={t("typeInstead")}
        placeholderTextColor={C.muted}
        style={s.input}
        multiline
      />
      <ScanTarget onActivate={submitTyped} label={t("send")} enabled={!awaitingNext && text.trim() !== ""} radius={RADIUS.md}>
        <Pressable
          onPress={submitTyped}
          disabled={awaitingNext || !text.trim()}
          accessibilityRole="button"
          style={[s.ghostSendBtn, (awaitingNext || !text.trim()) && s.btnDisabled]}
        >
          <Text style={s.ghostSendBtnText}>{t("send")}</Text>
        </Pressable>
      </ScanTarget>
    </View>
  );
}

function IntakeCard(props: StepActivityProps) {
  const { step, awaitingNext, onAnswer } = props;
  const t = useTranslations("learner.lesson");
  const [text, setText] = React.useState("");
  const subjects = step.subjects ?? [];
  const prompt = cardPrompt(props);
  const sendTyped = () => {
    const v = text.trim();
    if (v && !awaitingNext) void onAnswer({ text: v }, "type");
  };
  return (
    <View style={s.card}>
      {prompt ? <Text style={s.cardPrompt}>{prompt}</Text> : null}
      <View style={s.chipRow}>
        {subjects.map((subject, i) => {
          const pick = () => { if (!awaitingNext) void onAnswer({ choiceIndex: i, subject: subject.t }, "tap"); };
          return (
            <ScanTarget key={subject.t} onActivate={pick} label={subject.t} enabled={!awaitingNext} radius={RADIUS.md}>
              <Pressable
                onPress={pick}
                disabled={awaitingNext}
                accessibilityRole="button"
                style={s.subjectChip}
              >
                <Text style={s.subjectChipText}>{subject.e ? `${subject.e} ` : ""}{subject.t}</Text>
              </Pressable>
            </ScanTarget>
          );
        })}
      </View>
      <TextInput
        value={text}
        onChangeText={setText}
        editable={!awaitingNext}
        placeholder={t("homework.describePlaceholder")}
        placeholderTextColor={C.muted}
        style={s.input}
        multiline
      />
      <ScanTarget onActivate={sendTyped} label={t("send")} enabled={!awaitingNext && text.trim() !== ""} radius={RADIUS.md}>
        <Pressable
          onPress={sendTyped}
          disabled={awaitingNext || !text.trim()}
          accessibilityRole="button"
          style={[s.primaryBtn, (awaitingNext || !text.trim()) && s.btnDisabled]}
        >
          <PrimaryCtaLabel label={t("send")} />
        </Pressable>
      </ScanTarget>
    </View>
  );
}

/** Learner-safe step visuals (bars/number line · passage · highlighted
 *  sentence · emoji scene), the native mirror of web's StepVisualView. */
export function StepVisualView({ step }: { step: Pick<Step, "visual"> }) {
  const visual = step.visual;
  if (!visual) return null;
  if (visual.type === "scene") {
    return (
      <View style={s.scene}>
        <Text style={s.sceneEmoji} accessibilityElementsHidden>{visual.emoji}</Text>
        <Text style={s.sceneCaption}>{visual.caption}</Text>
      </View>
    );
  }
  if (visual.type === "sentence") {
    return (
      <Text style={s.sentence}>
        {visual.words.map((word, i) => (
          <Text key={`${word}-${i}`} style={visual.hot?.includes(i) ? s.hotWord : undefined}>
            {word}{i < visual.words.length - 1 ? " " : ""}
          </Text>
        ))}
      </Text>
    );
  }
  if (visual.type === "passage") {
    return <PassageVisualNative visual={visual} />;
  }
  return <BarsVisualNative visual={visual} />;
}

/**
 * Fraction/quantity bars (design W2 §5.1): per-series colors, and when the
 * step authors a number line for the SAME quantities, an in-place switch, 
 * "show me differently" kept literally, never a claim without a change.
 */
function BarsVisualNative({ visual }: { visual: Extract<NonNullable<Step["visual"]>, { type: "bars" }> }) {
  const t = useTranslations("learner.lesson");
  const [asLine, setAsLine] = React.useState(false);
  const line = visual.numberline;
  return (
    <View style={{ gap: 8, marginBottom: 10 }}>
      {asLine && line ? (
        <View
          accessibilityLabel={t("visual.numberLineAria", {
            from: line.fromLabel,
            to: line.toLabel,
            points: line.points.map((p) => p.label).join(", "),
          })}
          style={s.numberLineRow}
        >
          <Text style={s.numberLineEnd}>{line.fromLabel}</Text>
          <View style={s.numberLineTrackWrap}>
            <View style={s.numberLineTrack} />
            {line.points.map((point) => (
              <View key={point.label} style={[s.numberLinePoint, { left: `${Math.max(0, Math.min(1, point.at)) * 100}%` }]}>
                <View style={[s.numberLineMarker, { backgroundColor: point.color ?? C.primary }]} />
                <Text style={[s.numberLinePointLabel, { color: point.color ?? C.primary }]}>{point.label}</Text>
              </View>
            ))}
          </View>
          <Text style={s.numberLineEnd}>{line.toLabel}</Text>
        </View>
      ) : (
        visual.bars.map((bar) => {
          const color = bar.color ?? C.primary;
          return (
            <View key={bar.label} accessibilityLabel={t("a11y.visualBars", { label: bar.label, fill: bar.fill, den: bar.den })}>
              <Text style={[s.smallStep, { color }]}>{bar.label}</Text>
              <View style={s.barRow}>
                {Array.from({ length: bar.den }, (_, i) => (
                  <View
                    key={i}
                    style={[s.barCell, i < bar.fill && { backgroundColor: color, borderColor: color }]}
                  />
                ))}
              </View>
            </View>
          );
        })
      )}
      {line ? (
        <ScanTarget
          onActivate={() => setAsLine((on) => !on)}
          label={asLine ? t("visual.showBars") : t("visual.showNumberLine")}
          radius={RADIUS.pill}
        >
          <Pressable
            onPress={() => setAsLine((on) => !on)}
            accessibilityRole="button"
            accessibilityState={{ selected: asLine }}
            style={s.visualToggle}
          >
            <Text style={s.visualToggleText}>🔁 {asLine ? t("visual.showBars") : t("visual.showNumberLine")}</Text>
          </Pressable>
        </ScanTarget>
      ) : null}
    </View>
  );
}

/**
 * Reading passage (design W2 §5.2): continuous prose. The highlight marks
 * the sentences the lesson AUTHORED as narrated (never implying live audio
 * tracking); the dyslexia control is a here-and-now reading change; glossed
 * words are tap-to-hear chips through the real speech seam.
 */
function PassageVisualNative({ visual }: { visual: Extract<NonNullable<Step["visual"]>, { type: "passage" }> }) {
  const t = useTranslations("learner.lesson");
  const { dyslexiaFriendlyFont, setDyslexiaFriendlyFont } = useLearnerProfile();
  const [highlight, setHighlight] = React.useState(true);
  const [dyslexiaOverride, setDyslexiaOverride] = React.useState<boolean | null>(null);
  const dyslexia = dyslexiaOverride ?? dyslexiaFriendlyFont;
  const [openTerm, setOpenTerm] = React.useState<string | null>(null);
  const narrated = new Set(visual.narrated ?? []);
  const fullText = visual.sentences.join(" ");
  const toggleDyslexia = () => {
    const next = !dyslexia;
    setDyslexiaOverride(next);
    setDyslexiaFriendlyFont(next);
  };
  const togglePill = (on: boolean, label: string, onPress: () => void) => (
    <ScanTarget onActivate={onPress} label={label} radius={RADIUS.pill}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        style={[s.visualToggle, on && s.visualToggleOn]}
      >
        <Text style={[s.visualToggleText, on && s.visualToggleTextOn]}>{label}</Text>
      </Pressable>
    </ScanTarget>
  );
  return (
    <View style={{ gap: 8, marginBottom: 10 }}>
      <View style={s.chipRow}>
        {togglePill(highlight, t("visual.highlightWords"), () => setHighlight((v) => !v))}
        {togglePill(dyslexia, t("visual.dyslexiaFriendly"), toggleDyslexia)}
        <ScanTarget onActivate={() => speak(fullText)} label={t("visual.readAlong")} radius={RADIUS.pill}>
          <Pressable onPress={() => speak(fullText)} accessibilityRole="button" style={s.visualToggle}>
            <Text style={s.visualToggleText}>▶ {t("visual.readAlong")}</Text>
          </Pressable>
        </ScanTarget>
      </View>
      <Text accessibilityLabel={t("visual.passageAria")} testID="passage-body" style={[s.passageBody, dyslexia && s.passageBodyDyslexia]}>
        {visual.sentences.map((sentence, i) => (
          <Text key={i} style={highlight && narrated.has(i) ? s.hotWord : undefined}>
            {sentence}{i < visual.sentences.length - 1 ? " " : ""}
          </Text>
        ))}
      </Text>
      {visual.terms?.length ? (
        <View style={s.chipRow}>
          {visual.terms.map((term) => {
            const open = () => {
              setOpenTerm((cur) => (cur === term.term ? null : term.term));
              speak(`${term.term}. ${term.gloss}`);
            };
            return (
              <ScanTarget key={term.term} onActivate={open} label={term.term} radius={RADIUS.pill}>
                <Pressable
                  onPress={open}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: openTerm === term.term }}
                  style={s.termChip}
                >
                  <Text style={s.termChipText}>✨ {term.term}</Text>
                </Pressable>
              </ScanTarget>
            );
          })}
        </View>
      ) : null}
      {openTerm ? (
        <Text accessibilityLiveRegion="polite" style={s.termGloss}>
          {visual.terms?.find((term) => term.term === openTerm)?.gloss}
        </Text>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Feedback + supports
// ---------------------------------------------------------------------------

/**
 * W2 §4.6 feedback cards: strengths-based ok (🌟 emerald, title + the
 * SERVER's reasoning body) and gentle retry (💭 warm amber, gentle title +
 * "Try a hint" wired to the REAL server ladder via onTryHint), never red
 * screens, never invented copy. `support` (solve-together) and `accepted`
 * keep their calm treatments. Revealed hints / another-way / encouragement
 * stay visible in the calm panel below, exactly as the server sent them.
 */
export function FeedbackBanner({ phase, feedback, revealedHints, anotherWayText, encouragement, onTryHint, supportNotice, tutorName, responseInterpretation, workedTogether = false }: {
  phase: StepPhase;
  feedback: string | null;
  /** FX09: server credited this pass as guided practice (show-me / worked together). */
  workedTogether?: boolean;
  revealedHints: string[];
  anotherWayText: string | null;
  encouragement: string | null;
  /** Retry-card action, advances the real hint ladder (session.stuck). */
  onTryHint?: () => void;
  supportNotice?: LessonSessionView["supportNotice"];
  tutorName?: string;
  responseInterpretation?: AnswerResponse["responseInterpretation"];
}) {
  const t = useTranslations("learner.lesson");
  const supportNoticeText = supportNotice
    ? supportNotice.kind === "none_available"
      ? supportNotice.control === "hint"
        ? t("support.hintUnavailable", { tutor: tutorName ?? "" })
        : t("support.anotherWayUnavailable", { tutor: tutorName ?? "" })
      : supportNotice.kind === "offline"
        ? t("support.offline")
        : t("support.failed")
    : null;
  const numericGuidance =
    responseInterpretation?.version === "numeric-interpretation/v1" &&
    responseInterpretation.status !== "valid"
      ? t(`responseInterpretation.${responseInterpretation.status}`)
      : null;
  const speechGuidance =
    responseInterpretation?.version === "speech-interpretation/v1" &&
    responseInterpretation.status === "unscored"
      ? t("responseInterpretation.unscoredSpeech")
      : null;
  const announcement =
    numericGuidance ??
    speechGuidance ??
    (feedback && phase === "right"
      ? `${workedTogether ? t("workedTogether") : t("feedbackOkTitle")}. ${feedback}`
      : feedback && phase === "wrong"
        ? `${t("feedbackRetryTitle")}. ${feedback}`
        : feedback ?? supportNoticeText);
  useAnnounce(announcement, `${phase}:${responseInterpretation?.status ?? ""}:${supportNotice?.kind ?? ""}`);

  if (numericGuidance) {
    return (
      <View style={[s.banner, s.bannerNeutral]} accessibilityLiveRegion="polite" testID="response-interpretation-guidance">
        <Text style={s.bannerText}>{numericGuidance}</Text>
      </View>
    );
  }
  if (speechGuidance) {
    return (
      <View style={[s.banner, s.bannerNeutral]} accessibilityLiveRegion="polite" testID="response-interpretation-guidance">
        <Text style={s.bannerText}>{speechGuidance}</Text>
      </View>
    );
  }
  const hasSupportPanel = revealedHints.length > 0 || Boolean(anotherWayText) || Boolean(encouragement);
  if (!feedback && !hasSupportPanel && !supportNotice) return null;

  let card: React.ReactNode = null;
  if (feedback && phase === "right") {
    card = (
      <View style={[s.banner, s.bannerRight, s.bannerRow]} accessibilityLiveRegion="polite" testID="feedback-ok">
        <Text style={s.bannerEmoji} accessibilityElementsHidden>🌟</Text>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.bannerTitle, { color: C.successInkDeepest }]} testID={workedTogether ? "feedback-worked-together" : undefined}>{workedTogether ? t("workedTogether") : t("feedbackOkTitle")}</Text>
          <Text style={[s.bannerBody, { color: C.successInkDeepest }]}>{feedback}</Text>
        </View>
      </View>
    );
  } else if (feedback && phase === "wrong") {
    card = (
      <View style={[s.banner, s.bannerWrong, s.bannerRow]} accessibilityLiveRegion="polite" testID="feedback-retry">
        <Text style={s.bannerEmoji} accessibilityElementsHidden>💭</Text>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.bannerTitle, { color: C.warnInkBrown }]}>{t("feedbackRetryTitle")}</Text>
          <Text style={[s.bannerBody, { color: C.warnInkBrown }]}>{feedback}</Text>
        </View>
        {onTryHint ? (
          <ScanTarget onActivate={onTryHint} label={t("tryHint")} radius={RADIUS.pill}>
            <Pressable onPress={onTryHint} accessibilityRole="button" testID="feedback-try-hint" style={s.tryHintBtn}>
              <Text style={s.tryHintBtnText}>{t("tryHint")}</Text>
            </Pressable>
          </ScanTarget>
        ) : null}
      </View>
    );
  } else if (feedback) {
    // Contract ids so a driver can tell the verdict apart by state, never by
    // copy: feedback-support (solve-together, advance available) vs the
    // accepted/neutral card; feedback-retry above is the only "try again".
    card = (
      <View
        style={[s.banner, phase === "support" ? s.bannerSupport : s.bannerNeutral]}
        accessibilityLiveRegion="polite"
        testID={phase === "support" ? "feedback-support" : "feedback-accepted"}
      >
        {phase === "support" ? <Text style={s.solveTogetherKicker}>{t("solveTogether")}</Text> : null}
        <Text style={s.bannerText}>{feedback}</Text>
      </View>
    );
  }

  return (
    <View>
      {supportNoticeText ? (
        <View accessibilityLiveRegion="polite" testID="lesson-support-notice">
          <Text style={s.bannerBody}>{supportNoticeText}</Text>
        </View>
      ) : null}
      {card}
      {hasSupportPanel ? (
        <View style={[s.banner, s.bannerNeutral]} accessibilityLiveRegion="polite">
          {revealedHints.map((hint) => (
            <Text key={hint} style={s.bannerHint}>💡 {t("hint")}: {hint}</Text>
          ))}
          {anotherWayText ? <Text style={s.bannerHint}>🔀 {t("anotherWay")}: {anotherWayText}</Text> : null}
          {encouragement ? <Text style={s.bannerHint}>{encouragement}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

export type AacKind = "help" | "again" | "did_it" | "break";

/**
 * AAC quick-words strip: a 2×2 grid of the four phrases a low/non-verbal
 * learner reaches for most. Tapping speaks the phrase and routes to the
 * matching support (stuck ladder / re-speak prompt / break), with every tap
 * logged as a stage_help_request `{ aac: … }` event, the caller (TutorStage)
 * owns speech + actions so this stays a pure surface. On the Pad it sits in
 * the live rail (right-rail card); phones render the SAME card in the lesson
 * column. Which profiles see it comes from the SHARED presentation contract
 * (lessonShellPresentation().showAacStrip, Non-Verbal, W2 §4.8/§7), never a
 * per-screen rule. Every cell is a switch-scan target (design §5: all
 * actionable controls reachable).
 */
export function AacQuickWords({ tutorName, disabled, onTap }: {
  tutorName: string;
  disabled?: boolean;
  onTap: (kind: AacKind, phrase: string) => void;
}) {
  const t = useTranslations("learner.lesson");
  const chips: Array<{ k: AacKind; e: string; label: string }> = [
    { k: "help", e: "🙋", label: t("aacHelp") },
    { k: "again", e: "🔁", label: t("aacAgain") },
    { k: "did_it", e: "✅", label: t("aacDidIt") },
    { k: "break", e: "🌤️", label: t("aacBreak") },
  ];
  return (
    <View style={s.aacCard}>
      <Text style={s.aacTitle}>{t("aacTitle")}</Text>
      <View style={s.aacGrid}>
        {chips.map((chip) => (
          <ScanTarget
            key={chip.k}
            onActivate={() => onTap(chip.k, chip.label)}
            label={chip.label}
            enabled={!disabled}
            style={s.aacCell}
          >
            <Pressable
              onPress={() => onTap(chip.k, chip.label)}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={chip.label}
              style={[s.aacBtn, disabled && s.btnDisabled]}
            >
              <Text style={{ fontSize: 20 }} accessibilityElementsHidden>{chip.e}</Text>
              <Text style={s.aacBtnText}>{chip.label}</Text>
            </Pressable>
          </ScanTarget>
        ))}
      </View>
      <Text style={s.aacNote}>{t("aacNote", { tutor: tutorName })}</Text>
    </View>
  );
}


// ---------------------------------------------------------------------------
// Agent experience (Design: AIVO Learner Shell spec §2, typed action states,
// confirm-first offers). Mobile renderers over the SAME hook fields the web
// shell consumes: view.agentStatus / view.agentSay / view.agentBreakOffer /
// view.agentEndEarlyOffer. Honesty rules are inherited from the hook, the
// status record is set ONLY for actions that really applied, so nothing here
// can announce an action that did not happen.
// ---------------------------------------------------------------------------

/** OS reduce-motion signal, wins even when the render profile is unset
 *  (same pattern as explainerShell's player). */
function useOsReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled?.()
      .then((v) => { if (mounted) setReduced(Boolean(v)); })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", (v) => setReduced(Boolean(v)));
    return () => { mounted = false; sub?.remove?.(); };
  }, []);
  return reduced;
}

/** How long the approved status sentence stays on stage (web parity). */
export const AGENT_STATUS_VISIBLE_MS = 4000;

/**
 * AgentStatusLine, the shell's visible acknowledgment of an accepted agent
 * action, near the stage counter. One approved sentence per action kind
 * (registry: AGENT_ACTION_STATUS_KEYS in @aivo/lesson-shell), shown ~4s and
 * then cleared, never a spinner, never provider/model text. One polite
 * announcement channel per platform: the mounted accessibilityLiveRegion
 * serves Android; iOS (no live regions) goes through the app's existing
 * announce util (AccessibilityInfo.announceForAccessibility, the
 * RecoveryCard/StateKit pattern). Nothing here steals focus.
 */
export function AgentStatusLine({ status }: {
  /** The hook's honest last-applied-action record (null = nothing to say). */
  status: { kind: AgentStatusActionKind; appliedAt: number } | null;
}) {
  const t = useTranslations("learner.lesson.agent");
  const [expired, setExpired] = React.useState(false);

  // Unknown kinds render nothing (the map is the closed vocabulary), and
  // `say` maps to null by design, its full text renders in AgentSayBubble.
  const keyName = status ? (AGENT_ACTION_STATUS_KEYS[status.kind] ?? null) : null;
  const text = status && !expired && keyName ? t(keyName) : null;

  React.useEffect(() => {
    if (!status) return;
    setExpired(false);
    const key = AGENT_ACTION_STATUS_KEYS[status.kind] ?? null;
    // iOS: live regions are Android-only, so announce through the existing
    // util, once per applied action, keyed on appliedAt.
    if (key && Platform.OS === "ios") AccessibilityInfo.announceForAccessibility?.(t(key));
    const timer = setTimeout(() => setExpired(true), AGENT_STATUS_VISIBLE_MS);
    return () => clearTimeout(timer);
    // t is a stable shim; re-running on status identity only (web parity).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status?.appliedAt, status?.kind]);

  // The polite live region stays mounted so an injected sentence announces
  // exactly once; visually it occupies no space while empty.
  return (
    <View accessibilityLiveRegion="polite" accessibilityRole="text" testID="agent-status-line">
      {text ? <Text style={s.agentStatusText}>{text}</Text> : null}
    </View>
  );
}

/**
 * AgentSayBubble, the coach `say` surface: the tutor's accepted utterance
 * rendered COMPLETE (never streamed, never truncated) under the tutor emoji +
 * "{tutor} says:" prefix, above the support bar. Long text scrolls inside the
 * bubble (~3 lines visible). It never steals focus, the polite live region
 * announces, and it is reachable by the scan bar: activating it reads the
 * line aloud (the same accommodation-aware path the read-aloud support uses).
 */
export function AgentSayBubble({ text, tutor, onSpeak }: {
  /** The COMPLETE accepted `say` utterance (view.agentSay), or null. */
  text: string | null;
  tutor: TutorShellIdentity;
  /** Read the utterance aloud (session.readAloud). Falls back to plain TTS. */
  onSpeak?: (text: string) => void;
}) {
  const t = useTranslations("learner.lesson.agent");
  const sayAloud = () => {
    if (!text) return;
    if (onSpeak) {
      onSpeak(text);
    } else {
      speak(text);
    }
  };
  return (
    <View accessibilityLiveRegion="polite" testID="agent-say-bubble">
      {text ? (
        <ScanTarget onActivate={sayAloud} label={t("sayPrefix", { tutor: tutor.name })} radius={RADIUS.lg}>
          <Pressable
            onPress={sayAloud}
            accessibilityRole="button"
            accessibilityLabel={`${t("sayPrefix", { tutor: tutor.name })} ${text}`}
            style={[s.sayBubble, { borderColor: tutor.border }]}
          >
            <Text style={[s.sayPrefix, { color: tutor.color }]}>
              {tutor.emoji ? `${tutor.emoji} ` : ""}{t("sayPrefix", { tutor: tutor.name })}
            </Text>
            <ScrollView style={s.sayScroll} nestedScrollEnabled>
              <Text style={s.sayText}>{text}</Text>
            </ScrollView>
          </Pressable>
        </ScanTarget>
      ) : null}
    </View>
  );
}

/**
 * AgentOfferSheet, ONE bottom-sheet dialog for both confirm-first agent
 * offers (break / early wrap-up), driven by props. The agent only ASKS; the
 * learner's explicit answer runs the existing flows (accept → startBreak via
 * acceptAgentBreak; finish → confirmAgentEndEarly + the caller's exit path).
 *
 * Interaction contract (spec §2, phone shape of web's BreakOfferDialog /
 * EndEarlyDialog):
 *  - same Modal/sheet pattern as the "⋯" supports sheet, safe-area padded;
 *  - both buttons ≥ 56px tall;
 *  - "Keep going" is the non-interrupting default: hardware back
 *    (onRequestClose) and the scrim both decline, and platform a11y focus
 *    lands on "Keep going" on open (never opt-in by accident);
 *  - decline is honored without re-offer this step (the hook tracks it);
 *  - reduced motion (render profile OR the OS signal): slide-up becomes fade;
 *  - the Modal window occludes the app-root scan bar, so the sheet hosts its
 *    own inline ScanControlBar (the SwitchScan hoist pattern, spec §10).
 */
export function AgentOfferSheet({ offer, reducedMotion, onAccept, onKeepGoing }: {
  offer: "break" | "endEarly";
  /** renderProfile.reducedMotion, the OS setting still wins on its own. */
  reducedMotion?: boolean;
  onAccept: () => void;
  onKeepGoing: () => void;
}) {
  const t = useTranslations("learner.lesson.agent");
  const insets = React.useContext(SafeAreaInsetsContext);
  const osReduced = useOsReducedMotion();
  const fade = Boolean(reducedMotion) || osReduced;
  const keepRef = React.useRef<View | null>(null);

  const isBreak = offer === "break";
  const title = t(isBreak ? "breakOfferTitle" : "endEarlyTitle");
  const acceptLabel = t(isBreak ? "breakOfferYes" : "endEarlyFinish");
  const keepLabel = t(isBreak ? "breakOfferKeep" : "endEarlyKeep");

  // Default on "Keep going": platform a11y focus moves there on open
  // (RecoveryCard pattern), so the non-interrupting choice is one tap away.
  React.useEffect(() => {
    const node = findNodeHandle(keepRef.current);
    if (node) AccessibilityInfo.setAccessibilityFocus?.(node);
  }, []);

  return (
    <Modal visible transparent animationType={fade ? "fade" : "slide"} onRequestClose={onKeepGoing}><ScanModalScope>
      <View style={s.sheetWrap}>
        {/* The scrim is the "leave without choosing" path = keep going, so it
            stays in the scan cycle too (same rule as the "⋯" sheet). */}
        <ScanTarget onActivate={onKeepGoing} label={keepLabel} radius={0} style={{ flex: 1 }}>
          <Pressable style={{ flex: 1 }} onPress={onKeepGoing} accessibilityRole="button" accessibilityLabel={keepLabel} testID="agent-offer-scrim" />
        </ScanTarget>
        <View
          style={[s.sheet, { paddingBottom: Math.max(insets?.bottom ?? 0, 26) }]}
          accessibilityViewIsModal onAccessibilityEscape={onKeepGoing}
          accessibilityLabel={title}
          testID="agent-offer-sheet"
        >
          <View style={s.sheetHandle} />
          <Text style={s.offerEmoji} accessibilityElementsHidden>{isBreak ? "☁️" : "🌟"}</Text>
          <Text style={s.offerTitle}>{title}</Text>
          {!isBreak ? <Text style={s.offerBody}>{t("endEarlyBody")}</Text> : null}
          <ScanTarget onActivate={onAccept} label={acceptLabel} radius={RADIUS.md}>
            <Pressable onPress={onAccept} accessibilityRole="button" testID="agent-offer-accept" style={s.offerAcceptBtn}>
              <Text style={s.offerAcceptText}>{acceptLabel}</Text>
            </Pressable>
          </ScanTarget>
          <ScanTarget onActivate={onKeepGoing} label={keepLabel} radius={RADIUS.md}>
            <Pressable
              ref={keepRef}
              onPress={onKeepGoing}
              accessibilityRole="button"
              testID="agent-offer-keep"
              style={s.offerKeepBtn}
            >
              <Text style={s.offerKeepText}>{keepLabel}</Text>
            </Pressable>
          </ScanTarget>
          {/* In-modal Move/Select controls (spec §10), nothing while off. */}
          <ScanControlBar inline />
        </View>
      </View>
    </ScanModalScope></Modal>
  );
}

// ---------------------------------------------------------------------------
// System states, resume, break, completion
// ---------------------------------------------------------------------------

// `placement_deferred` serves a lesson (the shared useLessonSession starts it
// like `ready`), so it never renders as a gate card.
type SystemState = Exclude<PrepareLessonResponse["status"], "ready" | "resume" | "placement_deferred">;

const STATE_COPY: Record<SystemState, { title: string; sub: string; retry?: boolean }> = {
  missing_brain: { title: "states.missingBrainTitle", sub: "states.missingBrainSub" },
  baseline_required: { title: "states.baselineTitle", sub: "states.baselineSub" },
  subscription_needed: { title: "states.entitlementTitle", sub: "states.entitlementSub" },
  weekly_limit_reached: { title: "states.weeklyLimitTitle", sub: "states.weeklyLimitSub" },
  empty_curriculum: { title: "states.emptyCurriculumTitle", sub: "states.emptyCurriculumSub" },
  tutor_unavailable: { title: "states.unavailableTitle", sub: "states.unavailableSub", retry: true },
  content_variant_unavailable: { title: "states.variantPreparingTitle", sub: "states.variantPreparingSub", retry: true },
  support_unavailable: { title: "states.supportUnavailableTitle", sub: "states.supportUnavailableSub", retry: true },
  learner_inactive: { title: "states.inactiveTitle", sub: "states.inactiveSub" },
};

/** specs/04 system states, never blame the learner, always a way forward.
 *  The gate REASON is always surfaced (entitlement, quota, baseline, …),
 *  never a generic retry loop. */
export function SystemStateCard({ state, tutorName, context, onRetry, onBack, onStartBaseline, preparing, register }: {
  register?: LearnerRegister | null;
  state: SystemState;
  tutorName: string;
  context: Record<string, string | number | null> | null;
  onRetry: () => void;
  onBack: () => void;
  /** baseline_required only: opens the learner-context warm-up (web parity). */
  onStartBaseline?: () => void;
  /** FX04 (web parity): a readiness marker indicates no lesson at this level yet. */
  preparing?: boolean;
}) {
  const t = useTranslations("learner.lesson");
  const targetStyle = register === "prek" || register === "k2" ? { minHeight: 64, minWidth: 64, justifyContent: "center" as const } : undefined;
  // WS8 G — reason-specific gate copy (web parity): the lesson service being
  // unreachable, or the content on hand not matching the class goal, each
  // say exactly that — never a generic retry loop, never a swapped lesson.
  const reason = typeof context?.reason === "string" ? context.reason : null;
  const copy: { title: string; sub: string; retry?: boolean; cta?: string } =
    state === "support_unavailable" && reason === "support_undeliverable"
      ? { title: "states.supportUndeliverableTitle", sub: "states.supportUndeliverableSub", retry: true }
      : state === "tutor_unavailable" && reason === "learning_service_unavailable"
        ? { title: "states.serviceUnavailableTitle", sub: "states.serviceUnavailableSub", retry: true }
        : state === "empty_curriculum" && reason === "objective_unverified"
          ? { title: "states.objectiveUnverifiedTitle", sub: "states.objectiveUnverifiedSub", retry: true }
          : state === "empty_curriculum" && reason === "no_lesson_for_grade"
            ? // B23/C2: nothing in the tutor's catalogue for this learner's band
              // group — the honest state (web parity), never an off-grade lesson.
              // Its own back-CTA key, so the button copy matches web exactly.
              preparing
                ? { title: "states.preparingTitle", sub: "states.preparingSub", cta: "states.noLessonForGradeCta", retry: false }
                : { title: "states.noLessonForGradeTitle", sub: "states.noLessonForGradeSub", cta: "states.noLessonForGradeCta", retry: false }
            : (STATE_COPY[state] ?? STATE_COPY.support_unavailable);
  const backCta = copy.cta ?? "states.inactiveCta";
  const resetsAt = typeof context?.resetsAt === "string" ? new Date(context.resetsAt) : null;
  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>{t(copy.title, { tutor: tutorName })}</Text>
      <Text style={s.bodyLine}>{t(copy.sub, { tutor: tutorName })}</Text>
      {state === "weekly_limit_reached" && resetsAt && !Number.isNaN(resetsAt.getTime()) ? (
        <Text style={s.resetsLine}>{t("states.weeklyLimitResets", { day: resetsAt.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }) })}</Text>
      ) : null}
      {copy.retry ? (
        <ScanTarget onActivate={onRetry} label={t("states.unavailableCta")} radius={RADIUS.md} style={targetStyle}>
          <Pressable onPress={onRetry} accessibilityRole="button" style={[s.primaryBtn, targetStyle]}>
            <PrimaryCtaLabel label={t("states.unavailableCta")} minHeight={targetStyle?.minHeight} />
          </Pressable>
        </ScanTarget>
      ) : null}
      {state === "empty_curriculum" && reason === "no_lesson_for_grade" && preparing ? (
        <ScanTarget onActivate={onBack} label={t("states.pickAnotherTutorCta")} radius={RADIUS.md} style={targetStyle}>
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            testID="lesson-gate-pick-another-tutor"
            style={[s.primaryBtn, targetStyle]}
          >
            <PrimaryCtaLabel label={t("states.pickAnotherTutorCta")} minHeight={targetStyle?.minHeight} />
          </Pressable>
        </ScanTarget>
      ) : null}
      {/* The warm-up gate gets a real way forward, not just an explanation, 
          the same "Start my warm-up" CTA the web gate offers. */}
      {state === "baseline_required" && onStartBaseline ? (
        <ScanTarget onActivate={onStartBaseline} label={t("states.baselineCta")} radius={RADIUS.md} style={targetStyle}>
          <Pressable onPress={onStartBaseline} accessibilityRole="button" style={[s.primaryBtn, targetStyle]}>
            <PrimaryCtaLabel label={t("states.baselineCta")} minHeight={targetStyle?.minHeight} />
          </Pressable>
        </ScanTarget>
      ) : null}
      <ScanTarget onActivate={onBack} label={t(backCta)} radius={RADIUS.md} style={targetStyle}>
        <Pressable onPress={onBack} accessibilityRole="button" style={[s.ghostBtn, targetStyle]}>
          <Text style={s.ghostBtnText}>{t(backCta)}</Text>
        </Pressable>
      </ScanTarget>
    </View>
  );
}

export function ResumeCard({ resume, onKeepGoing, onStartFresh, register }: {
  register?: LearnerRegister | null;
  resume: { stepIndex: number; lessonTitle: string };
  onKeepGoing: () => void;
  onStartFresh: () => void;
}) {
  const t = useTranslations("learner.lesson");
  const targetStyle = register === "prek" || register === "k2" ? { minHeight: 64, minWidth: 64, justifyContent: "center" as const } : undefined;
  // Contract ids (lessonShellSemantics: the resume offer is a welcome variant
  // carrying lesson-resume-offer), web parity — LessonStateScreen renders the
  // same three ids. Without them the E2E flows could see lesson-root-welcome
  // but had no id-stable way to tell the resume offer from the fresh welcome,
  // so an abandoned staging session failed learner-lesson-complete on
  // `lesson-start` with nothing to branch on (runs 33506173643/33518619846).
  // collapsable={false}: Android view flattening must not optimize the id away.
  return (
    <View style={s.card} testID="lesson-resume-offer" collapsable={false}>
      <Text style={s.cardTitle}>{t("resumeTitle")}</Text>
      <Text style={s.bodyLine}>{t("resumeBody", { step: resume.stepIndex + 1, lesson: resume.lessonTitle })}</Text>
      <ScanTarget onActivate={onKeepGoing} label={t("resumeKeepGoing")} radius={RADIUS.md} style={targetStyle}>
        <Pressable onPress={onKeepGoing} accessibilityRole="button" testID="lesson-resume-keep-going" style={[s.primaryBtn, targetStyle]}>
          <PrimaryCtaLabel label={t("resumeKeepGoing")} minHeight={targetStyle?.minHeight} />
        </Pressable>
      </ScanTarget>
      <ScanTarget onActivate={onStartFresh} label={t("resumeStartFresh")} radius={RADIUS.md} style={targetStyle}>
        <Pressable onPress={onStartFresh} accessibilityRole="button" testID="lesson-resume-start-fresh" style={[s.ghostBtn, targetStyle]}>
          <Text style={s.ghostBtnText}>{t("resumeStartFresh")}</Text>
        </Pressable>
      </ScanTarget>
    </View>
  );
}

export function BreakOverlayCard({ onResume, onExit, returnPoint, breakSync }: {
  onResume: () => void;
  onExit: () => void;
  returnPoint?: { stepNumber: number; totalSteps: number } | null;
  breakSync?: BreakSync;
}) {
  const t = useTranslations("learner.lesson");
  const td03 = useTranslations("redteamD03");
  return (
    <View style={[s.card, { alignItems: "center" }]}>
      <Text style={s.cardTitle}>{t("breakTitle")}</Text>
      <Text style={[s.bodyLine, { textAlign: "center" }]}>{t("breakBody")}</Text>
      <Text style={s.completeFootnote}>{td03("break.noProgressLost")}</Text>
      {returnPoint ? (
        <Text style={s.completeFootnote}>{td03("break.returnPoint", { step: returnPoint.stepNumber, total: returnPoint.totalSteps })}</Text>
      ) : null}
      {breakSync === "queued" ? (
        <Text accessibilityRole="text" accessibilityLiveRegion="polite" style={s.completeFootnote}>
          {td03("break.queued")}
        </Text>
      ) : breakSync === "failed" ? (
        <Text accessibilityRole="text" accessibilityLiveRegion="polite" style={s.completeFootnote}>
          {td03("break.failed")}
        </Text>
      ) : breakSync === "confirmed" ? (
        <Text style={s.completeFootnote}>{t("breakSaved")}</Text>
      ) : null}
      <ScanTarget onActivate={onResume} label={t("breakResume")} radius={RADIUS.md}>
        <Pressable onPress={onResume} accessibilityRole="button" style={s.primaryBtn}>
          <PrimaryCtaLabel label={t("breakResume")} />
        </Pressable>
      </ScanTarget>
      <ScanTarget onActivate={onExit} label={t("breakEndSave")} radius={RADIUS.md}>
        <Pressable onPress={onExit} accessibilityRole="button" style={s.ghostBtn}>
          <Text style={s.ghostBtnText}>{t("breakEndSave")}</Text>
        </Pressable>
      </ScanTarget>
    </View>
  );
}

/** Completion, rendered ONLY after the server confirmed the completion write
 *  (useLessonSession status "complete" carries the durable SessionSummary). */
export function CompleteCard({
  summary,
  rewards,
  onDone,
  sessionId,
  onReview,
}: {
  summary: SessionSummary;
  rewards?: LessonRewards | null;
  onDone: () => void;
  sessionId?: string | null;
  onReview?: () => void;
}) {
  const t = useTranslations("learner.lesson");
  const tp = useTranslations("learner.progress");
  const td03 = useTranslations("redteamD03");
  const conf = summary.confidence;
  const evidence = summary.scored === true ? summary.independent : undefined;
  const gradedTotal = evidence ? evidence.solo + evidence.supported : 0;
  const independent = evidence && evidence.solo > 0 && gradedTotal > 0
    ? { solo: evidence.solo, total: gradedTotal }
    : null;
  const supportedOnly = evidence && evidence.solo === 0 && evidence.supported > 0;
  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>{t("completeTitle")}</Text>
      <View style={s.statRow}>
        <Stat label={t("completeStars")} value={`⭐ ${summary.stars}`} />
        <Stat label={t("completeMinutes")} value={String(summary.mins)} />
        <Stat label={t("completeHints")} value={String(summary.hintsUsed)} />
      </View>
      <Text testID="complete-active-time-note" style={s.completeFootnote}>{td03("complete.activeTimeNote")}</Text>
      {summary.breaks > 0 ? (
        <Text style={s.completeFootnote}>{td03("complete.breaksTaken", { count: summary.breaks })}</Text>
      ) : null}
      {independent ? (
        <View style={s.completeEvidence}>
          <Text style={s.completeChecked}>{t("completeChecked")}</Text>
          <Text testID="complete-independent" style={s.completeEvidenceText}>
            {t("completeIndependent", { solo: independent.solo, total: independent.total })}
          </Text>
        </View>
      ) : null}
      {supportedOnly ? (
        <Text testID="complete-supported-practice" style={s.completeFootnote}>{td03("complete.supportedPractice")}</Text>
      ) : null}
      {summary.scored === false ? (
        <View testID="complete-unscored" style={s.completeEvidence}>
          <Text style={s.completeChecked}>{t("completeUnscoredChip")}</Text>
          <Text style={s.completeEvidenceText}>{t("completeUnscoredBody")}</Text>
        </View>
       ) : null}
      <Text style={s.completeSectionLabel}>{td03("complete.rewardsHeading")}</Text>
      <Text style={s.completeFootnote}>{td03("complete.rewardsNote")}</Text>
      {rewards ? (
        <Text testID="complete-rewards" style={s.completeReviewLater}>
          {`${tp("xpEarned", { xp: rewards.xpAwarded })} · ${tp("levelNow", { level: rewards.level })}`}
        </Text>
      ) : (
        <Text testID="complete-rewards-pending" accessibilityRole="text" style={s.completeReviewLater}>{td03("complete.rewardsNotConfirmed")}</Text>
      )}
      {rewards?.levelUp ? (
        <Text testID="complete-level-up" accessibilityRole="text" style={s.completeChecked}>
          {tp("levelUpTitle", { level: rewards.levelUp.to })}
        </Text>
      ) : null}
      {summary.completed ? (
        <Text testID="complete-review-later" style={s.completeReviewLater}>{t("completeReviewLater")}</Text>
      ) : null}
      {/* Confidence journey is shown only when both recorded points exist. */}
      {conf?.start && conf?.end ? (
        <View style={s.confRow}>
          <Text style={s.confText}>{t("completeConfidence", { start: conf.start, end: conf.end })}</Text>
        </View>
      ) : null}
      {summary.flagsUsed.map((flag) => (
        <Text key={flag} style={s.bodyLine}>• {flag}</Text>
      ))}
      <Text style={s.sectionHead}>{t("completeNextUp")}</Text>
      <Text style={s.bodyLine}>{summary.nextUp}</Text>
      {summary.homeworkTie ? (
        <>
          <Text style={s.sectionHead}>{t("completeHomeworkTie")}</Text>
          <Text style={s.bodyLine}>{summary.homeworkTie}</Text>
        </>
      ) : null}
      <ScanTarget onActivate={onDone} label={t("completeBack")} radius={RADIUS.md}>
        <Pressable onPress={onDone} accessibilityRole="button" testID="lesson-complete-done" style={s.primaryBtn}>
          <PrimaryCtaLabel label={t("completeBack")} />
        </Pressable>
      </ScanTarget>
      {sessionId && onReview ? (
        <ScanTarget onActivate={onReview} label={t("completeSeeLesson")} radius={RADIUS.md}>
          <Pressable onPress={onReview} accessibilityRole="button" testID="lesson-complete-next" style={s.ghostBtn}>
            <Text style={s.ghostBtnText}>{t("completeSeeLesson")}</Text>
          </Pressable>
        </ScanTarget>
      ) : null}
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statValue}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------

const s = StyleSheet.create({
  goalCard: { marginTop: 10, marginBottom: 6, padding: 12, borderRadius: 16, backgroundColor: C.primaryWash2, borderWidth: 1, borderColor: C.border },
  goalLabel: { fontSize: 10.5, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.6, color: C.muted },
  goalText: { marginTop: 2, fontFamily: FONT.heading, fontWeight: "700", fontSize: 17, color: C.ink },
  goalWarmUp: { marginTop: 6, alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.8)", fontSize: 12.5, fontWeight: "700", color: C.ink },
  goalSupports: { marginTop: 6, fontSize: 11.5, fontWeight: "700", color: C.muted },
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 16, marginBottom: 14, ...shadow(2) },
  cardTitle: { fontFamily: FONT.headingMd, fontWeight: "800", fontSize: 20, color: C.ink, marginBottom: 8, lineHeight: 26 },
  cardPrompt: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 18, color: C.ink, lineHeight: 24, marginBottom: 10 },
  brainLine: { fontSize: 13.5, color: C.primary, fontWeight: "700", marginBottom: 8 },
  sectionHead: { fontSize: 11.5, fontWeight: "800", letterSpacing: 0.4, textTransform: "uppercase", color: C.muted, marginTop: 10, marginBottom: 4 },
  bodyLine: { fontSize: 15, color: C.ink2, fontFamily: FONT.body, lineHeight: 21, marginBottom: 3 },
  largeText: { fontSize: 19, lineHeight: 27 },
  smallStep: { fontSize: 12, color: C.muted, fontWeight: "700", marginBottom: 8 },
  vocabRow: { marginTop: 6 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 10 },
  vocabChip: { backgroundColor: C.primaryWash2, borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 5 },
  vocabChipText: { fontSize: 12.5, fontWeight: "700", color: C.primary },
  subjectChip: { backgroundColor: C.blueWash, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 10 },
  subjectChipText: { fontSize: 14, fontWeight: "800", color: C.blue },
  choiceWrap: { gap: 9, marginBottom: 12 },
  choice: { borderWidth: 1.5, borderColor: C.border, borderRadius: RADIUS.md, padding: 13, backgroundColor: C.card },
  choicePicked: { borderColor: C.primary, backgroundColor: C.primaryWash2 },
  choiceCorrect: { borderColor: C.green, backgroundColor: C.successWash },
  confirmBar: {
    marginTop: 12,
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.bg,
    gap: 10,
  },
  confirmPrompt: { fontFamily: FONT.adultBold, fontSize: 15, color: C.ink },
  confirmActions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  confirmCancelBtn: {
    minHeight: 56,
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: "#fff",
  },
  confirmCancelText: { fontFamily: FONT.adultBold, fontSize: 15, color: C.ink },
  confirmSubmitBtn: {
    minHeight: 56,
    justifyContent: "center",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    backgroundColor: C.primary,
  },
  confirmSubmitText: { fontFamily: FONT.adultBold, fontSize: 15, color: "#fff" },
  // Solve-together: everything the server did not reveal recedes.
  choiceDim: { opacity: 0.55 },
  moveBtn: { alignSelf: "center", width: 130, height: 130, borderRadius: 65, backgroundColor: C.successAccentBright, alignItems: "center", justifyContent: "center", marginVertical: 8 },
  moveBtnText: { color: C.white, fontFamily: FONT.headingMd, fontWeight: "800", fontSize: 17, textAlign: "center", paddingHorizontal: 8 },
  moveStars: { flexDirection: "row", justifyContent: "center", gap: 8, marginVertical: 10 },
  moveStar: { width: 44, height: 44, borderRadius: 12, borderWidth: 2, borderColor: C.border, alignItems: "center", justifyContent: "center" },
  moveStarDone: { backgroundColor: C.successWashSoft, borderColor: C.successBorderSoft },
  sceneEntry: { borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.md, paddingVertical: 10, paddingHorizontal: 14, fontSize: 22, fontWeight: "700", textAlign: "center", color: C.ink, backgroundColor: C.card, marginBottom: 10 },
  choiceWrong: { borderColor: C.amber, backgroundColor: C.warnWash },
  choiceText: { fontSize: 15, fontWeight: "700", color: C.ink },
  input: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 12, minHeight: 64, fontSize: 15, color: C.ink, fontFamily: FONT.body, marginBottom: 10, textAlignVertical: "top" },
  primaryBtn: { marginTop: 12, borderRadius: RADIUS.md, overflow: "hidden" },
  primaryBtnFill: { minHeight: 48, paddingVertical: 13, paddingHorizontal: 14, alignItems: "center", justifyContent: "center" },
  primaryBtnText: { color: C.white, fontWeight: "800", fontSize: 15 },
  ghostBtn: { marginTop: 8, borderRadius: RADIUS.md, paddingVertical: 11, alignItems: "center" },
  ghostBtnText: { color: C.muted, fontWeight: "800", fontSize: 13.5 },
  btnDisabled: { opacity: 0.5 },
  banner: { borderRadius: RADIUS.md, borderWidth: 1, padding: 12, marginBottom: 12 },
  bannerRight: { backgroundColor: C.successWash, borderColor: C.successBorder },
  bannerWrong: { backgroundColor: C.warnWash, borderColor: C.warnBorderGold },
  bannerSupport: { backgroundColor: C.blueWash, borderColor: C.infoBorderSoft },
  bannerNeutral: { backgroundColor: C.primaryWash2, borderColor: C.primaryBorderMuted },
  bannerText: { fontWeight: "800", fontSize: 14, color: C.ink },
  bannerRow: { flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" },
  bannerEmoji: { fontSize: 22 },
  bannerTitle: { fontSize: 14.5, fontWeight: "800", marginBottom: 2 },
  bannerBody: { fontSize: 13, fontWeight: "600", lineHeight: 19, fontFamily: FONT.body },
  tryHintBtn: { minHeight: 48, borderRadius: RADIUS.pill, backgroundColor: C.warnInk, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  tryHintBtnText: { color: C.white, fontSize: 13.5, fontWeight: "800" },
  solveTogetherKicker: { fontSize: 11.5, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase", color: C.cyanDeep, marginBottom: 4 },
  bannerHint: { marginTop: 6, fontSize: 13.5, color: C.ink2, fontFamily: FONT.body, lineHeight: 19 },
  scene: { alignItems: "center", marginBottom: 10 },
  sceneEmoji: { fontSize: 44 },
  sceneCaption: { fontSize: 13.5, color: C.muted, fontWeight: "700", marginTop: 4 },
  sentence: { fontSize: 17, lineHeight: 26, color: C.ink, fontFamily: FONT.body, marginBottom: 10 },
  hotWord: { backgroundColor: C.warnWashAmber, fontWeight: "800" },
  barRow: { flexDirection: "row", gap: 3 },
  barCell: { flex: 1, height: 22, borderRadius: 4, backgroundColor: C.primarySurfaceAlt, borderWidth: 1, borderColor: C.primaryBorderSoft },
  // Number-line representation of the same quantities (design W2 §5.1).
  numberLineRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 18 },
  numberLineEnd: { fontSize: 12.5, fontWeight: "800", color: C.muted },
  numberLineTrackWrap: { flex: 1, justifyContent: "center", minHeight: 48 },
  numberLineTrack: { height: 10, borderRadius: RADIUS.pill, backgroundColor: C.primarySurfaceAlt },
  numberLinePoint: { position: "absolute", alignItems: "center", transform: [{ translateX: -7 }] },
  numberLineMarker: { width: 14, height: 24, borderRadius: 6 },
  numberLinePointLabel: { fontSize: 12, fontWeight: "800", marginTop: 2 },
  // Reading-control pills + passage body (design W2 §5.2).
  visualToggle: { minHeight: 48, borderRadius: RADIUS.pill, borderWidth: 1.5, borderColor: C.warmControlBorder, backgroundColor: C.card, alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
  visualToggleOn: { borderColor: C.green, backgroundColor: C.successWash },
  visualToggleText: { fontSize: 13, fontWeight: "800", color: C.warmInkSoft },
  visualToggleTextOn: { color: C.sessionSavedFg },
  passageBody: { fontSize: 15.5, lineHeight: 26, fontWeight: "600", color: C.ink, fontFamily: FONT.body, backgroundColor: C.warmSoftBg, borderWidth: 1, borderColor: C.warmSoftBorder, borderRadius: RADIUS.lg, paddingHorizontal: 14, paddingVertical: 12 },
  passageBodyDyslexia: { fontFamily: DYSLEXIA_FONT.regular, fontSize: 17, lineHeight: 34, letterSpacing: 0.5 },
  termChip: { minHeight: 48, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: C.successBorder, backgroundColor: C.successWash, alignItems: "center", justifyContent: "center", paddingHorizontal: 13 },
  termChipText: { fontSize: 12.5, fontWeight: "800", color: C.sessionSavedFg },
  termGloss: { fontSize: 13, fontWeight: "700", color: C.muted, fontFamily: FONT.body },
  resetsLine: { fontSize: 12, fontWeight: "800", color: C.teal, marginTop: 6 },
  statRow: { flexDirection: "row", gap: 8, marginVertical: 10 },
  stat: { flex: 1, backgroundColor: C.primaryWash4, borderRadius: RADIUS.md, padding: 10, alignItems: "center" },
  statValue: { fontWeight: "800", fontSize: 15, color: C.ink },
  statLabel: { fontSize: 11, color: C.muted, fontWeight: "700", marginTop: 2 },
  completeEvidence: { alignItems: "center", marginTop: 4 },
  completeChecked: { color: C.successInkDeep, fontSize: 11.5, fontWeight: "800" },
  completeEvidenceText: { color: C.ink, fontSize: 13, fontWeight: "800", marginTop: 3 },
  completeSectionLabel: { color: C.muted, fontSize: 11.5, fontWeight: "800", letterSpacing: 0.4, textTransform: "uppercase", textAlign: "center", marginTop: 12 },
  completeFootnote: { color: C.muted, fontFamily: FONT.body, fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: 4 },
  completeReviewLater: { color: C.muted, fontFamily: FONT.body, fontSize: 13, lineHeight: 19, marginTop: 12, textAlign: "center" },

  // Completion confidence line ("How it felt: … → …").
  confRow: { backgroundColor: C.primaryWash2, borderWidth: 1, borderColor: C.primaryBorderMuted, borderRadius: RADIUS.md, paddingVertical: 10, paddingHorizontal: 14, alignItems: "center", marginBottom: 10 },
  confText: { fontSize: 12.5, fontWeight: "800", color: C.ink },

  // Speak card (hear-it / attestation / typed fallback).
  hearItBtn: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.pill, minHeight: 48, alignItems: "center", justifyContent: "center", marginBottom: 6 },
  hearItBtnText: { fontWeight: "800", fontSize: 14.5, color: C.primary },
  ccLine: { fontSize: 12, fontWeight: "800", color: C.muted, textAlign: "center", marginBottom: 8 },
  // W2 §5.6 mouth cue card (speech steps).
  mouthCue: { alignItems: "center", gap: 2, marginBottom: 10 },
  mouthCueGlyph: { fontSize: 40 },
  mouthCueSound: { fontFamily: FONT.headingMd, fontSize: 26, fontWeight: "600", color: C.dangerInkPink },
  mouthCueTip: { fontSize: 13, fontWeight: "700", color: C.warmInkSoft, textAlign: "center" },
  ghostSendBtn: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingVertical: 11, alignItems: "center" },
  ghostSendBtnText: { color: C.ink2, fontWeight: "800", fontSize: 13.5 },

  // AAC quick-words strip (tablet rail card, 2×2 grid, ≥64px cells).
  aacCard: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 14, marginTop: 12, ...shadow(2) },
  aacTitle: { fontSize: 11, fontWeight: "800", letterSpacing: 0.8, textTransform: "uppercase", color: C.primary, marginBottom: 8 },
  aacGrid: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  aacCell: { flexBasis: "47%", flexGrow: 1 },
  aacBtn: { alignItems: "center", justifyContent: "center", gap: 4, borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.md, paddingVertical: 10, paddingHorizontal: 6, minHeight: 64, backgroundColor: C.card },
  aacBtnText: { fontSize: 12, fontWeight: "800", color: C.ink },
  aacNote: { marginTop: 8, fontSize: 10.5, color: C.muted, fontWeight: "700" },

  // Phone stage counter, the one-line roadmap summary (spec §2).

  // Phone bottom support bar + "⋯" bottom sheet. Pill targets sit on the
  // 48px floor (spec §2 target sizes).
  sheetWrap: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,.35)" },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 26, gap: 6, ...shadow(14) },
  sheetHandle: { width: 40, height: 4, borderRadius: RADIUS.pill, backgroundColor: C.border, alignSelf: "center", marginBottom: 14 },
  // Described Today's-plan roadmap inside the "⋯" sheet (LessonLiveRail's
  // Today's-plan block, phone-sized).

  // Agent status line (spec §2 typed action states): small, calm, near the
  // stage counter. Text only, never a spinner.
  agentStatusText: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8, textAlign: "center", fontSize: 12.5, fontWeight: "800", color: C.muted, marginBottom: 10, ...shadow(2) },

  // Agent say bubble: tutor-prefixed COMPLETE utterance; long text scrolls
  // inside (~3 lines of 19px line-height visible).
  sayBubble: { borderWidth: 1.5, backgroundColor: C.card, borderRadius: RADIUS.lg, borderTopLeftRadius: 4, padding: 12, marginBottom: 12, ...shadow(2) },
  sayPrefix: { fontSize: 13, fontWeight: "800", marginBottom: 4 },
  sayScroll: { maxHeight: 62 },
  sayText: { fontSize: 13.5, fontWeight: "700", color: C.ink, fontFamily: FONT.body, lineHeight: 19 },

  // Agent offer sheet (confirm-first, spec §2): bottom-sheet dialog, both
  // targets on the 56px floor.
  offerEmoji: { fontSize: 30, textAlign: "center", marginBottom: 6 },
  offerTitle: { fontFamily: FONT.headingMd, fontWeight: "800", fontSize: 20, color: C.ink, textAlign: "center", marginBottom: 6, lineHeight: 26 },
  offerBody: { fontSize: 14, color: C.ink2, fontFamily: FONT.body, fontWeight: "600", lineHeight: 20, textAlign: "center", marginBottom: 8 },
  offerAcceptBtn: { minHeight: 56, borderRadius: RADIUS.md, backgroundColor: C.primary, alignItems: "center", justifyContent: "center", marginTop: 8 },
  offerAcceptText: { color: C.white, fontWeight: "800", fontSize: 15.5 },
  offerKeepBtn: { minHeight: 56, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: C.border, backgroundColor: C.card, alignItems: "center", justifyContent: "center", marginTop: 8 },
  offerKeepText: { color: C.ink2, fontWeight: "800", fontSize: 15.5 },
});
