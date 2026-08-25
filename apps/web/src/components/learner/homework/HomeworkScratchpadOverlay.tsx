"use client";

/**
 * W3 §5.13 — homework scratchpad: the lesson shell's ScratchpadOverlay
 * pattern (shared CanvasInk, keyboard drawing path, truthful footer) keyed
 * PER ASSIGNMENT (`aivo.homework-scratchpad.v1.${assignmentId}`) so working
 * marks survive save & exit → resume on this device. Contents are never
 * graded and never claimed synced — the footer says exactly that.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { CanvasInk, type CanvasInkValue } from "@aivo/learner-ui";
import { cn } from "@/lib/cn";
import { FOCUS_RING } from "@/components/learner/lesson-shell/identity";

const EMPTY: CanvasInkValue = { strokes: [], answerBox: null };

function storageKey(assignmentId: string): string {
  return `aivo.homework-scratchpad.v1.${assignmentId}`;
}

export function HomeworkScratchpadOverlay({
  assignmentId,
  reducedMotion,
  onClose,
}: {
  assignmentId: string;
  reducedMotion: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("homeworkHelper.scratch");
  const [value, setValue] = React.useState<CanvasInkValue>(() => {
    try {
      const raw = window.localStorage.getItem(storageKey(assignmentId));
      return raw ? (JSON.parse(raw) as CanvasInkValue) : EMPTY;
    } catch {
      return EMPTY;
    }
  });

  const handleChange = (next: CanvasInkValue) => {
    setValue(next);
    try {
      window.localStorage.setItem(storageKey(assignmentId), JSON.stringify(next));
    } catch {
      // Storage full/blocked — the pad still works for this visit.
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" role="presentation">
      <div aria-hidden className="absolute inset-0" style={{ background: "rgba(26,26,46,0.45)" }} onClick={onClose} />
      <div
        role="dialog"
        aria-label={t("title")}
        className="relative w-[min(780px,94vw)] rounded-[20px] p-4 shadow-[0_24px_70px_rgba(26,26,46,0.4)]"
        style={{ background: "#FFFDF8" }}
      >
        <div className="mb-2 flex items-center gap-3">
          <span className="font-heading text-[17px] font-semibold text-ink">{t("title")}</span>
          <span className="text-xs font-bold" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}>
            {t("hint")}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("done")}
            className={cn("ml-auto grid size-10 place-items-center rounded-full hover:bg-black/5", FOCUS_RING)}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <CanvasInk value={value} onChange={handleChange} saved reducedMotion={reducedMotion} height={420} />
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="text-[11.5px] font-bold" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}>
            {t("note")}
          </span>
          <button
            type="button"
            onClick={onClose}
            className={cn(
              "inline-flex min-h-11 items-center rounded-pill px-5 text-[14px] font-extrabold text-white",
              FOCUS_RING,
            )}
            style={{ background: "var(--aivo-primary, #7C3AED)" }}
          >
            {t("done")}
          </button>
        </div>
      </div>
    </div>
  );
}
