"use client";

import { SubjectResponse } from "./SubjectResponse";
import * as React from "react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { interestSlugForTeachingVariant, isRenderableTeachingSegment, type TeachingShellEventType, type TeachingWire, type AnswerRequest, type AnswerResponse, type AnswerReveal, type ClientLesson, type ClientStep, type LearnerWork, type RenderProfile, type ResponseMethod, type TutorShellIdentity } from "@aivo/lesson-shell/client";
import type { WorkspaceDraft } from "@aivo/stage-runtime/learner";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { responseInputMode } from "@/lib/lesson-shell/responseMethod";
import type { LessonSessionActions, StuckSupport, StepPhase } from "@/lib/lesson-shell/useLessonSession";
import type { AnswerNotSent } from "@/lib/lesson-shell/answerOutcome";
import { BandActivity, isWebBandActivityKind } from "../stage/band";
import { ScienceActivity } from "../stage/band/science";
import { ChoiceGrid } from "./ChoiceGrid";
import { IntakePanel } from "./IntakePanel";
import { MovePanel } from "./MovePanel";
import { OrderList } from "./OrderList";
import { TeachPanel } from "./TeachPanel";

import { UnknownActivityFallback } from "./UnknownActivityFallback";
import { WelcomeCard } from "./WelcomeCard";
import { EvidenceFormActivity } from "./EvidenceFormActivity";
import { GeneratedActivityWorkspace } from "./GeneratedActivityWorkspace";
import { GeneratedStudioWorkspace } from "./GeneratedStudioWorkspace";
import { StoryStepPanel } from "./StoryStepPanel";
import { GameStepPanel } from "./GameStepPanel";

const CodeGrid = dynamic(() => import("../stage/CodeGrid").then((module) => module.CodeGrid), { ssr: false });
const InkPanel = dynamic(() => import("../stage/InkPanel").then((module) => module.InkPanel), { ssr: false });
const RhythmPads = dynamic(() => import("../stage/RhythmPads").then((module) => module.RhythmPads), { ssr: false });
const StageScene = dynamic(() => import("../stage/StageScene").then((module) => module.StageScene), { ssr: false });
const SpeakPanel = dynamic(() => import("./SpeakPanel").then((module) => module.SpeakPanel), { ssr: false });

const DeferredTeachingStudio = React.lazy(() => import("./DeferredTeachingStudio").then((module) => ({ default: module.DeferredTeachingStudio })));

