"use client";

/**
 * WS5 / LS1 — Unified Web Learning Studio Host (`aivo.lesson-envelope.v1`).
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
 *  - Delegates every step to real interactive renderers (`renderStep` when
 *    mounted around live studio-slices / lesson-shell hosts, or built-in
 *    interactive workspaces for all tools & step kinds: `mark`, `order`,
 *    `model`, `board`, `compose`, `sketch`, `observe`, `instruments`,
 *    `story`, `game`, `welcome`, `teach`, `mcq`, `guided`, `exit`, `reflect`).
 *  - Keeps Next Step / Finish Lesson disabled until the current step
 *    has a recorded submission or an allowed skip with a recorded reason.
 *  - Locks step pills so uncompleted future steps cannot be jumped to.
 *  - Supports gradual rollout behind `NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO`
 *    or an explicit `enabled` prop without deleting legacy hosts.
 */
import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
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
      ? process.env.NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO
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
  isSubmitted: boolean;
  submission: Record<string, unknown> | null;
  onSelectChoice: (choiceId: string) => void;
  onSubmitStep: (submission: Record<string, unknown>) => void;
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
  /**
   * When `true`, `renderStep` owns step-to-step navigation (used when mounting
   * live server-synced hosts such as `LessonSequenceScreen` or `LessonShellClient`
   * inside the verified envelope guard).
   */
  delegateNavigation?: boolean;
  /** Live cursor supplied by the delegated renderer. Null while its step is unavailable. */
  delegateStepIndex?: number | null;
  /** Initial active step index (defaults to 0). */
  initialStepIndex?: number;
  /** Permit learner to skip a step after providing a recorded reason. */
  allowSkip?: boolean;
  /** Called when the learner selects a choice on a step. */
  onSelectChoice?: (stepId: string, choiceId: string) => void;
  /** Called when the learner submits work on a step. */
  onStepSubmit?: (stepId: string, submission: Record<string, unknown>) => void;
  /** Called when the learner skips an allowed step with a recorded reason. */
  onSkipStep?: (stepId: string, reason: string) => void;
  /** Called when the learner completes a step and advances. */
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
  containerClass: string;
  cardClass: string;
  buttonClass: string;
}

const SKIP_REASON_PRESETS = ["another_way", "need_a_break", "activity_inaccessible"] as const;
type SkipReasonPreset = typeof SKIP_REASON_PRESETS[number];
type SkipReason = { kind: "preset"; value: SkipReasonPreset } | { kind: "text"; value: string };

function StudioChoiceGroup({
  label,
  choices,
  selectedChoiceId,
  onSelectChoice,
  className,
  choiceClassName,
  selectedClassName,
  unselectedClassName = "border-slate-300 bg-white",
}: {
  label: string;
  choices: LessonEnvelopeChoice[];
  selectedChoiceId: string | null;
  onSelectChoice: (choiceId: string) => void;
  className: string;
  choiceClassName: string;
  selectedClassName: string;
  unselectedClassName?: string;
}) {
  const selectedIndex = choices.findIndex((choice) => choice.id === selectedChoiceId);

  function moveSelection(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

    const forward = event.key === "ArrowRight" || event.key === "ArrowDown";
    const backward = event.key === "ArrowLeft" || event.key === "ArrowUp";
    if (!forward && !backward) return;

    const radios = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="radio"]'));
    const currentIndex = radios.findIndex((radio) => radio === event.target);
    if (currentIndex < 0) return;

    event.preventDefault();
    const nextIndex = (currentIndex + (forward ? 1 : -1) + radios.length) % radios.length;
    const nextRadio = radios[nextIndex];
    const nextChoice = choices[nextIndex];
    if (!nextRadio || !nextChoice) return;
    nextRadio.focus();
    if (nextIndex !== selectedIndex) onSelectChoice(nextChoice.id);
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      data-testid="studio-step-choices"
      className={className}
      onKeyDown={moveSelection}
    >
      {choices.map((choice, index) => {
        const selected = index === selectedIndex;
        return (
          <button
            key={choice.id}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={index === Math.max(0, selectedIndex) ? 0 : -1}
            data-testid={`studio-choice-${choice.id}`}
            onClick={() => onSelectChoice(choice.id)}
            className={`rounded-xl border px-4 py-3 text-left font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${choiceClassName} ${selected ? selectedClassName : unselectedClassName}`}
          >
            {choice.emoji ? <span aria-hidden="true" className="mr-2">{choice.emoji}</span> : null}
            {choice.label}
          </button>
        );
      })}
    </div>
  );
}

const THEME_CONFIG: Record<LessonEnvelopeTheme, ThemeCopy> = {
  standard: {
    containerClass: "bg-slate-50 text-slate-900",
    cardClass: "bg-white border-slate-200",
    buttonClass: "bg-indigo-600 text-white hover:bg-indigo-700",
  },
  kindergarten: {
    containerClass: "bg-amber-50 text-slate-900",
    cardClass: "bg-white border-amber-300 rounded-3xl shadow-md",
    buttonClass: "bg-emerald-600 text-white hover:bg-emerald-700 text-lg py-3 px-6 rounded-2xl",
  },
  homework: {
    containerClass: "bg-sky-50 text-slate-900",
    cardClass: "bg-white border-sky-200 rounded-2xl shadow-sm",
    buttonClass: "bg-sky-700 text-white hover:bg-sky-800",
  },
};

