"use client";

/**
 * WS5 — Unified Web Learning Studio Host (`aivo.lesson-envelope.v1`).
 *
 * Single host component for all lesson pipelines (`lesson_shell`,
 * `lesson_studio`, `kindergarten`, `homework`).
 *
 * Invariants:
 *  - Calls `validateEnvelopeForRendering(envelope)` FIRST; any envelope
 *    missing `gateReceipts`, failing a gate check, or lacking an independent
 *    passing `reviewVerdict` renders an explicit fail-closed refusal panel
 *    (`data-testid="studio-envelope-refused"`) and NEVER renders steps.
 *  - Derives the ordered step sequence solely through
 *    `extractRenderedStepSequence(envelope)` so web and mobile render the
 *    exact same sequence.
 *  - Keeps `kindergarten` (KStage) and `homework` as themes/step sets inside
 *    this single host rather than separate hosts.
 *  - Supports gradual rollout behind `NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO`
 *    or an explicit `enabled` prop without deleting legacy hosts.
 */
import * as React from "react";
import {
  extractRenderedStepSequence,
  applyLessonEnvelopeTiming,
  resolveEnvelopeStepChoices,
  validateEnvelopeForRendering,
  type EnvelopeRenderRefusalCode,
  type LessonEnvelope,
  type LessonEnvelopeChoice,
  type LessonEnvelopeMedia,
  type LessonEnvelopeStep,
  type LessonEnvelopeTheme,
  type RenderedStepDescriptor,
} from "@aivo/lesson-studio/client";
import { CommunicationBoard, StudioCommunicationContext } from "@aivo/studio-slices/web/access";
import { ProfiledStudioAccess } from "./StudioLearnerAccess";
import { speakThroughStageOwner } from "../stage/webMediaPort";
import { ContentPackMediaActivity } from "../media/ContentPackMediaActivity";

export const UNIFIED_LEARNING_STUDIO_FLAG = "NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO" as const;

export function isUnifiedLearningStudioEnabled(override?: boolean): boolean {
  if (typeof override === "boolean") return override;
  const raw =
    typeof process !== "undefined" && process.env
      ? process.env[UNIFIED_LEARNING_STUDIO_FLAG]
      : undefined;
  return raw === "true" || raw === "1";
}

export interface LearningStudioStepRenderContext {
  envelope: LessonEnvelope;
  step: LessonEnvelopeStep;
  descriptor: RenderedStepDescriptor;
  stepIndex: number;
  totalSteps: number;
  choices: LessonEnvelopeChoice[];
  selectedChoiceId: string | null;
  onSelectChoice: (choiceId: string) => void;
  onReadAloud?: (text: string, audioSrc?: string) => void;
}

export interface LearningStudioHostProps {
  /** Candidate LessonEnvelope; validated fail-closed before any step is rendered. */
  envelope: unknown;
  learnerId?: string;
  onSymbolResponse?: (stepId: string, response: { symbols: { id: string; label: string }[]; text: string }) => void;
  /**
   * Optional explicit flag override. When `false`, renders `fallback` (if provided)
   * or null so surfaces can migrate behind `NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO`.
   * Defaults to `true` when mounted directly.
   */
  enabled?: boolean;
  /** Legacy host fallback rendered only when `enabled === false`. */
  fallback?: React.ReactNode;
  /** Optional custom step renderer to delegate to existing step views. */
  renderStep?: (context: LearningStudioStepRenderContext) => React.ReactNode;
  /** Initial active step index (defaults to 0). */
  initialStepIndex?: number;
  /** Called when the learner selects a choice on a step. */
  onSelectChoice?: (stepId: string, choiceId: string) => void;
  /** Called when the learner completes a step. */
  onStepComplete?: (stepId: string, stepIndex: number) => void;
  /** Called when the learner finishes the last step in the envelope. */
  onComplete?: (envelope: LessonEnvelope) => void;
  /** Called when the learner triggers read-aloud. */
  onReadAloud?: (text: string, audioSrc?: string) => void;
  /** Called when the learner exits back to Today/Home. */
  onBack?: () => void;
  /** Called when an envelope is refused by `validateEnvelopeForRendering`. */
  onRefused?: (code: EnvelopeRenderRefusalCode, reason: string) => void;
}

