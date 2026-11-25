"use client";

import * as React from "react";
import dynamic from "next/dynamic";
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
    opts?: { hintsUsed?: number; work?: NonNullable<AnswerRequest["work"]> },
  ) => Promise<AnswerResponse | AnswerNotSent | null>;
  evidenceFormTask?: {
    planVersion: number;
    work?: LearnerWork | null;
    revision?: number;
    readOnly?: boolean;
    saveDraft: LessonSessionActions["saveTaskDraft"];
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
}

/**
 * Renders the activity zone for the current step by kind. Mount it with
 * `key={step.id}` so per-step local state (picks, typed text) resets cleanly.
 */
export function StepActivity({
  step,
  learnerAgeBand,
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
  // "Look or choose" asks for the biggest targets the grid can give.
  const bigTargets = responseMethod === "look";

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
    default:
      return unknownFallback("step", stepKind);
  }
}
