"use client";

/**
 * W2 §4.9 + AG5 (AT7) Scratchpad overlay: freehand working space over the
 * lesson, built on the shared CanvasInk pattern (keyboard drawing path,
 * switch-scan seams, truthful unavailable state), PLUS keyboard, switch, and
 * AAC symbol-board turn-in for learners who cannot write by hand.
 *
 * Ink strokes persist on THIS device per session (localStorage). When the
 * learner presses "Turn in work" (via keyboard, switch, or AAC), the composed
 * response is handed to `onTurnIn` so the lesson shell can submit or share it.
 */
import * as React from "react";
import { useFocusTrap } from "@aivo/overlay-kit";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { CanvasInk, type CanvasInkLabels, type CanvasInkValue } from "@aivo/learner-ui";
import { CommunicationBoard } from "@aivo/studio-slices/web/access";
import { cn } from "@/lib/cn";
import { FOCUS_RING } from "./identity";
import { useLearnerAccessTarget } from "@/components/learner/access/LearnerAccessInputProvider";
import { WordPredictionBar } from "@/components/learner/access/WordPredictionBar";

const EMPTY: CanvasInkValue = { strokes: [], answerBox: null };

function storageKey(sessionId: string): string {
  return `aivo.lesson-scratchpad.v1.${sessionId}`;
}

export interface ScratchpadTurnInPayload {
  /** Learner-entered text (typed or AAC); null for stroke-only turn-in on ink steps. */
  text: string | null;
  inputMode: "type" | "switch" | "aac";
  strokes: CanvasInkValue["strokes"];
  aacSymbols?: Array<{ id: string; label: string }>;
}