interface ThemeCopy {
  badge: string;
  containerClass: string;
  cardClass: string;
  buttonClass: string;
  progressLabel: (current: number, total: number) => string;
}

const THEME_CONFIG: Record<LessonEnvelopeTheme, ThemeCopy> = {
  standard: {
    badge: "Learning Studio",
    containerClass: "bg-slate-50 text-slate-900",
    cardClass: "bg-white border-slate-200",
    buttonClass: "bg-indigo-600 text-white hover:bg-indigo-700",
    progressLabel: (current, total) => `Step ${current} of ${total}`,
  },
  kindergarten: {
    badge: "Kindergarten Studio",
    containerClass: "bg-amber-50 text-slate-900",
    cardClass: "bg-white border-amber-300 rounded-3xl shadow-md",
    buttonClass: "bg-emerald-600 text-white hover:bg-emerald-700 text-lg py-3 px-6 rounded-2xl",
    progressLabel: (current, total) => `Star ${current} of ${total}`,
  },
  homework: {
    badge: "Homework Studio",
    containerClass: "bg-sky-50 text-slate-900",
    cardClass: "bg-white border-sky-200 rounded-2xl shadow-sm",
    buttonClass: "bg-sky-700 text-white hover:bg-sky-800",
    progressLabel: (current, total) => `Problem Step ${current} of ${total}`,
  },
};

function renderMediaBlock(media: readonly LessonEnvelopeMedia[]) {
  if (media.length === 0) return null;
  return (
    <div className="space-y-2" data-testid="studio-step-media">
      {media.map((item) => {
        if (item.kind === "image") {
          return (
            <figure key={item.id} className="rounded-xl border border-slate-200 p-2 bg-slate-50">
              <img src={item.src} alt={item.alt ?? "Lesson visual"} className="max-h-64 rounded-lg object-contain" />
              {item.alt ? <figcaption className="mt-1 text-xs text-slate-600">{item.alt}</figcaption> : null}
            </figure>
          );
        }
        if (item.kind === "video" || item.kind === "explainer" || item.kind === "audio") {
          const activityType = item.kind === "audio" ? "audio" : "video";
          const assets = [
            {
              id: item.id,
              kind: activityType as "video" | "audio",
              src: item.src,
              alt: item.alt ?? `Lesson ${activityType}`,
            },
            ...(item.captionsSrc
              ? [
                  {
                    id: `${item.id}-captions`,
                    kind: "captions" as const,
                    src: item.captionsSrc,
                    label: "Captions",
                    default: true,
                  },
                ]
              : []),
          ];
          return (
            <ContentPackMediaActivity
              key={item.id}
              activity={{
                id: item.id,
                type: activityType,
                skillId: "envelope-media",
                difficulty: "core",
                title: item.alt ?? (activityType === "video" ? "Lesson video" : "Lesson audio"),
                prompt: item.transcript ?? item.alt ?? "",
                stimulus: item.transcript,
                assetRefs: assets.map((a) => a.id),
              }}
              assets={assets}
            />
          );
        }
        return (
          <div key={item.id} className="text-xs text-slate-600">
            {item.transcript ?? item.alt ?? item.src}
          </div>
        );
      })}
    </div>
  );
}

