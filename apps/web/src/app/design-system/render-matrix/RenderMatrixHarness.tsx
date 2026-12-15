"use client";

import * as React from "react";
import type { AACInputMethod } from "@aivo/aac-bridge";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import type { ClientLesson, ClientStep, RenderProfile, ResponseMethod, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { LearnerAccessInputProvider } from "@/components/learner/access/LearnerAccessInputProvider";
import { StepActivity } from "@/components/learner/lesson-shell/StepActivity";
import { StudioLearnerAccess } from "@/components/learner/studio/StudioLearnerAccess";

export interface HarnessPresentation {
  id: string;
  label: string;
  accessClasses: string[];
  inputMethod: AACInputMethod;
  responseMethod: ResponseMethod;
  aac?: boolean;
  dwellMs?: number;
  confirmBeforeSubmit?: boolean;
  minTargetPx: number | null;
  render: Partial<RenderProfile>;
}

export interface HarnessMatrix {
  d11MinTargetPx: number;
  registers: { id: AgeBand; label: string; floorPx: number }[];
  surfaces: { id: "studio" | "work"; label: string }[];
  presentations: HarnessPresentation[];
  harness: { scanDelayMs: number; dwellMs: number };
}

export interface HarnessActivity {
  key: string;
  template: string;
  accessClass: string;
  carrier: string;
  source: string;
  step: ClientStep;
  lesson: ClientLesson;
}

export interface HarnessCell {
  activity: string;
  surface: "studio" | "work";
  presentation: string;
  register: AgeBand;
}

declare global {
  interface Window {
    __aivoRenderMatrix?: {
      activities: { key: string; template: string; accessClass: string; carrier: string }[];
      show: (cell: HarnessCell) => void;
    };
  }
}

const TUTOR: TutorShellIdentity = {
  slug: "nova",
  name: "Nova",
  emoji: "",
  subject: "Math",
  color: "#6d28d9",
  tint: "#ede9fe",
  border: "#c4b5fd",
  promise: "",
  shell: "default",
};

const cellId = (cell: HarnessCell) => [cell.surface, cell.activity, cell.presentation, cell.register].join("|");

function initialCell(matrix: HarnessMatrix, activities: HarnessActivity[]): HarnessCell {
  const query = typeof window === "undefined" ? new URLSearchParams() : new URLSearchParams(window.location.search);
  return {
    activity: query.get("activity") ?? activities[0]?.key ?? "",
    surface: query.get("surface") === "work" ? "work" : "studio",
    presentation: query.get("presentation") ?? matrix.presentations[0]?.id ?? "standard",
    register: (query.get("register") as AgeBand | null) ?? matrix.registers[0]?.id ?? "g35",
  };
}

export default function RenderMatrixHarness({
  matrix,
  activities,
  baseRenderProfile,
  problems,
}: {
  matrix: HarnessMatrix;
  activities: HarnessActivity[];
  baseRenderProfile: RenderProfile;
  problems: string[];
}) {
  const [cell, setCell] = React.useState<HarnessCell | null>(null);
  // Nothing is sent anywhere from this page. Each action the activity takes is
  // named below the card instead, so a person trying a cell by hand can see
  // that the control did its job.
  const [lastAction, setLastAction] = React.useState<string | null>(null);

  React.useEffect(() => {
    setCell(initialCell(matrix, activities));
    window.__aivoRenderMatrix = {
      activities: activities.map(({ key, template, accessClass, carrier }) => ({ key, template, accessClass, carrier })),
      show: (next) => {
        setLastAction(null);
        setCell(next);
      },
    };
    return () => {
      delete window.__aivoRenderMatrix;
    };
  }, [matrix, activities]);

  if (problems.length > 0) {
    return (
      <main data-render-matrix-error="">
        <h1>Render matrix: a fixture lesson did not realize</h1>
        <ul>{problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>
      </main>
    );
  }
  if (!cell) return <main data-render-matrix-root="" data-cell="" data-ready="false" />;

  const activity = activities.find((candidate) => candidate.key === cell.activity);
  const presentation = matrix.presentations.find((candidate) => candidate.id === cell.presentation);
  if (!activity || !presentation) {
    return <main data-render-matrix-error="">Unknown cell: {cellId(cell)}</main>;
  }

  const step =
    cell.surface === "work" ? ({ ...activity.step, studioTask: undefined } as ClientStep) : activity.step;
  const renderProfile: RenderProfile = { ...baseRenderProfile, ...presentation.render };
  const pointerOrSwitch =
    presentation.inputMethod === "eye_gaze" ||
    presentation.inputMethod === "head_pointer" ||
    presentation.inputMethod === "switch_1" ||
    presentation.inputMethod === "switch_2";
  const scan =
    presentation.inputMethod === "switch_1" || presentation.inputMethod === "switch_2"
      ? presentation.inputMethod
      : undefined;
  // The harness dwell is longer than any learner's, so a pointer that rests on
  // a control to see whether a dwell starts never completes one.
  const dwellMs = presentation.inputMethod === "eye_gaze" ? matrix.harness.dwellMs : 0;
  const lowStimulation = Boolean(renderProfile.lowStimulation);
  const reducedMotion = Boolean(renderProfile.reducedMotion || lowStimulation);
  const id = cellId(cell);

  return (
    <div
      data-render-matrix-root=""
      data-cell={id}
      data-ready="true"
      data-template={activity.template}
      data-carrier={activity.carrier}
      data-access-class={activity.accessClass}
      data-surface={cell.surface}
      data-presentation={presentation.id}
      data-register={cell.register}
    >
      {/* The same nesting as the lesson shell's ShellStateRoot and layout, so
          the activity gets the width and the access providers it gets there. */}
      <LearnerAccessInputProvider
        key={`access:${id}`}
        inputMethodOverride={pointerOrSwitch ? presentation.inputMethod : undefined}
        dwellMsOverride={dwellMs}
        scanDelayMsOverride={matrix.harness.scanDelayMs}
        enabledOverride={pointerOrSwitch ? true : undefined}
      >
        <StudioLearnerAccess scan={scan} delay={matrix.harness.scanDelayMs} aac={Boolean(presentation.aac)} readingVars={{}}>
          <div
            data-learner-lesson-shell=""
            data-low-stimulation={lowStimulation ? "true" : "false"}
            data-lowstim={lowStimulation ? "on" : "off"}
            className={reducedMotion ? "min-h-screen shell-reduced-motion" : "min-h-screen"}
            style={{
              background: renderProfile.highContrast
                ? "#FFFFFF"
                : lowStimulation
                  ? "var(--lowstim-page, #F4F5F6)"
                  : "var(--canvas)",
            }}
          >
            <div className="mx-auto max-w-[1280px] px-4 pb-8 pt-3 lg:px-6 lg:pt-5">
              <div className="lg:grid lg:grid-cols-[248px_minmax(0,1fr)_210px] lg:items-start lg:gap-6">
                <div className="hidden lg:block" />
                <main className="mx-auto mt-3 w-full max-w-[760px] lg:mt-0">
                  <div className="rounded-lg border border-subtle bg-white px-4 py-5 shadow-md sm:px-7 sm:py-6 lg:min-h-[420px]">
                    <div id="practice-response" className="mt-5" data-render-matrix-activity="">
                      <StepActivity
                        key={id}
                        step={step}
                        learnerAgeBand={cell.register}
                        lesson={activity.lesson}
                        renderProfile={renderProfile}
                        tutor={TUTOR}
                        phase="idle"
                        awaitingNext={false}
                        onAnswer={async () => {
                          setLastAction("answer sent");
                          return null;
                        }}
                        onStuck={async () => {
                          setLastAction("hint asked for");
                          return null;
                        }}
                        generatedTask={{
                          planVersion: 1,
                          work: undefined,
                          revision: 0,
                          saveDraft: async () => {
                            setLastAction("draft saved");
                            return { kind: "saved", revision: 1 };
                          },
                        }}
                        onNext={() => setLastAction("next step")}
                        onExit={() => setLastAction("exit")}
                        onVoiceUnsupported={() => setLastAction("voice not supported here")}
                        online
                        responseMethod={presentation.responseMethod}
                        reducedMotion={reducedMotion}
                        confirmBeforeSubmit={Boolean(presentation.confirmBeforeSubmit)}
                        dwellMs={dwellMs}
                      />
                    </div>
                  </div>
                  {lastAction ? (
                    <p role="status" data-render-matrix-last-action="" className="mt-3 text-sm text-muted">
                      Harness: {lastAction}. Nothing was sent.
                    </p>
                  ) : null}
                </main>
              </div>
            </div>
          </div>
        </StudioLearnerAccess>
      </LearnerAccessInputProvider>
    </div>
  );
}