export function ScratchpadOverlay({
  sessionId,
  reducedMotion,
  contextText,
  acceptsStrokes = false,
  submitsAnswer = true,
  onTurnIn,
  onClose,
}: {
  sessionId: string;
  reducedMotion: boolean;
  /** Optional current step prompt for word prediction context. */
  contextText?: string | null;
  /** True only when the active step accepts drawing strokes directly (e.g. ink steps). */
  acceptsStrokes?: boolean;
  /** True when onTurnIn submits a step answer; false when it only prefills chat. */
  submitsAnswer?: boolean;
  /** AT7 / AG5: keyboard, switch, or AAC turn-in for scratch-pad work. */
  onTurnIn?: (payload: ScratchpadTurnInPayload) => void;
  onClose: () => void;
}) {
  const t = useTranslations("learner.lesson");
  const submitLabel = submitsAnswer ? t("scratchpadTurnIn.submit") : t("scratchpadTurnIn.sendToChat");
  const submittedLabel = submitsAnswer ? t("scratchpadTurnIn.turnedIn") : t("scratchpadTurnIn.sentToChat");
  const dialogRef = useFocusTrap<HTMLDivElement>({ active: true, onClose });
  const [value, setValue] = React.useState<CanvasInkValue>(() => {
    try {
      const raw = window.localStorage.getItem(storageKey(sessionId));
      return raw ? (JSON.parse(raw) as CanvasInkValue) : EMPTY;
    } catch {
      return EMPTY;
    }
  });
  const [turnInMode, setTurnInMode] = React.useState<"draw" | "keyboard" | "aac">("draw");
  const [typedWork, setTypedWork] = React.useState("");
  const [aacSequence, setAacSequence] = React.useState<Array<{ id: string; label: string }>>([]);
  const [submittedNotice, setSubmittedNotice] = React.useState(false);

  const handleChange = (next: CanvasInkValue) => {
    setValue(next);
    try {
      window.localStorage.setItem(storageKey(sessionId), JSON.stringify(next));
    } catch {
      // Storage full/blocked — the pad still works for this visit.
    }
  };

  const composedText =
    turnInMode === "aac"
      ? aacSequence.map((s) => s.label).join(" ").trim()
      : typedWork.trim();
  const canTurnIn =
    Boolean(onTurnIn) &&
    (composedText.length > 0 || (acceptsStrokes && value.strokes.length > 0));

  const submitTurnIn = React.useCallback(
    (viaSwitch = false) => {
      if (!onTurnIn) return;
      const text =
        turnInMode === "aac"
          ? aacSequence.map((s) => s.label).join(" ").trim()
          : typedWork.trim();
      const hasAcceptedStrokes = acceptsStrokes && value.strokes.length > 0;
      if (!text && !hasAcceptedStrokes) return;
      const inputMode: ScratchpadTurnInPayload["inputMode"] =
        turnInMode === "aac" ? "aac" : viaSwitch ? "switch" : "type";
      onTurnIn({
        text: text || null,
        inputMode,
        strokes: value.strokes,
        ...(aacSequence.length > 0 ? { aacSymbols: aacSequence } : {}),
      });
      setSubmittedNotice(true);
    },
    [aacSequence, acceptsStrokes, onTurnIn, turnInMode, typedWork, value.strokes],
  );

  const drawTabTarget = useLearnerAccessTarget(
    "scratchpad-tab-draw",
    t("scratchpadTurnIn.drawTab"),
    () => setTurnInMode("draw"),
    true,
  );
  const keyboardTabTarget = useLearnerAccessTarget(
    "scratchpad-tab-keyboard",
    t("scratchpadTurnIn.keyboardTab"),
    () => setTurnInMode("keyboard"),
    true,
  );
  const aacTabTarget = useLearnerAccessTarget(
    "scratchpad-tab-aac",
    t("scratchpadTurnIn.aacTab"),
    () => setTurnInMode("aac"),
    true,
  );
  const turnInTarget = useLearnerAccessTarget(
    "scratchpad-turn-in",
    submitLabel,
    () => submitTurnIn(true),
    canTurnIn,
  );
  const doneTarget = useLearnerAccessTarget("scratchpad-done", t("scratchpadDone"), onClose, true);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" role="presentation">
      <div aria-hidden className="absolute inset-0 bg-ink/45" onClick={onClose} />
      <div
        ref={dialogRef}
        aria-modal="true"
        role="dialog"
        aria-label={t("scratchpadTitle")}
        data-testid="lesson-scratchpad-dialog"
        className="relative max-h-[92vh] w-[min(780px,94vw)] overflow-y-auto rounded-lg bg-card p-4 shadow-modal"
      >
        <div className="mb-2 flex items-center gap-3">
          <span className="font-heading text-lg font-semibold text-ink">{t("scratchpadTitle")}</span>
          <span className="text-xs font-bold text-ink-soft">
            {t("scratchpadHint")}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("scratchpadDone")}
            className={cn("ml-auto grid size-10 place-items-center rounded-full hover:bg-surface", FOCUS_RING)}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        {/* AT7 / AG5: equal-status mode switcher for drawing, keyboard typing, or AAC symbol board */}
        <div
          role="tablist"
          aria-label={t("scratchpadTurnIn.modeLabel")}
          className="mb-3 flex flex-wrap gap-2"
        >
          <button
            ref={drawTabTarget.ref}
            type="button"
            role="tab"
            aria-selected={turnInMode === "draw"}
            data-testid="scratchpad-mode-draw"
            onClick={() => setTurnInMode("draw")}
            className={cn(
              "min-h-[44px] rounded-md border px-3 py-1.5 text-sm font-bold",
              turnInMode === "draw"
                ? "border-action bg-action/10 text-ink"
                : "border-default bg-surface text-ink-soft",
              FOCUS_RING,
              drawTabTarget.isHighlighted && "ring-2 ring-action ring-offset-2",
            )}
          >
            {t("scratchpadTurnIn.drawTab")}
          </button>
          <button
            ref={keyboardTabTarget.ref}
            type="button"
            role="tab"
            aria-selected={turnInMode === "keyboard"}
            data-testid="scratchpad-mode-keyboard"
            onClick={() => setTurnInMode("keyboard")}
            className={cn(
              "min-h-[44px] rounded-md border px-3 py-1.5 text-sm font-bold",
              turnInMode === "keyboard"
                ? "border-action bg-action/10 text-ink"
                : "border-default bg-surface text-ink-soft",
              FOCUS_RING,
              keyboardTabTarget.isHighlighted && "ring-2 ring-action ring-offset-2",
            )}
          >
            {t("scratchpadTurnIn.keyboardTab")}
          </button>
          <button
            ref={aacTabTarget.ref}
            type="button"
            role="tab"
            aria-selected={turnInMode === "aac"}
            data-testid="scratchpad-mode-aac"
            onClick={() => setTurnInMode("aac")}
            className={cn(
              "min-h-[44px] rounded-md border px-3 py-1.5 text-sm font-bold",
              turnInMode === "aac"
                ? "border-action bg-action/10 text-ink"
                : "border-default bg-surface text-ink-soft",
              FOCUS_RING,
              aacTabTarget.isHighlighted && "ring-2 ring-action ring-offset-2",
            )}
          >
            {t("scratchpadTurnIn.aacTab")}
          </button>
        </div>

        {turnInMode === "draw" ? (
          <CanvasInk
            value={value}
            onChange={handleChange}
            saved
            reducedMotion={reducedMotion}
            height={360}
            labels={{
              surface: t("canvasInk.surface"),
              penPrimary: t("canvasInk.penPrimary"),
              penSecondary: t("canvasInk.penSecondary"),
              eraser: t("canvasInk.eraser"),
              answerBoxTool: t("canvasInk.answerBoxTool"),
              undo: t("canvasInk.undo"),
              save: t("canvasInk.save"),
              savedChip: t("canvasInk.savedChip"),
              emptyHint: t("canvasInk.emptyHint"),
              keyboardHint: t("canvasInk.keyboardHint"),
              answerBoxCaption: t("canvasInk.answerBoxCaption"),
              announceMarkPlaced: t("canvasInk.announceMarkPlaced"),
              announceErased: t("canvasInk.announceErased"),
              announceNothingToErase: t("canvasInk.announceNothingToErase"),
              announceAnswerBoxPlaced: t("canvasInk.announceAnswerBoxPlaced"),
              announceUndo: t("canvasInk.announceUndo"),
              announceSaved: t("canvasInk.announceSaved"),
            } satisfies CanvasInkLabels}
          />
        ) : turnInMode === "keyboard" ? (
          <div className="space-y-3" data-testid="scratchpad-keyboard-panel">
            <label className="block space-y-1.5">
              <span className="text-sm font-bold text-ink">{t("scratchpadTurnIn.keyboardLabel")}</span>
              <textarea
                rows={5}
                data-testid="scratchpad-keyboard-input"
                value={typedWork}
                onChange={(e) => {
                  setTypedWork(e.currentTarget.value);
                  setSubmittedNotice(false);
                }}
                placeholder={t("scratchpadTurnIn.keyboardPlaceholder")}
                className={cn(
                  "w-full rounded-lg border border-default bg-surface p-3 text-base text-ink",
                  FOCUS_RING,
                )}
              />
            </label>
            <WordPredictionBar
              value={typedWork}
              onChange={(next) => {
                setTypedWork(next);
                setSubmittedNotice(false);
              }}
              contextText={contextText}
              idPrefix="scratchpad-wp"
            />
          </div>
        ) : (
          <div className="space-y-3" data-testid="scratchpad-aac-panel">
            <CommunicationBoard
              fringe={[]}
              sequence={aacSequence}
              onChange={(nextSeq) => {
                setAacSequence(nextSeq);
                setSubmittedNotice(false);
              }}
            />
          </div>
        )}

        {submittedNotice && (
          <p role="status" data-testid="scratchpad-turn-in-status" className="mt-2 text-sm font-bold text-ink">
            {submittedLabel}
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-bold text-ink-soft">
            {t("scratchpadNote")}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {onTurnIn && (
              <button
                ref={turnInTarget.ref}
                type="button"
                disabled={!canTurnIn}
                data-testid="scratchpad-turn-in-button"
                data-aac-highlighted={turnInTarget.isHighlighted ? "true" : undefined}
                onClick={() => submitTurnIn(false)}
                className={cn(
                  "inline-flex min-h-[48px] items-center rounded-pill bg-action px-5 text-sm font-extrabold text-on-accent disabled:opacity-50",
                  FOCUS_RING,
                  turnInTarget.isHighlighted && "ring-2 ring-action ring-offset-2",
                )}
              >
                {submitLabel}
              </button>
            )}
            <button
              ref={doneTarget.ref}
              type="button"
              data-aac-highlighted={doneTarget.isHighlighted ? "true" : undefined}
              onClick={onClose}
              className={cn(
                "inline-flex min-h-[48px] items-center rounded-pill border border-default bg-surface px-5 text-sm font-extrabold text-ink",
                FOCUS_RING,
                doneTarget.isHighlighted && "ring-2 ring-action ring-offset-2",
              )}
            >
              {t("scratchpadDone")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
