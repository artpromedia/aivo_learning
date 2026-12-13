"use client";

/**
 * W3 §5.13 — homework scratchpad: the lesson shell's ScratchpadOverlay
 * pattern (shared CanvasInk, keyboard drawing path, truthful footer) keyed
 * PER LEARNER + ASSIGNMENT + VERSION + QUESTION (HWF-06) so working marks
 * never collide across learners or corrected worksheet versions, with full
 * modal accessibility (`aria-modal="true"`, Escape close, Tab trap, and
 * opener focus restoration).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { CanvasInk, type CanvasInkLabels, type CanvasInkValue } from "@aivo/learner-ui";
import { cn } from "@/lib/cn";
import { FOCUS_RING } from "@/components/learner/lesson-shell/identity";

const EMPTY: CanvasInkValue = { strokes: [], answerBox: null };

export function scratchpadStorageKey(args: {
  learnerId?: string;
  assignmentId: string;
  assignmentVersion?: number;
  questionNumber?: number;
}): string {
  const learnerPart = args.learnerId ? `${args.learnerId}.` : "";
  const versionPart = `v${args.assignmentVersion ?? 1}`;
  const questionPart = `q${args.questionNumber ?? 1}`;
  return `aivo.homework-scratchpad.v2.${learnerPart}${args.assignmentId}.${versionPart}.${questionPart}`;
}

export function HomeworkScratchpadOverlay({
  learnerId,
  assignmentId,
  assignmentVersion = 1,
  questionNumber = 1,
  reducedMotion,
  onClose,
}: {
  learnerId?: string;
  assignmentId: string;
  assignmentVersion?: number;
  questionNumber?: number;
  reducedMotion: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("homeworkHelper.scratch");
  const tInk = useTranslations("learner.lesson.canvasInk");
  const dialogRef = React.useRef<HTMLDivElement | null>(null);
  const closeBtnRef = React.useRef<HTMLButtonElement | null>(null);
  const key = scratchpadStorageKey({ learnerId, assignmentId, assignmentVersion, questionNumber });

  const [value, setValue] = React.useState<CanvasInkValue>(() => {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as CanvasInkValue) : EMPTY;
    } catch {
      return EMPTY;
    }
  });

  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      setValue(raw ? (JSON.parse(raw) as CanvasInkValue) : EMPTY);
    } catch {
      setValue(EMPTY);
    }
  }, [key]);

  // HWF-06: trap Tab focus, handle Escape, and restore focus to opener on close.
  React.useEffect(() => {
    const previousActive = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previousActive?.focus?.();
    };
  }, [onClose]);

  const handleChange = (next: CanvasInkValue) => {
    setValue(next);
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Storage full/blocked — the pad still works for this visit.
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" role="presentation">
      <div aria-hidden className="absolute inset-0" style={{ background: "rgba(26,26,46,0.45)" }} onClick={onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={t("title")}
        data-testid="homework-scratchpad-dialog"
        data-storage-key={key}
        className="relative w-[min(780px,94vw)] rounded-lg p-4 shadow-[0_24px_70px_rgba(26,26,46,0.4)]"
        style={{ background: "#FFFDF8" }}
      >
        <div className="mb-2 flex items-center gap-3">
          <span className="font-heading text-lg font-semibold text-ink">{t("title")}</span>
          <span className="text-xs font-bold" style={{ color: "var(--learner-warm-ink-soft)" }}>
            {t("hint")}
          </span>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label={t("done")}
            className={cn("ml-auto grid size-10 place-items-center rounded-full hover:bg-black/5", FOCUS_RING)}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <p className="mb-2 text-xs font-bold text-teal-900" data-testid="homework-ink-device-only">
          {t("deviceOnly")}
        </p>
        <CanvasInk
          value={value}
          onChange={handleChange}
          saved
          reducedMotion={reducedMotion}
          height={420}
          labels={{
            surface: tInk("surface"),
            penPrimary: tInk("penPrimary"),
            penSecondary: tInk("penSecondary"),
            eraser: tInk("eraser"),
            answerBoxTool: tInk("answerBoxTool"),
            undo: tInk("undo"),
            save: tInk("save"),
            savedChip: tInk("savedChip"),
            emptyHint: tInk("emptyHint"),
            keyboardHint: tInk("keyboardHint"),
            answerBoxCaption: tInk("answerBoxCaption"),
            announceMarkPlaced: tInk("announceMarkPlaced"),
            announceErased: tInk("announceErased"),
            announceNothingToErase: tInk("announceNothingToErase"),
            announceAnswerBoxPlaced: tInk("announceAnswerBoxPlaced"),
            announceUndo: tInk("announceUndo"),
            announceSaved: tInk("announceSaved"),
          } satisfies CanvasInkLabels}
        />
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="text-xs font-bold" style={{ color: "var(--learner-warm-ink-soft)" }}>
            {t("note")}
          </span>
          <button
            type="button"
            onClick={onClose}
            className={cn(
              "inline-flex min-h-11 items-center rounded-pill px-5 text-sm font-extrabold text-white",
              FOCUS_RING,
            )}
            style={{ background: "var(--brand-600)" }}
          >
            {t("done")}
          </button>
        </div>
      </div>
    </div>
  );
}
