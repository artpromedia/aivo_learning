"use client";

/**
 * W2 §4.9 Scratchpad overlay (Aivo redesign): freehand working space over
 * the lesson, built on the shared CanvasInk pattern (keyboard drawing path,
 * switch-scan seams, truthful unavailable state). Contents persist on THIS
 * device per session (localStorage) and are never graded — the footer says
 * exactly that (no fabricated "synced" claim).
 */
import * as React from "react";
import { useFocusTrap } from "@aivo/overlay-kit";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { CanvasInk, type CanvasInkValue } from "@aivo/learner-ui";
import { cn } from "@/lib/cn";
import { FOCUS_RING } from "./identity";

const EMPTY: CanvasInkValue = { strokes: [], answerBox: null };

function storageKey(sessionId: string): string {
  return `aivo.lesson-scratchpad.v1.${sessionId}`;
}

export function ScratchpadOverlay({
  sessionId,
  reducedMotion,
  onClose,
}: {
  sessionId: string;
  reducedMotion: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("learner.lesson");
  const dialogRef = useFocusTrap<HTMLDivElement>({ active: true, onClose });
  const [value, setValue] = React.useState<CanvasInkValue>(() => {
    try {
      const raw = window.localStorage.getItem(storageKey(sessionId));
      return raw ? (JSON.parse(raw) as CanvasInkValue) : EMPTY;
    } catch {
      return EMPTY;
    }
  });

  const handleChange = (next: CanvasInkValue) => {
    setValue(next);
    try {
      window.localStorage.setItem(storageKey(sessionId), JSON.stringify(next));
    } catch {
      // Storage full/blocked — the pad still works for this visit.
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" role="presentation">
      <div aria-hidden className="absolute inset-0" style={{ background: "rgba(26,26,46,0.45)" }} onClick={onClose} />
      <div
        ref={dialogRef}
        aria-modal="true"
        role="dialog"
        aria-label={t("scratchpadTitle")}
        className="relative w-[min(780px,94vw)] rounded-lg p-4 shadow-[0_24px_70px_rgba(26,26,46,0.4)]"
        style={{ background: "#FFFDF8" }}
      >
        <div className="mb-2 flex items-center gap-3">
          <span className="font-heading text-lg font-semibold text-ink">{t("scratchpadTitle")}</span>
          <span className="text-xs font-bold" style={{ color: "var(--learner-warm-ink-soft)" }}>
            {t("scratchpadHint")}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("scratchpadDone")}
            className={cn("ml-auto grid size-10 place-items-center rounded-full hover:bg-black/5", FOCUS_RING)}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <CanvasInk value={value} onChange={handleChange} saved reducedMotion={reducedMotion} height={420} />
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="text-xs font-bold" style={{ color: "var(--learner-warm-ink-soft)" }}>
            {t("scratchpadNote")}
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
            {t("scratchpadDone")}
          </button>
        </div>
      </div>
    </div>
  );
}