export function LearningStudioHost({
  envelope,
  learnerId,
  onSymbolResponse,
  enabled = true,
  fallback = null,
  renderStep,
  initialStepIndex = 0,
  onSelectChoice,
  onStepComplete,
  onComplete,
  onReadAloud,
  onBack,
  onRefused,
}: LearningStudioHostProps) {
  const validation = React.useMemo(() => validateEnvelopeForRendering(envelope), [envelope]);

  React.useEffect(() => {
    if (enabled && !validation.ok) {
      onRefused?.(validation.code, validation.reason);
    }
  }, [enabled, validation, onRefused]);

  const [responses, setResponses] = React.useState<Record<string, { id: string; label: string }[]>>({});
  const [audioUnavailable, setAudioUnavailable] = React.useState(false);
  const read = (text: string, clip?: string) => {
    setAudioUnavailable(false);
    if (onReadAloud) onReadAloud(text, clip);
    else if (!speakThroughStageOwner(text)) setAudioUnavailable(true);
  };
  const [stepIndex, setStepIndex] = React.useState(initialStepIndex);
  const [selectedChoices, setSelectedChoices] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    setStepIndex(initialStepIndex);
    setSelectedChoices({});
    setResponses({});
    setAudioUnavailable(false);
  }, [learnerId, initialStepIndex, validation.ok ? validation.envelope.envelopeId : "refused"]);

  if (!enabled) {
    return <>{fallback}</>;
  }

  // FAIL-CLOSED GUARD: never render any step without valid passing gateReceipts.
  if (!validation.ok) {
    return (
      <section
        role="alert"
        aria-live="assertive"
        data-testid="studio-envelope-refused"
        data-refusal-code={validation.code}
        className="mx-auto max-w-xl rounded-2xl border-2 border-rose-300 bg-rose-50 p-6 text-rose-950"
      >
        <h1 className="text-lg font-semibold">Lesson cannot be opened right now</h1>
        <p className="mt-2 text-sm text-rose-900">
          This lesson did not pass required safety and quality verification receipts.
        </p>
        <p className="mt-2 text-xs font-mono text-rose-800" data-testid="studio-envelope-refusal-reason">
          {validation.code}: {validation.reason}
        </p>
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="mt-4 rounded-lg bg-rose-700 px-4 py-2 text-sm font-medium text-white hover:bg-rose-800"
          >
            Back to Today
          </button>
        ) : null}
      </section>
    );
  }

  const validEnvelope = applyLessonEnvelopeTiming(validation.envelope);
  const sequence = extractRenderedStepSequence(validEnvelope);
  const safeIndex = Math.max(0, Math.min(stepIndex, sequence.length - 1));
  const activeDescriptor = sequence[safeIndex]!;
  const activeStep = validEnvelope.steps[safeIndex]!;
  const activeChoices = resolveEnvelopeStepChoices(activeStep, validEnvelope.renderProfile);
  const themeConfig = THEME_CONFIG[validEnvelope.theme];
  const profile = validEnvelope.renderProfile;
  const verdict = validEnvelope.gateReceipts.reviewVerdict;
  const verifiedTokens = validEnvelope.accommodationsApplied.filter(item => item.verified).map(item => item.token.toLowerCase());
  const aacRequired = verifiedTokens.some(token => /aac|augmentative/.test(token));
  const switchRequired = verifiedTokens.some(token => /switch/.test(token));
  const untimed = profile.extraWaitTime;
  const symbolKey = JSON.stringify([learnerId, validEnvelope.envelopeId, activeStep.id]);

  const textSizeClass = profile.largeText ? "text-xl leading-relaxed" : "text-base leading-normal";
  const contrastClass = profile.highContrast ? "border-2 border-black bg-white text-black" : themeConfig.cardClass;

  const handleSelectChoice = (choiceId: string) => {
    setSelectedChoices((prev) => ({ ...prev, [activeStep.id]: choiceId }));
    onSelectChoice?.(activeStep.id, choiceId);
  };

  const handleAdvance = () => {
    onStepComplete?.(activeStep.id, safeIndex);
    if (safeIndex + 1 < sequence.length) {
      setStepIndex(safeIndex + 1);
    } else {
      onComplete?.(validEnvelope);
    }
  };

  const handleBackStep = () => {
    if (safeIndex > 0) setStepIndex(safeIndex - 1);
  };

  const stepAudioSrc =
    typeof activeStep.readAloud === "object" && activeStep.readAloud !== null
      ? activeStep.readAloud.audioSrc
      : activeStep.media?.find((m) => m.kind === "audio")?.src;

  const stepChunks = Array.isArray(activeStep.metadata?.chunks)
    ? (activeStep.metadata.chunks as unknown[]).filter((c): c is string => typeof c === "string")
    : [];

  const scope = activeStep.metadata?.readAloudScope;
  const directionsOnly = scope === "directions_only";
  const readAllowed = scope !== "not_permitted" && activeStep.readAloud !== false &&
    !(typeof activeStep.readAloud === "object" && activeStep.readAloud.enabled === false);
  const script = typeof activeStep.readAloud === "string" ? activeStep.readAloud :
    typeof activeStep.readAloud === "object" ? activeStep.readAloud.text : undefined;
  const readPrompt = () => read(script || activeDescriptor.prompt, stepAudioSrc);

  const renderContext: LearningStudioStepRenderContext = {
    envelope: validEnvelope,
    step: activeStep,
    descriptor: activeDescriptor,
    stepIndex: safeIndex,
    totalSteps: sequence.length,
    choices: activeChoices,
    selectedChoiceId: selectedChoices[activeStep.id] ?? null,
    onSelectChoice: handleSelectChoice,
    onReadAloud: readAllowed ? (directionsOnly ? readPrompt : read) : undefined,
  };

  return (
    <ProfiledStudioAccess learnerId={learnerId} aacRequired={aacRequired} switchRequired={switchRequired}>
    <main
      data-objective-skill={validEnvelope.objective.skillCode}
      data-target-grade={validEnvelope.objective.targetGrade}
      data-delivery-level={validEnvelope.deliveryLevel}
      data-readability-status={validEnvelope.gateReceipts.checks.find(check => check.gateId === "readability-heuristic")?.status}
      data-participation-status={validEnvelope.gateReceipts.checks.find(check => /participation/i.test(check.gateId))?.status}
      data-independent-review={String(Boolean(verdict?.passed && verdict.reviewerModelFamily !== verdict.generatorModelFamily))}
      data-testid="studio-envelope-host"
      data-envelope-id={validEnvelope.envelopeId}
      data-pipeline={validEnvelope.pipeline}
      data-studio-theme={validEnvelope.theme}
      data-reduced-motion={profile.reducedMotion ? "true" : "false"}
      data-high-contrast={profile.highContrast ? "true" : "false"}
      data-large-text={profile.largeText ? "true" : "false"}
      className={`mx-auto max-w-3xl space-y-4 rounded-2xl p-6 ${themeConfig.containerClass}`}
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span
            data-testid="studio-theme-badge"
            className="inline-block rounded-full bg-slate-900/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide"
          >
            {themeConfig.badge}
          </span>
          <h1 className={`mt-1 font-bold ${profile.largeText ? "text-2xl" : "text-xl"}`}>
            {validEnvelope.objective.title}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <span data-testid="studio-step-progress" className="text-sm font-medium">
            {themeConfig.progressLabel(safeIndex + 1, sequence.length)}
          </span>
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Back
            </button>
          ) : null}
        </div>
      </header>

      <nav aria-label="Lesson steps" data-testid="studio-step-sequence" className="flex flex-wrap gap-2">
        {sequence.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            data-testid={`studio-step-pill-${item.id}`}
            aria-current={idx === safeIndex ? "step" : undefined}
            onClick={() => setStepIndex(idx)}
            className={`rounded-full px-3 py-1 text-xs font-medium border ${
              idx === safeIndex
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-300 bg-white text-slate-700"
            }`}
          >
            {idx + 1}. {item.stage} ({item.kind})
          </button>
        ))}
      </nav>

      <article
        data-testid={`studio-step-${activeDescriptor.id}`}
        data-step-stage={activeDescriptor.stage}
        data-step-kind={activeDescriptor.kind}
        className={`rounded-2xl border p-6 space-y-4 ${contrastClass}`}
      >
        {renderStep ? (
          renderStep(renderContext)
        ) : (
          <>
            {profile.visualsFirst && activeStep.media?.length ? renderMediaBlock(activeStep.media) : null}

            <div className="flex items-start justify-between gap-3">
              <p data-testid="studio-active-prompt" className={textSizeClass}>
                {activeDescriptor.prompt}
              </p>
              {readAllowed && <button
                  type="button"
                  data-testid="studio-read-aloud-button"
                  onClick={readPrompt}
                  className="shrink-0 rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-200"
                >
                  Read Aloud
                </button>}
            </div>
            {audioUnavailable && <p role="status">Read-aloud is unavailable on this device.</p>}

            {!profile.visualsFirst && activeStep.media?.length ? renderMediaBlock(activeStep.media) : null}

            {profile.chunking && stepChunks.length > 0 ? (
              <ul data-testid="studio-step-chunks" className="list-disc pl-5 space-y-1 text-sm">
                {stepChunks.map((chunk, idx) => (
                  <li key={`${activeStep.id}-chunk-${idx}`}>{chunk} {readAllowed && !directionsOnly && <button type="button" aria-label={`Read part ${idx + 1} aloud`} onClick={() => read(chunk)}>Read aloud</button>}</li>
                ))}
              </ul>
            ) : null}

            {activeChoices.length > 0 ? (
              <div
                role="radiogroup"
                aria-label="Choices"
                data-testid="studio-step-choices"
                className={
                  validEnvelope.theme === "kindergarten"
                    ? "grid grid-cols-1 sm:grid-cols-2 gap-3"
                    : "space-y-2"
                }
              >
                {activeChoices.map((choice) => {
                  const selected = selectedChoices[activeStep.id] === choice.id;
                  return (
                    <button
                      key={choice.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      data-testid={`studio-choice-${choice.id}`}
                      onClick={() => handleSelectChoice(choice.id)}
                      className={`w-full rounded-xl border px-4 py-3 text-left font-medium ${textSizeClass} ${
                        selected
                          ? "border-indigo-600 bg-indigo-50 text-indigo-950"
                          : "border-slate-300 bg-white hover:bg-slate-50"
                      }`}
                    >
                      {choice.emoji ? <span aria-hidden="true" className="mr-2">{choice.emoji}</span> : null}
                      {choice.label}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {readAllowed && !directionsOnly && activeChoices.length > 0 && <button type="button" onClick={() => read(activeChoices.map(choice => choice.label).join(". "))}>Read choices aloud</button>}
            <EnvelopeCommunication key={symbolKey} fringe={activeChoices.map(choice => ({ id: choice.id, label: choice.label, glyph: choice.emoji }))}
              sequence={responses[symbolKey] ?? []} onChange={symbols => {
                setResponses(previous => ({ ...previous, [symbolKey]: symbols }));
                const last = symbols.at(-1);
                if (last && activeChoices.some(choice => choice.id === last.id)) handleSelectChoice(last.id);
                onSymbolResponse?.(activeStep.id, { symbols, text: symbols.map(item => item.label).join(" ") });
              }} />
            {untimed ? (
              <p data-testid="studio-extra-wait-time" className="text-xs text-slate-600">
                Take your time — there is no countdown rush on this step.
              </p>
            ) : null}
          </>
        )}
      </article>

      <footer className="flex items-center justify-between pt-2">
        <button
          type="button"
          disabled={safeIndex === 0}
          onClick={handleBackStep}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-40"
        >
          Previous
        </button>
        <button
          type="button"
          data-testid="studio-next-step-button"
          onClick={handleAdvance}
          className={`rounded-lg px-5 py-2 text-sm font-semibold ${themeConfig.buttonClass}`}
        >
          {safeIndex + 1 < sequence.length ? "Next Step" : "Finish Lesson"}
        </button>
      </footer>
    </main></ProfiledStudioAccess>
  );
}


function EnvelopeCommunication(props: React.ComponentProps<typeof CommunicationBoard>) {
  const { aac } = React.useContext(StudioCommunicationContext);
  const [open, setOpen] = React.useState(false);
  return aac || open ? <CommunicationBoard {...props} /> : <button type="button" onClick={() => setOpen(true)}>Use communication symbols</button>;
}