export interface StepActivityProps {
  /** The WIRE step (`projectLessonForClient`): no key, no scene scoring rule. */
  step: ClientStep;
  learnerAgeBand?: AgeBand | null;
  /** Per-learner access minimum for generated activities, when available. */
  minTargetPx?: number | null;
  lesson: ClientLesson;
  renderProfile: RenderProfile | null;
  tutor: TutorShellIdentity;
  phase: StepPhase;
  awaitingNext: boolean;
  /** Server-authorized solve-together reveal for the current verdict (A06); null otherwise. */
  reveal?: AnswerReveal | null;
  /**
   * Submit a raw response for SERVER grading. Resolves with the verdict the
   * server returned, or null when the response was sent and no verdict
   * landed (transport failure / offline): scene renderers use it to render
   * correctness, credited success and solve-together from the server only
   * (C03), and to mark unverified work as awaiting verification instead of
   * celebrating it. `AnswerNotSent` means the hook refused to send (busy /
   * step advanced): a no-op, never the offline state.
   */
  onAnswer: (
    response: Record<string, unknown>,
    /** The shared wire enum, so a new response method can never be refused here. */
    inputMode: AnswerRequest["inputMode"],
    opts?: { hintsUsed?: number; work?: NonNullable<AnswerRequest["work"]>; studio?: NonNullable<AnswerRequest["studio"]> },
  ) => Promise<AnswerResponse | AnswerNotSent | null>;
  evidenceFormTask?: {
    planVersion: number;
    work?: LearnerWork | null;
    revision?: number;
    readOnly?: boolean;
    saveDraft: LessonSessionActions["saveTaskDraft"];
  };
  generatedTask?: {
    planVersion: number;
    work?: LearnerWork | null;
    revision: number;
    savedStudio?: import("./GeneratedStudioWorkspace").GeneratedStudioSaved | null;
    conflict?: boolean;
    workReceipt?: { status?: string } | null;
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
  /** Onboarding decision 5: the prepare deferred placement — the welcome card shows its light note. */
  placementDeferred?: boolean;
  sessionId?: string | null;
  turnId?: string | null;
  onNext: () => void;
  onExit: () => void;
  onVoiceUnsupported: () => void;
  /** ADR-003 §1: real mic capture on speak steps only when the flag is on. */
  realSpeechCapture?: boolean;
  /** Optional sound cues (SPECS §4), every cue optional by contract. */
  soundCount?: (n: number) => void;
  soundNote?: (freq: number) => void;
  /** Speak steps: play the modelled line (TTS of micSeed). */
  onHearModel?: () => void;
  /** Manipulate steps: full sound controls + TTS for the Stage. */
  soundCue?: (name: "pick" | "snap" | "tap" | "tick" | "soft" | "chime" | "win") => void;
  /** `opts.lang` forces a voice locale (Stage target-language words). */
  speak?: (text: string, opts?: { lang?: string }) => void;
  /** LearnerEvent stream sink (Session 4). */
  onLearnerEvent?: (type: string, payload: Record<string, string | number | boolean>) => void;
  /**
   * "I'm stuck" for scene renderers (C03): asks the SERVER for the next
   * support rung of the current step (`hint_requested`), which records the
   * hint level the credit rule runs on and returns the stored scene's nudge
   * / another-way line. The wire scene carries no such copy of its own.
   */
  onStuck?: () => Promise<StuckSupport | null>;
  /** Pre-lesson explainer surface for the welcome step (ADR 0017). */
  explainerSlot?: React.ReactNode;
  /**
   * D01 §1 (Stage steps): the host's connectivity — offline the Stage owns
   * the awaiting state, online the host's sync card owns the alert + retry.
   */
  online?: boolean;
  /** D01 §1 (Stage steps): the verdict the host landed for the current step's last attempt (fix 8: `restored` when the host resent a restored attempt itself). */
  hostVerdict?: { attemptKey: string; verdict: AnswerResponse; restored?: boolean } | null;
  /** D01 §1 (Stage steps): the learner abandoned the unverified snapshot ("Change my answer"). */
  onDiscardUnverified?: () => void;
  /**
   * D01 §1 (self-retrying scene renderers): the host's sync card is showing
   * a DEFINITIVE refusal with the shell's exit, so the renderer offers no
   * resend of its own into the same refusal.
   */
  hostUnavailable?: boolean;
  /**
   * D01 §1 (self-retrying scene renderers, fix 4): the host has a send of
   * this step's attempt on the wire (its own reconnect resend of the work
   * the renderer holds as unverified): the renderer locks its own send
   * until that verdict lands, so nothing is ever refused as "busy" and the
   * landed verdict is always rendered.
   */
  hostPending?: boolean;
  /** Teach steps: the learner's usable profile-interest slug (null = none / not read). */
  teachingInterest?: string | null;
  /** Server-realized lessons own their picture choice. */
  hidePicturePicker?: boolean;
  /** teaching-runtime/v1: the server's picture, demonstration cursor and help history. */
  teaching?: TeachingWire | null;
  /** teaching-runtime/v1: record an unscored teaching event (cursor, picture, help, speak reveal). */
  onTeachingEvent?: (eventType: TeachingShellEventType, stepId: string | null, payload?: Record<string, unknown>) => void;
  /** Saved or OS reduced-motion preference. */
  reducedMotion?: boolean;
  /** Uncommitted Learner Stage V1 draft carried over when stageEnabled flips mid-step. */
  preservedStageDraft?: WorkspaceDraft | null;
  /** PX1 / AG15: select then confirm before submitting a choice. */
  confirmBeforeSubmit?: boolean;
  /** AT3 / AG15: eye-gaze dwell duration in ms for dwell-to-confirm. */
  dwellMs?: number;
}

/**
 * Renders the activity zone for the current step by kind. Mount it with
 * `key={step.id}` so per-step local state (picks, typed text) resets cleanly.
 */
export function StepActivity({
  step,
  learnerAgeBand,
  minTargetPx,
  lesson,
  renderProfile,
  tutor,
  phase,
  awaitingNext,
  reveal,
  onAnswer,
  onStuck,
  onNext,
  onExit,
  onVoiceUnsupported,
  realSpeechCapture,
  soundCount,
  soundNote,
  onHearModel,
  soundCue,
  speak,
  onLearnerEvent,
  explainerSlot,
  responseMethod,
  placementDeferred,
  sessionId,
  turnId,
  online,
  hostVerdict,
  onDiscardUnverified,
  hostUnavailable,
  hostPending,
  teachingInterest,
  hidePicturePicker,
  teaching,
  onTeachingEvent,
  reducedMotion,
  preservedStageDraft,
  evidenceFormTask,
  generatedTask,
  homeworkTask,
  confirmBeforeSubmit,
  dwellMs,
}: StepActivityProps) {
  const initialChoiceIndex = React.useMemo(() => {
    if (preservedStageDraft?.kind !== "selection" || preservedStageDraft.surfaceId !== `${step.id}:choices`) {
      return null;
    }
    const match = /^option:(\d+)$/.exec(preservedStageDraft.ids[0] ?? "");
    return match ? Number(match[1]) : null;
  }, [preservedStageDraft, step.id]);
  const initialSpeakText =
    preservedStageDraft?.kind === "text" && preservedStageDraft.surfaceId === `${step.id}:speech`
      ? preservedStageDraft.value
      : null;
  const responseInterpretation = hostVerdict?.verdict.responseInterpretation;
  const answerVerdictKey = hostVerdict?.attemptKey ?? null;
  const interpretationRetryKey =
    responseInterpretation?.version === "numeric-interpretation/v1" &&
    responseInterpretation.status !== "valid"
      ? answerVerdictKey
      : null;
  const largeText = !!renderProfile?.largeText;
  // Read before the switch narrows `step` to `never` in the default branch.
  const stepKind: unknown = step.kind;
  const unknownFallback = (surface: "step" | "band", kind: unknown) => (
    <UnknownActivityFallback
      step={step}
      surface={surface}
      kind={kind}
      tutor={tutor}
      phase={phase}
      awaitingNext={awaitingNext}
      reveal={reveal}
      largeText={largeText}
      onSubmit={(response) => void onAnswer(response, pickMode)}
      onExit={onExit}
    />
  );
  // The chosen method renames the mode only where it truly describes how the
  // control was reached (switch, AAC, partner, look); it never changes what
  // the answer is worth.
  const pickMode = responseInputMode(responseMethod);
  if (generatedTask && step.studioTask) {
    return (
      <GeneratedStudioWorkspace
        step={step}
        task={step.studioTask}
        {...generatedTask}
        learnerAgeBand={learnerAgeBand}
        minTargetPx={minTargetPx}
        saved={generatedTask.savedStudio}
        onAnswer={onAnswer}
        onStuck={onStuck}
        responseMethod={responseMethod}
        hostVerdict={hostVerdict}
        awaitingNext={awaitingNext}
        freshTransfer={lesson.steps.some((candidate) => candidate.id !== step.id && candidate.studioTask?.transfer?.taskId === step.studioTask?.taskId)}
        onExit={onExit}
      />
    );
  }
  if (generatedTask && step.activity) {
    return (
      <GeneratedActivityWorkspace
        responseMethod={responseMethod}
        step={step}
        {...generatedTask}
        learnerAgeBand={learnerAgeBand}
        minTargetPx={minTargetPx}
        onAnswer={onAnswer}
        awaitingNext={awaitingNext}
        onExit={onExit}
      />
    );
  }
  if (step.evidenceForm && evidenceFormTask) {
    return (
      <EvidenceFormActivity
        form={step.evidenceForm}
        stepId={step.id}
        planVersion={evidenceFormTask.planVersion}
        work={evidenceFormTask.work}
        revision={evidenceFormTask.revision}
        readOnly={evidenceFormTask.readOnly}
        awaitingNext={awaitingNext}
        responseMethod={responseMethod}
        verdict={hostVerdict?.verdict}
        onAnswer={onAnswer}
        onSaveDraft={evidenceFormTask.saveDraft}
        onNext={onNext}
      />
    );
  }
  if (step.homework?.contractVersion === "homework-step/v1" && step.homework.role === "wrap_up") {
    return (
      <div className="rounded-2xl border border-default bg-card p-4" data-testid="homework-typed-step">
        <HomeworkEvidenceSummary verdict={hostVerdict?.verdict} />
        {(step.choices ?? []).map((choice, index) => {
          const role = step.homework?.choiceRoles?.[index];
          return role === "next_question" || role === "more_coaching" ? (
            <button key={index} type="button" disabled={awaitingNext} onClick={() => void onAnswer({ choiceIndex: index }, pickMode)} className="mr-2 rounded-xl border px-4 py-3">{choice.t}</button>
          ) : null;
        })}
      </div>
    );
  }
  if (step.homework?.contractVersion === "homework-step/v1" && (step.homework.role === "attempt" || step.homework.role === "step_check")) {
    return (
      <HomeworkTypedStep
        step={step}
        homeworkTask={homeworkTask}
        awaitingNext={awaitingNext}
        verdict={hostVerdict?.verdict}
        onAnswer={onAnswer}
        inputMode={pickMode}
      />
    );
  }
  // "Look or choose" asks for the biggest targets the grid can give.
  const bigTargets = responseMethod === "look";

  if (step.subjectResponseKind) {
    return <SubjectResponse key={step.id} kind={step.subjectResponseKind} disabled={awaitingNext}
      onCheck={text => onAnswer({ text }, "type")} />;
  }
  switch (step.kind) {
    case "welcome":
      return (
        <WelcomeCard
          lesson={lesson}
          renderProfile={renderProfile}
          tutor={tutor}
          busy={awaitingNext}
          onStart={() => {
            // Welcome verdicts are accepted; advance as soon as the answer lands.
            void onAnswer({ acknowledged: true }, pickMode).then(() => onNext());
          }}
          onNotToday={onExit}
          explainerSlot={explainerSlot}
          placementDeferred={placementDeferred}
        />
      );
    case "teach": {
      const fallback = (<TeachPanel
          step={step}
          tutor={tutor}
          chunking={!!renderProfile?.chunking}
          largeText={largeText}
          awaitingNext={awaitingNext}
          onSpeak={speak ? (text) => speak(text) : undefined}
          onDone={() => void onAnswer({ acknowledged: true }, pickMode)}
        />);
      if (!step.teachingModel && isRenderableTeachingSegment(step.teaching)) {
        const cursorKey = sessionId ? `aivo.teaching.${sessionId}.${step.id}` : null;
        const serverPicture = teaching?.teachingVariant ?? null;
        const interestSlug = serverPicture ? interestSlugForTeachingVariant(serverPicture.variantId) : (teachingInterest ?? null);
        return <React.Suspense fallback={null}><DeferredTeachingStudio
          fallback={fallback}
          bridge={{ cursorKey, stepId: step.id, segmentId: step.teaching.segmentId ?? null, serverCursor: teaching?.teachingCursor, serverVariant: serverPicture, onTeachingEvent }}
          segment={step.teaching} tutor={tutor} interestSlug={interestSlug}
          teachingVariantSource={serverPicture?.source} serverVariant={serverPicture?.variantId}
          allowPictureChange={!hidePicturePicker} largeText={largeText}
          reducedMotion={!!reducedMotion || !!renderProfile?.reducedMotion}
          awaitingNext={awaitingNext} cursorKey={cursorKey}
          onSpeak={speak ? (text) => speak(text) : undefined}
          onDone={() => void onAnswer({ acknowledged: true }, pickMode)}
        /></React.Suspense>;
      }
      return fallback;
    }
    case "checkin":
    case "reflect":
      return (
        <ChoiceGrid
          step={step}
          phase={phase}
          awaitingNext={awaitingNext}
          tutor={tutor}
          largeText={largeText}
          bigTargets={bigTargets}
          reducedOn={false}
          unscored
          initialPicked={initialChoiceIndex}
          confirmBeforeSubmit={confirmBeforeSubmit}
          dwellMs={dwellMs}
          onPick={(choiceIndex) => void onAnswer({ choiceIndex }, pickMode)}
        />
      );
    case "mcq":
    case "guided":
    case "exit":
      return (
        <ChoiceGrid
          step={step}
          phase={phase}
          awaitingNext={awaitingNext}
          reveal={reveal}
          tutor={tutor}
          largeText={largeText}
          bigTargets={bigTargets}
          reducedOn={!!renderProfile?.reducedChoices}
          initialPicked={initialChoiceIndex}
          confirmBeforeSubmit={confirmBeforeSubmit}
          dwellMs={dwellMs}
          onPick={(choiceIndex) => void onAnswer({ choiceIndex }, pickMode)}
        />
      );
    case "order":
    case "pads":
      if (step.scene?.primitive === "code") {
        return (
          <CodeGrid
            scene={step.scene}
            tutor={tutor}
            awaitingNext={awaitingNext}
            sound={{ cue: (name) => soundCue?.(name), count: (n) => soundCount?.(n), note: (freq) => soundNote?.(freq) }}
            onSubmit={(response, opts) => onAnswer(response, pickMode, opts)}
            onStuck={onStuck}
            online={online}
            hostVerdict={hostVerdict}
            hostUnavailable={hostUnavailable}
            hostPending={hostPending}
            onDiscardUnverified={onDiscardUnverified}
          />
        );
      }
      if (step.scene && step.scene.answer.kind === "echo") {
        return (
          <RhythmPads
            scene={step.scene}
            tutor={tutor}
            awaitingNext={awaitingNext}
            sound={{ cue: (name) => soundCue?.(name), count: (n) => soundCount?.(n), note: (freq) => soundNote?.(freq) }}
            onSubmit={(response, opts) => onAnswer(response, pickMode, opts)}
            onStuck={onStuck}
            online={online}
            hostVerdict={hostVerdict}
            hostUnavailable={hostUnavailable}
            hostPending={hostPending}
          />
        );
      }
      return (
        <OrderList
          step={step}
          phase={phase}
          awaitingNext={awaitingNext}
          reveal={reveal}
          tutor={tutor}
          largeText={largeText}
          onSubmit={(order) => void onAnswer({ order }, pickMode)}
          onPick={(position) => {
            const freq = step.tones?.[position];
            if (freq != null) soundNote?.(freq);
            else soundCount?.(position + 1);
          }}
        />
      );
    case "manipulate":
      if (!step.scene) return null;
      if (step.scene.scienceActivity) {
        return (
          <ScienceActivity
            scene={step.scene}
            learnerAgeBand={learnerAgeBand}
            tutor={tutor}
            awaitingNext={awaitingNext}
            sound={{ cue: (name) => soundCue?.(name), count: (n) => soundCount?.(n), note: (freq) => soundNote?.(freq) }}
            onSubmit={(response, opts) => onAnswer(response, pickMode, opts)}
            onLearnerEvent={onLearnerEvent}
            onStuck={onStuck}
            online={online}
            hostVerdict={hostVerdict}
            hostUnavailable={hostUnavailable}
            hostPending={hostPending}
          />
        );
      }
      if (step.scene.bandActivity) {
        if (!isWebBandActivityKind(step.scene.bandActivity.kind)) return unknownFallback("band", step.scene.bandActivity.kind);
        return (
          <BandActivity
            scene={step.scene}
            speak={speak}
            learnerAgeBand={learnerAgeBand}
            singleSwitch={Boolean(renderProfile?.switchScan)}
            tutor={tutor}
            awaitingNext={awaitingNext}
            sound={{ cue: (name) => soundCue?.(name), count: (n) => soundCount?.(n), note: (freq) => soundNote?.(freq) }}
            onSubmit={(response, opts) => onAnswer(response, pickMode, opts)}
            onLearnerEvent={onLearnerEvent}
            onStuck={onStuck}
            online={online}
            hostVerdict={hostVerdict}
            hostUnavailable={hostUnavailable}
            hostPending={hostPending}
          />
        );
      }
      return (
        <StageScene
          step={step}
          scene={step.scene}
          learnerAgeBand={learnerAgeBand}
          tutor={tutor}
          awaitingNext={awaitingNext}
          sound={{ cue: (name) => soundCue?.(name), count: (n) => soundCount?.(n) }}
          onSubmit={(response, opts) => onAnswer(response, pickMode, opts)}
          speak={speak}
          onLearnerEvent={onLearnerEvent}
          onStuck={onStuck}
          reducedChoices={!!renderProfile?.reducedChoices}
          online={online}
          hostVerdict={hostVerdict}
          onDiscardUnverified={onDiscardUnverified}
        />
      );
    case "move":
      return (
        <MovePanel
          step={step}
          tutor={tutor}
          largeText={largeText}
          awaitingNext={awaitingNext}
          onSubmit={(response) => void onAnswer(response, pickMode)}
          onTick={soundCount}
        />
      );
    case "speak":
      return (
        <SpeakPanel
          step={step}
          tutor={tutor}
          awaitingNext={awaitingNext}
          largeText={largeText}
          realSpeechCapture={!!realSpeechCapture}
          responseMethod={responseMethod}
          sessionId={sessionId}
          turnId={turnId}
          answerVerdictKey={answerVerdictKey}
          interpretationRetryKey={interpretationRetryKey}
          initialDraftText={initialSpeakText}
          onAnswer={(response, inputMode) => void onAnswer(response, inputMode)}
          onVoiceUnsupported={onVoiceUnsupported}
          onHearModel={onHearModel}
          onModelRevealed={onTeachingEvent ? (via) => onTeachingEvent("speak_model_revealed", step.id, { via }) : undefined}
        />
      );
    case "ink":
      if (!step.scene) return null;
      return (
        <InkPanel
          scene={step.scene}
          tutor={tutor}
          awaitingNext={awaitingNext}
          sound={{ cue: (name) => soundCue?.(name), count: (n) => soundCount?.(n), note: (freq) => soundNote?.(freq) }}
          onSubmit={(response, opts) => void onAnswer(response, pickMode, opts)}
        />
      );
    case "intake":
      return (
        <IntakePanel
          step={step}
          tutor={tutor}
          awaitingNext={awaitingNext}
          largeText={largeText}
          onAnswer={(response, inputMode) => void onAnswer(response, inputMode)}
        />
      );
    case "story":
      return (
        <StoryStepPanel
          step={step}
          tutor={tutor}
          largeText={largeText}
          reducedChoices={!!renderProfile?.reducedChoices}
          awaitingNext={awaitingNext}
          pickMode={pickMode}
          onAnswer={onAnswer}
          onReadAloud={speak ? (text) => speak(text) : undefined}
        />
      );
    case "game":
      return (
        <GameStepPanel
          step={step}
          tutor={tutor}
          largeText={largeText}
          reducedChoices={!!renderProfile?.reducedChoices}
          awaitingNext={awaitingNext}
          pickMode={pickMode}
          onAnswer={(response, inputMode) => void onAnswer(response, inputMode)}
        />
      );
    default:
      return unknownFallback("step", stepKind);
  }
}

function HomeworkTypedStep({
  step,
  homeworkTask,
  awaitingNext,
  verdict,
  onAnswer,
  inputMode,
}: {
  step: ClientStep;
  homeworkTask?: NonNullable<StepActivityProps["homeworkTask"]>;
  awaitingNext: boolean;
  verdict?: AnswerResponse;
  onAnswer: StepActivityProps["onAnswer"];
  inputMode: AnswerRequest["inputMode"];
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
    const current = homeworkTask?.current;
    if (currentRevisionStale) setSelectedPartId("");
  }, [currentRevisionStale, homeworkTask?.current?.revision, homeworkTask?.current?.workStepId]);
  const partLabel = (part: LearnerWork["parts"][number]) =>
    part.kind === "typed_step" || part.kind === "edit" ? part.text : part.kind === "selection" ? part.ids.join(", ") : part.kind;
  const evidence = verdict?.homeworkEvidence;
  const status = evidence?.status;
  const submissionWork = (partsToSend: LearnerWork["parts"], disposition: LearnerWork["disposition"] = "response") => ({
    binding: { planVersion: homeworkTask?.planVersion ?? 0 },
    baseRevision: homeworkTask?.revision ?? 0,
    value: {
      contractVersion: "learner-work/v1" as const,
      disposition,
      responseMode: partsToSend.some((part) => part.kind === "typed_step" || part.kind === "edit") ? "type" as const : "tap" as const,
      parts: partsToSend,
      stimulus: null,
    },
  });
  const makeTypedParts = () => {
    const typed = text.split(/\n+/).map((line) => line.trim()).filter(Boolean).map((line, index) => ({
      kind: "typed_step" as const,
      id: `typed-${step.id}-${index + 1}`,
      text: line,
    }));
    const selected = selectedChoice === null ? [] : [{
      kind: "selection" as const,
      id: `choice-${step.id}`,
      surfaceId: `${step.id}:choices`,
      ids: [`choice-${selectedChoice}`],
    }];
    return [...typed, ...selected];
  };
  const submitAttempt = (choiceIndex?: number, finishOnPaper = false, defer = false) => {
    const response: Record<string, unknown> = {
      ...(choiceIndex !== undefined ? { choiceIndex } : {}),
      ...(finishOnPaper ? { finishOnPaper: true } : {}),
      ...(!finishOnPaper && !defer && text.trim() ? { text } : {}),
    };
    const work = defer
      ? submissionWork([], "skipped")
      : finishOnPaper
        ? undefined
        : submissionWork(makeTypedParts());
    void onAnswer(response, !finishOnPaper && !defer && text.trim() ? "type" : inputMode, work ? { work } : undefined);
  };
  const selectedPart = parts.find((part) => part.id === selectedPartId);
  const responseText = text.trim();
  const check = () => {
    const revision = homeworkTask?.attemptSubmitted && selectedPart ? homeworkTask.attemptRevision : undefined;
    const partId = revision === undefined ? undefined : selectedPart?.id;
    const response = {
      check: { action, ...(partId ? { partId, workRevision: revision } : {}) },
      ...(responseText ? { text } : {}),
    };
    const work = action === "revise" && partId
      ? submissionWork([{ kind: "edit", id: `edit-${partId}`, targetId: partId, text }])
      : undefined;
    void onAnswer(response, responseText ? "type" : inputMode, work ? { work } : undefined);
  };
  const refusalCopy: Record<string, string> = {
    stale_work_revision: t("staleWork"),
    unknown_work_step: t("unknownWork"),
    step_check_action_not_offered: t("actionUnavailable"),
    invalid_step_check: t("invalidCheck"),
  };
  return (
    <section className="rounded-2xl border border-default bg-card p-4" data-testid="homework-typed-step">
      {homework.role === "attempt" ? (
        <>
          <label className="block font-bold" htmlFor={`homework-work-${step.id}`}>{t("workLabel")}</label>
          <textarea
            id={`homework-work-${step.id}`}
            data-testid="homework-work-input"
            className="mt-2 min-h-28 w-full rounded-xl border border-default p-3"
            value={text}
            onChange={(event) => setText(event.target.value)}
            disabled={awaitingNext}
          />
          {(step.choices ?? []).map((choice, index) => {
            if (homework.choiceRoles?.[index] !== "sheet_option") return null;
            const label = choice.t ?? "";
            return (
              <button key={index} type="button" aria-pressed={selectedChoice === index} onClick={() => setSelectedChoice(selectedChoice === index ? null : index)} disabled={awaitingNext} className="mr-2 mt-2 rounded-lg border px-3 py-2">
                {label}
              </button>
            );
          })}
          <button type="button" data-testid="homework-submit-work" disabled={awaitingNext} onClick={() => submitAttempt(selectedChoice ?? undefined)} className="mt-3 rounded-xl bg-action px-4 py-3 font-bold text-action-fg">{t("submitWork")}</button>
          {(step.choices ?? []).map((choice, index) => {
            const role = homework.choiceRoles?.[index];
            if (role !== "work_here" && role !== "finish_on_paper" && role !== "defer") return null;
            if (role === "work_here") return <button key={index} type="button" disabled={awaitingNext} onClick={() => submitAttempt(index)} className="ml-2 mt-3 rounded-xl border px-4 py-3">{choice.t}</button>;
            return <button key={index} type="button" disabled={awaitingNext} onClick={() => submitAttempt(index, role === "finish_on_paper", role === "defer")} className="ml-2 mt-3 rounded-xl border px-4 py-3">{choice.t}</button>;
          })}
        </>
      ) : (
        <>
          <label className="block font-bold" htmlFor={`homework-check-action-${step.id}`}>{t("actionLabel")}</label>
          <select id={`homework-check-action-${step.id}`} data-testid="homework-check-action" value={action} onChange={(event) => setAction(event.target.value as typeof action)} disabled={awaitingNext} className="mt-2 rounded-lg border p-2">
            {(homework.check?.actions ?? []).map((value) => <option key={value} value={value}>{t(value)}</option>)}
          </select>
          {homeworkTask?.attemptSubmitted && parts.length > 0 ? (
            <label className="mt-3 block" htmlFor={`homework-check-part-${step.id}`}>
              {t("savedPart")}
              <select id={`homework-check-part-${step.id}`} data-testid="homework-check-part" value={selectedPartId} onChange={(event) => setSelectedPartId(event.target.value)} disabled={awaitingNext || currentRevisionStale} className="mt-2 block w-full rounded-lg border p-2">
                <option value="">{t("choosePart")}</option>
                {parts.map((part) => <option key={part.id} value={part.id}>{partLabel(part)}</option>)}
              </select>
            </label>
          ) : <p className="mt-3 text-sm">{t("paperAttempt")}</p>}
          <label className="mt-3 block font-bold" htmlFor={`homework-check-text-${step.id}`}>{t(action === "revise" ? "revisionLabel" : "checkTextLabel")}</label>
          <textarea id={`homework-check-text-${step.id}`} data-testid="homework-check-text" className="mt-2 min-h-24 w-full rounded-xl border border-default p-3" value={text} onChange={(event) => setText(event.target.value)} disabled={awaitingNext} />
          <button type="button" data-testid="homework-check-submit" disabled={awaitingNext || (action === "revise" && !selectedPart)} onClick={check} className="mt-3 rounded-xl bg-action px-4 py-3 font-bold text-action-fg">{t("checkWork")}</button>
        </>
      )}
      {homeworkTask?.errorCode && refusalCopy[homeworkTask.errorCode] ? <p role="alert" className="mt-3">{refusalCopy[homeworkTask.errorCode]}</p> : null}
      {status ? <p role="status" data-testid="homework-evidence-status" className="mt-3">{t(`status.${status}`)}</p> : null}
      {verdict?.feedback ? <p role="status" className="mt-2">{verdict.feedback}</p> : null}
      {(status === "answer_requested" || status === "step_needed") && evidence?.coaching?.question ? <p role="status" className="mt-2">{evidence.coaching.question}</p> : null}
      {verdict?.workReceipt?.status === "independent" ? <p role="status" className="mt-2">{t("independent")}</p> : null}
    </section>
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
      {status ? <p role="status" data-testid="homework-evidence-status" className="mb-3">{t(`status.${status}`)}</p> : null}
      {response?.feedback ? <p role="status" className="mb-2">{response.feedback}</p> : null}
      {(status === "answer_requested" || status === "step_needed") && evidence?.coaching?.question ? <p role="status" className="mb-2">{evidence.coaching.question}</p> : null}
      {response?.workReceipt?.status === "independent" ? <p role="status" className="mb-2">{t("independent")}</p> : null}
    </>
  );
}