function resolveEffectiveTool(step: LessonEnvelopeStep): string {
  const metaTool = typeof step.metadata?.tool === "string" ? step.metadata.tool.toLowerCase().trim() : "";
  if (metaTool) return metaTool;
  return step.kind.toLowerCase().trim();
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
}

function renderMediaBlock(
  media: readonly LessonEnvelopeMedia[],
  t: ReturnType<typeof useTranslations<"mobile.learningStudio">>,
) {
  if (media.length === 0) return null;
  return (
    <div className="space-y-2" data-testid="studio-step-media">
      {media.map((item) => {
        if (item.kind === "image") {
          return (
            <figure key={item.id} className="rounded-xl border border-slate-200 p-2 bg-slate-50">
              <img src={item.src} alt={item.alt ?? t("lessonVisual")} className="max-h-64 rounded-lg object-contain" />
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
              alt: item.alt ?? t(activityType === "video" ? "lessonVideo" : "lessonAudio"),
            },
            ...(item.captionsSrc
              ? [
                  {
                    id: `${item.id}-captions`,
                    kind: "captions" as const,
                    src: item.captionsSrc,
                    label: t("captions"),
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
                title: item.alt ?? t(activityType === "video" ? "lessonVideo" : "lessonAudio"),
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

interface DefaultStepWorkspaceProps {
  step: LessonEnvelopeStep;
  theme: LessonEnvelopeTheme;
  choices: LessonEnvelopeChoice[];
  selectedChoiceId: string | null;
  textSizeClass: string;
  isSubmitted: boolean;
  onSelectChoice: (choiceId: string) => void;
  onSubmit: (submission: Record<string, unknown>) => void;
}

function DefaultStepWorkspace({
  step,
  theme,
  choices,
  selectedChoiceId,
  textSizeClass,
  isSubmitted,
  onSelectChoice,
  onSubmit,
}: DefaultStepWorkspaceProps) {
  const t = useTranslations("mobile.learningStudio");
  const tool = resolveEffectiveTool(step);
  const meta = (step.metadata ?? {}) as Record<string, unknown>;

  // Order tool state
  const initialOrderItems = React.useMemo(() => {
    const fromMeta = stringArray(meta.tiles ?? meta.items ?? meta.options);
    if (fromMeta.length > 0) return fromMeta;
    return choices.map((c) => c.label);
  }, [meta.tiles, meta.items, meta.options, choices]);
  const [orderedItems, setOrderedItems] = React.useState<string[]>(initialOrderItems);

  // Model counter tool state
  const counterLabels = React.useMemo(() => {
    const fromMeta = stringArray(meta.counters ?? meta.options);
    if (fromMeta.length > 0) return fromMeta;
    if (choices.length > 0) return choices.map((c) => c.label);
    return ["Units"];
  }, [meta.counters, meta.options, choices]);
  const [counters, setCounters] = React.useState<Record<string, number>>(() =>
    Object.fromEntries(counterLabels.map((label) => [label, 0])),
  );

  // Board tool state (6 cols x 4 rows)
  const boardPieces = React.useMemo(() => {
    const fromMeta = stringArray(meta.pieces ?? meta.options);
    if (fromMeta.length > 0) return fromMeta;
    if (choices.length > 0) return choices.map((c) => c.label);
    return ["Marker"];
  }, [meta.pieces, meta.options, choices]);
  const [activePiece, setActivePiece] = React.useState<string>(boardPieces[0] ?? "Marker");
  const [boardCells, setBoardCells] = React.useState<Record<string, string>>({});

  // Compose / story retell / sketch / observe / instruments state
  const composeFields = React.useMemo(() => {
    const fromMeta = stringArray(meta.fields ?? meta.options);
    return fromMeta.length > 0 ? fromMeta : ["Your response"];
  }, [meta.fields, meta.options]);
  const [fieldValues, setFieldValues] = React.useState<Record<string, string>>({});
  const [selectedTokens, setSelectedTokens] = React.useState<string[]>([]);
  const [measurement, setMeasurement] = React.useState("");
  const [gameAttempts, setGameAttempts] = React.useState(0);

  React.useEffect(() => {
    setOrderedItems(initialOrderItems);
    setCounters(Object.fromEntries(counterLabels.map((label) => [label, 0])));
    setActivePiece(boardPieces[0] ?? "Marker");
    setBoardCells({});
    setFieldValues({});
    setSelectedTokens([]);
    setMeasurement("");
    setGameAttempts(0);
  }, [step.id, initialOrderItems, counterLabels, boardPieces]);

  if (tool === "welcome" || tool === "teach") {
    return (
      <div data-testid="studio-workspace-acknowledge" className="space-y-3">
        <button
          type="button"
          data-testid="studio-submit-step-button"
          onClick={() => onSubmit({ kind: tool, acknowledged: true })}
          className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          {isSubmitted ? t("readyToContinue") : tool === "welcome" ? t("startLesson") : t("understoodContinue")}
        </button>
      </div>
    );
  }

  if (tool === "story") {
    const storyBeat = (meta.storyBeat ?? {}) as {
      episodeTitle?: string;
      narrator?: string;
      paragraphs?: string[];
      choicePrompt?: string;
    };
    const paragraphs = Array.isArray(storyBeat.paragraphs) ? storyBeat.paragraphs : [];
    const retell = fieldValues.retell ?? "";
    return (
      <div data-testid="studio-workspace-story" className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/50 p-4">
        {storyBeat.narrator ? (
          <span className="inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
            {storyBeat.narrator}
          </span>
        ) : null}
        {storyBeat.episodeTitle ? (
          <h2 className="text-base font-bold text-slate-900">{storyBeat.episodeTitle}</h2>
        ) : null}
        {paragraphs.map((paragraph, idx) => (
          <p key={`${step.id}-story-p-${idx}`} className={textSizeClass}>
            {paragraph}
          </p>
        ))}
        {storyBeat.choicePrompt ? <p className="text-sm font-semibold">{storyBeat.choicePrompt}</p> : null}
        {choices.length > 0 ? (
          <div className="space-y-2">
            <StudioChoiceGroup
              label={t("storyChoices")}
              choices={choices}
              selectedChoiceId={selectedChoiceId}
              onSelectChoice={onSelectChoice}
              className="space-y-2"
              choiceClassName={`w-full ${textSizeClass}`}
              selectedClassName="border-indigo-600 bg-indigo-50 text-indigo-950"
            />
            <button
              type="button"
              data-testid="studio-submit-step-button"
              disabled={!selectedChoiceId}
              onClick={() => selectedChoiceId && onSubmit({ kind: "story", choiceId: selectedChoiceId })}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
            >
              {isSubmitted ? t("storyChoiceSubmitted") : t("submitStoryChoice")}
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <label htmlFor={`studio-story-retell-${step.id}`} className="block text-sm font-medium">
              {t("retellPrompt")}
            </label>
            <textarea
              id={`studio-story-retell-${step.id}`}
              data-testid="studio-story-retell-input"
              rows={2}
              value={retell}
              onChange={(e) => setFieldValues((prev) => ({ ...prev, retell: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-sm"
            />
            <button
              type="button"
              data-testid="studio-submit-step-button"
              disabled={retell.trim().length < 2}
              onClick={() => onSubmit({ kind: "story", retell: retell.trim() })}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
            >
              {isSubmitted ? t("retellSaved") : t("submitRetell")}
            </button>
          </div>
        )}
      </div>
    );
  }

  if (tool === "game") {
    const gameRound = (meta.gameRound ?? {}) as {
      roundNumber?: number;
      totalRounds?: number;
      mechanic?: string;
      goalLabel?: string;
      rules?: string[];
    };
    return (
      <div data-testid="studio-workspace-game" className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold uppercase text-emerald-900">
            {gameRound.roundNumber ? t("round", { current: gameRound.roundNumber, total: gameRound.totalRounds ?? 1 }) : t("practiceGame")}
          </span>
          <span data-testid="studio-game-moves-counter" className="text-xs font-semibold text-slate-700">
            {t("movesPlayed", { count: gameAttempts })}
          </span>
        </div>
        {gameRound.goalLabel ? <h2 className="text-base font-bold text-slate-900">{gameRound.goalLabel}</h2> : null}
        {Array.isArray(gameRound.rules) && gameRound.rules.length > 0 ? (
          <ul className="list-disc pl-5 text-xs text-slate-700 space-y-0.5">
            {gameRound.rules.map((rule, idx) => (
              <li key={`${step.id}-rule-${idx}`}>{rule}</li>
            ))}
          </ul>
        ) : null}
        <StudioChoiceGroup
          label={t("gameMoves")}
          choices={choices}
          selectedChoiceId={selectedChoiceId}
          onSelectChoice={onSelectChoice}
          className="grid grid-cols-1 sm:grid-cols-2 gap-2"
          choiceClassName={textSizeClass}
          selectedClassName="border-emerald-700 bg-emerald-100 text-emerald-950"
        />
        <button
          type="button"
          data-testid="studio-submit-step-button"
          disabled={!selectedChoiceId}
          onClick={() => {
            if (!selectedChoiceId) return;
            const nextAttempts = gameAttempts + 1;
            setGameAttempts(nextAttempts);
            onSubmit({
              kind: "game",
              choiceId: selectedChoiceId,
              mechanic: gameRound.mechanic ?? "match_pair",
              attemptCount: nextAttempts,
            });
          }}
          className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
        >
          {isSubmitted ? t("moveRecorded") : t("playMove")}
        </button>
      </div>
    );
  }

  if (tool === "order") {
    const moveItem = (index: number, delta: -1 | 1) => {
      const target = index + delta;
      if (target < 0 || target >= orderedItems.length) return;
      setOrderedItems((prev) => {
        const next = [...prev];
        [next[index], next[target]] = [next[target]!, next[index]!];
        return next;
      });
    };
    return (
      <div data-testid="studio-workspace-order" className="space-y-3">
        <ol className="space-y-2">
          {orderedItems.map((item, idx) => (
            <li key={`${step.id}-ord-${idx}-${item}`} className="flex items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2">
              <span className={textSizeClass}>
                {idx + 1}. {item}
              </span>
              <div className="flex gap-1">
                <button
                  type="button"
                  data-testid={`studio-order-up-${idx}`}
                  disabled={idx === 0}
                  onClick={() => moveItem(idx, -1)}
                  className="rounded border border-slate-300 px-2 py-1 text-xs disabled:opacity-40"
                >
                  {t("up")}
                </button>
                <button
                  type="button"
                  data-testid={`studio-order-down-${idx}`}
                  disabled={idx === orderedItems.length - 1}
                  onClick={() => moveItem(idx, 1)}
                  className="rounded border border-slate-300 px-2 py-1 text-xs disabled:opacity-40"
                >
                  {t("down")}
                </button>
              </div>
            </li>
          ))}
        </ol>
        <button
          type="button"
          data-testid="studio-submit-step-button"
          disabled={orderedItems.length === 0}
          onClick={() => onSubmit({ kind: "order", orderedItems })}
          className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
        >
          {isSubmitted ? t("orderSubmitted") : t("submitOrder")}
        </button>
      </div>
    );
  }

  if (tool === "model") {
    return (
      <div data-testid="studio-workspace-model" className="space-y-3">
        <div className="space-y-2">
          {counterLabels.map((label) => {
            const count = counters[label] ?? 0;
            return (
              <div key={`${step.id}-counter-${label}`} className="flex items-center justify-between rounded-xl border border-slate-300 bg-white px-4 py-2.5">
                <span className="font-medium">{label === "Units" ? t("units") : label}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid={`studio-model-dec-${label}`}
                    onClick={() => setCounters((prev) => ({ ...prev, [label]: Math.max(0, (prev[label] ?? 0) - 1) }))}
                    className="rounded border border-slate-300 px-2.5 py-1 text-sm font-bold"
                  >
                    -
                  </button>
                  <span data-testid={`studio-model-val-${label}`} className="min-w-8 text-center font-mono font-bold">
                    {count}
                  </span>
                  <button
                    type="button"
                    data-testid={`studio-model-inc-${label}`}
                    onClick={() => setCounters((prev) => ({ ...prev, [label]: Math.min(100, (prev[label] ?? 0) + 1) }))}
                    className="rounded border border-slate-300 px-2.5 py-1 text-sm font-bold"
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <button
          type="button"
          data-testid="studio-submit-step-button"
          onClick={() => onSubmit({ kind: "model", counters })}
          className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
        >
          {isSubmitted ? t("modelSubmitted") : t("submitModel")}
        </button>
      </div>
    );
  }

  if (tool === "board") {
    const toggleCell = (cellKey: string) => {
      setBoardCells((prev) => {
        if (prev[cellKey]) {
          const next = { ...prev };
          delete next[cellKey];
          return next;
        }
        return { ...prev, [cellKey]: activePiece };
      });
    };
    return (
      <div data-testid="studio-workspace-board" className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {boardPieces.map((piece) => (
            <button
              key={piece}
              type="button"
              onClick={() => setActivePiece(piece)}
              className={`rounded-lg border px-3 py-1 text-xs font-semibold ${
                activePiece === piece ? "border-indigo-600 bg-indigo-50 text-indigo-900" : "border-slate-300 bg-white"
              }`}
            >
              {piece === "Marker" ? t("marker") : piece}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-6 gap-1.5" role="grid" aria-label={t("placementBoard")}>
          {Array.from({ length: 24 }, (_, idx) => {
            const row = Math.floor(idx / 6) + 1;
            const col = (idx % 6) + 1;
            const key = `r${row}c${col}`;
            const placed = boardCells[key];
            return (
              <button
                key={key}
                type="button"
                data-testid={`studio-board-cell-${key}`}
                aria-label={placed ? t("occupiedCell", { row, column: col, marker: placed === "Marker" ? t("marker") : placed }) : t("boardCell", { row, column: col })}
                onClick={() => toggleCell(key)}
                className={`h-10 rounded-lg border text-xs font-medium ${
                  placed ? "border-indigo-600 bg-indigo-100 text-indigo-950" : "border-slate-300 bg-slate-50"
                }`}
              >
                {placed ? (placed === "Marker" ? t("marker") : placed).slice(0, 4) : `${row},${col}`}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          data-testid="studio-submit-step-button"
          disabled={Object.keys(boardCells).length === 0}
          onClick={() => onSubmit({ kind: "board", boardCells })}
          className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
        >
          {isSubmitted ? t("boardSubmitted") : t("submitBoard")}
        </button>
      </div>
    );
  }

  if (tool === "sketch") {
    const tokens = stringArray(meta.tokens ?? meta.options);
    const description = fieldValues.sketchDescription ?? "";
    const toggleToken = (token: string) => {
      setSelectedTokens((prev) => (prev.includes(token) ? prev.filter((t) => t !== token) : [...prev, token]));
    };
    const canSubmit = selectedTokens.length > 0 || description.trim().length >= 2;
    return (
      <div data-testid="studio-workspace-sketch" className="space-y-3">
        {tokens.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {tokens.map((token) => {
              const active = selectedTokens.includes(token);
              return (
                <button
                  key={token}
                  type="button"
                  data-testid={`studio-sketch-token-${token}`}
                  aria-pressed={active}
                  onClick={() => toggleToken(token)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    active ? "border-indigo-600 bg-indigo-100 text-indigo-950" : "border-slate-300 bg-white"
                  }`}
                >
                  {token}
                </button>
              );
            })}
          </div>
        ) : null}
        <textarea
          data-testid="studio-sketch-description"
          rows={2}
          placeholder={t("sketchPlaceholder")}
          value={description}
          onChange={(e) => setFieldValues((prev) => ({ ...prev, sketchDescription: e.target.value }))}
          className="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-sm"
        />
        <button
          type="button"
          data-testid="studio-submit-step-button"
          disabled={!canSubmit}
          onClick={() => onSubmit({ kind: "sketch", tokens: selectedTokens, description: description.trim() })}
          className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
        >
          {isSubmitted ? t("sketchSubmitted") : t("submitSketch")}
        </button>
      </div>
    );
  }

  if (tool === "observe") {
    const actions = stringArray(meta.actions ?? meta.options);
    const note = fieldValues.observation ?? "";
    const toggleAction = (action: string) => {
      setSelectedTokens((prev) => (prev.includes(action) ? prev.filter((a) => a !== action) : [...prev, action]));
    };
    const canSubmit = selectedTokens.length > 0 || note.trim().length >= 2;
    return (
      <div data-testid="studio-workspace-observe" className="space-y-3">
        {actions.map((action, idx) => {
          const checked = selectedTokens.includes(action);
          return (
            <label key={`${step.id}-obs-${idx}`} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                data-testid={`studio-observe-check-${idx}`}
                checked={checked}
                onChange={() => toggleAction(action)}
              />
              <span>{action}</span>
            </label>
          );
        })}
        <textarea
          data-testid="studio-observe-note"
          rows={2}
          placeholder={t("observePlaceholder")}
          value={note}
          onChange={(e) => setFieldValues((prev) => ({ ...prev, observation: e.target.value }))}
          className="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-sm"
        />
        <button
          type="button"
          data-testid="studio-submit-step-button"
          disabled={!canSubmit}
          onClick={() => onSubmit({ kind: "observe", observations: selectedTokens, note: note.trim() })}
          className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
        >
          {isSubmitted ? t("observationRecorded") : t("recordObservation")}
        </button>
      </div>
    );
  }

  if (tool === "instruments") {
    const instrumentName = typeof meta.instrumentRef === "string" ? meta.instrumentRef : "Lab Instrument";
    return (
      <div data-testid="studio-workspace-instruments" className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
          {t("instrumentLabel", { name: typeof meta.instrumentRef === "string" ? instrumentName : t("labInstrument") })}
        </p>
        <input
          type="text"
          data-testid="studio-instrument-input"
          placeholder={t("measurementPlaceholder")}
          value={measurement}
          onChange={(e) => setMeasurement(e.target.value)}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
        />
        <button
          type="button"
          data-testid="studio-submit-step-button"
          disabled={measurement.trim().length < 1}
          onClick={() => onSubmit({ kind: "instruments", instrumentRef: instrumentName, measurement: measurement.trim() })}
          className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
        >
          {isSubmitted ? t("readingRecorded") : t("recordReading")}
        </button>
      </div>
    );
  }

  if (tool === "compose" || tool === "speak" || choices.length === 0) {
    const allFilled = composeFields.some((label) => (fieldValues[label] ?? "").trim().length >= 2);
    return (
      <div data-testid="studio-workspace-compose" className="space-y-3">
        {composeFields.map((label, idx) => (
          <div key={`${step.id}-field-${idx}`} className="space-y-1">
            <label htmlFor={`studio-compose-${step.id}-${idx}`} className="block text-sm font-semibold">
              {label === "Your response" ? t("yourResponse") : label}
            </label>
            <textarea
              id={`studio-compose-${step.id}-${idx}`}
              data-testid={`studio-compose-input-${idx}`}
              rows={2}
              value={fieldValues[label] ?? ""}
              onChange={(e) => setFieldValues((prev) => ({ ...prev, [label]: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-sm"
            />
          </div>
        ))}
        <button
          type="button"
          data-testid="studio-submit-step-button"
          disabled={!allFilled}
          onClick={() => onSubmit({ kind: tool, fields: fieldValues })}
          className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
        >
          {isSubmitted ? t("responseSubmitted") : t("submitResponse")}
        </button>
      </div>
    );
  }

  // Choice-based tools (`mark`, `mcq`, `guided`, `exit`, `reflect`, `checkin`)
  return (
    <div data-testid="studio-workspace-mark" className="space-y-3">
      <StudioChoiceGroup
        label={t("choices")}
        choices={choices}
        selectedChoiceId={selectedChoiceId}
        onSelectChoice={onSelectChoice}
        className={theme === "kindergarten" ? "grid grid-cols-1 sm:grid-cols-2 gap-3" : "space-y-2"}
        choiceClassName={`w-full ${textSizeClass}`}
        selectedClassName="border-indigo-600 bg-indigo-50 text-indigo-950"
        unselectedClassName="border-slate-300 bg-white hover:bg-slate-50"
      />
      <button
        type="button"
        data-testid="studio-submit-step-button"
        disabled={!selectedChoiceId}
        onClick={() => selectedChoiceId && onSubmit({ kind: tool, choiceId: selectedChoiceId })}
        className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
      >
        {isSubmitted ? t("answerSubmitted") : t("submitAnswer")}
      </button>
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
  delegateNavigation = false,
  delegateStepIndex,
  initialStepIndex = 0,
  allowSkip = false,
  onSelectChoice,
  onStepSubmit,
  onSkipStep,
  onStepComplete,
  onComplete,
  onReadAloud,
  onBack,
  onRefused,
}: LearningStudioHostProps) {
  const t = useTranslations("mobile.learningStudio");
  const locale = useLocale();
  const validation = React.useMemo(() => validateEnvelopeForRendering(envelope), [envelope]);

  React.useEffect(() => {
    if (enabled && !validation.ok) {
      onRefused?.(validation.code, validation.reason);
    }
  }, [enabled, validation, onRefused]);

  const [responses, setResponses] = React.useState<Record<string, { id: string; label: string }[]>>({});
  const [unavailableAudioStep, setUnavailableAudioStep] = React.useState<string | null>(null);
  const [stepIndex, setStepIndex] = React.useState(initialStepIndex);
  const [selectedChoices, setSelectedChoices] = React.useState<Record<string, string>>({});
  const [submittedSteps, setSubmittedSteps] = React.useState<Record<string, Record<string, unknown>>>({});
  const [skippedSteps, setSkippedSteps] = React.useState<Record<string, SkipReason>>({});
  const [skipOpen, setSkipOpen] = React.useState(false);
  const [skipReason, setSkipReason] = React.useState("");
  const [skipPreset, setSkipPreset] = React.useState<SkipReasonPreset | null>(null);
  const resetSkip = React.useCallback(() => {
    setSkipOpen(false);
    setSkipReason("");
    setSkipPreset(null);
  }, []);

  React.useEffect(() => {
    setStepIndex(initialStepIndex);
    setSelectedChoices({});
    setSubmittedSteps({});
    setSkippedSteps({});
    resetSkip();
    setResponses({});
    setUnavailableAudioStep(null);
  }, [learnerId, initialStepIndex, resetSkip, validation.ok ? validation.envelope.envelopeId : "refused"]);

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
        <h1 className="text-lg font-semibold">{t("refusedTitle")}</h1>
        <p className="mt-2 text-sm text-rose-900">
          {t("refusedBody")}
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
            {t("backToToday")}
          </button>
        ) : null}
      </section>
    );
  }

  const validEnvelope = applyLessonEnvelopeTiming(validation.envelope);
  const sequence = extractRenderedStepSequence(validEnvelope);
  const requestedIndex = delegateNavigation ? delegateStepIndex ?? stepIndex : stepIndex;
  const safeIndex = Math.max(0, Math.min(requestedIndex, sequence.length - 1));
  const activeStepReady = !delegateNavigation || delegateStepIndex !== null;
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
  const read = (text: string, clip?: string) => {
    setUnavailableAudioStep(null);
    if (onReadAloud) onReadAloud(text, clip);
    else if (!speakThroughStageOwner(text, locale)) setUnavailableAudioStep(activeStep.id);
  };
  const symbolKey = JSON.stringify([learnerId, validEnvelope.envelopeId, activeStep.id]);

  const isStepResolved = (stepId: string) =>
    Boolean(submittedSteps[stepId] || skippedSteps[stepId]);

  // Compute the highest step index the learner has unlocked sequentially.
  let maxUnlockedIndex = Math.max(0, Math.min(initialStepIndex, sequence.length - 1));
  for (let i = 0; i < sequence.length; i++) {
    if (i <= maxUnlockedIndex && isStepResolved(sequence[i]!.id)) {
      maxUnlockedIndex = Math.min(sequence.length - 1, Math.max(maxUnlockedIndex, i + 1));
    }
  }

  const canAdvance = isStepResolved(activeStep.id);
  const stepAllowsSkip = allowSkip || activeStep.metadata?.allowSkip === true;
  const recordedSkip = skippedSteps[activeStep.id];

  const textSizeClass = profile.largeText ? "text-xl leading-relaxed" : "text-base leading-normal";
  const contrastClass = profile.highContrast ? "border-2 border-black bg-white text-black" : themeConfig.cardClass;

  const handleSelectChoice = (choiceId: string) => {
    setSelectedChoices((prev) => ({ ...prev, [activeStep.id]: choiceId }));
    onSelectChoice?.(activeStep.id, choiceId);
  };

  const handleSubmitStep = (submission: Record<string, unknown>) => {
    setSubmittedSteps((prev) => ({ ...prev, [activeStep.id]: submission }));
    resetSkip();
    onStepSubmit?.(activeStep.id, submission);
  };

  const handleConfirmSkip = () => {
    if (!stepAllowsSkip || canAdvance) return;
    const reason: SkipReason = skipPreset
      ? { kind: "preset", value: skipPreset }
      : { kind: "text", value: skipReason.trim() };
    if (reason.kind === "text" && reason.value.length < 3) return;
    setSkippedSteps((prev) => ({ ...prev, [activeStep.id]: reason }));
    resetSkip();
    onSkipStep?.(activeStep.id, reason.value);
  };

  const handleAdvance = () => {
    if (!canAdvance) return;
    onStepComplete?.(activeStep.id, safeIndex);
    resetSkip();
    if (safeIndex + 1 < sequence.length) {
      setStepIndex(safeIndex + 1);
    } else {
      onComplete?.(validEnvelope);
    }
  };

  const handleBackStep = () => {
    if (safeIndex > 0) {
      resetSkip();
      setStepIndex(safeIndex - 1);
    }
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
  const script = typeof activeStep.readAloud === "string" ? activeStep.readAloud.trim() :
    typeof activeStep.readAloud === "object" ? activeStep.readAloud.text?.trim() : undefined;
  const readAllowed = activeStepReady && scope !== "not_permitted" && activeStep.readAloud !== false &&
    !(typeof activeStep.readAloud === "object" && activeStep.readAloud.enabled === false) &&
    (!directionsOnly || Boolean(script));
  const readPrompt = () => {
    // The question prompt and other audio may contain assessed stimulus. A restricted
    // step can only read the separately authored directions script.
    if (directionsOnly) {
      if (script) read(script);
    } else {
      read(script || activeDescriptor.prompt, stepAudioSrc);
    }
  };

  const renderContext: LearningStudioStepRenderContext = {
    envelope: validEnvelope,
    step: activeStep,
    descriptor: activeDescriptor,
    stepIndex: safeIndex,
    totalSteps: sequence.length,
    choices: activeChoices,
    selectedChoiceId: selectedChoices[activeStep.id] ?? null,
    isSubmitted: Boolean(submittedSteps[activeStep.id]),
    submission: submittedSteps[activeStep.id] ?? null,
    onSelectChoice: handleSelectChoice,
    onSubmitStep: handleSubmitStep,
    onReadAloud: readAllowed ? (directionsOnly ? readPrompt : read) : undefined,
  };

  const accessControls = activeStepReady && (
    <div role="group" aria-label={t("stepAccessibility")} data-testid="studio-step-accessibility" className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {readAllowed && (
          <button
            type="button"
            data-testid="studio-read-aloud-button"
            onClick={readPrompt}
            className="rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-200"
          >
            {t(directionsOnly ? "readDirections" : "readAloud")}
          </button>
        )}
        {readAllowed && !directionsOnly && activeChoices.length > 0 && (
          <button type="button" data-testid="studio-read-choices-button" onClick={() => read(activeChoices.map(choice => choice.label).join(". "))}>
            {t("readChoices")}
          </button>
        )}
      </div>
      {unavailableAudioStep === activeStep.id && <p role="status">{t("audioUnavailable")}</p>}
      {profile.chunking && stepChunks.length > 0 && (
        <ul data-testid="studio-step-chunks" className="list-disc pl-5 space-y-1 text-sm">
          {stepChunks.map((chunk, idx) => (
            <li key={`${activeStep.id}-chunk-${idx}`}>
              {chunk} {readAllowed && !directionsOnly && (
                <button type="button" aria-label={t("readPart", { number: idx + 1 })} onClick={() => read(chunk)}>
                  {t("readAloud")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {(!renderStep || onSymbolResponse) && (
        <EnvelopeCommunication
          key={symbolKey}
          fringe={activeChoices.map(choice => ({ id: choice.id, label: choice.label, glyph: choice.emoji }))}
          sequence={responses[symbolKey] ?? []}
          onChange={symbols => {
            setResponses(previous => ({ ...previous, [symbolKey]: symbols }));
            const last = symbols.at(-1);
            if (last && activeChoices.some(choice => choice.id === last.id)) handleSelectChoice(last.id);
            onSymbolResponse?.(activeStep.id, { symbols, text: symbols.map(item => item.label).join(" ") });
          }}
        />
      )}
      {untimed && <p data-testid="studio-extra-wait-time" className="text-xs text-slate-600">{t("extraWaitTime")}</p>}
    </div>
  );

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
            {t(`theme.${validEnvelope.theme}`)}
          </span>
          <h1 className={`mt-1 font-bold ${profile.largeText ? "text-2xl" : "text-xl"}`}>
            {validEnvelope.objective.title}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {activeStepReady && <span data-testid="studio-step-progress" className="text-sm font-medium">
            {t(`progress.${validEnvelope.theme}`, { current: safeIndex + 1, total: sequence.length })}
          </span>}
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              {t("back")}
            </button>
          ) : null}
        </div>
      </header>

      {!delegateNavigation ? (
        <nav aria-label={t("lessonSteps")} data-testid="studio-step-sequence" className="flex flex-wrap gap-2">
          {sequence.map((item, idx) => {
            const isReachable = idx <= maxUnlockedIndex;
            const resolved = isStepResolved(item.id);
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`studio-step-pill-${item.id}`}
                aria-current={idx === safeIndex ? "step" : undefined}
                disabled={!isReachable}
                onClick={() => {
                  if (isReachable && idx !== safeIndex) {
                    resetSkip();
                    setStepIndex(idx);
                  }
                }}
                className={`rounded-full px-3 py-1 text-xs font-medium border ${
                  idx === safeIndex
                    ? "border-slate-900 bg-slate-900 text-white"
                    : resolved
                      ? "border-emerald-400 bg-emerald-50 text-emerald-900"
                      : "border-slate-300 bg-white text-slate-700 disabled:opacity-45 disabled:cursor-not-allowed"
                }`}
              >
                {idx + 1}. {item.stage} ({item.kind})
              </button>
            );
          })}
        </nav>
      ) : null}

      <article
        data-testid={activeStepReady ? `studio-step-${activeDescriptor.id}` : undefined}
        data-step-stage={activeStepReady ? activeDescriptor.stage : undefined}
        data-step-kind={activeStepReady ? activeDescriptor.kind : undefined}
        className={`rounded-2xl border p-6 space-y-4 ${contrastClass}`}
      >
        {renderStep ? (
          <>
            {accessControls}
            {renderStep(renderContext)}
          </>
        ) : (
          <>
            {profile.visualsFirst && activeStep.media?.length ? renderMediaBlock(activeStep.media, t) : null}

            <p data-testid="studio-active-prompt" className={textSizeClass}>
              {activeDescriptor.prompt}
            </p>

            {!profile.visualsFirst && activeStep.media?.length ? renderMediaBlock(activeStep.media, t) : null}
            {accessControls}

            <DefaultStepWorkspace
              step={activeStep}
              theme={validEnvelope.theme}
              choices={activeChoices}
              selectedChoiceId={selectedChoices[activeStep.id] ?? null}
              textSizeClass={textSizeClass}
              isSubmitted={Boolean(submittedSteps[activeStep.id])}
              onSelectChoice={handleSelectChoice}
              onSubmit={handleSubmitStep}
            />

            {recordedSkip ? (
              <p role="status" data-testid="studio-step-skipped-banner" className="text-xs font-medium text-amber-800">
                {t("skippedStep", {
                  reason: recordedSkip.kind === "preset" ? t(`skipReasons.${recordedSkip.value}`) : recordedSkip.value,
                })}
              </p>
            ) : null}

            {stepAllowsSkip && !canAdvance ? (
              <div className="pt-1">
                {!skipOpen ? (
                  <button
                    type="button"
                    data-testid="studio-skip-step-button"
                    onClick={() => setSkipOpen(true)}
                    className="text-xs font-medium text-slate-600 underline hover:text-slate-900"
                  >
                    {t("skipStep")}
                  </button>
                ) : (
                  <fieldset className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <legend className="px-1 text-sm font-medium">{t("skipReason")}</legend>
                    <div className="flex flex-wrap gap-2">
                      {SKIP_REASON_PRESETS.map(reason => (
                        <button
                          key={reason}
                          type="button"
                          data-testid={`studio-skip-reason-${reason}`}
                          aria-pressed={skipPreset === reason}
                          onClick={() => {
                            setSkipPreset(reason);
                            setSkipReason("");
                          }}
                          className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium aria-pressed:border-slate-900 aria-pressed:bg-slate-900 aria-pressed:text-white"
                        >
                          {t(`skipReasons.${reason}`)}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        data-testid="studio-skip-reason-input"
                        aria-label={t("skipReason")}
                        placeholder={t("skipReason")}
                        value={skipReason}
                        onChange={(e) => {
                          setSkipPreset(null);
                          setSkipReason(e.target.value);
                        }}
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        data-testid="studio-confirm-skip-button"
                        disabled={!skipPreset && skipReason.trim().length < 3}
                        onClick={handleConfirmSkip}
                        className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                      >
                        {t("recordSkip")}
                      </button>
                    </div>
                  </fieldset>
                )}
              </div>
            ) : null}
          </>
        )}
      </article>

      {!delegateNavigation ? (
        <footer className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={safeIndex === 0}
            onClick={handleBackStep}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-40"
          >
            {t("previous")}
          </button>
          <button
            type="button"
            data-testid="studio-next-step-button"
            disabled={!canAdvance}
            onClick={handleAdvance}
            className={`rounded-lg px-5 py-2 text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed ${themeConfig.buttonClass}`}
          >
            {safeIndex + 1 < sequence.length ? t("nextStep") : t("finishLesson")}
          </button>
        </footer>
      ) : null}
    </main>
    </ProfiledStudioAccess>
  );
}


function EnvelopeCommunication(props: React.ComponentProps<typeof CommunicationBoard>) {
  const t = useTranslations("mobile.learningStudio");
  const { aac } = React.useContext(StudioCommunicationContext);
  const [open, setOpen] = React.useState(false);
  return aac || open ? <CommunicationBoard {...props} /> : <button type="button" onClick={() => setOpen(true)}>{t("communicationSymbols")}</button>;
}
