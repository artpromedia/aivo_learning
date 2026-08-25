"use client";

import * as React from "react";
import type { Lesson, RenderProfile, Step, TutorShellIdentity } from "@aivo/lesson-shell";
import type { StepPhase } from "@/lib/lesson-shell/useLessonSession";
import { CodeGrid } from "../stage/CodeGrid";
import { InkPanel } from "../stage/InkPanel";
import { RhythmPads } from "../stage/RhythmPads";
import { StageScene } from "../stage/StageScene";
import { BandActivity } from "../stage/band";
import { ChoiceGrid } from "./ChoiceGrid";
import { IntakePanel } from "./IntakePanel";
import { MovePanel } from "./MovePanel";
import { OrderList } from "./OrderList";
import { SpeakPanel } from "./SpeakPanel";
import { TeachPanel } from "./TeachPanel";
import { WelcomeCard } from "./WelcomeCard";

export interface StepActivityProps {
  step: Step;
  lesson: Lesson;
  renderProfile: RenderProfile | null;
  tutor: TutorShellIdentity;
  phase: StepPhase;
  awaitingNext: boolean;
  onAnswer: (
    response: Record<string, unknown>,
    inputMode: "tap" | "type" | "voice",
    opts?: { hintsUsed?: number },
  ) => Promise<void>;
  onNext: () => void;
  onExit: () => void;
  onVoiceUnsupported: () => void;
  /** ADR-003 §1: real mic capture on speak steps only when the flag is on. */
  realSpeechCapture?: boolean;
  /** Optional sound cues (SPECS §4) — every cue optional by contract. */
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
  /** Pre-lesson explainer surface for the welcome step (ADR 0017). */
  explainerSlot?: React.ReactNode;
}

/**
 * Renders the activity zone for the current step by kind. Mount it with
 * `key={step.id}` so per-step local state (picks, typed text) resets cleanly.
 */
export function StepActivity({
  step,
  lesson,
  renderProfile,
  tutor,
  phase,
  awaitingNext,
  onAnswer,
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
}: StepActivityProps) {
  const largeText = !!renderProfile?.largeText;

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
            void onAnswer({ acknowledged: true }, "tap").then(() => onNext());
          }}
          onNotToday={onExit}
          explainerSlot={explainerSlot}
        />
      );
    case "teach":
      return (
        <TeachPanel
          step={step}
          tutor={tutor}
          chunking={!!renderProfile?.chunking}
          largeText={largeText}
          awaitingNext={awaitingNext}
          onSpeak={speak ? (text) => speak(text) : undefined}
          onDone={() => void onAnswer({ acknowledged: true }, "tap")}
        />
      );
    case "checkin":
    case "reflect":
      return (
        <ChoiceGrid
          step={step}
          phase={phase}
          awaitingNext={awaitingNext}
          tutor={tutor}
          largeText={largeText}
          reducedOn={false}
          unscored
          onPick={(choiceIndex) => void onAnswer({ choiceIndex }, "tap")}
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
          tutor={tutor}
          largeText={largeText}
          reducedOn={!!renderProfile?.reducedChoices}
          onPick={(choiceIndex) => void onAnswer({ choiceIndex }, "tap")}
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
            onSubmit={(response, opts) => void onAnswer(response, "tap", opts)}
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
            onSubmit={(response, opts) => void onAnswer(response, "tap", opts)}
          />
        );
      }
      return (
        <OrderList
          step={step}
          phase={phase}
          awaitingNext={awaitingNext}
          tutor={tutor}
          largeText={largeText}
          onSubmit={(order) => void onAnswer({ order }, "tap")}
          onPick={(position) => {
            const freq = step.tones?.[position];
            if (freq != null) soundNote?.(freq);
            else soundCount?.(position + 1);
          }}
        />
      );
    case "manipulate":
      if (!step.scene) return null;
      if (step.scene.bandActivity) {
        return (
          <BandActivity
            scene={step.scene}
            tutor={tutor}
            awaitingNext={awaitingNext}
            sound={{ cue: (name) => soundCue?.(name), count: (n) => soundCount?.(n), note: (freq) => soundNote?.(freq) }}
            onSubmit={(response, opts) => void onAnswer(response, "tap", opts)}
            onLearnerEvent={onLearnerEvent}
          />
        );
      }
      return (
        <StageScene
          step={step}
          scene={step.scene}
          tutor={tutor}
          awaitingNext={awaitingNext}
          sound={{ cue: (name) => soundCue?.(name), count: (n) => soundCount?.(n) }}
          onSubmit={(response, opts) => void onAnswer(response, "tap", opts)}
          speak={speak}
          onLearnerEvent={onLearnerEvent}
          reducedChoices={!!renderProfile?.reducedChoices}
        />
      );
    case "move":
      return (
        <MovePanel
          step={step}
          tutor={tutor}
          largeText={largeText}
          awaitingNext={awaitingNext}
          onSubmit={(response) => void onAnswer(response, "tap")}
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
          onAnswer={(response, inputMode) => void onAnswer(response, inputMode)}
          onVoiceUnsupported={onVoiceUnsupported}
          onHearModel={onHearModel}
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
          onSubmit={(response, opts) => void onAnswer(response, "tap", opts)}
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
      return null;
  }
}
