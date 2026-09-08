"use client";

/**
 * GuardInterceptCard: the ONE supportive blocked-navigation card (design
 * board 1i, all 11 blocked targets funnel here). Copy is deliberately warm
 * and non-punitive: "Let's finish or ask an adult before leaving this
 * activity." with Keep going / Ask an adult actions.
 *
 * A11y (docs/09): dialog semantics, focus moves to the heading then Keep
 * going; ESC keeps the session (same as Keep going: leaving is never the
 * accidental default); targets ≥ 48px; async status via the polite live
 * region only when the adult-help hint reveals.
 */
import * as React from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { useFocusTrap } from "@aivo/overlay-kit";

export interface GuardInterceptCardProps {
  open: boolean;
  /** Continue the activity (also ESC / backdrop). Never ends the session. */
  onKeepGoing: () => void;
  /**
   * Optional extra handling when the learner asks for an adult (e.g. surface
   * the adult-help tools). The card always reveals its own supportive hint.
   */
  onAskAdult?: () => void;
}

export function GuardInterceptCard({ open, onKeepGoing, onAskAdult }: GuardInterceptCardProps) {
  const t = useTranslations("learner.focus.guard");
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const [askedAdult, setAskedAdult] = React.useState(false);
  const [mounted, setMounted] = React.useState(false);
  const titleId = React.useId();
  const bodyId = React.useId();

  React.useEffect(() => setMounted(true), []);
  React.useEffect(() => {
    if (!open) setAskedAdult(false);
  }, [open]);

  // Audit F11: the shared overlay contract — focus moves INTO the dialog
  // (heading first, so screen readers hear the message before "Keep going"),
  // Tab is contained, the page behind goes inert, Escape keeps the session,
  // and focus RETURNS to the opener when the card closes. The trap wraps the
  // whole portal layer so the keep-going backdrop stays clickable.
  const trapRef = useFocusTrap<HTMLDivElement>({
    active: open && mounted,
    onClose: onKeepGoing,
    initialFocus: headingRef,
  });

  if (!open || !mounted) return null;

  return createPortal(
    <div ref={trapRef} className="fixed inset-0 z-[70] grid place-items-center p-4">
      <button
        type="button"
        aria-hidden
        tabIndex={-1}
        onClick={onKeepGoing}
        className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px]"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        className="relative w-full max-w-md rounded-[24px] border border-subtle bg-card p-7 text-center shadow-modal motion-safe:animate-pop-in"
      >
        <span aria-hidden className="text-[40px]">
          🎯
        </span>
        <h2
          id={titleId}
          ref={headingRef}
          tabIndex={-1}
          className="mt-2 font-heading text-xl font-bold text-ink outline-none"
        >
          {t("title")}
        </h2>
        <p id={bodyId} className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-muted">
          {t("body")}
        </p>
        <div className="mt-6 flex flex-col items-stretch justify-center gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onKeepGoing}
            className="min-h-[48px] rounded-[16px] bg-primary px-6 font-heading text-[15px] font-bold text-white shadow-purple hover:brightness-105 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("keepGoing")}
          </button>
          <button
            type="button"
            onClick={() => {
              setAskedAdult(true);
              onAskAdult?.();
            }}
            className="min-h-[48px] rounded-[16px] border-[1.5px] border-primary/40 bg-card px-6 font-heading text-[15px] font-bold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("askAdult")}
          </button>
        </div>
        <p role="status" aria-live="polite" className="mt-3 min-h-[1.25rem] text-[13px] font-bold text-muted">
          {askedAdult ? t("askAdultHint") : ""}
        </p>
      </div>
    </div>,
    document.body,
  );
}
