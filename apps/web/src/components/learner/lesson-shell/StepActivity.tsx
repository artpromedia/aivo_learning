"use client";

import * as React from "react";
import type { Lesson, RenderProfile, Step, TutorShellIdentity } from "@aivo/lesson-shell";
import type { StepPhase } from "@/lib/lesson-shell/useLessonSession";
import { ChoiceGrid } from "./ChoiceGrid";
import { IntakePanel } from "./IntakePanel";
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
  onAnswer: (response: Record<string, unknown>, inputMode: "tap" | "type" | "voice") => Promise<void>;
  onNext: () => void;
  onExit: () => void;
  onVoiceUnsupported: () => void;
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
      return (
        <OrderList
          step={step}
          phase={phase}
          awaitingNext={awaitingNext}
          tutor={tutor}
          largeText={largeText}
          onSubmit={(order) => void onAnswer({ order }, "tap")}
        />
      );
    case "speak":
      return (
        <SpeakPanel
          step={step}
          tutor={tutor}
          awaitingNext={awaitingNext}
          largeText={largeText}
          onAnswer={(response, inputMode) => void onAnswer(response, inputMode)}
          onVoiceUnsupported={onVoiceUnsupported}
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
